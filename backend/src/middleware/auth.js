// ============================================================
// ArIA – Middleware de Autenticação JWT
// Verifica o token Bearer em requisições protegidas
// ============================================================

const jwt = require('jsonwebtoken');

/**
 * Middleware que verifica se o usuário está autenticado
 * Adiciona req.usuario com os dados do token decodificado
 */
function autenticar(req, res, next) {
  // Extrai o token do cabeçalho Authorization: Bearer <token>
  const authHeader = req.headers['authorization'];
  const token      = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ erro: 'Token de autenticação não fornecido.' });
  }

  const secret = process.env.JWT_SECRET || 'aria_jwt_dev_fallback_secret_camacari_2026';

  jwt.verify(token, secret, (err, decoded) => {
    if (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({ erro: 'Token expirado. Faça login novamente.' });
      }
      return res.status(403).json({ erro: 'Token inválido.' });
    }

    req.usuario = decoded; // { id, email, perfil, nome }
    next();
  });
}

module.exports = { autenticar };
