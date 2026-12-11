/* ============================================================
   ArIA – Eventos sem handlers inline (compatível com CSP)
   Lê atributos data-on-click / data-on-input / data-on-change /
   data-on-keydown / data-on-submit e chama a função global indicada.
   Argumentos opcionais em data-args='[...]'. Tokens especiais:
   "$el" (elemento), "$value", "$text", "$event".
   Também trata data-fallback (imagem alternativa em caso de erro).
   ============================================================ */
(function () {
  'use strict';

  function __noop(evento) {
    if (evento && evento.preventDefault) evento.preventDefault();
  }
  window.__noop = window.__noop || __noop;

  function montarArgumentos(el, evento) {
    let lista = [];
    const bruto = el.getAttribute('data-args');
    if (bruto) {
      try {
        lista = JSON.parse(bruto);
      } catch (e) {
        console.warn('[ArIA] data-args inválido:', bruto);
      }
    }
    return lista.map((arg) => {
      switch (arg) {
        case '$el': return el;
        case '$value': return el.value;
        case '$text': return el.textContent;
        case '$event': return evento;
        default: return arg;
      }
    });
  }

  function despachar(tipo, evento) {
    const atributo = 'data-on-' + tipo;
    const alvo = evento.target && evento.target.closest ? evento.target.closest('[' + atributo + ']') : null;
    if (!alvo) return;
    const nome = alvo.getAttribute(atributo);
    const funcao = window[nome];
    if (typeof funcao !== 'function') {
      console.warn('[ArIA] Função não encontrada para ' + atributo + ':', nome);
      return;
    }
    // Evita que links/botões "falsos" naveguem
    if (nome === '__noop') evento.preventDefault();
    funcao.apply(alvo, montarArgumentos(alvo, evento));
  }

  ['click', 'input', 'change', 'keydown', 'submit'].forEach((tipo) => {
    document.addEventListener(tipo, (evento) => despachar(tipo, evento));
  });

  // Imagem alternativa quando a principal falha (substitui onerror inline)
  document.addEventListener('error', (evento) => {
    const img = evento.target;
    if (img && img.tagName === 'IMG') {
      const alternativa = img.getAttribute('data-fallback');
      if (alternativa && img.getAttribute('src') !== alternativa) {
        img.setAttribute('src', alternativa);
      }
    }
  }, true);
})();
