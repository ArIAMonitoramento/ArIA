// ============================================================
// ArIA – Rota: Medições
// ============================================================
const express = require('express');
const router  = express.Router();
const { autenticar }      = require('../middleware/auth');
const { soGestor } = require('../middleware/perfil');
const { listar, leituraAtual, registrar, historico24h, validarRegistro, responderErrosValidacao } = require('../controllers/medicaoController');

/**
 * @openapi
 * /api/medicoes:
 *   get:
 *     tags:
 *       - Medições
 *     summary: Lista medições com filtros
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: sensor_id
 *         schema:
 *           type: integer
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
 *         description: Medições retornadas
 *       401:
 *         description: Token ausente/expirado
 *       403:
 *         description: Token inválido
 *       500:
 *         description: Erro no servidor
 */
router.get('/',           autenticar, listar);

/**
 * @openapi
 * /api/medicoes/atual:
 *   get:
 *     tags:
 *       - Medições
 *     summary: Retorna leitura mais recente de cada sensor ativo
 *     responses:
 *       200:
 *         description: Leituras atuais retornadas
 *       500:
 *         description: Erro no servidor
 */
router.get('/atual',      leituraAtual);

/**
 * @openapi
 * /api/medicoes/historico24h:
 *   get:
 *     tags:
 *       - Medições
 *     summary: Retorna médias horárias das últimas 24h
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
router.get('/historico24h', historico24h); // dados ambientais públicos (visitantes incluídos)

/**
 * @openapi
 * /api/medicoes/alertas/recentes:
 *   get:
 *     tags:
 *       - Medições
 *     summary: Retorna os alertas mais recentes para visualização no dashboard
 *     responses:
 *       200:
 *         description: Lista de alertas recentes
 *       500:
 *         description: Erro no servidor
 */
router.get('/alertas/recentes', async (req, res) => {
  try {
    const { pool } = require('../config/database');
    const [rows] = await pool.execute(`
      SELECT a.id, a.nivel, a.mensagem, a.iqa, a.created_at, s.nome AS sensor_nome
      FROM alertas a
      JOIN sensores s ON a.sensor_id = s.id
      WHERE a.ativo = 1
      ORDER BY a.created_at DESC
      LIMIT 10
    `);
    res.json({ alertas: rows });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar alertas recentes.' });
  }
});

/**
 * @openapi
 * /api/medicoes:
 *   post:
 *     tags:
 *       - Medições
 *     summary: Registra nova medição manual (gestor/admin)
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [sensor_id]
 *             properties:
 *               sensor_id:
 *                 type: integer
 *               pm25:
 *                 type: number
 *               pm10:
 *                 type: number
 *               co:
 *                 type: number
 *               temperatura:
 *                 type: number
 *               umidade:
 *                 type: number
 *     responses:
 *       201:
 *         description: Medição registrada
 *       400:
 *         description: Dados inválidos (sensor_id obrigatório, ao menos um poluente)
 *       401:
 *         description: Token ausente
 *       403:
 *         description: Perfil sem permissão
 *       500:
 *         description: Erro no servidor
 */
router.post('/', autenticar, soGestor, validarRegistro, responderErrosValidacao, registrar);

module.exports = router;
