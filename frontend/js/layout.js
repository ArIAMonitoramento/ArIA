/* ============================================================
   ArIA – Monitoramento Inteligente do Ar
   Arquivo: frontend/js/layout.js
   Descrição: Injeta sidebar, topbar e rodapé em todas as páginas internas.
              Gerencia autenticação, perfil e navegação.
   Equipe: Camila Paranhos, Juliana Viana, Maria Zaine, Sam Rodrigues – SENAI Camaçari
   ============================================================ */

// ── Configurações globais ──────────────────────────────────────
const ARIA_CONFIG = {
  nome:      'ArIA',
  versao:    '2026',
  email:     'ariamonitoramentointeligente@gmail.com',
  instagram: 'https://instagram.com/ariacamacari',
  // URL base da API (ajustar conforme o ambiente)
  // A API é servida pelo mesmo servidor do frontend
  apiBase:   '/api'
};

// ── Recupera dados do usuário logado ──────────────────────────
function obterUsuarioLogado() {
  try {
    const raw = sessionStorage.getItem('aria_usuario') ||
                localStorage.getItem('aria_usuario');
    return raw ? JSON.parse(raw) : { nome: 'Visitante', perfil: 'visitante' };
  } catch {
    return { nome: 'Visitante', perfil: 'visitante' };
  }
}

// ── Iniciais do avatar (ex: "João Silva" → "JS") ──────────────
function obterIniciais(nome) {
  if (!nome) return '?';
  const partes = nome.trim().split(' ');
  if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
  return (partes[0].charAt(0) + partes[partes.length - 1].charAt(0)).toUpperCase();
}

// ── Itens de menu por seção ────────────────────────────────────
const MENU_PRINCIPAL = [
  {
    href:   'dashboard.html',
    label:  'Dashboard',
    icone:  'painel',        // SVG inline abaixo
    perfis: ['usuario', 'gestor', 'admin', 'visitante']
  },
  {
    href:   'mapa.html',
    label:  'Mapa Interativo',
    icone:  'mapa',
    perfis: ['usuario', 'gestor', 'admin', 'visitante']
  },
  {
    href:   'historico.html',
    label:  'Histórico & Gráficos',
    icone:  'grafico',
    perfis: ['usuario', 'gestor', 'admin', 'visitante']
  },
  {
    href:   'ia.html',
    label:  'Inteligência Artificial',
    icone:  'ia',
    perfis: ['usuario', 'gestor', 'admin']
  }
];

const MENU_GESTAO = [
  {
    href:   'sensores.html',
    label:  'Estações de Monitoramento',
    icone:  'sensor',
    perfis: ['admin']
  },
  {
    href:   'filtros-avancados.html',
    label:  'Dados Históricos',
    icone:  'filtro',
    perfis: ['gestor', 'admin']
  },
  {
    href:   'admin.html',
    label:  'Painel Admin',
    icone:  'admin',
    perfis: ['admin']
  }
];

const MENU_SUPORTE = [
  {
    href:   'sobre.html',
    label:  'Sobre o ArIA',
    icone:  'info',
    perfis: ['usuario', 'gestor', 'admin', 'visitante']
  },
  {
    href:   'contato.html',
    label:  'Contato',
    icone:  'contato',
    perfis: ['usuario', 'gestor', 'admin', 'visitante']
  }
];

// ── Ícones SVG inline (vazado, tom azul/branco) ───────────────
const ICONES_SVG = {
  painel: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>
    <rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>
  </svg>`,

  mapa: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
    <circle cx="12" cy="10" r="3"/>
  </svg>`,

  grafico: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
  </svg>`,

  ia: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="2"/><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
  </svg>`,

  sensor: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/>
    <line x1="9" y1="2" x2="9" y2="4"/><line x1="15" y1="2" x2="15" y2="4"/>
    <line x1="9" y1="20" x2="9" y2="22"/><line x1="15" y1="20" x2="15" y2="22"/>
    <line x1="2" y1="9" x2="4" y2="9"/><line x1="2" y1="15" x2="4" y2="15"/>
    <line x1="20" y1="9" x2="22" y2="9"/><line x1="20" y1="15" x2="22" y2="15"/>
  </svg>`,

  filtro: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
  </svg>`,

  admin: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
  </svg>`,

  info: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>
  </svg>`,

  contato: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
  </svg>`,

  sair: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
    <polyline points="16 17 21 12 16 7"/>
    <line x1="21" y1="12" x2="9" y2="12"/>
  </svg>`,

  instagram: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/>
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/>
  </svg>`
};

// ── Gera HTML da sidebar ───────────────────────────────────────
function gerarSidebar(paginaAtual, usuario) {
  const perfil = usuario.perfil || 'visitante';

  // Filtra itens do menu pelo perfil do usuário
  function gerarItens(itens) {
    return itens
      .filter(item => item.perfis.includes(perfil))
      .map(item => {
        const ativo = paginaAtual === item.href ? 'ativo' : '';
        return `
          <a href="${item.href}" class="nav-item ${ativo}">
            <span class="nav-icon-svg">${ICONES_SVG[item.icone] || ''}</span>
            <span>${item.label}</span>
          </a>
        `;
      })
      .join('');
  }

  const menuPrincipalHTML = gerarItens(MENU_PRINCIPAL);
  const menuGestaoHTML    = gerarItens(MENU_GESTAO);
  const menuSuporteHTML   = gerarItens(MENU_SUPORTE);

  return `
    <nav class="sidebar" id="sidebarNav">
      <!-- Logo -->
      <div class="sidebar-logo">
        <img src="assets/images/logo.svg" alt="Logo ArIA"
             style="width:40px;height:40px;object-fit:contain;border-radius:100%;"
             data-fallback="assets/images/logo.jpg" />
        <div class="sidebar-logo-texto">
          <div class="sidebar-logo-titulo">ArIA</div>
          <div class="sidebar-logo-sub">Monitoramento do Ar</div>
        </div>
      </div>

      <!-- Navegação -->
      <div class="sidebar-nav">

        <!-- Seção principal -->
        <div class="nav-secao">
          <div class="nav-secao-titulo">Principal</div>
          ${menuPrincipalHTML}
        </div>

        <!-- Seção gestão (só aparece para gestor/admin) -->
        ${(perfil === 'gestor' || perfil === 'admin') ? `
        <div class="nav-secao">
          <div class="nav-secao-titulo">Gestão</div>
          ${menuGestaoHTML}
        </div>
        ` : ''}

        <!-- Seção suporte -->
        <div class="nav-secao">
          <div class="nav-secao-titulo">Suporte</div>
          ${menuSuporteHTML}
        </div>

        <!-- Botão sair -->
        <div class="nav-secao">
          <div class="nav-item" data-on-click="fazerLogout" style="cursor:pointer;color:rgba(232,93,74,0.8);">
            <span class="nav-icon-svg" style="color:rgba(232,93,74,0.8);">
              ${ICONES_SVG.sair}
            </span>
            <span>Sair</span>
          </div>
        </div>

      </div>

      <!-- Rodapé da sidebar -->
      <div class="sidebar-rodape">
        <div style="font-size:0.68rem;color:rgba(255,255,255,0.25);">
          ArIA © ${ARIA_CONFIG.versao}
        </div>
      </div>
    </nav>
  `;
}

// ── Gera HTML da topbar ────────────────────────────────────────
function gerarTopbar(titulo, usuario) {
  const iniciais = obterIniciais(usuario.nome);
  const perfilLabel = {
    usuario:   'Usuário',
    gestor:    'Gestor Ambiental',
    admin:     'Administrador',
    visitante: 'Visitante'
  }[usuario.perfil] || 'Usuário';

  return `
    <header class="topbar">
      <!-- Botão hamburger (mobile) -->
      <button class="btn-menu-mobile" data-on-click="alternarSidebar" style="
        display:none;background:none;border:none;cursor:pointer;padding:6px;
        @media(max-width:768px){display:block}
      ">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0A2E4A" stroke-width="2">
          <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/>
          <line x1="3" y1="18" x2="21" y2="18"/>
        </svg>
      </button>

      <div class="topbar-titulo">${titulo}</div>

      <!-- Indicador tempo real -->
      <div style="display:flex;align-items:center;gap:20px;">
        <div class="indicador-live">
          <div class="ponto-live"></div>
          Dados em tempo real
        </div>

        <!-- Info do usuário -->
        <div class="topbar-usuario" title="${usuario.nome} – ${perfilLabel}">
          <div class="avatar-usuario">${iniciais}</div>
          <div>
            <div class="nome-usuario">${usuario.nome}</div>
            <div style="font-size:0.70rem;color:#8AAAB8;">${perfilLabel}</div>
          </div>
        </div>
      </div>
    </header>
  `;
}

// ── Gera HTML do rodapé ────────────────────────────────────────
function gerarRodape() {
  return `
    <footer class="rodape">
      <div class="rodape-esquerda">
        <img src="assets/images/logo.svg" alt="ArIA" class="rodape-logo"
             data-fallback="assets/images/logo.jpg" style="width:20px;height:20px;opacity:0.6;" />
        <span>ArIA – Monitoramento Inteligente do Ar © ${ARIA_CONFIG.versao}</span>
        <span style="margin-left:8px;opacity:0.5;">|</span>
        <a href="mailto:${ARIA_CONFIG.email}" class="rodape-link" style="margin-left:8px;">
          ${ARIA_CONFIG.email}
        </a>
      </div>

      <div class="rodape-direita">
        <a href="${ARIA_CONFIG.instagram}" target="_blank" class="rodape-link">
          <span style="display:flex;align-items:center;gap:5px;">
            ${ICONES_SVG.instagram}
            @ariacamacari
          </span>
        </a>
        <span style="opacity:0.3;">|</span>
        <span style="opacity:0.5;font-size:0.75rem;">SENAI Camaçari – Desenvolvimento de Sistemas</span>
      </div>
    </footer>
  `;
}

// ── Inicializa o layout completo ───────────────────────────────
function inicializarLayout(tituloPagina, paginaAtual) {
  const usuario = obterUsuarioLogado();

  // Cria elementos estruturais
  const sidebar   = document.createElement('div');
  const wrapper   = document.createElement('div');

  sidebar.innerHTML = gerarSidebar(paginaAtual, usuario);

  // Injeta estilos para ícones SVG na sidebar
  const estiloNav = document.createElement('style');
  estiloNav.textContent = `
    .nav-icon-svg { display:flex; align-items:center; width:20px; height:20px; flex-shrink:0; }
    .nav-item { color: #0a2e4a !important; }
    .nav-item.ativo, .nav-item:hover { color: #0a2e4a !important; }
    .nav-item .nav-icon-svg svg { color: inherit; transition: all 0.25s; }
    @media(max-width:768px) {
      .btn-menu-mobile { display:flex !important; }
    }
  `;
  document.head.appendChild(estiloNav);

  // Monta o layout principal
  document.body.className = '';
  document.body.style.cssText = '';

  // Insere sidebar antes do conteúdo
  const conteudo = document.querySelector('#conteudo-pagina');
  if (!conteudo) return;

  // Cria wrapper externo se não existir
  const layoutWrapper = document.createElement('div');
  layoutWrapper.className = 'layout-wrapper';

  // Move conteúdo para dentro do wrapper
  document.body.insertBefore(layoutWrapper, document.body.firstChild);

  // Adiciona sidebar
  layoutWrapper.innerHTML = gerarSidebar(paginaAtual, usuario);

  // Cria área de conteúdo
  const areaPrincipal = document.createElement('div');
  areaPrincipal.className = 'conteudo-principal';
  areaPrincipal.innerHTML = gerarTopbar(tituloPagina, usuario);

  // Move conteúdo original
  const conteudoOriginal = document.getElementById('conteudo-pagina');
  areaPrincipal.appendChild(conteudoOriginal);

  // Adiciona rodapé
  areaPrincipal.insertAdjacentHTML('beforeend', gerarRodape());

  layoutWrapper.appendChild(areaPrincipal);
}

// ── Logout ─────────────────────────────────────────────────────
function fazerLogout() {
  sessionStorage.removeItem('aria_usuario');
  sessionStorage.removeItem('aria_token');
  localStorage.removeItem('aria_usuario');
  localStorage.removeItem('aria_token');
  localStorage.removeItem('aria_perfil');
  window.location.href = 'index.html';
}

// ── Alterna sidebar no mobile ──────────────────────────────────
function alternarSidebar() {
  const sidebar = document.querySelector('.sidebar');
  if (sidebar) sidebar.classList.toggle('aberta');
}

// ── Formata data/hora no padrão brasileiro ─────────────────────
function formatarDataHora(data) {
  return new Date(data).toLocaleString('pt-BR', {
    day:    '2-digit',
    month:  '2-digit',
    year:   'numeric',
    hour:   '2-digit',
    minute: '2-digit'
  });
}

// ── Classificação do IQA (CONAMA 491/2018) – idêntica ao backend ──
// 0-40 Boa | 41-80 Moderada | 81-120 Ruim | 121-200 Muito Ruim | 201+ Péssima
function classeQualidade(indice) {
  if (indice <= 40)  return 'boa';
  if (indice <= 80)  return 'moderada';
  if (indice <= 120) return 'ruim';
  if (indice <= 200) return 'muito-ruim';
  return 'pessima';
}

function labelQualidade(indice) {
  if (indice === null || indice === undefined || Number.isNaN(Number(indice))) return 'Indisponível';
  if (indice <= 40)  return 'Boa';
  if (indice <= 80)  return 'Moderada';
  if (indice <= 120) return 'Ruim';
  if (indice <= 200) return 'Muito Ruim';
  return 'Péssima';
}

// Cor do IQA para gráficos/indicadores
function corQualidade(indice) {
  if (indice <= 40)  return '#3DD68C';
  if (indice <= 80)  return '#F5B942';
  if (indice <= 120) return '#E8941A';
  if (indice <= 200) return '#E85D4A';
  return '#8B2FC9';
}

// ── Faz requisição autenticada ao backend ──────────────────────
async function fetchAPI(endpoint, opcoes = {}) {
  const token = sessionStorage.getItem('aria_token') ||
                localStorage.getItem('aria_token');

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    ...(opcoes.headers || {})
  };

  try {
    const caminho = endpoint.startsWith('/api/') ? endpoint.slice(4) : endpoint;
    const resp = await fetch(`${ARIA_CONFIG.apiBase}${caminho}`, {
      ...opcoes,
      headers
    });

    if (resp.status === 401 && token) {
      fazerLogout(); // Token expirado
      return null;
    }

    return await resp.json();
  } catch (erro) {
    console.warn('[ArIA] Erro na API:', erro);
    return null;
  }
}

// ── Exporta funções globais ────────────────────────────────────
window.ARIA_CONFIG       = ARIA_CONFIG;
window.obterUsuarioLogado = obterUsuarioLogado;
window.inicializarLayout  = inicializarLayout;
window.fazerLogout        = fazerLogout;
window.alternarSidebar    = alternarSidebar;
window.formatarDataHora   = formatarDataHora;
window.classeQualidade    = classeQualidade;
window.labelQualidade     = labelQualidade;
window.corQualidade       = corQualidade;
window.fetchAPI           = fetchAPI;
