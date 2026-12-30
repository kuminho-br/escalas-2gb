// Vídeo "O acúmulo de funções" (a mesma máquina do vídeo "Afastamentos do militar" e da série "Grade geral"): 1920×1080, 30 quadros por segundo. await window.quadro(t) desenha o instante t (sempre para a frente: os cliques no site acontecem de verdade).
// O roteiro (roteiro.js) é uma lista de passos em ordem: dizer (a legenda), clicar, digitar, escolher numa lista, parar o mouse (a dica), esperar e trocar de conta (sai o escalante, entra o gestor). O tempo de cada passo sai do tamanho do texto.
// A câmera: o site (1440×810) aparece inteiro, ampliado 1,33 vez; o passo com `perto` aproxima no que está em destaque.
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var site = $('#site');
  var W = function () { return site.contentWindow; }, D = function () { return site.contentDocument; };
  var cl = function (x) { return Math.max(0, Math.min(1, x)); };
  var suav = function (x) { x = cl(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var sai = function (x) { x = cl(x); return 1 - Math.pow(1 - x, 3); };
  var entre = function (t, a, b, f) { return Math.min(cl((t - a) / f), cl((b - t) / f)); };
  var pausa = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var LW = 1920, LH = 1080, FAIXA = 176, VW = 1440, VH = 810, K0 = LW / VW;
  var ALTO = LH - FAIXA;                                 // a altura do palco que a faixa não cobre
  var FALHAS = window.FALHAS = [];
  // à vista: dentro do quadro e acima da faixa da legenda (o que fica atrás dela não aparece no vídeo)
  var aVista = function (p) { return p.x >= 0 && p.x <= LW && p.y >= 0 && p.y <= ALTO - 8; };

  // ---------- os passos ----------
  var P = [], capAtual = null, ultimoTexto = '', seloAtual = '';
  function novo(o) { o.cap = capAtual; o.selo = seloAtual; if (o.texto == null) o.texto = ultimoTexto; else ultimoTexto = o.texto; P.push(o); return o; }
  var mais = function (base, o) { o = o || {}; Object.keys(o).forEach(function (k) { base[k] = o[k]; }); return base; };
  var R = {
    cap: function (titulo) { capAtual = { n: (capAtual ? capAtual.n : 0) + 1, titulo: titulo }; ultimoTexto = ''; seloAtual = ''; },
    /** O selo "Vídeo: …" dos passos seguintes, até o próximo capítulo: os nomes dos vídeos que detalham a forma mostrada. */
    selo: function (nomes) { seloAtual = (nomes || []).join('|'); },
    /** A legenda: o tempo vem do tamanho do texto (14 letras por segundo). `curto`: quando um clique vem logo depois e a leitura continua durante ele. */
    diz: function (texto, o) { var d = Math.max(3, texto.length / 14 + .9); if (o && o.curto) d = Math.max(2.2, d * .55); return novo(mais({ tipo: 'diz', texto: texto, dur: d }, o)); },
    toca: function (alvo, o) { return novo(mais({ tipo: 'toca', alvo: alvo, dur: 1.7, em: .95 }, o)); },
    /** Digita letra a letra; `deUmaVez`: o valor entra inteiro (os campos de data). */
    digita: function (alvo, valor, o) { var inteiro = o && o.deUmaVez; return novo(mais({ tipo: 'digita', alvo: alvo, valor: valor, dur: inteiro ? 2 : 1.6 + valor.length * .17 + .5, em: .95 }, o)); },
    escolhe: function (alvo, opcao, o) { return novo(mais({ tipo: 'escolhe', alvo: alvo, opcao: opcao, dur: 3.4, em: .95 }, o)); },
    /** Arrasta: o mouse aperta em `alvo`, leva até `ate` (em `leva` segundos) e solta. `rolaAte`: a página rola até essa altura enquanto o mouse leva (o destino fica longe da origem). */
    arrasta: function (alvo, ate, o) { return novo(mais({ tipo: 'arrasta', alvo: alvo, ate: ate, dur: 3.9, em: .95, leva: 1.6 }, o)); },
    /** O calendário do navegador: clica no botão da data, o calendário abre (desenhado aqui, como o navegador o desenha) e o dia `dia` ("aaaa-mm-dd") é escolhido. */
    calendario: function (alvo, dia, o) { return novo(mais({ tipo: 'calendario', alvo: alvo, dia: dia, dur: 4.4, em: .95 }, o)); },
    /** O mouse para sobre o alvo e a dica aparece (o texto do `title`, ou o de `dica`). */
    passa: function (alvo, o) { return novo(mais({ tipo: 'passa', alvo: alvo, dur: 4, em: 1 }, o)); },
    pausa: function (s, o) { return novo(mais({ tipo: 'pausa', dur: s }, o)); },
    /** Troca de conta: um cartão cobre o site, a conta de `email` entra de verdade e o site abre em `abre`; `pronto` diz quando a tela nova carregou. O cartão mostra `quem` = [linha de cima, nome, linha de baixo]. */
    conta: function (email, o) { return novo(mais({ tipo: 'conta', email: email, dur: 5.2, em: .7 }, o)); },
    semLegenda: function () { ultimoTexto = ''; },
    // os lugares do site
    q: function (s) { return D().querySelector(s); },
    qq: function (s) { return Array.from(D().querySelectorAll(s)); },
    /** O menor elemento (entre os de `sel`) cujo texto é `txt`; com `dentro`, só dentro dele. */
    texto: function (txt, sel, dentro) {
      var base = dentro === undefined ? D() : dentro; if (!base) return null;
      return Array.from(base.querySelectorAll(sel || 'button,a')).filter(function (e) { return e.textContent.trim() === txt && e.getClientRects().length; })[0] || null;
    },
    /** O menor elemento que contém `txt` (expressão ou texto). */
    com: function (txt, sel, dentro) {
      var base = dentro === undefined ? D() : dentro; if (!base) return null;
      var ok = function (e) { return typeof txt === 'string' ? e.textContent.indexOf(txt) >= 0 : txt.test(e.textContent); };
      var l = Array.from(base.querySelectorAll(sel || '*')).filter(function (e) { return ok(e) && e.getClientRects().length; });
      return l.filter(function (e) { return !l.some(function (f) { return f !== e && e.contains(f); }); })[0] || null;
    },
    visivel: function (e) { return !!e && e.getClientRects().length > 0; },
    W: W, D: D
  };
  window.montaRoteiro(R);
  var T0 = 5, FIM = 4.4, t = T0;
  P.forEach(function (s) { s.t0 = t; t += s.dur; s.t1 = t; });
  var DUR = Math.ceil((t + FIM) * 10) / 10, CAPS = capAtual ? capAtual.n : 0;
  // a legenda de cada passo vale do primeiro ao último passo seguido com o mesmo texto
  P.forEach(function (s, i) { s.c0 = i && P[i - 1].texto === s.texto ? P[i - 1].c0 : s.t0; });
  P.forEach(function (s, i) { s.z0 = i && P[i - 1].selo === s.selo ? P[i - 1].z0 : s.t0; });
  for (var z = P.length - 1; z >= 0; z--) P[z].z1 = z < P.length - 1 && P[z + 1].selo === P[z].selo ? P[z + 1].z1 : P[z].t1;
  for (var i = P.length - 1; i >= 0; i--) P[i].c1 = i < P.length - 1 && P[i + 1].texto === P[i].texto ? P[i + 1].c1 : P[i].t1;
  var deClique = function (s) { return s && (s.tipo === 'toca' || s.tipo === 'digita' || s.tipo === 'escolhe' || s.tipo === 'calendario'); };
  var deMouse = function (s) { return deClique(s) || (s && (s.tipo === 'passa' || s.tipo === 'arrasta')); };
  window.DURACAO = DUR;
  window.TOQUES = [].concat.apply([], P.filter(function (s) { return deClique(s) || s.tipo === 'arrasta'; }).map(function (s) { return s.tipo === 'escolhe' ? [s.t0 + s.em, s.t0 + 2.2] : s.tipo === 'calendario' ? [s.t0 + s.em, s.t0 + 2.5] : s.tipo === 'arrasta' ? [s.t0 + s.em, s.t0 + s.em + s.leva] : [s.t0 + s.em]; }));
  window.CAPITULOS = P.filter(function (s, i) { return !i || P[i - 1].cap !== s.cap; }).map(function (s) { return [Math.round(s.t0 * 10) / 10, s.cap.n + '. ' + s.cap.titulo]; });
  window.PASSOS = P.map(function (s) { return [Math.round(s.t0 * 100) / 100, s.tipo, (s.texto || '').slice(0, 60)]; });

  // ---------- os lugares do site (em pontos do site; a câmera leva ao palco) ----------
  function ret(e, p) {
    if (!e) return null;
    var lista = Array.isArray(e) ? e.filter(Boolean) : [e]; if (!lista.length) return null;
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    lista.forEach(function (el) { var b = el.getBoundingClientRect(); x0 = Math.min(x0, b.left); y0 = Math.min(y0, b.top); x1 = Math.max(x1, b.right); y1 = Math.max(y1, b.bottom); });
    // dentro de uma janela com rolagem própria, só o pedaço à vista
    var rl = rolador(lista[0]); if (rl) { var rb = rl.getBoundingClientRect(); y0 = Math.max(y0, rb.top + 2); y1 = Math.min(y1, rb.bottom - 2); }
    p = p == null ? 5 : p;
    x0 = Math.max(2, x0 - p); y0 = Math.max(2, y0 - p); x1 = Math.min(VW - 2, x1 + p); y1 = Math.min(VH - 2, y1 + p);
    if (x1 - x0 < 4 || y1 - y0 < 4) return null;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  var meio = function (e) { if (!e) return null; var b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; };
  var mistura = function (a, b, u) { var o = {}; Object.keys(a).forEach(function (k) { o[k] = a[k] + (b[k] - a[k]) * u; }); return o; };

  // ---------- a câmera ----------
  var CAM0 = { s: K0, x: 0, y: 0 }, cam = CAM0;
  var noPalco = function (p) { return { x: cam.x + p.x * cam.s, y: cam.y + p.y * cam.s }; };
  function camDe(s) {
    if (!s || !s.perto) return CAM0;
    var e = s.camera ? s.camera() : s.foco ? s.foco() : s.alvo ? s.alvo() : null, r = ret(e, 0);
    if (!r) return s._camAlvo || CAM0;
    var k = K0 * s.perto, x = LW / 2 - (r.x + r.w / 2) * k, y = ALTO / 2 - (r.y + r.h / 2) * k;
    return { s: k, x: Math.max(LW - VW * k, Math.min(0, x)), y: Math.max(ALTO - VH * k, Math.min(0, y)) };
  }

  // ---------- a rolagem: o que vai ser clicado ou destacado entra na faixa do meio da tela ----------
  function rolador(el) {
    for (var p = el.parentElement; p && p !== D().body && p !== D().documentElement; p = p.parentElement) {
      var st = W().getComputedStyle(p); if (/(auto|scroll)/.test(st.overflowY) && p.scrollHeight > p.clientHeight + 4) return p;
    }
    return null;
  }
  /** Preso à janela (a barra do lado, o topo, o aviso): rolar a página não o move. */
  function preso(el) { for (var p = el; p && p !== D().body; p = p.parentElement) { var po = W().getComputedStyle(p).position; if (po === 'fixed' || po === 'sticky') return true; } return false; }
  function planeja(s) {
    if (s.rola) { var para0 = s.rola(); return para0 == null ? null : { r: null, de: W().scrollY, para: para0 }; }
    if (s.rolaX) { var x = s.rolaX(); return x && x[0] ? { r: x[0], lado: true, de: x[0].scrollLeft, para: x[1] } : null; }
    var el = s.alvo ? s.alvo() : s.foco ? s.foco() : null;
    if (!el || s.semRolar) return null;
    var todos = (Array.isArray(el) ? el : [el]).filter(Boolean), um = todos[0]; if (!um) return null;
    // o lugar de verdade, mesmo fora da tela (o `ret` corta no que está à vista)
    var y0 = 1e9, y1 = -1e9; todos.forEach(function (e) { var q = e.getBoundingClientRect(); y0 = Math.min(y0, q.top); y1 = Math.max(y1, q.bottom); });
    var b = { y: y0, h: y1 - y0 };
    var r = rolador(um), topo = 84, base = ALTO / K0 - 34;                    // a faixa da legenda cobre o pé da tela
    if (!r && preso(um)) return null;
    if (r) { var rr = r.getBoundingClientRect(); topo = Math.max(topo, rr.top + 10); base = Math.min(base, rr.bottom - 10); }
    if (b.y >= topo && b.y + b.h <= base) return null;
    var delta = b.h > base - topo ? b.y - topo : b.y + b.h / 2 - (topo + base) / 2;
    var de = r ? r.scrollTop : W().scrollY, max = r ? r.scrollHeight - r.clientHeight : D().documentElement.scrollHeight - VH;
    var para = Math.max(0, Math.min(max, de + delta));
    return Math.abs(para - de) < 4 ? null : { r: r, de: de, para: para };
  }
  function rolaAte(p, u) {
    var v = p.de + (p.para - p.de) * u;
    if (p.lado) p.r.scrollLeft = v; else if (p.r) p.r.scrollTop = v; else W().scrollTo({ top: v, behavior: 'instant' });
  }

  // ---------- os cliques de verdade ----------
  async function assenta(cond, quem) {
    // até 60 s de espera de verdade: com outras gravações na mesma máquina a API demora, e o tempo do vídeo não anda enquanto se espera
    for (var k = 0; k < 1200; k++) { await pausa(50); W().__passo(0); if (k >= 3 && (!cond || cond())) return; }
    FALHAS.push('não assentou: ' + quem);
  }
  function escreve(el, valor) {
    var proto = el.tagName === 'SELECT' ? W().HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? W().HTMLTextAreaElement.prototype : W().HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, valor);
    el.dispatchEvent(new (W().Event)(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    if (el.type === 'date') el.dispatchEvent(new (W().Event)('change', { bubbles: true }));
  }
  /** O ponteiro de verdade (o site arrasta por eventos de ponteiro e acha a vaga pelo ponto da tela). */
  function pont(onde, tipo, p) {
    onde.dispatchEvent(new (W().PointerEvent)(tipo, { bubbles: true, cancelable: true, button: 0, buttons: tipo === 'pointerup' ? 0 : 1, pointerType: 'mouse', pointerId: 1, isPrimary: true, clientX: p.x, clientY: p.y, view: W() }));
  }
  async function arrasta(s, t) {
    var ta = s.t0 + s.em, el, b;
    if (t >= ta && !s._pegou) {
      s._pegou = 1; el = s.alvo();
      if (!el) { FALHAS.push('sem alvo: ' + nomeDe(s)); s._soltou = 1; return; }
      s._a = meio(el); s._onde = s._a; s._b = s._a;
      if (!aVista(noPalco(s._a))) FALHAS.push('o arrastar começa escondido pela faixa ou fora do quadro: ' + nomeDe(s));
      s._r0 = W().scrollY; s._r1 = s.rolaAte ? s.rolaAte() : null;
      pont(el, 'pointerdown', s._a); pont(D(), 'pointermove', { x: s._a.x + 9, y: s._a.y + 3 });
      await pausa(80); W().__passo(0);
    }
    if (!s._pegou || s._soltou) return;
    var u = suav((t - ta) / s.leva);
    if (s._r1 != null) W().scrollTo({ top: s._r0 + (s._r1 - s._r0) * u, behavior: 'instant' });
    b = meio(s.ate()); if (b) s._b = b;
    s._onde = mistura(s._a, s._b, u); pont(D(), 'pointermove', s._onde);
    if (t >= ta + s.leva) {
      s._soltou = 1; s._onde = s._b; pont(D(), 'pointermove', s._b);
      await pausa(80); W().__passo(0);
      var sob = D().elementFromPoint(s._b.x, s._b.y), vaga = sob ? sob.closest('[data-alvo]') : null;
      if (!vaga) FALHAS.push('o arrastar não chegou numa vaga: ' + nomeDe(s));
      if (!aVista(noPalco(s._b))) FALHAS.push('o arrastar termina escondido pela faixa ou fora do quadro: ' + nomeDe(s));
      pont(D(), 'pointerup', s._b); await assenta(s.espera, nomeDe(s));
    }
  }
  var nomeDe = function (s) { return s.tipo + ' em ' + s.t0.toFixed(1) + ' s (' + (s.nome || String(s.alvo || '').slice(0, 90)) + ')'; };
  async function age(s, t) {
    if (!s._ini) {
      s._ini = 1;
      if (s.antes) { s.antes(); await assenta(s.esperaAntes, 'antes de ' + nomeDe(s)); }
      s._rol = planeja(s);
      s._de = { x: mouse.x, y: mouse.y };
    }
    if (s._rol && !s._rolFim) { var u = suav((t - s.t0) / .7); rolaAte(s._rol, u); if (u >= 1) s._rolFim = 1; }
    if (s.tipo === 'conta' && t >= s.t0 + s.em && !s._feito) { s._feito = 1; await trocaDeConta(s); }
    if (s.tipo === 'arrasta') return arrasta(s, t);
    // o mouse de verdade sobre o alvo (a legenda acende o item no mês inteiro; a coluna abre a dica do dia) e fora dele no fim do passo
    if (s.tipo === 'passa' && s.sobre) {
      var ep = s.alvo();
      if (ep && t >= s.t0 + s.em && !s._sobre) { s._sobre = 1; s._elSobre = ep; ep.dispatchEvent(new (W().MouseEvent)('mouseover', { bubbles: true, view: W() })); await pausa(60); W().__passo(0); if (s.espera) await assenta(s.espera, nomeDe(s)); }
      if (s._sobre === 1 && t >= s.t1 - .12) { s._sobre = 2; s._elSobre.dispatchEvent(new (W().MouseEvent)('mouseout', { bubbles: true, view: W() })); await pausa(40); W().__passo(0); }
      return;
    }
    if (!deClique(s)) return;
    var el;
    if (t >= s.t0 + s.em && !s._feito) {
      s._feito = 1; el = s.alvo();
      if (!el) { FALHAS.push('sem alvo: ' + nomeDe(s)); return; }
      if (!aVista(noPalco(meio(el)))) FALHAS.push('clique escondido pela faixa ou fora do quadro: ' + nomeDe(s));
      if (s.tipo === 'toca') { (s.faz || function (e) { e.click(); })(el); await assenta(s.espera, nomeDe(s)); }
      if (s.tipo === 'digita') { el.focus(); if (!s.deUmaVez) escreve(el, ''); await assenta(null, nomeDe(s)); }
      if (s.tipo === 'calendario') montaCalendario(s);
      if (s.tipo === 'escolhe') { s._opcoes = Array.from(el.options).map(function (o) { return o.textContent; }); s._antes = el.options[el.selectedIndex] ? el.options[el.selectedIndex].textContent : ''; montaLista(s); }
    }
    if (s.tipo === 'digita' && s._feito) {
      var n = s.deUmaVez ? (t >= s.t0 + s.em + .45 ? s.valor.length : 0) : Math.max(0, Math.min(s.valor.length, Math.floor((t - s.t0 - s.em - .35) / .17) + 1));
      if (n !== s._n) { s._n = n; el = s.alvo(); if (el && (n || !s.deUmaVez)) escreve(el, s.valor.slice(0, n)); await pausa(30); W().__passo(0); if (n === s.valor.length && s.espera) await assenta(s.espera, nomeDe(s)); }
    }
    if (s.tipo === 'calendario' && s._feito && t >= s.t0 + 2.5 && !s._escolhido) {
      s._escolhido = 1; var campo = D().querySelector('input[type="date"]');
      if (!campo) { FALHAS.push('sem o campo da data'); return; }
      escreve(campo, s.dia); campo.blur(); await assenta(s.espera, nomeDe(s));
    }
    if (s.tipo === 'escolhe' && s._feito && t >= s.t0 + 2.2 && !s._escolhido) {
      s._escolhido = 1; el = s.alvo();
      var op = Array.from(el.options).filter(function (o) { return o.textContent === s.opcao; })[0];
      if (!op) { FALHAS.push('sem a opção ' + s.opcao); return; }
      escreve(el, op.value); await assenta(s.espera, nomeDe(s));
    }
  }
  /** Sai a conta de agora e entra a de `s.email`, pela API; o site abre de novo em `s.abre`, com o relógio parado como no começo. */
  async function trocaDeConta(s) {
    var cab = { 'Content-Type': 'application/json' };
    await fetch('/api/auth/sign-out', { method: 'POST', headers: cab, body: '{}' });
    var r = await fetch('/api/auth/sign-in/email', { method: 'POST', headers: cab, body: JSON.stringify({ email: s.email, password: 'senha-do-video-123' }) });
    if (!r.ok) { FALHAS.push('a conta não entrou: ' + s.email); return; }
    lembra(await (await fetch('/api/eu')).json());
    site.src = s.abre;
    for (var i = 0; i < 600; i++) { await pausa(100); try { if (D() && !W().__arrumado && W().__congela && s.pronto()) break; } catch (e) { /* a página ainda está trocando */ } }
    if (i === 600) FALHAS.push('a tela não abriu para ' + s.email);
    await pausa(2200); arruma();
  }
  /** O site sem barra de rolagem, sem cursor de texto e sem contorno de foco, e o relógio dele parado: o tempo só anda com __passo. */
  function arruma() {
    var e = D().createElement('style'); e.textContent = 'html{scrollbar-width:none!important;scroll-behavior:auto!important}*{scrollbar-width:none!important;scroll-behavior:auto!important;caret-color:transparent!important}::-webkit-scrollbar{display:none!important}:focus-visible{outline:none!important}' +
      // o aviso que o site mostra no pé da tela ("Permuta nº 1/2027 registrada.") sobe para cima da faixa da legenda, que cobre os 132 px de baixo
      '[class*="bottom-4"][class*="left-1/2"][class*="fixed"]{bottom:' + Math.round(FAIXA / K0 + 16) + 'px!important}' +
      // o pé da página ganha a altura da faixa: a tela rola até o fim sem que o último pedaço fique atrás da legenda
      'body{padding-bottom:' + Math.round(FAIXA / K0 + 18) + 'px!important}' +
      // as janelas do meio da tela sobem a metade da altura da faixa, para o pé delas (o rodapé, o aviso da cota) não ficar atrás da legenda
      '[data-slot="dialog-content"]{top:calc(50% - ' + Math.round(FAIXA / K0 / 2) + 'px)!important}';
    D().head.appendChild(e);
    W().__congela(); W().__arrumado = 1;
  }
  /** O calendário do mês do dia de agora, como o navegador o abre: o dia marcado é o da tela; hoje vem com um contorno. */
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function montaCalendario(s) {
    var campo = D().querySelector('input[type="date"]'), agora = (campo && campo.value) || s.dia, p = agora.split('-').map(Number), hoje = new (W().Date)();
    var primeiro = new Date(p[0], p[1] - 1, 1).getDay(), dias = new Date(p[0], p[1], 0).getDate(), antes = new Date(p[0], p[1] - 1, 0).getDate(), h = '';
    for (var i = 0; i < 42; i++) {
      var d = i - primeiro + 1, fora = d < 1 || d > dias, n = d < 1 ? antes + d : d > dias ? d - dias : d;
      var ehHoje = !fora && hoje.getFullYear() === p[0] && hoje.getMonth() === p[1] - 1 && hoje.getDate() === d;
      h += '<i' + (fora ? ' class="fora"' : ' data-d="' + p[0] + '-' + String(p[1]).padStart(2, '0') + '-' + String(d).padStart(2, '0') + '"' + (ehHoje ? ' class="hoje"' : '')) + '>' + n + '</i>';
    }
    s._antes = agora;
    $('#calendario').innerHTML = '<p><b>' + MESES[p[1] - 1] + ' de ' + p[0] + '</b><span>▾</span><em>↑</em><em>↓</em></p><div class="sem"><i>D</i><i>S</i><i>T</i><i>Q</i><i>Q</i><i>S</i><i>S</i></div><div class="dias">' + h + '</div><p class="pe"><span>Limpar</span><span>Hoje</span></p>';
  }
  function montaLista(s) {
    $('#lista').innerHTML = s._opcoes.map(function (o) { return '<li data-o="' + o + '">' + o + '</li>'; }).join('');
  }

  // ---------- o quadro ----------
  var ultimo = 0, textoNaTela = null, mouse = { x: 1500, y: 700 }, mouseVisto = false;
  /** O que o navegador lembra de quem já usa o site: a 1ª SB como unidade de trabalho e o menu recolhido (sobra mais Grade na tela). */
  function lembra(eu) {
    localStorage.setItem('unidade-de-trabalho', eu.unidades.filter(function (u) { return u.sigla === '1ª SB'; })[0].id);
    localStorage.setItem('menu-lateral:' + eu.usuario.id, 'recolhido');
    localStorage.setItem('mes-de-trabalho', '2027-01');     // o mês em que o escalante está trabalhando
  }
  window.prepara = async function () {
    var eu = await (await fetch('/api/eu')).json();
    // o navegador da gravação guarda o que o site lembrou em gravações antigas (o mês, a escala, o dia): começa limpo, para as telas abrirem no mês de hoje
    localStorage.clear(); sessionStorage.clear();
    lembra(eu);
    // o vídeo começa já na tela Escala do mês, em janeiro de 2027, no dia 13, com a conta do escalante
    site.src = '/escala-do-mes?mes=2027-01&dia=2027-01-13';
    for (var i = 0; i < 600; i++) { await pausa(100); if (D() && D().querySelector('#dia-2027-01-13 [data-encaixe]')) break; }
    if (i === 600) FALHAS.push('a Escala do mês não abriu');
    await pausa(2200);
    await document.fonts.ready; arruma();
    return FALHAS;
  };
  window.quadro = async function (t) {
    var i, s = null, k = -1;
    for (i = 0; i < P.length && t >= P[i].t0; i++) { await age(P[i], t); if (t < P[i].t1) { s = P[i]; k = i; } }
    if (t > ultimo) W().__passo((t - ultimo) * 1000); ultimo = t;
    if (s && s.cada) s.cada(t - s.t0);                  // o passo que desenha algo seu a cada quadro (a folha do PDF que entra e sai)

    // a abertura, o site e o fecho
    var ab = $('#abertura'); ab.style.opacity = entre(t, -1, T0, .45);
    // a arte do tema: a segunda placa entra ao lado da primeira e ganha o selo cinza do acúmulo
    var p2 = ab.querySelector('.placas .dois'); if (p2) { p2.style.opacity = cl((t - 1.5) / .5); p2.style.transform = 'translateX(' + (1 - sai((t - 1.5) / .7)) * -60 + 'px)'; p2.querySelector('em').style.opacity = cl((t - 2.6) / .35); }
    // o selo do vídeo que detalha a forma, no alto da faixa
    var sl = $('#selos');
    if (s && s.selo) { if (sl.dataset.de !== s.selo) { sl.dataset.de = s.selo; sl.innerHTML = s.selo.split('|').map(function (x) { return '<span>Vídeo: ' + x + '</span>'; }).join(''); } sl.style.opacity = entre(t, s.z0, s.z1, .35); }
    else sl.style.opacity = 0;
    // o quadro do fim
    // o desenho do "o que é": fica enquanto os passos seguidos o pedem; `quadro` é o instante (no passo) em que a seta se desenha e a vaga é ocupada
    var qd = $('#quadro'), noQuadro = s && s.quadro != null;
    if (noQuadro) {
      var k0 = k; while (k0 > 0 && P[k0 - 1].quadro != null) k0--; var k1 = k; while (k1 < P.length - 1 && P[k1 + 1].quadro != null) k1++;
      qd.style.opacity = entre(t, P[k0].t0, P[k1].t1, .45);
      var tq = t - P[k0].t0, tr = qd.querySelector('.turno'), tra = qd.querySelector('.seta path'), ponta = qd.querySelector('.seta .ponta'), comp = tra.getTotalLength();
      tr.classList.toggle('liga', tq >= 2.2); tra.style.strokeDasharray = comp; tra.style.strokeDashoffset = comp * (1 - suav((tq - 2.6) / .9)); ponta.style.opacity = cl((tq - 3.4) / .2);
      tr.classList.toggle('feito', tq >= 4.1);
    } else qd.style.opacity = 0;
    var fimDosPassos = P[P.length - 1].t1;
    $('#fecho').style.opacity = cl((t - fimDosPassos - .3) / .5); $('#fecho img').style.transform = 'scale(' + (.92 + .08 * sai((t - fimDosPassos - .3) / 1.1)) + ')';
    $('#tela').style.opacity = 1; $('#faixa').style.opacity = 1;
    // o cartão da troca de conta: cobre o site antes de a conta mudar e sai quando a tela nova já está pronta
    var tr = $('#troca');
    if (s && s.tipo === 'conta') { if (tr.dataset.de !== s.email) { tr.dataset.de = s.email; tr.children[0].textContent = s.quem[0]; tr.children[1].textContent = s.quem[1]; tr.children[2].textContent = s.quem[2]; } tr.style.opacity = entre(t, s.t0, s.t1, .45); }
    else tr.style.opacity = 0;
    $('#progresso i').style.width = (t / DUR * 100) + '%';
    var cp = $('#capitulo');
    if (s) { cp.firstChild.textContent = s.cap.n + ' de ' + CAPS; cp.lastChild.textContent = s.cap.titulo; }

    // a câmera: vai da do passo anterior à deste em 0,9 s
    if (s) {
      s._camAlvo = camDe(s);
      var deCam = k > 0 && P[k - 1]._cam ? P[k - 1]._cam : CAM0;
      cam = s._cam = mistura(deCam, s._camAlvo, suav((t - s.t0) / .9));
    }
    site.style.transform = 'translate(' + cam.x + 'px,' + cam.y + 'px) scale(' + cam.s + ')';

    // o destaque
    var fo = $('#foco'), f = s && s.foco ? ret(s.foco(), s.margem) : null;
    if (s) s._ret = f || s._ret;
    if (f && !s._conferido && t >= s.t0 + Math.min(1.2, s.dur * .6)) { s._conferido = 1; if (!aVista(noPalco({ x: f.x + f.w / 2, y: f.y + f.h / 2 }))) FALHAS.push('destaque escondido pela faixa ou fora do quadro: ' + s.tipo + ' em ' + s.t0.toFixed(1) + ' s (' + (s.texto || '').slice(0, 50) + ')'); }
    if (f) {
      var ant = k > 0 && P[k - 1].foco && P[k - 1]._ret ? P[k - 1] : null, seg = k < P.length - 1 && P[k + 1].foco;
      if (ant && !s.semRolar && !s._rolFim && s._rol) ant = null;      // com a tela rolando, o destaque novo entra sem escorregar do antigo
      var r2 = ant ? mistura(ant._ret, f, suav((t - s.t0) / .35)) : f;
      var fp = Math.min(ant ? 1 : cl((t - s.t0) / .25), seg ? 1 : cl((s.t1 - t) / .25));
      var a0 = noPalco(r2);
      fo.style.left = (a0.x - 4) + 'px'; fo.style.top = (a0.y - 4) + 'px'; fo.style.width = (r2.w * cam.s + 8) + 'px'; fo.style.height = (r2.h * cam.s + 8) + 'px';
      fo.style.opacity = 1; fo.style.borderColor = 'rgba(255,255,255,' + fp + ')'; fo.style.boxShadow = '0 0 0 4000px rgba(20,14,18,' + .5 * fp + ')';
    } else fo.style.opacity = 0;

    // o mouse: fica onde parou; nos passos de clique vai até o alvo
    var cu = $('#cursor'), on = cu.children[0], ls = $('#lista'), dc = $('#dica');
    if (deMouse(s)) {
      mouseVisto = true;
      var m0 = meio(s.alvo()); if (m0 && s.desloca) m0 = { x: m0.x + s.desloca[0], y: m0.y + s.desloca[1] };
      var alvo = m0 ? noPalco(m0) : s._pt || mouse;
      var pt = mistura(s._de || mouse, alvo, suav((t - s.t0 - .05) / (s.em - .2)));
      var ta = s.t0 + s.em;
      if (s.tipo === 'escolhe' && s._feito) {
        var li = Array.from(ls.querySelectorAll('li')).filter(function (x) { return x.dataset.o === s.opcao; })[0];
        if (li && ls.style.opacity > 0) { var b = li.getBoundingClientRect(), al2 = { x: b.left + Math.min(b.width * .4, 90), y: b.top + b.height / 2 }; pt = mistura(alvo, al2, suav((t - s.t0 - 1.35) / .7)); if (t >= s.t0 + 2.2) ta = s.t0 + 2.2; }
      }
      if (s.tipo === 'calendario' && s._feito) {
        var cd = $('#calendario [data-d="' + s.dia + '"]');
        if (cd && $('#calendario').style.opacity > 0) { var bc = cd.getBoundingClientRect(), al3 = { x: bc.left + bc.width / 2, y: bc.top + bc.height / 2 }; pt = mistura(alvo, al3, suav((t - s.t0 - 1.5) / .75)); if (t >= s.t0 + 2.5) ta = s.t0 + 2.5; }
      }
      if (s.tipo === 'arrasta' && s._pegou) { pt = noPalco(s._onde); if (s._soltou) ta = s.t0 + s.em + s.leva; }
      s._pt = s.tipo === 'arrasta' && s._pegou ? pt : alvo; mouse = pt;
      var dt = t - ta, clica = deClique(s) || s.tipo === 'arrasta';
      on.style.opacity = clica && dt >= 0 && dt < .45 ? 1 - dt / .45 : 0; on.style.transform = 'scale(' + (dt >= 0 && dt < .45 ? .5 + dt / .45 * .9 : .5) + ')';
      cu.lastElementChild.style.transform = 'scale(' + (clica && dt >= -.08 && dt < .12 ? .86 : 1) + ')';
    } else { on.style.opacity = 0; }
    cu.style.left = mouse.x + 'px'; cu.style.top = mouse.y + 'px';
    cu.style.opacity = mouseVisto && !(s && (s.semMouse || s.tipo === 'conta')) ? entre(t, T0, fimDosPassos + .2, .3) : 0;

    // a lista de opções: logo abaixo do campo; sem espaço até a faixa da legenda, abre para cima, como o navegador faz
    if (s && s.tipo === 'escolhe' && s._feito) {
      var lo = entre(t, s.t0 + s.em + .08, s.t0 + 2.5, .14), cb = ret(s.alvo(), 0), c0 = cb ? noPalco(cb) : { x: 0, y: 0 }, alt = 30 * cam.s;
      var altura = ls.children.length * alt + 2, embaixo = c0.y + (cb ? cb.h : 0) * cam.s + 3;
      var topoDaLista = embaixo + altura <= ALTO - 10 ? embaixo : Math.max(4, Math.min(c0.y - altura - 3, ALTO - 10 - altura));
      ls.style.opacity = lo; ls.style.left = c0.x + 'px'; ls.style.top = topoDaLista + 'px'; ls.style.minWidth = ((cb ? cb.w : 200) * cam.s) + 'px';
      var marcada = t >= s.t0 + 2.2 ? s.opcao : t >= s.t0 + 1.7 ? s.opcao : s._antes;
      Array.from(ls.querySelectorAll('li')).forEach(function (x) { x.className = x.dataset.o === marcada ? 'sel' : ''; x.style.height = alt + 'px'; x.style.padding = '0 ' + 14 * cam.s + 'px'; x.style.fontSize = 15 * cam.s + 'px'; });
      // a opção que vai ser escolhida tem de aparecer: atrás da faixa da legenda ou fora do quadro, é falha da gravação
      if (!s._listaConferida && lo >= 1) {
        s._listaConferida = 1;
        var qual = Array.from(ls.children).map(function (x) { return x.dataset.o; }).indexOf(s.opcao), meioDaOpcao = topoDaLista + 1 + (qual + .5) * alt;
        if (qual < 0 || meioDaOpcao < 0 || meioDaOpcao > ALTO - 8) FALHAS.push('opção escondida pela faixa ou fora do quadro: ' + s.opcao + ' em ' + s.t0.toFixed(1) + ' s');
      }
    } else ls.style.opacity = 0;

    // o calendário do navegador: logo abaixo do botão da data
    var ca = $('#calendario');
    if (s && s.tipo === 'calendario' && s._feito) {
      var cbt = ret(s.alvo(), 0), c1 = cbt ? noPalco(cbt) : { x: 0, y: 0 };
      ca.style.opacity = entre(t, s.t0 + s.em + .08, s.t0 + 2.85, .14); ca.style.left = c1.x + 'px'; ca.style.top = (c1.y + (cbt ? cbt.h : 0) * cam.s + 4) + 'px'; ca.style.fontSize = 14 * cam.s + 'px';
      var marcado = t >= s.t0 + 2.5 ? s.dia : s._antes;
      Array.from(ca.querySelectorAll('.dias i')).forEach(function (x) { x.classList.toggle('sel', x.dataset.d === marcado); });
    } else ca.style.opacity = 0;

    // a dica do mouse parado
    if (s && s.tipo === 'passa') {
      var ea = s.alvo(), txt = s.dica ? s.dica() : ea ? ea.getAttribute('title') : '';
      if (!txt && !s._semDica) { s._semDica = 1; FALHAS.push('sem dica: ' + nomeDe(s)); }
      dc.textContent = txt || ''; dc.style.opacity = txt ? entre(t, s.t0 + s.em + .45, s.t1 - .1, .16) : 0;
      dc.style.fontSize = 13.5 * cam.s + 'px'; dc.style.padding = 4 * cam.s + 'px ' + 8 * cam.s + 'px';
      var largura = dc.offsetWidth;                         // perto da borda direita, a dica fica à esquerda do cursor, para não sair do quadro
      dc.style.left = (mouse.x + 16 + largura > LW - 12 ? Math.max(12, mouse.x - largura - 12) : mouse.x + 16) + 'px'; dc.style.top = (mouse.y + 40) + 'px';
    } else dc.style.opacity = 0;

    // a legenda
    var lg = $('#legenda'), tx = $('#texto');
    if (s && s.texto) {
      if (textoNaTela !== s.texto) {
        textoNaTela = s.texto; tx.textContent = s.texto;
        var n = s.texto.length, tam = n > 190 ? 36 : n > 150 ? 40 : n > 110 ? 44 : n > 60 ? 48 : 54;
        tx.style.fontSize = tam + 'px'; tx.style.lineHeight = Math.round(tam * 1.13) + 'px';
      }
      var v = entre(t, s.c0, s.c1, .22); lg.style.opacity = v; lg.style.transform = 'translateY(' + (1 - sai(v)) * 10 + 'px)';
    } else lg.style.opacity = 0;
    return FALHAS.length;
  };
})();
