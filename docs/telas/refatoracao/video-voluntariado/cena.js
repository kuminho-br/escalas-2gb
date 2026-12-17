// Vídeo do voluntariado: 60 s, 1080×1920, 30 quadros por segundo. await window.quadro(t) desenha o instante t (sempre para a frente: os toques no site acontecem de verdade).
// ?cinza=b na página troca a legenda do bloco cinza (ver roteiro.md).
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var site = $('#site');
  var W = function () { return site.contentWindow; }, D = function () { return site.contentDocument; };
  var CAD = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  var cl = function (x) { return Math.max(0, Math.min(1, x)); };
  var suav = function (x) { x = cl(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var sai = function (x) { x = cl(x); return 1 - Math.pow(1 - x, 3); };
  var entre = function (t, a, b, f) { return Math.min(cl((t - a) / f), cl((b - t) / f)); };
  var dias = function (n) { return '2026-12-' + (n < 10 ? '0' : '') + n; };

  // ---------- os textos ----------
  var DUR = 60;
  var CINZA = /cinza=b/.test(location.search) ? 'Cinza: você já está de serviço nesse horário. Não dá para marcar.' : 'Cinza: você foi escalado e a escala já foi publicada.';
  var CUES = [
    [3.6, 8.2, 'Na tela inicial, abra o Meu voluntariado.'],
    [8.4, 12.0, 'Cada dia é uma linha. Toque num bloco para marcar o horário.'],
    [12.0, 15.2, 'Toque no número para marcar o dia inteiro.'],
    [15.4, 18.8, 'Os horários dos serviços dividem o dia em blocos.'],
    [18.8, 22.4, 'Quando dois serviços se cruzam, o bloco se divide em dois.'],
    [22.6, 27.0, 'Sempre aberto: não existe período de abertura nem de encerramento.'],
    [27.0, 31.9, 'Vale de hoje até o último dia do mês que vem. Virou o mês, abre mais um.'],
    [32.1, 36.6, 'O mês atual também pode mudar, menos onde você já está escalado.'],
    [36.6, 43.8, 'Cadeado: o escalante já te colocou num serviço, mesmo sem a escala publicada. Para tirar a marca, fale com ele.', 'trav'],
    [43.8, 47.6, CINZA, 'ocup'],
    [47.6, 50.3, 'Mais claro: o dia já passou e não muda.', 'passado'],
    [50.3, 52.6, 'A faixa vinho marca o dia de hoje.', 'hoje'],
    [52.6, 57.0, 'Marcou? Toque em Salvar. Sem salvar, nada vale.']
  ];
  // ---------- os lugares no site ----------
  var q = function (s) { return D().querySelector(s); };
  var linha = function (n) { return q('[data-linha-do-dia="' + dias(n) + '"]'); };
  var bl = function (n, k) { var l = linha(n); return l && l.querySelectorAll('[data-estado]')[k]; };
  var num = function (n) { return q('button[data-dia="' + dias(n) + '"]'); };
  var carta = function () { return q('[data-carta="meu-voluntariado"]'); };
  var botao = function (txt) { return Array.from(D().querySelectorAll('button')).filter(function (b) { return b.textContent.trim() === txt; })[0]; };
  var salvo = function () { return Array.from(D().querySelectorAll('p[role="status"]')).filter(function (p) { return /salvo/.test(p.textContent); })[0]; };
  var barra = function () { return q('[data-barra-de-salvar]'); };
  // do site para o palco: o celular começa em (111, 494) e o site está ampliado 2,2 vezes
  function R(e, p) { if (!e) return null; var b = e.getBoundingClientRect(); p = p || 0; return { x: 111 + b.left * 2.2 - p, y: 494 + b.top * 2.2 - p, w: b.width * 2.2 + 2 * p, h: b.height * 2.2 + 2 * p }; }
  function junta(a, b) { if (!a || !b) return a || b; var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x: x, y: y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; }
  var meio = function (e) { var r = R(e); return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };
  var rola = function (n, sobra) { var l = linha(n); return l ? l.getBoundingClientRect().top + W().scrollY - (sobra || 70) : 0; };

  // ---------- os toques de verdade ----------
  var TOQUES = [
    [7.1, function () { var a = carta().querySelector('a'); a.click(); }],
    [10.2, function () { bl(18, 1).click(); }],
    [13.5, function () { num(19).click(); }],
    [34.4, function () { bl(23, 1).click(); }],
    [39.8, function () { bl(20, 2).click(); }],
    [45.7, function () { bl(21, 1).click(); }],
    [54.7, function () { botao('Salvar').click(); }]
  ];
  // sem dedo na tela: marca e desmarca um dia fora de vista, só para o recado do bloco cinza sair da barra antes do "Salvar"
  var CALADO = 48.0;
  var feitos = {};

  // ---------- a câmera, o destaque, o dedo e a rolagem ----------
  var REPOUSO = { x: 540, y: 1198, z: 1, X: 540, Y: 1198 };
  var perto = function (f, z, Y) { return function () { var m = f(); return m ? { x: m.x, y: m.y, z: z, X: 540, Y: Y || 1130 } : REPOUSO; }; };
  var parado = function () { return REPOUSO; };
  var centroDaLinha = function (n) { return function () { var r = R(linha(n)); return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }; };
  var CAMERA = [
    [0, parado], [8.6, parado], [9.6, perto(centroDaLinha(18), 1.28, 1060)], [11.8, perto(centroDaLinha(18), 1.28, 1060)], [12.8, perto(centroDaLinha(19), 1.28, 1100)], [15.0, perto(centroDaLinha(19), 1.28, 1100)],
    [15.4, parado], [32.6, parado], [33.6, perto(centroDaLinha(23), 1.28, 1100)], [36.2, perto(centroDaLinha(23), 1.28, 1100)], [37.3, perto(centroDaLinha(20), 1.28, 1060)], [43.5, perto(centroDaLinha(20), 1.28, 1060)],
    [44.4, perto(centroDaLinha(21), 1.28, 1080)], [47.3, perto(centroDaLinha(21), 1.28, 1080)], [48.2, perto(centroDaLinha(16), 1.28, 1080)], [50.1, perto(centroDaLinha(16), 1.28, 1080)], [50.9, perto(centroDaLinha(17), 1.28, 1080)], [52.4, perto(centroDaLinha(17), 1.28, 1080)], [53.3, parado], [60, parado]
  ];
  var fixo = function (t1, t2, f) { return [[t1, f], [t2, f]]; };
  var blocos = function (n, a, b) { return function () { return junta(R(bl(n, a), 12), R(bl(n, b), 12)); }; };
  var FOCO = [].concat(
    fixo(9.2, 11.9, blocos(18, 0, 3)), fixo(12.6, 15.0, function () { return R(linha(19), 8); }), fixo(33.2, 36.4, function () { return R(linha(23), 8); }), fixo(37.3, 43.5, blocos(20, 2, 3)), fixo(44.4, 47.3, blocos(21, 1, 3)),
    fixo(48.1, 50.1, function () { return junta(R(linha(15), 8), R(linha(16), 8)); }), fixo(50.8, 52.4, function () { return R(linha(17), 8); }), fixo(53.3, 54.9, function () { return R(barra(), 6); }), fixo(55.4, 57.4, function () { return junta(R(barra(), 6), R(salvo(), 10)); }));
  var FOCO_ON = [[9.0, 15.2], [33.0, 52.6], [53.2, 58]];
  var fora = function () { return { x: 900, y: 1990 }; };
  var DEDO = [
    [5.6, fora], [6.8, function () { return meio(carta()); }], [7.5, function () { return meio(carta()) || { x: 540, y: 1100 }; }],
    [9.0, fora], [10.0, function () { return meio(bl(18, 1)); }], [10.7, function () { return meio(bl(18, 1)); }], [13.3, function () { return meio(num(19)); }], [14.0, function () { return meio(num(19)); }], [15.0, fora],
    [33.2, fora], [34.2, function () { return meio(bl(23, 1)); }], [34.9, function () { return meio(bl(23, 1)); }], [35.8, fora],
    [38.6, fora], [39.6, function () { return meio(bl(20, 2)); }], [40.2, function () { return meio(bl(20, 2)); }], [41.2, fora],
    [44.6, fora], [45.5, function () { return meio(bl(21, 1)); }], [46.1, function () { return meio(bl(21, 1)); }], [46.9, fora],
    [53.5, fora], [54.5, function () { return meio(botao('Salvar')); }], [55.1, function () { return meio(botao('Salvar')); }], [56.0, fora]
  ];
  var DEDO_ON = [[5.8, 7.6], [9.1, 15.0], [33.3, 35.8], [38.7, 41.2], [44.7, 46.9], [53.6, 56.0]];
  var paraCarta = function () { var c = carta(); return c ? c.getBoundingClientRect().top + W().scrollY - 150 : 0; };
  var fim = function () { return D().documentElement.scrollHeight - 640; };
  var ROLA = [
    [0, function () { return 0; }], [4.4, function () { return 0; }], [5.8, paraCarta], [7.3, paraCarta],
    [7.35, function () { return 0; }], [8.3, function () { return 0; }], [9.2, function () { return rola(16); }], [15.6, function () { return rola(16); }],
    [31.0, function () { return rola(20); }], [36.2, function () { return rola(20); }], [37.2, function () { return rola(17); }], [47.4, function () { return rola(17); }], [48.2, function () { return rola(14); }], [52.4, function () { return rola(14); }], [53.4, fim], [60, fim]
  ];
  function valor(t, l) {
    if (t <= l[0][0]) return l[0][1]();
    for (var i = 0; i < l.length - 1; i++) if (t <= l[i + 1][0]) {
      var a = l[i][1](), b = l[i + 1][1](), u = suav((t - l[i][0]) / (l[i + 1][0] - l[i][0]));
      if (a == null || b == null) return a == null ? b : a;
      if (typeof a === 'number') return a + (b - a) * u;
      var o = {}; Object.keys(a).forEach(function (k) { o[k] = a[k] + (b[k] - a[k]) * u; }); return o;
    }
    return l[l.length - 1][1]();
  }
  var algum = function (t, l, f) { return Math.max.apply(null, l.map(function (x) { return entre(t, x[0], x[1], f); })); };

  // ---------- a cena dos blocos ----------
  var X = function (h) { return 88 + h / 24 * 904; }, HORA = function (h) { h %= 24; return (h < 10 ? '0' : '') + h + 'h'; };
  var novo = function (pai, cls, html, css) { var e = document.createElement('div'); e.className = cls; e.innerHTML = html || ''; Object.assign(e.style, css || {}); $(pai).appendChild(e); return e; };
  var caixa = function (a, b, y, g) { return { left: X(a) + g + 'px', width: X(b) - X(a) - 2 * g + 'px', top: y + 'px' }; };
  var B = {
    l1: novo('#blocos', 'rot', 'Horários dos serviços', { top: '660px' }),
    s: [[0, 8, '#F0D9D9'], [8, 16, '#F6E2B8'], [16, 24, '#CFE0F5']].map(function (s) { return novo('#blocos', 'serv', HORA(s[0]) + ' às ' + HORA(s[1]), Object.assign(caixa(s[0], s[1], 734, 4), { background: s[2] })); }),
    s4: [[0, 8, '20h às 08h'], [20, 24, '20h às…']].map(function (s) { return novo('#blocos', 'serv', s[2], Object.assign(caixa(s[0], s[1], 862, 4), { background: '#CFE8DA', fontSize: s[0] ? '36px' : '42px' })); }),
    l2: novo('#blocos', 'rot', 'Blocos do dia', { top: '1078px' }),
    c: [8, 16, 20].map(function (h) { return novo('#blocos', 'corte', '', { left: X(h) + 'px', top: '716px' }); }),
    b: [[0, 8], [8, 16], [16, 24], [20, 24]].map(function (b) { return novo('#blocos', 'bloco', HORA(b[0]) + ' às ' + HORA(b[1]), caixa(b[0], b[1], 1152, 7)); })
  };
  function cenaDosBlocos(t) {
    var p = function (a, d) { return sai((t - a) / (d || .5)); };
    B.l1.style.opacity = p(15.4);
    B.s.forEach(function (e, i) { e.style.opacity = p(15.6 + i * .15); e.style.transform = 'translateY(' + (1 - p(15.6 + i * .15)) * -24 + 'px)'; });
    B.c.forEach(function (e, i) { e.style.height = suav((t - (i < 2 ? 16.4 + i * .15 : 19.9)) / .6) * 664 + 'px'; });
    B.l2.style.opacity = p(16.8);
    var s = suav((t - 20.5) / .55);
    B.b.forEach(function (e, i) {
      var v = i < 3 ? p(16.9 + i * .15) : s; e.style.opacity = i < 3 ? v : cl(s * 2);
      if (i === 2) { e.style.width = X(24 - 4 * s) - X(16) - 14 + 'px'; e.textContent = s > .5 ? '16h–20h' : '16h às 00h'; e.style.fontSize = s > .5 ? '34px' : '48px'; e.style.background = s > 0 && t < 21.6 ? '#FFE3B8' : '#fff'; }
      if (i === 3) { e.textContent = '20h–00h'; e.style.fontSize = '34px'; e.style.background = t < 21.6 ? '#FFE3B8' : '#fff'; }
    });
    B.s4.forEach(function (e) { e.style.opacity = p(18.9); e.style.transform = 'translateY(' + (1 - p(18.9)) * -24 + 'px)'; });
  }

  // ---------- a cena "sempre aberto": o dia de hoje anda, e o fim da faixa pula quando o mês vira ----------
  var MESES = [['dezembro', 31], ['janeiro', 31], ['fevereiro', 28]], CEL = [];
  MESES.forEach(function (m, i) {
    var y = 600 + i * 236; novo('#aberto', 'mes-nome', m[0], { top: y + 'px' });
    for (var d = 1; d <= m[1]; d++) { var c = (d - 1) % 16, l = Math.floor((d - 1) / 16); CEL.push({ m: i, d: d, x: 88 + c * 56.9, y: y + 62 + l * 66, e: novo('#aberto', 'cel', String(d), { left: 88 + c * 56.9 + 'px', top: y + 62 + l * 66 + 'px' }) }); }
  });
  var marca = novo('#aberto', '', ''); marca.id = 'marca-hoje';
  var fh = novo('#aberto', '', ''); fh.id = 'frase-hoje'; fh.style.top = '1360px';
  var fa = novo('#aberto', '', ''); fa.id = 'frase-ate'; fa.style.top = '1446px';
  function cenaDoAberto(t) {
    // 17/12 parado até 27,6; depois um dia a cada passo, até 5/1; a virada do mês (o índice 31) acende fevereiro em cascata
    var anda = 16 + 20 * suav((t - 27.8) / 3.0), hoje = Math.min(36, Math.round(anda)), virou = null;
    for (var u = 27.8; u < 31; u += .02) if (16 + 20 * suav((u - 27.8) / 3.0) >= 30.5) { virou = u; break; }
    CEL.forEach(function (c, i) {
      var ab = i < 62 ? (i >= hoje ? cl((t - 22.5 - (i - 16) * .018) / .3) : 0) : cl((t - virou - (i - 62) * .014) / .25);
      c.e.style.setProperty('--ab', ab); c.e.classList.toggle('ab', ab > .5);
    });
    var c0 = CEL[Math.floor(Math.min(36, anda))], c1 = CEL[Math.min(36, Math.ceil(anda))], fr = anda - Math.floor(anda), alvo = c0.y === c1.y ? { x: c0.x + (c1.x - c0.x) * fr, y: c0.y } : (fr < .5 ? c0 : c1);
    marca.style.left = alvo.x - 8 + 'px'; marca.style.top = alvo.y - 8 + 'px'; marca.style.opacity = cl((t - 22.5) / .3);
    var h = CEL[hoje];
    fh.innerHTML = 'Hoje, <b>' + (h.d === 1 ? '1º' : h.d) + ' de ' + MESES[h.m][0] + '</b>'; fa.innerHTML = 'aberto até <b>' + (h.m === 0 ? '31 de janeiro' : '28 de fevereiro') + '</b>';
    var pulo = h.m ? 1 + .05 * Math.sin(cl((t - virou) / .4) * Math.PI) : 1; fa.style.transform = 'scale(' + pulo + ')'; fa.style.transformOrigin = '0 50%';
    fh.style.opacity = fa.style.opacity = cl((t - 23.0) / .4);
  }

  // ---------- o quadro ----------
  var pausa = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var ultimo = 0;
  window.TOQUES = TOQUES.map(function (x) { return x[0]; }); window.DURACAO = DUR;
  window.prepara = async function () {
    localStorage.setItem('voluntariado.guia', 'fechado'); localStorage.setItem('escalas2gb.tema', 'claro');
    site.src = '/';
    for (var i = 0; i < 100; i++) { await pausa(100); if (D() && carta() && carta().querySelector('a')) break; }
    await pausa(1500);
    var e = D().createElement('style'); e.textContent = 'html{scrollbar-width:none!important;scroll-behavior:auto!important}::-webkit-scrollbar{display:none!important}[data-carta="quiz"],[data-carta="laboratorio"],[data-carta="retornos"]{display:none!important}*{caret-color:transparent!important}:focus-visible{outline:none!important}'; D().head.appendChild(e);
    await document.fonts.ready; W().__congela();
  };
  window.quadro = async function (t) {
    for (var i = 0; i < TOQUES.length; i++) if (t >= TOQUES[i][0] && !feitos[i]) {
      feitos[i] = 1; TOQUES[i][1]();
      if (i === 0) for (var k = 0; k < 100 && !linha(18); k++) { await pausa(50); W().__passo(0); }   // o site abre a tela do voluntariado
      else await pausa(250);
    }
    if (t >= CALADO && !feitos.calado) { feitos.calado = 1; num(27).click(); await pausa(120); num(27).click(); await pausa(120); }
    if (t > ultimo) W().__passo((t - ultimo) * 1000); ultimo = t;
    $('#abertura').style.opacity = entre(t, -1, 3.6, .4);
    Array.from($('#ab-barra').children).forEach(function (e, j) { e.style.setProperty('--v', sai((t - .35 - j * .45) / .5)); });
    $('#fecho').style.opacity = cl((t - 57.0) / .5); $('#fecho img').style.transform = 'scale(' + (.92 + .08 * sai((t - 57.0) / 1.1)) + ')';
    var op = algum(t, [[3.5, 15.4], [31.9, 57.2]], .4), bo = entre(t, 15.2, 22.5, .35), ao = entre(t, 22.4, 32.0, .35);
    $('#janela').style.opacity = op; $('#blocos').style.opacity = bo; $('#aberto').style.opacity = ao;
    if (bo > 0) cenaDosBlocos(t); if (ao > 0) cenaDoAberto(t);
    if (op > 0) {
      W().scrollTo({ top: valor(t, ROLA), behavior: 'instant' });
      var c = valor(t, CAMERA); $('#camera').style.transform = 'translate(' + (c.X - c.x * c.z) + 'px,' + (c.Y - c.y * c.z + (1 - op) * 30) + 'px) scale(' + c.z + ')';
      var fo = $('#foco'), fp = algum(t, FOCO_ON, .3), fr = fp > 0 && valor(t, FOCO);
      if (fr) { Object.assign(fo.style, { left: fr.x - 111 + 'px', top: fr.y - 494 + 'px', width: fr.w + 'px', height: fr.h + 'px', opacity: 1, borderColor: 'rgba(255,255,255,' + fp + ')', boxShadow: '0 0 0 4000px rgba(20,14,18,' + .56 * fp + ')' }); } else fo.style.opacity = 0;
      var dd = $('#dedo'), dp = algum(t, DEDO_ON, .25), pt = dp > 0 && valor(t, DEDO);
      if (pt) { dd.style.left = pt.x + 'px'; dd.style.top = pt.y + 'px'; } dd.style.opacity = pt ? dp : 0;
      var tq = window.TOQUES.filter(function (x) { return t >= x - .12 && t < x + .45; })[0], on = dd.children[0], an = dd.children[1];
      on.style.opacity = tq && t >= tq ? (1 - (t - tq) / .45) : 0; on.style.transform = 'scale(' + (tq && t >= tq ? 1 + (t - tq) / .45 * 1.2 : 1) + ')'; an.style.transform = 'scale(' + (tq && t < tq + .14 ? .8 : 1) + ')';
    }
    var cue = CUES.filter(function (x) { return t >= x[0] && t < x[1]; })[0], lg = $('#legenda');
    if (cue) {
      if ($('#texto').textContent !== cue[2]) { $('#texto').textContent = cue[2]; var n = cue[2].length, tam = n > 90 ? 62 : n > 58 ? 70 : 78; $('#texto').style.fontSize = tam + 'px'; $('#texto').style.lineHeight = Math.round(tam * 1.09) + 'px'; $('#amostra').className = cue[3] ? 'on ' + cue[3] : ''; $('#amostra').innerHTML = cue[3] === 'trav' ? CAD : ''; }
      var v = entre(t, cue[0], cue[1], .22); lg.style.opacity = v; lg.style.transform = 'translateY(' + (1 - sai(v)) * 16 + 'px)';
    } else lg.style.opacity = 0;
    return true;
  };
})();
