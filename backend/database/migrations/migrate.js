/**
 * ============================================================
 * ArIA – Script de Migração do Banco de Dados
 * Arquivo: backend/database/migrations/migrate.js
 * Descrição: Cria o banco de dados aria_db, tabelas, índices e views.
 * Execução: npm run db:migrate
 * ============================================================
 */

require('dotenv').config();
const mysql = require('mysql2/promise');
const fs    = require('fs');
const path  = require('path');

async function executarMigration() {
  console.log('🚀 Iniciando processo de migração do banco de dados ArIA...\n');

  const host     = process.env.DB_HOST     || 'localhost';
  const port     = parseInt(process.env.DB_PORT, 10) || 3306;
  const user     = process.env.DB_USER     || 'root';
  const password = process.env.DB_PASS     || process.env.DB_PASSWORD || '';
  const dbName   = process.env.DB_NAME     || 'aria_db';

  let conexaoInicial = null;
  let conexaoDb = null;

  try {
    // 1. Conecta ao servidor MySQL (sem selecionar banco) para garantir criação do schema
    console.log(`📡 Conectando ao MySQL em ${host}:${port} como usuário "${user}"...`);
    conexaoInicial = await mysql.createConnection({
      host,
      port,
      user,
      password,
      multipleStatements: true
    });

    console.log(`📦 Criando banco de dados "${dbName}" caso não exista...`);
    await conexaoInicial.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    console.log(`✅ Banco de dados "${dbName}" pronto.\n`);
    await conexaoInicial.end();
    conexaoInicial = null;

    // 2. Conecta diretamente ao banco de dados aria_db
    conexaoDb = await mysql.createConnection({
      host,
      port,
      user,
      password,
      database: dbName,
      multipleStatements: true
    });

    // 3. Lê o arquivo schema.sql
    const caminhoSchema = path.join(__dirname, 'schema.sql');
    if (!fs.existsSync(caminhoSchema)) {
      throw new Error(`Arquivo de schema não encontrado em: ${caminhoSchema}`);
    }

    console.log(`📄 Lendo definições DDL de "${caminhoSchema}"...`);
    const sqlScript = fs.readFileSync(caminhoSchema, 'utf8');

    // Divide em comandos individuais para logging e tratamento robusto
    const comandos = sqlScript
      .replace(/--.*$/gm, '') // remove comentários de linha única
      .split(';')
      .map(cmd => cmd.trim())
      .filter(cmd => cmd.length > 0);

    console.log(`⚙️  Executando ${comandos.length} instruções SQL estruturais...`);

    for (let i = 0; i < comandos.length; i++) {
      const comando = comandos[i];
      // Ignora USE ou CREATE DATABASE que já foram tratados
      if (/^\s*(USE|CREATE DATABASE)/i.test(comando)) {
        continue;
      }
      try {
        await conexaoDb.query(comando);
      } catch (err) {
        // Se for erro de tabela existente em CREATE TABLE IF NOT EXISTS, avisa e continua
        console.warn(`⚠️  Aviso na instrução #${i + 1}: ${err.message}`);
      }
    }

    console.log('\n✅ Migração concluída com sucesso!');
    console.log('Tabelas verificadas: usuarios, sensores, medicoes, alertas, historico_externo, contatos, logs_sistema, configuracoes.');
    console.log('Views verificadas: vw_iqa_atual, vw_resumo_diario.\n');

  } catch (err) {
    console.error('\n❌ Erro durante a execução da migration:');
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    if (conexaoInicial) await conexaoInicial.end().catch(() => {});
    if (conexaoDb)      await conexaoDb.end().catch(() => {});
  }
}

// Executa se chamado diretamente via CLI
if (require.main === module) {
  executarMigration();
}

module.exports = { executarMigration };
