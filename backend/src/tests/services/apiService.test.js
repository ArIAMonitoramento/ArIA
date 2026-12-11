jest.mock('../../config/database', () => ({ pool: { execute: jest.fn() } }));
jest.mock('../../services/alertaService', () => ({
  processarAlertaMedicao: jest.fn().mockResolvedValue(null),
  registrarLog: jest.fn().mockResolvedValue(undefined)
}));

const { pool } = require('../../config/database');
const { processarAlertaMedicao, registrarLog } = require('../../services/alertaService');
const api = require('../../services/apiService');

const resp = (corpo, { ok = true, status = 200 } = {}) => ({ ok, status, json: async () => corpo });

beforeEach(() => {
  process.env.API_RETRIES = '2';
  process.env.API_TIMEOUT_MS = '200';
  process.env.API_RETRY_DELAY_MS = '1';
  process.env.CETREL_API_URL = 'https://cetrel.exemplo/leituras';
  delete process.env.INEMA_API_URL;
  delete process.env.CLIMATE_API_URL;
  api.limparCache();
  global.fetch = jest.fn();
});
afterAll(() => { delete global.fetch; });

describe('apiService – parsing de dados externos', () => {
  test('reconhece campos alternativos e converte textos numéricos', () => {
    const r = api.normalizarLeituras('cetrel', {
      dados: [{ estacao: 'CAMARA', nome: 'Centro', timestamp: '2026-12-01T10:00:00Z', 'PM2.5': '40,2', pm10: 60, co: '3.5', temperatura: 31, umidade: 60, lat: -12.69, lon: -38.31 }]
    });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ fonte: 'cetrel', codigo: 'CAMARA', pm25: 40.2, pm10: 60, co: 3.5, latitude: -12.69, longitude: -38.31 });
    expect(r[0].dataLeitura).toBeInstanceOf(Date);
  });

  test('converte CO de ppm para mg/m³', () => {
    const [l] = api.normalizarLeituras('inema', [{ id: 'A1', data: '2026-12-01T10:00:00Z', co: 10, co_unidade: 'ppm' }]);
    expect(l.co).toBeCloseTo(11.45, 2);
  });

  test('descarta itens sem estação, sem data ou sem poluentes', () => {
    const r = api.normalizarLeituras('cetrel', [
      { data: '2026-12-01T10:00:00Z', pm25: 10 },
      { id: 'X', pm25: 10 },
      { id: 'Y', data: '2026-12-01T10:00:00Z', temperatura: 30 },
      { id: 'Z', data: 'não-é-data', pm25: 10 },
      null,
      { id: 'OK', data: '2026-12-01T10:00:00Z', pm25: 10 }
    ]);
    expect(r.map((x) => x.codigo)).toEqual(['OK']);
  });

  test('valores fora da faixa física viram null (ex.: -999 de sensor com falha)', () => {
    const [l] = api.normalizarLeituras('cetrel', [{ id: 'A', data: '2026-12-01T10:00:00Z', pm25: -999, pm10: 40, umidade: 150 }]);
    expect(l.pm25).toBeNull();
    expect(l.umidade).toBeNull();
    expect(l.pm10).toBe(40);
  });

  test('payload inesperado resulta em lista vazia', () => {
    expect(api.normalizarLeituras('x', { erro: 'x' })).toEqual([]);
    expect(api.normalizarLeituras('x', null)).toEqual([]);
  });
});

describe('apiService – HTTP (timeout, retry e cache)', () => {
  test('repete em erro 5xx e retorna quando a API se recupera', async () => {
    global.fetch.mockResolvedValueOnce(resp({}, { ok: false, status: 503 })).mockResolvedValueOnce(resp({ ok: 1 }));
    await expect(api.buscarJSON('https://x/a')).resolves.toEqual({ ok: 1 });
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  test('não repete erro 4xx (exceto 429)', async () => {
    global.fetch.mockResolvedValue(resp({}, { ok: false, status: 404 }));
    await expect(api.buscarJSON('https://x/b')).rejects.toThrow('HTTP 404');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('falha após esgotar as tentativas', async () => {
    global.fetch.mockResolvedValue(resp({}, { ok: false, status: 500 }));
    await expect(api.buscarJSON('https://x/c')).rejects.toThrow('HTTP 500');
    expect(global.fetch).toHaveBeenCalledTimes(3);
  });

  test('timeout aborta a requisição e informa o tempo limite', async () => {
    process.env.API_RETRIES = '0';
    global.fetch.mockImplementation((url, { signal }) => new Promise((_, rej) => {
      signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; rej(e); });
    }));
    await expect(api.buscarJSON('https://x/d')).rejects.toThrow(/Timeout/);
  });

  test('usa cache em memória na segunda chamada', async () => {
    global.fetch.mockResolvedValue(resp({ a: 1 }));
    await api.buscarJSON('https://x/e');
    await api.buscarJSON('https://x/e');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});

describe('apiService – persistência, IQA e alertas', () => {
  const leitura = { fonte: 'cetrel', codigo: 'POLO', nome: 'Polo', latitude: -12.66, longitude: -38.33, dataLeitura: new Date('2026-12-01T10:00:00Z'), pm25: 40.2, pm10: null, co: 3.5, temperatura: 31, umidade: 60 };

  function banco({ estacao = true, duplicada = false } = {}) {
    pool.execute.mockImplementation(async (sql) => {
      if (sql.includes('FROM sensores WHERE fonte')) return [estacao ? [{ id: 2 }] : []];
      if (sql.includes('INSERT INTO sensores')) return [{ insertId: 2 }];
      if (sql.includes('FROM medicoes WHERE sensor_id')) return [duplicada ? [{ id: 1 }] : []];
      if (sql.includes('INSERT INTO medicoes')) return [{ insertId: 26 }];
      return [{ affectedRows: 1 }];
    });
  }

  test('calcula o IQA ignorando poluente null e aciona o alerta', async () => {
    banco();
    const r = await api.persistirLeitura(leitura);
    expect(r).toMatchObject({ status: 'gravada', iqa: 90 }); // PM2.5 40,2 → 90 (Ruim)
    expect(processarAlertaMedicao).toHaveBeenCalledWith(2, 90, { pm25: 40.2, pm10: null, co: 3.5 });
    const insert = pool.execute.mock.calls.find(([s]) => s.includes('INSERT INTO medicoes'));
    expect(insert[0]).not.toMatch(/co2/i);
  });

  test('cria a estação quando ainda não existe', async () => {
    banco({ estacao: false });
    await api.persistirLeitura(leitura);
    expect(pool.execute.mock.calls.some(([s]) => s.includes('INSERT INTO sensores'))).toBe(true);
  });

  test('leitura duplicada (mesma estação e data) é descartada', async () => {
    banco({ duplicada: true });
    const r = await api.persistirLeitura(leitura);
    expect(r.status).toBe('duplicada');
    expect(processarAlertaMedicao).not.toHaveBeenCalled();
  });
});

describe('apiService – coleta completa', () => {
  test('falha de uma fonte é registrada em log e não lança exceção', async () => {
    global.fetch.mockResolvedValue(resp({}, { ok: false, status: 500 }));
    const r = await api.coletarFonte({ id: 'cetrel', url: 'https://x/falha' });
    expect(r.erro).toMatch(/HTTP 500/);
    expect(registrarLog).toHaveBeenCalledWith(null, 'warn', expect.stringContaining('CETREL'), expect.any(String));
  });

  test('coletarTudo grava leituras válidas e completa com clima', async () => {
    process.env.CLIMATE_API_URL = 'https://clima/forecast';
    global.fetch.mockImplementation(async (url) => {
      if (String(url).startsWith('https://clima')) return resp({ current: { temperature_2m: 29, relative_humidity_2m: 71 } });
      return resp([{ id: 'CAMARA', nome: 'Centro', data: '2026-12-01T10:00:00Z', pm25: 7.8, co: 0.7 }]);
    });
    pool.execute.mockImplementation(async (sql) => {
      if (sql.includes('FROM sensores WHERE fonte')) return [[{ id: 1 }]];
      if (sql.includes('FROM medicoes WHERE sensor_id')) return [[]];
      if (sql.includes('INSERT INTO medicoes')) return [{ insertId: 7 }];
      return [{}];
    });
    const resumos = await api.coletarTudo();
    expect(resumos).toEqual([{ fonte: 'cetrel', lidas: 1, gravadas: 1, duplicadas: 0, erro: null }]);
    const insert = pool.execute.mock.calls.find(([s]) => s.includes('INSERT INTO medicoes'));
    expect(insert[1].slice(4, 6)).toEqual([29, 71]); // temperatura e umidade vindas do clima
    expect(processarAlertaMedicao).toHaveBeenCalledWith(1, expect.any(Number), expect.any(Object));
  });

  test('sem fontes configuradas não faz requisições', async () => {
    delete process.env.CETREL_API_URL;
    expect(await api.coletarTudo()).toEqual([]);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('COLETA_CRON inválida é rejeitada', () => {
    process.env.COLETA_CRON = 'isso não é cron';
    process.env.COLETA_ATIVA = 'true';
    expect(() => api.iniciarAgendamento()).toThrow(/COLETA_CRON/);
    delete process.env.COLETA_CRON;
  });
});
