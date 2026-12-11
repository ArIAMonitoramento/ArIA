// ============================================================
// ArIA – Integração com dados ambientais oficiais (HTTP/REST)
// Fontes: CETREL, INEMA (PM2.5, PM10, CO) e API de clima (temperatura/umidade).
// Não há sensores próprios, MQTT ou IoT: o ArIA apenas coleta, valida,
// classifica (IQA/CONAMA), armazena e alerta.
// ============================================================
const cron = require('node-cron');
const { pool } = require('../config/database');
const { calcularIQA } = require('./iqaService');
const { processarAlertaMedicao, registrarLog } = require('./alertaService');

// ── Configuração ──────────────────────────────────────────────
function config() {
  return {
    timeoutMs: parseInt(process.env.API_TIMEOUT_MS, 10) || 8000,
    retries: Number.isInteger(parseInt(process.env.API_RETRIES, 10)) ? parseInt(process.env.API_RETRIES, 10) : 2,
    cacheTtlMs: parseInt(process.env.API_CACHE_TTL_MS, 10) || 5 * 60 * 1000,
    baseDelayMs: Number.isFinite(parseInt(process.env.API_RETRY_DELAY_MS, 10)) ? parseInt(process.env.API_RETRY_DELAY_MS, 10) : 500
  };
}

function fontesConfiguradas() {
  const fontes = [];
  if (process.env.CETREL_API_URL) fontes.push({ id: 'cetrel', url: process.env.CETREL_API_URL, chave: process.env.CETREL_API_KEY });
  if (process.env.INEMA_API_URL) fontes.push({ id: 'inema', url: process.env.INEMA_API_URL, chave: process.env.INEMA_API_KEY });
  return fontes;
}

// ── Cache em memória ─────────────────────────────────────────
const cache = new Map();
function limparCache() { cache.clear(); }

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * GET JSON com timeout, retry (backoff exponencial) e cache em memória.
 * 4xx (exceto 429) não é repetido.
 */
async function buscarJSON(url, { headers = {}, usarCache = true } = {}) {
  const { timeoutMs, retries, cacheTtlMs, baseDelayMs } = config();

  if (usarCache) {
    const hit = cache.get(url);
    if (hit && Date.now() - hit.t < cacheTtlMs) return hit.dados;
  }

  let ultimoErro;
  for (let tentativa = 0; tentativa <= retries; tentativa++) {
    const controlador = new AbortController();
    const timer = setTimeout(() => controlador.abort(), timeoutMs);
    try {
      const resp = await fetch(url, { headers: { Accept: 'application/json', ...headers }, signal: controlador.signal });
      if (!resp.ok) {
        const erro = new Error(`HTTP ${resp.status}`);
        erro.status = resp.status;
        throw erro;
      }
      const dados = await resp.json();
      if (usarCache) cache.set(url, { t: Date.now(), dados });
      return dados;
    } catch (err) {
      ultimoErro = err.name === 'AbortError' ? new Error(`Timeout após ${timeoutMs} ms`) : err;
      const definitivo = ultimoErro.status && ultimoErro.status >= 400 && ultimoErro.status < 500 && ultimoErro.status !== 429;
      if (definitivo || tentativa === retries) break;
      await dormir(baseDelayMs * 2 ** tentativa);
    } finally {
      clearTimeout(timer);
    }
  }
  throw ultimoErro;
}

// ── Normalização e validação ─────────────────────────────────
const ALIASES = {
  codigo: ['codigo', 'codigo_externo', 'estacao_id', 'station_id', 'id_estacao', 'id', 'estacao', 'station'],
  nome: ['nome', 'name', 'estacao_nome', 'station_name'],
  latitude: ['latitude', 'lat'],
  longitude: ['longitude', 'lon', 'lng'],
  data: ['data_leitura', 'data_hora', 'timestamp', 'datetime', 'data', 'date', 'time'],
  pm25: ['pm25', 'pm2_5', 'pm2.5', 'PM25', 'PM2_5', 'PM2.5'],
  pm10: ['pm10', 'PM10'],
  co: ['co', 'CO', 'monoxido_carbono'],
  temperatura: ['temperatura', 'temperature', 'temp'],
  umidade: ['umidade', 'humidity', 'umid']
};

function pegar(obj, chaves) {
  for (const k of chaves) {
    if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
  }
  return null;
}

function paraNumero(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : Number(v);
  return Number.isFinite(n) ? n : null;
}

/** ppm → mg/m³ (CO a 25 °C, 1 atm). */
const PPM_PARA_MGM3_CO = 1.145;

const LIMITES = {
  pm25: [0, 1000],
  pm10: [0, 2000],
  co: [0, 100],
  temperatura: [-10, 60],
  umidade: [0, 100]
};

/** Anula valores fora da faixa física plausível. */
function validarLeitura(leitura) {
  const limpa = { ...leitura };
  for (const [campo, [min, max]] of Object.entries(LIMITES)) {
    const v = limpa[campo];
    if (v === null || v === undefined) { limpa[campo] = null; continue; }
    limpa[campo] = v >= min && v <= max ? v : null;
  }
  return limpa;
}

function extrairLista(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    for (const k of ['leituras', 'dados', 'data', 'estacoes', 'stations', 'results', 'items']) {
      if (Array.isArray(payload[k])) return payload[k];
    }
  }
  return [];
}

function normalizarData(valor) {
  if (!valor) return null;
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Converte a resposta de uma entidade em leituras padronizadas.
 * Itens inválidos (sem estação, sem data ou sem poluentes) são descartados.
 */
function normalizarLeituras(fonteId, payload) {
  const lista = extrairLista(payload);
  const leituras = [];
  for (const item of lista) {
    if (!item || typeof item !== 'object') continue;
    const codigo = pegar(item, ALIASES.codigo);
    const dataLeitura = normalizarData(pegar(item, ALIASES.data));
    if (codigo === null || !dataLeitura) continue;

    let co = paraNumero(pegar(item, ALIASES.co));
    if (co !== null && String(item.co_unidade || item.unidade_co || '').toLowerCase() === 'ppm') {
      co = Math.round(co * PPM_PARA_MGM3_CO * 100) / 100;
    }

    const leitura = validarLeitura({
      fonte: fonteId,
      codigo: String(codigo),
      nome: pegar(item, ALIASES.nome) || `Estação ${codigo}`,
      latitude: paraNumero(pegar(item, ALIASES.latitude)),
      longitude: paraNumero(pegar(item, ALIASES.longitude)),
      dataLeitura,
      pm25: paraNumero(pegar(item, ALIASES.pm25)),
      pm10: paraNumero(pegar(item, ALIASES.pm10)),
      co,
      temperatura: paraNumero(pegar(item, ALIASES.temperatura)),
      umidade: paraNumero(pegar(item, ALIASES.umidade))
    });

    if (leitura.pm25 === null && leitura.pm10 === null && leitura.co === null) continue;
    leituras.push(leitura);
  }
  return leituras;
}

// ── Clima ────────────────────────────────────────────────────
/** Temperatura e umidade atuais (padrão Open-Meteo). Retorna null em caso de falha. */
async function buscarClima() {
  const base = process.env.CLIMATE_API_URL;
  if (!base) return null;
  const lat = process.env.CLIMATE_LAT || '-12.6978';
  const lon = process.env.CLIMATE_LON || '-38.3240';
  const chave = process.env.CLIMATE_API_KEY ? `&apikey=${encodeURIComponent(process.env.CLIMATE_API_KEY)}` : '';
  const url = `${base}?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m${chave}`;
  try {
    const dados = await buscarJSON(url);
    const atual = dados.current || {};
    const clima = validarLeitura({
      temperatura: paraNumero(atual.temperature_2m ?? dados.temperatura),
      umidade: paraNumero(atual.relative_humidity_2m ?? dados.umidade)
    });
    return { temperatura: clima.temperatura, umidade: clima.umidade };
  } catch (err) {
    await registrarLog(null, 'warn', 'Falha na coleta de clima', err.message);
    return null;
  }
}

// ── Persistência ─────────────────────────────────────────────
async function obterOuCriarEstacao(leitura) {
  const [rows] = await pool.execute(
    'SELECT id FROM sensores WHERE fonte = ? AND codigo_externo = ?',
    [leitura.fonte, leitura.codigo]
  );
  if (rows.length > 0) return rows[0].id;

  const lat = leitura.latitude ?? parseFloat(process.env.CLIMATE_LAT || '-12.6978');
  const lon = leitura.longitude ?? parseFloat(process.env.CLIMATE_LON || '-38.3240');
  const [ins] = await pool.execute(
    `INSERT INTO sensores (nome, localizacao, latitude, longitude, ativo, fonte, codigo_externo, created_at)
     VALUES (?, ?, ?, ?, 1, ?, ?, NOW())`,
    [String(leitura.nome).slice(0, 100), `Estação ${leitura.fonte.toUpperCase()} – Camaçari/BA`, lat, lon, leitura.fonte, leitura.codigo]
  );
  return ins.insertId;
}

/**
 * Grava uma leitura (descarta duplicadas), calcula o IQA e aciona os alertas.
 * @returns {{status:'gravada'|'duplicada', iqa?:number|null, id?:number}}
 */
async function persistirLeitura(leitura) {
  const estacaoId = await obterOuCriarEstacao(leitura);

  const [dup] = await pool.execute(
    'SELECT id FROM medicoes WHERE sensor_id = ? AND data_leitura = ?',
    [estacaoId, leitura.dataLeitura]
  );
  if (dup.length > 0) return { status: 'duplicada' };

  const iqa = calcularIQA(leitura.pm25, leitura.pm10, leitura.co);
  const [res] = await pool.execute(
    `INSERT INTO medicoes (sensor_id, pm25, pm10, co, temperatura, umidade, iqa, data_leitura, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
    [estacaoId, leitura.pm25, leitura.pm10, leitura.co, leitura.temperatura, leitura.umidade, iqa, leitura.dataLeitura]
  );
  await pool.execute('UPDATE sensores SET ultima_leitura = ? WHERE id = ?', [leitura.dataLeitura, estacaoId]);

  try {
    await processarAlertaMedicao(estacaoId, iqa, { pm25: leitura.pm25, pm10: leitura.pm10, co: leitura.co });
  } catch (err) {
    console.error('Erro ao processar alerta:', err.message);
  }
  return { status: 'gravada', iqa, id: res.insertId };
}

// ── Coleta ───────────────────────────────────────────────────
/** Coleta uma fonte. Nunca lança: falhas são registradas e devolvidas no resumo. */
async function coletarFonte(fonte, clima = null) {
  const resumo = { fonte: fonte.id, lidas: 0, gravadas: 0, duplicadas: 0, erro: null };
  try {
    const headers = fonte.chave ? { Authorization: `Bearer ${fonte.chave}`, 'X-API-Key': fonte.chave } : {};
    const payload = await buscarJSON(fonte.url, { headers });
    const leituras = normalizarLeituras(fonte.id, payload);
    resumo.lidas = leituras.length;

    for (const leitura of leituras) {
      if (clima) {
        if (leitura.temperatura === null) leitura.temperatura = clima.temperatura;
        if (leitura.umidade === null) leitura.umidade = clima.umidade;
      }
      try {
        const r = await persistirLeitura(leitura);
        if (r.status === 'gravada') resumo.gravadas++; else resumo.duplicadas++;
      } catch (err) {
        console.error(`[apiService] Erro ao gravar leitura (${fonte.id}/${leitura.codigo}):`, err.message);
      }
    }
  } catch (err) {
    resumo.erro = err.message;
    await registrarLog(null, 'warn', `Falha de coleta – ${fonte.id.toUpperCase()}`, `${err.message}. Mantidos os últimos valores.`);
  }
  return resumo;
}

/** Coleta todas as fontes configuradas. */
async function coletarTudo() {
  const fontes = fontesConfiguradas();
  if (fontes.length === 0) {
    console.warn('[apiService] Nenhuma fonte configurada (CETREL_API_URL / INEMA_API_URL).');
    return [];
  }
  const clima = await buscarClima();
  const resumos = [];
  for (const f of fontes) resumos.push(await coletarFonte(f, clima));
  return resumos;
}

let tarefa = null;
/** Agenda a coleta periódica via node-cron. */
function iniciarAgendamento() {
  if (String(process.env.COLETA_ATIVA).toLowerCase() === 'false') {
    console.log('⏸️  Coleta automática desativada (COLETA_ATIVA=false).');
    return null;
  }
  const expressao = process.env.COLETA_CRON || '*/10 * * * *';
  if (!cron.validate(expressao)) {
    throw new Error(`COLETA_CRON inválida: "${expressao}"`);
  }
  tarefa = cron.schedule(expressao, () => {
    coletarTudo().catch((e) => console.error('[apiService] Coleta falhou:', e.message));
  });
  console.log(`⏱️  Coleta de dados ambientais agendada (${expressao}).`);
  coletarTudo().catch((e) => console.error('[apiService] Coleta inicial falhou:', e.message));
  return tarefa;
}

function pararAgendamento() { if (tarefa) { tarefa.stop(); tarefa = null; } }

module.exports = {
  buscarJSON,
  normalizarLeituras,
  validarLeitura,
  buscarClima,
  persistirLeitura,
  coletarFonte,
  coletarTudo,
  iniciarAgendamento,
  pararAgendamento,
  limparCache,
  fontesConfiguradas
};
