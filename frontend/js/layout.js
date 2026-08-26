/**
 * ============================================================
 * ArIA – Layout e Gerenciamento de Sessão Centralizado
 * Arquivo: frontend/js/layout.js
 * Descrição: Responsável pela injeção da Sidebar, Topbar,
 *            controle de autenticação, helpers de API e logout.
 * Equipe: Camila, Juliana, Maria, Sam, Simeon – SENAI Camaçari
 * ============================================================
 */

// Chaves utilizadas no Storage
const STORAGE_TOKEN   = 'token';
const STORAGE_USUARIO = 'usuario';
const STORAGE_PERFIL  = 'perfil';

/**
 * Retorna os dados do usuário atualmente conectado.
 * Se não houver sessão ativa, retorna o perfil padrão de 'visitante'.
 * @returns {{ id: number|null, nome: string, email: string, perfil: string }}
 */
function obterUsuarioLogado() {
  try {
    const rawUsuario = localStorage.getItem(STORAGE_USUARIO) || sessionStorage.getItem(STORAGE_USUARIO);
    if (rawUsuario) {
      const parsed = JSON.parse(rawUsuario);
      if (parsed && typeof parsed === 'object') {
        return {
          id:     parsed.id || null,
          nome:   parsed.nome || 'Usuário',
          email:  parsed.email || '',
          perfil: parsed.perfil || localStorage.getItem(STORAGE_PERFIL) || 'usuario'
        };
      }
    }
  } catch (e) {
    console.warn('[ArIA Layout] Erro ao ler dados do usuário logado:', e);
  }

  const perfilArmazenado = localStorage.getItem(STORAGE_PERFIL) || sessionStorage.getItem(STORAGE_PERFIL);
  if (perfilArmazenado) {
    return {
      id:     null,
      nome:   perfilArmazenado === 'visitante' ? 'Visitante' : 'Usuário',
      email:  '',
      perfil: perfilArmazenado
    };
  }

  return { id: null, nome: 'Visitante', email: '', perfil: 'visitante' };
}

/**
 * Retorna o token JWT armazenado (se houver).
 * @returns {string|null}
 */
function obterToken() {
  return localStorage.getItem(STORAGE_TOKEN) || sessionStorage.getItem(STORAGE_TOKEN) || null;
}

/**
 * Encerra a sessão atual e redireciona para o login.
 */
function fazerLogout() {
  localStorage.removeItem(STORAGE_TOKEN);
  localStorage.removeItem(STORAGE_USUARIO);
  localStorage.removeItem(STORAGE_PERFIL);
  sessionStorage.removeItem(STORAGE_TOKEN);
  sessionStorage.removeItem(STORAGE_USUARIO);
  sessionStorage.removeItem(STORAGE_PERFIL);
  window.location.href = 'index.html';
}

/**
 * Formata uma data para o padrão brasileiro: DD/MM/YYYY, HH:mm
 * @param {Date|string|number} data 
 * @returns {string}
 */
function formatarDataHora(data) {
  if (!data) return '--/--/---- --:--';
  const d = new Date(data);
  if (isNaN(d.getTime())) return String(data);
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

/**
 * Formata um número para apresentação limpa na interface:
 * - No máximo maxDecimais casas decimais quando houver parte decimal
 * - Vírgula como separador decimal (padrão pt-BR)
 * - Inteiros são exibidos sem casas decimais extras (ex: 450, 40, 18)
 * - Valores nulos/indefinidos retornam '--'
 * @param {number|string|null|undefined} val 
 * @param {number} [maxDecimais=1] 
 * @returns {string}
 */
function formatarNumero(val, maxDecimais = 1) {
  if (val === null || val === undefined || isNaN(val) || val === '') return '--';
  const num = Number(val);
  if (Number.isInteger(num)) {
    return num.toString();
  }
  const fator = Math.pow(10, maxDecimais);
  const arredondado = Math.round(num * fator) / fator;
  if (Number.isInteger(arredondado)) {
    return arredondado.toString();
  }
  return arredondado.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: maxDecimais });
}

/**
 * Helper centralizado para chamadas HTTP à API do ArIA.
 * Adiciona automaticamente o cabeçalho Authorization com JWT e trata erros de autenticação.
 * @param {string} endpoint - Ex: '/api/medicoes/atual' ou '/medicoes/atual'
 * @param {RequestInit} [opcoes={}]
 * @returns {Promise<any>}
 */
async function fetchAPI(endpoint, opcoes = {}) {
  // Normaliza endpoint para garantir o prefixo /api se for rota local
  let url = endpoint;
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    if (!url.startsWith('/api/') && !url.startsWith('api/')) {
      url = url.startsWith('/') ? `/api${url}` : `/api/${url}`;
    }
  }

  const headers = Object.assign({}, opcoes.headers || {});
  const token = obterToken();

  if (token && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (opcoes.body && typeof opcoes.body === 'object' && !(opcoes.body instanceof FormData)) {
    if (!headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    opcoes.body = JSON.stringify(opcoes.body);
  }

  opcoes.headers = headers;

  const resposta = await fetch(url, opcoes);

  // Tratamento de token expirado ou inválido em rotas protegidas
  if (resposta.status === 401) {
    const usuario = obterUsuarioLogado();
    if (usuario.perfil !== 'visitante') {
      console.warn('[ArIA API] Sessão expirada ou não autorizada. Redirecionando para login...');
      // Limpa token corrompido/expirado
      localStorage.removeItem(STORAGE_TOKEN);
      sessionStorage.removeItem(STORAGE_TOKEN);
      if (!window.location.pathname.endsWith('index.html')) {
        window.location.href = 'index.html?sessao=expirada';
      }
    }
  }

  // Tenta converter para JSON
  const contentType = resposta.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const dados = await resposta.json();
    if (!resposta.ok) {
      const err = new Error(dados.erro || dados.mensagem || `Erro HTTP ${resposta.status}`);
      err.status = resposta.status;
      err.dados = dados;
      throw err;
    }
    return dados;
  }

  if (!resposta.ok) {
    const err = new Error(`Erro HTTP ${resposta.status}`);
    err.status = resposta.status;
    throw err;
  }

  return await resposta.text();
}

/**
 * Inicializa a estrutura visual compartilhada da aplicação (Sidebar + Topbar).
 * @param {string} tituloPagina - Título exibido na barra superior
 * @param {string} paginaAtiva - Nome do arquivo HTML ativo para marcação do menu (ex: 'dashboard.html')
 */
function inicializarLayout(tituloPagina = 'Dashboard', paginaAtiva = 'dashboard.html') {
  const usuario = obterUsuarioLogado();
  const perfil = usuario.perfil || 'visitante';
  const conteudoOriginal = document.getElementById('conteudo-pagina');

  if (!conteudoOriginal) {
    console.warn('[ArIA Layout] Elemento #conteudo-pagina não encontrado.');
    return;
  }

  // Se o layout já foi injetado nesta página, apenas atualiza dados
  if (document.querySelector('.layout-wrapper')) {
    return;
  }

  // Remove o conteúdo do body temporariamente para encapsular
  conteudoOriginal.remove();

  // 1. Criação do Wrapper principal
  const layoutWrapper = document.createElement('div');
  layoutWrapper.className = 'layout-wrapper';

  // 2. Renderização da Sidebar
  const sidebar = document.createElement('aside');
  sidebar.className = 'sidebar';
  sidebar.innerHTML = `
    <div class="sidebar-logo">
      <img src="assets/images/logo.svg" alt="Logo ArIA" onerror="this.src='assets/images/logo.jpg'" />
      <div class="sidebar-logo-texto">
        <span class="sidebar-logo-titulo">ArIA</span>
        <span class="sidebar-logo-sub">Monitoramento do Ar</span>
      </div>
    </div>

    <nav class="sidebar-nav">
      <!-- Seção Principal -->
      <div class="nav-secao">
        <div class="nav-secao-titulo">Monitoramento</div>
        
        <a href="dashboard.html" class="nav-item ${paginaAtiva === 'dashboard.html' ? 'ativo' : ''}">
          <img src="assets/icons/mycollection/png/022-sistema-de-monitoramento.png" alt="Dashboard" class="nav-icon" />
          <span>Dashboard</span>
        </a>

        <a href="mapa.html" class="nav-item ${paginaAtiva === 'mapa.html' ? 'ativo' : ''}">
          <img src="assets/icons/mycollection/png/050-location.png" alt="Mapa" class="nav-icon" />
          <span>Mapa Interativo</span>
        </a>

        <a href="historico.html" class="nav-item ${paginaAtiva === 'historico.html' ? 'ativo' : ''}">
          <img src="assets/icons/mycollection/png/024-chart.png" alt="Histórico" class="nav-icon" />
          <span>Histórico & Gráficos</span>
        </a>
      </div>

      <!-- Seção Inteligência -->
      <div class="nav-secao">
        <div class="nav-secao-titulo">Inteligência Artificial</div>
        
        <a href="ia.html" class="nav-item ${paginaAtiva === 'ia.html' ? 'ativo' : ''}">
          <img src="assets/icons/mycollection/png/045-ai-technology.png" alt="Assistente IA" class="nav-icon" />
          <span>Assistente Gemini</span>
        </a>
      </div>

      <!-- Seção Institucional -->
      <div class="nav-secao">
        <div class="nav-secao-titulo">Institucional</div>
        
        <a href="sobre.html" class="nav-item ${paginaAtiva === 'sobre.html' ? 'ativo' : ''}">
          <img src="assets/icons/mycollection/png/020-em-formacao.png" alt="Sobre" class="nav-icon" />
          <span>Sobre o Projeto</span>
        </a>

        <a href="contato.html" class="nav-item ${paginaAtiva === 'contato.html' ? 'ativo' : ''}">
          <img src="assets/icons/mycollection/png/032-livro-de-contatos.png" alt="Contato" class="nav-icon" />
          <span>Fale Conosco</span>
        </a>
      </div>

      <!-- Seção Gestão / Admin (visível para gestores e administradores) -->
      ${perfil === 'admin' ? `
      <div class="nav-secao">
        <div class="nav-secao-titulo">Administração</div>
        <a href="admin.html" class="nav-item ${paginaAtiva === 'admin.html' ? 'ativo' : ''}">
          <img src="assets/icons/mycollection/png/006-apoio-suporte.png" alt="Painel Admin" class="nav-icon" />
          <span>Painel de Controle</span>
        </a>
      </div>
      ` : ''}
    </nav>

    <div class="sidebar-rodape">
      <div>ArIA v1.0 &copy; 2026</div>
      <div style="font-size:0.65rem;opacity:0.7;">SENAI Camaçari • Bahia</div>
    </div>
  `;

  // 3. Renderização da Área Principal e Topbar
  const conteudoPrincipal = document.createElement('main');
  conteudoPrincipal.className = 'conteudo-principal';

  const iniciaisNome = usuario.nome
    ? usuario.nome.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()
    : 'VI';

  const badgePerfilFormatado = {
    admin: 'Administrador',
    gestor: 'Gestor Ambiental',
    usuario: 'Cidadão',
    visitante: 'Visitante'
  }[perfil] || 'Cidadão';

  const topbar = document.createElement('header');
  topbar.className = 'topbar';
  topbar.innerHTML = `
    <div class="topbar-titulo">${tituloPagina}</div>
    <div class="topbar-acoes">
      <div class="topbar-usuario" title="Perfil: ${badgePerfilFormatado}">
        <div class="avatar-usuario">${iniciaisNome}</div>
        <div style="display:flex;flex-direction:column;line-height:1.2;">
          <span class="nome-usuario">${usuario.nome || 'Visitante'}</span>
          <span style="font-size:0.68rem;color:#8AAAB8;text-transform:capitalize;">${badgePerfilFormatado}</span>
        </div>
      </div>
      ${perfil === 'visitante' ? `
        <a href="index.html" class="btn-primario" style="padding:7px 16px;font-size:0.82rem;text-decoration:none;border-radius:8px;background:var(--grad-logo);color:white;display:inline-flex;align-items:center;gap:6px;">
          <span>Fazer Login</span>
        </a>
      ` : `
        <button onclick="fazerLogout()" class="btn-logout" style="background:none;border:1px solid rgba(232,93,74,0.3);color:#E85D4A;padding:6px 14px;border-radius:8px;font-size:0.82rem;font-weight:500;cursor:pointer;display:inline-flex;align-items:center;gap:6px;transition:var(--transicao);" onmouseover="this.style.background='rgba(232,93,74,0.1)'" onmouseout="this.style.background='none'">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
            <polyline points="16 17 21 12 16 7"></polyline>
            <line x1="21" y1="12" x2="9" y2="12"></line>
          </svg>
          <span>Sair</span>
        </button>
      `}
    </div>
  `;

  // Montagem da árvore DOM
  conteudoPrincipal.appendChild(topbar);
  conteudoPrincipal.appendChild(conteudoOriginal);

  layoutWrapper.appendChild(sidebar);
  layoutWrapper.appendChild(conteudoPrincipal);

  document.body.appendChild(layoutWrapper);
}

// Exportação global no escopo window
window.obterUsuarioLogado = obterUsuarioLogado;
window.obterToken         = obterToken;
window.fazerLogout        = fazerLogout;
window.formatarDataHora   = formatarDataHora;
window.fetchAPI           = fetchAPI;
window.inicializarLayout  = inicializarLayout;
