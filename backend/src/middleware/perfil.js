// ============================================================
// ArIA – Middleware de Controle de Acesso por Perfil
// Hierarquia: admin > gestor > usuario > visitante
// ============================================================

const HIERARQUIA = { visitante: 0, usuario: 1, gestor: 2, admin: 3 };

/**
 * Gera um middleware que exige um perfil mínimo de acesso.
 * @param {string} perfilMinimo - 'usuario', 'gestor' ou 'admin'
 */
function exigirPerfil(perfilMinimo) {
  return (req, res, next) => {
    const perfilUsuario = req.usuario?.perfil || 'visitante';
    const nivelUsuario  = HIERARQUIA[perfilUsuario] || 0;
    const nivelMinimo   = HIERARQUIA[perfilMinimo]  || 0;

    if (nivelUsuario < nivelMinimo) {
      return res.status(403).json({
        erro: `Acesso negado. Perfil mínimo necessário: ${perfilMinimo}.`
      });
    }

    next();
  };
}

// Atalhos mais legíveis
const soAdmin   = exigirPerfil('admin');
const soGestor  = exigirPerfil('gestor');
const soUsuario = exigirPerfil('usuario');

module.exports = { exigirPerfil, soAdmin, soGestor, soUsuario };
