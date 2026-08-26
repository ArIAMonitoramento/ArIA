// ============================================================
// ArIA – Configuração do Banco de Dados MySQL
// Utiliza pool de conexões para melhor desempenho
// ============================================================

const mysql = require('mysql2/promise');
require('dotenv').config();

// Pool de conexões – reutiliza conexões abertas em vez de criar novas a cada requisição
const pool = mysql.createPool({
  host:            process.env.DB_HOST     || 'localhost',
  port:            process.env.DB_PORT     || 3306,
  database:        process.env.DB_NAME     || 'aria_db',
  user:            process.env.DB_USER     || 'root',
  password:        process.env.DB_PASS     || process.env.DB_PASSWORD || '',
  waitForConnections: true,
  connectionLimit:    10,   // máximo de conexões simultâneas
  queueLimit:         0,    // sem limite de fila
  timezone:           '-03:00' // fuso horário de Brasília
});

// Testa a conexão ao iniciar o servidor
async function testarConexao() {
  try {
    const conn = await pool.getConnection();
    console.log('✅ Banco de dados MySQL conectado com sucesso!');
    conn.release();
  } catch (err) {
    console.error('❌ Erro ao conectar ao banco de dados:', err.message);
    process.exit(1); // encerra o processo se não conseguir conectar
  }
}

module.exports = { pool, testarConexao };
