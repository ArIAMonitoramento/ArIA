// ============================================================
// ArIA – Rota: Painel Administrativo
// Acesso restrito a administradores
// ============================================================
const express = require('express');
const router  = express.Router();
const { autenticar }     = require('../middleware/auth');
const { soAdmin }         = require('../middleware/perfil');
const { pool } = require('../config/database');

// Aplica autenticação e verificação de admin em todas as rotas
router.use(autenticar, soAdmin);

// GET /api/admin/stats – Estatísticas gerais do sistema
router.get('/stats', async (req, res) => {
  try {
    const [[{ usuarios }]]   = await pool.execute('SELECT COUNT(*) AS usuarios FROM usuarios');
    const [[{ sensores }]]   = await pool.execute('SELECT COUNT(*) AS sensores FROM sensores WHERE ativo = 1');
    const [[{ medicoesHoje }]] = await pool.execute(
      'SELECT COUNT(*) AS medicoesHoje FROM medicoes WHERE DATE(created_at) = CURDATE()'
    );
    const [[{ alertasAtivos }]] = await pool.execute(
      'SELECT COUNT(*) AS alertasAtivos FROM alertas WHERE ativo = 1'
    );

    res.json({ usuarios, sensores, medicoesHoje, alertasAtivos });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar estatísticas.' });
  }
});

// GET /api/admin/usuarios – Lista todos os usuários
router.get('/usuarios', async (req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, nome, email, perfil, organizacao, cargo, ativo, ultimo_acesso, created_at FROM usuarios ORDER BY created_at DESC'
    );
    res.json({ usuarios: rows });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao listar usuários.' });
  }
});

// PUT /api/admin/usuarios/:id – Atualiza perfil ou status de usuário
router.put('/usuarios/:id', async (req, res) => {
  try {
    const { perfil, ativo, organizacao, cargo } = req.body;
    await pool.execute(
      'UPDATE usuarios SET perfil=?, ativo=?, organizacao=?, cargo=? WHERE id=?',
      [perfil, ativo, organizacao, cargo, req.params.id]
    );
    res.json({ sucesso: true });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao atualizar usuário.' });
  }
});

// DELETE /api/admin/usuarios/:id – Remove usuário
router.delete('/usuarios/:id', async (req, res) => {
  try {
    // Não permite excluir a si mesmo
    if (parseInt(req.params.id) === req.usuario.id) {
      return res.status(400).json({ erro: 'Você não pode excluir sua própria conta.' });
    }
    await pool.execute('DELETE FROM usuarios WHERE id = ?', [req.params.id]);
    res.json({ sucesso: true });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao excluir usuário.' });
  }
});

// GET /api/admin/alertas – Lista alertas com suporte a filtro de status
router.get('/alertas', async (req, res) => {
  try {
    const { status = 'todos', sensor_id, limite = 100 } = req.query;
    let query = `
      SELECT a.*, s.nome AS sensor_nome, s.localizacao
      FROM alertas a
      JOIN sensores s ON a.sensor_id = s.id
      WHERE 1=1
    `;
    const params = [];

    if (status === 'ativos') {
      query += ' AND a.ativo = 1';
    } else if (status === 'resolvidos') {
      query += ' AND a.ativo = 0';
    }

    if (sensor_id) {
      query += ' AND a.sensor_id = ?';
      params.push(Number(sensor_id));
    }

    query += ' ORDER BY a.created_at DESC LIMIT ?';
    params.push(Number(limite));

    const [rows] = await pool.execute(query, params);
    res.json({ alertas: rows, total: rows.length });
  } catch (err) {
    console.error('Erro ao listar alertas admin:', err);
    res.status(500).json({ erro: 'Erro ao listar alertas.' });
  }
});

// PUT /api/admin/alertas/:id/resolver – Marca alerta como resolvido e registra auditoria
router.put('/alertas/:id/resolver', async (req, res) => {
  try {
    const alertaId = Number(req.params.id);
    const [result] = await pool.execute(
      'UPDATE alertas SET ativo = 0, resolvido_em = NOW() WHERE id = ?',
      [alertaId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ erro: 'Alerta não encontrado.' });
    }

    // Registra auditoria na tabela logs_sistema
    try {
      await pool.execute(
        `INSERT INTO logs_sistema (usuario_id, tipo, acao, detalhes, ip, created_at)
         VALUES (?, 'ok', 'Alerta resolvido', ?, ?, NOW())`,
        [
          req.usuario?.id || null,
          `Alerta #${alertaId} resolvido manualmente pelo administrador ${req.usuario?.nome || ''}.`,
          req.ip || '127.0.0.1'
        ]
      );
    } catch (logErr) {
      console.warn('Aviso: Falha ao registrar log de resolução:', logErr.message);
    }

    res.json({ sucesso: true, mensagem: 'Alerta resolvido com sucesso.' });
  } catch (err) {
    console.error('Erro ao resolver alerta:', err);
    res.status(500).json({ erro: 'Erro ao resolver alerta.' });
  }
});

module.exports = router;
