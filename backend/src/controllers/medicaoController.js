// ============================================================
// ArIA – Controller de Medições (leituras das estações)
// Poluentes: PM2.5, PM10 e CO. Sem CO₂.
// ============================================================
const { body, validationResult } = require('express-validator');
const { pool } = require('../config/database');
const { processarAlertaMedicao } = require('../services/alertaService');
const { FAIXAS_CONAMA, calcularSubIndice, calcularIQA } = require('../services/iqaService');

const COLUNAS_VALIDAS = ['pm25', 'pm10', 'co', 'temperatura', 'umidade', 'iqa'];

// ── Validação do POST /api/medicoes ──────────────────────────
const vazioParaIndefinido = (v) => (v === '' ? undefined : v);
const numeroOpcional = (campo, opcoes) =>
  body(campo).customSanitizer(vazioParaIndefinido).optional({ values: 'null' })
    .isFloat(opcoes).withMessage(`'${campo}' deve ser um número válido.`).toFloat();

const validarRegistro = [
  body('sensor_id').exists({ values: 'falsy' }).withMessage('sensor_id é obrigatório.')
    .bail().isInt({ min: 1 }).withMessage('sensor_id deve ser um número inteiro válido.').toInt(),
  numeroOpcional('pm25', { min: 0, max: 1000 }),
  numeroOpcional('pm10', { min: 0, max: 2000 }),
  numeroOpcional('co', { min: 0, max: 100 }),
  numeroOpcional('temperatura', { min: -10, max: 60 }),
  numeroOpcional('umidade', { min: 0, max: 100 }),
  body().custom((_, { req }) => {
    const b = req.body;
    const temPoluente = ['pm25', 'pm10', 'co'].some((c) => b[c] !== undefined && b[c] !== null && b[c] !== '');
    if (!temPoluente) throw new Error('Informe ao menos um poluente (pm25, pm10 ou co).');
    return true;
  })
];

function responderErrosValidacao(req, res, next) {
  const erros = validationResult(req);
  if (!erros.isEmpty()) {
    return res.status(400).json({ erro: erros.array()[0].msg, detalhes: erros.array().map((e) => ({ campo: e.path, mensagem: e.msg })) });
  }
  next();
}

// ── Handlers ─────────────────────────────────────────────────
async function listar(req, res) {
  try {
    const { sensor_id, data_inicio, data_fim, pagina = 1, limite = 100 } = req.query;
    const limiteNum = Math.max(1, Math.min(1000, parseInt(limite, 10) || 100));
    const offset = Math.max(0, ((parseInt(pagina, 10) || 1) - 1) * limiteNum);

    let filtros = ' WHERE 1=1';
    const params = [];
    if (sensor_id) { filtros += ' AND m.sensor_id = ?'; params.push(sensor_id); }
    if (data_inicio) { filtros += ' AND m.created_at >= ?'; params.push(data_inicio); }
    if (data_fim) { filtros += ' AND m.created_at <= ?'; params.push(`${data_fim} 23:59:59`); }

    const [rows] = await pool.execute(
      `SELECT m.id, m.sensor_id, m.pm25, m.pm10, m.co, m.temperatura, m.umidade, m.iqa,
              m.data_leitura, m.created_at, s.nome AS sensor_nome
       FROM medicoes m JOIN sensores s ON m.sensor_id = s.id${filtros}
       ORDER BY m.created_at DESC LIMIT ? OFFSET ?`,
      [...params, limiteNum, offset]
    );
    const [contagem] = await pool.execute(`SELECT COUNT(*) AS total FROM medicoes m${filtros}`, params);
    res.json({ medicoes: rows, total: contagem[0]?.total || 0 });
  } catch (err) {
    console.error('Erro ao listar medições:', err);
    res.status(500).json({ erro: 'Erro ao buscar medições.' });
  }
}

/** Última leitura de cada estação ativa. iqa_cidade é null quando não há leituras. */
async function leituraAtual(req, res) {
  try {
    const [rows] = await pool.execute(`
      SELECT s.id AS sensor_id, s.nome AS sensor_nome, s.localizacao,
             s.latitude AS sensor_latitude, s.longitude AS sensor_longitude,
             s.ativo, s.ultima_leitura,
             m.id AS medicao_id, m.pm25, m.pm10, m.co, m.temperatura, m.umidade, m.iqa,
             m.data_leitura, m.created_at
      FROM sensores s
      LEFT JOIN (
        SELECT m1.* FROM medicoes m1
        INNER JOIN (SELECT sensor_id, MAX(id) AS max_id FROM medicoes GROUP BY sensor_id) ult
          ON m1.id = ult.max_id
      ) m ON s.id = m.sensor_id
      WHERE s.ativo = 1
      ORDER BY s.id ASC`);

    const comIqa = rows.filter((r) => r.iqa !== null && r.iqa !== undefined);
    const iqaCidade = comIqa.length
      ? Math.round(comIqa.reduce((acc, r) => acc + Number(r.iqa), 0) / comIqa.length)
      : null;

    res.json({ sensores: rows, iqa_cidade: iqaCidade });
  } catch (err) {
    console.error('Erro leitura atual:', err);
    res.status(500).json({ erro: 'Erro ao buscar leitura atual.' });
  }
}

/** POST /api/medicoes – registro manual por gestor/admin (a coleta automática usa apiService). */
async function registrar(req, res) {
  try {
    const { sensor_id, pm25, pm10, co, temperatura, umidade } = req.body;
    const valor = (v) => (v === undefined || v === '' ? null : v);

    const [estacoes] = await pool.execute('SELECT id, ativo FROM sensores WHERE id = ?', [sensor_id]);
    if (estacoes.length === 0) return res.status(404).json({ erro: 'Estação não encontrada.' });

    const iqa = calcularIQA(valor(pm25), valor(pm10), valor(co));

    const [result] = await pool.execute(
      `INSERT INTO medicoes (sensor_id, pm25, pm10, co, temperatura, umidade, iqa, data_leitura, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [sensor_id, valor(pm25), valor(pm10), valor(co), valor(temperatura), valor(umidade), iqa]
    );
    await pool.execute('UPDATE sensores SET ultima_leitura = NOW() WHERE id = ?', [sensor_id]);

    let alerta = null;
    try {
      alerta = await processarAlertaMedicao(sensor_id, iqa, { pm25: valor(pm25), pm10: valor(pm10), co: valor(co) });
    } catch (alertaErr) {
      console.error('Erro ao processar alertas ambientais:', alertaErr.message);
    }

    res.status(201).json({ sucesso: true, id: result.insertId, iqa, alerta });
  } catch (err) {
    // Registra a causa real (código/mensagem do MySQL) para diagnóstico
    console.error('Erro ao registrar medição:', err.code || '', err.sqlMessage || err.message);
    res.status(500).json({ erro: 'Erro ao registrar medição.' });
  }
}

/** Médias horárias das últimas 24 h (público: dados ambientais abertos). */
async function historico24h(req, res) {
  try {
    const { sensor_id, poluente = 'pm25' } = req.query;
    if (!COLUNAS_VALIDAS.includes(poluente)) return res.status(400).json({ erro: 'Poluente inválido.' });

    let query = `
      SELECT DATE_FORMAT(created_at, '%H:00') AS hora,
             DATE_FORMAT(created_at, '%Y-%m-%d %H:00') AS data_hora_grupo,
             ROUND(AVG(${poluente}), 2) AS media,
             ROUND(MIN(${poluente}), 2) AS minimo,
             ROUND(MAX(${poluente}), 2) AS maximo,
             COUNT(*) AS total_amostras
      FROM medicoes
      WHERE created_at >= NOW() - INTERVAL 24 HOUR`;
    const params = [];
    if (sensor_id) { query += ' AND sensor_id = ?'; params.push(sensor_id); }
    query += ` GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d %H:00'), DATE_FORMAT(created_at, '%H:00')
               ORDER BY data_hora_grupo ASC`;

    const [rows] = await pool.execute(query, params);
    res.json({ dados: rows, poluente });
  } catch (err) {
    console.error('Erro ao buscar histórico 24h:', err);
    res.status(500).json({ erro: 'Erro ao buscar histórico.' });
  }
}

module.exports = {
  listar, leituraAtual, registrar, historico24h,
  validarRegistro, responderErrosValidacao,
  calcularIQA, calcularSubIndice, FAIXAS_CONAMA
};
