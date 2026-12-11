// ============================================================
// ArIA – 2FA por OTP (One-Time Password)
// Código de 6 dígitos, expira em OTP_EXPIRY_MINUTES, até 3 tentativas.
// Canal oficial: e-mail. WhatsApp só funciona se houver provedor configurado.
// ============================================================
const crypto = require('crypto');
const { pool } = require('../config/database');
const { enviarEmail, escaparHtml } = require('./emailService');

const OTP_EXPIRY_MINUTES = parseInt(process.env.OTP_EXPIRY_MINUTES, 10) || 10;
const OTP_LENGTH = 6;
const MAX_ATTEMPTS = 3;

/** Código numérico de 6 dígitos criptograficamente seguro. */
function gerarCodigoOTP() {
  return String(crypto.randomInt(10 ** (OTP_LENGTH - 1), 10 ** OTP_LENGTH));
}

function calcularDataExpiracao(agora = new Date()) {
  return new Date(agora.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);
}

/** Canais realmente disponíveis neste servidor. */
function canaisDisponiveis() {
  return {
    email: true,
    whatsapp: Boolean(process.env.WHATSAPP_API_URL && process.env.WHATSAPP_API_TOKEN)
  };
}

function comparacaoSegura(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

async function enviarOTPEmail(email, nome, codigo) {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="font-family:'Segoe UI',sans-serif;color:#333;">
<div style="max-width:600px;margin:0 auto;padding:20px;">
  <div style="background:linear-gradient(135deg,#3DD68C,#1E9EBD);color:#fff;padding:24px;border-radius:8px 8px 0 0;text-align:center;">
    <h2 style="margin:0;">Código de acesso seguro</h2>
  </div>
  <div style="background:#f9f9f9;padding:24px;border-radius:0 0 8px 8px;">
    <p>Olá <strong>${escaparHtml(nome)}</strong>,</p>
    <p>Use o código abaixo para concluir seu login no ArIA:</p>
    <div style="background:#fff;border:2px solid #3DD68C;padding:20px;border-radius:8px;text-align:center;margin:20px 0;">
      <div style="font-size:36px;font-weight:bold;color:#1E9EBD;letter-spacing:6px;font-family:'Courier New',monospace;">${codigo}</div>
      <p style="color:#666;margin:10px 0 0;">Válido por ${OTP_EXPIRY_MINUTES} minutos</p>
    </div>
    <p style="background:#fff3cd;padding:10px;border-radius:4px;color:#856404;">Nunca compartilhe este código. A equipe ArIA nunca o solicitará.</p>
    <p>Se você não tentou entrar, ignore este e-mail e considere trocar sua senha.</p>
    <p style="font-size:12px;color:#666;">ArIA – Monitoramento Inteligente do Ar · SENAI Camaçari · 2026</p>
  </div>
</div></body></html>`;
  return enviarEmail(email, 'Seu código de acesso ArIA', html);
}

/** WhatsApp via API oficial configurada por variáveis de ambiente (POST JSON). */
async function enviarOTPWhatsApp(celular, nome, codigo) {
  const { whatsapp } = canaisDisponiveis();
  if (!whatsapp) return false;
  try {
    const resp = await fetch(process.env.WHATSAPP_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.WHATSAPP_API_TOKEN}`
      },
      body: JSON.stringify({
        to: celular,
        text: `ArIA: seu código de acesso é ${codigo}. Válido por ${OTP_EXPIRY_MINUTES} minutos. Não compartilhe.`
      })
    });
    return resp.ok;
  } catch (err) {
    console.error('Erro ao enviar OTP por WhatsApp:', err.message);
    return false;
  }
}

/**
 * Gera um novo OTP (invalidando os anteriores não usados) e envia ao usuário.
 */
async function gerarEEnviarOTP(usuarioId, tipo = 'email') {
  try {
    if (!['email', 'whatsapp'].includes(tipo)) {
      return { sucesso: false, mensagem: 'Canal de envio inválido.' };
    }
    if (!canaisDisponiveis()[tipo]) {
      return { sucesso: false, mensagem: 'Este canal de envio não está disponível. Use o e-mail.' };
    }

    const [usuarios] = await pool.execute('SELECT nome, email, celular FROM usuarios WHERE id = ?', [usuarioId]);
    if (usuarios.length === 0) return { sucesso: false, mensagem: 'Usuário não encontrado.' };

    const usuario = usuarios[0];
    const codigo = gerarCodigoOTP();
    const expiraEm = calcularDataExpiracao();

    // Invalida OTPs anteriores ainda não utilizados
    await pool.execute('DELETE FROM otp_tokens WHERE usuario_id = ? AND usado = 0', [usuarioId]);

    await pool.execute(
      `INSERT INTO otp_tokens (usuario_id, codigo_otp, tipo, max_tentativas, expira_em, created_at)
       VALUES (?, ?, ?, ?, ?, NOW())`,
      [usuarioId, codigo, tipo, MAX_ATTEMPTS, expiraEm]
    );

    const enviado = tipo === 'email'
      ? await enviarOTPEmail(usuario.email, usuario.nome, codigo)
      : await enviarOTPWhatsApp(usuario.celular, usuario.nome, codigo);

    if (!enviado) return { sucesso: false, mensagem: `Não foi possível enviar o código por ${tipo}.` };

    return {
      sucesso: true,
      mensagem: `Código enviado para o seu ${tipo === 'email' ? 'e-mail' : 'WhatsApp'}.`,
      expiresIn: OTP_EXPIRY_MINUTES * 60
    };
  } catch (err) {
    console.error('Erro ao gerar OTP:', err);
    return { sucesso: false, mensagem: 'Erro ao gerar código de acesso.' };
  }
}

/** Valida o código informado. Bloqueia após MAX_ATTEMPTS tentativas erradas. */
async function validarOTP(usuarioId, codigo, tipo = 'email') {
  try {
    const [otps] = await pool.execute(
      `SELECT * FROM otp_tokens
       WHERE usuario_id = ? AND tipo = ? AND usado = 0 AND expira_em > NOW()
       ORDER BY created_at DESC LIMIT 1`,
      [usuarioId, tipo]
    );
    if (otps.length === 0) return { valido: false, mensagem: 'Código expirado ou inválido.' };

    const otp = otps[0];
    const limite = otp.max_tentativas || MAX_ATTEMPTS;

    if (otp.tentativas >= limite) {
      return { valido: false, mensagem: 'Limite de tentativas excedido. Solicite um novo código.', tentativasRestantes: 0 };
    }

    if (!comparacaoSegura(otp.codigo_otp, String(codigo).trim())) {
      await pool.execute('UPDATE otp_tokens SET tentativas = tentativas + 1 WHERE id = ?', [otp.id]);
      return {
        valido: false,
        mensagem: 'Código incorreto.',
        tentativasRestantes: Math.max(0, limite - otp.tentativas - 1)
      };
    }

    await pool.execute('UPDATE otp_tokens SET usado = 1 WHERE id = ?', [otp.id]);
    return { valido: true, mensagem: 'Código validado com sucesso!' };
  } catch (err) {
    console.error('Erro ao validar OTP:', err);
    return { valido: false, mensagem: 'Erro ao validar código.' };
  }
}

/** Limpeza de OTPs expirados ou esgotados. */
async function removerOTPsExpirados() {
  try {
    const [resultado] = await pool.execute(
      'DELETE FROM otp_tokens WHERE expira_em < NOW() OR usado = 1 OR (tentativas >= max_tentativas AND created_at < DATE_SUB(NOW(), INTERVAL 1 HOUR))'
    );
    return resultado.affectedRows;
  } catch (err) {
    console.error('Erro ao remover OTPs expirados:', err);
    return 0;
  }
}

module.exports = {
  gerarEEnviarOTP,
  validarOTP,
  removerOTPsExpirados,
  gerarCodigoOTP,
  canaisDisponiveis,
  OTP_EXPIRY_MINUTES,
  OTP_LENGTH,
  MAX_ATTEMPTS
};
