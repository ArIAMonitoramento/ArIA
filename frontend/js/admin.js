    // ============================================================
    // DADOS DEMO
    // ============================================================
    let usuariosDemo = [
      { id:1, nome:'Camila Paranhos',   email:'camila@senai.com',   perfil:'admin',   status:'ativo',   createdAt:'2026-01-10' },
      { id:2, nome:'Juliana Viana',   email:'juliana@senai.com',  perfil:'gestor',  status:'ativo',   createdAt:'2026-01-10' },
      { id:3, nome:'Maria Zaine',       email:'maria@senai.com',    perfil:'gestor',  status:'ativo',   createdAt:'2026-01-10' },
      { id:4, nome:'Sam Rodrigues',     email:'sam@senai.com',      perfil:'usuario', status:'ativo',   createdAt:'2026-01-10' },
      { id:6, nome:'João da Silva',     email:'joao@email.com',     perfil:'usuario', status:'inativo', createdAt:'2026-02-15' },
      { id:7, nome:'Ana Costa',         email:'ana@email.com',      perfil:'usuario', status:'ativo',   createdAt:'2026-02-20' },
    ];

    let sensoresDemo = [
      { id:1, nome:'Estação Centro',    local:'Centro, Camaçari',    lat:-12.6978, lng:-38.3100, status:'ativo',      ultima:'2026-03-20 10:30' },
      { id:2, nome:'Estação Polo',      local:'Polo Industrial',     lat:-12.6650, lng:-38.3350, status:'ativo',      ultima:'2026-03-20 10:29' },
      { id:3, nome:'Estação Abrantes',  local:'Abrantes, Camaçari',  lat:-12.7200, lng:-38.2800, status:'ativo',      ultima:'2026-03-20 10:28' },
      { id:4, nome:'Estação Porto',     local:'Porto de Camaçari',   lat:-12.6500, lng:-38.3000, status:'manutencao', ultima:'2026-03-19 18:45' },
      { id:5, nome:'Estação Bairro Novo',local:'Bairro Novo',        lat:-12.7100, lng:-38.3200, status:'ativo',      ultima:'2026-03-20 10:31' },
    ];

    let paginaAtualUsuarios = 1;
    const ITENS_POR_PAGINA = 5;

    // ============================================================
    // INICIALIZAÇÃO
    // ============================================================
    document.addEventListener('DOMContentLoaded', () => {
      // Acesso restrito: validado no servidor por js/guard.js (GET /api/auth/me)
      inicializarLayout('Administração', 'admin.html');
      carregarEstatisticas();
      renderizarUsuarios();
    });

    // ============================================================
    // ESTATÍSTICAS
    // ============================================================
    async function carregarEstatisticas() {
      try {
        const r = await fetchAPI('/api/admin/stats');
        document.getElementById('totalUsuarios').textContent = r.usuarios || usuariosDemo.length;
        document.getElementById('totalSensores').textContent = r.sensores || sensoresDemo.filter(s=>s.status==='ativo').length;
        document.getElementById('totalMedicoes').textContent = r.medicoesHoje || '2.880';
        document.getElementById('totalAlertas').textContent  = r.alertasAtivos || '0';
      } catch {
        document.getElementById('totalUsuarios').textContent = usuariosDemo.length;
        document.getElementById('totalSensores').textContent = sensoresDemo.filter(s=>s.status==='ativo').length;
        document.getElementById('totalMedicoes').textContent = '2.880';
        document.getElementById('totalAlertas').textContent  = '0';
      }
    }

    // ============================================================
    // TABS
    // ============================================================
    function trocarAba(aba) {
      document.querySelectorAll('.admin-tab').forEach((t,i) => {
        t.classList.remove('ativo');
        const abas = ['usuarios','sensores','logs','config'];
        document.getElementById('aba-' + abas[i]).style.display = 'none';
      });
      document.querySelectorAll('.admin-tab').forEach((t,i) => {
        const abas = ['usuarios','sensores','logs','config'];
        if (abas[i] === aba) t.classList.add('ativo');
      });
      document.getElementById('aba-' + aba).style.display = 'block';

      if (aba === 'sensores') renderizarSensores();
      if (aba === 'logs') renderizarLogs();
    }

    // ============================================================
    // TABELA DE USUÁRIOS
    // ============================================================
    function renderizarUsuarios(lista) {
      const dados = lista || usuariosDemo;
      const inicio = (paginaAtualUsuarios - 1) * ITENS_POR_PAGINA;
      const pagina = dados.slice(inicio, inicio + ITENS_POR_PAGINA);

      const tbody = document.getElementById('corpoTabelaUsuarios');
      tbody.innerHTML = pagina.map(u => `
        <tr>
          <td style="color:#8AAAB8;font-weight:600;">#${u.id}</td>
          <td style="font-weight:600;">${u.nome}</td>
          <td>${u.email}</td>
          <td><span class="badge-perfil perfil-${u.perfil}">${u.perfil}</span></td>
          <td>
            <span class="badge-status status-${u.status}">
              <span style="width:6px;height:6px;border-radius:50%;background:currentColor;display:inline-block;"></span>
              ${u.status}
            </span>
          </td>
          <td>${u.createdAt}</td>
          <td>
            <button class="btn-acao btn-editar" data-on-click="editarUsuario" data-args='[${u.id}]'>✏️ Editar</button>
            <button class="btn-acao btn-excluir" data-on-click="excluirUsuario" data-args='[${u.id}]'>Excluir</button>
          </td>
        </tr>
      `).join('');

      // Paginação
      const total = dados.length;
      const totalPaginas = Math.ceil(total / ITENS_POR_PAGINA);
      document.getElementById('infoUsuarios').textContent =
        `Exibindo ${inicio+1}–${Math.min(inicio+ITENS_POR_PAGINA,total)} de ${total} usuários`;

      const btns = document.getElementById('btnsPaginacaoUsuarios');
      btns.innerHTML = Array.from({length:totalPaginas},(_,i) => `
        <button data-on-click="irPagina" data-args='[${i+1}]'
          style="width:30px;height:30px;border-radius:8px;font-size:0.78rem;font-weight:600;cursor:pointer;border:1.5px solid rgba(21,118,168,0.15);
          background:${paginaAtualUsuarios===i+1?'#1576A8':'white'};
          color:${paginaAtualUsuarios===i+1?'white':'#6B8A9A'};"
        >${i+1}</button>
      `).join('');
    }

    function irPagina(n) {
      paginaAtualUsuarios = n;
      renderizarUsuarios();
    }

    function buscarUsuario(termo) {
      paginaAtualUsuarios = 1;
      if (!termo.trim()) { renderizarUsuarios(); return; }
      const filtrado = usuariosDemo.filter(u =>
        u.nome.toLowerCase().includes(termo.toLowerCase()) ||
        u.email.toLowerCase().includes(termo.toLowerCase())
      );
      renderizarUsuarios(filtrado);
    }

    // ============================================================
    // MODAL USUÁRIO
    // ============================================================
    function abrirModalUsuario() {
      document.getElementById('modalUsuarioTitulo').textContent = 'Novo Usuário';
      document.getElementById('modalUsuarioId').value = '';
      document.getElementById('muNome').value = '';
      document.getElementById('muEmail').value = '';
      document.getElementById('muPerfil').value = 'usuario';
      document.getElementById('muStatus').value = 'ativo';
      document.getElementById('campoOrg').style.display = 'none';
      document.getElementById('modalUsuario').classList.add('aberto');
    }

    function editarUsuario(id) {
      const u = usuariosDemo.find(x => x.id === id);
      if (!u) return;
      document.getElementById('modalUsuarioTitulo').textContent = 'Editar Usuário';
      document.getElementById('modalUsuarioId').value = id;
      document.getElementById('muNome').value = u.nome;
      document.getElementById('muEmail').value = u.email;
      document.getElementById('muPerfil').value = u.perfil;
      document.getElementById('muStatus').value = u.status;
      document.getElementById('modalUsuario').classList.add('aberto');
    }

    function salvarUsuario() {
      const id = document.getElementById('modalUsuarioId').value;
      const dados = {
        nome:   document.getElementById('muNome').value,
        email:  document.getElementById('muEmail').value,
        perfil: document.getElementById('muPerfil').value,
        status: document.getElementById('muStatus').value
      };
      if (!dados.nome || !dados.email) { alert('Preencha os campos obrigatórios.'); return; }

      if (id) {
        // Editar
        const i = usuariosDemo.findIndex(x => x.id === parseInt(id));
        if (i >= 0) usuariosDemo[i] = { ...usuariosDemo[i], ...dados };
      } else {
        // Novo
        usuariosDemo.push({ id: usuariosDemo.length + 1, ...dados, createdAt: new Date().toISOString().split('T')[0] });
      }

      fecharModal('modalUsuario');
      renderizarUsuarios();
      document.getElementById('totalUsuarios').textContent = usuariosDemo.length;
    }

    function excluirUsuario(id) {
      if (!confirm('Deseja excluir este usuário?')) return;
      usuariosDemo = usuariosDemo.filter(u => u.id !== id);
      renderizarUsuarios();
      document.getElementById('totalUsuarios').textContent = usuariosDemo.length;
    }

    // ============================================================
    // TABELA DE SENSORES
    // ============================================================
    function renderizarSensores() {
      const tbody = document.getElementById('corpoTabelaSensores');
      tbody.innerHTML = sensoresDemo.map(s => `
        <tr>
          <td style="color:#8AAAB8;font-weight:600;">#${s.id}</td>
          <td style="font-weight:600;">${s.nome}</td>
          <td>${s.local}</td>
          <td style="font-family:'Outfit';font-size:0.78rem;color:#6B8A9A;">${s.lat}, ${s.lng}</td>
          <td>
            <span class="badge-status ${s.status==='ativo'?'status-ativo':s.status==='inativo'?'status-inativo':''}">
              ${s.status==='manutencao'?'🔧 manutenção':s.status}
            </span>
          </td>
          <td style="font-size:0.78rem;color:#8AAAB8;">${s.ultima}</td>
          <td>
            <button class="btn-acao btn-editar" data-on-click="editarSensor" data-args='[${s.id}]'>✏️ Editar</button>
            <button class="btn-acao btn-excluir" data-on-click="excluirSensor" data-args='[${s.id}]'>Remover</button>
          </td>
        </tr>
      `).join('');
    }

    function abrirModalSensor() {
      document.getElementById('modalSensorTitulo').textContent = 'Nova Estação';
      document.getElementById('modalSensorId').value = '';
      ['msNome','msLocal','msLat','msLong'].forEach(id => document.getElementById(id).value = '');
      document.getElementById('msStatus').value = 'ativo';
      document.getElementById('modalSensor').classList.add('aberto');
    }

    function editarSensor(id) {
      const s = sensoresDemo.find(x => x.id === id);
      if (!s) return;
      document.getElementById('modalSensorTitulo').textContent = 'Editar Estação';
      document.getElementById('modalSensorId').value = id;
      document.getElementById('msNome').value  = s.nome;
      document.getElementById('msLocal').value = s.local;
      document.getElementById('msLat').value   = s.lat;
      document.getElementById('msLong').value  = s.lng;
      document.getElementById('msStatus').value = s.status;
      document.getElementById('modalSensor').classList.add('aberto');
    }

    function salvarSensor() {
      const id = document.getElementById('modalSensorId').value;
      const dados = {
        nome:   document.getElementById('msNome').value,
        local:  document.getElementById('msLocal').value,
        lat:    parseFloat(document.getElementById('msLat').value),
        lng:    parseFloat(document.getElementById('msLong').value),
        status: document.getElementById('msStatus').value,
        ultima: new Date().toLocaleString('pt-BR')
      };
      if (!dados.nome || !dados.local) { alert('Preencha os campos obrigatórios.'); return; }

      if (id) {
        const i = sensoresDemo.findIndex(x => x.id === parseInt(id));
        if (i >= 0) sensoresDemo[i] = { ...sensoresDemo[i], ...dados };
      } else {
        sensoresDemo.push({ id: sensoresDemo.length + 1, ...dados });
      }

      fecharModal('modalSensor');
      renderizarSensores();
    }

    function excluirSensor(id) {
      if (!confirm('Deseja remover este sensor?')) return;
      sensoresDemo = sensoresDemo.filter(s => s.id !== id);
      renderizarSensores();
    }

    // ============================================================
    // LOGS
    // ============================================================
    function renderizarLogs() {
      const logsDemo = [
        { tipo:'info',  msg:'Sistema iniciado',                    hora:'10:30:01' },
        { tipo:'ok',    msg:'Estação #1 – coleta registrada',      hora:'10:30:05' },
        { tipo:'ok',    msg:'Estação #2 – coleta registrada',      hora:'10:30:08' },
        { tipo:'warn',  msg:'Estação #4 – sem resposta (timeout)',  hora:'10:29:45' },
        { tipo:'ok',    msg:'Backup do banco realizado',           hora:'10:00:00' },
        { tipo:'info',  msg:'Usuário admin@aria logado',           hora:'09:45:12' },
        { tipo:'ok',    msg:'API IA respondeu em 420ms',           hora:'09:45:30' },
        { tipo:'info',  msg:'Dados históricos carregados',         hora:'09:00:00' },
      ];

      const cores = { info:'#1576A8', ok:'#3DD68C', warn:'#F5B942', error:'#F56442' };
      document.getElementById('listaLogs').innerHTML = logsDemo.map(l => `
        <div style="display:flex;gap:12px;padding:9px 0;border-bottom:1px solid rgba(21,118,168,0.06);align-items:center;">
          <div style="font-family:'Outfit';font-size:0.70rem;color:#B0C8D4;flex-shrink:0;width:60px;">${l.hora}</div>
          <div style="width:8px;height:8px;border-radius:50%;background:${cores[l.tipo]};flex-shrink:0;"></div>
          <div style="font-size:0.82rem;color:#2A4A5A;">${l.msg}</div>
          <div style="margin-left:auto;font-size:0.68rem;font-weight:700;color:${cores[l.tipo]};text-transform:uppercase;">${l.tipo}</div>
        </div>
      `).join('');
    }

    function exportarLogs() {
      alert('Exportação de logs: funcionalidade disponível na versão completa com backend.');
    }

    // ============================================================
    // CONFIGS
    // ============================================================
    function salvarConfigs() {
      alert('✅ Configurações salvas! (Modo demo – conecte o backend para persistir)');
    }

    // ============================================================
    // MODAL HELPERS
    // ============================================================
    function fecharModal(id) {
      document.getElementById(id).classList.remove('aberto');
    }

    // Fecha modal ao clicar fora
    document.querySelectorAll('.modal-overlay').forEach(m => {
      m.addEventListener('click', e => {
        if (e.target === m) fecharModal(m.id);
      });
    });

    // Mostra campo organização para gestor/admin
    document.getElementById('muPerfil')?.addEventListener('change', e => {
      document.getElementById('campoOrg').style.display =
        ['gestor','admin'].includes(e.target.value) ? 'block' : 'none';
    });
  
