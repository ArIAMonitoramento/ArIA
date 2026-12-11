const {
  assuntoPermitido,
  ehSaudacao,
  chatIA,
  formatarContextoSensores
} = require('../../services/geminiService');

describe('geminiService – escopo e saudações', () => {
  test('assuntoPermitido: aceita tópicos ambientais', () => {
    expect(assuntoPermitido('Qual a medição da qualidade do ar?')).toBe(true);
    expect(assuntoPermitido('O PM2.5 está alto hoje?')).toBe(true);
    expect(assuntoPermitido('Posso correr com o IQA em 90?')).toBe(true);
  });

  test('assuntoPermitido: bloqueia tópicos fora do escopo', () => {
    expect(assuntoPermitido('Qual a previsão do futebol hoje?')).toBe(false);
    expect(assuntoPermitido('Me conte uma piada')).toBe(false);
    expect(assuntoPermitido('')).toBe(false);
  });

  test('ehSaudacao reconhece cumprimentos simples', () => {
    expect(ehSaudacao('Olá!')).toBe(true);
    expect(ehSaudacao('Bom dia')).toBe(true);
    expect(ehSaudacao('qual o IQA?')).toBe(false);
  });

  test('formatarContextoSensores não menciona CO₂', () => {
    const texto = formatarContextoSensores({ pm25: 10, pm10: 20, co: 1, temperatura: 28, umidade: 70, iqa: 30 });
    expect(texto).toContain('PM2.5: 10');
    expect(texto.toLowerCase()).not.toContain('co2');
    expect(texto).not.toContain('CO₂');
  });
});

describe('geminiService – chatIA', () => {
  const chaveOriginal = process.env.GEMINI_API_KEY;
  afterEach(() => {
    process.env.GEMINI_API_KEY = chaveOriginal;
    delete global.fetch;
  });

  test('responde fora do escopo sem chamar a API', async () => {
    global.fetch = jest.fn();
    const r = await chatIA('Quem ganhou o campeonato?', null);
    expect(r).toMatch(/monitoramento ambiental/i);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('lança erro claro se a chave não estiver configurada', async () => {
    delete process.env.GEMINI_API_KEY;
    await expect(chatIA('Como está a qualidade do ar?', null)).rejects.toThrow('GEMINI_API_KEY');
  });

  test('retorna o texto do Gemini quando a API responde', async () => {
    process.env.GEMINI_API_KEY = 'chave-teste';
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'Ar com qualidade boa.' }] } }] })
    });
    const r = await chatIA('Como está a qualidade do ar?', 'contexto');
    expect(r).toBe('Ar com qualidade boa.');
    const [url, opcoes] = global.fetch.mock.calls[0];
    expect(url).not.toContain('key=');
    expect(opcoes.headers['x-goog-api-key']).toBe('chave-teste');
  });

  test('tenta o próximo modelo quando o primeiro falha', async () => {
    process.env.GEMINI_API_KEY = 'chave-teste';
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: false, status: 503, text: async () => 'indisponível' })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'fallback ok' }] } }] }) });
    const r = await chatIA('Explique o PM10', null);
    expect(r).toBe('fallback ok');
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });
});
