    /* ============================================================
       Script de Histórico – ArIA
       Inclui filtros avançados para gestores (dados históricos externos)
       Equipe: Camila Paranhos, Juliana Viana, Maria Zaine, Sam Rodrigues
       ============================================================ */

    // ── Dados de exemplo para desenvolvimento ──
    const LEITURAS_DEMO = Array.from({ length: 50 }, (_, i) => {
      const data   = new Date();
      data.setHours(data.getHours() - i * 2);
      const pm25   = Math.round(20 + Math.random() * 30);
      const iqa    = Math.round(pm25 * 1.8);
      const status = iqa <= 50 ? 'boa' : iqa <= 100 ? 'moderada' : 'ruim';

      return {
        dataHora: data.toISOString(),
        sensor:   ['Polo Industrial', 'Centro', 'Jd. Limoeiro', 'Arembepe', 'BA-093'][i % 5],
        pm25,
        pm10:  Math.round(pm25 * 1.4),
        co:    parseFloat((0.3 + Math.random() * 0.8).toFixed(1)),
        temp:  Math.round(25 + Math.random() * 7),
        umid:  Math.round(60 + Math.random() * 20),
        iqa,
        status
      };
    });

    // ── Dados históricos comparativos (usados internamente pelo sistema) ──
    // Esses dados são fornecidos por entidades externas (ex: fontes governamentais)
    // e NÃO são identificados pelo nome da entidade na interface do usuário
    const HISTORICO_EXTERNO = {
      fonte_a:       [22, 24, 23, 25, 28, 30, 29, 27, 26, 24, 22, 21, 23, 25],
      fonte_b:       [18, 20, 19, 21, 24, 26, 25, 23, 22, 20, 18, 17, 19, 21],
      fonte_c:       [25, 27, 26, 28, 31, 33, 32, 30, 29, 27, 25, 24, 26, 28],
      media_geral:   [21, 23, 22, 24, 27, 29, 28, 26, 25, 23, 21, 20, 22, 24]
    };

    let grafLinha      = null;
    let grafDisp       = null;
    let grafPizza      = null;
    let paginaAtual    = 1;
    const ITENS_PAG    = 10;

    // ── Mostra campos de data personalizada ──
    document.getElementById('filtroPeriodo').addEventListener('change', function() {
      const custom = this.value === 'custom';
      document.getElementById('grupoDataInicio').style.display = custom ? 'block' : 'none';
      document.getElementById('grupoDataFim').style.display    = custom ? 'block' : 'none';
    });

    // ── Converte resposta da API (dados diários) para labels/valores do Chart.js ──
    function mapearHistoricoApiParaGrafico(api) {
      const rows = api.dados || [];
      return {
        labels: rows.map((r) => {
          const d = r.data;
          if (!d) return '';
          const s = typeof d === 'string' ? d : new Date(d).toISOString().slice(0, 10);
          return `${s.slice(8, 10)}/${s.slice(5, 7)}`;
        }),
        valores: rows.map((r) => parseFloat(r.media) || 0)
      };
    }

    // ── Aplica filtros e atualiza gráficos ──
    async function aplicarFiltros() {
      const sensor   = document.getElementById('filtroSensor').value;
      const poluente = document.getElementById('filtroPoluente').value;
      const periodo  = document.getElementById('filtroPeriodo').value;
      const fonte    = document.getElementById('filtroFonte')?.value || 'nenhum';

      const poluenteApi = {
        pm25: 'pm25', pm10: 'pm10', co: 'co',
        temp: 'temperatura', umid: 'umidade', iqa: 'iqa'
      }[poluente] || 'pm25';

      // Atualiza título
      const labelPoluente = {
        pm25: 'PM2.5', pm10: 'PM10', co: 'CO',
        temp: 'Temperatura', umid: 'Umidade', iqa: 'IQA'
      }[poluente];

      document.getElementById('tituloGrafico').textContent =
        `${labelPoluente} – ${periodo === '7d' ? 'Últimos 7 dias' : periodo}`;

      let dados;
      try {
        const params = new URLSearchParams({ poluente: poluenteApi, periodo });
        if (sensor && sensor !== 'todos') params.set('sensor_id', sensor);

        const token = sessionStorage.getItem('aria_token') || localStorage.getItem('aria_token');
        const headers = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const resp = await fetch(`/api/historico?${params.toString()}`, { headers });
        const ct = (resp.headers.get('content-type') || '');
        if (!resp.ok || !ct.includes('application/json')) {
          throw new Error('Sem JSON');
        }
        const api = await resp.json();
        dados = mapearHistoricoApiParaGrafico(api);
        if (!dados.labels.length) dados = gerarDadosDemo(poluente);
      } catch {
        dados = gerarDadosDemo(poluente);
      }

      atualizarGraficoLinha(dados, poluente, fonte);

      // Atualiza tabela
      renderizarTabela(LEITURAS_DEMO, 1);
    }

    // ── Gera dados demo para gráfico ──
    function gerarDadosDemo(poluente) {
      const dias  = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
      const bases = { pm25: 28, pm10: 42, co: 0.7, temp: 27, umid: 70, iqa: 65 };
      const base  = bases[poluente] || 50;
      return {
        labels: dias,
        valores: dias.map(() => Math.round(base + (Math.random() - 0.5) * base * 0.4))
      };
    }

    // ── Inicializa gráfico de linha ──
    function inicializarGraficoLinha() {
      const ctx  = document.getElementById('graficoHistoricoLinha').getContext('2d');
      const grad = ctx.createLinearGradient(0, 0, 0, 250);
      grad.addColorStop(0, 'rgba(21,118,168,0.20)');
      grad.addColorStop(1, 'rgba(21,118,168,0.01)');

      grafLinha = new Chart(ctx, {
        type: 'line',
        data: {
          labels: ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'],
          datasets: [
            {
              label: 'Leituras dos sensores',
              data: [28, 32, 30, 35, 38, 30, 27],
              borderColor: '#1576A8',
              backgroundColor: grad,
              borderWidth: 2.5,
              tension: 0.4,
              fill: true,
              pointRadius: 4,
              pointBackgroundColor: '#1576A8'
            }
          ]
        },
        options: {
          responsive: true,
          plugins: {
            legend: {
              labels: { color: '#4A6B7C', font: { family: 'Space Grotesk', size: 12 } }
            },
            tooltip: {
              backgroundColor: '#0A2E4A',
              titleColor: '#8AAAB8',
              bodyColor: 'white',
              padding: 10,
              cornerRadius: 8
            }
          },
          scales: {
            x: { grid: { color: 'rgba(21,118,168,0.05)' }, ticks: { color: '#8AAAB8', font: { size: 11 } } },
            y: { grid: { color: 'rgba(21,118,168,0.05)' }, ticks: { color: '#8AAAB8', font: { size: 11 } } }
          }
        }
      });
    }

    // ── Atualiza gráfico de linha com dataset de comparação (se houver) ──
    function atualizarGraficoLinha(dados, poluente, fonte) {
      grafLinha.data.labels              = dados.labels || ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
      grafLinha.data.datasets[0].data   = dados.valores || [];
      grafLinha.data.datasets[0].label  = `Sensores ArIA – ${poluente.toUpperCase()}`;

      // Remove dataset de comparação anterior
      grafLinha.data.datasets = grafLinha.data.datasets.slice(0, 1);

      // Adiciona linha de dados históricos comparativos (sem identificar a fonte)
      if (fonte !== 'nenhum' && HISTORICO_EXTERNO[fonte]) {
        const dadosHist = HISTORICO_EXTERNO[fonte].slice(0, grafLinha.data.labels.length);
        grafLinha.data.datasets.push({
          label: 'Referência histórica',
          data: dadosHist,
          borderColor: '#3DD68C',
          backgroundColor: 'transparent',
          borderWidth: 2,
          borderDash: [5, 4],
          tension: 0.4,
          fill: false,
          pointRadius: 3,
          pointBackgroundColor: '#3DD68C'
        });
      }

      grafLinha.update();
    }

    // ── Gráfico de distribuição horária ──
    function inicializarGraficoDistribuicao() {
      const ctx = document.getElementById('graficoDistribuicao').getContext('2d');
      const horas = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2,'0')}h`);
      const vals  = [20,18,17,16,18,22,30,38,35,32,30,34,36,35,34,35,38,40,38,35,32,28,25,22];

      grafDisp = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: horas,
          datasets: [{
            label: 'PM2.5 médio',
            data: vals,
            backgroundColor: vals.map(v =>
              v <= 25 ? 'rgba(61,214,140,0.6)' :
              v <= 35 ? 'rgba(245,185,66,0.6)' :
              'rgba(232,93,74,0.6)'
            ),
            borderRadius: 4
          }]
        },
        options: {
          responsive: true,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false }, ticks: { color: '#8AAAB8', font: { size: 9 }, maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } },
            y: { grid: { color: 'rgba(21,118,168,0.05)' }, ticks: { color: '#8AAAB8', font: { size: 10 } } }
          }
        }
      });
    }

    // ── Gráfico de pizza: tempo por qualidade ──
    function inicializarGraficoPizza() {
      const ctx = document.getElementById('graficoPizza').getContext('2d');
      grafPizza = new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels: ['Boa', 'Moderada', 'Ruim', 'Muito Ruim'],
          datasets: [{
            data: [35, 48, 14, 3],
            backgroundColor: ['#3DD68C','#F5B942','#E85D4A','#8B2FC9'],
            borderWidth: 3,
            borderColor: 'white'
          }]
        },
        options: {
          responsive: true,
          cutout: '65%',
          plugins: {
            legend: {
              position: 'bottom',
              labels: {
                color: '#4A6B7C',
                font: { family: 'Space Grotesk', size: 11 },
                usePointStyle: true,
                padding: 12
              }
            }
          }
        }
      });
    }

    // ── Renderiza tabela com paginação ──
    function renderizarTabela(dados, pagina) {
      paginaAtual = pagina;
      const inicio = (pagina - 1) * ITENS_PAG;
      const fim    = inicio + ITENS_PAG;
      const slice  = dados.slice(inicio, fim);

      const tbody = document.getElementById('corpoTabela');
      tbody.innerHTML = slice.map(l => `
        <tr>
          <td style="white-space:nowrap;font-size:0.80rem;">${
            new Date(l.dataHora).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
          }</td>
          <td style="font-weight:500;">${l.sensor}</td>
          <td>${l.pm25}</td>
          <td>${l.pm10}</td>
          <td>${l.co}</td>
          <td>${l.temp}</td>
          <td>${l.umid}</td>
          <td style="font-weight:600;">${l.iqa}</td>
          <td><span class="badge-mini ${l.status}">${l.status.charAt(0).toUpperCase()+l.status.slice(1)}</span></td>
        </tr>
      `).join('');

      // Renderiza paginação
      const totalPaginas = Math.ceil(dados.length / ITENS_PAG);
      const pag = document.getElementById('paginacao');
      pag.innerHTML = Array.from({ length: totalPaginas }, (_, i) => i + 1).map(p => `
        <button data-on-click="irPaginaHistorico" data-args='[${p}]'
          style="padding:5px 12px;border-radius:7px;border:1.5px solid ${p===pagina?'#1576A8':'rgba(21,118,168,0.18)'};
          background:${p===pagina?'linear-gradient(135deg,#3DD68C,#1576A8)':'white'};
          color:${p===pagina?'white':'#4A6B7C'};cursor:pointer;font-size:0.80rem;
          font-family:'Space Grotesk',sans-serif;transition:all 0.2s;">
          ${p}
        </button>
      `).join('');
    }

    // ── Exporta tabela como CSV ──
    function exportarCSV() {
      const cabecalho = ['DataHora','Sensor','PM2.5','PM10','CO','Temp','Umid','IQA','Qualidade'];
      const linhas    = LEITURAS_DEMO.map(l =>
        [l.dataHora, l.sensor, l.pm25, l.pm10, l.co, l.temp, l.umid, l.iqa, l.status].join(',')
      );
      const csv  = [cabecalho.join(','), ...linhas].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href  = URL.createObjectURL(blob);
      link.download = `aria_historico_${new Date().toISOString().split('T')[0]}.csv`;
      link.click();
    }

    function definirModoImpressao() {
      const modo = document.getElementById('modoImpressao')?.value || 'retrato';
      document.body.classList.remove('print-retrato', 'print-paisagem');
      document.body.classList.add(modo === 'paisagem' ? 'print-paisagem' : 'print-retrato');

      let estilo = document.getElementById('estiloPaginaA4');
      if (!estilo) {
        estilo = document.createElement('style');
        estilo.id = 'estiloPaginaA4';
        document.head.appendChild(estilo);
      }

      estilo.textContent = `@media print { @page { size: A4 ${modo}; margin: 10mm; } }`;
    }

    function imprimirTabela() {
      definirModoImpressao();
      window.print();
    }

    // ── Inicialização ──
    document.addEventListener('DOMContentLoaded', () => {
      inicializarLayout('Histórico & Gráficos', 'historico.html');

      // Exibe seções de gestor/admin se aplicável
      const usuario = obterUsuarioLogado();
      if (usuario.perfil === 'gestor' || usuario.perfil === 'admin') {
        document.querySelectorAll('.secao-gestor').forEach(el => el.classList.add('visivel'));
      }

      inicializarGraficoLinha();
      inicializarGraficoDistribuicao();
      inicializarGraficoPizza();
      renderizarTabela(LEITURAS_DEMO, 1);
      definirModoImpressao();
    });

// Navegação da tabela (substitui handler inline)
function irPaginaHistorico(pagina) {
  renderizarTabela(LEITURAS_DEMO, pagina);
}
