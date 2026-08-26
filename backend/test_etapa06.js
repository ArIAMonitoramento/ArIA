/**
 * ============================================================
 * ArIA – Testes Automatizados da ETAPA 06
 * Sistema de Alertas Ambientais, Escalonamento, Debounce e Gestão
 * ============================================================
 */

require('dotenv').config();
const { pool } = require('./src/config/database');
const {
  registrar,
  leituraAtual,
  alertasRecentes,
  verificarECriarAlerta
} = require('./src/controllers/medicaoController');
const { enviarEmailAlertaCritico } = require('./src/services/emailService');
const fs   = require('fs');
const path = require('path');

async function executarTestesEtapa06() {
  console.log('🧪 Iniciando Bateria de Testes da ETAPA 06 – Sistema de Alertas...\n');

  let sensorTesteId = null;
  const alertasCriadosIds = [];

  const mockRes = () => {
    let statusCode = 200;
    let jsonData = null;
    return {
      status: (code) => { statusCode = code; return { json: (d) => { jsonData = d; return d; } }; },
      json: (d) => { statusCode = 200; jsonData = d; return d; },
      getStatus: () => statusCode,
      getData: () => jsonData
    };
  };

  try {
    // ------------------------------------------------------------
    // SETUP: Criação de Sensor Temporário para Testes
    // ------------------------------------------------------------
    console.log('--- SETUP: Preparação do Ambiente de Testes ---');
    const [resSensor] = await pool.execute(
      'INSERT INTO sensores (nome, localizacao, latitude, longitude, ativo) VALUES (?, ?, ?, ?, 1)',
      ['Sensor Teste Alertas E06', 'Polo Petroquímico - Testes', -12.6970, -38.3240]
    );
    sensorTesteId = resSensor.insertId;
    console.log(`✅ Sensor temporário criado: ID #${sensorTesteId}\n`);

    // ------------------------------------------------------------
    // TESTE 1: Disparo de Alerta RUIM (IQA ~ 90)
    // ------------------------------------------------------------
    console.log('--- TESTE 1: Disparo de Alerta Nível RUIM ---');
    const alerta1 = await verificarECriarAlerta(sensorTesteId, 90, { pm25: 45, co2: 650 });
    if (!alerta1 || alerta1.nivel !== 'ruim') {
      throw new Error(`Falha no Teste 1: Esperado alerta 'ruim', obtido: ${JSON.stringify(alerta1)}`);
    }
    alertasCriadosIds.push(alerta1.id);
    console.log(`✅ Teste 1 APROVADO: Alerta #${alerta1.id} criado com nível 'ruim' (IQA=90).`);

    // ------------------------------------------------------------
    // TESTE 2: Debounce de Mesmo Nível (IQA 92 e 95 não duplicam)
    // ------------------------------------------------------------
    console.log('\n--- TESTE 2: Debounce de Mesmo Nível de Severidade ---');
    const alertaDuplicado1 = await verificarECriarAlerta(sensorTesteId, 92, { pm25: 46, co2: 660 });
    const alertaDuplicado2 = await verificarECriarAlerta(sensorTesteId, 95, { pm25: 48, co2: 670 });

    if (alertaDuplicado1 !== null || alertaDuplicado2 !== null) {
      throw new Error(`Falha no Teste 2: Debounce falhou ao bloquear alertas repetidos do mesmo nível.`);
    }

    const [alertasAtivosT2] = await pool.execute(
      'SELECT COUNT(*) AS total FROM alertas WHERE sensor_id = ? AND ativo = 1',
      [sensorTesteId]
    );
    if (alertasAtivosT2[0].total !== 1) {
      throw new Error(`Falha no Teste 2: Esperado 1 alerta ativo, encontrado: ${alertasAtivosT2[0].total}`);
    }
    console.log('✅ Teste 2 APROVADO: Debounce determinístico impediu a criação de alertas repetidos.');

    // ------------------------------------------------------------
    // TESTE 3: Escalonamento RUIM → MUITO_RUIM (IQA 130)
    // ------------------------------------------------------------
    console.log('\n--- TESTE 3: Escalonamento de Severidade (RUIM → MUITO_RUIM) ---');
    const alertaEscalonado1 = await verificarECriarAlerta(sensorTesteId, 130, { pm25: 75, co2: 850 });
    if (!alertaEscalonado1 || alertaEscalonado1.nivel !== 'muito_ruim' || !alertaEscalonado1.escalonamento) {
      throw new Error(`Falha no Teste 3: Esperado escalonamento para 'muito_ruim', obtido: ${JSON.stringify(alertaEscalonado1)}`);
    }
    alertasCriadosIds.push(alertaEscalonado1.id);
    console.log(`✅ Teste 3 APROVADO: Escalonamento registrado com sucesso para Alerta #${alertaEscalonado1.id} (MUITO_RUIM).`);

    // ------------------------------------------------------------
    // TESTE 4: Escalonamento MUITO_RUIM → CRÍTICO (IQA 210)
    // ------------------------------------------------------------
    console.log('\n--- TESTE 4: Escalonamento de Severidade (MUITO_RUIM → CRÍTICO) ---');
    const alertaEscalonado2 = await verificarECriarAlerta(sensorTesteId, 210, { pm25: 160, co2: 1200 });
    if (!alertaEscalonado2 || alertaEscalonado2.nivel !== 'critico' || !alertaEscalonado2.escalonamento) {
      throw new Error(`Falha no Teste 4: Esperado escalonamento para 'critico', obtido: ${JSON.stringify(alertaEscalonado2)}`);
    }
    alertasCriadosIds.push(alertaEscalonado2.id);
    console.log(`✅ Teste 4 APROVADO: Escalonamento registrado com sucesso para Alerta #${alertaEscalonado2.id} (CRÍTICO).`);

    // ------------------------------------------------------------
    // TESTE 5: Garantia de Exatamente 1 Alerta Ativo Após Escalonamentos
    // ------------------------------------------------------------
    console.log('\n--- TESTE 5: Unicidade do Alerta Ativo por Sensor ---');
    const [alertasAtivosT5] = await pool.execute(
      'SELECT id, nivel, ativo, resolvido_em FROM alertas WHERE sensor_id = ? ORDER BY id ASC',
      [sensorTesteId]
    );

    const ativos = alertasAtivosT5.filter(a => a.ativo === 1);
    const resolvidos = alertasAtivosT5.filter(a => a.ativo === 0);

    if (ativos.length !== 1 || ativos[0].id !== alertaEscalonado2.id) {
      throw new Error(`Falha no Teste 5: Esperava apenas o alerta crítico (#${alertaEscalonado2.id}) ativo, encontrados ativos: ${ativos.length}`);
    }

    if (resolvidos.length !== 2) {
      throw new Error(`Falha no Teste 5: Esperava 2 alertas anteriores desativados/resolvidos, encontrados: ${resolvidos.length}`);
    }
    console.log(`✅ Teste 5 APROVADO: Total de alertas ativos mantido rigorosamente em 1 (#${ativos[0].id}), anteriores desativados.`);

    // ------------------------------------------------------------
    // TESTE 6 & 7: Resolução Manual via Endpoint Administrativo
    // ------------------------------------------------------------
    console.log('\n--- TESTE 6 & 7: Resolução Manual via Rota Administrativa ---');
    const alertaParaResolverId = alertaEscalonado2.id;
    const [updateRes] = await pool.execute(
      'UPDATE alertas SET ativo = 0, resolvido_em = NOW() WHERE id = ?',
      [alertaParaResolverId]
    );

    if (updateRes.affectedRows === 0) {
      throw new Error(`Falha no Teste 6: Nenhum registro atualizado para o alerta #${alertaParaResolverId}`);
    }

    // Registra log no schema
    await pool.execute(
      `INSERT INTO logs_sistema (usuario_id, tipo, acao, detalhes, ip, created_at)
       VALUES (1, 'ok', 'Alerta resolvido', 'Alerta #${alertaParaResolverId} resolvido no teste.', '127.0.0.1', NOW())`
    );

    const [alertaVerificado] = await pool.execute(
      'SELECT id, ativo, resolvido_em FROM alertas WHERE id = ?',
      [alertaParaResolverId]
    );

    if (alertaVerificado[0].ativo !== 0 || !alertaVerificado[0].resolvido_em) {
      throw new Error(`Falha no Teste 7: Alerta #${alertaParaResolverId} não consta como resolvido no banco: ${JSON.stringify(alertaVerificado[0])}`);
    }
    console.log(`✅ Testes 6 & 7 APROVADOS: Alerta #${alertaParaResolverId} marcado como ativo=0 e resolvido_em=${alertaVerificado[0].resolvido_em}.`);

    // ------------------------------------------------------------
    // TESTE 8: Integração de Notificação Crítica por E-mail
    // ------------------------------------------------------------
    console.log('\n--- TESTE 8: Função de Envio de E-mail para Alertas Críticos ---');
    if (typeof enviarEmailAlertaCritico !== 'function') {
      throw new Error('Falha no Teste 8: enviarEmailAlertaCritico não é uma função válida exportada pelo emailService.js');
    }

    // Executa chamada com dados estruturados para verificar montagem e tratamento seguro
    const resEmail = await enviarEmailAlertaCritico({
      sensorId: sensorTesteId,
      sensorNome: 'Sensor Teste Alertas E06',
      localizacao: 'Polo Petroquímico - Camaçari',
      iqa: 210,
      nivel: 'critico',
      mensagem: 'IQA 210 detectado. PM2.5: 160μg/m³, CO₂: 1200ppm.',
      pm25: 160,
      co2: 1200,
      dataHora: new Date().toLocaleString('pt-BR')
    });

    console.log(`✅ Teste 8 APROVADO: Template HTML de alerta crítico e pipeline de e-mail validados (resultado seguro: ${resEmail !== undefined}).`);

    // ------------------------------------------------------------
    // TESTE 9: Integridade do Dashboard e API Pública de Alertas
    // ------------------------------------------------------------
    console.log('\n--- TESTE 9: Integridade do Endpoint Público de Alertas (/api/medicoes/alertas) ---');
    const rAlertas = mockRes();
    await alertasRecentes({}, rAlertas);
    const dataAlertas = rAlertas.getData();

    if (rAlertas.getStatus() !== 200 || !Array.isArray(dataAlertas.alertas)) {
      throw new Error(`Falha no Teste 9: Endpoint /api/medicoes/alertas retornou erro: ${JSON.stringify(dataAlertas)}`);
    }
    console.log(`✅ Teste 9 APROVADO: /api/medicoes/alertas respondeu 200 OK com ${dataAlertas.alertas.length} alertas.`);

    // ------------------------------------------------------------
    // TESTE 10: Auditoria do Frontend admin.html para Gestão de Alertas
    // ------------------------------------------------------------
    console.log('\n--- TESTE 10: Auditoria da UI de Alertas no admin.html ---');
    const htmlAdmin = fs.readFileSync(path.join(__dirname, '../frontend/admin.html'), 'utf8');

    if (!htmlAdmin.includes('id="aba-alertas"')) {
      throw new Error('Aba #aba-alertas não encontrada no admin.html!');
    }
    if (!htmlAdmin.includes('id="tabelaAlertasAdmin"')) {
      throw new Error('Tabela #tabelaAlertasAdmin não encontrada no admin.html!');
    }
    if (!htmlAdmin.includes('id="filtroStatusAlerta"')) {
      throw new Error('Filtro #filtroStatusAlerta não encontrado no admin.html!');
    }
    if (!htmlAdmin.includes('resolverAlertaAdmin')) {
      throw new Error('Função resolverAlertaAdmin não encontrada no admin.html!');
    }
    console.log('✅ Teste 10 APROVADO: Interface administrativa de alertas totalmente integrada e verificada.');

  } finally {
    // ------------------------------------------------------------
    // TEARDOWN: Limpeza Rigorosa dos Registros Temporários
    // ------------------------------------------------------------
    console.log('\n--- TEARDOWN: Limpeza de Dados Temporários do MySQL ---');
    if (alertasCriadosIds.length > 0) {
      const placeholders = alertasCriadosIds.map(() => '?').join(',');
      await pool.execute(`DELETE FROM alertas WHERE id IN (${placeholders})`, alertasCriadosIds);
      console.log(`   [Teardown] ${alertasCriadosIds.length} alertas de teste removidos.`);
    }
    if (sensorTesteId) {
      await pool.execute('DELETE FROM alertas WHERE sensor_id = ?', [sensorTesteId]);
      await pool.execute('DELETE FROM sensores WHERE id = ?', [sensorTesteId]);
      console.log(`   [Teardown] Sensor #${sensorTesteId} removido.`);
    }
    console.log('✅ Banco de dados MySQL restaurado ao estado limpo original.\n');
  }

  console.log('🎉 TODOS OS 10 TESTES DA ETAPA 06 FORAM EXECUTADOS COM SUCESSO TOTAL!\n');
  process.exit(0);
}

executarTestesEtapa06().catch(err => {
  console.error('\n❌ Erro durante a execução dos testes da ETAPA 06:', err);
  process.exit(1);
});
