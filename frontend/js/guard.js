/* ============================================================
   ArIA – Proteção de páginas restritas
   Uso: <body data-perfis="admin,gestor"> + <html class="guard-pendente">
   Valida o token em GET /api/auth/me; se falhar, volta para index.html.
   ============================================================ */
(function () {
  'use strict';
  const raiz = document.documentElement;

  function negar() {
    ['aria_token', 'aria_usuario', 'aria_perfil'].forEach((k) => {
      sessionStorage.removeItem(k);
      localStorage.removeItem(k);
    });
    window.location.replace('index.html');
  }

  async function validar() {
    const token = sessionStorage.getItem('aria_token') || localStorage.getItem('aria_token');
    if (!token) return negar();
    try {
      const resp = await fetch('/api/auth/me', { headers: { Authorization: 'Bearer ' + token } });
      if (!resp.ok) return negar();
      const { usuario } = await resp.json();
      const permitidos = (document.body.getAttribute('data-perfis') || '').split(',').map((p) => p.trim()).filter(Boolean);
      if (permitidos.length && !permitidos.includes(usuario.perfil)) {
        window.location.replace('dashboard.html');
        return;
      }
      // Mantém o perfil exibido no menu coerente com o servidor
      const armazenamento = localStorage.getItem('aria_token') ? localStorage : sessionStorage;
      armazenamento.setItem('aria_usuario', JSON.stringify({ id: usuario.id, nome: usuario.nome, email: usuario.email, perfil: usuario.perfil }));
      raiz.classList.remove('guard-pendente');
    } catch (e) {
      negar();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', validar);
  else validar();
})();
