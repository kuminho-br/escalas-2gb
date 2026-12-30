// Vídeo "Primeiro acesso (e Esqueci minha senha)": 1080×1920 (em pé, no tamanho do celular; o palco e a máquina são os do vídeo "Permuta pedida pelo próprio militar"), 30 quadros por segundo. await window.quadro(t) desenha o instante t (sempre para a frente: os toques no site acontecem de verdade).
// O roteiro (roteiro.js) é uma lista de passos em ordem: dizer (a legenda), tocar, digitar, escolher numa lista, esperar e trocar de conta (cada militar entra com a própria). O tempo de cada passo sai do tamanho do texto.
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
  // o site começa em (111, 494) no palco e está ampliado 2,2 vezes; a tela dele tem 390×640
  var OX = 111, OY = 494, K = 2.2, VW = 390, VH = 640;
  var FORA = { x: 965, y: 1985 };
  var FALHAS = window.FALHAS = [];

  // ---------- os passos ----------
  var P = [], capAtual = null, ultimoTexto = '';
  function novo(o) { o.cap = capAtual; if (o.texto == null) o.texto = ultimoTexto; else ultimoTexto = o.texto; P.push(o); return o; }
  var mais = function (base, o) { o = o || {}; Object.keys(o).forEach(function (k) { base[k] = o[k]; }); return base; };
  var R = {
    cap: function (titulo) { capAtual = { n: (capAtual ? capAtual.n : 0) + 1, titulo: titulo }; ultimoTexto = ''; },
    /** A legenda: o tempo vem do tamanho do texto (15 letras por segundo). `curto`: quando um toque vem logo depois e a leitura continua durante ele. */
    diz: function (texto, o) { var d = Math.max(3, texto.length / 14 + .9); if (o && o.curto) d = Math.max(2.2, d * .55); return novo(mais({ tipo: 'diz', texto: texto, dur: d }, o)); },
    toca: function (alvo, o) { return novo(mais({ tipo: 'toca', alvo: alvo, dur: 1.6, em: .85 }, o)); },
    /** `valor` pode ser uma função (o que só se conhece na hora da gravação: a senha provisória, o código do e-mail); nesse caso `letras` diz o tamanho, para o tempo do passo. `cada`: segundos por letra. */
    digita: function (alvo, valor, o) { var n = typeof valor === 'function' ? (o && o.letras) || 8 : valor.length, cada = (o && o.cada) || .2; return novo(mais({ tipo: 'digita', alvo: alvo, valor: valor, cada: cada, dur: 1.5 + n * cada + .5, em: .85 }, o)); },
    escolhe: function (alvo, opcao, o) { return novo(mais({ tipo: 'escolhe', alvo: alvo, opcao: opcao, dur: 3.5, em: .85 }, o)); },
    pausa: function (s, o) { return novo(mais({ tipo: 'pausa', dur: s }, o)); },
    /** Troca de conta (do vídeo "Permutas pela Grade geral"): um cartão cobre o celular, a conta de `email` entra de verdade e o site abre em `abre`; `pronto` diz quando a tela nova carregou.
        O cartão mostra `quem` = [linha de cima, nome, linha de baixo]. `bastidores(entra, chama)`: o que outra conta faz sem aparecer, antes de a nova entrar. */
    conta: function (email, o) { return novo(mais({ tipo: 'conta', email: email, dur: 4.8, em: .7 }, o)); },
    semLegenda: function () { ultimoTexto = ''; },
    // os lugares do site
    q: function (s) { return D().querySelector(s); },
    qq: function (s) { return Array.from(D().querySelectorAll(s)); },
    /** O menor elemento (entre os de `sel`) cujo texto é `txt`; com `dentro`, só dentro dele. */
    texto: function (txt, sel, dentro) {
      var base = dentro === undefined ? D() : dentro; if (!base) return null;
      return Array.from(base.querySelectorAll(sel || 'button,a')).filter(function (e) { return e.textContent.trim() === txt && e.getClientRects().length; })[0] || null;
    },
    /** O menor elemento que contém `txt`. */
    com: function (txt, sel, dentro) {
      var base = dentro === undefined ? D() : dentro; if (!base) return null;
      var l = Array.from(base.querySelectorAll(sel || '*')).filter(function (e) { return e.textContent.indexOf(txt) >= 0 && e.getClientRects().length; });
      return l.filter(function (e) { return !l.some(function (f) { return f !== e && e.contains(f); }); })[0] || null;
    },
    visivel: function (e) { return !!e && e.getClientRects().length > 0; },
    /** A tecla Esc: fecha a janelinha aberta (no celular, o toque fora dela faz o mesmo). */
    esc: function () { (D().activeElement || D().body).dispatchEvent(new (W().KeyboardEvent)('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); },
    W: W, D: D
  };
  window.montaRoteiro(R);
  var T0 = 4.8, FIM = 4.6, t = T0;
  P.forEach(function (s) { s.t0 = t; t += s.dur; s.t1 = t; });
  var DUR = Math.ceil((t + FIM) * 10) / 10, CAPS = capAtual ? capAtual.n : 0;
  // a legenda de cada passo vale do primeiro ao último passo seguido com o mesmo texto
  P.forEach(function (s, i) { s.c0 = i && P[i - 1].texto === s.texto ? P[i - 1].c0 : s.t0; });
  for (var i = P.length - 1; i >= 0; i--) P[i].c1 = i < P.length - 1 && P[i + 1].texto === P[i].texto ? P[i + 1].c1 : P[i].t1;
  var deToque = function (s) { return s && (s.tipo === 'toca' || s.tipo === 'digita' || s.tipo === 'escolhe'); };
  window.DURACAO = DUR;
  window.TOQUES = [].concat.apply([], P.filter(deToque).map(function (s) { return s.tipo === 'escolhe' ? [s.t0 + s.em, s.t0 + 2.2] : [s.t0 + s.em]; }));
  window.CAPITULOS = P.filter(function (s, i) { return !i || P[i - 1].cap !== s.cap; }).map(function (s) { return [Math.round(s.t0 * 10) / 10, s.cap.n + '. ' + s.cap.titulo]; });
  window.PASSOS = P.map(function (s) { return [Math.round(s.t0 * 100) / 100, s.tipo, (s.texto || '').slice(0, 60)]; });

  // ---------- do site para o palco ----------
  function ret(e, p) {
    if (!e) return null;
    var lista = Array.isArray(e) ? e.filter(Boolean) : [e]; if (!lista.length) return null;
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    lista.forEach(function (el) { var b = el.getBoundingClientRect(); x0 = Math.min(x0, b.left); y0 = Math.min(y0, b.top); x1 = Math.max(x1, b.right); y1 = Math.max(y1, b.bottom); });
    // dentro de uma janela com rolagem própria, só o pedaço à vista
    var rl = rolador(lista[0]); if (rl) { var rb = rl.getBoundingClientRect(); y0 = Math.max(y0, rb.top + 2); y1 = Math.min(y1, rb.bottom - 2); }
    p = p == null ? 6 : p;
    // o destaque nunca sai da tela do celular
    x0 = Math.max(2, x0 - p / K); y0 = Math.max(2, y0 - p / K); x1 = Math.min(VW - 2, x1 + p / K); y1 = Math.min(VH - 2, y1 + p / K);
    if (x1 - x0 < 4 || y1 - y0 < 4) return null;
    return { x: x0 * K, y: y0 * K, w: (x1 - x0) * K, h: (y1 - y0) * K };
  }
  var meio = function (e) { if (!e) return null; var b = e.getBoundingClientRect(); if (e.ownerDocument === document) return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; return { x: OX + (b.left + b.width / 2) * K, y: OY + (b.top + b.height / 2) * K }; };
  var mistura = function (a, b, u) { var o = {}; Object.keys(a).forEach(function (k) { o[k] = a[k] + (b[k] - a[k]) * u; }); return o; };

  // ---------- a rolagem: o que vai ser tocado ou destacado entra na faixa do meio da tela ----------
  function rolador(el) {
    for (var p = el.parentElement; p && p !== D().body && p !== D().documentElement; p = p.parentElement) {
      var st = W().getComputedStyle(p); if (/(auto|scroll)/.test(st.overflowY) && p.scrollHeight > p.clientHeight + 4) return p;
    }
    return null;
  }
  function planeja(s) {
    if (s.rola) { var para0 = s.rola(); return para0 == null ? null : { r: null, de: W().scrollY, para: para0 }; }
    if (s.rolaX) { var x = s.rolaX(); return x && x[0] ? { r: x[0], lado: true, de: x[0].scrollLeft, para: x[1] } : null; }
    var el = s.alvo ? s.alvo() : s.foco ? s.foco() : null; if (Array.isArray(el)) el = el.filter(Boolean)[0];
    if (!el || s.semRolar) return null;
    var b = el.getBoundingClientRect(), r = rolador(el), topo = 92, base = VH - 96;
    if (r) { var rr = r.getBoundingClientRect(); topo = Math.max(topo, rr.top + 10); base = Math.min(base, rr.bottom - 10); }
    if (b.top >= topo && b.bottom <= base) return null;
    var delta = b.height > base - topo ? b.top - topo : b.top + b.height / 2 - (topo + base) / 2;
    var de = r ? r.scrollTop : W().scrollY, max = r ? r.scrollHeight - r.clientHeight : D().documentElement.scrollHeight - VH;
    var para = Math.max(0, Math.min(max, de + delta));
    return Math.abs(para - de) < 4 ? null : { r: r, de: de, para: para };
  }
  function rolaAte(p, u) {
    var v = p.de + (p.para - p.de) * u;
    if (p.lado) p.r.scrollLeft = v; else if (p.r) p.r.scrollTop = v; else W().scrollTo({ top: v, behavior: 'instant' });
  }

  // ---------- os toques de verdade ----------
  async function assenta(cond, quem) {
    // Até 90 s de espera de verdade (com outras gravações na mesma máquina a API demora). O tempo do vídeo não anda enquanto se espera, com uma exceção:
    // a Minha escala segura o "Enviando…" por meio segundo do relógio dela antes de mostrar o resultado. Se a condição demora, o relógio do site anda até 1,5 s, aos poucos.
    var andou = 0;
    for (var k = 0; k < 1800; k++) {
      await pausa(50);
      var passo = cond && k >= 4 && andou < 1500 ? 50 : 0; W().__passo(passo); andou += passo;
      if (k >= 3 && (!cond || cond())) return;
    }
    FALHAS.push('não assentou: ' + quem);
  }
  function escreve(el, valor) {
    var proto = el.tagName === 'SELECT' ? W().HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? W().HTMLTextAreaElement.prototype : W().HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, valor);
    el.dispatchEvent(new (W().Event)(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  }
  var nomeDe = function (s) { return s.tipo + ' em ' + s.t0.toFixed(1) + ' s (' + (s.nome || String(s.alvo || '').slice(0, 70)) + ')'; };
  async function age(s, t) {
    if (!s._ini) {
      s._ini = 1;
      if (s.antes) { s.antes(); await assenta(s.esperaAntes, 'antes de ' + nomeDe(s)); }
      s._rol = planeja(s);
    }
    if (s._rol && !s._rolFim) { var u = suav((t - s.t0) / (s.rolaDur || .6)); rolaAte(s._rol, u); if (u >= 1) s._rolFim = 1; }
    if (s.tipo === 'conta' && t >= s.t0 + s.em && !s._feito) { s._feito = 1; await trocaDeConta(s); }
    if (!deToque(s)) return;
    var el;
    if (t >= s.t0 + s.em && !s._feito) {
      s._feito = 1; el = s.alvo();
      // `opcional`: o passo que só acontece se o alvo existir (um caminho que a tela pode ou não mostrar)
      if (!el) { if (!s.opcional) FALHAS.push('sem alvo: ' + nomeDe(s)); return; }
      // o toque tem de cair dentro da tela do celular
      var onde = el.getBoundingClientRect(), cy = onde.top + onde.height / 2;
      if (el.ownerDocument !== document && (cy < 0 || cy > VH || onde.left + onde.width / 2 < 0 || onde.left + onde.width / 2 > VW)) FALHAS.push('toque fora da tela do celular: ' + nomeDe(s));
      if (s.tipo === 'toca') { (s.faz || function (e) { e.click(); })(el); await assenta(s.espera, nomeDe(s)); }
      if (s.tipo === 'digita') { el.focus(); escreve(el, ''); await assenta(null, nomeDe(s)); }
      if (s.tipo === 'escolhe') { s._opcoes = Array.from(el.options).map(function (o) { return o.textContent; }); s._antes = el.options[el.selectedIndex] ? el.options[el.selectedIndex].textContent : ''; montaLista(s); }
    }
    if (s.tipo === 'digita' && s._feito) {
      if (s._valor == null) s._valor = String(typeof s.valor === 'function' ? s.valor() : s.valor);
      var n = Math.max(0, Math.min(s._valor.length, Math.floor((t - s.t0 - s.em - .35) / s.cada) + 1));
      if (n !== s._n) { s._n = n; el = s.alvo(); if (el) escreve(el, s._valor.slice(0, n)); await pausa(30); W().__passo(0); }
    }
    if (s.tipo === 'escolhe' && s._feito && t >= s.t0 + 2.2 && !s._escolhido) {
      s._escolhido = 1; el = s.alvo();
      var op = Array.from(el.options).filter(function (o) { return o.textContent === s.opcao; })[0];
      if (!op) { FALHAS.push('sem a opção ' + s.opcao); return; }
      escreve(el, op.value); await assenta(s.espera, nomeDe(s));
    }
  }
  // ---------- a troca de conta ----------
  var cab = { 'Content-Type': 'application/json' };
  async function entra(email, senha) {
    await fetch('/api/auth/sign-out', { method: 'POST', headers: cab, body: '{}' });
    if (!email) return true;                              // ninguém entra: o celular fica na tela de entrar
    return (await fetch('/api/auth/sign-in/email', { method: 'POST', headers: cab, body: JSON.stringify({ email: email, password: senha || 'senha-do-video-123' }) })).ok;
  }
  async function chama(metodo, caminho, corpo) {
    var r = await fetch(caminho, { method: metodo, headers: cab, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    if (!r.ok) throw new Error(metodo + ' ' + caminho + ': ' + r.status);
    return r.json().catch(function () { return null; });
  }
  /** Sai a conta de agora e entra a de `s.email`, pela API; o site abre de novo em `s.abre`, num celular que não lembra nada da conta anterior. */
  async function trocaDeConta(s) {
    try { if (s.bastidores) await s.bastidores(entra, chama); } catch (e) { FALHAS.push('bastidores da troca para ' + s.email + ': ' + e.message); }
    if (!(await entra(s.email, s.senha))) { FALHAS.push('a conta não entrou: ' + s.email); return; }
    localStorage.clear(); sessionStorage.clear();
    if (s.lembra) s.lembra(localStorage);
    W().location.replace(s.abre);
    for (var i = 0; i < 600; i++) { await pausa(100); try { if (D() && !W().__arrumado && W().__congela && s.pronto()) break; } catch (e) { /* a página ainda está trocando */ } }
    if (i === 600) FALHAS.push('a tela não abriu para ' + s.email);
    await pausa(1800); arruma();
  }
  /** O site sem barra de rolagem, sem cursor de texto e sem contorno de foco, e o relógio dele parado: o tempo só anda com __passo. */
  function arruma() {
    var e = D().createElement('style'); e.textContent = 'html{scrollbar-width:none!important;scroll-behavior:auto!important}*{scrollbar-width:none!important;scroll-behavior:auto!important;caret-color:transparent!important}::-webkit-scrollbar{display:none!important}:focus-visible{outline:none!important}'; D().head.appendChild(e);
    try { Object.defineProperty(W().navigator, 'clipboard', { configurable: true, value: { writeText: function () { return Promise.resolve(); } } }); } catch (x) { /* fica como está */ }
    // o endereço de onde o site está aberto (o da gravação) não vai para a tela: no lugar, o endereço genérico combinado com a UNIVERSIDADE
    var daqui = W().location.origin, limpa = function () {
      var w = D().createTreeWalker(D().body, 4), n; while ((n = w.nextNode())) if (n.nodeValue.indexOf(daqui) >= 0) n.nodeValue = n.nodeValue.split(daqui).join(ENDERECO);
    };
    new (W().MutationObserver)(limpa).observe(D().body, { childList: true, subtree: true, characterData: true }); limpa();
    W().__congela(); W().__arrumado = 1;
  }
  var ENDERECO = window.ENDERECO_DO_SITE = 'https://sistema.exemplo';
  function montaLista(s) {
    $('#lista ul').innerHTML = s._opcoes.map(function (o) { return '<li data-o="' + o + '">' + o + '</li>'; }).join('');
  }

  // ---------- o quadro ----------
  var ultimo = 0, textoNaTela = null;
  window.prepara = async function () {
    // o celular da gravação começa limpo: nada do que o site lembrou em gravações antigas
    localStorage.clear(); sessionStorage.clear();
    // o vídeo começa na tela inicial de quem é da Seção de Pessoal, em 12/01/2027 (o relógio do vídeo)
    site.src = '/';
    for (var i = 0; i < 600; i++) { await pausa(100); try { if (D() && D().querySelector('a[href="/peculio"]')) break; } catch (e) { /* carregando */ } }
    if (i === 600) FALHAS.push('a tela inicial não abriu');
    await pausa(1800);
    await document.fonts.ready; arruma();
    return FALHAS;
  };
  window.quadro = async function (t) {
    var i, s = null, k = -1;
    for (i = 0; i < P.length && t >= P[i].t0; i++) { await age(P[i], t); if (t < P[i].t1) { s = P[i]; k = i; } }
    if (t > ultimo && W().__passo) W().__passo((t - ultimo) * 1000); ultimo = t;

    // a abertura, o celular e o fecho
    $('#abertura').style.opacity = entre(t, -1, T0, .4);
    // a arte do tema: a tela de entrar em miniatura; o cartão dos campos sobe por cima da foto do quartel
    var arte = $('#abertura .arte'), ua = sai((t - .5) / .5);
    arte.style.opacity = ua; arte.style.transform = 'translateY(' + (1 - ua) * 30 + 'px)';
    arte.querySelector('.cartao').style.transform = 'translateY(' + (1 - sai((t - 1.3) / .8)) * 100 + '%)';
    // as ilustrações: ficam por cima do site enquanto os passos seguidos as pedem (`ilustra`: 'zap' ou 'correio'); `enche` põe o texto na primeira vez
    ['zap', 'correio'].forEach(function (qual) {
      var e = $('#' + qual), on = s && s.ilustra === qual;
      if (on) {
        var a = k; while (a > 0 && P[a - 1].ilustra === qual) a--; var b = k; while (b < P.length - 1 && P[b + 1].ilustra === qual) b++;
        if (e.dataset.de !== String(P[a].t0)) { e.dataset.de = String(P[a].t0); if (P[a].enche) P[a].enche(e); }
        e.style.opacity = entre(t, P[a].t0, P[b].t1, .35);
      } else e.style.opacity = 0;
    });
    // o cartão da troca de conta: cobre o celular antes de a conta mudar e sai quando a tela nova já está pronta
    var tr = $('#troca');
    if (s && s.tipo === 'conta') { if (tr.dataset.de !== s.email + s.t0) { tr.dataset.de = s.email + s.t0; tr.children[0].textContent = s.quem[0]; tr.children[1].textContent = s.quem[1]; tr.children[2].textContent = s.quem[2]; } tr.style.opacity = entre(t, s.t0, s.t1, .4); }
    else tr.style.opacity = 0;
    var fimDosPassos = P[P.length - 1].t1;
    $('#fecho').style.opacity = cl((t - fimDosPassos - .3) / .5); $('#fecho img').style.transform = 'scale(' + (.92 + .08 * sai((t - fimDosPassos - .3) / 1.1)) + ')';
    var op = entre(t, T0 - .5, fimDosPassos + .4, .45);
    $('#janela').style.opacity = op; $('#janela').style.transform = 'translateY(' + (1 - op) * 30 + 'px)';
    $('#progresso i').style.width = (t / DUR * 100) + '%';
    var cp = $('#capitulo');
    if (s) { cp.firstChild.textContent = s.cap.n + ' de ' + CAPS; cp.lastChild.textContent = s.cap.titulo; }
    cp.style.opacity = entre(t, T0 - .2, fimDosPassos + .2, .3);

    // o destaque
    var fo = $('#foco'), f = s && s.foco ? ret(s.foco(), s.margem) : null;
    if (s) s._ret = f || s._ret;
    if (f) {
      var ant = k > 0 && P[k - 1].foco && P[k - 1]._ret ? P[k - 1] : null, seg = k < P.length - 1 && P[k + 1].foco;
      if (ant && !s.semRolar && !s._rolFim && s._rol) ant = null;      // com a tela rolando, o destaque novo entra sem escorregar do antigo
      var r2 = ant ? mistura(ant._ret, f, suav((t - s.t0) / .35)) : f;
      var fp = Math.min(ant ? 1 : cl((t - s.t0) / .25), seg ? 1 : cl((s.t1 - t) / .25));
      fo.style.left = r2.x + 'px'; fo.style.top = r2.y + 'px'; fo.style.width = r2.w + 'px'; fo.style.height = r2.h + 'px';
      fo.style.opacity = 1; fo.style.borderColor = 'rgba(255,255,255,' + fp + ')'; fo.style.boxShadow = '0 0 0 4000px rgba(20,14,18,' + .5 * fp + ')';
    } else fo.style.opacity = 0;

    // o dedo
    var dd = $('#dedo'), on = dd.children[0], an = dd.children[1];
    if (deToque(s)) {
      var antes = k > 0 && deToque(P[k - 1]) ? P[k - 1] : null, depois = k < P.length - 1 && deToque(P[k + 1]);
      var alvo = meio(s.alvo()) || s._pt || FORA;
      var de = antes && antes._pt ? antes._pt : FORA, pt = mistura(de, alvo, suav((t - s.t0 - .05) / (s.em - .2)));
      var ta = s.t0 + s.em;
      if (s.tipo === 'escolhe' && s._feito) {
        var li = Array.from(document.querySelectorAll('#lista li')).filter(function (x) { return x.dataset.o === s.opcao; })[0];
        if (li) { var b = li.getBoundingClientRect(), al2 = { x: b.left + b.width * .42, y: b.top + b.height / 2 }; pt = mistura(alvo, al2, suav((t - s.t0 - 1.35) / .7)); if (t >= s.t0 + 2.2) ta = s.t0 + 2.2; alvo = t >= s.t0 + 1.35 ? al2 : alvo; }
      }
      s._pt = alvo;
      dd.style.left = pt.x + 'px'; dd.style.top = pt.y + 'px';
      dd.style.opacity = Math.min(antes ? 1 : cl((t - s.t0) / .2), depois ? 1 : cl((s.t1 - t) / .25));
      var dt = t - ta;
      on.style.opacity = dt >= 0 && dt < .45 ? 1 - dt / .45 : 0; on.style.transform = 'scale(' + (dt >= 0 && dt < .45 ? 1 + dt / .45 * 1.2 : 1) + ')';
      an.style.transform = 'scale(' + (dt >= -.1 && dt < .14 ? .8 : 1) + ')';
    } else dd.style.opacity = 0;

    // a lista do aparelho
    var ls = $('#lista');
    if (s && s.tipo === 'escolhe' && s._feito) {
      var lo = entre(t, s.t0 + s.em + .1, s.t0 + 2.75, .22);
      ls.style.opacity = lo; ls.style.background = 'rgba(18,22,28,' + .5 * lo + ')';
      ls.querySelector('ul').style.transform = 'translateY(' + (1 - sai(lo)) * 80 + 'px)';
      var marcada = t >= s.t0 + 2.2 ? s.opcao : s._antes;
      Array.from(ls.querySelectorAll('li')).forEach(function (x) { x.className = x.dataset.o === marcada ? 'sel' : ''; });
    } else ls.style.opacity = 0;

    // a legenda
    var lg = $('#legenda'), tx = $('#texto');
    if (s && s.texto) {
      if (textoNaTela !== s.texto) {
        textoNaTela = s.texto; tx.textContent = s.texto;
        var n = s.texto.length, tam = n > 150 ? 52 : n > 115 ? 58 : n > 80 ? 64 : n > 50 ? 72 : 80;
        tx.style.fontSize = tam + 'px'; tx.style.lineHeight = Math.round(tam * 1.1) + 'px';
      }
      var v = entre(t, s.c0, s.c1, .22); lg.style.opacity = v; lg.style.transform = 'translateY(' + (1 - sai(v)) * 14 + 'px)';
    } else lg.style.opacity = 0;
    return FALHAS.length;
  };
})();
