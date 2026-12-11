// ============================================================
// ArIA – Rota: Histórico Externo
// Dados de entidades parceiras (não identificadas na interface)
// Acesso restrito a gestores e administradores
// ============================================================
const express    = require('express');
const router     = express.Router();
const { autenticar }      = require('../middleware/auth');
const { soGestor }         = require('../middleware/perfil');
const { pool }   = require('../config/database');

/**
 * GET /api/historico
 * Lista medições históricas com filtros avançados
 * Somente gestor e admin podem acessar dados das fontes externas
 */
/**
 * @openapi
 * /api/historico:
 *   get:
 *     tags:
 *       - Histórico
 *     summary: Lista dados históricos agregados por dia
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: sensor_id
 *         schema:
 *           type: integer
 *       - in: query
 *         name: poluente
 *         schema:
 *           type: string
 *           enum: [pm25, pm10, co, temperatura, umidade, iqa]
 *       - in: query
 *         name: periodo
 *         schema:
 *           type: string
 *       - in: query
 *         name: data_inicio
 *         schema:
 *           type: string
 *       - in: query
 *         name: data_fim
 *         schema:
 *           type: string
 *       - in: query
 *         name: pagina
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limite
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Histórico retornado
 *       400:
 *         description: Poluente inválido
 *       401:
 *         description: Token ausente/expirado
 *       403:
 *         description: Token inválido
 *       500:
 *         description: Erro no servidor
 */
router.get('/', autenticar, async (req, res) => {
  try {
    const {
      sensor_id,
      poluente   = 'pm25',
      periodo    = '30d',
      data_inicio,
      data_fim,
      pagina     = 1,
      limite     = 500
    } = req.query;

    const offset = (parseInt(pagina) - 1) * parseInt(limite);

    // Calcula intervalo baseado no período selecionado
    const intervalos = { '7d': 7, '30d': 30, '90d': 90, '180d': 180, '365d': 365 };
    const dias = intervalos[periodo] || 30;

    const colunasValidas = ['pm25','pm10','co','temperatura','umidade','iqa'];
    if (!colunasValidas.includes(poluente)) {
      return res.status(400).json({ erro: 'Poluente inválido.' });
    }

    let query = `
      SELECT
        DATE(created_at) AS data,
        ROUND(AVG(${poluente}), 2) AS media,
        ROUND(MIN(${poluente}), 2) AS minimo,
        ROUND(MAX(${poluente}), 2) AS maximo,
        COUNT(*) AS leituras
      FROM medicoes
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
    `;
    const params = [dias];

    if (sensor_id) { query += ' AND sensor_id = ?'; params.push(sensor_id); }
    if (data_inicio) { query += ' AND created_at >= ?'; params.push(data_inicio); }
    if (data_fim)    { query += ' AND created_at <= ?'; params.push(data_fim + ' 23:59:59'); }

    query += ' GROUP BY DATE(created_at) ORDER BY data ASC';

    const [rows] = await pool.execute(query, params);
    res.json({ dados: rows, poluente, periodo });

  } catch (err) {
    console.error('Erro no histórico:', err);
    res.status(500).json({ erro: 'Erro ao buscar histórico.' });
  }
});

/**
 * GET /api/historico/externo
 * Retorna dados históricos de fontes externas (sem identificar a fonte)
 * RESTRITO: somente gestores e admins
 *
 * Os dados são armazenados com fonte_id (1, 2, 3) sem nomear as entidades.
 * No frontend são chamados de "Referência histórica", "Fonte A", etc.
 */
/**
 * @openapi
 * /api/historico/externo:
 *   get:
 *     tags:
 *       - Histórico
 *     summary: Retorna histórico externo (gestor/admin)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: fonte_id
 *         schema:
 *           type: integer
 *       - in: query
 *         name: poluente
 *         schema:
 *           type: string
 *           enum: [pm25, pm10, co, iqa]
 *       - in: query
 *         name: data_inicio
 *         schema:
 *           type: string
 *       - in: query
 *         name: data_fim
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Histórico externo retornado
 *       400:
 *         description: Poluente inválido
 *       401:
 *         description: Token ausente/expirado
 *       403:
 *         description: Acesso negado ou token inválido
 *       500:
 *         description: Erro no servidor
 */
router.get('/externo', autenticar, soGestor, async (req, res) => {
  try {
    const { fonte_id, poluente = 'pm25', data_inicio, data_fim } = req.query;

    const colunasValidas = ['pm25','pm10','co','iqa'];
    if (!colunasValidas.includes(poluente)) {
      return res.status(400).json({ erro: 'Poluente inválido.' });
    }

    let query = `
      SELECT
        DATE(data_referencia) AS data,
        ROUND(AVG(${poluente}), 2) AS media
      FROM historico_externo
      WHERE 1=1
    `;
    const params = [];

    if (fonte_id) { query += ' AND fonte_id = ?'; params.push(fonte_id); }
    if (data_inicio) { query += ' AND data_referencia >= ?'; params.push(data_inicio); }
    if (data_fim)    { query += ' AND data_referencia <= ?'; params.push(data_fim); }

    query += ' GROUP BY DATE(data_referencia) ORDER BY data ASC';

    const [rows] = await pool.execute(query, params);
    res.json({ dados: rows, poluente });

  } catch (err) {
    console.error('Erro no histórico externo:', err);
    res.status(500).json({ erro: 'Erro ao buscar dados históricos externos.' });
  }
});

/**
 * GET /api/historico/distribuicao
 * Distribuição de qualidade do ar por período (para gráfico de rosca)
 */
/**
 * @openapi
 * /api/historico/distribuicao:
 *   get:
 *     tags:
 *       - Histórico
 *     summary: Retorna distribuição por classificação de IQA
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: sensor_id
 *         schema:
 *           type: integer
 *       - in: query
 *         name: dias
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Distribuição retornada
 *       401:
 *         description: Token ausente/expirado
 *       403:
 *         description: Token inválido
 *       500:
 *         description: Erro no servidor
 */
router.get('/distribuicao', autenticar, async (req, res) => {
  try {
    const { sensor_id, dias = 30 } = req.query;

    let query = `
      SELECT
        CASE
          WHEN iqa <= 40  THEN 'boa'
          WHEN iqa <= 80  THEN 'moderada'
          WHEN iqa <= 120 THEN 'ruim'
          WHEN iqa <= 200 THEN 'muito_ruim'
          ELSE 'pessima'
        END AS classificacao,
        COUNT(*) AS total,
        ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER(), 1) AS percentual
      FROM medicoes
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
    `;
    const params = [parseInt(dias)];

    if (sensor_id) { query += ' AND sensor_id = ?'; params.push(sensor_id); }
    query += ' GROUP BY classificacao ORDER BY total DESC';

    const [rows] = await pool.execute(query, params);
    res.json({ distribuicao: rows });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar distribuição.' });
  }
});


// GET /api/historico/semana – IQA médio por dia nos últimos 7 dias (público)
/**
 * @openapi
 * /api/historico/semana:
 *   get:
 *     tags:
 *       - Histórico
 *     summary: Média diária do IQA nos últimos 7 dias (dados públicos)
 *     responses:
 *       200:
 *         description: Lista de dias com IQA médio (vazia se não houver leituras)
 */
router.get('/semana', async (req, res) => {
  try {
    const [rows] = await pool.execute(`
      SELECT DATE(created_at) AS data, ROUND(AVG(iqa)) AS iqa_medio, COUNT(*) AS leituras
      FROM medicoes
      WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY) AND iqa IS NOT NULL
      GROUP BY DATE(created_at) ORDER BY data ASC
    `);
    res.json({ dados: rows });
  } catch (err) {
    console.error('Erro no histórico semanal:', err);
    res.status(500).json({ erro: 'Erro ao buscar histórico semanal.' });
  }
});

module.exports = router;
