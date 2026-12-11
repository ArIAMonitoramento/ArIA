// ArIA – Limites de requisições (proteção contra força bruta e spam)
const rateLimit = require('express-rate-limit');

function criarLimitador({ janelaMin, max, mensagem }) {
  return rateLimit({
    windowMs: janelaMin * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { erro: mensagem }
  });
}

const limiteLogin = criarLimitador({
  janelaMin: 15, max: 10,
  mensagem: 'Muitas tentativas de login. Aguarde 15 minutos e tente novamente.'
});
const limiteCadastro = criarLimitador({
  janelaMin: 60, max: 10,
  mensagem: 'Muitos cadastros a partir deste endereço. Tente novamente mais tarde.'
});
const limiteOtp = criarLimitador({
  janelaMin: 15, max: 15,
  mensagem: 'Muitas solicitações de código. Aguarde alguns minutos.'
});
const limiteContato = criarLimitador({
  janelaMin: 60, max: 5,
  mensagem: 'Limite de mensagens atingido. Tente novamente em uma hora.'
});

module.exports = { limiteLogin, limiteCadastro, limiteOtp, limiteContato, criarLimitador };
