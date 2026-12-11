// ============================================================
// ArIA – Integração com Google Gemini
// Explica dados oficiais de qualidade do ar em linguagem acessível.
// ============================================================

function modelosFallback() {
  const principal = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  return [principal, 'gemini-2.0-flash', 'gemini-flash-latest']
    .filter((m, i, arr) => m && arr.indexOf(m) === i);
}

const RESPOSTA_FORA_DO_ESCOPO =
  'Posso ajudar apenas com assuntos relacionados ao monitoramento ambiental do ArIA: qualidade do ar, clima local, riscos à saúde e recomendações ambientais.';

const RESPOSTA_SAUDACAO =
  'Olá! Sou o assistente Gemini do ArIA. Posso ajudar com qualidade do ar, riscos à saúde, poluentes (PM2.5, PM10 e CO), clima local e outros temas ambientais. O que você gostaria de analisar agora?';

const PALAVRAS_CHAVE_AMBIENTAIS = [
  'ar', 'qualidade', 'iqa', 'poluicao', 'poluente', 'particula', 'particulas',
  'pm25', 'pm2.5', 'pm10', 'co', 'carbono', 'monoxido',
  'estacao', 'estacoes', 'medicao', 'medicoes', 'leitura', 'leituras',
  'temperatura', 'umidade', 'clima', 'tempo', 'meteorologico', 'vento',
  'chuva', 'calor', 'frio', 'solo', 'terra',
  'saude', 'respirar', 'respiratorio', 'asma', 'idosos', 'criancas',
  'mascara', 'doenca', 'doencas', 'bronquite', 'rinite', 'alergia', 'alergias',
  'sinusite', 'irritacao', 'pulmao', 'cardiaco', 'cardiovascular',
  'risco', 'alerta', 'recomendacao', 'camacari', 'cetrel', 'inema',
  'ambiental', 'ambiente', 'emissao', 'industria', 'industrial',
  'agua', 'contaminada', 'contaminacao', 'contaminante', 'contaminantes',
  'bacteria', 'bacterias', 'virus', 'protozoario', 'protozoarios', 'parasita', 'parasitas',
  'coliformes', 'esgoto', 'saneamento', 'drenagem', 'escoamento', 'inundacao',
  'alagamento', 'enchente', 'lixo', 'residuo', 'residuos'
];

const SAUDACOES = ['oi', 'ola', 'bom dia', 'boa tarde', 'boa noite'];

const SYSTEM_PROMPT = `Você é o assistente Gemini do projeto ArIA - Monitoramento Inteligente do Ar, uma plataforma web desenvolvida por estudantes do SENAI Camaçari (Bahia, Brasil). O ArIA NÃO possui sensores próprios: integra dados públicos de órgãos ambientais (CETREL e INEMA) e de uma API de clima, calcula o IQA e explica os resultados.

ESCOPO OBRIGATÓRIO:
- Responda somente sobre qualidade do ar, poluentes monitorados (PM2.5, PM10 e CO), estações de monitoramento, temperatura, umidade, clima local, riscos à saúde relacionados ao ambiente e recomendações ambientais.
- Se a pergunta sair desse escopo, recuse de forma breve e convide o usuário a perguntar sobre os dados ambientais do ArIA.
- Não invente dados de solo, água, chuva, vento, drenagem, escoamento, inundação ou previsão do tempo. Quando o ArIA não tiver o dado, diga claramente e use apenas os indicadores disponíveis.

SUAS RESPONSABILIDADES:
1. Interpretar os dados das estações de monitoramento dos órgãos ambientais
2. Identificar padrões de poluição e tendências
3. Emitir alertas e recomendações de saúde pública
4. Explicar possíveis sintomas e grupos de risco ligados à exposição ambiental
5. Fornecer análises técnicas quando solicitado por gestores

FAIXAS DO IQA (CONAMA):
- Boa (0-40): Sem riscos. Todas as atividades permitidas.
- Moderada (41-80): Grupos sensíveis devem reduzir atividades ao ar livre.
- Ruim (81-120): Evitar exercícios físicos ao ar livre. Manter janelas fechadas.
- Muito Ruim (121-200): Alertas de saúde. Crianças e idosos devem ficar em casa.
- Péssima (>200): Emergência ambiental. Toda a população em risco.

REGRAS DE RESPOSTA:
- Sempre responda em português brasileiro (pt-BR)
- Seja objetivo e use linguagem acessível ao público geral
- Contextualize com os dados reais das estações quando disponíveis
- Seja transparente sobre dados ausentes
- Use emojis com moderação
- Forneça recomendações práticas e acionáveis
- Para análises técnicas (perfil gestor/admin), inclua dados estatísticos`;

// ── Utilidades de texto ─────────────────────────────────────
function normalizarTexto(texto) {
  return String(texto).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function escaparRegex(valor) {
  return valor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function ehSaudacao(texto) {
  const semPontuacao = normalizarTexto(texto).replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!semPontuacao) return false;
  return SAUDACOES.concat(['tudo bem', 'como vai']).some((s) => {
    const n = normalizarTexto(s);
    return semPontuacao === n || semPontuacao.startsWith(`${n} `) || semPontuacao.includes(` ${n} `);
  });
}

function contemPalavraChave(textoNormalizado, palavra) {
  const chave = normalizarTexto(palavra);
  if (chave.length <= 3 || chave.includes('.')) {
    return new RegExp(`(^|\\s)${escaparRegex(chave)}($|\\s|[?!.:,;])`).test(textoNormalizado);
  }
  return textoNormalizado.includes(chave);
}

function assuntoPermitido(texto = '') {
  const normalizado = normalizarTexto(texto);
  if (!normalizado) return false;
  if (ehSaudacao(texto)) return true;
  return PALAVRAS_CHAVE_AMBIENTAIS.some((p) => contemPalavraChave(normalizado, p));
}

// ── Contexto para o prompt ──────────────────────────────────
function formatarContextoSensores(dados) {
  if (!dados) return 'Dados das estações indisponíveis no momento.';
  return `DADOS ATUAIS DAS ESTAÇÕES DE MONITORAMENTO – Camaçari/BA (${new Date().toLocaleString('pt-BR')}):
- PM2.5: ${dados.pm25 ?? '--'} µg/m³
- PM10: ${dados.pm10 ?? '--'} µg/m³
- CO: ${dados.co ?? '--'} mg/m³
- Temperatura: ${dados.temperatura ?? dados.temp ?? '--'} °C
- Umidade: ${dados.umidade ?? '--'} %
- IQA: ${dados.iqa ?? '--'}`;
}

function valorComUnidade(item) {
  if (item === null || item === undefined) return 'indisponível';
  if (typeof item !== 'object') return String(item);
  const valor = item.valor ?? item.value;
  if (valor === null || valor === undefined || valor === '') return 'indisponível';
  return `${valor}${item.unidade ? ' ' + item.unidade : ''}${item.status ? ` (${item.status})` : ''}`;
}

function formatarParametrosAmbientais(parametros = {}) {
  const ar = parametros.qualidadeAr || {};
  const tempo = parametros.tempo || {};
  const local = parametros.local || 'Camaçari/BA';
  const dataHora = parametros.dataHora || new Date().toLocaleString('pt-BR');

  return `PARÂMETROS AMBIENTAIS DO ArIA - ${local}:
Origem: ${parametros.origem || 'dados de órgãos ambientais (CETREL/INEMA) e clima'}
Data/Hora da leitura: ${dataHora}

QUALIDADE DO AR:
- PM2.5: ${valorComUnidade(ar.pm25)}
- PM10: ${valorComUnidade(ar.pm10)}
- CO: ${valorComUnidade(ar.co)}
- IQA: ${valorComUnidade(ar.iqa)}
- Classificação do IQA: ${ar.classificacaoIQA || 'indisponível'}

CONDIÇÕES LOCAIS:
- Temperatura: ${valorComUnidade(tempo.temperatura)}
- Umidade relativa: ${valorComUnidade(tempo.umidade)}
- Observação: ${tempo.observacao || 'temperatura e umidade vêm de uma API de clima; não há previsão do tempo.'}

O ArIA não possui dados de solo, água, drenagem ou inundação. Responda apenas sobre qualidade do ar, clima local, riscos à saúde e recomendações ambientais.`;
}

// ── Chamada à API ───────────────────────────────────────────
function extrairTextoGemini(data) {
  const texto = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim();
  return texto || 'Análise temporariamente indisponível.';
}

async function chamarGeminiComModelo(chave, modelo, promptUsuario, maxTokens) {
  const nome = modelo.replace(/^models\//, '');
  const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${nome}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: `${SYSTEM_PROMPT}\n\n${promptUsuario}` }] }],
      generationConfig: { maxOutputTokens: maxTokens, temperature: 0.4 }
    })
  });
  if (!resp.ok) {
    const detalhe = await resp.text();
    throw new Error(`Erro Gemini ${resp.status} (${nome}): ${detalhe}`);
  }
  return resp.json();
}

async function chamarGemini(promptUsuario, maxTokens) {
  const chave = process.env.GEMINI_API_KEY;
  if (!chave) throw new Error('GEMINI_API_KEY não configurada.');

  let ultimoErro = null;
  for (const modelo of modelosFallback()) {
    try {
      return extrairTextoGemini(await chamarGeminiComModelo(chave, modelo, promptUsuario, maxTokens));
    } catch (err) {
      ultimoErro = err;
    }
  }
  throw ultimoErro || new Error('Erro Gemini: nenhum modelo disponível respondeu.');
}

async function analisarDadosDashboard(dadosEstacoes) {
  return chamarGemini(
    `Com base nos dados atuais das estações de monitoramento, forneça uma análise concisa (3-4 linhas) da qualidade do ar em Camaçari/BA. Inclua: situação atual, principal poluente de atenção (se houver) e recomendação principal.\n\n${formatarContextoSensores(dadosEstacoes)}`,
    500
  );
}

async function chatIA(mensagem, contextoSensores, historico = [], parametrosAmbientais = null) {
  if (ehSaudacao(mensagem)) return RESPOSTA_SAUDACAO;
  if (!assuntoPermitido(mensagem)) return RESPOSTA_FORA_DO_ESCOPO;

  const historicoTexto = historico.slice(-10)
    .filter((i) => assuntoPermitido(i.content || i.text || ''))
    .map((i) => `${i.role === 'assistant' || i.role === 'model' ? 'Assistente' : 'Usuário'}: ${i.content || i.text || ''}`)
    .join('\n');

  const contexto = parametrosAmbientais ? formatarParametrosAmbientais(parametrosAmbientais) : contextoSensores;

  const prompt = `${contexto ? contexto + '\n\n' : ''}${historicoTexto ? `Histórico recente:\n${historicoTexto}\n\n` : ''}Pergunta do usuário: ${mensagem}

Responda de forma completa, mas objetiva. Para perguntas de saúde ambiental, inclua: situação atual, riscos principais, grupos mais sensíveis e recomendação prática. Termine com uma conclusão clara.`;
  return chamarGemini(prompt, 1800);
}

async function analiseTendencias(dadosAtuais, dadosHistoricos = {}, periodo = 'período informado') {
  const contexto = `
DADOS ATUAIS:
${formatarContextoSensores(dadosAtuais)}

DADOS HISTÓRICOS (${periodo}):
- PM2.5 médio histórico: ${dadosHistoricos.pm25_media ?? '--'} µg/m³
- PM10 médio histórico: ${dadosHistoricos.pm10_media ?? '--'} µg/m³
- CO médio histórico: ${dadosHistoricos.co_media ?? '--'} mg/m³
- IQA médio histórico: ${dadosHistoricos.iqa_media ?? '--'}
- Dias com qualidade boa: ${dadosHistoricos.dias_boa ?? '--'}%
- Dias com qualidade ruim ou pior: ${dadosHistoricos.dias_ruim ?? '--'}%`;
  return chamarGemini(
    `Como gestor ambiental, preciso de uma análise técnica comparando os dados atuais com o histórico. Identifique tendências, melhorias ou pioras e sugira ações de monitoramento ou intervenção se necessário.\n\n${contexto}`,
    1000
  );
}

module.exports = {
  analisarDadosDashboard,
  chatIA,
  analiseTendencias,
  formatarContextoSensores,
  formatarParametrosAmbientais,
  assuntoPermitido,
  ehSaudacao,
  normalizarTexto
};
