/**
 * ============================================================
 * ArIA – Script de População Inicial (Seed) do Banco de Dados
 * Arquivo: backend/database/seeds/seed.js
 * Descrição: Insere dados iniciais necessários (usuários, sensores, configs, histórico)
 *            de forma idempotente (sem duplicar registros existentes).
 * Execução: npm run db:seed
 * ============================================================
 */

require('dotenv').config();
const mysql  = require('mysql2/promise');
const bcrypt = require('bcryptjs');

async function executarSeed() {
  console.log('🌱 Iniciando processo de povoamento inicial (seed) do banco de dados ArIA...\n');

  const host     = process.env.DB_HOST     || 'localhost';
  const port     = parseInt(process.env.DB_PORT, 10) || 3306;
  const user     = process.env.DB_USER     || 'root';
  const password = process.env.DB_PASS     || process.env.DB_PASSWORD || '';
  const dbName   = process.env.DB_NAME     || 'aria_db';

  let conexao = null;

  try {
    conexao = await mysql.createConnection({
      host,
      port,
      user,
      password,
      database: dbName
    });

    console.log(`✅ Conectado ao banco "${dbName}".`);

    // 1. Inserção de Usuários Iniciais (com hash bcrypt custo 12)
    console.log('👤 Inserindo usuários padrão do sistema...');
    const senhaHashPadrao = await bcrypt.hash('Aria2026!', 12);

    const usuariosIniciais = [
      { nome: 'Camila Paranhos', email: 'camila@senai.com',  perfil: 'admin',   org: 'SENAI Camaçari', cargo: 'Desenvolvedora' },
      { nome: 'Juliana Cardoso', email: 'juliana@senai.com', perfil: 'gestor',  org: 'SENAI Camaçari', cargo: 'Gestora de Dados' },
      { nome: 'Maria Zaine',     email: 'maria@senai.com',   perfil: 'gestor',  org: 'SENAI Camaçari', cargo: 'Analista Ambiental' },
      { nome: 'Sam Rodrigues',   email: 'sam@senai.com',     perfil: 'usuario', org: null,             cargo: null },
      { nome: 'Simeon Gomes',    email: 'simeon@senai.com',  perfil: 'admin',   org: 'SENAI Camaçari', cargo: 'Desenvolvedor' }
    ];

    for (const u of usuariosIniciais) {
      const [existe] = await conexao.execute('SELECT id FROM usuarios WHERE email = ?', [u.email]);
      if (existe.length === 0) {
        await conexao.execute(
          `INSERT INTO usuarios (nome, email, senha_hash, perfil, organizacao, cargo, ativo, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, NOW())`,
          [u.nome, u.email, senhaHashPadrao, u.perfil, u.org, u.cargo]
        );
        console.log(`   + Usuário criado: ${u.nome} (${u.email}) [${u.perfil}]`);
      } else {
        console.log(`   * Usuário já existente: ${u.email}`);
      }
    }

    // 2. Inserção de Sensores Iniciais (Camaçari/BA)
    console.log('\n📡 Inserindo pontos de monitoramento / sensores...');
    const sensoresIniciais = [
      { id: 1, nome: 'Sensor Centro',      local: 'Centro, Camaçari/BA',          lat: -12.6978, lng: -38.3100, ativo: 1 },
      { id: 2, nome: 'Sensor Polo',        local: 'Polo Industrial, Camaçari/BA', lat: -12.6650, lng: -38.3350, ativo: 1 },
      { id: 3, nome: 'Sensor Abrantes',    local: 'Abrantes, Camaçari/BA',        lat: -12.7200, lng: -38.2800, ativo: 1 },
      { id: 4, nome: 'Sensor Porto',       local: 'Porto de Camaçari/BA',         lat: -12.6500, lng: -38.3000, ativo: 0 },
      { id: 5, nome: 'Sensor Bairro Novo', local: 'Bairro Novo, Camaçari/BA',     lat: -12.7100, lng: -38.3200, ativo: 1 }
    ];

    for (const s of sensoresIniciais) {
      const [existe] = await conexao.execute('SELECT id FROM sensores WHERE id = ?', [s.id]);
      if (existe.length === 0) {
        await conexao.execute(
          `INSERT INTO sensores (id, nome, localizacao, latitude, longitude, ativo, created_at)
           VALUES (?, ?, ?, ?, ?, ?, NOW())`,
          [s.id, s.nome, s.local, s.lat, s.lng, s.ativo]
        );
        console.log(`   + Sensor #${s.id} cadastrado: ${s.nome}`);
      } else {
        console.log(`   * Sensor #${s.id} já existente: ${s.nome}`);
      }
    }

    // 3. Inserção de Configurações Padrão
    console.log('\n⚙️  Inserindo configurações padrão do sistema...');
    const configs = [
      { chave: 'intervalo_leitura_seg',     valor: '30',                                    desc: 'Intervalo padrão entre leituras em segundos' },
      { chave: 'limite_alerta_iqa_ruim',    valor: '81',                                    desc: 'IQA mínimo para alerta de qualidade ruim' },
      { chave: 'limite_alerta_iqa_critico', valor: '121',                                   desc: 'IQA mínimo para alerta crítico' },
      { chave: 'retencao_dados_dias',       valor: '365',                                   desc: 'Retenção de histórico em dias' },
      { chave: 'email_alertas',             valor: 'ariamonitoramentointeligente@gmail.com', desc: 'E-mail administrativo de alertas' },
      { chave: 'versao_sistema',            valor: '1.0.0',                                 desc: 'Versão do sistema ArIA' }
    ];

    for (const c of configs) {
      await conexao.execute(
        `INSERT INTO configuracoes (chave, valor, descricao, updated_at)
         VALUES (?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE valor = VALUES(valor), descricao = VALUES(descricao)`,
        [c.chave, c.valor, c.desc]
      );
      console.log(`   + Configuração ajustada: ${c.chave} = ${c.valor}`);
    }

    // 4. Inserção de Amostras Iniciais de Medições (se a tabela estiver vazia)
    const [medicoesCount] = await conexao.execute('SELECT COUNT(*) AS total FROM medicoes');
    if (medicoesCount[0].total === 0) {
      console.log('\n📊 Inserindo medições iniciais de exemplo...');
      const medicoesAmostra = [
        { sensor_id: 1, co2: 531.5, pm25: 7.8,  pm10: 14.2, co: 0.7, temp: 28.6, umid: 71.5, lat: -12.6978, lng: -38.3100, iqa: 30 },
        { sensor_id: 2, co2: 718.9, pm25: 21.8, pm10: 44.1, co: 2.7, temp: 29.9, umid: 65.5, lat: -12.6650, lng: -38.3350, iqa: 86 },
        { sensor_id: 3, co2: 443.7, pm25: 5.0,  pm10: 10.1, co: 0.4, temp: 27.8, umid: 77.5, lat: -12.7200, lng: -38.2800, iqa: 19 },
        { sensor_id: 5, co2: 495.8, pm25: 7.1,  pm10: 14.0, co: 0.6, temp: 28.2, umid: 74.0, lat: -12.7100, lng: -38.3200, iqa: 28 }
      ];

      for (const m of medicoesAmostra) {
        await conexao.execute(
          `INSERT INTO medicoes (sensor_id, co2, pm25, pm10, co, temperatura, umidade, latitude, longitude, iqa, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [m.sensor_id, m.co2, m.pm25, m.pm10, m.co, m.temp, m.umid, m.lat, m.lng, m.iqa]
        );
        await conexao.execute('UPDATE sensores SET ultima_leitura = NOW() WHERE id = ?', [m.sensor_id]);
      }
      console.log(`   + ${medicoesAmostra.length} medições de referência inseridas.`);
    } else {
      console.log(`\nℹ️  Tabela de medições já contém ${medicoesCount[0].total} registros.`);
    }

    // 5. Inserção de Amostras de Histórico Externo (se estiver vazio)
    const [histCount] = await conexao.execute('SELECT COUNT(*) AS total FROM historico_externo');
    if (histCount[0].total === 0) {
      console.log('\n📈 Inserindo dados de referência histórica externa...');
      const historicosAmostra = [
        { fonte_id: 1, data: '2026-02-01', pm25: 18.5, pm10: 36.2, co2: 620.0, co: 2.1, iqa: 74 },
        { fonte_id: 1, data: '2026-02-15', pm25: 14.2, pm10: 28.6, co2: 590.0, co: 1.7, iqa: 57 },
        { fonte_id: 2, data: '2026-02-01', pm25: 20.1, pm10: 40.5, co2: 635.0, co: 2.4, iqa: 80 },
        { fonte_id: 2, data: '2026-02-15', pm25: 17.6, pm10: 35.2, co2: 615.0, co: 2.0, iqa: 70 },
        { fonte_id: 3, data: '2026-02-01', pm25: 19.3, pm10: 38.4, co2: 628.0, co: 2.3, iqa: 77 },
        { fonte_id: 3, data: '2026-02-15', pm25: 16.2, pm10: 32.8, co2: 608.0, co: 1.9, iqa: 65 }
      ];

      for (const h of historicosAmostra) {
        await conexao.execute(
          `INSERT INTO historico_externo (fonte_id, data_referencia, pm25, pm10, co2, co, iqa, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
          [h.fonte_id, h.data, h.pm25, h.pm10, h.co2, h.co, h.iqa]
        );
      }
      console.log(`   + ${historicosAmostra.length} registros históricos externos inseridos.`);
    }

    console.log('\n✅ Povoamento inicial (seed) concluído com sucesso!\n');

  } catch (err) {
    console.error('\n❌ Erro durante a execução do seed:');
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    if (conexao) await conexao.end().catch(() => {});
  }
}

// Executa se chamado diretamente via CLI
if (require.main === module) {
  executarSeed();
}

module.exports = { executarSeed };
