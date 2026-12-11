jest.mock('../../config/database', () => ({ pool: { execute: jest.fn() } }));
jest.mock('../../services/emailService', () => ({
  enviarEmail: jest.fn().mockResolvedValue(true),
  escaparHtml: (v) => String(v)
}));

const { pool } = require('../../config/database');
const { enviarEmail } = require('../../services/emailService');
const { gerarCodigoOTP, gerarEEnviarOTP, validarOTP, OTP_EXPIRY_MINUTES, MAX_ATTEMPTS } = require('../../services/otpService');

const chamadas = (trecho) => pool.execute.mock.calls.filter(([sql]) => sql.includes(trecho));

describe('otpService – geração do código', () => {
  test('gera sempre 6 dígitos numéricos', () => {
    for (let i = 0; i < 500; i++) expect(gerarCodigoOTP()).toMatch(/^\d{6}$/);
  });
  test('os códigos variam (não é constante)', () => {
    const conjunto = new Set(Array.from({ length: 50 }, gerarCodigoOTP));
    expect(conjunto.size).toBeGreaterThan(30);
  });
});

describe('otpService – gerarEEnviarOTP', () => {
  beforeEach(() => {
    pool.execute.mockImplementation(async (sql) => {
      if (sql.includes('FROM usuarios')) return [[{ nome: 'Camila', email: 'camila@teste.com', celular: '71999999999' }]];
      return [{ affectedRows: 1 }];
    });
  });

  test('invalida OTPs anteriores antes de gravar o novo', async () => {
    await gerarEEnviarOTP(7, 'email');
    const ordem = pool.execute.mock.calls.map(([sql]) => sql);
    const iDelete = ordem.findIndex((s) => s.includes('DELETE FROM otp_tokens WHERE usuario_id = ? AND usado = 0'));
    const iInsert = ordem.findIndex((s) => s.includes('INSERT INTO otp_tokens'));
    expect(iDelete).toBeGreaterThan(-1);
    expect(iInsert).toBeGreaterThan(iDelete);
  });

  test('grava código de 6 dígitos com expiração e limite de 3 tentativas', async () => {
    const antes = Date.now();
    const r = await gerarEEnviarOTP(7, 'email');
    const [, params] = chamadas('INSERT INTO otp_tokens')[0];
    const [usuarioId, codigo, tipo, max, expiraEm] = params;
    expect(usuarioId).toBe(7);
    expect(codigo).toMatch(/^\d{6}$/);
    expect(tipo).toBe('email');
    expect(max).toBe(MAX_ATTEMPTS);
    const minutos = (expiraEm.getTime() - antes) / 60000;
    expect(minutos).toBeGreaterThan(OTP_EXPIRY_MINUTES - 0.1);
    expect(minutos).toBeLessThan(OTP_EXPIRY_MINUTES + 0.1);
    expect(r.sucesso).toBe(true);
    expect(enviarEmail).toHaveBeenCalledWith('camila@teste.com', expect.any(String), expect.stringContaining(codigo));
  });

  test('WhatsApp sem provedor configurado é recusado (sem placeholder)', async () => {
    const r = await gerarEEnviarOTP(7, 'whatsapp');
    expect(r.sucesso).toBe(false);
    expect(chamadas('INSERT INTO otp_tokens')).toHaveLength(0);
  });

  test('canal inválido é recusado', async () => {
    expect((await gerarEEnviarOTP(7, 'sms')).sucesso).toBe(false);
  });

  test('usuário inexistente', async () => {
    pool.execute.mockImplementation(async () => [[]]);
    expect((await gerarEEnviarOTP(999, 'email')).sucesso).toBe(false);
  });

  test('falha no envio de e-mail retorna erro', async () => {
    enviarEmail.mockResolvedValueOnce(false);
    expect((await gerarEEnviarOTP(7, 'email')).sucesso).toBe(false);
  });
});

describe('otpService – validarOTP', () => {
  const otp = (extra = {}) => ({ id: 1, codigo_otp: '123456', tentativas: 0, max_tentativas: 3, ...extra });

  test('código expirado/inexistente (a consulta filtra expira_em > NOW())', async () => {
    pool.execute.mockResolvedValueOnce([[]]);
    const r = await validarOTP(7, '123456');
    expect(r.valido).toBe(false);
    expect(r.mensagem).toMatch(/expirado/i);
    expect(pool.execute.mock.calls[0][0]).toContain('expira_em > NOW()');
  });

  test('código correto é aceito e marcado como usado', async () => {
    pool.execute.mockResolvedValueOnce([[otp()]]).mockResolvedValueOnce([{}]);
    const r = await validarOTP(7, '123456');
    expect(r.valido).toBe(true);
    expect(chamadas('SET usado = 1')).toHaveLength(1);
  });

  test('código errado incrementa tentativas e informa as restantes', async () => {
    pool.execute.mockResolvedValueOnce([[otp({ tentativas: 0 })]]).mockResolvedValueOnce([{}]);
    const r = await validarOTP(7, '000000');
    expect(r).toMatchObject({ valido: false, tentativasRestantes: 2 });
    expect(chamadas('tentativas = tentativas + 1')).toHaveLength(1);
  });

  test('terceira tentativa inválida zera as tentativas restantes', async () => {
    pool.execute.mockResolvedValueOnce([[otp({ tentativas: 2 })]]).mockResolvedValueOnce([{}]);
    const r = await validarOTP(7, '000000');
    expect(r.tentativasRestantes).toBe(0);
  });

  test('bloqueado após 3 tentativas inválidas: nem o código certo é aceito', async () => {
    pool.execute.mockResolvedValueOnce([[otp({ tentativas: 3 })]]);
    const r = await validarOTP(7, '123456');
    expect(r.valido).toBe(false);
    expect(r.mensagem).toMatch(/limite de tentativas/i);
    expect(chamadas('SET usado = 1')).toHaveLength(0);
  });

  test('erro de banco não valida o código', async () => {
    pool.execute.mockRejectedValueOnce(new Error('db down'));
    const r = await validarOTP(7, '123456');
    expect(r.valido).toBe(false);
  });
});
