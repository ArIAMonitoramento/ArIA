/**
 * ============================================================
 * ArIA – Script da Página de Login
 * Arquivo: frontend/js/login.js
 * Descrição: Processamento de autenticação, seleção de perfil,
 *            armazenamento de JWT e acesso público como visitante.
 * Equipe: Camila, Juliana, Maria, Sam, Simeon – SENAI Camaçari
 * ============================================================
 */

document.addEventListener('DOMContentLoaded', () => {
  const formLogin    = document.getElementById('formLogin');
  const inputEmail   = document.getElementById('inputEmail');
  const inputSenha   = document.getElementById('inputSenha');
  const inputPerfil  = document.getElementById('tipoPerfil');
  const lembrarMe    = document.getElementById('lembrarMe');
  const btnEntrar    = document.getElementById('btnEntrar');
  const btnPublico   = document.getElementById('btnPublico');
  const msgErro      = document.getElementById('msgErro');
  const perfilOpcoes = document.querySelectorAll('.perfil-opcao');

  // Verifica parâmetros na URL (ex.: retorno de sessão expirada)
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('sessao') === 'expirada') {
    exibirErro('Sua sessão expirou. Por favor, faça login novamente.');
  }

  // 1. Alternância dos seletores de perfil na interface
  perfilOpcoes.forEach(opcao => {
    opcao.addEventListener('click', () => {
      perfilOpcoes.forEach(el => el.classList.remove('selecionado'));
      opcao.classList.add('selecionado');
      const perfilEscolhido = opcao.getAttribute('data-perfil') || 'usuario';
      if (inputPerfil) {
        inputPerfil.value = perfilEscolhido;
      }
    });

    // Acessibilidade por teclado (Enter ou Espaço)
    opcao.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        opcao.click();
      }
    });
  });

  // 2. Acesso público como visitante (sem autenticação)
  if (btnPublico) {
    btnPublico.addEventListener('click', () => {
      localStorage.removeItem('token');
      sessionStorage.removeItem('token');
      localStorage.setItem('perfil', 'visitante');
      localStorage.setItem('usuario', JSON.stringify({
        id: null,
        nome: 'Visitante',
        email: '',
        perfil: 'visitante'
      }));
      window.location.href = 'dashboard.html';
    });
  }

  // 3. Submissão do formulário de autenticação real
  if (formLogin) {
    formLogin.addEventListener('submit', async (e) => {
      e.preventDefault();
      ocultarErro();

      const email = inputEmail ? inputEmail.value.trim() : '';
      const senha = inputSenha ? inputSenha.value : '';

      if (!email || !senha) {
        exibirErro('Por favor, informe seu e-mail e senha.');
        return;
      }

      btnEntrar.disabled = true;
      btnEntrar.textContent = 'Autenticando...';

      try {
        const resposta = await fetch('/api/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ email, senha })
        });

        const dados = await resposta.json();

        if (resposta.ok && dados.sucesso && dados.token) {
          const deveLembrar = lembrarMe && lembrarMe.checked;
          const storage = deveLembrar ? localStorage : sessionStorage;

          // Armazena credenciais e dados do usuário
          localStorage.setItem('token', dados.token);
          localStorage.setItem('perfil', dados.usuario.perfil);
          localStorage.setItem('usuario', JSON.stringify(dados.usuario));

          if (!deveLembrar) {
            sessionStorage.setItem('token', dados.token);
            sessionStorage.setItem('perfil', dados.usuario.perfil);
            sessionStorage.setItem('usuario', JSON.stringify(dados.usuario));
          }

          btnEntrar.textContent = 'Login efetuado com sucesso!';
          btnEntrar.style.background = '#2AAF7A';

          // Redirecionamento de acordo com o perfil
          setTimeout(() => {
            if (dados.usuario.perfil === 'admin' && inputPerfil && inputPerfil.value === 'admin') {
              window.location.href = 'admin.html';
            } else {
              window.location.href = 'dashboard.html';
            }
          }, 400);

        } else {
          exibirErro(dados.erro || dados.mensagem || 'E-mail ou senha incorretos. Verifique e tente novamente.');
          btnEntrar.disabled = false;
          btnEntrar.textContent = 'Entrar na plataforma';
        }

      } catch (err) {
        console.error('[ArIA Login] Erro na requisição de login:', err);
        exibirErro('Não foi possível conectar ao servidor. Verifique se o backend está em execução.');
        btnEntrar.disabled = false;
        btnEntrar.textContent = 'Entrar na plataforma';
      }
    });
  }

  function exibirErro(mensagem) {
    if (msgErro) {
      msgErro.textContent = mensagem;
      msgErro.style.display = 'block';
    }
  }

  function ocultarErro() {
    if (msgErro) {
      msgErro.style.display = 'none';
      msgErro.textContent = '';
    }
  }
});
