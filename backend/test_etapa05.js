/**
 * ============================================================
 * ArIA – Testes Automatizados da ETAPA 05
 * Dashboard e Gráficos Dinâmicos
 * ============================================================
 */

require('dotenv').config();
const { pool } = require('./src/config/database');
const {
  leituraAtual,
  historico24h,
  historicoSemana,
  alertasRecentes,
  calcularIQA,
  obterClassificacaoIQA
} = require('./src/controllers/medicaoController');
const fs   = require('fs');
const path = require('path');

async function testarEtapa05() {
  console.log('🧪 Executando Bateria de Testes da ETAPA 05 – Dashboard e Gráficos...\n');

  let statusResult = 200;
  let jsonResult = null;
  const mockRes = {
    status: (code) => {
      statusResult = code;
      return { json: (d) => { jsonResult = d; return d; } };
    },
    json: (d) => {
      statusResult = 200;
      jsonResult = d;
      return d;
    }
  };

  // 1. Teste de Inicialização e Conexão ao Banco
  console.log('--- Teste 1: Conexão ao MySQL ---');
  const [dbTest] = await pool.execute('SELECT 1 + 1 AS soma');
  if (dbTest[0].soma !== 2) throw new Error('Falha na conexão ao banco');
  console.log('✅ Banco de dados MySQL ativo e responsivo.');

  // 2. Teste de GET /api/medicoes/atual
  console.log('\n--- Teste 2: GET /api/medicoes/atual ---');
  await leituraAtual({}, mockRes);
  if (statusResult !== 200 || !Array.isArray(jsonResult.sensores)) {
    throw new Error('Falha no endpoint /api/medicoes/atual: ' + JSON.stringify(jsonResult));
  }
  console.log(`✅ /api/medicoes/atual retornou ${jsonResult.sensores.length} sensores ativos.`);
  console.log(`   - IQA Geral: ${jsonResult.iqa_cidade} (${jsonResult.classificacao_cidade})`);
  console.log(`   - Total Medições Hoje: ${jsonResult.total_medicoes_hoje}`);
  console.log(`   - Total Alertas Ativos: ${jsonResult.total_alertas_ativos}`);
  console.log(`   - Médias Camaçari: PM2.5=${jsonResult.medias_cidade.pm25}μg/m³, CO2=${jsonResult.medias_cidade.co2}ppm, Temp=${jsonResult.medias_cidade.temperatura}°C`);

  // 3. Teste de GET /api/medicoes/historico24h
  console.log('\n--- Teste 3: GET /api/medicoes/historico24h ---');
  await historico24h({ query: {} }, mockRes);
  if (statusResult !== 200 || !Array.isArray(jsonResult.dados)) {
    throw new Error('Falha em /api/medicoes/historico24h: ' + JSON.stringify(jsonResult));
  }
  console.log(`✅ /api/medicoes/historico24h retornou ${jsonResult.dados.length} pontos temporais horários.`);

  // 4. Teste de GET /api/medicoes/semana
  console.log('\n--- Teste 4: GET /api/medicoes/semana ---');
  await historicoSemana({ query: {} }, mockRes);
  if (statusResult !== 200 || !Array.isArray(jsonResult.semana)) {
    throw new Error('Falha em /api/medicoes/semana: ' + JSON.stringify(jsonResult));
  }
  console.log(`✅ /api/medicoes/semana retornou ${jsonResult.semana.length} registros diários consolidados.`);

  // 5. Teste de GET /api/medicoes/alertas
  console.log('\n--- Teste 5: GET /api/medicoes/alertas ---');
  await alertasRecentes({}, mockRes);
  if (statusResult !== 200 || !Array.isArray(jsonResult.alertas)) {
    throw new Error('Falha em /api/medicoes/alertas: ' + JSON.stringify(jsonResult));
  }
  console.log(`✅ /api/medicoes/alertas retornou ${jsonResult.alertas.length} alertas do banco de dados.`);

  // 6. Teste de Validação dos Elementos no HTML
  console.log('\n--- Teste 6: Auditoria Estrutural do dashboard.html ---');
  const htmlPath = path.join(__dirname, '../frontend/dashboard.html');
  const html = fs.readFileSync(htmlPath, 'utf8');

  const idsObrigatorios = [
    'valorCO2', 'valorPM25', 'valorTemp', 'valorUmid', 'valorCO', 'valorPM10',
    'valorIQA', 'badgeQualidade', 'iqaPonteiro', 'seletorSensor', 'seletorGrafico',
    'graficoHistorico', 'graficoSemana', 'listaSensores', 'listaAlertas',
    'totalSensoresAtivos', 'totalMedicoesHoje', 'totalAlertasAtivos'
  ];

  for (const id of idsObrigatorios) {
    if (!html.includes('id="' + id + '"')) {
      throw new Error(`ID obrigatório "${id}" não encontrado no dashboard.html!`);
    }
  }
  console.log('✅ Todos os 18 IDs essenciais (KPIs, seletores, canvas e listas) estão presentes.');

  // 7. Confirmação de Remoção de Dados Mockados Antigos
  if (html.includes('SENSORES_DEMO') || html.includes('ALERTAS_DEMO') || html.includes('IQA_SEMANA')) {
    throw new Error('Ainda existem arrays de dados mockados em dashboard.html!');
  }
  console.log('✅ Confirmado: Arrays estáticos mockados (SENSORES_DEMO, ALERTAS_DEMO, IQA_SEMANA) foram removidos!');

  // 8. Verificação de Presença do Layout.js e Chart.js
  if (!html.includes('src="js/layout.js"') || !html.includes('chart.umd.min.js')) {
    throw new Error('Scripts essenciais (layout.js / Chart.js) ausentes no dashboard.html!');
  }
  console.log('✅ Injeção do layout unificado e biblioteca Chart.js 4.4.0 verificadas com sucesso.');

  // 9. Verificação de Isolamento MQTT
  console.log('\n--- Teste 9: Isolamento do Broker MQTT ---');
  const mqttService = require('./src/services/mqttService');
  if (mqttService.estaConectado()) {
    throw new Error('MQTT não deveria estar conectado!');
  }
  console.log('✅ Confirmado: MQTT permanece desativado por padrão no servidor.');

  console.log('\n🎉 TODOS OS TESTES DA ETAPA 05 FORAM EXECUTADOS E APROVADOS COM SUCESSO!\n');
  process.exit(0);
}

testarEtapa05().catch(err => {
  console.error('\n❌ Erro durante a execução dos testes:', err);
  process.exit(1);
});
