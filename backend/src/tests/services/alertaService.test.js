jest.mock('../../config/database', () => ({ pool: { execute: jest.fn() } }));
jest.mock('../../services/emailService', () => ({
  enviarEmail: jest.fn().mockResolvedValue(true),
  escaparHtml: (v) => String(v)
}));

const { pool } = require('../../config/database');
const { enviarEmail } = require('../../services/emailService');
const { processarAlertaMedicao, obterNivelIQA, resolverAlerta, DEBOUNCE_MS } = require('../../services/alertaService');

/** Simula o banco respondendo por trecho do SQL. */
function simularBanco({ ativo = null } = {}) {
  pool.execute.mockImplementation(async (sql) => {
    if (sql.includes('SELECT nome FROM sensores')) return [[{ nome: 'Polo Industrial' }]];
    if (sql.includes('SELECT id, nivel FROM alertas')) return [ativo ? [ativo] : []];
    if (sql.includes('SELECT id, nivel, iqa, created_at FROM alertas')) return [ativo ? [ativo] : []];
    if (sql.includes('INSERT INTO alertas')) return [{ insertId: 99 }];
    return [{ affectedRows: 1 }];
  });
}
const chamadas = (trecho) => pool.execute.mock.calls.filter(([sql]) => sql.includes(trecho));
const AGORA = new Date('2026-12-01T12:00:00Z');
const minutosAtras = (m) => new Date(AGORA.getTime() - m * 60 * 1000);

describe('alertaService – faixas de IQA', () => {
  test.each([
    [0, null], [40, null],
    [41, 'moderado'], [80, 'moderado'],
    [81, 'ruim'], [120, 'ruim'],
    [121, 'muito_ruim'], [200, 'muito_ruim'],
    [201, 'critico'], [350, 'critico']
  ])('IQA %i → nível %s', (iqa, esperado) => {
    expect(obterNivelIQA(iqa)).toBe(esperado);
  });
});

describe('alertaService – processarAlertaMedicao', () => {
  test('ignora IQA nulo sem consultar o banco', async () => {
    expect(await processarAlertaMedicao(1, null)).toBeNull();
    expect(pool.execute).not.toHaveBeenCalled();
  });

  test('cria o primeiro alerta quando não há alerta ativo', async () => {
    simularBanco();
    const r = await processarAlertaMedicao(1, 90, { pm25: 40 }, AGORA);
    expect(r).toMatchObject({ id: 99, nivel: 'ruim', novo: true });
    expect(chamadas('INSERT INTO alertas')).toHaveLength(1);
  });

  test('unicidade: com alerta ativo do mesmo nível não cria outro', async () => {
    simularBanco({ ativo: { id: 5, nivel: 'ruim', iqa: 90, created_at: minutosAtras(10) } });
    const r = await processarAlertaMedicao(1, 95, {}, AGORA);
    expect(r.ignoradoPorDebounce).toBe(true);
    expect(chamadas('INSERT INTO alertas')).toHaveLength(0);
  });

  test('escalonamento: encerra o alerta anterior e cria um mais grave', async () => {
    simularBanco({ ativo: { id: 5, nivel: 'ruim', iqa: 90, created_at: minutosAtras(10) } });
    const r = await processarAlertaMedicao(1, 150, {}, AGORA);
    expect(r).toMatchObject({ nivel: 'muito_ruim', escalonado: true });
    const encerra = chamadas('UPDATE alertas SET ativo = 0, resolvido_em = NOW() WHERE id = ?');
    expect(encerra).toHaveLength(1);
    expect(encerra[0][1]).toEqual([5]);
    expect(chamadas('INSERT INTO alertas')).toHaveLength(1);
    expect(chamadas('INSERT INTO alertas')[0][1][1]).toBe('muito_ruim');
  });

  test('escalonamento não ocorre para nível menor ou igual', async () => {
    simularBanco({ ativo: { id: 5, nivel: 'muito_ruim', iqa: 150, created_at: minutosAtras(5) } });
    const r = await processarAlertaMedicao(1, 90, {}, AGORA);
    expect(r.ignoradoPorDebounce).toBe(true);
    expect(chamadas('INSERT INTO alertas')).toHaveLength(0);
  });

  test('debounce: dentro de 60 min mantém, após 60 min apenas atualiza o alerta existente', async () => {
    simularBanco({ ativo: { id: 5, nivel: 'ruim', iqa: 90, created_at: minutosAtras(59) } });
    const dentro = await processarAlertaMedicao(1, 92, {}, AGORA);
    expect(dentro.ignoradoPorDebounce).toBe(true);

    pool.execute.mockClear();
    simularBanco({ ativo: { id: 5, nivel: 'ruim', iqa: 90, created_at: minutosAtras(61) } });
    const fora = await processarAlertaMedicao(1, 92, {}, AGORA);
    expect(fora.atualizado).toBe(true);
    expect(chamadas('INSERT INTO alertas')).toHaveLength(0);
    expect(chamadas('UPDATE alertas SET iqa = ?')).toHaveLength(1);
    expect(DEBOUNCE_MS).toBe(3600000);
  });

  test('resolução automática: IQA <= 40 encerra o alerta ativo', async () => {
    simularBanco({ ativo: { id: 5, nivel: 'ruim' } });
    const r = await processarAlertaMedicao(1, 40, {}, AGORA);
    expect(r).toEqual({ resolvidoAutomaticamente: true });
    expect(chamadas('UPDATE alertas SET ativo = 0, resolvido_em = NOW() WHERE sensor_id = ?')).toHaveLength(1);
  });

  test('IQA <= 40 sem alerta ativo não faz nada', async () => {
    simularBanco();
    expect(await processarAlertaMedicao(1, 25, {}, AGORA)).toBeNull();
    expect(chamadas('UPDATE alertas')).toHaveLength(0);
  });

  test('nível crítico envia e-mail; níveis menores não', async () => {
    simularBanco();
    await processarAlertaMedicao(1, 250, {}, AGORA);
    await new Promise((r) => setImmediate(r));
    expect(enviarEmail).toHaveBeenCalledTimes(1);

    enviarEmail.mockClear();
    simularBanco();
    await processarAlertaMedicao(1, 100, {}, AGORA);
    await new Promise((r) => setImmediate(r));
    expect(enviarEmail).not.toHaveBeenCalled();
  });

  test('falha no envio de e-mail não derruba o processamento', async () => {
    enviarEmail.mockRejectedValueOnce(new Error('SMTP fora do ar'));
    simularBanco();
    await expect(processarAlertaMedicao(1, 250, {}, AGORA)).resolves.toMatchObject({ nivel: 'critico' });
  });
});

describe('alertaService – resolverAlerta (manual)', () => {
  test('retorna false para alerta inexistente', async () => {
    pool.execute.mockResolvedValueOnce([[]]);
    expect(await resolverAlerta(123)).toBe(false);
  });
  test('resolve alerta existente', async () => {
    pool.execute.mockResolvedValueOnce([[{ id: 3, nivel: 'ruim', iqa: 90, estacao_nome: 'Centro' }]]).mockResolvedValue([{}]);
    expect(await resolverAlerta(3, 1)).toBe(true);
  });
});
