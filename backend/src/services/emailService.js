// ============================================================
// ArIA – Serviço de E-mail (SMTP via Nodemailer)
// ============================================================
const nodemailer = require('nodemailer');

let transporter = null;
function obterTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.EMAIL_PORT, 10) || 587,
      secure: false,
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
    });
  }
  return transporter;
}

/** Escapa HTML para impedir injeção de marcação em e-mails com dados do usuário. */
function escaparHtml(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function enviarEmail(to, subject, html, text = '') {
  try {
    const info = await obterTransporter().sendMail({
      from: `"ArIA Monitoramento" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      html,
      text: text || html.replace(/<[^>]*>/g, '')
    });
    console.log(`📧 E-mail enviado: ${info.messageId}`);
    return true;
  } catch (error) {
    console.error('❌ Erro ao enviar e-mail:', error.message);
    return false;
  }
}

async function enviarEmailContato({ nome, email, assunto, mensagem }) {
  const assuntoEmail = assunto ? `ArIA - ${String(assunto).slice(0, 100)}` : 'ArIA - Contato';
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escaparHtml(assuntoEmail)}</title></head>
<body style="font-family:Arial,sans-serif;line-height:1.6;color:#333;">
<div style="max-width:600px;margin:0 auto;padding:20px;">
  <h2 style="color:#1e9ebd;">Nova mensagem de contato – ArIA</h2>
  <p><strong>Nome:</strong> ${escaparHtml(nome)}</p>
  <p><strong>E-mail:</strong> ${escaparHtml(email)}</p>
  <p><strong>Assunto:</strong> ${escaparHtml(assunto || 'Não informado')}</p>
  <p><strong>Mensagem:</strong></p>
  <div style="white-space:pre-wrap;">${escaparHtml(mensagem)}</div>
  <hr><p style="font-size:12px;color:#666;">Enviado pelo formulário de contato do ArIA em ${new Date().toLocaleString('pt-BR')}.</p>
</div></body></html>`;
  return enviarEmail(process.env.EMAIL_ALERTA || process.env.EMAIL_USER || 'ariamonitoramentointeligente@gmail.com', assuntoEmail, html);
}

module.exports = { enviarEmail, enviarEmailContato, escaparHtml };
