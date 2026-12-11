    // API usada nesta tela: GET /api/historico (JWT opcional dependendo do perfil).
    async function carregarHistorico() {
      const poluente = document.getElementById('poluente').value;
      const periodo = document.getElementById('periodo').value;
      const params = new URLSearchParams({ poluente, periodo });
      const token = sessionStorage.getItem('aria_token') || localStorage.getItem('aria_token');

      const corpo = document.getElementById('corpoHistorico');
      corpo.innerHTML = '<tr><td colspan="5">Carregando...</td></tr>';

      try {
        const resp = await fetch(`/api/historico?${params.toString()}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });

        if (!resp.ok) throw new Error('Falha ao consultar histórico.');

        const dados = await resp.json();
        const linhas = Array.isArray(dados?.dados) ? dados.dados : [];

        if (!linhas.length) {
          corpo.innerHTML = '<tr><td colspan="5">Sem dados para o filtro selecionado.</td></tr>';
          return;
        }

        corpo.innerHTML = linhas.map((l) => `
          <tr>
            <td>${new Date(l.data).toLocaleDateString('pt-BR')}</td>
            <td>${l.media ?? '--'}</td>
            <td>${l.minimo ?? '--'}</td>
            <td>${l.maximo ?? '--'}</td>
            <td>${l.leituras ?? '--'}</td>
          </tr>
        `).join('');
      } catch (e) {
        corpo.innerHTML = `<tr><td colspan="5">${e.message}</td></tr>`;
      }
    }

    document.addEventListener('DOMContentLoaded', async () => {
      inicializarLayout('Dados Históricos', 'filtros-avancados.html');
      await carregarHistorico();
    });
  
