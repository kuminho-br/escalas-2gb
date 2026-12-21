// Efetivo do dia: o dia seguinte na madrugada (item 243, 19/12/2026). Nomes e matrículas inventados; hoje é sábado, 19/12/2026.
// A linha do tempo de cada guarnição vai da 00h de hoje (0) às 08h de amanhã (1920 minutos), como a janela da tela de hoje.
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var FIM = 1920, MEIA = 1440;
  var COR = { Pronto: 'var(--pronto)', Bioma: 'var(--bioma)', 'PE-Seguro': 'var(--pe-seguro)', JES: 'var(--jes)', Saldo: 'var(--saldo)' };
  var E = { dia: 19, arraste: 'parado', chegou: null };
  var semana = { 18: 'sexta', 19: 'sábado', 20: 'domingo', 21: 'segunda' };

  // um trecho: [inicio, fim, quem] — quem é {p, n, m} (hoje), 'vaga', 'opcional', {p, n, ontem: dia} ou {p, n, amanha: dia}
  var P = function (p, n, m) { return { p: p, n: n, m: m }; };
  // as matrículas de quem aparece nas pontas (de ontem e de amanhã)
  var MAT = { PAIVA: '102118-5', QUEIROZ: '103702-1', LACERDA: '105078-2', CARDOSO: '103551-8', 'GALVÃO': '103390-4', ROCHA: '105702-3', DUARTE: '102660-6', AMARAL: '105871-2', BARRETO: '100231-4', MORAES: '103388-0', TAVARES: '105102-6', SAMPAIO: '105230-1', NUNES: '104277-9', REIS: '105160-3', ALVES: '104730-8', TORRES: '102944-1', CUNHA: '105388-7', LEAL: '103615-0', MOTA: '104052-6', VIEIRA: '105423-2', SALES: '102477-4' };
  var O = function (p, n, dia) { return { p: p, n: n, m: MAT[n], ontem: dia }; };
  var A = function (p, n, dia) { return { p: p, n: n, m: MAT[n], amanha: dia }; };
  var DIAS = {
    19: [
      { n: 1, nome: 'Incêndio', sigla: 'ABT', serv: 'Pronto', funcoes: [
        ['Chefe', [[0, 480, O('3º Sgt', 'PAIVA', 18)], [480, FIM, P('2º Sgt', 'BARRETO', '100231-4')]]],
        ['Motorista', [[0, 480, O('Cb', 'QUEIROZ', 18)], [480, FIM, P('Cb', 'MORAES', '103388-0')]]],
        ['Combatente', [[0, 480, O('Sd', 'LACERDA', 18)], [480, FIM, P('Sd', 'TAVARES', '105102-6')]]],
        ['', [[480, FIM, 'opcional']]]
      ] },
      { n: 4, nome: 'Incêndio Florestal', sigla: 'ABSL', serv: 'Bioma', funcoes: [
        ['Motorista', [[0, 480, 'vaga'], [480, 960, P('Sd', 'NOGUEIRA', '104512-3')], [960, 1440, P('Sd', 'MACEDO', '104876-0')], [1440, FIM, A('Cb', 'CARDOSO', 20)]]],
        ['Chefe', [[0, 480, 'vaga'], [480, 960, P('Sd', 'SAMPAIO', '105230-1')], [960, 1440, P('Sd', 'FONSECA', '104409-8')], [1440, FIM, A('Cb', 'GALVÃO', 20)]]],
        ['Combatente', [[0, 480, 'vaga'], [480, 960, P('Sd', 'BRANDÃO', '105311-9')], [960, 1440, P('Sd', 'PINTO', '105512-2')]]],
        ['', [[0, 480, 'opcional'], [480, 960, P('Sd', 'VIANA', '105690-1')], [960, 1440, 'opcional']]]
      ] },
      { n: 5, nome: 'PE-Seguro', sigla: 'AR', serv: 'PE-Seguro', ativada: true, funcoes: [
        ['Motorista', [[0, 480, P('Sd', 'LIMA', '105640-7')], [480, 960, 'opcional'], [960, 1440, P('1º Sgt', 'ARAÚJO', '101877-3')], [1440, FIM, A('Sd', 'ROCHA', 20)]]],
        ['Chefe', [[0, 480, P('2º Sgt', 'MEDEIROS', '102034-9')], [480, 1440, 'opcional'], [1680, FIM, A('3º Sgt', 'DUARTE', 20)]]],
        ['Socorrista', [[0, 480, P('3º Sgt', 'RIBEIRO', '102551-0')], [480, 960, P('Sd', 'ESTEVES', '105733-4')], [960, 1440, P('Sd', 'FARIAS', '105820-6')], [1440, FIM, A('Sd', 'AMARAL', 20)]]]
      ] }
    ],
    20: [
      { n: 1, nome: 'Incêndio', sigla: 'ABT', serv: 'Pronto', funcoes: [
        ['Chefe', [[0, 480, O('2º Sgt', 'BARRETO', 19)], [480, FIM, P('2º Sgt', 'NOVAES', '100518-2')]]],
        ['Motorista', [[0, 480, O('Cb', 'MORAES', 19)], [480, FIM, P('Cb', 'PRADO', '103907-5')]]],
        ['Combatente', [[0, 480, O('Sd', 'TAVARES', 19)], [480, FIM, P('Sd', 'XAVIER', '105944-0')]]],
        ['', [[480, FIM, 'opcional']]]
      ] },
      { n: 4, nome: 'Incêndio Florestal', sigla: 'ABSL', serv: 'Bioma', funcoes: [
        ['Motorista', [[0, 480, P('Cb', 'CARDOSO', '103551-8')], [480, 960, P('Sd', 'NOGUEIRA', '104512-3')], [960, 1440, 'vaga']]],
        ['Chefe', [[0, 480, P('Cb', 'GALVÃO', '103390-4')], [480, 960, 'vaga'], [960, 1440, P('Sd', 'FONSECA', '104409-8')], [1440, FIM, A('Sd', 'SAMPAIO', 21)]]],
        ['Combatente', [[0, 480, 'vaga'], [480, 960, P('Sd', 'BRANDÃO', '105311-9')], [960, 1440, P('Sd', 'PINTO', '105512-2')]]],
        ['', [[0, 480, 'opcional'], [480, 960, 'opcional'], [960, 1440, 'opcional']]]
      ] },
      { n: 5, nome: 'PE-Seguro', sigla: 'AR', serv: 'PE-Seguro', ativada: true, funcoes: [
        ['Motorista', [[0, 480, P('Sd', 'ROCHA', '105702-3')], [480, 960, 'opcional'], [960, 1440, P('Sd', 'LIMA', '105640-7')]]],
        ['Chefe', [[0, 240, 'opcional'], [240, 720, P('3º Sgt', 'DUARTE', '102660-6')], [720, 1440, 'opcional']]],
        ['Socorrista', [[0, 480, P('Sd', 'AMARAL', '105871-2')], [480, 960, P('Sd', 'ESTEVES', '105733-4')], [960, 1440, 'opcional']]]
      ] }
    ]
  };

  var hh = function (m) { m = m % 1440 === 0 && m > 0 && m < FIM ? 1440 : m % 1440; return m === 1440 ? '24h' : (m / 60 < 10 ? '0' : '') + Math.floor(m / 60) + 'h'; };
  var faixa = function (t) { return hh(t[0]) + '–' + hh(t[1]); };
  var lista = function (xs) { return xs.length === 1 ? xs[0] : xs.slice(0, -1).join(', ') + ' e ' + xs[xs.length - 1]; };
  var ehOntem = function (t) { return t[2] && t[2].ontem; }, ehAmanha = function (t) { return t[2] && t[2].amanha; };
  var nomeDoDia = function (d) { return d === 32 ? '1º' : d; };

  function ponta(g) {
    var tr = g.funcoes.reduce(function (a, f) { return a.concat(f[1]); }, []);
    var on = tr.filter(ehOntem), am = tr.filter(ehAmanha), hoje = tr.filter(function (t) { return !ehOntem(t) && !ehAmanha(t); });
    var r = {};
    if (on.length) { r.ontem = { dia: on[0][2].ontem, ate: lista(uniq(on.map(function (t) { return hh(t[1]); }))) }; r.hojeComeca = Math.min.apply(null, hoje.map(function (t) { return t[0]; })); }
    if (am.length) { r.amanha = { dia: am[0][2].amanha, desde: lista(uniq(am.map(function (t) { return t[0]; }).sort(function (a, b) { return a - b; }).map(function (m) { return hh(m % 1440); }))) }; r.amanhaComeca = MEIA; }
    return r;
  }
  function uniq(xs) { return xs.filter(function (x, i) { return xs.indexOf(x) === i; }); }

  // as colunas de uma linha: os espaços e os trechos, em fr proporcionais aos minutos
  function colunas(linha) {
    var cols = [], pos = [], cur = 0;
    linha.slice().sort(function (a, b) { return a[0] - b[0]; }).forEach(function (t) {
      if (t[0] > cur) cols.push(t[0] - cur);
      cols.push(t[1] - t[0]); pos.push([t, cols.length]); cur = t[1];
    });
    if (cur < FIM) cols.push(FIM - cur);
    return { tpl: cols.map(function (c) { return 'minmax(0,' + c + 'fr)'; }).join(' '), pos: pos };
  }
  var pct = function (m) { return (m / FIM * 100) + '%'; };

  function trecho(g, f, t, col) {
    var q = t[2], st = 'grid-column:' + col;
    if (q === 'vaga') return '<span class="ds-vaga' + (E.arraste === 'pegando' ? ' acende' : '') + '" style="' + st + '" aria-label="' + f + ': vaga ' + faixa(t) + '"><span>vaga</span><small>' + faixa(t) + '</small></span>';
    if (q === 'opcional') return '<span class="ds-vaga opcional' + (E.arraste === 'pegando' ? ' acende' : '') + '" style="' + st + '"><span>Vaga opcional</span><small>' + faixa(t) + '</small></span>';
    if (q.ontem || q.amanha) {
      var txt = q.ontem ? 'vem do dia ' + q.ontem + ', até ' + hh(t[1]) : 'do dia ' + nomeDoDia(q.amanha) + ', desde ' + hh(t[0] % 1440);
      var para = q.ontem ? q.ontem : q.amanha;
      return '<button type="button" class="ds-apagado' + (q.amanha ? ' amanha' : '') + '" style="' + st + '" data-ir="' + para + '" data-quem="' + q.n + '" data-dica="' + q.p + ' ' + q.n + ', ' + txt + '. Toque para ver aquele dia." aria-label="' + (f || 'Vaga a mais') + ': ' + q.p + ' ' + q.n + ', ' + txt + ', matrícula ' + q.m + '"><small>' + q.p + '</small><span>' + q.n + '</span><small class="mat">' + q.m + '</small></button>';
    }
    var serv = q.s || g.serv, largo = E.resp || t[1] - t[0] >= 720, pego = E.arraste === 'pegando' && q.n === 'NOGUEIRA';
    return '<span class="ds-placa' + (pego ? ' pego' : '') + (E.chegou === q.n ? ' chegou' : '') + '" style="' + st + ';--cor:' + COR[serv] + '" data-quem="' + q.n + '" data-dica="' + serv + ' · ' + faixa(t) + '" role="group" aria-label="' + (f || 'Vaga a mais') + ': ' + q.p + ' ' + q.n + ', ' + faixa(t) + ', ' + serv + ', matrícula ' + q.m + '">' +
      '<span class="l1"><small>' + q.p + '</small>' + (largo ? '<span class="etq"><i></i>' + serv + '</span>' : '') + '</span><b>' + q.n + '</b><small class="mat">' + q.m + '</small></span>';
  }

  function linhaDaRegua(g, f, linha, pt) {
    var c = colunas(linha), soOpc = linha.every(function (t) { return t[2] === 'opcional'; });
    var vazias = '';
    // a ponta de ontem: a faixa vazia vai do começo até onde a linha começa (só onde ninguém veio de ontem)
    if (pt.ontem && !soOpc && !linha.some(ehOntem)) { var ate = Math.min(pt.hojeComeca, Math.min.apply(null, linha.map(function (t) { return t[0]; }))); vazias += '<span class="ds-vazia" title="Ninguém veio do dia ' + pt.ontem.dia + ' nesta função" style="left:0;width:' + pct(ate) + '"></span>'; }
    // a ponta de amanhã, o espelho: a faixa vazia vai de 24h até o primeiro de amanhã (ou até 08h, sem ninguém)
    if (pt.amanha && !soOpc) {
      var am = linha.filter(ehAmanha), de = MEIA, a = am.length ? Math.min.apply(null, am.map(function (t) { return t[0]; })) : FIM;
      if (a > de) vazias += '<span class="ds-vazia" title="Ninguém do dia ' + nomeDoDia(pt.amanha.dia) + ' nesta função" style="left:' + pct(de) + ';width:' + pct(a - de) + '"></span>';
    }
    var pont = (pt.ontem && pt.hojeComeca ? '<span class="ds-pont" style="left:' + pct(pt.hojeComeca) + '"></span>' : '') + (pt.amanha ? '<span class="ds-pont" style="left:' + pct(MEIA) + '"></span>' : '');
    return '<div class="ds-barra' + (soOpc ? ' opc' : '') + '" style="grid-template-columns:' + c.tpl + '">' + vazias + c.pos.map(function (x) { return trecho(g, f, x[0], x[1]); }).join('') + pont + '</div>';
  }

  function rotulo(pt) {
    if (!pt.ontem && !pt.amanha) return '';
    var segs = [], a = 0;
    if (pt.ontem) { segs.push([pt.hojeComeca, '<span class="r-ontem">do dia ' + pt.ontem.dia + ', até ' + pt.ontem.ate + '</span>']); a = pt.hojeComeca; }
    var fimHoje = pt.amanha ? MEIA : FIM;
    segs.push([fimHoje - a, '<span class="r-hoje">o serviço de hoje</span>']);
    if (pt.amanha) segs.push([FIM - MEIA, '<span class="r-amanha">do dia ' + nomeDoDia(pt.amanha.dia) + ', desde ' + pt.amanha.desde + '</span>']);
    return '<div class="ds-linha ds-rot"><span></span><div class="ds-rot-l" style="grid-template-columns:' + segs.map(function (s) { return 'minmax(0,' + s[0] + 'fr)'; }).join(' ') + '">' + segs.map(function (s) { return s[1]; }).join('') + '</div></div>';
  }

  function cartao(g) {
    var pt = ponta(g);
    var corpo = g.funcoes.map(function (f) {
      return '<div class="ds-linha"><span class="ds-funcao">' + f[0] + '</span>' + linhaDaRegua(g, f[0], f[1], pt) + '</div>';
    }).join('');
    return '<article class="ds-cartao" aria-label="' + g.nome + '"><header><span class="num">' + g.n + '</span><span class="tit"><b>' + g.nome + '</b><small>' + g.sigla + '</small></span>' +
      (g.ativada ? '<span class="ativ">ativada</span>' : '') + '<span class="acoes"><i aria-hidden="true">←</i><i aria-hidden="true">→</i><span>Desativar guarnição</span></span></header>' + rotulo(pt) + corpo + '</article>';
  }

  function tela(alvo) {
    var d = E.dia, gs = DIAS[d], cel = alvo === 'cel';
    var cab = '<div class="ds-cab"><span class="ds-data"><button type="button" class="seta" data-dia="' + (d - 1) + '"' + (d <= 19 ? ' disabled' : '') + ' aria-label="Dia anterior">‹</button><b>' + semana[d] + ', ' + d + ' de dezembro</b><button type="button" class="seta" data-dia="' + (d + 1) + '"' + (d >= 20 ? ' disabled' : '') + ' aria-label="Dia seguinte">›</button></span>' +
      (cel ? '' : '<span class="ds-meta">Meta do dia: 6 guarnições, 3 ativadas</span>') + '</div>';
    var antes = E.arraste; if (cel) E.arraste = 'parado';
    var cards = cel ? cartao(gs[1]) : gs.map(cartao).join('');
    E.arraste = antes;
    $('[data-tela="' + alvo + '"]').innerHTML = cab + '<div class="ds-grade">' + cards + '</div>' + (E.aviso && !cel ? '<p class="ds-aviso" role="status">' + E.aviso + '</p>' : '');
  }

  function reguaHero() {
    var linhas = [
      ['Pronto', 'Pronto, das 08h às 08h', [[0, 480, O('3º Sgt', 'PAIVA', 18)], [480, FIM, P('2º Sgt', 'BARRETO', '100231-4')]], 'do dia 18, até 08h', 'esq'],
      ['Bioma', 'Bioma, da 00h às 24h', [[0, 480, P('Sd', 'VIANA', '105690-1')], [480, 960, P('Sd', 'NOGUEIRA', '104512-3')], [960, 1440, P('Sd', 'MACEDO', '104876-0')], [1440, FIM, A('Cb', 'CARDOSO', 20)]], 'do dia 20, desde 00h', 'dir']
    ];
    var ticks = [0, 480, 960, 1440, FIM].map(function (m) { return '<span style="left:' + pct(m) + '">' + (m === 1440 ? '00h' : hh(m)) + '</span>'; }).join('');
    $('[data-regua]').innerHTML = linhas.map(function (l) {
      var c = colunas(l[2]), corte = l[4] === 'esq' ? 480 : MEIA;
      var rot = l[4] === 'esq'
        ? '<div class="ds-rot-l" style="grid-template-columns:minmax(0,480fr) minmax(0,1440fr)"><span class="r-ontem">' + l[3] + '</span><span class="r-hoje">o serviço de hoje</span></div>'
        : '<div class="ds-rot-l" style="grid-template-columns:minmax(0,1440fr) minmax(0,480fr)"><span class="r-hoje">o serviço de hoje</span><span class="r-amanha novo">' + l[3] + '</span></div>';
      return '<div class="ds-hero-linha"><p class="ds-hero-nome"><b>' + l[1] + '</b>' + (l[4] === 'esq' ? 'A ponta da esquerda, como já é hoje.' : 'A ponta da direita, o que é novo.') + '</p>' + rot +
        '<div class="ds-barra hero" style="grid-template-columns:' + c.tpl + '">' + c.pos.map(function (x) { return trecho({ serv: l[0] }, 'Motorista', x[0], x[1]); }).join('') + '<span class="ds-pont" style="left:' + pct(corte) + '"></span></div></div>';
    }).join('') +
      '<div class="ds-ticks">' + ticks + '</div>' +
      '<div class="ds-dias"><span style="left:0;width:' + pct(MEIA) + '">sábado, 19</span><span style="left:' + pct(MEIA) + ';width:' + pct(480) + '">domingo, 20</span></div>';
  }

  var CASOS = [
    ['Começa à 00h', 'O mais comum. A placa ocupa toda a ponta.', [[480, 1440, P('Sd', 'NOGUEIRA', '104512-3')], [1440, FIM, A('Cb', 'CARDOSO', 20)]], 'do dia 20, desde 00h'],
    ['Começa às 04h', 'A faixa vazia, mais leve, vai de 00h a 04h. Com outra função começando à 00h no mesmo cartão, o rótulo diz "desde 00h e 04h".', [[480, 1440, P('2º Sgt', 'MEDEIROS', '102034-9')], [1680, FIM, A('3º Sgt', 'DUARTE', 20)]], 'do dia 20, desde 04h'],
    ['O turno de amanhã passa das 08h', 'O turno do Sd AMARAL vai da 00h às 12h. A placa vai só até as 08h, onde a linha acaba; a dica diz "desde 00h".', [[480, 1440, P('Sd', 'ESTEVES', '105733-4')], [1440, FIM, A('Sd', 'AMARAL', 20)]], 'do dia 20, desde 00h'],
    ['Ninguém amanhã nesta função', 'A faixa vazia ocupa a ponta inteira, com a dica "Ninguém do dia 20 nesta função". O rótulo só aparece se outra função do cartão tiver alguém.', [[480, 1440, P('Sd', 'BRANDÃO', '105311-9')]], 'do dia 20, desde 00h', true],
    ['Amanhã só tem vaga', 'A vaga do dia 20 não aparece aqui: fica a faixa vazia, como no caso acima. A vaga se vê no dia 20.', [[480, 1440, P('Sd', 'PINTO', '105512-2')]], 'do dia 20, desde 00h', true],
    ['No último dia do mês', 'No dia 31, o dia seguinte é o 1º do mês seguinte, e o toque leva a ele.', [[480, 1440, P('Sd', 'SAMPAIO', '105230-1')], [1440, FIM, A('Cb', 'GALVÃO', 32)]], 'do dia 1º, desde 00h']
  ];
  function casos() {
    $('[data-casos]').innerHTML = CASOS.map(function (c) {
      var g = { serv: 'Bioma' }, pt = { amanha: { dia: 0 } };
      var linha = c[2], cc = colunas(linha);
      var am = linha.filter(ehAmanha), a = am.length ? am[0][0] : FIM;
      var vazia = a > MEIA ? '<span class="ds-vazia" style="left:' + pct(MEIA) + ';width:' + pct(a - MEIA) + '"></span>' : '';
      return '<figure class="ds-caso"><figcaption><b>' + c[0] + '</b>' + c[1] + '</figcaption><div class="ds-moldura ds-mini"><div class="ds-rot-l mini" style="grid-template-columns:minmax(0,1440fr) minmax(0,480fr)"><span class="r-hoje">o serviço de hoje</span><span class="r-amanha">' + c[3] + '</span></div>' +
        '<div class="ds-barra" style="grid-template-columns:' + cc.tpl + '">' + vazia + cc.pos.map(function (x) { return trecho(g, 'Motorista', x[0], x[1]); }).join('') + '<span class="ds-pont" style="left:' + pct(MEIA) + '"></span></div></div></figure>';
    }).join('');
  }

  function escolhas() {
    $('[data-escolhas]').innerHTML = '<div class="mf-grupo" role="radiogroup" aria-label="Dia"><span class="rot">Dia</span>' + [[19, 'Sábado, 19 (hoje)'], [20, 'Domingo, 20']].map(function (o) { return '<button type="button" role="radio" aria-checked="' + (E.dia === o[0]) + '" data-dia="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div class="mf-grupo" role="radiogroup" aria-label="Arrastar"><span class="rot">Dar função</span>' + [['parado', 'Nada pego'], ['pegando', 'Pegando o Sd NOGUEIRA']].map(function (o) { return '<button type="button" role="radio" aria-checked="' + (E.arraste === o[0]) + '" data-arraste="' + o[0] + '"' + (E.dia !== 19 && o[0] === 'pegando' ? ' disabled' : '') + '>' + o[1] + '</button>'; }).join('') + '</div>';
    $('[data-leg-tela]').textContent = E.arraste === 'pegando'
      ? 'Com o Sd NOGUEIRA pego, as vagas de hoje se acendem para receber. As placas apagadas das duas pontas não se acendem: não recebem ninguém e não se pegam.'
      : E.dia === 19 ? 'Sábado, 19 de dezembro, nas duas colunas fixas de hoje. A ponta da direita do Incêndio Florestal e do PE-Seguro mostra quem entra no dia 20; no Incêndio, o serviço de hoje cobre as 24 horas e não há ponta. O 3º Sgt DUARTE, das 04h às 08h, quebra o nome: é o caso que o item 242 resolve, abaixo, fazendo o painel crescer.' : 'Domingo, 20 de dezembro, aberto pelo toque. O Cb CARDOSO, que era "do dia 20", agora é o serviço do dia. No PE-Seguro ninguém entra no dia 21, e a ponta fica vazia, como hoje.';
  }
  function tudo() { escolhas(); tela('pc'); tela('cel'); }

  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-ir]');
    if (t) {
      var dia = +t.dataset.ir; if (!DIAS[dia]) { E.aviso = 'Na prancha só existem os dias 19 e 20.'; tela('pc'); return; }
      E.dia = dia; E.arraste = 'parado'; E.chegou = t.dataset.quem; E.aviso = null; tudo();
      var fig = t.closest('[data-tela]'), alvo = fig && fig.querySelector('.ds-placa.chegou');
      if (alvo && !matchMedia('(prefers-reduced-motion: reduce)').matches) alvo.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      setTimeout(function () { E.chegou = null; $$('.ds-placa.chegou').forEach(function (x) { x.classList.remove('chegou'); }); }, 1600);
      return;
    }
    t = ev.target.closest('[data-dia]');
    if (t && !t.disabled) { E.dia = +t.dataset.dia; E.arraste = 'parado'; E.aviso = null; tudo(); return; }
    t = ev.target.closest('[data-arraste]');
    if (t && !t.disabled) { E.arraste = t.dataset.arraste; tudo(); }
  });
  // a dica, como o title do site, desenhada para dar para ver na prancha
  var bal = null;
  document.addEventListener('mouseover', function (ev) {
    var t = ev.target.closest('[data-dica]');
    if (!t) { if (bal) { bal.remove(); bal = null; } return; }
    if (!bal) { bal = document.createElement('div'); bal.className = 'ds-dica'; document.body.appendChild(bal); }
    bal.textContent = t.dataset.dica;
    var r = t.getBoundingClientRect();
    bal.style.left = Math.max(8, Math.min(window.scrollX + r.left, window.scrollX + document.documentElement.clientWidth - 300)) + 'px';
    bal.style.top = window.scrollY + r.bottom + 6 + 'px';
  });
  // ---------- várias guarnições, com o deslizador de largura (itens 242 e 243) ----------
  var S = function (p, n, m, serv) { return { p: p, n: n, m: m, s: serv }; };
  var MAIS = [
    { n: 2, nome: 'Apoio Aquartelado', sigla: 'ABT', serv: 'Pronto', funcoes: [
      ['Adjunto', [[0, 480, O('St', 'NUNES', 18)], [480, FIM, P('St', 'REIS', '101204-7')]]],
      ['Motorista da viatura', [[0, 480, O('3º Sgt', 'ALVES', 18)], [480, 1200, S('3º Sgt', 'TORRES', '102944-1', 'JES')], [1200, FIM, S('Sd', 'CUNHA', '105388-7', 'JES')]]],
      ['Despachante', [[0, 480, O('Sd', 'LEAL', 18)], [480, 1080, S('Sd', 'MOTA', '104052-6', 'Saldo')], [1080, FIM, 'opcional']]]
    ] },
    { n: 3, nome: 'Resgate', sigla: 'AR', serv: 'Pronto', funcoes: [
      ['Chefe', [[0, 480, O('3º Sgt', 'PAIVA', 18)], [480, FIM, P('3º Sgt', 'BRITO', '102790-5')]]],
      ['Motorista', [[0, 480, O('Sd', 'VIEIRA', 18)], [480, FIM, P('2º Sgt', 'CORREIA', '101966-2')]]],
      ['Resgatista', [[480, FIM, P('Cb', 'FREITAS', '103844-3')]]]
    ] },
    { n: 6, nome: 'Salvamento', sigla: 'ABSA', serv: 'JES', funcoes: [
      ['Chefe', [[0, 480, O('Sd', 'SALES', 18)], [480, 1200, P('Sd', 'BEZERRA', '105019-0')], [1200, FIM, 'vaga']]],
      ['Guarda-vidas', [[480, 1200, P('Sd', 'MOURA', '105266-8')], [1200, FIM, P('Sd', 'PEIXOTO', '105597-1')]]]
    ] }
  ];
  var PMIN = 118, AMIN = 80, VMIN = 56, COL = 420, GAP = 16, PAD = 16, ROT = 96 + 12;
  // a largura que o painel precisa para que cada placa caiba inteira: o trecho mais estreito em proporção à janela
  function precisa(g, estreita) {
    var max = 0;
    g.funcoes.forEach(function (f) { f[1].forEach(function (t) { var min = typeof t[2] === 'string' ? VMIN : (t[2].ontem || t[2].amanha) ? AMIN : PMIN; max = Math.max(max, min * FIM / (t[1] - t[0])); }); });
    return Math.ceil(max + (estreita ? 0 : ROT) + 30);
  }
  function vp() {
    var W = +$('[data-vp]').value, estreita = W < 640;
    var util = W - 2 * PAD, cols = estreita ? 1 : Math.max(1, Math.floor((util + GAP) / (COL + GAP)));
    var colW = (util - (cols - 1) * GAP) / cols;
    var gs = [DIAS[19][0], MAIS[0], MAIS[1], DIAS[19][1], DIAS[19][2], MAIS[2]];
    var largos = [], rolam = [];
    E.resp = true;
    var html = gs.map(function (g) {
      var need = precisa(g, estreita), span = Math.min(cols, Math.max(1, Math.ceil((need + GAP) / (colW + GAP))));
      var larg = span * colW + (span - 1) * GAP, rola = need > larg;
      if (span > 1) largos.push(g.nome + ' (' + span + ')'); if (rola) rolam.push(g.nome);
      var c = cartao(g);
      if (rola) c = c.replace('<article class="ds-cartao"', '<article class="ds-cartao rola"').replace(/(<\/header>)/, '$1<div class="ds-rolavel"><div style="min-width:' + need + 'px">').replace(/<\/article>$/, '</div></div></article>');
      return c.replace('<article class="ds-cartao', '<article style="grid-column:span ' + span + '" class="ds-cartao');
    }).join('');
    E.resp = false;
    var tela = $('[data-vp-tela]');
    tela.className = 'ds-moldura ds-vp' + (estreita ? ' estreita' : '');
    tela.style.width = W + 'px';
    tela.innerHTML = '<div class="ds-cab"><span class="ds-data"><button type="button" class="seta" disabled aria-label="Dia anterior">‹</button><b>sábado, 19 de dezembro</b><button type="button" class="seta" disabled aria-label="Dia seguinte">›</button></span>' + (estreita ? '' : '<span class="ds-meta">Meta do dia: 6 guarnições, 3 ativadas</span>') + '</div>' +
      '<div class="ds-grade" style="grid-auto-flow:row dense;grid-template-columns:repeat(' + cols + ',minmax(0,1fr))">' + html + '</div>';
    var palco = $('[data-vp-palco]'), cabe = palco.clientWidth, esc = Math.min(1, cabe / W);
    tela.style.transform = esc < 1 ? 'scale(' + esc + ')' : '';
    palco.style.height = Math.ceil(tela.offsetHeight * esc) + 'px';
    $('[data-vp-saida]').textContent = W + ' px';
    $('[data-vp-leitura]').textContent = (cols === 1 ? '1 coluna' : cols + ' colunas') + (largos.length ? '. Ocupam mais de uma coluna: ' + largos.join(', ') + '.' : cols > 1 ? '. Cada painel numa coluna.' : '.') + (rolam.length ? ' Rolam de lado: ' + rolam.join(', ') + '.' : '') + (esc < 1 ? ' Mostrada a ' + Math.round(esc * 100) + '%.' : '');
    $$('[data-vp-prontas] button').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.w === W)); });
  }
  $('[data-vp-prontas]').innerHTML = [[390, 'Celular'], [768, 'Tablet'], [1024, '1024'], [1280, '1280'], [1440, '1440'], [1920, '1920']].map(function (x) { return '<button type="button" data-w="' + x[0] + '" aria-pressed="false">' + x[1] + '</button>'; }).join('');
  $('[data-vp]').addEventListener('input', vp);
  $('[data-vp-prontas]').addEventListener('click', function (e) { var b = e.target.closest('[data-w]'); if (!b) return; $('[data-vp]').value = b.dataset.w; vp(); });
  window.addEventListener('resize', vp);
  reguaHero(); casos(); tudo(); vp();
})();
