// ArIA – Middleware de autenticação JWT
// O segredo é obrigatório: não existe valor padrão.
const jwt = require('jsonwebtoken');

function obterSegredo() {
  const segredo = process.env.JWT_SECRET;
  if (!segredo) {
    throw new Error('JWT_SECRET não definido. Configure a variável de ambiente antes de iniciar.');
  }
  return segredo;
}

/** Falha na inicialização se o segredo não existir (chamado pelo server.js). */
function validarConfiguracaoJWT() {
  const segredo = obterSegredo();
  if (segredo.length < 32) {
    throw new Error('JWT_SECRET muito curto: use ao menos 32 caracteres (ex.: openssl rand -hex 48).');
  }
}

function autenticar(req, res, next) {
  const authHeader = req.headers['authorization'] || '';
  const [esquema, token] = authHeader.split(' ');

  if (esquema !== 'Bearer' || !token) {
    return res.status(401).json({ erro: 'Token de autenticação não fornecido.' });
  }

  jwt.verify(token, obterSegredo(), (err, decoded) => {
    if (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({ erro: 'Token expirado. Faça login novamente.' });
      }
      return res.status(403).json({ erro: 'Token inválido.' });
    }
    // Tokens de desafio (etapa 1 do 2FA) não dão acesso à API
    if (decoded.tipo === 'desafio_otp') {
      return res.status(403).json({ erro: 'Conclua a verificação em duas etapas.' });
    }
    req.usuario = decoded;
    next();
  });
}

/** Autenticação opcional: preenche req.usuario se houver token válido. */
function autenticarOpcional(req, res, next) {
  const [esquema, token] = (req.headers['authorization'] || '').split(' ');
  if (esquema !== 'Bearer' || !token) return next();
  try {
    const decoded = jwt.verify(token, obterSegredo());
    if (decoded.tipo !== 'desafio_otp') req.usuario = decoded;
  } catch (e) { /* ignora: segue como visitante */ }
  next();
}

module.exports = { autenticar, autenticarOpcional, obterSegredo, validarConfiguracaoJWT };
