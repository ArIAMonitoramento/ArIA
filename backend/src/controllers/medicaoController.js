// ============================================================
// ArIA – Controller de Medições
// Gerencia leituras dos sensores IoT
// ============================================================

const { pool } = require('../config/database');

/**
 * Calcula o IQA (Índice de Qualidade do Ar) com base nos poluentes
 * Segue metodologia CONAMA Resolução 491/2018
 */
function calcularIQA(pm25, pm10, co2, co) {
  // Tabela simplificada de breakpoints
  const calcular = (valor, faixas) => {
    for (const [limite, iqa] of faixas) {
      if (valor <= limite) return iqa;
    }
    return 201; // péssimo
  };

  const iqaPM25 = calcular(pm25, [[12,40],[35.4,80],[55.4,120],[150.4,200]]);
  const iqaPM10 = calcular(pm10, [[54,40],[154,80],[254,120],[354,200]]);
  const iqaCO   = calcular(co,   [[4.4,40],[9.4,80],[12.4,120],[15.4,200]]);

  // IQA final = maior dos poluentes individuais
  return Math.max(iqaPM25, iqaPM10, iqaCO);
}

/**
 * GET /api/medicoes
 * Lista medições com filtros opcionais: sensor_id, data_inicio, data_fim, poluente
 */
async function listar(req, res) {
  try {
    const { sensor_id, data_inicio, data_fim, pagina = 1, limite = 100 } = req.query;
    const offset = (pagina - 1) * limite;

    let query  = 'SELECT m.*, s.nome AS sensor_nome FROM medicoes m JOIN sensores s ON m.sensor_id = s.id WHERE 1=1';
    const params = [];

    if (sensor_id) { query += ' AND m.sensor_id = ?'; params.push(sensor_id); }
    if (data_inicio) { query += ' AND m.created_at >= ?'; params.push(data_inicio); }
    if (data_fim)    { query += ' AND m.created_at <= ?'; params.push(data_fim + ' 23:59:59'); }

    query += ' ORDER BY m.created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limite), parseInt(offset));

    const [rows] = await pool.execute(query, params);

    // Conta total para paginação
    let countQuery = 'SELECT COUNT(*) AS total FROM medicoes WHERE 1=1';
    const countParams = params.slice(0, -2); // remove LIMIT e OFFSET
    if (sensor_id) countQuery += ' AND sensor_id = ?';
    const [countRows] = await pool.execute(countQuery.replace(' FROM medicoes m JOIN sensores s ON m.sensor_id = s.id',''), countParams);

    res.json({ medicoes: rows, total: countRows[0]?.total || 0 });
  } catch (err) {
    console.error('Erro ao listar medições:', err);
    res.status(500).json({ erro: 'Erro ao buscar medições.' });
  }
}

/**
 * GET /api/medicoes/atual
 * Retorna a leitura mais recente de cada sensor ativo
 */
async function leituraAtual(req, res) {
  try {
    const [rows] = await pool.execute(`
      SELECT m.*, s.nome AS sensor_nome, s.localizacao, s.latitude, s.longitude
      FROM medicoes m
      INNER JOIN (
        SELECT sensor_id, MAX(created_at) AS ultima
        FROM medicoes
        GROUP BY sensor_id
      ) ult ON m.sensor_id = ult.sensor_id AND m.created_at = ult.ultima
      JOIN sensores s ON m.sensor_id = s.id AND s.ativo = 1
      ORDER BY s.id
    `);

    // Calcula IQA médio da cidade
    if (rows.length > 0) {
      const iqaMedia = Math.round(rows.reduce((acc, r) => acc + (r.iqa || 0), 0) / rows.length);
      return res.json({ sensores: rows, iqa_cidade: iqaMedia });
    }

    res.json({ sensores: [], iqa_cidade: 0 });
  } catch (err) {
    console.error('Erro leitura atual:', err);
    res.status(500).json({ erro: 'Erro ao buscar leitura atual.' });
  }
}

/**
 * POST /api/medicoes
 * Registra nova medição (normalmente chamado pelo serviço MQTT)
 */
async function registrar(req, res) {
  try {
    const { sensor_id, co2, pm25, pm10, co, temperatura, umidade, latitude, longitude } = req.body;

    if (!sensor_id) {
      return res.status(400).json({ erro: 'sensor_id é obrigatório.' });
    }

    // Calcula o IQA com base nos valores
    const iqa = calcularIQA(
      parseFloat(pm25) || 0,
      parseFloat(pm10) || 0,
      parseFloat(co2)  || 0,
      parseFloat(co)   || 0
    );

    const [result] = await pool.execute(
      `INSERT INTO medicoes (sensor_id, co2, pm25, pm10, co, temperatura, umidade, latitude, longitude, iqa, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [sensor_id, co2, pm25, pm10, co, temperatura, umidade, latitude, longitude, iqa]
    );

    // Atualiza última leitura do sensor
    await pool.execute('UPDATE sensores SET ultima_leitura = NOW() WHERE id = ?', [sensor_id]);

    res.status(201).json({ sucesso: true, id: result.insertId, iqa });
  } catch (err) {
    console.error('Erro ao registrar medição:', err);
    res.status(500).json({ erro: 'Erro ao registrar medição.' });
  }
}

/**
 * GET /api/medicoes/historico24h
 * Retorna medições agrupadas por hora nas últimas 24h para gráficos
 */
async function historico24h(req, res) {
  try {
    const { sensor_id, poluente = 'co2' } = req.query;
    const colunasValidas = ['co2','pm25','pm10','co','temperatura','umidade','iqa'];

    if (!colunasValidas.includes(poluente)) {
      return res.status(400).json({ erro: 'Poluente inválido.' });
    }

    let query = `
      SELECT
        DATE_FORMAT(created_at, '%H:00') AS hora,
        ROUND(AVG(${poluente}), 2) AS media,
        MIN(${poluente}) AS minimo,
        MAX(${poluente}) AS maximo
      FROM medicoes
      WHERE created_at >= NOW() - INTERVAL 24 HOUR
    `;
    const params = [];
    if (sensor_id) { query += ' AND sensor_id = ?'; params.push(sensor_id); }
    query += ` GROUP BY HOUR(created_at) ORDER BY created_at ASC`;

    const [rows] = await pool.execute(query, params);
    res.json({ dados: rows, poluente });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar histórico.' });
  }
}

module.exports = { listar, leituraAtual, registrar, historico24h, calcularIQA };
