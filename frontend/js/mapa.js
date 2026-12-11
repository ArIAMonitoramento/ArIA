    /* ============================================================
       Script do Mapa Interativo – ArIA
       Utiliza Leaflet.js com OpenStreetMap
       Equipe: Camila Paranhos, Juliana Viana, Maria Zaine, Sam Rodrigues
       ============================================================ */

    // ── Dados dos sensores com coordenadas GPS de Camaçari/BA ──
    const SENSORES_GPS = [
      {
        id: 1,
        nome:    'Polo Industrial',
        local:   'Polo Petroquímico de Camaçari',
        lat:     -12.6900,
        lng:     -38.3100,
        pm25:    38,
        pm10:    60,
        co:      0.9,
        temp:    29,
        umid:    68,
        iqa:     76,
        status:  'moderada'
      },
      {
        id: 2,
        nome:    'Centro de Camaçari',
        local:   'Centro da Cidade',
        lat:     -12.6978,
        lng:     -38.3242,
        pm25:    32,
        pm10:    48,
        co:      0.7,
        temp:    28,
        umid:    70,
        iqa:     65,
        status:  'moderada'
      },
      {
        id: 3,
        nome:    'Jardim Limoeiro',
        local:   'Área Residencial',
        lat:     -12.7050,
        lng:     -38.3180,
        pm25:    28,
        pm10:    42,
        co:      0.5,
        temp:    27,
        umid:    73,
        iqa:     55,
        status:  'moderada'
      },
      {
        id: 4,
        nome:    'Praia de Arembepe',
        local:   'Área Verde / Litoral',
        lat:     -12.7500,
        lng:     -38.1700,
        pm25:    18,
        pm10:    28,
        co:      0.3,
        temp:    26,
        umid:    78,
        iqa:     35,
        status:  'boa'
      },
      {
        id: 5,
        nome:    'Rodovia BA-093',
        local:   'Via de Acesso Principal',
        lat:     -12.7100,
        lng:     -38.3000,
        pm25:    45,
        pm10:    68,
        co:      1.1,
        temp:    30,
        umid:    65,
        iqa:     92,
        status:  'moderada'
      }
    ];

    // ── Cores por status de qualidade ──
    const CORES_STATUS = {
      boa:        '#3DD68C',
      moderada:   '#F5B942',
      ruim:       '#E85D4A',
      'muito-ruim': '#8B2FC9'
    };

    let mapa    = null;
    let markers = [];
    let todosSensores = [...SENSORES_GPS];

    // ── Cria ícone circular colorido para o marcador ──
    function criarIcone(status) {
      const cor = CORES_STATUS[status] || '#8AAAB8';
      return L.divIcon({
        className: '',
        html: `
          <div style="
            width:36px;height:36px;border-radius:50%;
            background:${cor};
            border:3px solid white;
            box-shadow:0 3px 12px rgba(0,0,0,0.25);
            display:flex;align-items:center;justify-content:center;
            font-size:14px;
          "></div>
        `,
        iconSize:   [36, 36],
        iconAnchor: [18, 18],
        popupAnchor:[0, -20]
      });
    }

    // ── Gera HTML do popup ──
    function gerarPopup(s) {
      const cor  = CORES_STATUS[s.status] || '#8AAAB8';
      const nome = s.status === 'boa' ? 'Boa' : s.status === 'ruim' ? 'Ruim' : 'Moderada';

      return `
        <div class="popup-aria">
          <div class="popup-nome">${s.nome}</div>
          <div class="popup-local">${s.local}</div>
          <div style="margin-bottom:10px;">
            <span style="display:inline-flex;align-items:center;gap:5px;
              padding:3px 10px;border-radius:50px;
              background:${cor}20;color:${cor};
              font-size:0.72rem;font-weight:600;font-family:'Space Grotesk',sans-serif;">
              <span style="width:7px;height:7px;border-radius:50%;background:${cor};"></span>
              ${nome} – IQA: ${s.iqa}
            </span>
          </div>
          <div class="popup-grid">
            <div class="popup-item">
              <div class="popup-item-label">PM2.5</div>
              <div class="popup-item-valor">${s.pm25} <span style="font-size:0.65rem;color:#8AAAB8;">μg/m³</span></div>
            </div>
            <div class="popup-item">
              <div class="popup-item-label">PM10</div>
              <div class="popup-item-valor">${s.pm10} <span style="font-size:0.65rem;color:#8AAAB8;">μg/m³</span></div>
            </div>
            <div class="popup-item">
              <div class="popup-item-label">CO</div>
              <div class="popup-item-valor">${s.co} <span style="font-size:0.65rem;color:#8AAAB8;">mg/m³</span></div>
            </div>
            <div class="popup-item">
              <div class="popup-item-label">IQA</div>
              <div class="popup-item-valor">${s.iqa}</div>
            </div>
            <div class="popup-item">
              <div class="popup-item-label">Temperatura</div>
              <div class="popup-item-valor">${s.temp}°C</div>
            </div>
            <div class="popup-item">
              <div class="popup-item-label">Umidade</div>
              <div class="popup-item-valor">${s.umid}%</div>
            </div>
          </div>
          <div style="font-size:0.70rem;color:#8AAAB8;text-align:right;">
            Lat: ${s.lat.toFixed(4)} | Lng: ${s.lng.toFixed(4)}
          </div>
        </div>
      `;
    }

    // ── Inicializa o mapa ──
    function inicializarMapa() {
      // Centro de Camaçari/BA
      mapa = L.map('mapa-leaflet', {
        center:    [-12.6978, -38.3100],
        zoom:      12,
        zoomControl: true
      });

      // Camada de mapa base (OpenStreetMap)
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://openstreetmap.org">OpenStreetMap</a> contributors',
        maxZoom: 19
      }).addTo(mapa);

      // Adiciona todos os marcadores
      adicionarMarcadores(todosSensores);

      // Ajusta visualização para incluir todos os sensores
      if (markers.length > 0) {
        const grupo = L.featureGroup(markers);
        mapa.fitBounds(grupo.getBounds().pad(0.15));
      }
    }

    // ── Adiciona marcadores ao mapa ──
    function adicionarMarcadores(sensores) {
      // Remove marcadores existentes
      markers.forEach(m => m.remove());
      markers = [];

      sensores.forEach(s => {
        const marker = L.marker([s.lat, s.lng], { icon: criarIcone(s.status) })
          .addTo(mapa)
          .bindPopup(gerarPopup(s), {
            maxWidth: 260,
            className: 'popup-aria-wrapper'
          });

        // Abre popup ao clicar e destaca no painel lateral
        marker.on('click', () => {
          destacarSensorPainel(s.id);
        });

        markers.push(marker);
        s._marker = marker; // referência inversa
      });
    }

    // ── Renderiza painel lateral de sensores ──
    function renderizarPainelSensores(sensores) {
      const container = document.getElementById('lista-sensores-mapa');
      const cor_por_status = CORES_STATUS;

      container.innerHTML = sensores.map(s => `
        <div class="sensor-card-mapa" id="sensor-card-${s.id}" data-on-click="centralizarSensor" data-args='[${s.id}]'>
          <div class="sensor-card-header">
            <div class="sensor-nome-mapa">
              <div class="ponto-status" style="background:${cor_por_status[s.status]};
                animation:${s.status === 'ruim' ? 'pulsar 1.5s infinite' : 'none'};"></div>
              ${s.nome}
            </div>
            <span style="font-size:0.70rem;color:${cor_por_status[s.status]};font-weight:600;">
              IQA ${s.iqa}
            </span>
          </div>
          <div class="sensor-leituras">
            <div class="sensor-leitura-item">
              <div class="sensor-leitura-label">PM2.5</div>
              <div class="sensor-leitura-valor">${s.pm25} <span style="font-size:0.62rem;color:#8AAAB8;">μg/m³</span></div>
            </div>
            <div class="sensor-leitura-item">
              <div class="sensor-leitura-label">PM10</div>
              <div class="sensor-leitura-valor">${s.pm10} <span style="font-size:0.62rem;color:#8AAAB8;">μg/m³</span></div>
            </div>
            <div class="sensor-leitura-item">
              <div class="sensor-leitura-label">Temp</div>
              <div class="sensor-leitura-valor">${s.temp}°C</div>
            </div>
            <div class="sensor-leitura-item">
              <div class="sensor-leitura-label">Umid</div>
              <div class="sensor-leitura-valor">${s.umid}%</div>
            </div>
          </div>
        </div>
      `).join('');
    }

    // ── Centraliza o mapa no sensor clicado ──
    function centralizarSensor(id) {
      const sensor = todosSensores.find(s => s.id === id);
      if (!sensor || !sensor._marker) return;

      mapa.setView([sensor.lat, sensor.lng], 15, { animate: true });
      sensor._marker.openPopup();
      destacarSensorPainel(id);
    }

    // ── Destaca card do sensor no painel ──
    function destacarSensorPainel(id) {
      document.querySelectorAll('.sensor-card-mapa').forEach(el => el.classList.remove('ativo'));
      const card = document.getElementById(`sensor-card-${id}`);
      if (card) {
        card.classList.add('ativo');
        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    // ── Filtra sensores por status de qualidade ──
    function filtrarSensores(filtro, btnEl) {
      document.querySelectorAll('.filtro-btn').forEach(b => b.classList.remove('ativo'));
      btnEl.classList.add('ativo');

      const filtrados = filtro === 'todos'
        ? todosSensores
        : todosSensores.filter(s => s.status === filtro);

      adicionarMarcadores(filtrados);
      renderizarPainelSensores(filtrados);
    }

    // ── Busca dados reais dos sensores via API ──
    async function carregarSensoresAPI() {
      try {
        const resp = await fetch('/api/sensores/mapa');
        if (!resp.ok) throw new Error('API offline');
        const dados = await resp.json();
        todosSensores = dados;
      } catch {
        // Usa dados demo
        todosSensores = SENSORES_GPS;
      }

      renderizarPainelSensores(todosSensores);
      adicionarMarcadores(todosSensores);
    }

    // ── Inicialização ──
    document.addEventListener('DOMContentLoaded', async () => {
      inicializarLayout('Mapa Interativo – Camaçari/BA', 'mapa.html');
      inicializarMapa();
      await carregarSensoresAPI();

      // Atualiza dados a cada 60 segundos
      setInterval(carregarSensoresAPI, 60000);
    });
  
