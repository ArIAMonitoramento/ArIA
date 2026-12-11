    // API usada nesta tela: GET /api/sensores
    async function carregarSensores() {
      const resposta = await fetchAPI('/sensores');
      const sensores = Array.isArray(resposta?.sensores) ? resposta.sensores : [];
      const grade = document.getElementById('gradeSensores');

      if (!sensores.length) {
        grade.innerHTML = '<div class="card">Nenhum sensor retornado pela API no momento.</div>';
        return;
      }

      grade.innerHTML = sensores.map((s) => {
        const ativo = Number(s.ativo) === 1;
        return `
          <article class="sensor-card">
            <div class="sensor-cabecalho">
              <h3>${s.nome}</h3>
              <div class="${ativo ? 'status-ativo' : 'status-inativo'}">
                <span class="status-dot" style="background:${ativo ? '#3DD68C' : '#E85D4A'}"></span>
                ${ativo ? 'Ativo' : 'Inativo'}
              </div>
            </div>
            <div class="sensor-meta">
              <div><strong>Local:</strong> ${s.localizacao}</div>
              <div><strong>Coordenadas:</strong> ${s.latitude}, ${s.longitude}</div>
              <div><strong>Última leitura:</strong> ${s.ultima_leitura ? new Date(s.ultima_leitura).toLocaleString('pt-BR') : 'Sem leitura'}</div>
            </div>
          </article>
        `;
      }).join('');
    }

    document.addEventListener('DOMContentLoaded', async () => {
      inicializarLayout('Estações de Monitoramento', 'sensores.html');
      await carregarSensores();
    });
  
