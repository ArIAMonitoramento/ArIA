// ============================================================
// ArIA – Rota: IA (Gemini Flash)
// ============================================================
const express       = require('express');
const router        = express.Router();
const { autenticar }         = require('../middleware/auth');
const { soGestor }            = require('../middleware/perfil');
const geminiService = require('../services/geminiService');
const { pool }      = require('../config/database');

// POST /api/ia/chat – Chat interativo com a IA
/**
 * @openapi
 * /api/ia/chat:
 *   post:
 *     tags:
 *       - IA
 *     summary: Envia mensagem ao chat da IA
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [mensagem]
 *             properties:
 *               mensagem:
 *                 type: string
 *               contexto:
 *                 type: string
 *               historico:
 *                 type: array
 *                 items:
 *                   type: object
 *               parametros:
 *                 type: object
 *     responses:
 *       200:
 *         description: Resposta da IA retornada
 *       400:
 *         description: Mensagem obrigatória
 *       503:
 *         description: Chave da IA não configurada
 *       500:
 *         description: Serviço indisponível
 */
router.post('/chat', autenticar, async (req, res) => {
  try {
    const { mensagem, contexto, historico, parametros } = req.body;
    if (!mensagem) return res.status(400).json({ erro: 'Mensagem obrigatória.' });

    const resposta = await geminiService.chatIA(mensagem, contexto, historico || [], parametros);
    res.json({ sucesso: true, resposta });
  } catch (err) {
    console.error('Erro no chat IA:', err);
    if (err.message && err.message.includes('GEMINI_API_KEY')) {
      return res.status(503).json({ erro: 'GEMINI_API_KEY não configurada no backend.' });
    }
    res.status(500).json({ erro: 'Serviço de IA temporariamente indisponível.' });
  }
});

// GET /api/ia/analise – Análise automática do dashboard
/**
 * @openapi
 * /api/ia/analise:
 *   get:
 *     tags:
 *       - IA
 *     summary: Gera análise automática com dados recentes (requer login)
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Análise retornada
 *       503:
 *         description: Chave da IA não configurada
 *       500:
 *         description: Erro ao gerar análise
 */
router.get('/analise', autenticar, async (req, res) => {
  try {
    // Busca dados mais recentes do banco
    const [rows] = await pool.execute(`
      SELECT AVG(pm25) pm25, AVG(pm10) pm10,
             AVG(co) co, AVG(temperatura) temperatura,
             AVG(umidade) umidade, AVG(iqa) iqa
      FROM medicoes WHERE created_at >= NOW() - INTERVAL 1 HOUR
    `);

    const dados = rows[0];
    const analise = await geminiService.analisarDadosDashboard(dados);
    res.json({ sucesso: true, analise });
  } catch (err) {
    if (err.message && err.message.includes('GEMINI_API_KEY')) {
      return res.status(503).json({ erro: 'GEMINI_API_KEY não configurada no backend.' });
    }
    res.status(500).json({ erro: 'Erro ao gerar análise.' });
  }
});

// POST /api/ia/tendencias – Análise de tendências (gestor/admin)
/**
 * @openapi
 * /api/ia/tendencias:
 *   post:
 *     tags:
 *       - IA
 *     summary: Gera análise de tendências (gestor/admin)
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               dadosHistoricos:
 *                 type: object
 *               periodo:
 *                 type: string
 *     responses:
 *       200:
 *         description: Tendências retornadas
 *       401:
 *         description: Token ausente/expirado
 *       403:
 *         description: Acesso negado ou token inválido
 *       503:
 *         description: Chave da IA não configurada
 *       500:
 *         description: Erro ao analisar tendências
 */
router.post('/tendencias', autenticar, soGestor, async (req, res) => {
  try {
    const { dadosHistoricos, periodo } = req.body;
    const [rows] = await pool.execute(`
      SELECT AVG(pm25) pm25, AVG(pm10) pm10,
             AVG(iqa) iqa, AVG(temperatura) temperatura, AVG(umidade) umidade
      FROM medicoes WHERE created_at >= NOW() - INTERVAL 1 HOUR
    `);

    const analise = await geminiService.analiseTendencias(rows[0], dadosHistoricos, periodo);
    res.json({ sucesso: true, analise });
  } catch (err) {
    if (err.message && err.message.includes('GEMINI_API_KEY')) {
      return res.status(503).json({ erro: 'GEMINI_API_KEY não configurada no backend.' });
    }
    res.status(500).json({ erro: 'Erro ao analisar tendências.' });
  }
});

module.exports = router;
