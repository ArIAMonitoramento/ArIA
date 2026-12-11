// ============================================================
// ArIA – Rota: Contato
// ============================================================
const express = require('express');
const router  = express.Router();
const { pool } = require('../config/database');
const { enviarEmailContato } = require('../services/emailService');
const { limiteContato } = require('../middleware/rateLimit');

/**
 * POST /api/contato
 * Salva mensagem de contato no banco de dados e envia email
 */
/**
 * @openapi
 * /api/contato:
 *   post:
 *     tags:
 *       - Contato
 *     summary: Registra mensagem de contato
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [nome, email, mensagem]
 *             properties:
 *               nome:
 *                 type: string
 *               email:
 *                 type: string
 *               assunto:
 *                 type: string
 *               mensagem:
 *                 type: string
 *     responses:
 *       200:
 *         description: Mensagem recebida com sucesso
 *       400:
 *         description: Campos obrigatórios ausentes
 *       500:
 *         description: Erro no servidor
 */
router.post('/', limiteContato, async (req, res) => {
  try {
    const { nome, email, assunto, mensagem } = req.body;
    if (!nome || !email || !mensagem) {
      return res.status(400).json({ erro: 'Nome, e-mail e mensagem são obrigatórios.' });
    }
    if (typeof nome !== 'string' || typeof email !== 'string' || typeof mensagem !== 'string'
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
        || nome.length > 120 || email.length > 150 || mensagem.length > 5000) {
      return res.status(400).json({ erro: 'Dados inválidos. Verifique nome, e-mail e mensagem.' });
    }

    // Salva no banco de dados
    await pool.execute(
      'INSERT INTO contatos (nome, email, assunto, mensagem, created_at) VALUES (?, ?, ?, ?, NOW())',
      [nome.trim(), email.trim(), String(assunto || 'outro').slice(0, 100), mensagem.trim()]
    );

    // Envia email em background (não bloqueia a resposta)
    enviarEmailContato({ nome, email, assunto, mensagem }).catch(err => {
      console.error('Erro ao enviar email de contato:', err);
    });

    res.json({
      sucesso: true,
      mensagem: 'Mensagem recebida com sucesso! Entraremos em contato em breve.'
    });
  } catch (err) {
    console.error('Erro ao salvar contato:', err);
    res.status(500).json({ erro: 'Erro ao enviar mensagem.' });
  }
});

module.exports = router;
