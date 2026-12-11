#!/usr/bin/env node
/**
 * ArIA – Cria (ou promove) o primeiro administrador.
 * Uso:  ADMIN_NOME="Camila Paranhos" ADMIN_EMAIL=voce@dominio.com \
 *       ADMIN_CELULAR=71999999999 ADMIN_SENHA='senha-forte' npm run db:admin
 * A senha NUNCA fica no código: é informada só na hora, e salva com bcrypt.
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const bcrypt = require('bcryptjs');
const { pool } = require('../src/config/database');

(async () => {
  const { ADMIN_NOME, ADMIN_EMAIL, ADMIN_CELULAR, ADMIN_SENHA } = process.env;
  if (!ADMIN_NOME || !ADMIN_EMAIL || !ADMIN_CELULAR || !ADMIN_SENHA) {
    console.error('Informe ADMIN_NOME, ADMIN_EMAIL, ADMIN_CELULAR e ADMIN_SENHA.');
    process.exit(1);
  }
  if (ADMIN_SENHA.length < 10) {
    console.error('Use uma senha com ao menos 10 caracteres.');
    process.exit(1);
  }
  const email = ADMIN_EMAIL.toLowerCase().trim();
  const celular = ADMIN_CELULAR.replace(/\D/g, '');
  const hash = await bcrypt.hash(ADMIN_SENHA, 12);
  const [ex] = await pool.execute('SELECT id FROM usuarios WHERE email = ?', [email]);
  if (ex.length) {
    await pool.execute("UPDATE usuarios SET senha_hash = ?, perfil = 'admin', ativo = 1 WHERE id = ?", [hash, ex[0].id]);
    console.log(`✅ Usuário existente promovido a administrador: ${email}`);
  } else {
    await pool.execute(
      "INSERT INTO usuarios (nome, email, celular, senha_hash, perfil, ativo, created_at) VALUES (?, ?, ?, ?, 'admin', 1, NOW())",
      [ADMIN_NOME.trim(), email, celular, hash]
    );
    console.log(`✅ Administrador criado: ${email}`);
  }
  await pool.end();
})().catch((e) => { console.error('Erro:', e.message); process.exit(1); });
