// Vídeo do voluntariado (16/12/2026): 60 s, 1080×1920, 30 quadros por segundo.
// Tudo é função do tempo: window.quadro(t) desenha o quadro de t segundos. Nomes e matrículas não aparecem; os serviços são fictícios.
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var ic = function (d) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; };
  var I = {
    cad: ic('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    rel: ic('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    esq: ic('<path d="m15 18-6-6 6-6"/>'), dir: ic('<path d="m9 18 6-6-6-6"/>'),
    cal: ic('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>'),
    seta: ic('<path d="M7 17 17 7M9 7h8v8"/>'),
    mao: ic('<path d="M7 11V6a1.5 1.5 0 0 1 3 0v5M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V6a1.5 1.5 0 0 1 3 0v5M16 9a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-3l-2-3.5a1.5 1.5 0 0 1 2.5-1.5L7 14"/>'),
    gente: ic('<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 14a5.5 5.5 0 0 1 3 5"/>'),
    troca: ic('<path d="M4 8h14l-3-3M20 16H6l3 3"/>'),
    voto: ic('<path d="M4 12l5 5L20 6"/>'),
    fica: ic('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>')
  };
  var SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var BL = [[0, 8], [8, 16], [16, 20], [20, 24]];                   // os blocos do dia: os cortes dos horários dos serviços
  var HOJE = 16;                                                    // 16/12/2026
  var MESES = { dez: { nome: 'dezembro de 2026', curto: 'dezembro', n: 31, w1: 2, ant: null, prox: 'jan' }, jan: { nome: 'janeiro de 2027', curto: 'janeiro', n: 31, w1: 5, ant: 'dez', prox: null } };
  var PJ = 'var(--jes)', PR = 'var(--pronto)';
  var SERV = { dez: {}, jan: {} };
  [2, 3].forEach(function (k) { SERV.dez[18] = SERV.dez[18] || {}; SERV.dez[18][k] = { cor: PJ, txt: 'PJES 16h–00h', vol: true }; });
  [1, 2, 3].forEach(function (k) { SERV.dez[19] = SERV.dez[19] || {}; SERV.dez[19][k] = { cor: PR, txt: 'Pronto 08h–08h', vol: false }; });
  SERV.dez[20] = { 0: { cor: PR, txt: 'Pronto até 08h', vol: false } };
  var ROT = { dez: { 18: [{ cor: PJ, txt: 'PJES 16h–00h' }], 19: [{ cor: PR, txt: 'Pronto 08h–08h' }], 20: [{ cor: PR, txt: 'Pronto até 08h' }] }, jan: {} };
  var M = { dez: { 14: [0, 1, 1, 0], 15: [1, 1, 0, 0], 18: [0, 1, 1, 1], 22: [0, 1, 0, 0], 24: [1, 1, 1, 1], 28: [0, 1, 1, 0] }, jan: { 2: [1, 1, 0, 0], 9: [0, 1, 1, 0] } };
  var INI = JSON.parse(JSON.stringify(M));
  var S = { mes: 'dez', salvo: null, flash: null, sujo: true };

  var dow = function (mes, d) { return (MESES[mes].w1 + d - 1) % 7; };
  var marc = function (mes, d, k) { return !!(M[mes][d] && M[mes][d][k]); };
  var serv = function (mes, d, k) { return SERV[mes][d] && SERV[mes][d][k]; };
  function est(mes, d, k) { var s = serv(mes, d, k), m = marc(mes, d, k); return s ? (s.vol && m ? 'trav' : 'ocup') : m ? 'marc' : 'livre'; }
  var editavel = function (mes, d) { return mes === 'jan' || d >= HOJE; };
  var f2 = function (h) { h = h % 24; return (h < 10 ? '0' : '') + h + 'h'; };
  function mudados(mes) { var n = 0; for (var d = 1; d <= MESES[mes].n; d++) if (JSON.stringify(M[mes][d] || [0, 0, 0, 0]) !== JSON.stringify(INI[mes][d] || [0, 0, 0, 0])) n++; return n; }

  function dia(mes, d) {
    var passado = mes === 'dez' && d < HOJE, hoje = mes === 'dez' && d === HOJE, w = dow(mes, d), edita = editavel(mes, d);
    var algum = [0, 1, 2, 3].some(function (k) { var e = est(mes, d, k); return e === 'marc' || e === 'trav'; });
    var num = d + '<small class="ds">' + SEM[w] + '</small>' + (hoje ? '<span class="vo-hoje">hoje</span>' : '');
    var topo = edita
      ? '<button type="button" class="vo-tecla" data-dia="' + d + '">' + num + '</button><button type="button" class="vo-relogio">' + I.rel + '</button>'
      : '<span class="vo-num">' + num + '</span><span></span>';
    var barra = BL.map(function (b, k) {
      var e = est(mes, d, k), s = serv(mes, d, k), dur = b[1] - b[0], at = ' data-d="' + d + '" data-k="' + k + '" style="flex:' + dur + ' 1 0';
      if (e === 'ocup') return '<button type="button" class="vo-bl ocup"' + at + ';--serv:' + s.cor + '"></button>';
      if (e === 'trav') return '<button type="button" class="vo-bl trav"' + at + ';--serv:' + s.cor + '">' + I.cad + '</button>';
      return '<button type="button" class="vo-bl' + (e === 'marc' ? ' marc' : '') + '"' + at + '"></button>';
    }).join('');
    var rot = (ROT[mes][d] || []).map(function (r) { return '<span style="--serv:' + r.cor + '"><i></i>' + r.txt + '</span>'; }).join('');
    return '<div class="vo-dia' + ([0, 6].indexOf(w) >= 0 ? ' fds' : '') + (algum ? ' algum' : '') + (passado ? ' passado' : '') + (hoje ? ' hoje' : '') + '" data-row="' + d + '"><div class="topo">' + topo + '</div><div class="vo-barra">' + barra + '</div>' + (rot ? '<p class="vo-servs">' + rot + '</p>' : '') + '</div>';
  }
  function tela(pc) {
    var o = MESES[S.mes], n = mudados(S.mes), grade = '', i, d;
    for (d = 1; d <= o.n; d++) grade += dia(S.mes, d);
    var brancos = ''; for (i = 0; i < o.w1; i++) brancos += '<span class="branco"></span>';
    var frase = 'Marque os dias e horários em que você aceita tirar serviço extra. Dá para mudar de hoje, 16/12, até 31 de janeiro. Dia que passou não muda.';
    var pe = '<div class="vo-pe"><div class="acoes"><button type="button" class="botao secundario">Limpar</button><button type="button" class="botao principal" data-salvar' + (n ? '' : ' disabled') + '>Salvar</button>' +
      (S.salvo ? '<span class="salvo">' + S.salvo + '</span>' : n ? '<span class="pend">Alterações não salvas: ' + n + (n === 1 ? ' dia' : ' dias') + '</span>' : '') + '</div></div>';
    return '<h3 class="vo-titulo">Meu voluntariado</h3>' +
      '<div class="vo-alto"><div class="vo-campo"><span class="rot">Mês</span><span class="mes"><button type="button" data-m="ant"' + (o.ant ? '' : ' disabled') + '>' + I.esq + '</button><output>' + o.nome + '</output><button type="button" data-m="prox"' + (o.prox ? '' : ' disabled') + '>' + I.dir + '</button></span></div></div>' +
      '<p class="vo-frase">' + frase + '</p>' +
      '<section class="vo-cartao"><header class="vo-cab"></header>' +
      '<div class="vo-regua"><span></span><div><span style="left:0">00h</span><span style="left:33.33%;transform:translateX(-50%)">08h</span><span style="left:66.67%;transform:translateX(-50%)">16h</span><span style="left:83.33%;transform:translateX(-50%)">20h</span><span style="right:0">00h</span></div><span></span></div>' +
      '<div class="vo-grade" role="group">' + SEM.map(function (s) { return '<span class="sem">' + s + '</span>'; }).join('') + brancos + grade + '</div>' +
      pe + '</section>';
  }
  function desenha() {
    var c = $('#cel'), st = c.scrollTop; c.innerHTML = tela(false); c.scrollTop = st;
    $('#pc').innerHTML = tela(true);
    S.sujo = false;
  }
  function toca(mes, d, k) {
    var e = est(mes, d, k);
    if (e === 'trav' || e === 'ocup') { S.flash = { d: d, k: k, t0: T }; return; }
    S.salvo = null; if (!M[mes][d]) M[mes][d] = [0, 0, 0, 0]; M[mes][d][k] = e === 'marc' ? 0 : 1; S.sujo = true;
  }
  function tocaDia(mes, d) {
    var liv = [0, 1, 2, 3].filter(function (k) { return !serv(mes, d, k); }), todos = liv.every(function (k) { return marc(mes, d, k); });
    S.salvo = null; if (!M[mes][d]) M[mes][d] = [0, 0, 0, 0]; liv.forEach(function (k) { M[mes][d][k] = todos ? 0 : 1; }); S.sujo = true;
  }
  function salvar() {
    var n = mudados(S.mes);
    for (var d = 1; d <= MESES[S.mes].n; d++) if (M[S.mes][d]) INI[S.mes][d] = M[S.mes][d].slice();
    S.salvo = '✓ Voluntariado de ' + MESES[S.mes].curto + ' salvo: ' + n + (n === 1 ? ' dia mudado.' : ' dias mudados.'); S.sujo = true;
  }

  // ---------- a Início (ilustrativa) ----------
  var LAD = [['Minha escala', 'cal'], ['Próximo serviço', 'seta'], ['Permutas', 'troca'], ['Meu voluntariado', 'mao'], ['Minha ficha', 'fica'], ['Enquete', 'voto']];
  $('#inicio').innerHTML = '<div class="topo">' + I.gente + 'Sistema de Escalas</div><div class="ola">Olá, 2º Sgt BARRETO<small>1ª SB / 2º GB</small></div><div class="grade">' +
    LAD.map(function (l, i) { return '<div class="ladrilho" data-lad="' + i + '"><span class="bola">' + I[l[1]] + '</span>' + l[0] + '</div>'; }).join('') + '</div>';

  // ---------- a cena dos blocos ----------
  var X = function (h) { return 88 + h / 24 * 904; };
  var B = $('#blocos'), el = {};
  function nova(cls, html, css) { var e = document.createElement('div'); e.className = cls; if (html) e.innerHTML = html; if (css) e.style.cssText = css; B.appendChild(e); return e; }
  el.l1 = nova('bl-rot', 'Horários dos serviços', 'top:690px');
  el.s = [[0, 8, '00h–08h', 'c1'], [8, 16, '08h–16h', 'c2'], [16, 24, '16h–00h', 'c3']].map(function (s) { return nova('bl-serv ' + s[3], s[2], 'left:' + (X(s[0]) + 3) + 'px;width:' + (X(s[1]) - X(s[0]) - 6) + 'px;top:760px'); });
  el.s4 = [[0, 8, '20h–08h'], [20, 24, '20h–08h']].map(function (s) { return nova('bl-serv c4', s[2], 'left:' + (X(s[0]) + 3) + 'px;width:' + (X(s[1]) - X(s[0]) - 6) + 'px;top:892px' + (s[0] > 0 ? ';font-size:30px;padding:0 12px' : '')); });
  el.l2 = nova('bl-rot', 'Blocos do dia', 'top:1100px');
  el.c = [8, 16, 20].map(function (h) { return nova('bl-corte', '', 'left:' + X(h) + 'px;top:750px;height:0'); });
  el.b = BL.map(function (b) { return nova('bl-bloco', '', 'top:1170px;left:' + (X(b[0]) + 4) + 'px;width:' + (X(b[1]) - X(b[0]) - 8) + 'px'); });
  el.h = [0, 8, 16, 20, 24].map(function (h) { return nova('bl-hora', f2(h), 'left:' + X(h) + 'px;top:1408px' + (h === 24 ? ';transform:translateX(-100%)' : '')); });

  // ---------- o que o vídeo mostra, e quando ----------
  var DUR = 60, T = 0;
  var CUES = [
    [4.0, 7.0, 'Início → Meu voluntariado'],
    [7.2, 10.8, 'Cada dia é uma linha. Toque num bloco para marcar o horário.'],
    [10.8, 14.0, 'Toque no número do dia para marcar o dia inteiro.'],
    [14.3, 19.0, 'No computador: clique no bloco. O mouse mostra o horário.'],
    [19.3, 23.8, 'O dia é dividido em blocos, de acordo com os horários dos serviços.'],
    [23.8, 28.0, 'Quando dois serviços se cruzam, o bloco se divide em dois.'],
    [28.3, 36.0, 'Cadeado: o escalante já te colocou num serviço, mesmo sem a escala publicada. Para tirar a marca, fale com ele.', 'trav'],
    [36.3, 40.0, 'Cinza: você foi escalado e a escala já foi publicada.', 'ocup'],
    [40.3, 43.3, 'Cinza claro: o dia já passou e não muda.', 'passado'],
    [43.3, 45.6, 'A faixa vinho marca o dia de hoje.', 'hoje'],
    [45.8, 49.8, 'Dá para marcar de hoje até o último dia do mês que vem.'],
    [50.2, 55.0, 'Marcou? Toque em Salvar. Sem salvar, nada vale.']
  ];
  var cel = function (d, k) { return '#cel [data-d="' + d + '"][data-k="' + k + '"]'; };
  var celRow = function (d) { return '#cel [data-row="' + d + '"]'; };
  var pcb = function (d, k) { return '#pc [data-d="' + d + '"][data-k="' + k + '"]'; };
  // as ações num instante, uma só vez
  var ACOES = [
    [8.55, function () { toca('dez', 17, 1); }, 'toque'],
    [12.25, function () { tocaDia('dez', 21); }, 'toque'],
    [16.5, function () { toca('dez', 23, 2); }, 'clique'],
    [31.0, function () { toca('dez', 18, 2); }, 'toque'],
    [37.5, function () { toca('dez', 19, 2); }, 'toque'],
    [48.45, function () { S.mes = 'jan'; S.sujo = true; }, 'toque'],
    [50.45, function () { S.mes = 'dez'; S.sujo = true; }, 'toque'],
    [52.75, function () { salvar(); }, 'toque']
  ];
  var feitas = {};
  // retângulos: no palco (x, y, w, h)
  function R(sel) { var e = $(sel); if (!e) return null; var b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; }
  function uniao(a, b) { if (!a || !b) return a || b; var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), x2 = Math.max(a.x + a.w, b.x + b.w), y2 = Math.max(a.y + a.h, b.y + b.h); return { x: x, y: y, w: x2 - x, h: y2 - y }; }
  var pad = function (r, p) { return r && { x: r.x - p, y: r.y - p, w: r.w + 2 * p, h: r.h + 2 * p }; };
  var centro = function (sel) { var r = R(sel); return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };

  // o holofote: [t, retângulo], intervalos em que fica ligado
  var FOCO = [
    [7.4, function () { return pad(R(celRow(17) + ' .vo-barra'), 12); }], [10.5, function () { return pad(R(celRow(17) + ' .vo-barra'), 12); }],
    [11.1, function () { return pad(R('#cel [data-dia="21"]'), 12); }], [13.6, function () { return pad(R('#cel [data-dia="21"]'), 12); }],
    [29.0, function () { return pad(uniao(R(cel(18, 2)), R(cel(18, 3))), 10); }], [35.6, function () { return pad(uniao(R(cel(18, 2)), R(celRow(18) + ' .vo-servs')), 14); }],
    [36.6, function () { return pad(uniao(R(cel(19, 1)), R(celRow(19) + ' .vo-servs')), 14); }], [39.6, function () { return pad(uniao(R(cel(19, 1)), R(celRow(19) + ' .vo-servs')), 14); }],
    [40.5, function () { return pad(uniao(R(celRow(14)), R(celRow(15))), 8); }], [43.1, function () { return pad(uniao(R(celRow(14)), R(celRow(15))), 8); }],
    [43.6, function () { return pad(R(celRow(16)), 8); }], [45.4, function () { return pad(R(celRow(16)), 8); }],
    [46.3, function () { return pad(R('#cel .vo-frase'), 10); }], [47.9, function () { return pad(R('#cel .vo-frase'), 10); }],
    [48.3, function () { return pad(R('#cel .mes'), 10); }], [49.9, function () { return pad(R('#cel .mes'), 10); }],
    [51.2, function () { return pad(R('#cel .vo-pe'), 6); }], [54.8, function () { return pad(R('#cel .vo-pe'), 6); }]
  ];
  var FOCO_ON = [[7.2, 10.9], [10.9, 14.0], [28.6, 36.0], [36.3, 40.0], [40.3, 43.4], [43.4, 45.7], [46.0, 48.2], [48.2, 49.9], [51.0, 55.0]];
  // o dedo (celular) e o mouse (computador)
  var DEDO = [
    [7.0, function () { return { x: 960, y: 1650 }; }],
    [8.3, function () { return centro(cel(17, 1)); }], [8.9, function () { return centro(cel(17, 1)); }],
    [12.0, function () { return centro('#cel [data-dia="21"]'); }], [12.6, function () { return centro('#cel [data-dia="21"]'); }],
    [13.7, function () { return { x: 960, y: 1700 }; }],
    [29.0, function () { return { x: 900, y: 1500 }; }], [30.8, function () { return centro(cel(18, 2)); }], [31.5, function () { return centro(cel(18, 2)); }], [32.6, function () { return { x: 900, y: 1500 }; }],
    [36.1, function () { return { x: 900, y: 1600 }; }], [37.3, function () { return centro(cel(19, 2)); }], [38.0, function () { return centro(cel(19, 2)); }], [38.9, function () { return { x: 900, y: 1600 }; }],
    [47.6, function () { return { x: 900, y: 900 }; }], [48.3, function () { var r = R('#cel [data-m="prox"]'); return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }], [48.9, function () { var r = R('#cel [data-m="prox"]'); return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }], [49.6, function () { return { x: 900, y: 1200 }; }],
    [50.1, function () { var r = R('#cel [data-m="ant"]'); return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }], [50.7, function () { var r = R('#cel [data-m="ant"]'); return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }],
    [52.5, function () { return centro('#cel [data-salvar]'); }], [53.2, function () { return centro('#cel [data-salvar]'); }], [54.2, function () { return { x: 960, y: 1750 }; }]
  ];
  var DEDO_ON = [[7.0, 13.8], [29.0, 32.7], [36.1, 39.0], [47.6, 49.7], [50.0, 54.3]];
  var MOUSE = [
    [14.4, function () { return { x: 960, y: 1000 }; }],
    [15.5, function () { return centro(pcb(23, 2)); }], [16.9, function () { return centro(pcb(23, 2)); }],
    [17.8, function () { return centro(pcb(23, 3)); }], [18.6, function () { return centro(pcb(23, 3)); }]
  ];
  var MOUSE_ON = [[14.4, 18.9]];
  var DICAS = [[15.5, 16.4, 23, 2, '16h às 20h'], [16.9, 17.6, 23, 2, '16h às 20h'], [17.8, 18.8, 23, 3, '20h às 00h']];
  // a rolagem do celular
  var ROLA = [
    [0, function () { return $(celRow(15)).offsetTop - 42; }], [10.0, function () { return $(celRow(15)).offsetTop - 42; }],
    [27.5, function () { return $(celRow(15)).offsetTop - 42; }], [28.4, function () { return $(celRow(16)).offsetTop - 42; }],
    [39.5, function () { return $(celRow(16)).offsetTop - 42; }], [40.5, function () { return $(celRow(12)).offsetTop - 42; }],
    [45.4, function () { return $(celRow(12)).offsetTop - 42; }], [46.2, function () { return 0; }],
    [50.2, function () { return 0; }], [50.6, function () { return $(celRow(17)).offsetTop - 42; }]
  ];

  // ---------- as ferramentas ----------
  var cl = function (x) { return Math.max(0, Math.min(1, x)); };
  var suav = function (x) { x = cl(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var janela = function (t, a, b, f) { f = f || .35; return Math.min(cl((t - a) / f), cl((b - t) / f)); };
  var cenaOp = function (t, lista, f) { return Math.max.apply(null, lista.map(function (l) { return janela(t, l[0], l[1], f); })); };
  function por(t, lista) {      // interpola o valor de [t, f()] entre dois pontos
    if (t <= lista[0][0]) return lista[0][1]();
    for (var i = 0; i < lista.length - 1; i++) {
      if (t <= lista[i + 1][0]) {
        var a = lista[i][1](), b = lista[i + 1][1](), u = suav((t - lista[i][0]) / (lista[i + 1][0] - lista[i][0]));
        if (a === null || b === null || a === undefined || b === undefined) return a || b;
        if (typeof a === 'number') return a + (b - a) * u;
        var o = {}; Object.keys(a).forEach(function (k) { o[k] = a[k] + (b[k] - a[k]) * u; }); return o;
      }
    }
    return lista[lista.length - 1][1]();
  }
  function setTudo() { }

  window.TOQUES = ACOES.map(function (a) { return a[0]; });
  window.DURACAO = DUR;
  window.quadro = function (t) {
    T = t;
    ACOES.forEach(function (a, i) { if (t >= a[0] && !feitas[i]) { feitas[i] = 1; a[1](); } });
    if (S.sujo) desenha();
    // o fundo e as cenas
    var ab = janela(t, -1, 4.0, .45), fe = janela(t, 55.0, 61, .5);
    $('#abertura').style.opacity = ab; $('#fecho').style.opacity = fe;
    $('#ab-barra').querySelectorAll('i').forEach(function (e, i) { e.classList.toggle('on', t >= .5 + i * .6); });
    var cop = cenaOp(t, [[4.0, 14.2], [28.0, 55.4]], .4), pop = cenaOp(t, [[14.0, 19.2]], .4), bop = cenaOp(t, [[19.0, 28.3]], .4);
    $('#ap-cel').style.opacity = cop; $('#ap-pc').style.opacity = pop; $('#blocos').style.opacity = bop;
    $('#ap-cel').style.transform = 'translateY(' + (1 - cop) * 30 + 'px)'; $('#ap-pc').style.transform = 'translateY(' + (1 - pop) * 30 + 'px)';
    // Início → Meu voluntariado
    var ini = $('#inicio'); ini.style.opacity = 1 - suav((t - 6.5) / .5); ini.style.pointerEvents = 'none';
    ini.querySelectorAll('.ladrilho').forEach(function (e, i) { e.classList.toggle('toque', i === 3 && t > 5.5); });
    // a legenda
    var cue = null; CUES.forEach(function (c) { if (t >= c[0] && t < c[1]) cue = c; });
    var leg = $('#leg'), am = $('#leg-am');
    if (cue) {
      if ($('#leg-tx').textContent !== cue[2]) { $('#leg-tx').textContent = cue[2]; var n = cue[2].length; leg.style.setProperty('--tl', (n > 85 ? 62 : n > 60 ? 68 : 74) + 'px'); leg.style.setProperty('--ll', (n > 85 ? 68 : n > 60 ? 74 : 80) + 'px'); }
      leg.style.opacity = janela(t, cue[0], cue[1], .3); leg.style.transform = 'translateY(' + (1 - janela(t, cue[0], cue[1], .3)) * 14 + 'px)';
      am.className = 'amostra' + (cue[3] ? ' on ' + cue[3] : '');
      am.style.setProperty('--cor', cue[3] === 'trav' ? 'var(--jes)' : 'var(--pronto)');
      am.innerHTML = cue[3] === 'trav' ? I.cad : '';
    } else leg.style.opacity = 0;
    // a rolagem
    if (cop > 0) $('#cel').scrollTop = por(t, ROLA);
    // o holofote
    var fo = $('#foco'), fop = cenaOp(t, FOCO_ON, .3);
    var fr = por(t, FOCO), ap = $('#ap-cel').getBoundingClientRect();
    if (fr && fop > 0) { fo.style.left = (fr.x - ap.left) + 'px'; fo.style.top = (fr.y - ap.top) + 'px'; fo.style.width = fr.w + 'px'; fo.style.height = fr.h + 'px'; }
    fo.style.opacity = fop > 0 ? 1 : 0; fo.style.boxShadow = '0 0 0 4000px rgba(22,6,8,' + (.66 * fop) + ')'; fo.style.borderColor = 'rgba(255,255,255,' + fop + ')';
    // o pisca do bloco que não se marca
    if (S.flash) { var e = $(cel(S.flash.d, S.flash.k)); var u = (t - S.flash.t0) / .55; if (e) e.style.transform = u < 1 ? 'translateX(' + Math.sin(u * 22) * 3 * (1 - u) + 'px)' : ''; }
    // o dedo ou o mouse
    var dd = $('#dedo'), pm = cenaOp(t, MOUSE_ON, .3), pd = cenaOp(t, DEDO_ON, .3);
    var ponto = pm > 0 ? por(t, MOUSE) : por(t, DEDO);
    dd.className = pm > 0 ? 'mouse' : '';
    if (!dd.firstChild) dd.innerHTML = '<span class="onda"></span><span class="anel"></span><svg class="seta" viewBox="0 0 24 24"><path d="M5 3l14 8.5-6.2 1.6 3.4 6.4-2.6 1.4-3.4-6.5L5 18z" fill="#fff" stroke="#10141A" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    if (ponto) { dd.style.left = ponto.x + 'px'; dd.style.top = ponto.y + 'px'; }
    dd.style.opacity = Math.max(pm, pd);
    var onda = dd.querySelector('.onda'), tq = null; ACOES.forEach(function (a) { if (t >= a[0] && t < a[0] + .45) tq = a; });
    if (tq) { var u2 = (t - tq[0]) / .45; onda.style.opacity = (1 - u2) * .9; onda.style.transform = 'scale(' + (1 + u2 * 1.1) + ')'; } else onda.style.opacity = 0;
    dd.querySelector('.anel').style.transform = tq && (t - tq[0]) < .16 ? 'scale(.82)' : 'scale(1)';
    // a dica de horário (computador)
    var di = $('#dica'), mostra = null; DICAS.forEach(function (x) { if (t >= x[0] && t < x[1]) mostra = x; });
    if (mostra) { var r = R(pcb(mostra[2], mostra[3])); di.textContent = mostra[4]; di.style.left = (r.x + r.w / 2) + 'px'; di.style.top = (r.y - 16) + 'px'; di.style.opacity = janela(t, mostra[0], mostra[1], .12); } else di.style.opacity = 0;
    // a cena dos blocos
    var q = function (a, b) { return suav((t - a) / (b - a)); };
    el.l1.style.opacity = q(19.5, 20.1);
    el.s.forEach(function (e, i) { e.style.opacity = q(19.7 + i * .25, 20.3 + i * .25); });
    el.c.forEach(function (e, i) { var a = i < 2 ? 20.8 + i * .2 : 24.9, h = 650; e.style.height = (q(a, a + .7) * h) + 'px'; });
    el.l2.style.opacity = q(21.4, 22.0);
    el.b.forEach(function (e, i) {
      var b = BL[i], w = X(b[1]) - X(b[0]) - 8, on = i < 2 ? q(21.6 + i * .15, 22.2 + i * .15) : 0;
      if (i === 2) { var s = q(25.7, 26.3); w = (X(24) - X(16) - 8) + ((X(20) - X(16) - 8) - (X(24) - X(16) - 8)) * s; on = q(21.9, 22.5); e.textContent = s > .5 ? '16h–20h' : '16h–00h'; e.style.fontSize = s > .5 ? '36px' : '46px'; }
      else if (i === 3) { on = q(25.9, 26.4); e.style.transform = 'scale(' + (.9 + .1 * on) + ')'; e.textContent = '20h–00h'; e.style.fontSize = '36px'; }
      else e.textContent = f2(b[0]) + '–' + (b[1] === 24 ? '00h' : f2(b[1]));
      e.style.width = w + 'px'; e.style.opacity = on;
    });
    el.s4.forEach(function (e) { e.style.opacity = q(23.9, 24.5); });
    el.h.forEach(function (e, i) { e.style.opacity = i === 3 ? q(25.2, 25.8) : q(21.6, 22.2); });
    // o fio de progresso
    $('#progresso i').style.width = (t / DUR * 100) + '%';
  };
  window.reinicia = function () { Object.keys(feitas).forEach(function (k) { delete feitas[k]; }); M = JSON.parse(JSON.stringify(INI0)); INI = JSON.parse(JSON.stringify(INI0)); S.mes = 'dez'; S.salvo = null; S.flash = null; S.sujo = true; };
  var INI0 = JSON.parse(JSON.stringify(INI));
  // o fio de progresso
  var pr = $('#progresso'); pr.style.cssText = 'position:absolute;left:0;right:0;bottom:0;height:8px;background:rgba(255,255,255,.12)'; pr.firstChild.style.cssText = 'display:block;height:100%;width:0;background:#fff;opacity:.85';
  desenha(); window.quadro(0);
})();
