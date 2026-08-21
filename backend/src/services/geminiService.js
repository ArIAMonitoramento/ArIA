#!/usr/bin/env node

// ============================================================
// ArIA - Serviço de Integração com Gemini Flash
// Análise inteligente dos dados de qualidade do ar
// ============================================================

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL   = process.env.GEMINI_MODEL || 'gemini-1.5-flash';
const GEMINI_MODELS_FALLBACK = [
  GEMINI_MODEL,
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-flash-latest'
].filter((model, index, models) => model && models.indexOf(model) === index);

const RESPOSTA_FORA_DO_ESCOPO =
  'Posso ajudar apenas com assuntos relacionados ao monitoramento ambiental do ArIA: qualidade do ar, clima local, solo, água, inundação, escoamento, contaminação, riscos à saúde e recomendações ambientais.';

const RESPOSTA_SAUDACAO =
  'Bom dia! Sou o assistente Gemini do ArIA. Posso te ajudar com qualidade do ar, riscos à saúde, doenças relacionadas à poluição, água contaminada, inundação, escoamento, solo e outros temas ambientais. O que você gostaria de analisar agora?';

const PALAVRAS_CHAVE_AMBIENTAIS = [
  'ar', 'qualidade', 'iqa', 'poluicao', 'poluente', 'particula', 'particulas',
  'pm25', 'pm2.5', 'pm10', 'co2', 'co', 'carbono', 'monoxido', 'dioxido',
  'sensor', 'sensores', 'medicao', 'medicoes', 'leitura', 'leituras',
  'temperatura', 'umidade', 'clima', 'tempo', 'meteorologico', 'vento',
  'chuva', 'calor', 'frio', 'solo', 'terra', 'umidade do solo',
  'saude', 'respirar', 'respiratorio', 'asma', 'idosos', 'criancas',
  'mascara', 'doenca', 'doencas', 'bronquite', 'rinite', 'alergia', 'alergias',
  'sinusite', 'irritacao', 'pulmao', 'cardiaco', 'cardiovascular',
  'risco', 'alerta', 'recomendacao', 'camaçari', 'camacari',
  'ambiental', 'ambiente', 'emissao', 'industria', 'industrial',
  'agua', 'água', 'contaminada', 'contaminacao', 'contaminação',
  'agente', 'agentes', 'contaminante', 'contaminantes', 'bacteria', 'bactérias',
  'virus', 'vírus', 'protozoario', 'protozoários', 'parasita', 'parasitas',
  'coliformes', 'esgoto', 'saneamento', 'drenagem', 'escoamento', 'inundacao',
  'inundação', 'alagamento', 'enchente', 'lixo', 'residuo', 'resíduos'
];

const SAUDACOES = ['oi', 'ola', 'olá', 'bom dia', 'boa tarde', 'boa noite'];

// Prompt base do sistema para contextualizar a IA
const SYSTEM_PROMPT = `Você é o assistente Gemini do projeto ArIA - Monitoramento Inteligente do Ar, um sistema IoT de monitoramento ambiental desenvolvido por estudantes do SENAI Camaçari, Bahia, Brasil.

ESCOPO OBRIGATÓRIO:
- Responda somente sobre qualidade do ar, poluentes monitorados, sensores, medições ambientais, temperatura, umidade, clima local, solo, água, inundação, escoamento, drenagem, contaminação, agentes contaminantes, riscos à saúde relacionados ao ambiente e recomendações ambientais.
- Se a pergunta sair desse escopo, recuse de forma breve e convide o usuário a perguntar sobre os dados ambientais do ArIA.
- Não invente dados de solo, água, chuva, vento, drenagem, escoamento, inundação ou previsão do tempo. Quando o sistema não fornecer uma medição direta, diga claramente que o ArIA ainda não possui esse dado e responda usando apenas os indicadores disponíveis como contexto.

SUAS RESPONSABILIDADES:
1. Analisar dados dos sensores de qualidade do ar em tempo real
2. Identificar padrões de poluição e tendências
3. Emitir alertas e recomendações de saúde pública
4. Explicar possíveis doenças, sintomas e grupos de risco ligados à exposição ambiental
5. Responder perguntas sobre água contaminada, inundação e escoamento sem inventar medições ausentes
6. Fornecer análises técnicas quando solicitado por gestores

PADRÕES DE QUALIDADE DO AR (IQA - CONAMA):
- Boa (0-40): Sem riscos. Todas as atividades permitidas.
- Moderada (41-80): Grupos sensíveis devem reduzir atividades ao ar livre.
- Ruim (81-120): Evitar exercícios físicos ao ar livre. Manter janelas fechadas.
- Muito Ruim (121-200): Alertas de saúde. Crianças e idosos devem ficar em casa.
- Péssima (>200): Emergência ambiental. Toda a população em risco.

REGRAS DE RESPOSTA:
- Sempre responda em português brasileiro (pt-BR)
- Seja objetivo e use linguagem acessível ao público geral
- Contextualize com dados reais dos sensores quando disponíveis
- Diferencie "medido pelo ArIA" de "risco ambiental geral"; seja transparente sobre dados ausentes
- Use emojis com moderação para melhorar legibilidade
- Forneça recomendações práticas e acionáveis
- Para análises técnicas (perfil gestor/admin), inclua dados estatísticos`;

/**
 * Gera análise automática dos dados do dashboard.
 * Chamado periodicamente ou ao carregar o dashboard.
 */
async function analisarDadosDashboard(dadosSensores) {
  const contexto = formatarContextoSensores(dadosSensores);

  return chamarGemini(`Com base nos dados atuais dos sensores ArIA, forneça uma análise concisa (3-4 linhas) da qualidade do ar em Camaçari/BA. Inclua: situação atual, principal poluente de atenção (se houver) e recomendação principal.

${contexto}`, 500);
}

/**
 * Responde perguntas do chat de IA.
 * Mantém histórico da conversa para contexto.
 */
async function chatIA(mensagem, contextoSensores, historico = [], parametrosAmbientais = null) {
  if (ehSaudacao(mensagem)) {
    return RESPOSTA_SAUDACAO;
  }

  if (!assuntoPermitido(mensagem)) {
    return RESPOSTA_FORA_DO_ESCOPO;
  }

  // Limita o histórico às últimas 10 mensagens para economizar tokens.
  const historicoLimitado = historico.slice(-10);
  const historicoTexto = historicoLimitado
    .filter((item) => assuntoPermitido(item.content || item.text || ''))
    .map((item) => {
      const papel = item.role === 'assistant' || item.role === 'model' ? 'Assistente' : 'Usuário';
      return `${papel}: ${item.content || item.text || ''}`;
    })
    .join('\n');

  const contexto = parametrosAmbientais
    ? formatarParametrosAmbientais(parametrosAmbientais)
    : contextoSensores;

  const prompt = `${contexto ? contexto + '\n\n' : ''}${historicoTexto ? `Histórico recente:\n${historicoTexto}\n\n` : ''}Pergunta do usuário: ${mensagem}

Responda de forma completa, mas objetiva. Para perguntas de saúde ambiental, inclua: situação atual, riscos principais, grupos mais sensíveis e recomendação prática. Termine a resposta com uma conclusão clara.`;

  return chamarGemini(prompt, 1800);
}

/**
 * Gera análise avançada com dados históricos (para gestores/admins).
 * Compara dados atuais com histórico e identifica tendências.
 */
async function analiseTendencias(dadosAtuais, dadosHistoricos, periodo) {
  const contexto = `
DADOS ATUAIS:
${formatarContextoSensores(dadosAtuais)}

DADOS HISTÓRICOS (${periodo}):
- PM2.5 médio histórico: ${dadosHistoricos.pm25_media} μg/m³
- PM10 médio histórico: ${dadosHistoricos.pm10_media} μg/m³
- CO₂ médio histórico: ${dadosHistoricos.co2_media} ppm
- IQA médio histórico: ${dadosHistoricos.iqa_media}
- Dias com qualidade boa: ${dadosHistoricos.dias_boa}%
- Dias com qualidade ruim ou pior: ${dadosHistoricos.dias_ruim}%
`;

  return chamarGemini(`Como gestor ambiental, preciso de uma análise técnica comparando os dados atuais com o histórico. Identifique tendências, melhorias ou pioras na qualidade do ar, e sugira ações de monitoramento ou intervenção se necessário.

${contexto}`, 1000);
}

/**
 * Chama o Gemini Flash pela API REST do Google AI Studio.
 */
async function chamarGemini(promptUsuario, maxTokens) {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY não configurada.');
  }

  let ultimoErro = null;

  for (const modelo of GEMINI_MODELS_FALLBACK) {
    const data = await chamarGeminiComModelo(modelo, promptUsuario, maxTokens)
      .catch((err) => {
        ultimoErro = err;
        return null;
      });

    if (data) return extrairTextoGemini(data);
  }

  throw ultimoErro || new Error('Erro Gemini: nenhum modelo disponível respondeu.');
}

async function chamarGeminiComModelo(modelo, promptUsuario, maxTokens) {
  const nomeModelo = modelo.replace(/^models\//, '');
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${nomeModelo}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [{ text: `${SYSTEM_PROMPT}\n\n${promptUsuario}` }]
      }],
      generationConfig: {
        maxOutputTokens: maxTokens,
        temperature: 0.4
      }
    })
  });

  if (!resp.ok) {
    const detalhe = await resp.text();
    throw new Error(`Erro Gemini ${resp.status} (${nomeModelo}): ${detalhe}`);
  }

  return resp.json();
}

function extrairTextoGemini(data) {
  const texto = data.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || '')
    .join('\n')
    .trim();

  return texto || 'Análise temporariamente indisponível.';
}

/**
 * Formata dados dos sensores em texto estruturado para o contexto da IA.
 */
function formatarContextoSensores(dados) {
  if (!dados) return 'Dados dos sensores indisponíveis no momento.';

  return `DADOS ATUAIS DOS SENSORES ArIA - Camaçari/BA (${new Date().toLocaleString('pt-BR')}):
- CO₂: ${dados.co2 || '--'} ppm
- PM2.5: ${dados.pm25 || '--'} μg/m³
- PM10: ${dados.pm10 || '--'} μg/m³
- CO: ${dados.co || '--'} mg/m³
- Temperatura: ${dados.temperatura || dados.temp || '--'}°C
- Umidade: ${dados.umidade || '--'}%
- IQA: ${dados.iqa || '--'}`;
}

/**
 * Monta um contexto mais rico a partir dos parâmetros enviados pelo frontend.
 */
function formatarParametrosAmbientais(parametros = {}) {
  const ar = parametros.qualidadeAr || {};
  const tempo = parametros.tempo || {};
  const solo = parametros.solo || {};
  const agua = parametros.agua || {};
  const drenagem = parametros.drenagem || {};
  const local = parametros.local || 'Camaçari/BA';
  const dataHora = parametros.dataHora || new Date().toLocaleString('pt-BR');

  return `PARÂMETROS AMBIENTAIS DO ArIA - ${local}:
Origem: ${parametros.origem || 'sensores ArIA'}
Data/Hora da leitura: ${dataHora}

QUALIDADE DO AR:
- CO₂: ${valorComUnidade(ar.co2)}
- PM2.5: ${valorComUnidade(ar.pm25)}
- PM10: ${valorComUnidade(ar.pm10)}
- CO: ${valorComUnidade(ar.co)}
- IQA: ${valorComUnidade(ar.iqa)}
- Classificação do IQA: ${ar.classificacaoIQA || 'indisponível'}

CONDIÇÕES LOCAIS:
- Temperatura: ${valorComUnidade(tempo.temperatura)}
- Umidade relativa: ${valorComUnidade(tempo.umidade)}
- Observação: ${tempo.observacao || 'o ArIA utiliza somente medições locais disponíveis, não previsão meteorológica externa.'}

SOLO:
- Disponível: ${solo.disponivel ? 'sim' : 'não'}
- Observação: ${solo.observacao || 'o ArIA ainda não possui sensores de solo cadastrados nesta instalação.'}

ÁGUA E CONTAMINAÇÃO:
- Disponível: ${agua.disponivel ? 'sim' : 'não'}
- Observação: ${agua.observacao || 'o ArIA ainda não possui sensores de qualidade da água cadastrados nesta instalação.'}
- Agentes de atenção quando há água contaminada: ${agua.agentesAtencao || 'coliformes, bactérias, vírus, protozoários, parasitas, metais pesados e resíduos químicos dependem de análise específica da água.'}

DRENAGEM, ESCOAMENTO E INUNDAÇÃO:
- Disponível: ${drenagem.disponivel ? 'sim' : 'não'}
- Observação: ${drenagem.observacao || 'o ArIA ainda não possui sensores de nível de água, chuva ou escoamento cadastrados nesta instalação.'}

ESCOPO DA CONVERSA:
Use estes parâmetros para responder apenas sobre qualidade do ar, clima local, solo, água, contaminação, drenagem, inundação, riscos à saúde e recomendações ambientais.`;
}

function valorComUnidade(item) {
  if (item === null || item === undefined) return 'indisponível';
  if (typeof item !== 'object') return String(item);

  const valor = item.valor ?? item.value;
  if (valor === null || valor === undefined || valor === '') return 'indisponível';

  return `${valor}${item.unidade ? ' ' + item.unidade : ''}${item.status ? ` (${item.status})` : ''}`;
}

function assuntoPermitido(texto = '') {
  const normalizado = normalizarTexto(texto);
  if (!normalizado) return false;
  if (ehSaudacao(texto)) return true;

  return PALAVRAS_CHAVE_AMBIENTAIS.some((palavra) => contemPalavraChave(normalizado, palavra));
}

function normalizarTexto(texto) {
  return String(texto)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function ehSaudacao(texto) {
  const semPontuacao = normalizarTexto(texto).replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!semPontuacao) return false;

  return SAUDACOES.concat(['tudo bem', 'como vai']).some((saudacao) =>
    semPontuacao === normalizarTexto(saudacao) ||
    semPontuacao.startsWith(`${normalizarTexto(saudacao)} `) ||
    semPontuacao.includes(` ${normalizarTexto(saudacao)} `)
  );
}

function contemPalavraChave(textoNormalizado, palavra) {
  const chave = normalizarTexto(palavra);
  if (chave.length <= 3 || chave.includes('.')) {
    return new RegExp(`(^|\\s)${escaparRegex(chave)}($|\\s|[?!.:,;])`).test(textoNormalizado);
  }
  return textoNormalizado.includes(chave);
}

function escaparRegex(valor) {
  return valor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = {
  analisarDadosDashboard,
  chatIA,
  analiseTendencias,
  formatarContextoSensores,
  formatarParametrosAmbientais,
  assuntoPermitido
};
