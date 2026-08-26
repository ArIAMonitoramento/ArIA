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

/**
 * Envia notificação por e-mail quando um alerta crítico ou muito ruim de ar é gerado/escalonado
 * @param {Object} dadosAlerta - Dados da ocorrência
 * @param {number} dadosAlerta.sensorId - ID do sensor
 * @param {string} [dadosAlerta.sensorNome] - Nome da estação
 * @param {string} [dadosAlerta.localizacao] - Localização
 * @param {number} dadosAlerta.iqa - Índice IQA atingido
 * @param {string} dadosAlerta.nivel - Nível ('critico' ou 'muito_ruim')
 * @param {string} dadosAlerta.mensagem - Mensagem descritiva
 * @param {number|null} [dadosAlerta.pm25] - Concentração PM2.5
 * @param {number|null} [dadosAlerta.co2] - Concentração CO2
 * @param {string} [dadosAlerta.dataHora] - Data e hora formatada
 * @returns {Promise<boolean>}
 */
async function enviarEmailAlertaCritico({ sensorId, sensorNome, localizacao, iqa, nivel, mensagem, pm25, co2, dataHora }) {
  const assuntoEmail = `🚨 [ALERTA ${nivel.toUpperCase()}] ArIA - Qualidade do Ar Crítica no Sensor #${sensorId}`;
  const corNivel = nivel === 'critico' ? '#C0311E' : '#8B2FC9';
  const labelNivel = nivel === 'critico' ? 'CRÍTICO / PÉSSIMO' : 'MUITO RUIM';

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>${assuntoEmail}</title>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: ${corNivel}; color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center; }
        .content { background: #f9f9f9; padding: 24px; border-radius: 0 0 8px 8px; border: 1px solid #eee; }
        .badge { display: inline-block; background: ${corNivel}; color: white; padding: 4px 12px; border-radius: 12px; font-weight: bold; font-size: 14px; }
        .field { margin-bottom: 12px; }
        .label { font-weight: bold; color: #0A2E4A; }
        .box-iqa { background: white; border: 2px solid ${corNivel}; padding: 15px; border-radius: 8px; text-align: center; margin: 15px 0; }
        .box-iqa .iqa-num { font-size: 32px; font-weight: bold; color: ${corNivel}; }
        .footer { margin-top: 20px; padding-top: 15px; border-top: 1px solid #ddd; font-size: 12px; color: #666; text-align: center; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h2>🚨 ALERTA AMBIENTAL EMITIDO</h2>
          <p style="margin:0;">Plataforma ArIA – Monitoramento Inteligente do Ar</p>
        </div>
        <div class="content">
          <div style="text-align:center; margin-bottom:15px;">
            <span class="badge">Nível: ${labelNivel}</span>
          </div>

          <div class="box-iqa">
            <div style="font-size:12px; color:#666;">Índice de Qualidade do Ar (CONAMA 491/2018)</div>
            <div class="iqa-num">IQA ${iqa}</div>
            <div style="font-size:14px; font-weight:bold; color:${corNivel};">${mensagem}</div>
          </div>

          <div class="field">
            <span class="label">Estação / Sensor:</span>
            <span>${sensorNome || 'Sensor #' + sensorId}</span>
          </div>
          <div class="field">
            <span class="label">Localização:</span>
            <span>${localizacao || 'Camaçari / BA'}</span>
          </div>
          <div class="field">
            <span class="label">Partículas PM2.5:</span>
            <span>${pm25 !== null && pm25 !== undefined ? pm25 + ' μg/m³' : 'Não informado'}</span>
          </div>
          <div class="field">
            <span class="label">Dióxido de Carbono (CO₂):</span>
            <span>${co2 !== null && co2 !== undefined ? co2 + ' ppm' : 'Não informado'}</span>
          </div>
          <div class="field">
            <span class="label">Data/Hora da Emissão:</span>
            <span>${dataHora || new Date().toLocaleString('pt-BR')}</span>
          </div>

          <div class="footer">
            <p><strong>Atenção:</strong> Recomenda-se verificação imediata das estações de monitoramento e acionamento dos protocolos de emergência ambiental de Camaçari.</p>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;

  const destinatario = process.env.EMAIL_ALERTA_DESTINO || process.env.EMAIL_USER || 'ariamonitoramentointeligente@gmail.com';
  return await enviarEmail(destinatario, assuntoEmail, html);
}

module.exports = {
  enviarEmail,
  enviarEmailContato,
  enviarEmailAlertaCritico
};