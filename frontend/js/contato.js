/* ArIA – Contato (envio pelo backend, protegido por rate limit) */

function mostrarMensagemContato(texto, tipo) {
  const el = document.getElementById('msgEnviado');
  const estilos = {
    sucesso: ['rgba(61, 214, 140, 0.1)', '#3dd28d'],
    erro: ['rgba(232, 93, 74, 0.1)', '#E85D4A']
  };
  const [fundo, cor] = estilos[tipo] || estilos.erro;
  el.textContent = texto;
  el.style.display = 'block';
  el.style.background = fundo;
  el.style.border = '1px solid ' + cor;
  el.style.color = cor;
}

async function enviarContato(e) {
  e.preventDefault();
  const btn = e.target.querySelector('.btn-enviar');
  btn.textContent = 'Enviando...';
  btn.disabled = true;

  const payload = {
    nome: document.getElementById('ctNome').value,
    email: document.getElementById('ctEmail').value,
    assunto: document.getElementById('ctAssunto').value,
    mensagem: document.getElementById('ctMensagem').value
  };

  try {
    const resposta = await fetch('/api/contato', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const dados = await resposta.json().catch(() => ({}));

    if (resposta.ok && dados.sucesso) {
      document.getElementById('formContato').reset();
      mostrarMensagemContato('✅ ' + dados.mensagem, 'sucesso');
    } else {
      mostrarMensagemContato('⚠️ ' + (dados.erro || 'Não foi possível enviar a mensagem.'), 'erro');
    }
  } catch (erro) {
    console.error('[ArIA] Erro ao enviar contato:', erro);
    mostrarMensagemContato('⚠️ Sem conexão com o servidor. Tente novamente em instantes.', 'erro');
  } finally {
    btn.textContent = 'Enviar mensagem';
    btn.disabled = false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  inicializarLayout('Contato', 'contato.html');
});
