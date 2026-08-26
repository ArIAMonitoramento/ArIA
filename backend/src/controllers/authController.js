// ============================================================
// ArIA – Controller de Autenticação
// Gerencia login, cadastro e renovação de token JWT
// ============================================================

const bcrypt = require('bcryptjs');
const jwt    = require('jsonwebtoken');
const { pool } = require('../config/database');

// Gera token JWT com dados do usuário
function gerarToken(usuario) {
  const secret = process.env.JWT_SECRET || 'aria_jwt_dev_fallback_secret_camacari_2026';
  return jwt.sign(
    { id: usuario.id, email: usuario.email, perfil: usuario.perfil, nome: usuario.nome },
    secret,
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
}

/**
 * POST /api/auth/login
 * Autentica o usuário com email e senha
 */
async function login(req, res) {
  try {
    const { email, senha } = req.body;

    if (!email || !senha) {
      return res.status(400).json({ erro: 'E-mail e senha são obrigatórios.' });
    }

    // Busca usuário no banco
    const [rows] = await pool.execute(
      'SELECT id, nome, email, senha_hash, perfil, ativo FROM usuarios WHERE email = ?',
      [email.toLowerCase().trim()]
    );

    if (rows.length === 0) {
      return res.status(401).json({ erro: 'E-mail ou senha inválidos.' });
    }

    const usuario = rows[0];

    // Verifica se a conta está ativa
    if (!usuario.ativo) {
      return res.status(403).json({ erro: 'Conta inativa. Contate o administrador.' });
    }

    // Compara senha com hash armazenado
    const senhaValida = await bcrypt.compare(senha, usuario.senha_hash);
    if (!senhaValida) {
      return res.status(401).json({ erro: 'E-mail ou senha inválidos.' });
    }

    // Registra último acesso
    await pool.execute(
      'UPDATE usuarios SET ultimo_acesso = NOW() WHERE id = ?',
      [usuario.id]
    );

    // Gera token e retorna dados ao frontend
    const token = gerarToken(usuario);
    res.json({
      sucesso: true,
      token,
      usuario: {
        id:     usuario.id,
        nome:   usuario.nome,
        email:  usuario.email,
        perfil: usuario.perfil
      }
    });

  } catch (err) {
    console.error('Erro no login:', err);
    res.status(500).json({ erro: 'Erro ao processar login.' });
  }
}

/**
 * POST /api/auth/cadastro
 * Registra novo usuário no sistema
 */
async function cadastro(req, res) {
  try {
    const { nome, email, senha, perfil, organizacao, cargo, codigoAutorizacao, codigoAuth } = req.body;

    // Validações básicas
    if (!nome || !email || !senha) {
      return res.status(400).json({ erro: 'Nome, e-mail e senha são obrigatórios.' });
    }
    if (senha.length < 6) {
      return res.status(400).json({ erro: 'A senha deve ter no mínimo 6 caracteres.' });
    }

    // Impede criação arbitrária de admin via cadastro público
    if (perfil === 'admin') {
      return res.status(403).json({ erro: 'Contas de administrador só podem ser provisionadas pelo sistema ou por outro administrador.' });
    }

    // Verifica código de autorização para perfil de gestor
    if (perfil === 'gestor') {
      const codigoRecebido = (codigoAutorizacao || codigoAuth || '').trim();
      const codigoValido   = (process.env.CODIGO_AUTORIZACAO_GESTOR || '').trim();

      if (!codigoValido || codigoRecebido !== codigoValido) {
        return res.status(403).json({ erro: 'Código de autorização inválido para perfil de Gestor.' });
      }
    }

    // Verifica se e-mail já existe
    const [existente] = await pool.execute(
      'SELECT id FROM usuarios WHERE email = ?',
      [email.toLowerCase().trim()]
    );
    if (existente.length > 0) {
      return res.status(409).json({ erro: 'Este e-mail já está cadastrado.' });
    }

    // Cria hash da senha
    const senhaHash = await bcrypt.hash(senha, 12);

    // Insere usuário no banco
    const [resultado] = await pool.execute(
      `INSERT INTO usuarios (nome, email, senha_hash, perfil, organizacao, cargo, ativo, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, NOW())`,
      [
        nome.trim(),
        email.toLowerCase().trim(),
        senhaHash,
        perfil || 'usuario',
        organizacao || null,
        cargo || null
      ]
    );

    // Gera token e retorna
    const novoUsuario = {
      id:     resultado.insertId,
      nome:   nome.trim(),
      email:  email.toLowerCase().trim(),
      perfil: perfil || 'usuario'
    };
    const token = gerarToken(novoUsuario);

    res.status(201).json({
      sucesso: true,
      token,
      usuario: novoUsuario
    });

  } catch (err) {
    console.error('Erro no cadastro:', err);
    res.status(500).json({ erro: 'Erro ao processar cadastro.' });
  }
}

/**
 * GET /api/auth/me
 * Retorna dados do usuário autenticado
 */
async function perfil(req, res) {
  try {
    const [rows] = await pool.execute(
      'SELECT id, nome, email, perfil, organizacao, cargo, ultimo_acesso, created_at FROM usuarios WHERE id = ?',
      [req.usuario.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ erro: 'Usuário não encontrado.' });
    }
    res.json({ usuario: rows[0] });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar perfil.' });
  }
}

module.exports = { login, cadastro, perfil };
