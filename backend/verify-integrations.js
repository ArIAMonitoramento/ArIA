#!/usr/bin/env node
/**
 * ArIA – Verificador de Integrações
 * Valida de verdade: variáveis, MySQL, SMTP, API Gemini e endpoints ambientais.
 * Uso: npm run verify
 */
require('dotenv').config();
const nodemailer = require('nodemailer');
const { pool, testarConexao } = require('./src/config/database');
const { buscarJSON, normalizarLeituras, fontesConfiguradas } = require('./src/services/apiService');

let falhas = 0;
const ok = (m) => console.log(`  ✅ ${m}`);
const aviso = (m) => console.log(`  ⚠️  ${m}`);
const erro = (m) => { falhas++; console.log(`  ❌ ${m}`); };

async function comTimeout(promessa, ms, rotulo) {
  let t;
  const limite = new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${rotulo}: timeout de ${ms} ms`)), ms); });
  try { return await Promise.race([promessa, limite]); } finally { clearTimeout(t); }
}

(async () => {
  console.log('\n🔍 ArIA – Verificador de Integrações\n' + '='.repeat(60));

  console.log('\n📋 Variáveis de ambiente');
  const obrigatorias = ['DB_HOST', 'DB_NAME', 'DB_USER', 'JWT_SECRET', 'CODIGO_AUTORIZACAO_GESTOR', 'GEMINI_API_KEY', 'EMAIL_USER', 'EMAIL_PASS', 'API_PUBLIC_URL'];
  obrigatorias.forEach((v) => (process.env[v] ? ok(v) : erro(`${v} não definida`)));
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) erro('JWT_SECRET deve ter ao menos 32 caracteres');
  ['CETREL_API_URL', 'INEMA_API_URL', 'CLIMATE_API_URL'].forEach((v) => (process.env[v] ? ok(v) : aviso(`${v} não definida (fonte desativada)`)));

  console.log('\n🗄️  MySQL');
  try {
    await comTimeout(testarConexao(), 8000, 'MySQL');
    const [cols] = await pool.query("SHOW COLUMNS FROM sensores LIKE 'codigo_externo'");
    cols.length ? ok('Migração 001 aplicada (fonte/codigo_externo)') : erro('Falta executar database/migration_001_fontes_externas.sql');
  } catch (e) { erro(`MySQL: ${e.message}`); }

  console.log('\n📧 SMTP');
  try {
    const t = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.EMAIL_PORT, 10) || 587,
      secure: false,
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
    });
    await comTimeout(t.verify(), 10000, 'SMTP');
    ok('Conexão e autenticação SMTP válidas');
  } catch (e) { erro(`SMTP: ${e.message}`); }

  console.log('\n🤖 Google Gemini (chamada real)');
  if (!process.env.GEMINI_API_KEY) {
    erro('GEMINI_API_KEY ausente');
  } else {
    const modelo = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    try {
      const resp = await comTimeout(fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Responda apenas: ok' }] }], generationConfig: { maxOutputTokens: 10 } })
      }), 15000, 'Gemini');
      resp.ok ? ok(`Gemini respondeu (modelo ${modelo})`) : erro(`Gemini HTTP ${resp.status} (modelo ${modelo})`);
    } catch (e) { erro(`Gemini: ${e.message}`); }
  }

  console.log('\n🌎 Endpoints ambientais');
  const fontes = fontesConfiguradas();
  if (fontes.length === 0) aviso('Nenhuma fonte (CETREL/INEMA) configurada');
  for (const f of fontes) {
    try {
      const dados = await buscarJSON(f.url, { headers: f.chave ? { Authorization: `Bearer ${f.chave}`, 'X-API-Key': f.chave } : {}, usarCache: false });
      const leituras = normalizarLeituras(f.id, dados);
      leituras.length ? ok(`${f.id.toUpperCase()}: ${leituras.length} leitura(s) válida(s)`) : erro(`${f.id.toUpperCase()}: respondeu, mas nenhuma leitura reconhecida (revise o formato)`);
    } catch (e) { erro(`${f.id.toUpperCase()}: ${e.message}`); }
  }
  if (process.env.CLIMATE_API_URL) {
    try {
      const url = `${process.env.CLIMATE_API_URL}?latitude=${process.env.CLIMATE_LAT || '-12.6978'}&longitude=${process.env.CLIMATE_LON || '-38.3240'}&current=temperature_2m,relative_humidity_2m`;
      const d = await buscarJSON(url, { usarCache: false });
      d.current ? ok(`Clima: ${d.current.temperature_2m} °C, ${d.current.relative_humidity_2m} %`) : erro('Clima: resposta sem "current"');
    } catch (e) { erro(`Clima: ${e.message}`); }
  }

  console.log('\n' + '='.repeat(60));
  console.log(falhas === 0 ? '✅ Todas as verificações passaram.' : `❌ ${falhas} verificação(ões) com falha.`);
  await pool.end().catch(() => {});
  process.exit(falhas === 0 ? 0 : 1);
})();
