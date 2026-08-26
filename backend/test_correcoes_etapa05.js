/**
 * ============================================================
 * ArIA – Testes Específicos das Correções da ETAPA 05
 * Testes de Resolução das Ressalvas Técnicas
 * ============================================================
 */

require('dotenv').config();
const { pool } = require('./src/config/database');
const {
  leituraAtual,
  historico24h,
  historicoSemana,
  alertasRecentes
} = require('./src/controllers/medicaoController');
const fs   = require('fs');
const path = require('path');

async function executarTestesCorrecoes() {
  console.log('🧪 Iniciando Testes Específicos das Correções da ETAPA 05...\n');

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

  // ------------------------------------------------------------
  // TESTE C: Sensores normais (Baseline)
  // ------------------------------------------------------------
  console.log('--- TESTE C: Validação dos Sensores Normais Existentes ---');
  await leituraAtual({}, mockRes);
  if (statusResult !== 200 || !Array.isArray(jsonResult.sensores)) {
    throw new Error('Falha ao consultar leituraAtual baseline');
  }
  const totalBase = jsonResult.sensores.length;
  console.log(`✅ Base de sensores ativos normais: ${totalBase} sensores retornados com sucesso.`);
  jsonResult.sensores.forEach(s => {
    console.log(`   - Sensor ID #${s.sensor_id || s.id}: ${s.sensor_nome} | IQA=${s.iqa} (${s.classificacao})`);
  });

  // ------------------------------------------------------------
  // TESTE A: Sensor Ativo Sem Nenhuma Medição
  // ------------------------------------------------------------
  console.log('\n--- TESTE A: Sensor Ativo Sem Nenhuma Medição ---');
  // Cria sensor temporário sem medições
  const [resInsertA] = await pool.execute(
    'INSERT INTO sensores (nome, localizacao, latitude, longitude, ativo) VALUES (?, ?, ?, ?, ?)',
    ['Sensor Teste Sem Medicao', 'Bairro Novo - Camaçari', -12.6950, -38.3200, 1]
  );
  const sensorAId = resInsertA.insertId;
  console.log(`   [Setup] Criado sensor temporário ID #${sensorAId} ativo sem medições.`);

  try {
    await leituraAtual({}, mockRes);
    const sensorEncontrado = jsonResult.sensores.find(s => (s.sensor_id || s.id) === sensorAId);

    if (!sensorEncontrado) {
      throw new Error(`Sensor #${sensorAId} (ativo sem medição) NÃO foi retornado pela API!`);
    }

    if (sensorEncontrado.iqa !== null && sensorEncontrado.iqa !== undefined) {
      throw new Error(`Sensor #${sensorAId} deveria ter iqa=null, mas recebeu: ${sensorEncontrado.iqa}`);
    }

    if (sensorEncontrado.pm25 !== null && sensorEncontrado.pm25 !== undefined) {
      throw new Error(`Sensor #${sensorAId} deveria ter pm25=null, mas recebeu: ${sensorEncontrado.pm25}`);
    }

    if (sensorEncontrado.classificacao !== 'Aguardando leitura') {
      throw new Error(`Classificação esperada 'Aguardando leitura', obtida: '${sensorEncontrado.classificacao}'`);
    }

    console.log('✅ TESTE A APROVADO:');
    console.log(`   - Sensor #${sensorAId} presente no retorno da API`);
    console.log(`   - Classificação: "${sensorEncontrado.classificacao}"`);
    console.log(`   - Campos de leitura: iqa=${sensorEncontrado.iqa}, pm25=${sensorEncontrado.pm25}, co2=${sensorEncontrado.co2} (sem valores fictícios)`);
  } finally {
    // Limpeza
    await pool.execute('DELETE FROM sensores WHERE id = ?', [sensorAId]);
    console.log(`   [Teardown] Sensor temporário ID #${sensorAId} removido.`);
  }

  // ------------------------------------------------------------
  // TESTE B: Timestamp Idêntico (Desempate por MAX(id))
  // ------------------------------------------------------------
  console.log('\n--- TESTE B: Duas Medições com Timestamp Idêntico no Mesmo Sensor ---');
  // Cria sensor temporário B
  const [resInsertB] = await pool.execute(
    'INSERT INTO sensores (nome, localizacao, latitude, longitude, ativo) VALUES (?, ?, ?, ?, ?)',
    ['Sensor Teste Duplicado', 'Zona Industrial - Camaçari', -12.7000, -38.3300, 1]
  );
  const sensorBId = resInsertB.insertId;

  const timestampIgual = '2026-08-26 12:00:00';

  // Inserção 1: ID menor, IQA = 30
  const [resMed1] = await pool.execute(
    'INSERT INTO medicoes (sensor_id, co2, pm25, pm10, co, temperatura, umidade, latitude, longitude, iqa, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [sensorBId, 450, 10, 20, 0.5, 27, 65, -12.7000, -38.3300, 30, timestampIgual]
  );
  const med1Id = resMed1.insertId;

  // Inserção 2: ID maior, IQA = 95, mesmo timestamp
  const [resMed2] = await pool.execute(
    'INSERT INTO medicoes (sensor_id, co2, pm25, pm10, co, temperatura, umidade, latitude, longitude, iqa, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [sensorBId, 850, 60, 80, 2.5, 29, 60, -12.7000, -38.3300, 95, timestampIgual]
  );
  const med2Id = resMed2.insertId;

  console.log(`   [Setup] Criadas 2 medições com timestamp '${timestampIgual}':`);
  console.log(`     - Medição #1: ID=${med1Id}, IQA=30`);
  console.log(`     - Medição #2: ID=${med2Id}, IQA=95`);

  try {
    await leituraAtual({}, mockRes);
    const ocorrencias = jsonResult.sensores.filter(s => (s.sensor_id || s.id) === sensorBId);

    if (ocorrencias.length !== 1) {
      throw new Error(`Sensor #${sensorBId} apareceu ${ocorrencias.length} vezes no resultado (esperado: 1 vez)!`);
    }

    const sensorRetornado = ocorrencias[0];
    if (sensorRetornado.medicao_id !== med2Id && sensorRetornado.iqa !== 95) {
      throw new Error(`Deveria retornar a medição #${med2Id} (IQA=95), mas retornou: medicao_id=${sensorRetornado.medicao_id}, iqa=${sensorRetornado.iqa}`);
    }

    console.log('✅ TESTE B APROVADO:');
    console.log(`   - Sensor #${sensorBId} retornado rigorosamente 1 única vez (sem duplicação).`);
    console.log(`   - Medição selecionada: ID #${sensorRetornado.medicao_id} com IQA=${sensorRetornado.iqa} (critério id DESC respeitado).`);
  } finally {
    // Limpeza
    await pool.execute('DELETE FROM medicoes WHERE sensor_id = ?', [sensorBId]);
    await pool.execute('DELETE FROM sensores WHERE id = ?', [sensorBId]);
    console.log(`   [Teardown] Medições #${med1Id}, #${med2Id} e Sensor #${sensorBId} removidos.`);
  }

  // ------------------------------------------------------------
  // TESTE D: Auditoria Estrutural e Frontend
  // ------------------------------------------------------------
  console.log('\n--- TESTE D: Verificação de Integridade do Frontend (dashboard.html) ---');
  const html = fs.readFileSync(path.join(__dirname, '../frontend/dashboard.html'), 'utf8');

  if (!html.includes('.badge-qualidade.aguardando')) {
    throw new Error('Classe CSS .badge-qualidade.aguardando ausente!');
  }
  if (!html.includes('Aguardando leitura')) {
    throw new Error('Texto "Aguardando leitura" ausente no dashboard.html!');
  }
  if (!html.includes('id="graficoSemana"')) {
    throw new Error('Canvas #graficoSemana foi indevidamente removido!');
  }
  if (!html.includes('id="graficoHistorico"')) {
    throw new Error('Canvas #graficoHistorico foi indevidamente removido!');
  }
  console.log('✅ TESTE D APROVADO: Suporte a "Aguardando leitura" e integridade de elementos confirmados.');

  console.log('\n🎉 TODOS OS TESTES ESPECÍFICOS FORAM EXECUTADOS COM 100% DE SUCESSO!\n');
  process.exit(0);
}

executarTestesCorrecoes().catch(err => {
  console.error('\n❌ Erro durante testes específicos:', err);
  process.exit(1);
});
