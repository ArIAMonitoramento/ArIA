const nodemailer = require('nodemailer');

jest.mock('nodemailer', () => ({
  createTransport: jest.fn().mockReturnValue({
    sendMail: jest.fn().mockResolvedValue({ messageId: 'id-de-teste-123' })
  })
}));

const { enviarEmail } = require('../../services/emailService');

describe('emailService - enviarEmail', () => {
    test('deve enviar um email com sucesso e retornar true', async () => {
        const resultado = await enviarEmail('usuario@teste.com', 'Assunto de Teste', '<p>Teste</p>');
        expect(resultado).toBe(true);
    });
});

