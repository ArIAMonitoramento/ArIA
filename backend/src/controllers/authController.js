// ============================================================
// ArIA – Controller de Autenticação (JWT + 2FA OTP obrigatório)
// Fluxo: POST /login (e-mail+senha) → código OTP enviado →
//        POST /otp/validar (desafio + código) → JWT final.
// ============================================================
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/database');
const { obterSegredo } = require('../middleware/auth');
const { gerarEEnviarOTP, validarOTP, canaisDisponiveis, OTP_EXPIRY_MINUTES } = require('../services/otpService');

const EXPIRACAO_DESAFIO = `${OTP_EXPIRY_MINUTES}m`;

/** Token final de sessão (só emitido após validar o OTP). */
function gerarToken(usuario) {
  return jwt.sign(
    { id: usuario.id, email: usuario.email, perfil: usuario.perfil, nome: usuario.nome },
    obterSegredo(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
}

/** Token temporário da etapa 1 (não dá acesso à API). */
function gerarDesafio(usuarioId, canal) {
  return jwt.sign({ tipo: 'desafio_otp', id: usuarioId, canal }, obterSegredo(), { expiresIn: EXPIRACAO_DESAFIO });
}

function lerDesafio(token) {
  const dados = jwt.verify(token, obterSegredo());
  if (dados.tipo !== 'desafio_otp') throw new Error('Desafio inválido');
  return dados;
}

function mascararEmail(email) {
  const [usuario, dominio] = String(email).split('@');
  if (!dominio) return '***';
  return `${usuario.slice(0, 2)}${'*'.repeat(Math.max(1, usuario.length - 2))}@${dominio}`;
}

function iguaisSeguro(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** GET /api/auth/canais – canais de OTP realmente disponíveis. */
function canais(req, res) {
  res.json({ canais: canaisDisponiveis() });
}

/** POST /api/auth/login – etapa 1: valida credenciais e dispara o OTP. */
async function login(req, res) {
  try {
    const { email, senha } = req.body;
    const canal = req.body.canal || 'email';

    if (!email || !senha) {
      return res.status(400).json({ erro: 'E-mail e senha são obrigatórios.' });
    }
    if (!canaisDisponiveis()[canal]) {
      return res.status(400).json({ erro: 'Canal de envio indisponível. Use o e-mail.' });
    }

    const [rows] = await pool.execute(
      'SELECT id, nome, email, senha_hash, perfil, ativo FROM usuarios WHERE email = ?',
      [String(email).toLowerCase().trim()]
    );
    // Mensagem única para usuário inexistente ou senha errada (evita enumeração)
    if (rows.length === 0) return res.status(401).json({ erro: 'E-mail ou senha inválidos.' });

    const usuario = rows[0];
    if (!usuario.ativo) return res.status(403).json({ erro: 'Conta inativa. Contate o administrador.' });

    const senhaValida = await bcrypt.compare(senha, usuario.senha_hash);
    if (!senhaValida) return res.status(401).json({ erro: 'E-mail ou senha inválidos.' });

    const envio = await gerarEEnviarOTP(usuario.id, canal);
    if (!envio.sucesso) {
      return res.status(502).json({ erro: envio.mensagem || 'Não foi possível enviar o código de verificação.' });
    }

    return res.json({
      sucesso: true,
      requer_otp: true,
      desafio: gerarDesafio(usuario.id, canal),
      canal,
      destino: canal === 'email' ? mascararEmail(usuario.email) : 'seu WhatsApp cadastrado',
      expiresIn: envio.expiresIn
    });
  } catch (err) {
    console.error('Erro no login:', err);
    res.status(500).json({ erro: 'Erro ao processar login.' });
  }
}

/** POST /api/auth/otp/validar – etapa 2: confere o código e emite o JWT. */
async function validarOtpLogin(req, res) {
  try {
    const { desafio, codigo_otp } = req.body;
    let dados;
    try {
      dados = lerDesafio(desafio);
    } catch (e) {
      return res.status(401).json({ erro: 'Sessão de verificação expirada. Faça login novamente.' });
    }

    const resultado = await validarOTP(dados.id, codigo_otp, dados.canal || 'email');
    if (!resultado.valido) {
      return res.status(400).json({ erro: resultado.mensagem, tentativasRestantes: resultado.tentativasRestantes });
    }

    const [usuarios] = await pool.execute(
      'SELECT id, email, perfil, nome, ativo FROM usuarios WHERE id = ?',
      [dados.id]
    );
    if (usuarios.length === 0 || !usuarios[0].ativo) {
      return res.status(403).json({ erro: 'Conta indisponível.' });
    }
    const usuario = usuarios[0];
    await pool.execute('UPDATE usuarios SET ultimo_acesso = NOW() WHERE id = ?', [usuario.id]);

    res.json({
      sucesso: true,
      token: gerarToken(usuario),
      usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, perfil: usuario.perfil }
    });
  } catch (err) {
    console.error('Erro ao validar OTP:', err);
    res.status(500).json({ erro: 'Erro ao validar código.' });
  }
}

/** POST /api/auth/otp/reenviar – novo código para um desafio ainda válido. */
async function reenviarOtp(req, res) {
  try {
    let dados;
    try {
      dados = lerDesafio(req.body.desafio);
    } catch (e) {
      return res.status(401).json({ erro: 'Sessão de verificação expirada. Faça login novamente.' });
    }
    const envio = await gerarEEnviarOTP(dados.id, dados.canal || 'email');
    if (!envio.sucesso) return res.status(502).json({ erro: envio.mensagem });
    res.json({ sucesso: true, mensagem: envio.mensagem, expiresIn: envio.expiresIn });
  } catch (err) {
    console.error('Erro ao reenviar OTP:', err);
    res.status(500).json({ erro: 'Erro ao reenviar código.' });
  }
}

/** POST /api/auth/cadastro – cria conta (sem login automático: exige 2FA depois). */
async function cadastro(req, res) {
  try {
    const { nome, email, celular, senha, perfil, organizacao, cargo, codigoAutorizacao } = req.body;

    if (!nome || !email || !celular || !senha) {
      return res.status(400).json({ erro: 'Nome, e-mail, celular e senha são obrigatórios.' });
    }
    if (String(senha).length < 6) {
      return res.status(400).json({ erro: 'A senha deve ter no mínimo 6 caracteres.' });
    }
    if (!/^\+?[\d\s\-()]{10,20}$/.test(celular)) {
      return res.status(400).json({ erro: 'Celular inválido. Use formato: (11) 99999-9999 ou +55 11 99999-9999' });
    }

    const perfilFinal = ['usuario', 'gestor', 'admin'].includes(perfil) ? perfil : 'usuario';

    if (perfilFinal !== 'usuario') {
      const codigoValido = process.env.CODIGO_AUTORIZACAO_GESTOR;
      if (!codigoValido) {
        return res.status(503).json({ erro: 'Cadastro de gestor/administrador indisponível: código de autorização não configurado.' });
      }
      if (!iguaisSeguro(codigoAutorizacao, codigoValido)) {
        return res.status(403).json({ erro: 'Código de autorização inválido para este perfil.' });
      }
    }

    const emailNorm = String(email).toLowerCase().trim();
    const celularNorm = String(celular).replace(/\D/g, '');

    const [existente] = await pool.execute('SELECT id FROM usuarios WHERE email = ?', [emailNorm]);
    if (existente.length > 0) return res.status(409).json({ erro: 'Este e-mail já está cadastrado.' });

    const [celularExistente] = await pool.execute('SELECT id FROM usuarios WHERE celular = ?', [celularNorm]);
    if (celularExistente.length > 0) return res.status(409).json({ erro: 'Este celular já está cadastrado.' });

    const senhaHash = await bcrypt.hash(senha, 12);
    await pool.execute(
      `INSERT INTO usuarios (nome, email, celular, senha_hash, perfil, organizacao, cargo, ativo, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, NOW())`,
      [String(nome).trim(), emailNorm, celularNorm, senhaHash, perfilFinal, organizacao || null, cargo || null]
    );

    res.status(201).json({ sucesso: true, mensagem: 'Conta criada com sucesso. Faça login para continuar.' });
  } catch (err) {
    console.error('Erro no cadastro:', err);
    res.status(500).json({ erro: 'Erro ao processar cadastro.' });
  }
}

/** GET /api/auth/me */
async function perfil(req, res) {
  try {
    const [rows] = await pool.execute(
      'SELECT id, nome, email, perfil, organizacao, cargo, ultimo_acesso, created_at FROM usuarios WHERE id = ? AND ativo = 1',
      [req.usuario.id]
    );
    if (rows.length === 0) return res.status(404).json({ erro: 'Usuário não encontrado.' });
    res.json({ usuario: rows[0] });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar perfil.' });
  }
}

module.exports = { login, validarOtpLogin, reenviarOtp, cadastro, perfil, canais, gerarToken, gerarDesafio };
