// ============================================================
// ArIA – Rota: Contato
// ============================================================
const express = require('express');
const router  = express.Router();
const { pool } = require('../config/database');
const { enviarEmailContato } = require('../services/emailService');

/**
 * POST /api/contato
 * Salva mensagem de contato no banco de dados e envia email
 */
router.post('/', async (req, res) => {
  try {
    const { nome, email, assunto, mensagem } = req.body;
    if (!nome || !email || !mensagem) {
      return res.status(400).json({ erro: 'Nome, e-mail e mensagem são obrigatórios.' });
    }

    // Salva no banco de dados
    await pool.execute(
      'INSERT INTO contatos (nome, email, assunto, mensagem, created_at) VALUES (?, ?, ?, ?, NOW())',
      [nome.trim(), email.trim(), assunto || 'outro', mensagem.trim()]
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
