// ============================================================
// ArIA – Rota: Painel Administrativo
// Acesso restrito a administradores
// ============================================================
const express = require('express');
const router  = express.Router();
const { autenticar }     = require('../middleware/auth');
const { soAdmin }         = require('../middleware/perfil');
const { pool } = require('../config/database');
const { resolverAlerta, registrarLog } = require('../services/alertaService');

// Aplica autenticação e verificação de admin em todas as rotas
router.use(autenticar, soAdmin);

// GET /api/admin/stats – Estatísticas gerais do sistema
/**
 * @openapi
 * /api/admin/stats:
 *   get:
 *     tags:
 *       - Admin
 *     summary: Retorna estatísticas gerais (admin)
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Estatísticas retornadas
 *       401:
 *         description: Token ausente/expirado
 *       403:
 *         description: Acesso negado ou token inválido
 *       500:
 *         description: Erro no servidor
 */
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
/**
 * @openapi
 * /api/admin/usuarios:
 *   get:
 *     tags:
 *       - Admin
 *     summary: Lista usuários (admin)
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Usuários retornados
 *       401:
 *         description: Token ausente/expirado
 *       403:
 *         description: Acesso negado ou token inválido
 *       500:
 *         description: Erro no servidor
 */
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
/**
 * @openapi
 * /api/admin/usuarios/{id}:
 *   put:
 *     tags:
 *       - Admin
 *     summary: Atualiza dados de usuário (admin)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               perfil:
 *                 type: string
 *               ativo:
 *                 type: integer
 *               organizacao:
 *                 type: string
 *               cargo:
 *                 type: string
 *     responses:
 *       200:
 *         description: Usuário atualizado
 *       401:
 *         description: Token ausente/expirado
 *       403:
 *         description: Acesso negado ou token inválido
 *       500:
 *         description: Erro no servidor
 */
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
/**
 * @openapi
 * /api/admin/usuarios/{id}:
 *   delete:
 *     tags:
 *       - Admin
 *     summary: Remove usuário (admin)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Usuário removido
 *       400:
 *         description: Tentativa de excluir própria conta
 *       401:
 *         description: Token ausente/expirado
 *       403:
 *         description: Acesso negado ou token inválido
 *       500:
 *         description: Erro no servidor
 */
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

// GET /api/admin/alertas – Lista alertas com filtros
/**
 * @openapi
 * /api/admin/alertas:
 *   get:
 *     tags:
 *       - Admin
 *     summary: Lista alertas com filtros (admin)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [ativos, resolvidos, todos]
 *       - in: query
 *         name: nivel
 *         schema:
 *           type: string
 *           enum: [moderado, ruim, muito_ruim, critico]
 *       - in: query
 *         name: sensor_id
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Alertas retornados
 *       401:
 *         description: Token ausente/expirado
 *       403:
 *         description: Acesso negado ou token inválido
 *       500:
 *         description: Erro no servidor
 */
router.get('/alertas', async (req, res) => {
  try {
    const { status = 'ativos', nivel, sensor_id, limite = 50 } = req.query;

    let query = `
      SELECT a.*, s.nome AS sensor_nome 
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

    if (nivel) {
      query += ' AND a.nivel = ?';
      params.push(nivel);
    }

    if (sensor_id) {
      query += ' AND a.sensor_id = ?';
      params.push(sensor_id);
    }

    query += ' ORDER BY a.created_at DESC LIMIT ?';
    params.push(Math.max(1, Math.min(200, parseInt(limite, 10) || 50)));

    const [rows] = await pool.execute(query, params);
    res.json({ alertas: rows });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao listar alertas.' });
  }
});

// PUT /api/admin/alertas/:id/resolver – Marca alerta como resolvido
/**
 * @openapi
 * /api/admin/alertas/{id}/resolver:
 *   put:
 *     tags:
 *       - Admin
 *     summary: Marca alerta como resolvido (admin)
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Alerta resolvido
 *       401:
 *         description: Token ausente/expirado
 *       403:
 *         description: Acesso negado ou token inválido
 *       500:
 *         description: Erro no servidor
 */
router.put('/alertas/:id/resolver', async (req, res) => {
  try {
    const alertaId = parseInt(req.params.id, 10);
    if (Number.isNaN(alertaId)) {
      return res.status(400).json({ erro: 'ID inválido.' });
    }

    const sucesso = await resolverAlerta(alertaId, req.usuario?.id);
    if (!sucesso) {
      return res.status(404).json({ erro: 'Alerta não encontrado.' });
    }

    res.json({ sucesso: true, mensagem: 'Alerta resolvido com sucesso.' });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao resolver alerta.' });
  }
});


module.exports = router;
