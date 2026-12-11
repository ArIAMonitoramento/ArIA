/* ============================================================
   ArIA – Dashboard (dados reais da API)
   Fontes: /api/medicoes/atual, /api/medicoes/historico24h,
           /api/historico/semana, /api/medicoes/alertas/recentes
   Equipe: Camila Paranhos, Juliana Viana, Maria Zaine, Sam Rodrigues
   Sem leituras no banco → estados vazios (nada de valores simulados).
   ============================================================ */

const DIAS_ABREV = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const SERIES_GRAFICO = {
  pm25: { poluente: 'pm25', rotulo: 'PM2.5 (μg/m³)', cor: '#1576A8' },
  temp: { poluente: 'temperatura', rotulo: 'Temperatura (°C)', cor: '#F5B942' },
  co: { poluente: 'co', rotulo: 'CO (mg/m³)', cor: '#E85D4A' }
};
const CORES_ALERTA = { moderado: '#F5B942', ruim: '#E8941A', muito_ruim: '#E85D4A', critico: '#991B1B' };

let graficoHistorico = null;
let graficoSemana = null;
let ultimoIQA = null;

// ── Utilidades ──────────────────────────────────────────────
function escaparHtml(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function obterToken() {
  return sessionStorage.getItem('aria_token') || localStorage.getItem('aria_token');
}

async function pegarJSON(url, comToken = false) {
  const headers = {};
  if (comToken && obterToken()) headers.Authorization = `Bearer ${obterToken()}`;
  const resp = await fetch(url, { headers });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.json();
}

/** Mostra/oculta uma mensagem de "sem dados" ao lado do canvas. */
function alternarVazio(canvasId, mensagem) {
  const canvas = document.getElementById(canvasId);
  let aviso = document.getElementById(`${canvasId}-vazio`);
  if (mensagem) {
    if (!aviso) {
      aviso = document.createElement('div');
      aviso.id = `${canvasId}-vazio`;
      aviso.className = 'estado-vazio';
      canvas.insertAdjacentElement('afterend', aviso);
    }
    aviso.textContent = mensagem;
    canvas.style.display = 'none';
  } else {
    if (aviso) aviso.remove();
    canvas.style.display = '';
  }
}

function atualizarDataHora() {
  const fmt = new Date().toLocaleString('pt-BR', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
  document.getElementById('dataHoraAtual').textContent = fmt.charAt(0).toUpperCase() + fmt.slice(1);
}

function definirTexto(id, texto) {
  const e = document.getElementById(id);
  if (e) e.textContent = texto;
}

function animarValor(elementoId, valorFinal, decimais = 0) {
  const el = document.getElementById(elementoId);
  if (!el) return;
  if (valorFinal === null || valorFinal === undefined || Number.isNaN(valorFinal)) {
    el.textContent = '--';
    return;
  }
  const duracao = 900;
  const inicio = performance.now();
  function passo(agora) {
    const progresso = Math.min((agora - inicio) / duracao, 1);
    const easing = 1 - Math.pow(1 - progresso, 3);
    const valor = valorFinal * easing;
    el.textContent = decimais > 0 ? valor.toFixed(decimais) : Math.round(valor);
    if (progresso < 1) requestAnimationFrame(passo);
    else el.textContent = decimais > 0 ? valorFinal.toFixed(decimais) : Math.round(valorFinal);
  }
  requestAnimationFrame(passo);
}

function media(linhas, campo) {
  const valores = linhas.map((r) => parseFloat(r[campo])).filter((v) => !Number.isNaN(v));
  return valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : null;
}

// ── IQA: ponteiro e selo (escala CONAMA idêntica ao backend) ──
function atualizarPonteiroIQA(iqa) {
  const ponteiro = document.getElementById('iqaPonteiro');
  const badge = document.getElementById('badgeQualidade');

  if (iqa === null || iqa === undefined || Number.isNaN(iqa)) {
    ponteiro.style.opacity = '0';
    badge.className = 'badge-qualidade sem-dados';
    badge.innerHTML = '<span class="badge-ponto"></span>Sem dados';
    return;
  }
  ponteiro.style.opacity = '1';
  ponteiro.style.left = `${Math.min((iqa / 200) * 100, 100)}%`;

  // 0-40 Boa | 41-80 Moderada | 81-120 Ruim | 121-200 Muito Ruim | 201+ Péssima
  badge.className = `badge-qualidade ${classeQualidade(iqa)}`;
  badge.innerHTML = `<span class="badge-ponto"></span>${escaparHtml(labelQualidade(iqa))}`;
}

// ── Cartões de métricas ─────────────────────────────────────
function preencherMetricas(linhas, iqaCidade) {
  const pm25 = media(linhas, 'pm25');
  const pm10 = media(linhas, 'pm10');
  const co = media(linhas, 'co');
  const temp = media(linhas, 'temperatura');
  const umid = media(linhas, 'umidade');

  animarValor('valorPM25', pm25, 0);
  animarValor('valorPM10', pm10, 0);
  animarValor('valorCO', co, 1);
  animarValor('valorTemp', temp, 0);
  animarValor('valorUmid', umid, 0);
  animarValor('valorIQA', iqaCidade, 0);
  atualizarPonteiroIQA(iqaCidade);

  const legenda = linhas.length ? `Média de ${linhas.length} estação(ões)` : 'Aguardando dados';
  ['tendPM25', 'tendPM10', 'tendCO', 'tendTemp', 'tendUmid'].forEach((id) => definirTexto(id, legenda));
}

function renderizarEstacoes(estacoes) {
  const container = document.getElementById('listaSensores');
  if (!estacoes.length) {
    container.innerHTML = '<div class="estado-vazio">Nenhuma estação cadastrada ainda. Assim que a coleta dos dados oficiais (CETREL/INEMA) começar, as estações aparecerão aqui.</div>';
    return;
  }
  container.innerHTML = estacoes.map((s) => {
    const temLeitura = s.iqa !== null && s.iqa !== undefined;
    const cor = temLeitura ? corQualidade(s.iqa) : '#C5D3DB';
    const pm = s.pm25 !== null && s.pm25 !== undefined ? `${Number(s.pm25).toFixed(1)}` : '--';
    return `
      <div class="sensor-linha">
        <div class="sensor-info">
          <div class="sensor-ponto" style="background:${cor}"></div>
          <div>
            <div class="sensor-nome">${escaparHtml(s.sensor_nome)}</div>
            <div class="sensor-local">${escaparHtml(s.localizacao || '')}</div>
          </div>
        </div>
        <div class="sensor-valor">
          <div>PM2.5: ${pm} <span style="font-size:0.70rem;color:#8AAAB8;">μg/m³</span></div>
          <div style="font-size:0.75rem;color:#8AAAB8;">${temLeitura ? `IQA: ${s.iqa} · ${escaparHtml(labelQualidade(s.iqa))}` : 'Sem leitura recente'}</div>
        </div>
      </div>`;
  }).join('');
}

// ── Alertas ─────────────────────────────────────────────────
async function renderizarAlertas() {
  const container = document.getElementById('listaAlertas');
  try {
    const dados = await pegarJSON('/api/medicoes/alertas/recentes');
    if (!Array.isArray(dados.alertas) || dados.alertas.length === 0) {
      container.innerHTML = '<div class="estado-vazio" style="text-align:left;padding:12px 0;">Nenhum alerta ativo no momento.</div>';
      return;
    }
    container.innerHTML = dados.alertas.map((a) => {
      const hora = new Date(a.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      return `
        <div class="alerta-item">
          <div class="alerta-bolinha" style="background:${CORES_ALERTA[a.nivel] || '#1576A8'}"></div>
          <div class="alerta-conteudo">
            <div class="alerta-msg">${escaparHtml(a.mensagem)}</div>
            <div class="alerta-hora">${hora} – ${escaparHtml(a.sensor_nome || 'Estação')}</div>
          </div>
        </div>`;
    }).join('');
  } catch (e) {
    container.innerHTML = '<div class="estado-vazio" style="text-align:left;padding:12px 0;">Não foi possível carregar os alertas agora.</div>';
  }
}

// ── Gráfico: últimas 24 h ───────────────────────────────────
const opcoesLinha = {
  responsive: true,
  plugins: {
    legend: { display: false },
    tooltip: { backgroundColor: '#0A2E4A', titleColor: '#8AAAB8', bodyColor: 'white', padding: 10, cornerRadius: 8 }
  },
  scales: {
    x: { grid: { color: 'rgba(21,118,168,0.05)' }, ticks: { color: '#8AAAB8', font: { size: 11 } } },
    y: { grid: { color: 'rgba(21,118,168,0.05)' }, ticks: { color: '#8AAAB8', font: { size: 11 } } }
  }
};

async function carregarGraficoHistorico() {
  const tipo = document.getElementById('seletorGrafico').value;
  const serie = SERIES_GRAFICO[tipo];
  let dados = [];
  try {
    const resp = await pegarJSON(`/api/medicoes/historico24h?poluente=${serie.poluente}`);
    dados = resp.dados || [];
  } catch (e) {
    alternarVazio('graficoHistorico', 'Não foi possível carregar o histórico agora.');
    return;
  }

  if (!dados.length) {
    if (graficoHistorico) { graficoHistorico.destroy(); graficoHistorico = null; }
    alternarVazio('graficoHistorico', 'Ainda não há leituras nas últimas 24 horas.');
    return;
  }
  alternarVazio('graficoHistorico', null);

  const labels = dados.map((d) => d.hora);
  const valores = dados.map((d) => Number(d.media));
  if (!graficoHistorico) {
    const ctx = document.getElementById('graficoHistorico').getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 300);
    grad.addColorStop(0, 'rgba(61,214,140,0.25)');
    grad.addColorStop(1, 'rgba(21,118,168,0.02)');
    graficoHistorico = new Chart(ctx, {
      type: 'line',
      data: { labels, datasets: [{ label: serie.rotulo, data: valores, borderColor: serie.cor, backgroundColor: grad, borderWidth: 2.5, tension: 0.4, fill: true, pointBackgroundColor: serie.cor, pointRadius: 4, pointHoverRadius: 6 }] },
      options: opcoesLinha
    });
  } else {
    const ds = graficoHistorico.data.datasets[0];
    graficoHistorico.data.labels = labels;
    ds.data = valores;
    ds.label = serie.rotulo;
    ds.borderColor = serie.cor;
    ds.pointBackgroundColor = serie.cor;
    graficoHistorico.update();
  }
}

function atualizarGrafico() { carregarGraficoHistorico(); }

// ── Gráfico: semana ─────────────────────────────────────────
async function carregarGraficoSemana() {
  let dados = [];
  try {
    dados = (await pegarJSON('/api/historico/semana')).dados || [];
  } catch (e) {
    alternarVazio('graficoSemana', 'Não foi possível carregar o histórico da semana.');
    return;
  }
  if (!dados.length) {
    if (graficoSemana) { graficoSemana.destroy(); graficoSemana = null; }
    alternarVazio('graficoSemana', 'Sem leituras nos últimos 7 dias.');
    return;
  }
  alternarVazio('graficoSemana', null);

  const labels = dados.map((d) => DIAS_ABREV[new Date(`${String(d.data).slice(0, 10)}T12:00:00`).getDay()]);
  const valores = dados.map((d) => Number(d.iqa_medio));
  const cores = valores.map((v) => corQualidade(v) + 'B3');

  if (graficoSemana) graficoSemana.destroy();
  graficoSemana = new Chart(document.getElementById('graficoSemana').getContext('2d'), {
    type: 'bar',
    data: { labels, datasets: [{ label: 'IQA Médio', data: valores, backgroundColor: cores, borderRadius: 8, borderSkipped: false }] },
    options: {
      responsive: true,
      plugins: { legend: { display: false }, tooltip: { backgroundColor: '#0A2E4A', bodyColor: 'white', padding: 10, cornerRadius: 8 } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#8AAAB8', font: { size: 11 } } },
        y: { min: 0, suggestedMax: 200, grid: { color: 'rgba(21,118,168,0.05)' }, ticks: { color: '#8AAAB8', font: { size: 11 } } }
      }
    }
  });
}

// ── Dados atuais ────────────────────────────────────────────
async function carregarDadosAPI() {
  try {
    const dados = await pegarJSON('/api/medicoes/atual');
    const estacoes = dados.sensores || [];
    const comLeitura = estacoes.filter((r) => r.iqa !== null && r.iqa !== undefined);

    ultimoIQA = typeof dados.iqa_cidade === 'number' ? dados.iqa_cidade : null;
    preencherMetricas(comLeitura, ultimoIQA);
    renderizarEstacoes(estacoes);

    const datas = comLeitura.map((r) => new Date(r.data_leitura || r.created_at)).filter((d) => !Number.isNaN(d.getTime()));
    definirTexto('atualizadoEm', datas.length
      ? `última leitura: ${new Date(Math.max(...datas)).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`
      : '');
  } catch (e) {
    console.error('[ArIA] Falha ao carregar dados atuais:', e);
    preencherMetricas([], null);
    document.getElementById('listaSensores').innerHTML =
      '<div class="estado-vazio">Não foi possível carregar os dados agora. Tentaremos novamente em instantes.</div>';
  }
}

// ── IA (somente com login) ──────────────────────────────────
async function consultarIA() {
  const textoIA = document.getElementById('textoIA');
  if (!obterToken()) {
    textoIA.textContent = 'Entre na plataforma para receber a análise inteligente (Gemini) dos dados de hoje.';
    return;
  }
  if (ultimoIQA === null) {
    textoIA.textContent = 'A análise com IA ficará disponível assim que houver leituras das estações.';
    return;
  }
  textoIA.textContent = 'Analisando dados ambientais com IA...';
  try {
    const resp = await fetch('/api/ia/analise', { headers: { Authorization: `Bearer ${obterToken()}` } });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const resultado = await resp.json();
    textoIA.textContent = resultado.analise || 'Análise indisponível no momento.';
  } catch (e) {
    textoIA.textContent = 'A análise com IA está indisponível no momento.';
  }
}

// ── Chat Gemini com os parâmetros atuais ────────────────────
function abrirChatGemini() {
  sessionStorage.setItem('aria_parametros_ambientais', JSON.stringify(montarParametrosAmbientaisDashboard()));
  window.location.href = 'ia.html?origem=dashboard';
}

function classificacaoSegura(iqa) {
  if (iqa === null || iqa === undefined) return 'indisponível';
  return typeof labelQualidade === 'function' ? labelQualidade(iqa) : 'indisponível';
}

function montarParametrosAmbientaisDashboard() {
  const obterNumero = (id) => {
    const numero = parseFloat((document.getElementById(id)?.textContent || '').replace(',', '.'));
    return Number.isNaN(numero) ? null : numero;
  };
  const iqa = obterNumero('valorIQA');
  return {
    origem: 'Dashboard ArIA - médias atuais das estações (CETREL/INEMA) e clima',
    local: 'Camaçari/BA',
    dataHora: new Date().toLocaleString('pt-BR'),
    qualidadeAr: {
      pm25: { valor: obterNumero('valorPM25'), unidade: 'μg/m³' },
      pm10: { valor: obterNumero('valorPM10'), unidade: 'μg/m³' },
      co: { valor: obterNumero('valorCO'), unidade: 'mg/m³' },
      iqa: { valor: iqa, unidade: 'índice' },
      classificacaoIQA: classificacaoSegura(iqa)
    },
    tempo: {
      temperatura: { valor: obterNumero('valorTemp'), unidade: '°C' },
      umidade: { valor: obterNumero('valorUmid'), unidade: '%' },
      observacao: 'Temperatura e umidade vêm de uma API de clima; o ArIA não possui sensores próprios.'
    },
    solo: { disponivel: false, observacao: 'Não há medições de solo nesta versão do sistema.' },
    agua: { disponivel: false, observacao: 'Não há medições de qualidade da água nesta versão do sistema.' },
    drenagem: { disponivel: false, observacao: 'Não há dados de chuva, inundação ou escoamento nesta versão do sistema.' }
  };
}

// ── Inicialização ───────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  inicializarLayout('Dashboard – Qualidade do Ar', 'dashboard.html');

  atualizarDataHora();
  setInterval(atualizarDataHora, 60000);

  await carregarDadosAPI();
  renderizarAlertas();
  carregarGraficoHistorico();
  carregarGraficoSemana();
  consultarIA();

  setInterval(async () => {
    await carregarDadosAPI();
    renderizarAlertas();
    carregarGraficoHistorico();
  }, 60000);
});
