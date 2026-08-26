// ============================================================
// ArIA – Controller de Medições
// Gerencia ingestão REST de medições atmosféricas, cálculo de IQA,
// geração de alertas e consultas analíticas para o Dashboard
// ============================================================

const { pool } = require('../config/database');
const { enviarEmailAlertaCritico } = require('../services/emailService');

/**
 * Classificação textual do IQA conforme Resolução CONAMA 491/2018
 * @param {number} iqa
 * @returns {string}
 */
function obterClassificacaoIQA(iqa) {
  if (iqa <= 40)  return 'Boa';
  if (iqa <= 80)  return 'Moderada';
  if (iqa <= 120) return 'Ruim';
  if (iqa <= 200) return 'Muito Ruim';
  return 'Péssima';
}

/**
 * Retorna classe CSS / cor correspondente ao IQA
 * @param {number} iqa
 * @returns {string}
 */
function obterClasseIQA(iqa) {
  if (iqa <= 40)  return 'boa';
  if (iqa <= 80)  return 'moderada';
  if (iqa <= 120) return 'ruim';
  if (iqa <= 200) return 'muito-ruim';
  return 'critica';
}

/**
 * Calcula o IQA (Índice de Qualidade do Ar) com base nos poluentes
 * Segue metodologia CONAMA Resolução 491/2018
 * @param {number|null} pm25 - Concentração de PM2.5 em μg/m³
 * @param {number|null} pm10 - Concentração de PM10 em μg/m³
 * @param {number|null} co2  - Concentração de CO₂ em ppm
 * @param {number|null} co   - Concentração de CO em mg/m³
 * @returns {number}
 */
function calcularIQA(pm25, pm10, co2, co) {
  const calcularFaixa = (valor, faixas) => {
    if (valor === null || valor === undefined || isNaN(valor)) return 0;
    for (const [limite, iqa] of faixas) {
      if (valor <= limite) return iqa;
    }
    return 201; // Péssimo / Crítico
  };

  // Faixas CONAMA 491/2018
  const iqaPM25 = pm25 !== null && pm25 !== undefined ? calcularFaixa(Number(pm25), [[12, 40], [35.4, 80], [55.4, 120], [150.4, 200]]) : 0;
  const iqaPM10 = pm10 !== null && pm10 !== undefined ? calcularFaixa(Number(pm10), [[54, 40], [154, 80], [254, 120], [354, 200]]) : 0;
  const iqaCO   = co   !== null && co   !== undefined ? calcularFaixa(Number(co),   [[4.4, 40], [9.4, 80], [12.4, 120], [15.4, 200]]) : 0;

  // IQA final é determinado pelo pior índice individual
  const iqaCalculado = Math.max(iqaPM25, iqaPM10, iqaCO, 0);
  return Math.round(iqaCalculado);
}

/**
 * Verifica limites e registra alerta com suporte a escalonamento de severidade e debounce.
 * @param {number} sensorId
 * @param {number} iqa
 * @param {object} dados
 * @returns {Promise<object|null>}
 */
async function verificarECriarAlerta(sensorId, iqa, dados) {
  try {
    const limiteAlerta = parseInt(process.env.ALERTA_IQA_RUIM, 10) || 81;
    if (iqa < limiteAlerta) return null;

    // Níveis e pesos para avaliação de escalonamento
    const nivel = iqa >= 201 ? 'critico' : iqa >= 121 ? 'muito_ruim' : 'ruim';
    const pesosSeveridade = { ruim: 1, muito_ruim: 2, critico: 3 };
    const pesoAtual = pesosSeveridade[nivel] || 1;

    // 1. Verifica se já existe alerta ativo para este sensor
    const [alertasAtivos] = await pool.execute(
      `SELECT id, nivel, iqa, created_at FROM alertas
       WHERE sensor_id = ? AND ativo = 1
       ORDER BY created_at DESC, id DESC LIMIT 1`,
      [sensorId]
    );

    let ehEscalonamento = false;

    if (alertasAtivos.length > 0) {
      const alertaAtivo = alertasAtivos[0];
      const pesoAtivo = pesosSeveridade[alertaAtivo.nivel] || 1;

      // Se o novo IQA for mais grave que o alerta ativo existente (Escalonamento)
      if (pesoAtual > pesoAtivo) {
        ehEscalonamento = true;
        // Resolve/substitui o alerta anterior para manter 1 único alerta ativo por sensor
        await pool.execute(
          `UPDATE alertas SET ativo = 0, resolvido_em = NOW() WHERE id = ?`,
          [alertaAtivo.id]
        );
      } else {
        // Mesmo nível de severidade ou inferior -> Debounce impede duplicação de alertas ativos
        return null;
      }
    } else {
      // Se não há alerta ativo, verifica debounce recente (1h) para mesmo nível de severidade
      const [alertasRecentes] = await pool.execute(
        `SELECT id, nivel FROM alertas
         WHERE sensor_id = ? AND created_at >= NOW() - INTERVAL 1 HOUR
         ORDER BY created_at DESC LIMIT 1`,
        [sensorId]
      );
      if (alertasRecentes.length > 0) {
        const pesoRecente = pesosSeveridade[alertasRecentes[0].nivel] || 1;
        if (pesoAtual <= pesoRecente && nivel !== 'critico') {
          return null; // Debounce de 1h para alertas repetidos não críticos
        }
      }
    }

    // 2. Monta mensagem descritiva com dados do sensor
    const formatarParametro = (v, unidade) => {
      if (v === null || v === undefined || isNaN(v)) return '--';
      const n = Number(v);
      const nFmt = Number.isInteger(n) ? n.toString() : (Math.round(n * 10) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
      return `${nFmt}${unidade}`;
    };
    const pm25Txt = formatarParametro(dados.pm25, 'μg/m³');
    const co2Txt  = formatarParametro(dados.co2, 'ppm');
    const prefixoEscalonamento = ehEscalonamento ? ' [AGRAVAMENTO] ' : ' ';
    const mensagem = `IQA ${Math.round(iqa)} (${obterClassificacaoIQA(iqa)})${prefixoEscalonamento}detectado no sensor #${sensorId}. PM2.5: ${pm25Txt}, CO₂: ${co2Txt}.`;

    // 3. Insere novo alerta no banco
    const [result] = await pool.execute(
      `INSERT INTO alertas (sensor_id, nivel, mensagem, iqa, ativo, created_at)
       VALUES (?, ?, ?, ?, 1, NOW())`,
      [sensorId, nivel, mensagem, iqa]
    );

    const alertaId = result.insertId;

    // 4. Registra auditoria na tabela logs_sistema
    try {
      const tipoLog = nivel === 'critico' ? 'error' : 'warn';
      const acaoLog = ehEscalonamento ? 'Alerta ambiental escalonado' : 'Alerta ambiental gerado';
      await pool.execute(
        `INSERT INTO logs_sistema (usuario_id, tipo, acao, detalhes, ip, created_at)
         VALUES (NULL, ?, ?, ?, 'sistema', NOW())`,
        [tipoLog, acaoLog, `Alerta #${alertaId} (${nivel.toUpperCase()}) - ${mensagem}`]
      );
    } catch (logErr) {
      console.warn('Aviso: Falha ao registrar log de alerta:', logErr.message);
    }

    // 5. Dispara e-mail para ocorrências de nível crítico
    if (nivel === 'critico') {
      // Busca detalhes adicionais do sensor para o corpo do e-mail
      pool.execute('SELECT nome, localizacao FROM sensores WHERE id = ?', [sensorId])
        .then(([sensorRows]) => {
          const s = sensorRows[0] || {};
          return enviarEmailAlertaCritico({
            sensorId,
            sensorNome: s.nome || `Sensor #${sensorId}`,
            localizacao: s.localizacao || 'Camaçari / BA',
            iqa,
            nivel,
            mensagem,
            pm25: dados.pm25,
            co2: dados.co2,
            dataHora: new Date().toLocaleString('pt-BR')
          });
        })
        .catch(emailErr => {
          console.warn('Aviso: Notificação de e-mail de alerta não pôde ser enviada:', emailErr.message);
        });
    }

    return {
      id: alertaId,
      nivel,
      mensagem,
      iqa,
      escalonamento: ehEscalonamento
    };
  } catch (err) {
    console.error('Erro ao verificar/criar alerta:', err.message);
    return null;
  }
}

/**
 * POST /api/medicoes
 * Ingestão REST padronizada de medições externas (RFC 8259)
 */
async function registrar(req, res) {
  try {
    const payload = req.body;

    // 1. Validação estrutural do payload JSON
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return res.status(400).json({ erro: 'Payload de medição inválido. Envie um objeto JSON válido.' });
    }

    const {
      sensor_id,
      co2,
      pm25,
      pm10,
      co,
      temperatura,
      temp,
      umidade,
      latitude,
      lat,
      longitude,
      lng
    } = payload;

    // 2. Validação obrigatória do sensor_id
    if (sensor_id === undefined || sensor_id === null || sensor_id === '') {
      return res.status(400).json({ erro: 'O campo sensor_id é obrigatório.' });
    }

    const idSensorNum = Number(sensor_id);
    if (!Number.isInteger(idSensorNum) || idSensorNum <= 0) {
      return res.status(400).json({ erro: 'O sensor_id deve ser um número inteiro positivo.' });
    }

    // 3. Validação de existência do sensor no banco
    const [sensoresRows] = await pool.execute('SELECT id, ativo FROM sensores WHERE id = ?', [idSensorNum]);
    if (sensoresRows.length === 0) {
      return res.status(404).json({ erro: `Sensor #${idSensorNum} não encontrado no sistema.` });
    }

    // 4. Normalização e validação de tipos e intervalos numéricos
    const valorTemp = temperatura !== undefined ? temperatura : temp;
    const valorLat  = latitude !== undefined ? latitude : lat;
    const valorLng  = longitude !== undefined ? longitude : lng;

    const camposNumericos = [
      { nome: 'co2',         val: co2,       min: 0,   max: 10000 },
      { nome: 'pm25',        val: pm25,      min: 0,   max: 2000 },
      { nome: 'pm10',        val: pm10,      min: 0,   max: 2000 },
      { nome: 'co',          val: co,        min: 0,   max: 500 },
      { nome: 'temperatura', val: valorTemp, min: -50, max: 80 },
      { nome: 'umidade',     val: umidade,   min: 0,   max: 100 },
      { nome: 'latitude',    val: valorLat,  min: -90, max: 90 },
      { nome: 'longitude',   val: valorLng,  min: -180,max: 180 }
    ];

    let algumDadoInformado = false;
    const dadosTratados = { sensor_id: idSensorNum };

    for (const c of camposNumericos) {
      if (c.val !== undefined && c.val !== null && c.val !== '') {
        const num = Number(c.val);
        if (isNaN(num) || !isFinite(num)) {
          return res.status(400).json({ erro: `O campo "${c.nome}" deve ser um valor numérico válido.` });
        }
        if (num < c.min || num > c.max) {
          return res.status(400).json({
            erro: `O campo "${c.nome}" possui valor fora do intervalo permitido (${c.min} a ${c.max}).`
          });
        }
        dadosTratados[c.nome] = num;
        algumDadoInformado = true;
      } else {
        dadosTratados[c.nome] = null;
      }
    }

    if (!algumDadoInformado) {
      return res.status(400).json({
        erro: 'É necessário informar ao menos um dado ambiental (CO2, PM2.5, PM10, CO, Temperatura ou Umidade).'
      });
    }

    // 5. Cálculo centralizado do IQA
    const iqa = calcularIQA(
      dadosTratados.pm25,
      dadosTratados.pm10,
      dadosTratados.co2,
      dadosTratados.co
    );
    const classificacao = obterClassificacaoIQA(iqa);

    // 6. Persistência da medição no banco de dados
    const [result] = await pool.execute(
      `INSERT INTO medicoes (sensor_id, co2, pm25, pm10, co, temperatura, umidade, latitude, longitude, iqa, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        dadosTratados.sensor_id,
        dadosTratados.co2,
        dadosTratados.pm25,
        dadosTratados.pm10,
        dadosTratados.co,
        dadosTratados.temperatura,
        dadosTratados.umidade,
        dadosTratados.latitude,
        dadosTratados.longitude,
        iqa
      ]
    );

    // 7. Atualiza timestamp de última leitura do sensor
    await pool.execute('UPDATE sensores SET ultima_leitura = NOW() WHERE id = ?', [idSensorNum]);

    // 8. Verificação e disparo automático de alerta
    const alerta = await verificarECriarAlerta(idSensorNum, iqa, dadosTratados);

    // 9. Resposta padronizada JSON (HTTP 201 Created)
    return res.status(201).json({
      sucesso: true,
      mensagem: 'Medição registrada com sucesso.',
      dados: {
        id: result.insertId,
        sensor_id: idSensorNum,
        iqa,
        classificacao,
        alerta_gerado: alerta !== null,
        alerta: alerta || undefined,
        created_at: new Date().toISOString()
      }
    });

  } catch (err) {
    console.error('Erro ao registrar medição via REST:', err);
    return res.status(500).json({ erro: 'Erro interno ao processar e registrar a medição.' });
  }
}

/**
 * GET /api/medicoes
 * Lista medições com filtros opcionais e paginação (Protegido por JWT)
 */
async function listar(req, res) {
  try {
    const { sensor_id, data_inicio, data_fim, pagina = 1, limite = 100 } = req.query;
    const offset = (Number(pagina) - 1) * Number(limite);

    let query = 'SELECT m.*, s.nome AS sensor_nome, s.localizacao FROM medicoes m JOIN sensores s ON m.sensor_id = s.id WHERE 1=1';
    const params = [];

    if (sensor_id) { query += ' AND m.sensor_id = ?'; params.push(Number(sensor_id)); }
    if (data_inicio) { query += ' AND m.created_at >= ?'; params.push(data_inicio); }
    if (data_fim)    { query += ' AND m.created_at <= ?'; params.push(`${data_fim} 23:59:59`); }

    query += ' ORDER BY m.created_at DESC LIMIT ? OFFSET ?';
    params.push(Number(limite), Number(offset));

    const [rows] = await pool.execute(query, params);

    let countQuery = 'SELECT COUNT(*) AS total FROM medicoes WHERE 1=1';
    const countParams = params.slice(0, -2);
    if (sensor_id) countQuery += ' AND sensor_id = ?';
    const [countRows] = await pool.execute(countQuery, countParams);

    res.json({
      medicoes: rows,
      total: countRows[0]?.total || 0,
      pagina: Number(pagina),
      limite: Number(limite)
    });
  } catch (err) {
    console.error('Erro ao listar medições:', err);
    res.status(500).json({ erro: 'Erro ao buscar medições.' });
  }
}

/**
 * GET /api/medicoes/atual
 * Retorna a leitura mais recente de cada sensor ativo e KPIs consolidados
 */
async function leituraAtual(req, res) {
  try {
    // 1. Leituras mais recentes por sensor ativo (garantindo 1 única linha por sensor e incluindo sensores sem medições)
    const [rows] = await pool.execute(`
      SELECT
        s.id AS sensor_id,
        s.nome AS sensor_nome,
        s.localizacao,
        s.latitude AS sensor_latitude,
        s.longitude AS sensor_longitude,
        s.ultima_leitura,
        m.id AS medicao_id,
        m.co2,
        m.pm25,
        m.pm10,
        m.co,
        m.temperatura,
        m.umidade,
        m.latitude,
        m.longitude,
        m.iqa,
        m.created_at
      FROM sensores s
      LEFT JOIN medicoes m ON m.id = (
        SELECT id FROM medicoes
        WHERE sensor_id = s.id
        ORDER BY created_at DESC, id DESC
        LIMIT 1
      )
      WHERE s.ativo = 1
      ORDER BY s.id
    `);

    // 2. Contadores gerais para os cards do dashboard
    const [[{ totalSensores }]] = await pool.execute('SELECT COUNT(*) AS totalSensores FROM sensores WHERE ativo = 1');
    const [[{ totalMedicoesHoje }]] = await pool.execute('SELECT COUNT(*) AS totalMedicoesHoje FROM medicoes WHERE DATE(created_at) = CURDATE()');
    const [[{ totalAlertasAtivos }]] = await pool.execute('SELECT COUNT(*) AS totalAlertasAtivos FROM alertas WHERE ativo = 1');

    // Enriquece sensores com classificação textual
    const sensoresEnriquecidos = rows.map(r => ({
      ...r,
      classificacao: r.iqa !== null && r.iqa !== undefined ? obterClassificacaoIQA(r.iqa) : 'Aguardando leitura',
      classe_css: r.iqa !== null && r.iqa !== undefined ? obterClasseIQA(r.iqa) : 'aguardando',
      tem_leitura: r.iqa !== null && r.iqa !== undefined
    }));

    // Sensores que possuem leitura válida para cálculo da média da cidade
    const sensoresComLeitura = rows.filter(r => r.iqa !== null && r.iqa !== undefined);

    if (sensoresComLeitura.length > 0) {
      const calcMedia = (campo) => {
        const vals = sensoresComLeitura.map(r => parseFloat(r[campo])).filter(v => !isNaN(v) && v !== null);
        return vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)) : null;
      };

      const iqaMedia = Math.round(calcMedia('iqa'));

      return res.json({
        sensores: sensoresEnriquecidos,
        iqa_cidade: iqaMedia,
        classificacao_cidade: obterClassificacaoIQA(iqaMedia),
        classe_cidade: obterClasseIQA(iqaMedia),
        total_sensores_ativos: totalSensores,
        total_medicoes_hoje: totalMedicoesHoje,
        total_alertas_ativos: totalAlertasAtivos,
        medias_cidade: {
          co2: calcMedia('co2'),
          pm25: calcMedia('pm25'),
          pm10: calcMedia('pm10'),
          co: calcMedia('co'),
          temperatura: calcMedia('temperatura'),
          umidade: calcMedia('umidade'),
          iqa: iqaMedia
        },
        atualizado_em: new Date().toISOString()
      });
    }

    res.json({
      sensores: sensoresEnriquecidos,
      iqa_cidade: null,
      classificacao_cidade: 'Aguardando leitura',
      classe_cidade: 'aguardando',
      total_sensores_ativos: totalSensores,
      total_medicoes_hoje: totalMedicoesHoje,
      total_alertas_ativos: totalAlertasAtivos,
      medias_cidade: { co2: null, pm25: null, pm10: null, co: null, temperatura: null, umidade: null, iqa: null },
      atualizado_em: new Date().toISOString()
    });
  } catch (err) {
    console.error('Erro leitura atual:', err);
    res.status(500).json({ erro: 'Erro ao buscar leitura atual.' });
  }
}

/**
 * GET /api/medicoes/historico24h
 * Retorna medições agrupadas por hora nas últimas 24h para gráficos dinâmicos
 */
async function historico24h(req, res) {
  try {
    const { sensor_id, poluente } = req.query;

    let query = `
      SELECT
        DATE_FORMAT(created_at, '%H:00') AS hora,
        ROUND(AVG(pm25), 1) AS pm25,
        ROUND(AVG(co2), 1) AS co2,
        ROUND(AVG(temperatura), 1) AS temperatura,
        ROUND(AVG(umidade), 1) AS umidade,
        ROUND(AVG(co), 2) AS co,
        ROUND(AVG(pm10), 1) AS pm10,
        ROUND(AVG(iqa), 0) AS iqa
      FROM medicoes
      WHERE created_at >= NOW() - INTERVAL 24 HOUR
    `;
    const params = [];
    if (sensor_id && sensor_id !== 'todos') {
      query += ' AND sensor_id = ?';
      params.push(Number(sensor_id));
    }
    query += ` GROUP BY HOUR(created_at), DATE_FORMAT(created_at, '%H:00') ORDER BY MIN(created_at) ASC`;

    const [rows] = await pool.execute(query, params);

    // Se um poluente específico foi requisitado, formata formato legado compatível
    if (poluente) {
      const dadosPoluente = rows.map(r => ({
        hora: r.hora,
        media: r[poluente] !== undefined ? r[poluente] : r.pm25
      }));
      return res.json({ dados: dadosPoluente, poluente, series_completas: rows });
    }

    res.json({ dados: rows, total_pontos: rows.length });
  } catch (err) {
    console.error('Erro historico24h:', err);
    res.status(500).json({ erro: 'Erro ao buscar histórico das últimas 24h.' });
  }
}

/**
 * GET /api/medicoes/semana
 * Retorna evolução diária dos últimos 7 dias para o gráfico semanal
 */
async function historicoSemana(req, res) {
  try {
    const { sensor_id } = req.query;

    let query = `
      SELECT
        DATE_FORMAT(created_at, '%d/%m') AS dia_formatado,
        DATE(created_at) AS data,
        CASE DAYOFWEEK(created_at)
          WHEN 1 THEN 'Dom'
          WHEN 2 THEN 'Seg'
          WHEN 3 THEN 'Ter'
          WHEN 4 THEN 'Qua'
          WHEN 5 THEN 'Qui'
          WHEN 6 THEN 'Sex'
          WHEN 7 THEN 'Sáb'
        END AS dia_semana,
        ROUND(AVG(iqa), 0) AS iqa_medio,
        ROUND(AVG(pm25), 1) AS pm25_medio,
        ROUND(AVG(co2), 1) AS co2_medio,
        ROUND(AVG(temperatura), 1) AS temp_media,
        ROUND(AVG(umidade), 1) AS umidade_media
      FROM medicoes
      WHERE created_at >= NOW() - INTERVAL 7 DAY
    `;
    const params = [];
    if (sensor_id && sensor_id !== 'todos') {
      query += ' AND sensor_id = ?';
      params.push(Number(sensor_id));
    }
    query += ` GROUP BY DATE(created_at), dia_formatado, dia_semana ORDER BY data ASC`;

    const [rows] = await pool.execute(query, params);
    res.json({ semana: rows });
  } catch (err) {
    console.error('Erro historicoSemana:', err);
    res.status(500).json({ erro: 'Erro ao buscar dados da semana.' });
  }
}

/**
 * GET /api/medicoes/alertas
 * Retorna alertas recentes para exibição pública no Dashboard
 */
async function alertasRecentes(req, res) {
  try {
    const [rows] = await pool.execute(`
      SELECT a.id, a.sensor_id, a.nivel, a.mensagem, a.iqa, a.ativo, a.created_at,
             s.nome AS sensor_nome, s.localizacao
      FROM alertas a
      JOIN sensores s ON a.sensor_id = s.id
      ORDER BY a.created_at DESC
      LIMIT 10
    `);

    res.json({ alertas: rows, total: rows.length });
  } catch (err) {
    console.error('Erro alertasRecentes:', err);
    res.status(500).json({ erro: 'Erro ao buscar alertas recentes.' });
  }
}

module.exports = {
  listar,
  leituraAtual,
  registrar,
  historico24h,
  historicoSemana,
  alertasRecentes,
  calcularIQA,
  obterClassificacaoIQA,
  obterClasseIQA,
  verificarECriarAlerta
};
