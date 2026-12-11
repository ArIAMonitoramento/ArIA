jest.mock('../../config/database', () => ({ pool: { execute: jest.fn() } }));
jest.mock('../../services/alertaService', () => ({ processarAlertaMedicao: jest.fn().mockResolvedValue(null) }));

const { pool } = require('../../config/database');
const { processarAlertaMedicao } = require('../../services/alertaService');
const ctrl = require('../../controllers/medicaoController');
const { calcularIQA, calcularSubIndice, FAIXAS_CONAMA } = ctrl;
const { classificarIQA } = require('../../services/iqaService');

const resFalso = () => {
  const res = { statusCode: 200 };
  res.status = jest.fn((c) => { res.statusCode = c; return res; });
  res.json = jest.fn(() => res);
  return res;
};

describe('subíndices CONAMA', () => {
  test.each([
    ['pm25', 0, 0], ['pm25', 12, 40], ['pm25', 35.4, 80], ['pm25', 55.4, 120], ['pm25', 150.4, 200],
    ['pm10', 50, 40], ['pm10', 100, 80], ['pm10', 150, 120], ['pm10', 250, 200],
    ['co', 4.4, 40], ['co', 9.4, 80], ['co', 12.4, 120], ['co', 15.4, 200]
  ])('%s = %f → subíndice %i (limite da faixa)', (poluente, valor, esperado) => {
    expect(calcularSubIndice(valor, FAIXAS_CONAMA[poluente])).toBe(esperado);
  });

  test('interpola dentro da faixa', () => {
    expect(calcularSubIndice(40.2, FAIXAS_CONAMA.pm25)).toBe(90);
  });

  test('acima da última faixa passa de 200 (Péssima) e é limitado a 500', () => {
    expect(calcularSubIndice(200, FAIXAS_CONAMA.pm25)).toBeGreaterThan(200);
    expect(calcularSubIndice(99999, FAIXAS_CONAMA.pm25)).toBe(500);
  });

  test('valores ausentes ou inválidos retornam null', () => {
    [null, undefined, '', 'abc', NaN].forEach((v) => expect(calcularSubIndice(v, FAIXAS_CONAMA.co)).toBeNull());
  });
});

describe('calcularIQA', () => {
  test('usa o pior subíndice entre PM2.5, PM10 e CO', () => {
    const pm25 = calcularSubIndice(10, FAIXAS_CONAMA.pm25);
    const co = calcularSubIndice(10, FAIXAS_CONAMA.co);
    expect(calcularIQA(10, 20, 10)).toBe(Math.max(pm25, co, calcularSubIndice(20, FAIXAS_CONAMA.pm10)));
  });

  test('ignora poluentes null (não os trata como zero)', () => {
    expect(calcularIQA(null, 60, null)).toBe(calcularSubIndice(60, FAIXAS_CONAMA.pm10));
    expect(calcularIQA(undefined, null, 9.4)).toBe(80);
    expect(calcularIQA(40.2, null, null)).toBe(90);
  });

  test('retorna null quando nenhum poluente é informado', () => {
    expect(calcularIQA(null, null, null)).toBeNull();
    expect(calcularIQA()).toBeNull();
  });

  test('zero é um valor válido (ar limpo)', () => {
    expect(calcularIQA(0, null, null)).toBe(0);
  });

  test('classificação textual segue as faixas 0-40/41-80/81-120/121-200/201+', () => {
    expect([0, 40, 41, 80, 81, 120, 121, 200, 201].map(classificarIQA))
      .toEqual(['Boa', 'Boa', 'Moderada', 'Moderada', 'Ruim', 'Ruim', 'Muito Ruim', 'Muito Ruim', 'Péssima']);
  });
});

describe('validação do POST /api/medicoes (express-validator)', () => {
  async function validar(body) {
    const req = { body };
    await Promise.all(ctrl.validarRegistro.map((v) => v.run(req)));
    const res = resFalso();
    const next = jest.fn();
    ctrl.responderErrosValidacao(req, res, next);
    return { req, res, next };
  }

  test('corpo válido passa e converte números', async () => {
    const { next, req } = await validar({ sensor_id: '2', pm25: '12.5', co: 0.7 });
    expect(next).toHaveBeenCalled();
    expect(req.body.sensor_id).toBe(2);
    expect(req.body.pm25).toBe(12.5);
  });
  test('corpo vazio → 400', async () => {
    const { res } = await validar({});
    expect(res.status).toHaveBeenCalledWith(400);
  });
  test('sem poluentes → 400', async () => {
    const { res } = await validar({ sensor_id: 1, temperatura: 30 });
    expect(res.status).toHaveBeenCalledWith(400);
  });
  test('valores fora da faixa → 400', async () => {
    expect((await validar({ sensor_id: 1, pm25: -5 })).res.status).toHaveBeenCalledWith(400);
    expect((await validar({ sensor_id: 1, pm25: 5, umidade: 130 })).res.status).toHaveBeenCalledWith(400);
    expect((await validar({ sensor_id: 'abc', pm25: 5 })).res.status).toHaveBeenCalledWith(400);
  });
});

describe('registrar (POST /api/medicoes) – correção do TC-05', () => {
  test('registra medição válida: 201, IQA calculado sem CO₂ e alerta acionado', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1, ativo: 1 }]]) // estação existe
      .mockResolvedValueOnce([{ insertId: 10 }])       // INSERT medicoes
      .mockResolvedValueOnce([{}]);                    // UPDATE sensores
    const res = resFalso();
    await ctrl.registrar({ body: { sensor_id: 1, pm25: 40.2, pm10: null, co: 3.5, temperatura: 31, umidade: 60 } }, res);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ sucesso: true, id: 10, iqa: 90 }));
    const [sql, params] = pool.execute.mock.calls[1];
    expect(sql).not.toMatch(/co2/i);
    expect(params).toEqual([1, 40.2, null, 3.5, 31, 60, 90]);
    expect(processarAlertaMedicao).toHaveBeenCalledWith(1, 90, { pm25: 40.2, pm10: null, co: 3.5 });
  });

  test('estação inexistente → 404 (e não 500)', async () => {
    pool.execute.mockResolvedValueOnce([[]]);
    const res = resFalso();
    await ctrl.registrar({ body: { sensor_id: 999, pm25: 10 } }, res);
    expect(res.status).toHaveBeenCalledWith(404);
  });

  test('falha ao processar alerta não impede o registro', async () => {
    pool.execute.mockResolvedValueOnce([[{ id: 1 }]]).mockResolvedValueOnce([{ insertId: 11 }]).mockResolvedValueOnce([{}]);
    processarAlertaMedicao.mockRejectedValueOnce(new Error('falha alerta'));
    const res = resFalso();
    await ctrl.registrar({ body: { sensor_id: 1, pm25: 10 } }, res);
    expect(res.status).toHaveBeenCalledWith(201);
  });

  test('erro de banco → 500 com mensagem genérica', async () => {
    pool.execute.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'ER_BAD_FIELD_ERROR', sqlMessage: "Unknown column" }));
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = resFalso();
    await ctrl.registrar({ body: { sensor_id: 1, pm25: 10 } }, res);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(spy).toHaveBeenCalledWith(expect.any(String), expect.any(String), expect.stringContaining('Unknown column'));
    spy.mockRestore();
  });
});

describe('leituraAtual', () => {
  test('iqa_cidade é null (e não 0) quando não há leituras', async () => {
    pool.execute.mockResolvedValueOnce([[{ sensor_id: 1, iqa: null }]]);
    const res = resFalso();
    await ctrl.leituraAtual({}, res);
    expect(res.json).toHaveBeenCalledWith({ sensores: [{ sensor_id: 1, iqa: null }], iqa_cidade: null });
  });
  test('média arredondada dos IQAs disponíveis', async () => {
    pool.execute.mockResolvedValueOnce([[{ iqa: 40 }, { iqa: 91 }, { iqa: null }]]);
    const res = resFalso();
    await ctrl.leituraAtual({}, res);
    expect(res.json.mock.calls[0][0].iqa_cidade).toBe(66);
  });
});
