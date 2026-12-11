// ============================================================
// ArIA – Serviço de Alertas Ambientais
// Regras: um único alerta ativo por estação; escalonamento ao piorar;
// debounce de 60 min; resolução automática quando IQA <= 40 (Boa).
// ============================================================
const { pool } = require('../config/database');
const { enviarEmail, escaparHtml } = require('./emailService');

const DEBOUNCE_MS = 60 * 60 * 1000; // 60 minutos

const ORDEM_SEVERIDADE = { moderado: 1, ruim: 2, muito_ruim: 3, critico: 4 };

/** Nível de alerta conforme o IQA; null quando o ar está Bom (<= 40). */
function obterNivelIQA(iqa) {
  if (iqa >= 201) return 'critico';
  if (iqa >= 121) return 'muito_ruim';
  if (iqa >= 81) return 'ruim';
  if (iqa >= 41) return 'moderado';
  return null;
}

async function registrarLog(usuarioId, tipo, acao, detalhes) {
  try {
    await pool.execute(
      `INSERT INTO logs_sistema (usuario_id, tipo, acao, detalhes, created_at) VALUES (?, ?, ?, ?, NOW())`,
      [usuarioId || null, tipo, acao, detalhes || null]
    );
  } catch (err) {
    console.error('Erro ao registrar log no sistema:', err.message);
  }
}

function descreverPoluentes(dados = {}) {
  const partes = [];
  if (dados.pm25 !== undefined && dados.pm25 !== null) partes.push(`PM2.5: ${dados.pm25} µg/m³`);
  if (dados.pm10 !== undefined && dados.pm10 !== null) partes.push(`PM10: ${dados.pm10} µg/m³`);
  if (dados.co !== undefined && dados.co !== null) partes.push(`CO: ${dados.co} mg/m³`);
  return partes.length ? ` (${partes.join(', ')})` : '';
}

/**
 * Avalia uma leitura e aplica as regras de alerta.
 * @param {number} estacaoId  id da estação (tabela sensores)
 * @param {number|null} iqa
 * @param {object} dados      { pm25, pm10, co }
 * @param {Date} agora        injetável para testes
 */
async function processarAlertaMedicao(estacaoId, iqa, dados = {}, agora = new Date()) {
  if (iqa === null || iqa === undefined) return null;

  const nivel = obterNivelIQA(iqa);

  const [estacoes] = await pool.execute('SELECT nome FROM sensores WHERE id = ?', [estacaoId]);
  const nomeEstacao = estacoes[0]?.nome || `Estação #${estacaoId}`;

  // IQA voltou a Boa: resolve automaticamente o alerta ativo
  if (!nivel) {
    const [ativosAntigos] = await pool.execute(
      'SELECT id, nivel FROM alertas WHERE sensor_id = ? AND ativo = 1',
      [estacaoId]
    );
    if (ativosAntigos.length > 0) {
      await pool.execute('UPDATE alertas SET ativo = 0, resolvido_em = NOW() WHERE sensor_id = ? AND ativo = 1', [estacaoId]);
      await registrarLog(null, 'ok', 'Normalização de qualidade do ar',
        `Alerta resolvido automaticamente em ${nomeEstacao}: IQA normalizado para ${iqa}.`);
      return { resolvidoAutomaticamente: true };
    }
    return null;
  }

  const [ativos] = await pool.execute(
    `SELECT id, nivel, iqa, created_at FROM alertas
     WHERE sensor_id = ? AND ativo = 1 ORDER BY created_at DESC LIMIT 1`,
    [estacaoId]
  );
  const sufixo = descreverPoluentes(dados);

  if (ativos.length > 0) {
    const atual = ativos[0];
    const sevAtual = ORDEM_SEVERIDADE[atual.nivel] || 1;
    const sevNova = ORDEM_SEVERIDADE[nivel] || 1;

    // Escalonamento: encerra o alerta anterior e cria um novo mais grave
    if (sevNova > sevAtual) {
      await pool.execute('UPDATE alertas SET ativo = 0, resolvido_em = NOW() WHERE id = ?', [atual.id]);
      const mensagem = `[Escalonamento] IQA atingiu ${iqa} (${nivel.toUpperCase()}) em ${nomeEstacao}.${sufixo}`;
      const [ins] = await pool.execute(
        `INSERT INTO alertas (sensor_id, nivel, mensagem, iqa, ativo, created_at) VALUES (?, ?, ?, ?, 1, NOW())`,
        [estacaoId, nivel, mensagem, iqa]
      );
      await registrarLog(null, nivel === 'critico' ? 'error' : 'warn', 'Escalonamento de alerta ambiental',
        `Alerta escalonado de ${atual.nivel} para ${nivel} em ${nomeEstacao} (IQA: ${iqa}).`);
      if (nivel === 'critico') notificarAlertaCritico(nomeEstacao, iqa, mensagem).catch(() => {});
      return { id: ins.insertId, nivel, escalonado: true };
    }

    // Debounce: mesma severidade (ou menor) em menos de 60 min → não repete
    if (agora - new Date(atual.created_at) < DEBOUNCE_MS) {
      return { id: atual.id, nivel: atual.nivel, ignoradoPorDebounce: true };
    }

    // Passou o debounce e continua ruim: atualiza o alerta existente
    await pool.execute(
      'UPDATE alertas SET iqa = ?, mensagem = ?, created_at = NOW() WHERE id = ?',
      [iqa, `IQA ${iqa} (${nivel.toUpperCase()}) em ${nomeEstacao}.${sufixo}`, atual.id]
    );
    return { id: atual.id, nivel, atualizado: true };
  }

  // Sem alerta ativo: cria o primeiro
  const mensagem = `IQA ${iqa} (${nivel.toUpperCase()}) em ${nomeEstacao}.${sufixo}`;
  const [ins] = await pool.execute(
    `INSERT INTO alertas (sensor_id, nivel, mensagem, iqa, ativo, created_at) VALUES (?, ?, ?, ?, 1, NOW())`,
    [estacaoId, nivel, mensagem, iqa]
  );
  await registrarLog(null, nivel === 'critico' ? 'error' : 'warn', 'Geração de alerta ambiental',
    `Novo alerta ${nivel} em ${nomeEstacao} com IQA ${iqa}.`);
  if (nivel === 'critico') notificarAlertaCritico(nomeEstacao, iqa, mensagem).catch(() => {});
  return { id: ins.insertId, nivel, novo: true };
}

/** E-mail só para nível crítico; falhas de SMTP não derrubam o fluxo. */
async function notificarAlertaCritico(nomeEstacao, iqa, mensagem) {
  try {
    const destinatario = process.env.EMAIL_ALERTA || process.env.EMAIL_USER || 'ariamonitoramentointeligente@gmail.com';
    const html = `<h2>Alerta crítico de qualidade do ar</h2>
<ul>
<li><strong>Estação:</strong> ${escaparHtml(nomeEstacao)}</li>
<li><strong>IQA:</strong> ${escaparHtml(iqa)}</li>
<li><strong>Detalhes:</strong> ${escaparHtml(mensagem)}</li>
<li><strong>Horário:</strong> ${new Date().toLocaleString('pt-BR')}</li>
</ul><p>Verifique o painel administrativo.</p>`;
    await enviarEmail(destinatario, `[ArIA CRÍTICO] Qualidade do ar crítica – ${nomeEstacao}`, html);
  } catch (err) {
    console.warn('[AlertaService] Falha ao enviar e-mail crítico (ignorado):', err.message);
  }
}

async function resolverAlerta(alertaId, usuarioId = null) {
  const [linhas] = await pool.execute(
    `SELECT a.id, a.nivel, a.iqa, s.nome AS estacao_nome
     FROM alertas a LEFT JOIN sensores s ON a.sensor_id = s.id WHERE a.id = ?`,
    [alertaId]
  );
  if (linhas.length === 0) return false;

  await pool.execute('UPDATE alertas SET ativo = 0, resolvido_em = NOW() WHERE id = ?', [alertaId]);
  const al = linhas[0];
  await registrarLog(usuarioId, 'ok', 'Resolução manual de alerta',
    `Alerta #${alertaId} (${al.nivel}, IQA: ${al.iqa}) em ${al.estacao_nome} marcado como resolvido.`);
  return true;
}

module.exports = {
  processarAlertaMedicao,
  resolverAlerta,
  obterNivelIQA,
  registrarLog,
  notificarAlertaCritico,
  DEBOUNCE_MS
};
