// ============================================================
// ArIA – Serviço de E-mail
// Envio de notificações por SMTP
// ============================================================

const nodemailer = require('nodemailer');

/**
 * Configuração do transporte SMTP
 */
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.EMAIL_PORT) || 587,
  secure: false, // true para 465, false para outras portas
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

/**
 * Envia um email
 * @param {string} to - Destinatário
 * @param {string} subject - Assunto
 * @param {string} html - Corpo do email em HTML
 * @param {string} text - Corpo do email em texto plano (opcional)
 * @returns {Promise<boolean>} - Sucesso do envio
 */
async function enviarEmail(to, subject, html, text = '') {
  try {
    const mailOptions = {
      from: `"ArIA Monitoramento" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      html,
      text: text || html.replace(/<[^>]*>/g, '') // Remove tags HTML se não houver texto plano
    };

    const info = await transporter.sendMail(mailOptions);
    console.log(`📧 Email enviado: ${info.messageId}`);
    return true;
  } catch (error) {
    console.error('❌ Erro ao enviar email:', error.message);
    return false;
  }
}

/**
 * Envia email de contato do formulário
 * @param {Object} dados - Dados do formulário
 * @param {string} dados.nome - Nome do remetente
 * @param {string} dados.email - Email do remetente
 * @param {string} dados.assunto - Assunto da mensagem
 * @param {string} dados.mensagem - Conteúdo da mensagem
 * @returns {Promise<boolean>} - Sucesso do envio
 */
async function enviarEmailContato({ nome, email, assunto, mensagem }) {
  const assuntoEmail = assunto ? `ArIA - ${assunto}` : 'ArIA - Contato';

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>${assuntoEmail}</title>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #1e9ebd, #3dd28d); color: white; padding: 20px; border-radius: 8px 8px 0 0; }
        .content { background: #f9f9f9; padding: 20px; border-radius: 0 0 8px 8px; }
        .field { margin-bottom: 15px; }
        .label { font-weight: bold; color: #1e9ebd; }
        .footer { margin-top: 20px; padding-top: 20px; border-top: 1px solid #ddd; font-size: 12px; color: #666; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h2>📧 Nova mensagem de contato - ArIA</h2>
        </div>
        <div class="content">
          <div class="field">
            <div class="label">Nome:</div>
            <div>${nome}</div>
          </div>
          <div class="field">
            <div class="label">E-mail:</div>
            <div><a href="mailto:${email}">${email}</a></div>
          </div>
          <div class="field">
            <div class="label">Assunto:</div>
            <div>${assunto || 'Não informado'}</div>
          </div>
          <div class="field">
            <div class="label">Mensagem:</div>
            <div style="white-space: pre-wrap;">${mensagem}</div>
          </div>
          <div class="footer">
            <p><strong>ArIA - Monitoramento Inteligente do Ar</strong></p>
            <p>Esta mensagem foi enviada através do formulário de contato do sistema ArIA.</p>
            <p>Data/Hora: ${new Date().toLocaleString('pt-BR')}</p>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;

  return await enviarEmail(
    'ariamonitoramentointeligente@gmail.com',
    assuntoEmail,
    html
  );
}

module.exports = {
  enviarEmail,
  enviarEmailContato
};