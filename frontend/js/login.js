/* ============================================================
   ArIA – Login com verificação em duas etapas (2FA por OTP)
   Etapa 1: e-mail + senha → servidor envia o código
   Etapa 2: código de 6 dígitos → servidor devolve o JWT
   Sem modo demo: se o servidor não responder, mostramos o erro real.
   ============================================================ */

const estadoLogin = { desafio: null, lembrar: false };

function el(id) { return document.getElementById(id); }

function mostrarErro(texto) {
  const msg = el('msgErro');
  msg.textContent = texto;
  msg.classList.add('visivel');
}
function limparErro() { el('msgErro').classList.remove('visivel'); }

function selecionarPerfil(elemento, tipo) {
  document.querySelectorAll('.perfil-opcao').forEach((o) => o.classList.remove('selecionado'));
  elemento.classList.add('selecionado');
  el('tipoPerfil').value = tipo;
}

function alternarEtapa(mostrarOtp) {
  el('formLogin').hidden = mostrarOtp;
  el('formOtp').hidden = !mostrarOtp;
  if (mostrarOtp) el('inputOtp').focus();
}

async function pedirJSON(url, corpo) {
  const resposta = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo)
  });
  const dados = await resposta.json().catch(() => ({}));
  return { ok: resposta.ok, status: resposta.status, dados };
}

function mensagemDeConexao() {
  return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
}

async function fazerLogin(evento) {
  evento.preventDefault();
  limparErro();

  const btn = el('btnEntrar');
  btn.textContent = 'Verificando...';
  btn.disabled = true;

  try {
    const canal = (document.querySelector('input[name="canalOtp"]:checked') || {}).value || 'email';
    estadoLogin.lembrar = el('lembrarMe').checked;
    const { ok, dados } = await pedirJSON('/api/auth/login', {
      email: el('inputEmail').value,
      senha: el('inputSenha').value,
      canal
    });

    if (ok && dados.requer_otp) {
      estadoLogin.desafio = dados.desafio;
      el('otpInfo').textContent = `Enviamos um código de 6 dígitos para ${dados.destino}. Ele vale por poucos minutos.`;
      alternarEtapa(true);
    } else {
      mostrarErro(dados.erro || 'E-mail ou senha incorretos.');
    }
  } catch (erro) {
    console.error('[ArIA] Falha de conexão no login:', erro);
    mostrarErro(mensagemDeConexao());
  } finally {
    btn.textContent = 'Entrar na plataforma';
    btn.disabled = false;
  }
}

async function validarCodigo(evento) {
  evento.preventDefault();
  limparErro();

  const btn = el('btnOtp');
  btn.textContent = 'Validando...';
  btn.disabled = true;

  try {
    const { ok, dados } = await pedirJSON('/api/auth/otp/validar', {
      desafio: estadoLogin.desafio,
      codigo_otp: el('inputOtp').value.trim()
    });

    if (ok && dados.token) {
      const armazenamento = estadoLogin.lembrar ? localStorage : sessionStorage;
      armazenamento.setItem('aria_token', dados.token);
      armazenamento.setItem('aria_usuario', JSON.stringify(dados.usuario));
      armazenamento.setItem('aria_perfil', dados.usuario.perfil);
      window.location.href = dados.usuario.perfil === 'admin' ? 'admin.html' : 'dashboard.html';
    } else {
      mostrarErro(dados.erro || 'Código inválido.');
      if (dados.erro && /expirad|sessão|novamente/i.test(dados.erro) && !/tentativas/i.test(dados.erro)) {
        // sessão de verificação perdida: volta ao início
        if (/sessão/i.test(dados.erro)) voltarParaLogin();
      }
    }
  } catch (erro) {
    console.error('[ArIA] Falha de conexão na validação do código:', erro);
    mostrarErro(mensagemDeConexao());
  } finally {
    btn.textContent = 'Validar código';
    btn.disabled = false;
  }
}

async function reenviarCodigo() {
  limparErro();
  try {
    const { ok, dados } = await pedirJSON('/api/auth/otp/reenviar', { desafio: estadoLogin.desafio });
    if (ok) {
      el('otpInfo').textContent = 'Enviamos um novo código. O anterior deixou de valer.';
    } else {
      mostrarErro(dados.erro || 'Não foi possível reenviar o código.');
    }
  } catch (erro) {
    mostrarErro(mensagemDeConexao());
  }
}

function voltarParaLogin() {
  estadoLogin.desafio = null;
  el('inputOtp').value = '';
  alternarEtapa(false);
}

function acessarPublico() {
  // Visitante: apenas visualização, sem token e sem acesso a áreas restritas
  sessionStorage.setItem('aria_usuario', JSON.stringify({ nome: 'Visitante', email: '', perfil: 'visitante' }));
  window.location.href = 'dashboard.html';
}

/** Se já houver sessão, confirma o token no servidor antes de redirecionar. */
async function verificarSessao() {
  const token = sessionStorage.getItem('aria_token') || localStorage.getItem('aria_token');
  if (!token) return;
  try {
    const resposta = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } });
    if (resposta.ok) {
      const { usuario } = await resposta.json();
      window.location.href = usuario.perfil === 'admin' ? 'admin.html' : 'dashboard.html';
    } else {
      ['aria_token', 'aria_usuario', 'aria_perfil'].forEach((k) => { sessionStorage.removeItem(k); localStorage.removeItem(k); });
    }
  } catch (e) { /* servidor indisponível: permanece na tela de login */ }
}

/** Habilita WhatsApp somente se o servidor tiver provedor configurado. */
async function carregarCanais() {
  try {
    const resposta = await fetch('/api/auth/canais');
    const { canais } = await resposta.json();
    if (canais && canais.whatsapp) {
      el('canalWhatsapp').disabled = false;
      el('avisoWhatsapp').hidden = true;
    }
  } catch (e) { /* mantém WhatsApp desabilitado */ }
}

document.addEventListener('DOMContentLoaded', () => {
  verificarSessao();
  carregarCanais();

  document.querySelectorAll('.perfil-opcao').forEach((o) => {
    o.addEventListener('click', () => selecionarPerfil(o, o.getAttribute('data-perfil')));
  });
  el('formLogin').addEventListener('submit', fazerLogin);
  el('formOtp').addEventListener('submit', validarCodigo);
  el('btnReenviarOtp').addEventListener('click', reenviarCodigo);
  el('btnVoltarLogin').addEventListener('click', voltarParaLogin);
  el('btnPublico').addEventListener('click', acessarPublico);
});
