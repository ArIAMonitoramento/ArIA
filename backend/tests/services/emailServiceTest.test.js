const { enviarEmail } = require('../../src/services/emailService');
const nodemailer = require('nodemailer');

// 1. Mock do nodemailer configurado no topo do arquivo
jest.mock('nodemailer', () => ({
  createTransport: jest.fn().mockReturnValue({
    sendMail: jest.fn().mockResolvedValue({ messageId: 'id-de-teste-123' })
  })
}));

describe('pedidoService - enviarEmail', () => {
  it('deve enviar e-mail com sucesso e retornar true', async () => {
    const resultado = await enviarEmail('usuario@teste.com', 'Assunto', '<p>Teste</p>');
    expect(resultado).toBe(true);
  });
});