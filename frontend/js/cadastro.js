    /* ============================================================
       Script da página de Cadastro – ArIA
       Equipe: Camila Paranhos, Juliana Viana, Maria Zaine, Sam Rodrigues
       ============================================================ */

    // Seleciona o perfil clicado
    function selecionarPerfil(elemento, tipo) {
      document.querySelectorAll('.perfil-card').forEach(el => el.classList.remove('selecionado'));
      elemento.classList.add('selecionado');
      document.getElementById('perfilSelecionado').value = tipo;

      // Exibe campos extras para gestor e admin
      const campoOrganizacao = document.getElementById('campoOrganizacao');
      if (tipo === 'gestor' || tipo === 'admin') {
        campoOrganizacao.classList.add('visivel');
      } else {
        campoOrganizacao.classList.remove('visivel');
      }
    }

    // Calcula a força da senha e atualiza a barra visual
    function verificarForcaSenha(senha) {
      let forca = 0;
      const barras  = [document.getElementById('b1'), document.getElementById('b2'),
                       document.getElementById('b3'), document.getElementById('b4')];
      const textoEl = document.getElementById('forcaTexto');

      // Critérios de avaliação
      if (senha.length >= 8)                 forca++;
      if (/[A-Z]/.test(senha))               forca++;
      if (/[0-9]/.test(senha))               forca++;
      if (/[!@#$%^&*()_+\-=\[\]{};']/.test(senha)) forca++;

      // Limpa barras
      barras.forEach(b => b.className = 'forca-barra');

      // Preenche conforme nível
      const classes = ['fraca', 'media', 'forte', 'muito-forte'];
      const textos  = ['Senha fraca', 'Senha média', 'Senha forte', 'Senha muito forte'];

      for (let i = 0; i < forca; i++) {
        barras[i].classList.add(classes[forca - 1]);
      }

      textoEl.textContent = forca > 0 ? textos[forca - 1] : 'Digite uma senha';
    }

    // Processa o cadastro
    async function realizarCadastro(evento) {
      evento.preventDefault();

      const nome       = document.getElementById('inputNome').value;
      const sobrenome  = document.getElementById('inputSobrenome').value;
      const email      = document.getElementById('inputEmail').value;
      const celular    = document.getElementById('inputCelular').value;
      const cidade     = document.getElementById('inputCidade').value;
      const perfil     = document.getElementById('perfilSelecionado').value;
      const senha      = document.getElementById('inputSenha').value;
      const confSenha  = document.getElementById('inputConfSenha').value;
      const org        = document.getElementById('inputOrganizacao')?.value || '';
      const cargo      = document.getElementById('inputCargo')?.value || '';
      const codigoAuth = document.getElementById('inputCodigoAuth')?.value || '';
      const btn        = document.getElementById('btnCadastrar');
      const msg        = document.getElementById('msgFeedback');

      // Validação local: senhas conferem
      if (senha !== confSenha) {
        exibirFeedback('erro', '⚠️ As senhas não conferem. Verifique e tente novamente.');
        return;
      }

      // Validação: celular preenchido
      if (!celular || celular.length < 10) {
        exibirFeedback('erro', '⚠️ Celular inválido. Use o formato (11) 99999-9999');
        return;
      }

      btn.textContent = 'Criando conta...';
      btn.disabled    = true;

      try {
        // Envia para o backend
        const resposta = await fetch('/api/auth/cadastro', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nome: `${nome} ${sobrenome}`,
            email, celular, senha, perfil, cidade,
            organizacao: org,
            cargo, codigoAuth
          })
        });

        const dados = await resposta.json();

        if (resposta.ok) {
          exibirFeedback('sucesso', '✅ Conta criada com sucesso! Faça login para receber seu código de verificação.');
          setTimeout(() => { window.location.href = 'index.html'; }, 2000);
        } else {
          exibirFeedback('erro', `⚠️ ${dados.erro || dados.mensagem || 'Erro ao criar conta.'}`);
        }

      } catch (erro) {
        console.error('[ArIA] Falha de conexão no cadastro:', erro);
        exibirFeedback('erro', '⚠️ Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');

      } finally {
        btn.textContent = 'Criar minha conta';
        btn.disabled    = false;
      }
    }

    // Exibe mensagem de feedback na tela
    function exibirFeedback(tipo, mensagem) {
      const el = document.getElementById('msgFeedback');
      el.className = `msg-feedback ${tipo}`;
      el.textContent = mensagem;
      el.style.display = 'flex';
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  
