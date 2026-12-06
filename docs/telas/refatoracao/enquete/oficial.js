// Área "Enquete: o oficial que vota" do Manual (item 145 do pool da VALIDAÇÃO, retorno da 6.123).
// Usa as peças da área da enquete (enquete.js) e da tela inicial v4: a tela final do voto, do QBMG e do oficial, e a volta à tela inicial, com e sem o deslize das cartas.
(function () {
  'use strict';
  var E = window.Enquete, D = E.dados;
  function calmo() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function q(s, r) { return (r || document).querySelector(s); }
  function qa(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }

  // ---------------- o voto já confirmado (o exemplo começa depois do "Confirmar o voto")
  if (!D.voce.voto) {
    var op = D.pronto.filter(function (m) { return m !== D.voce; })[4], ad = D.adm.filter(function (m) { return m !== D.voce; })[2];
    D.registrar(D.voce, op.id, ad.id, true);
  }

  // ---------------- 1. a tela final: a do QBMG, como hoje; a do oficial, em A ou em B
  function telaFinal(raiz, tipo) {
    E.votar(raiz, 'm');
    var f = q('.enq-final', raiz); if (!f) return;
    q('h3', f).textContent = 'Você ajudou a escolher os destaques do 2º GB';
    var sair = q('.sair', f);
    if (tipo === 'A') {
      var d = document.createElement('div'); d.className = 'of-saidas';
      d.innerHTML = '<button type="button" class="enq-botao" data-ver-votacao>Ver a votação</button><button type="button" class="of-volta" data-volta-inicio>Voltar à tela inicial</button>';
      sair.replaceWith(d);
    } else if (tipo === 'B') {
      var b = document.createElement('div'); b.className = 'of-indo'; b.setAttribute('role', 'status');
      b.innerHTML = '<span>Abrindo o acompanhamento da votação</span><span class="of-fio" aria-hidden="true"><i></i></span>';
      sair.replaceWith(b);
    }
  }
  function desenhaFinais() {
    var tipo = (q('input[name="oficial"]:checked') || { value: 'A' }).value;
    qa('[data-final]').forEach(function (r) {
      var t = r.getAttribute('data-final') === 'oficial' ? tipo : r.getAttribute('data-final');
      r.innerHTML = ''; delete r.dataset.pronto;
      telaFinal(r, t);
    });
    qa('[data-rotulo-oficial]').forEach(function (s) { s.textContent = tipo === 'A' ? 'Oficial, opção A: pergunta' : 'Oficial, opção B: vai direto ao acompanhamento'; });
  }

  // ---------------- 2. a volta à tela inicial
  var casas = qa('[data-casa]');
  function rolaAteACarta(r) { var t = q('.enq-tile', r); if (t) r.scrollTop = Math.max(0, t.offsetTop - 150); }
  casas.forEach(function (r) { r._enqEstado = 'pendente'; E.cartao(r, 'escalante'); rolaAteACarta(r); });

  function encheABarra(r) {   // proposta: na volta, a barra da carta larga enche do zero até a participação de agora
    var i = q('.enq-tile.oficial .enq-barra i', r); if (!i || calmo()) return;
    var alvo = i.style.width; i.style.transition = 'none'; i.style.width = '0%';
    void i.offsetWidth; i.style.transition = 'width .9s .5s cubic-bezier(.2,.8,.2,1)'; i.style.width = alvo;
    var t = q('.enq-tile.oficial', r); t.classList.remove('of-recem'); void t.offsetWidth; t.classList.add('of-recem');
  }
  function volta(modo) {
    casas.forEach(function (r) {
      if (modo === 'antes') { E.estadoDoCartao(r, 'pendente'); rolaAteACarta(r); return; }
      if (r._enqEstado !== 'pendente') { r._enqEstado = 'pendente'; r._redesenhar(); rolaAteACarta(r); }
      if (modo === 'A') { E.estadoDoCartao(r, 'oficial'); encheABarra(r); }
      else { r._enqEstado = 'oficial'; r._redesenhar(); }
    });
    qa('[data-volta]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-volta') === modo)); });
  }

  // ---------------- 2A em quadros: o mosaico medido antes e depois, e o caminho de cada carta em 560 ms
  function bezier(x1, y1, x2, y2) {
    function c(a, b, t) { return 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t; }
    return function (x) { var lo = 0, hi = 1; for (var k = 0; k < 30; k++) { var m = (lo + hi) / 2; if (c(x1, x2, m) < x) lo = m; else hi = m; } return c(y1, y2, (lo + hi) / 2); };
  }
  var curva = bezier(0.2, 0.8, 0.2, 1);
  function medir(r, estado) {
    r._enqEstado = estado; r._redesenhar();
    var mos = q('.e-mosaico', r), b = mos.getBoundingClientRect();
    var tiles = qa('.e-mosaico [data-mod]', r).map(function (el) {
      var x = el.getBoundingClientRect(), nome = q('b', el);
      return { k: el.dataset.mod, nome: nome ? nome.textContent : '', x: x.left - b.left, y: x.top - b.top, w: x.width, h: x.height };
    });
    return { w: b.width, h: b.height, tiles: tiles };
  }
  function quadro(A, Dp, p, fase, rot, n) {
    var porK = {}; A.tiles.forEach(function (t) { porK[t.k] = t; });
    var alto = Math.min(Dp.h, Math.max.apply(null, Dp.tiles.concat(A.tiles).map(function (t) { return t.y + t.h; })));
    var parte = n.votaram / n.total;
    var s = Dp.tiles.map(function (d) {
      var a = porK[d.k] || d, e = fase === 'antes' ? a : { x: a.x + (d.x - a.x) * p, y: a.y + (d.y - a.y) * p, w: a.w + (d.w - a.w) * p, h: a.h + (d.h - a.h) * p };
      var enq = d.k === 'enquete';
      var fill = enq ? (fase === 'antes' ? 'url(#of-fogo)' : '#1B2128') : '#2A313B';
      var r = '<rect x="' + (e.x + 2) + '" y="' + (e.y + 2) + '" width="' + Math.max(0, e.w - 4) + '" height="' + Math.max(0, e.h - 4) + '" rx="8" fill="' + fill + '"' + (enq ? ' stroke="' + (fase === 'antes' ? '#FF8A3D' : '#C8EE3C') + '" stroke-width="4"' : ' stroke="#3A434F" stroke-width="2"') + '/>';
      if (enq && fase !== 'antes') {
        var bw = (e.w - 40) * (fase === 'enche' ? parte : fase === 'depois-cheia' ? parte : parte);
        r += '<rect x="' + (e.x + 20) + '" y="' + (e.y + e.h - 26) + '" width="' + Math.max(0, e.w - 40) + '" height="8" fill="#3A434F"/>' +
          '<rect x="' + (e.x + 20) + '" y="' + (e.y + e.h - 26) + '" width="' + Math.max(0, fase === 'enche' ? bw * 0.45 : bw) + '" height="8" fill="#C8EE3C"/>';
      }
      var tam = Math.max(16, Math.min(30, e.h / 5));
      if (e.w > 70 && e.h > 50) r += '<text x="' + (e.x + 18) + '" y="' + (e.y + 18 + tam) + '" font-size="' + tam + '" fill="' + (enq ? '#fff' : '#AEB7C2') + '" font-weight="' + (enq ? 700 : 500) + '">' + (enq ? (fase === 'antes' ? 'Voto obrigatório' : 'Acompanhe a votação') : d.nome.replace(/&/g, '&amp;').replace(/</g, '&lt;')) + '</text>';
      return r;
    }).join('');
    return '<figure class="of-quadro"><svg viewBox="0 0 ' + Dp.w + ' ' + alto + '" role="img" aria-label="' + rot + '"><defs><linearGradient id="of-fogo" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#E2551E"/><stop offset="1" stop-color="#7A1712"/></linearGradient></defs>' + s + '</svg><figcaption>' + rot + '</figcaption></figure>';
  }
  function filme(r, alvo) {
    var A = medir(r, 'pendente'), Dp = medir(r, 'oficial'), n = { votaram: D.votaram(), total: D.total };
    r._enqEstado = 'pendente'; r._redesenhar(); rolaAteACarta(r);
    var tempos = [0, 140, 280, 560];
    var html = quadro(A, Dp, 0, 'antes', 'Antes do voto: a carta pegando fogo, no maior tamanho', n) +
      tempos.map(function (t) {
        var p = curva(t / 560);
        return quadro(A, Dp, p, 'anda', t === 0 ? '0 ms: já é a carta do oficial, ainda no lugar antigo' : t === 560 ? '560 ms: cada carta no lugar novo' : t + ' ms', n);
      }).join('') +
      quadro(A, Dp, 1, 'enche', 'Depois, 0,5 s a 1,4 s: a barra enche até a participação de agora (proposta)', n);
    q(alvo).innerHTML = html;
  }

  // ---------------- os cliques
  document.addEventListener('change', function (e) { if (e.target.name === 'oficial') desenhaFinais(); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-volta')) { volta(b.getAttribute('data-volta')); return; }
    if (b.hasAttribute('data-volta-inicio')) { q('#inicio').scrollIntoView({ behavior: calmo() ? 'auto' : 'smooth' }); setTimeout(function () { volta('A'); }, calmo() ? 0 : 700); return; }
    if (b.hasAttribute('data-ver-votacao')) { aviso('Aqui abre o acompanhamento da votação, o mesmo da parte 3 da área da enquete.'); return; }
    if (b.hasAttribute('data-refaz-filme')) { filme(casas[0], '[data-filme="largo"]'); filme(casas[1], '[data-filme="celular"]'); }
  });
  function aviso(t) {
    var a = q('[data-aviso]'); a.textContent = t; a.hidden = false;
    clearTimeout(aviso._t); aviso._t = setTimeout(function () { a.hidden = true; }, 3200);
  }

  desenhaFinais();
  // os quadros, depois que as fontes e as imagens chegam (o mosaico muda de tamanho com elas)
  function quadros() { filme(casas[0], '[data-filme="largo"]'); filme(casas[1], '[data-filme="celular"]'); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { setTimeout(quadros, 150); }); else setTimeout(quadros, 600);
  window.EnqueteOficial = { volta: volta, quadros: quadros };
})();
