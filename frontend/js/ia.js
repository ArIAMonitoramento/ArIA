    // ============================================================
    // VARIÁVEIS GLOBAIS
    // ============================================================
    let historicoChatIA = []; // Histórico de mensagens para enviar à API
    let dadosAtualSensor = {}; // Dados atuais dos sensores
    let parametrosAmbientaisAtuais = null; // Contexto estruturado enviado ao Gemini

    const RESPOSTA_FORA_DO_ESCOPO =
      'Posso ajudar apenas com assuntos relacionados ao monitoramento ambiental do ArIA: qualidade do ar, clima local, solo, água, inundação, escoamento, contaminação, riscos à saúde e recomendações ambientais.';

    const RESPOSTA_SAUDACAO =
      'Bom dia! Sou o assistente Gemini do ArIA. Posso te ajudar com qualidade do ar, riscos à saúde, doenças relacionadas à poluição, água contaminada, inundação, escoamento, solo e outros temas ambientais. O que você gostaria de analisar agora?';

    const PALAVRAS_CHAVE_AMBIENTAIS = [
      'ar', 'qualidade', 'iqa', 'poluição', 'poluicao', 'poluente', 'pm2.5', 'pm25',
      'pm10', 'co', 'carbono', 'sensor', 'sensores', 'medição', 'medicoes',
      'temperatura', 'umidade', 'clima', 'tempo', 'chuva', 'vento', 'calor',
      'solo', 'terra', 'saúde', 'saude', 'asma', 'respirar', 'máscara', 'mascara',
      'risco', 'alerta', 'ambiental', 'camaçari', 'camacari', 'indústria', 'industria',
      'doença', 'doencas', 'doenças', 'bronquite', 'rinite', 'alergia', 'sinusite',
      'irritação', 'pulmão', 'cardíaco', 'cardiovascular', 'água', 'agua',
      'contaminada', 'contaminação', 'contaminacao', 'agente', 'agentes',
      'contaminante', 'contaminantes', 'bactéria', 'bacteria', 'vírus', 'virus',
      'protozoário', 'protozoario', 'parasita', 'coliformes', 'esgoto',
      'saneamento', 'drenagem', 'escoamento', 'inundação', 'inundacao',
      'alagamento', 'enchente', 'lixo', 'resíduo', 'residuo'
    ];

    // ============================================================
    // INICIALIZAÇÃO
    // ============================================================
    document.addEventListener('DOMContentLoaded', () => {
      inicializarLayout('Assistente Gemini', 'ia.html');
      document.getElementById('hora-boas-vindas').textContent = formatarDataHora(new Date());
      carregarDados();
    });

    // ============================================================
    // CARREGAR DADOS DOS SENSORES
    // ============================================================
    async function carregarDados() {
      const parametrosDoDashboard = carregarParametrosDashboard();
      if (parametrosDoDashboard) {
        parametrosAmbientaisAtuais = parametrosDoDashboard;
        dadosAtualSensor = dadosDeParametros(parametrosDoDashboard);
        atualizarPainelSensores();
        return;
      }

      try {
        // Tenta buscar dados reais do backend
        const resp = await fetchAPI('/sensores/atual');
        if (resp && resp.dados) {
          dadosAtualSensor = resp.dados;
        } else {
          throw new Error('Sem dados');
        }
      } catch {
        // Fallback com dados demo
        dadosAtualSensor = {
          pm25:    (Math.random() * 20 + 5).toFixed(1),
          pm10:    (Math.random() * 30 + 10).toFixed(1),
          co:      (Math.random() * 2 + 0.5).toFixed(2),
          temp:    (Math.random() * 10 + 24).toFixed(1),
          umidade: (Math.random() * 30 + 55).toFixed(0),
          iqa:     Math.floor(Math.random() * 60 + 20)
        };
      }

      parametrosAmbientaisAtuais = montarParametrosAmbientais();
      atualizarPainelSensores();
    }

    function atualizarPainelSensores() {
      document.getElementById('ia-pm25').textContent   = dadosAtualSensor.pm25 + ' μg/m³';
      document.getElementById('ia-pm10').textContent   = dadosAtualSensor.pm10 + ' μg/m³';
      document.getElementById('ia-co').textContent     = dadosAtualSensor.co + ' mg/m³';
      document.getElementById('ia-temp').textContent   = dadosAtualSensor.temp + ' °C';
      document.getElementById('ia-umidade').textContent = dadosAtualSensor.umidade + '%';

      const iqa = parseInt(dadosAtualSensor.iqa);
      const elIqa = document.getElementById('ia-iqa');
      if (Number.isNaN(iqa)) {
        elIqa.textContent = '--';
        elIqa.style.color = '#1576A8';
      } else {
        elIqa.textContent = iqa + ' (' + labelQualidade(iqa) + ')';
        elIqa.style.color = iqa <= 40 ? '#3DD68C' : iqa <= 80 ? '#F5C842' : '#F56442';
      }

      const solo = parametrosAmbientaisAtuais?.solo;
      document.getElementById('ia-solo').textContent = solo?.disponivel ? 'Disponível' : 'Sem sensor';

      const agua = parametrosAmbientaisAtuais?.agua;
      const drenagem = parametrosAmbientaisAtuais?.drenagem;
      document.getElementById('ia-agua').textContent = agua?.disponivel ? 'Disponível' : 'Sem sensor';
      document.getElementById('ia-drenagem').textContent = drenagem?.disponivel ? 'Disponível' : 'Sem sensor';
    }

    function carregarParametrosDashboard() {
      const raw = sessionStorage.getItem('aria_parametros_ambientais');
      if (!raw) return null;

      try {
        sessionStorage.removeItem('aria_parametros_ambientais');
        return JSON.parse(raw);
      } catch {
        return null;
      }
    }

    function dadosDeParametros(parametros) {
      const ar = parametros.qualidadeAr || {};
      const tempo = parametros.tempo || {};

      return {
        pm25: valorParametro(ar.pm25),
        pm10: valorParametro(ar.pm10),
        co: valorParametro(ar.co),
        temp: valorParametro(tempo.temperatura),
        umidade: valorParametro(tempo.umidade),
        iqa: valorParametro(ar.iqa)
      };
    }

    function montarParametrosAmbientais() {
      const iqa = parseInt(dadosAtualSensor.iqa);

      return {
        origem: 'Tela de interação Gemini - sensores ArIA em tempo real',
        local: 'Camaçari/BA',
        dataHora: new Date().toLocaleString('pt-BR'),
        qualidadeAr: {
          pm25: { valor: numeroOuNulo(dadosAtualSensor.pm25), unidade: 'μg/m³', status: statusPM25(dadosAtualSensor.pm25) },
          pm10: { valor: numeroOuNulo(dadosAtualSensor.pm10), unidade: 'μg/m³' },
          co: { valor: numeroOuNulo(dadosAtualSensor.co), unidade: 'mg/m³' },
          iqa: { valor: Number.isNaN(iqa) ? null : iqa, unidade: 'índice' },
          classificacaoIQA: labelQualidade(Number.isNaN(iqa) ? 0 : iqa)
        },
        tempo: {
          temperatura: { valor: numeroOuNulo(dadosAtualSensor.temp), unidade: '°C' },
          umidade: { valor: numeroOuNulo(dadosAtualSensor.umidade), unidade: '%' },
          observacao: 'Temperatura e umidade são medições locais dos sensores ArIA; não são previsão meteorológica.'
        },
        solo: {
          disponivel: false,
          observacao: 'Não há sensores de solo cadastrados nesta versão. O Gemini deve informar essa limitação se o usuário perguntar sobre solo.'
        },
        agua: {
          disponivel: false,
          observacao: 'Não há sensores de qualidade da água cadastrados nesta versão. O Gemini deve informar essa limitação se o usuário perguntar sobre água contaminada.',
          agentesAtencao: 'Coliformes, bactérias, vírus, protozoários, parasitas, metais pesados e resíduos químicos podem ser agentes de risco, mas exigem análise específica da água.'
        },
        drenagem: {
          disponivel: false,
          observacao: 'Não há sensores de chuva, nível de água, inundação ou escoamento cadastrados nesta versão. O Gemini deve avaliar apenas com o contexto disponível e informar a limitação.'
        },
        escopoPermitido: [
          'qualidade do ar',
          'poluentes e IQA',
          'sensores e medições',
          'temperatura e umidade',
          'clima local medido',
          'solo quando houver dados',
          'água contaminada e agentes de risco quando houver dados',
          'inundação, drenagem e escoamento quando houver dados',
          'riscos à saúde ambiental',
          'doenças e sintomas relacionados à exposição ambiental',
          'recomendações de proteção'
        ]
      };
    }

    function formatarContextoAmbiental(parametros) {
      const ar = parametros.qualidadeAr;
      const tempo = parametros.tempo;
      const agua = parametros.agua || {};
      const drenagem = parametros.drenagem || {};

      return `
Parâmetros ambientais atuais do ArIA em ${parametros.local}:
- Origem: ${parametros.origem}
- Data/Hora: ${parametros.dataHora}
- PM2.5: ${formatarParametro(ar.pm25)}
- PM10: ${formatarParametro(ar.pm10)}
- CO: ${formatarParametro(ar.co)}
- IQA: ${formatarParametro(ar.iqa)} (${ar.classificacaoIQA})
- Temperatura: ${formatarParametro(tempo.temperatura)}
- Umidade: ${formatarParametro(tempo.umidade)}
- Solo: ${parametros.solo.disponivel ? 'dados disponíveis' : parametros.solo.observacao}
- Água: ${agua.disponivel ? 'dados disponíveis' : agua.observacao}
- Agentes de atenção na água: ${agua.agentesAtencao || 'indisponível'}
- Drenagem/escoamento/inundação: ${drenagem.disponivel ? 'dados disponíveis' : drenagem.observacao}
- Escopo permitido: ${parametros.escopoPermitido.join(', ')}
      `.trim();
    }

    function valorParametro(parametro) {
      return parametro?.valor ?? parametro ?? '--';
    }

    function formatarParametro(parametro) {
      if (!parametro || parametro.valor === null || parametro.valor === undefined) return 'indisponível';
      return `${parametro.valor} ${parametro.unidade || ''}${parametro.status ? ` (${parametro.status})` : ''}`.trim();
    }

    function numeroOuNulo(valor) {
      const numero = parseFloat(String(valor ?? '').replace(',', '.'));
      return Number.isNaN(numero) ? null : numero;
    }

    function statusPM25(valor) {
      const numero = numeroOuNulo(valor);
      if (numero === null) return 'indisponível';
      if (numero <= 12) return 'bom';
      if (numero <= 35) return 'atenção';
      return 'elevado';
    }

    // ============================================================
    // ENVIAR MENSAGEM
    // ============================================================
    async function enviarMensagem() {
      const input = document.getElementById('chatInput');
      const texto = input.value.trim();
      if (!texto) return;

      // Exibe mensagem do usuário
      adicionarMensagem('usuario', texto);
      input.value = '';
      ajustarAltura(input);

      if (ehSaudacao(texto)) {
        adicionarMensagem('ia', RESPOSTA_SAUDACAO);
        return;
      }

      if (!perguntaAmbientalPermitida(texto)) {
        adicionarMensagem('ia', RESPOSTA_FORA_DO_ESCOPO);
        return;
      }

      // Desabilita botão e mostra digitando...
      document.getElementById('btnEnviar').disabled = true;
      const idDigitando = mostrarDigitando();

      try {
        // Monta contexto estruturado com dados dos sensores para a IA
        parametrosAmbientaisAtuais = parametrosAmbientaisAtuais || montarParametrosAmbientais();
        parametrosAmbientaisAtuais.dataHora = new Date().toLocaleString('pt-BR');
        const contextoSensor = formatarContextoAmbiental(parametrosAmbientaisAtuais);

        // Adiciona ao histórico
        historicoChatIA.push({ role: 'user', content: texto });

        // Chama a API Gemini Flash via backend
        let resposta;
        try {
          const r = await fetchAPI('/ia/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mensagem: texto,
              contexto: contextoSensor,
              parametros: parametrosAmbientaisAtuais,
              historico: historicoChatIA.slice(-10) // últimas 10 mensagens
            })
          });
          if (r?.resposta) {
            resposta = r.resposta;
          } else {
            throw new Error(r?.erro || 'Resposta inválida do serviço Gemini.');
          }
        } catch (erroApi) {
          resposta = `⚠️ Não consegui consultar o Gemini agora: ${erroApi.message || 'serviço indisponível'}.`;
        }

        // Adiciona resposta ao histórico
        historicoChatIA.push({ role: 'assistant', content: resposta });

        // Remove indicador de digitando e exibe resposta
        removerDigitando(idDigitando);
        adicionarMensagem('ia', resposta);

      } catch (err) {
        removerDigitando(idDigitando);
        adicionarMensagem('ia', '⚠️ Ocorreu um erro ao processar sua pergunta. Verifique a conexão e tente novamente.');
        console.error('Erro IA:', err);
      }

      document.getElementById('btnEnviar').disabled = false;
    }

    // ============================================================
    // RESPOSTA LOCAL (quando a API não está disponível)
    // ============================================================
    function gerarRespostaLocal(pergunta) {
      if (!perguntaAmbientalPermitida(pergunta)) return RESPOSTA_FORA_DO_ESCOPO;

      const perguntaNormalizada = normalizarTexto(pergunta);
      const iqa = parseInt(dadosAtualSensor.iqa) || 45;
      const pm25 = parseFloat(dadosAtualSensor.pm25) || 12;
      const qualidade = labelQualidade(iqa);

      if (perguntaNormalizada.includes('doenca') || perguntaNormalizada.includes('doencas') || perguntaNormalizada.includes('saude')) {
        return `Com base nos dados disponíveis do ArIA, o IQA está em **${iqa} (${qualidade})** e o PM2.5 está em **${dadosAtualSensor.pm25} μg/m³**.

Exposição frequente a material particulado e poluentes pode piorar ou favorecer sintomas respiratórios, como rinite, sinusite, crises de asma, bronquite, irritação nos olhos e garganta, além de aumentar risco para pessoas com doenças cardíacas ou pulmonares.

O ArIA não faz diagnóstico médico. Se houver falta de ar, chiado, dor no peito ou sintomas persistentes, procure atendimento de saúde.`;
      }

      if (perguntaNormalizada.includes('agua') || perguntaNormalizada.includes('contamin')) {
        return `O ArIA ainda não possui sensores de qualidade da água nesta versão, então não consigo confirmar contaminação pela medição atual.

Em situações de água contaminada, os principais agentes de atenção podem incluir **coliformes, bactérias, vírus, protozoários, parasitas, metais pesados e resíduos químicos**. Para confirmar, é necessária análise laboratorial da água.

Como medida preventiva, evite consumir água com cheiro, cor, gosto estranho ou contato com esgoto/lixo, e use apenas água tratada, fervida ou filtrada quando houver suspeita.`;
      }

      if (perguntaNormalizada.includes('inund') || perguntaNormalizada.includes('alag') || perguntaNormalizada.includes('enchente') || perguntaNormalizada.includes('escoamento') || perguntaNormalizada.includes('drenagem')) {
        return `O ArIA ainda não possui sensores de chuva, nível de água, drenagem ou escoamento nesta versão, então não consigo confirmar risco de inundação em tempo real.

Com os dados disponíveis, posso observar temperatura (**${dadosAtualSensor.temp}°C**) e umidade (**${dadosAtualSensor.umidade}%**) como contexto ambiental local, mas a avaliação de alagamento depende de chuva, topografia, bocas de lobo, drenagem urbana e nível dos rios/canais.

Evite contato com água de enchente, pois pode carregar esgoto, lixo, produtos químicos e agentes infecciosos.`;
      }

      const respostas = {
        default: `Com base nos dados atuais dos sensores ArIA em Camaçari:

🌡️ **IQA: ${iqa} (${qualidade})**

📊 Principais indicadores:
- PM2.5: ${dadosAtualSensor.pm25} μg/m³ ${pm25 <= 12 ? '✅ dentro do limite' : '⚠️ acima do recomendado'}
- Temperatura: ${dadosAtualSensor.temp}°C · Umidade: ${dadosAtualSensor.umidade}%

${iqa <= 40 ? '✅ A qualidade do ar está boa. Condições seguras para atividades ao ar livre.' :
  iqa <= 80 ? '⚠️ Qualidade moderada. Grupos sensíveis (crianças, idosos, asmáticos) devem evitar esforço físico intenso ao ar livre.' :
  '🚨 Qualidade ruim. Recomenda-se evitar atividades ao ar livre e manter ambientes ventilados com ar filtrado.'}

ℹ️ *Dados atualizados em ${new Date().toLocaleTimeString('pt-BR')}*`
      };

      return respostas.default;
    }

    function perguntaAmbientalPermitida(texto) {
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

      const saudacoes = [
        'oi',
        'ola',
        'bom dia',
        'boa tarde',
        'boa noite',
        'tudo bem',
        'como vai'
      ];

      return saudacoes.some((saudacao) =>
        semPontuacao === saudacao ||
        semPontuacao.startsWith(`${saudacao} `) ||
        semPontuacao.includes(` ${saudacao} `)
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

    // ============================================================
    // HELPERS DE CHAT
    // ============================================================

    // Adiciona mensagem na tela
    function adicionarMensagem(tipo, conteudo) {
      const container = document.getElementById('chatMensagens');
      const div = document.createElement('div');
      div.className = `mensagem ${tipo}`;

      const avatarTexto = tipo === 'ia' ? 'IA' : (
        (localStorage.getItem('nomeUsuario') || 'U').charAt(0).toUpperCase()
      );

      // Converte markdown básico para HTML
      const html = converterMarkdown(conteudo);

      div.innerHTML = `
        <div class="mensagem-avatar">${avatarTexto}</div>
        <div>
          <div class="mensagem-balao">${html}</div>
          <div class="mensagem-hora">${formatarDataHora(new Date())}</div>
        </div>
      `;

      container.appendChild(div);
      container.scrollTop = container.scrollHeight;
    }

    // Converte markdown simples para HTML
    function converterMarkdown(texto) {
      return texto
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/\n\n/g, '<br/><br/>')
        .replace(/\n/g, '<br/>')
        .replace(/- (.*?)(?=\n|$)/g, '<li>$1</li>')
        .replace(/(<li>.*<\/li>)/gs, '<ul style="margin:6px 0 6px 16px;">$1</ul>');
    }

    // Mostra indicador de digitando
    function mostrarDigitando() {
      const container = document.getElementById('chatMensagens');
      const div = document.createElement('div');
      const id = 'typing-' + Date.now();
      div.id = id;
      div.className = 'mensagem ia';
      div.innerHTML = `
        <div class="mensagem-avatar">IA</div>
        <div>
          <div class="mensagem-balao" style="padding:10px 16px;">
            <div class="typing-indicator">
              <div class="typing-dot"></div>
              <div class="typing-dot"></div>
              <div class="typing-dot"></div>
            </div>
          </div>
        </div>
      `;
      container.appendChild(div);
      container.scrollTop = container.scrollHeight;
      return id;
    }

    // Remove indicador de digitando
    function removerDigitando(id) {
      const el = document.getElementById(id);
      if (el) el.remove();
    }

    // Limpa histórico do chat
    function limparChat() {
      historicoChatIA = [];
      const container = document.getElementById('chatMensagens');
      container.innerHTML = '';
      adicionarMensagem('ia', 'Chat reiniciado. Como posso ajudar? 🌿');
    }

    // Envia sugestão ao clicar
    function enviarSugestao(texto) {
      document.getElementById('chatInput').value = texto;
      enviarMensagem();
    }

    // Enter envia (Shift+Enter = nova linha)
    function verificarEnter(e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        enviarMensagem();
      }
    }

    // Ajusta altura do textarea automaticamente
    function ajustarAltura(el) {
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 120) + 'px';
    }
  
