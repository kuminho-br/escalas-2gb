// Visualização de escalas e o documento (itens 158 a 161). O mockup funciona sobre um dezembro inventado da 1ª SB:
// o Efetivo do dia navega pelos dias e gera o PDF, a Grade só leitura navega pelo mês, a escala aberta obedece ao cadastro
// e o documento muda com o estado da escala e com os dois campos do cadastro. Nomes e matrículas são inventados.
(function () {
  'use strict';

  var HOJE = 8; // terça, 8 de dezembro de 2026
  var SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var SEM_L = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var FERIADOS = { 25: 'Natal' };
  var COR = { Pronto: '#2F8F5B', JES: '#6E56A8', Saldo: '#2B7BB9', Defensoria: '#8C4A7A', 'PE Seguro': '#3C5F9C' };
  var wd = function (d) { return new Date(2026, 11, d).getDay(); };
  var fds = function (d) { var w = wd(d); return w === 0 || w === 6; };
  var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  var diaL = function (d) { return cap(SEM_L[wd(d)]) + ', ' + d + ' de dezembro de 2026'; };
  var diaC = function (d) { return SEM[wd(d)] + ' ' + d + ' dez'; };
  var dd = function (d) { return (d < 10 ? '0' : '') + d + '/12/2026'; };
  var calmo = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var I = {
    esq: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    dir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
    baixo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
    pdf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 15h6M9 11h2"/></svg>',
    gira: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.2-8.56"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    cheia: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
    arvore: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="6" rx="1"/><rect x="14" y="15" width="7" height="6" rx="1"/><path d="M6.5 9v9h7.5"/></svg>',
    cad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
  };

  // os militares inventados da 1ª SB
  var NOMES = ['BARRETO', 'ALMEIDA', 'FARIAS', 'MORAES', 'VIEIRA', 'PINTO', 'LIMA', 'COSTA', 'TAVARES', 'DUARTE', 'MACEDO', 'QUEIROZ', 'SALES', 'GALVÃO', 'PRADO', 'CARDOSO', 'XAVIER', 'AZEVEDO', 'FONSECA', 'BRANDÃO'];
  var POSTOS = ['2º Sgt', 'CB', 'SD', 'CB', '3º Sgt', 'SD', 'CB', '1º Sgt', 'SD', 'ST', 'CB', 'SD', 'SD', 'SD', 'CB', '3º Sgt', 'SD', 'CB', 'SD', 'CB'];
  var M = NOMES.map(function (n, i) { return { posto: POSTOS[i], nome: n, mat: '1' + ('0000' + (2300 + i * 37)).slice(-5) + '-' + ((i * 7) % 10) }; });
  var quem = function (i) { return M[((i % M.length) + M.length) % M.length]; };

  // ---------- 158: o efetivo do dia ----------
  // as guarnições de um dia: por turno, com quem está em cada função. Varia com o dia para a navegação ter vida.
  function efetivoDoDia(d) {
    var k = d * 3, uteis = !fds(d) && !FERIADOS[d];
    var g = function (nome, desc, viatura, ordem, ativada, escala, estado, lug) { return { nome: nome, desc: desc, viatura: viatura, ordem: ordem, ativada: ativada, escala: escala, estado: estado, lugares: lug }; };
    var L = function (fn, i, serv, vaga) { return vaga ? { fn: fn, vaga: true } : { fn: fn, m: quem(i), serv: serv || 'Pronto' }; };
    var turnoA = [
      g('ABT-01', 'Auto bomba tanque', 'ABT 01', 1, true, 'Escala ordinária', 'publicada', [L('Chefe', k), L('Motorista', k + 3), L('Socorrista', k + 1), L('Socorrista', k + 2)]),
      g('APH-02', 'Atendimento pré-hospitalar', 'UR 02', 2, true, 'Escala ordinária', 'publicada', [L('Chefe', k + 4), L('Motorista', k + 5), L('Socorrista', k + 6)]),
      g('ACO-03', 'Auto combate a ocorrências', 'ACO 03', 3, d % 4 !== 0, 'Escala ordinária', 'publicada', [L('Chefe', k + 9), L('Motorista', k + 8), d % 4 === 0 ? L('Socorrista', 0, null, true) : L('Socorrista', k + 7)])
    ];
    if (uteis) turnoA.push(g('Defensoria Pública', 'Posto na Defensoria · 7h às 19h', null, null, true, 'Escala Defensoria', 'publicada', [L('Chefe', k + 12, 'Defensoria'), L('Auxiliar', k + 13, 'Defensoria')]));
    var turnoB = [
      g('ABT-01', 'Auto bomba tanque', 'ABT 01', 1, true, 'Escala ordinária', 'publicada', [L('Chefe', k + 7), L('Motorista', k + 10), L('Socorrista', k + 11), L('Socorrista', k + 14)]),
      g('APH-02', 'Atendimento pré-hospitalar', 'UR 02', 2, true, 'Escala JES', 'previa', [L('Chefe', k + 15, 'JES'), L('Motorista', k + 16, 'JES'), L('Socorrista', k + 17, 'JES')])
    ];
    return { turnos: [{ letra: 'A', ini: '8h', fim: '20h', de: 0, ate: 50, guar: turnoA }, { letra: 'B', ini: '20h', fim: '8h de ' + diaC(d === 31 ? 1 : d + 1).replace(' dez', d === 31 ? ' jan' : ''), de: 50, ate: 50, guar: turnoB }] };
  }
  var E1 = { dia: HOJE, uni: '1ª SB', cen: 'normal', doc: null, gerando: false, hist: [
    { tipo: 'Efetivo do dia', de: diaC(7), quando: 'ontem, 7/12 às 7:52', por: '2º Sgt BARRETO', previa: false },
    { tipo: 'Escala ordinária', de: 'dezembro', quando: '28/11 às 16:10', por: '1º Sgt COSTA', previa: false },
    { tipo: 'Escala JES', de: 'dezembro', quando: '27/11 às 9:31', por: '1º Sgt COSTA', previa: true }
  ] };

  function lado(ativo, fr) {
    var itens = [['Minha escala', 'minha'], ['Escalas', 'escalas'], ['Grade', 'grade', true], ['Efetivo do dia', 'efetivo', true]];
    return '<nav class="vz-lado" aria-label="Menu"><div class="vz-casa"><img src="../img/brasao-2gb.png" alt=""><div><b>1ª SB</b><small>Sistema de Gestão - 2º GB</small></div></div><div class="vz-mod">Visualização de escalas</div>' +
      itens.map(function (x) { return '<a href="#' + (x[1] === 'grade' ? 'grade' : x[1] === 'efetivo' ? 'efetivo' : 'efetivo') + '" class="' + (x[1] === ativo ? 'on ' : '') + (x[2] ? 'nova' : '') + '"' + (x[1] === ativo ? ' aria-current="page"' : '') + '>' + x[0] + '</a>'; }).join('') + '</nav>';
  }
  function topo(fr) {
    return fr === 'cel' ? '<div class="vz-topo"><span class="vz-menu" aria-hidden="true">≡</span><span class="n on">1ª SB</span><span class="quem"><i>A</i></span></div>'
      : '<div class="vz-topo"><span class="n">CBMPE</span>›<span class="n">DGO</span>›<span class="n">DInter/1</span>›<span class="n">2º GB</span>›<span class="n on">1ª SB</span><span class="quem"><i>A</i>Cb ALMEIDA</span></div>';
  }
  var etq = function (estado, retif) { return estado === 'previa' ? '<span class="vz-etq previa">Prévia</span>' : (retif ? '<span class="vz-etq retif">Em retificação</span>' : '<span class="vz-etq">Publicada</span>'); };

  function telaEfetivo(fr) {
    var d = E1.dia, ef = efetivoDoDia(d), vazio = E1.cen === 'semescala';
    var seg = ef.turnos.map(function (t) { return t.guar; }).reduce(function (a, b) { return a.concat(b); }, []);
    var ativadas = seg.filter(function (g) { return g.ativada; }).length, militares = 0, vagas = 0;
    seg.forEach(function (g) { g.lugares.forEach(function (l) { if (l.vaga) vagas++; else militares++; }); });
    var temPrevia = seg.some(function (g) { return g.estado === 'previa'; });
    var cab = '<div class="vz-cab"><h1>Efetivo do dia</h1>' +
      '<div class="vz-campo"><label>Unidade</label><button type="button" class="vz-sel" data-uni>' + E1.uni + I.baixo + '</button></div>' +
      '<div class="vz-campo"><label>Dia de serviço</label><div class="vz-nav"><button type="button" aria-label="Dia anterior" data-dia="-1">' + I.esq + '</button><b class="' + (fds(d) || FERIADOS[d] ? 'fds' : '') + '">' + cap(diaC(d)) + '</b><button type="button" aria-label="Dia seguinte" data-dia="1">' + I.dir + '</button></div></div>' +
      (d !== HOJE ? '<button type="button" class="vz-hoje" data-hoje>Hoje</button>' : '') +
      '<button type="button" class="vz-bt principal' + (E1.gerando ? ' gerando' : '') + '" data-pdf>' + (E1.gerando ? I.gira + 'Gerando…' : I.pdf + 'Gerar PDF') + '</button></div>';
    var linha = '<div class="vz-dia"><span class="ext">' + diaL(d) + '</span><span class="ate">das 8h às 8h de ' + SEM[wd(d === 31 ? 1 : d + 1)] + ' ' + (d === 31 ? 1 : d + 1) + '</span>' + (FERIADOS[d] ? '<span class="fer">' + FERIADOS[d] + '</span>' : '') + (temPrevia && !vazio ? '<span class="vz-etq previa">Uma escala em prévia</span>' : '') + '</div>';
    if (vazio) return cab + linha + '<div class="vz-vazio"><b>Nenhuma escala da 1ª SB está aberta para você neste dia.</b><span>A prévia só aparece para a unidade e as de baixo; a publicada, para toda a corporação.</span></div>';
    var resumo = '<div class="vz-resumo"><span><b>' + ativadas + '</b>guarnições ativadas</span><span><b>' + militares + '</b>militares de serviço</span>' + (vagas ? '<span class="falta"><b>' + vagas + '</b>' + (vagas === 1 ? 'vaga aberta' : 'vagas abertas') + '</span>' : '') + '</div>';
    var turnos = ef.turnos.map(function (t, ti) {
      var n = t.guar.filter(function (g) { return g.ativada; }).length;
      return '<section class="vz-turno" aria-label="Turno ' + t.letra + '"><div class="vz-turno-cab"><h2>Turno ' + t.letra + '</h2><span class="hor">' + t.ini + ' às ' + t.fim + '</span><span class="conta">' + n + ' de ' + t.guar.length + ' guarnições ativadas</span></div>' +
        '<div class="vz-regua" aria-hidden="true"><i style="--de:' + t.de + '%;--ate:' + t.ate + '%"></i></div>' +
        '<div class="vz-cards">' + t.guar.map(function (g, gi) { return cardGuar(g, ti * 4 + gi); }).join('') + '</div></section>';
    }).join('');
    var fonte = '<div class="vz-fonte"><span>Escalas do dia:</span><span class="vz-etq"><i style="--cor:' + COR.Pronto + '"></i>Escala ordinária · Publicada</span><span class="vz-etq previa"><i style="--cor:' + COR.JES + '"></i>Escala JES · Prévia</span>' + (!fds(d) && !FERIADOS[d] ? '<span class="vz-etq"><i style="--cor:' + COR.Defensoria + '"></i>Escala Defensoria · Publicada</span>' : '') + '</div>';
    var doc = E1.doc ? painelDoc(fr) : '';
    return cab + linha + resumo + turnos + fonte + doc;
  }
  function cardGuar(g, i) {
    var sit = g.ativada ? '<span class="vz-etq ok">Ativada</span>' : '<span class="vz-etq cinza">Não ativada</span>';
    var lug = g.lugares.map(function (l) {
      if (l.vaga) return '<div class="vz-lug vaga"><span class="fn">' + l.fn + '</span><span class="pat"></span><b>vaga</b><span class="mat"></span></div>';
      return '<div class="vz-lug"><span class="fn">' + l.fn + '</span><span class="pat">' + l.m.posto + '</span><b><i style="--cor:' + COR[l.serv] + '" title="' + l.serv + '"></i>' + l.m.nome + '</b><span class="mat">' + l.m.mat + '</span></div>';
    }).join('');
    return '<article class="vz-card' + (g.ativada ? '' : ' off') + '" style="--i:' + i + '"><div class="cab"><b>' + g.nome + '</b>' + sit + '<small>' + g.desc + (g.viatura ? ' · ' + g.viatura : '') + (g.estado === 'previa' ? ' · <span style="color:var(--pendencia);font-weight:600">' + g.escala + ', prévia</span>' : '') + '</small></div><div>' + lug + '</div></article>';
  }
  function painelDoc(fr) {
    var d = E1.dia;
    var hist = E1.hist.map(function (h) { return '<li' + (h.previa ? ' class="previa"' : '') + '>' + I.doc + '<b>' + h.tipo + ' · ' + h.de + '</b><small>' + h.quando + ', por ' + h.por + '</small><a href="#efetivo">Abrir</a></li>'; }).join('');
    return '<div class="vz-doc" data-fecha-fundo><div role="dialog" aria-label="Documento"><button type="button" class="x" aria-label="Fechar" data-fecha>' + I.x + '</button><h2>Documento em PDF</h2>' +
      '<div class="vz-pronto"><span class="selo">' + I.ok + '</span><b>Efetivo do dia · ' + diaC(d) + '</b><small>Gerado agora, por você. Fica guardado aqui e na unidade.</small><button type="button" class="vz-bt principal">' + I.pdf + 'Baixar o PDF</button></div>' +
      '<div class="vz-hist"><h3>Já gerados da 1ª SB</h3><ul>' + hist + '</ul></div></div></div>';
  }

  // ---------- 159: a Grade só leitura ----------
  // os filtros e o painel do dia são os da Grade da Confecção; saem o "Em lote", as permutas e a ficha ao clicar no nome
  var E2 = { mes: 'Dezembro de 2026', equipes: {}, semAfastados: false, deBaixo: false, escolhida: null };
  var EQUIPES = [{ chave: 'alfa', nome: 'Equipe Alfa', de: 0, ate: 5 }, { chave: 'bravo', nome: 'Equipe Bravo', de: 5, ate: 10 }, { chave: 'adm', nome: 'Adm', de: 12, ate: 15 }];
  var CNH = { 0: 'B', 1: null, 2: 'D', 3: 'B', 4: 'C', 5: 'E', 6: null, 7: 'B', 8: null, 9: 'B', 12: null, 13: 'B', 14: null };
  // a célula de um militar num dia: a letra do turno na cor do serviço; afastamento sem o tipo; prévia tracejada
  function celula(i, d) {
    if (i === 3 && d >= 14 && d <= 20) return { afast: true, ini: d === 14 };
    if (i === 9) return { afast: true, ini: d === 1 };
    if (i >= 12) { return (d + i) % 9 === 0 && !fds(d) ? { serv: 'Saldo', letra: 'A', ini: '8h', fim: '20h', escala: 'Escala ordinária', guar: 'ABT-01', fn: 'Socorrista' } : null; }
    var ciclo = (d + i) % 4;
    if (i < 5) { if (ciclo === 0) return { serv: 'Pronto', letra: 'A', ini: '8h', fim: '20h', escala: 'Escala ordinária', guar: 'ABT-01', fn: i === 0 ? 'Chefe' : 'Socorrista' }; if (ciclo === 2 && i % 2 === 0) return { serv: 'Pronto', letra: 'B', ini: '20h', fim: '8h', escala: 'Escala ordinária', guar: 'APH-02', fn: 'Socorrista' }; }
    else { if (ciclo === 1) return { serv: 'Pronto', letra: 'B', ini: '20h', fim: '8h', escala: 'Escala ordinária', guar: 'ABT-01', fn: i === 7 ? 'Chefe' : 'Socorrista' }; if (ciclo === 3 && i % 2 === 1) return { serv: 'Pronto', letra: 'A', ini: '8h', fim: '20h', escala: 'Escala ordinária', guar: 'ACO-03', fn: 'Motorista' }; }
    if ((d * 7 + i * 3) % 11 === 0 && d > 5) return { serv: 'JES', letra: 'B', previa: true, ini: '20h', fim: '8h', escala: 'Escala JES', guar: 'APH-02', fn: 'Socorrista' };
    if (i === 12 && (d === 3 || d === 17)) return { serv: 'Defensoria', letra: 'A', ini: '7h', fim: '19h', escala: 'Escala Defensoria', guar: 'Posto', fn: 'Chefe' };
    return null;
  }
  var equipeDe = function (i) { return EQUIPES.filter(function (e) { return i >= e.de && i < e.ate; })[0]; };
  function painelDoDia(fr) {
    var e = E2.escolhida; if (!e) return '';
    var m = quem(e.i), c = celula(e.i, e.d), eq = equipeDe(e.i), jornada = e.i >= 12 ? 'Adm' : 'Pronto';
    var cab = '<header><div><h2>' + m.posto + ' ' + m.nome + '</h2><p>Matrícula ' + m.mat + ', equipe ' + eq.nome.replace('Equipe ', '') + ', jornada ' + jornada + '</p>' + (CNH[e.i] ? '<span class="chip">CNH ' + CNH[e.i] + '</span>' : '') + '</div><button type="button" class="x" aria-label="Fechar" data-fecha-dia>' + I.x + '</button></header>';
    var dia = '<section class="dia"><p class="data">' + diaL(e.d) + '</p>' + (c && c.afast ? '<p class="afast">Afastado</p>' : '') + '</section>';
    var serv = '<section class="servs">' + (c && !c.afast
      ? '<div class="serv"><div class="linha"><span class="selo" style="--cor:' + COR[c.serv] + '">' + c.serv + ' ' + c.letra + '</span><span>' + c.ini + ' às ' + c.fim + '</span>' + (c.previa ? '<span class="vz-etq previa">Prévia</span>' : '') + '</div><p>' + c.escala + ' · ' + c.guar + ' · ' + c.fn + '</p></div>'
      : '<p class="nada">Sem serviço neste dia.</p>') + '</section>';
    return '<aside class="vz-painel" aria-label="Dia de ' + m.posto + ' ' + m.nome + '">' + (fr === 'cel' ? '<span class="alca" aria-hidden="true"></span>' : '') + '<div class="corpo">' + cab + dia + serv + '</div></aside>';
  }
  function telaGrade(fr) {
    var cab = '<div class="vz-cab"><h1>Grade</h1>' +
      '<div class="vz-campo"><label>Unidade</label><button type="button" class="vz-sel">1ª SB' + I.baixo + '</button></div>' +
      '<div class="vz-campo"><label>Mês</label><div class="vz-nav"><button type="button" aria-label="Mês anterior">' + I.esq + '</button><b>' + E2.mes + '</b><button type="button" aria-label="Mês seguinte">' + I.dir + '</button></div></div>' +
      (fr === 'cel' ? '' : '<div class="vz-campo"><label>Buscar militar</label><input class="vz-busca" type="search" placeholder="Nome ou matrícula"></div><div class="vz-campo"><label>Buscar outro militar</label><input class="vz-busca" type="search" placeholder="Nome ou matrícula"></div>') +
      '<button type="button" class="vz-bt' + (fr === 'cel' ? '' : ' cheia') + '" title="Tela cheia">' + I.cheia + (fr === 'cel' ? 'Tela cheia' : '') + '</button></div>';
    var ligadas = Object.keys(E2.equipes).filter(function (k) { return E2.equipes[k]; });
    var filtros = '<div class="vz-filtros"><button type="button" class="vz-alt' + (E2.deBaixo ? ' on' : '') + '" aria-pressed="' + E2.deBaixo + '" data-de-baixo>' + I.arvore + 'Unidades subordinadas</button>' +
      '<div class="vz-equipes" role="group" aria-label="Equipes">' + EQUIPES.map(function (eq) { return '<button type="button" aria-pressed="' + !!E2.equipes[eq.chave] + '" data-equipe="' + eq.chave + '">' + eq.nome + '</button>'; }).join('') + '</div>' +
      '<label class="vz-check"><input type="checkbox"' + (E2.semAfastados ? ' checked' : '') + ' data-sem-afastados> Esconder quem está afastado o mês todo</label></div>';
    var leg = '<div class="vz-legenda"><span><i style="--cor:' + COR.Pronto + '"></i>Pronto</span><span><i style="--cor:' + COR.JES + '"></i>JES</span><span><i style="--cor:' + COR.Saldo + '"></i>Saldo</span><span><i style="--cor:' + COR.Defensoria + '"></i>Defensoria</span><span><i class="previa" style="--cor:' + COR.JES + '"></i>Em prévia</span><span><i class="afast"></i>Afastado</span><span>A, B e C são os turnos</span></div>';
    var dias = []; for (var d = 1; d <= 31; d++) dias.push(d);
    var esc = E2.escolhida;
    var thead = '<thead><tr><th class="mil">Militar</th>' + dias.map(function (d) { return '<th class="' + (fds(d) ? 'fds ' : '') + (FERIADOS[d] ? 'fer ' : '') + (d === HOJE ? 'hoje' : '') + '"><button type="button" data-ver-dia="' + d + '" title="Ver o efetivo de ' + diaC(d) + '">' + SEM[wd(d)] + '<b>' + d + '</b></button></th>'; }).join('') + '</tr></thead>';
    var linhas = '';
    EQUIPES.forEach(function (eq) {
      if (ligadas.length && !E2.equipes[eq.chave]) return;
      var corpo = '';
      for (var i = eq.de; i < eq.ate; i++) {
        var m = quem(i), mesTodo = i === 9;
        if (mesTodo && E2.semAfastados) continue;
        var marcada = esc && esc.i === i;
        corpo += '<tr' + (marcada ? ' class="marcada"' : '') + '><th class="mil' + (mesTodo ? ' apagado' : '') + '"><b>' + m.posto + ' ' + m.nome + '</b><small>' + m.mat + (mesTodo ? ' · afastado o mês todo' : '') + '</small></th>' + dias.map(function (d) {
          var c = celula(i, d), cls = (fds(d) ? 'fds ' : '') + (d === HOJE ? 'hoje-col ' : '') + (esc && esc.d === d ? 'col-marcada ' : '') + (marcada && esc.d === d ? 'escolhida ' : '');
          var abre = ' data-abrir-dia="' + i + ':' + d + '"';
          if (!c) return '<td class="' + cls + '"' + abre + '></td>';
          if (c.afast) return '<td class="' + cls + 'afast' + (c.ini ? ' ini' : '') + '" title="Afastado"' + abre + '>' + (c.ini ? '<span>Afastado</span>' : '') + '</td>';
          return '<td class="' + cls + '"' + abre + '><span class="vz-cel-serv' + (c.previa ? ' previa' : '') + '" style="--cor:' + COR[c.serv] + '">' + c.letra + '</span></td>';
        }).join('') + '</tr>';
      }
      if (corpo) linhas += '<tr class="equipe"><th colspan="32">' + eq.nome + '</th></tr>' + corpo;
    });
    var tabela = '<div class="vz-grade-wrap"><table class="vz-grade">' + thead + '<tbody>' + linhas + '</tbody></table></div>';
    return cab + filtros + leg + '<div class="vz-grade-e-painel' + (esc ? ' com-painel' : '') + '">' + tabela + painelDoDia(fr) + '</div>';
  }

  // ---------- 160: a escala aberta ----------
  var E3 = { dias: 'com_escalados' };
  // a Defensoria em dezembro: só dias úteis, e só até o 21, como no modelo que você mandou
  function defensoria(d) {
    if (fds(d) || FERIADOS[d] || d > 21 || d === 8 || d === 17) return null;
    var k = d * 5;
    return [{ fn: 'Chefe', m: quem(12 + (k % 6)) }, { fn: 'Auxiliar', m: quem(12 + ((k + 3) % 6)) }];
  }
  function telaAberta(fr) {
    var cab = '<div class="vz-cab"><button type="button" class="vz-bt discreto pequeno" style="margin-right:auto">' + I.esq + 'Voltar às escalas</button><button type="button" class="vz-bt principal">' + I.pdf + 'Gerar PDF</button></div>' +
      '<h1 style="font:700 34px/1 var(--cond);letter-spacing:-.01em">Escala Defensoria Pública</h1>' +
      '<div class="vz-estado"><span class="vz-etq">Publicada</span><span>Publicada em 28/11. Dezembro de 2026.</span><span class="cad">' + I.cad + (E3.dias === 'todos' ? 'Todos os dias do mês' : 'Só os dias com escalados') + ' · todos os militares no documento</span></div>';
    var dias = [], n = 0;
    for (var d = 1; d <= 31; d++) {
      var esc = defensoria(d);
      if (!esc && E3.dias !== 'todos') continue;
      dias.push('<section class="vz-ddia' + (fds(d) ? ' fds' : '') + '" style="--i:' + (n++) + '"><div class="num' + (FERIADOS[d] ? ' fer' : '') + '"><b>' + d + '</b><small>' + SEM[wd(d)] + '</small>' + (FERIADOS[d] ? '<small style="color:var(--alerta);font-weight:600">' + FERIADOS[d] + '</small>' : '') + '</div><div class="barra"></div><div class="faixa"><small>1º turno · 7h às 19h</small>' +
        (esc ? esc.map(function (l) { return '<div class="lug"><span>' + l.fn + '</span><b>' + l.m.posto + ' ' + l.m.nome + '</b></div>'; }).join('') : '<div class="lug vazia"><span>Chefe</span><b>Sem escalado</b></div><div class="lug vazia"><span>Auxiliar</span><b>Sem escalado</b></div>') + '</div></section>');
    }
    return cab + '<div class="vz-dias">' + dias.join('') + '</div>';
  }

  // ---------- 161: o documento ----------
  var E4 = { tipo: 'mes', estado: 'publicada', militares: 'todos', dias: 'com_escalados' };
  function cabFolha(estado, quando) {
    return '<header class="vz-folha-cab"><img src="../img/brasao-cbmpe.png" alt=""><div class="inst"><span>Estado de Pernambuco</span><span>Secretaria de Defesa Social</span><b>Corpo de Bombeiros Militar de Pernambuco</b><span class="uni">1ª SB / 2º GB · Caruaru · DInter 1</span></div>' +
      '<div class="quando">' + (estado === 'previa' ? '<span class="carimbo">Prévia</span><span>pode mudar até o dia do serviço</span>' : '<b>Publicada</b><span>em ' + quando + '</span>') + '</div></header>';
  }
  var pe = function (p, n) { return '<footer class="vz-folha-pe"><span>Gerado pelo Sistema de Escalas do 2º GB em <b>09/12/2026 às 14:32</b>, por 2º Sgt BARRETO</span><span>Página ' + p + ' de ' + n + '</span></footer>'; };
  var marca = function (estado) { return estado === 'previa' ? '<div class="vz-marca" aria-hidden="true">PRÉVIA</div>' : ''; };
  var nota = function (estado) { return estado === 'previa' ? '<div class="vz-folha-nota"><b>Prévia.</b><span>Esta escala ainda pode mudar até o dia do serviço. Só quem é da 1ª SB ou das unidades de baixo recebe esta versão.</span></div>' : ''; };

  function docMes() {
    var est = E4.estado, linhas = [], diasCom = 0;
    for (var d = 1; d <= 31; d++) {
      var esc = defensoria(d);
      if (!esc && E4.dias !== 'todos') continue;
      if (esc) diasCom++;
      var cls = (fds(d) || FERIADOS[d] ? 'fds ' : '') + (esc ? '' : 'sem');
      var fn = esc || [{ fn: 'Chefe' }, { fn: 'Auxiliar' }];
      fn.forEach(function (l, i) {
        linhas.push('<tr class="' + cls + (i === 0 ? ' d1' : '') + '">' + (i === 0 ? '<td class="dia" rowspan="2"><b>' + d + '</b><small>' + SEM_L[wd(d)].replace('-feira', '') + '</small>' + (FERIADOS[d] ? '<small class="fer">' + FERIADOS[d] + '</small>' : '') + '</td><td class="tur" rowspan="2">1º turno · 7h às 19h</td>' : '') +
          '<td class="fn">' + l.fn + '</td>' + (l.m ? '<td class="pat">' + l.m.posto + '</td><td class="nome">' + l.m.nome + '</td><td class="mat">' + l.m.mat + '</td>' : '<td class="pat oco"></td><td class="nome oco"></td><td class="mat oco"></td>') + '</tr>');
      });
    }
    var corte = E4.dias === 'todos' ? 44 : 60; // quantas linhas cabem na primeira folha
    var tab = function (ls) { return '<table class="vz-tab"><thead><tr><th>Dia</th><th>Turno</th><th>Função</th><th>Grad.</th><th>Nome</th><th>Matrícula</th></tr></thead><tbody>' + ls.join('') + '</tbody></table>'; };
    var p1 = linhas.slice(0, corte), p2 = linhas.slice(corte);
    var roster = '';
    if (E4.militares === 'todos') {
      var todos = [12, 13, 14, 15, 16, 17, 18, 19].map(function (i) { return quem(i); });
      var escalados = {}; for (var x = 1; x <= 31; x++) { var e = defensoria(x); if (e) e.forEach(function (l) { escalados[l.m.nome] = true; }); }
      roster = '<section class="vz-roster"><h3>Militares da escala</h3><ul>' + todos.map(function (m) { return '<li' + (escalados[m.nome] ? '' : ' class="sem"') + '><span>' + m.posto + '</span><b>' + m.nome + '</b><small>' + m.mat + '</small></li>'; }).join('') + '</ul></section>';
    }
    var ass = '<div class="vz-folha-ass"><div class="linha"></div><b>FULANO DE TAL · Cap QOBM</b><span>Comandante da 1ª SB</span></div>';
    var tit = '<div class="vz-folha-tit"><h2>Escala Defensoria Pública Caruaru</h2><p>Dezembro de 2026 <span>· ' + (E4.dias === 'todos' ? 'todos os dias do mês' : diasCom + ' dias com escalados') + '</span></p></div>';
    var n = p2.length ? 2 : 1;
    var f1 = '<div class="vz-folha">' + marca(est) + cabFolha(est, '28/11/2026') + tit + nota(est) + tab(p1) + (n === 1 ? roster + ass : '') + pe(1, n) + '</div>';
    var f2 = n === 2 ? '<div class="vz-folha">' + marca(est) + cabFolha(est, '28/11/2026') + '<div class="vz-folha-tit"><h2>Escala Defensoria Pública Caruaru</h2><p>Dezembro de 2026 <span>· continuação</span></p></div>' + tab(p2) + roster + ass + pe(2, 2) + '</div>' : '';
    return f1 + f2;
  }
  function docDia() {
    var est = E4.estado, d = HOJE, ef = efetivoDoDia(d);
    var turnos = ef.turnos.map(function (t) {
      return '<section class="vz-doc-turno"><h3>Turno ' + t.letra + '<span>' + t.ini + ' às ' + t.fim + '</span></h3><div class="vz-doc-guar">' + t.guar.map(function (g) {
        if (!g.ativada && E4.dias !== 'todos') return '';
        return '<div class="vz-doc-g"><div class="cab"><b>' + g.nome + '</b><small>' + g.desc + (g.viatura ? ' · ' + g.viatura : '') + '</small><span class="sit' + (g.ativada ? '' : ' nao') + '">' + (g.ativada ? 'Ativada' : 'Não ativada') + '</span></div><table>' + g.lugares.map(function (l) {
          return l.vaga ? '<tr class="vaga"><td class="fn">' + l.fn + '</td><td class="pat"></td><td class="nome">vaga</td><td class="mat"></td><td class="serv"></td></tr>'
            : '<tr><td class="fn">' + l.fn + '</td><td class="pat">' + l.m.posto + '</td><td class="nome">' + l.m.nome + '</td><td class="mat">' + l.m.mat + '</td><td class="serv">' + l.serv + (g.estado === 'previa' ? ' · prévia' : '') + '</td></tr>';
        }).join('') + '</table></div>';
      }).join('') + '</div></section>';
    }).join('');
    var tit = '<div class="vz-folha-tit"><h2>Efetivo do dia · 1ª SB</h2><p>' + diaL(d) + ' <span>· das 8h às 8h de ' + SEM_L[wd(d + 1)].replace('-feira', '') + ' ' + (d + 1) + '</span></p></div>';
    var fonte = '<p style="font-size:10.5px;color:#555">Escalas do dia: Escala ordinária (publicada em 28/11), Escala JES (' + (est === 'previa' ? 'prévia' : 'publicada em 2/12') + ') e Escala Defensoria (publicada em 28/11). ' + (E4.dias === 'todos' ? 'Todas as guarnições da meta, ativadas ou não.' : 'Só as guarnições ativadas.') + '</p>';
    var ass = '<div class="vz-folha-ass"><div class="linha"></div><b>FULANO DE TAL · Cap QOBM</b><span>Comandante da 1ª SB</span></div>';
    return '<div class="vz-folha">' + marca(est) + cabFolha(est, '28/11/2026') + tit + nota(est) + turnos + fonte + ass + pe(1, 1) + '</div>';
  }
  function montarDoc() {
    var alvo = document.querySelector('[data-folhas]');
    alvo.innerHTML = '<div class="vz-folhas-fila">' + (E4.tipo === 'mes' ? docMes() : docDia()).replace(/<div class="vz-folha">/g, '<div class="vz-folha-wrap"><div class="vz-folha">').replace(/<\/footer><\/div>/g, '</footer></div></div>') + '</div>';
    ajustarFolhas();
  }

  // ---------- as escolhas, a montagem e o ajuste ----------
  function radios(rot, nome, opcoes, atual) {
    return '<div class="mf-grupo" role="radiogroup" aria-label="' + rot + '"><span class="rot">' + rot + '</span>' + opcoes.map(function (o) { return '<button type="button" role="radio" aria-checked="' + (atual === o[0]) + '" data-' + nome + '="' + o[0] + '"' + (o[2] ? ' class="rec"' : '') + '>' + o[1] + '</button>'; }).join('') + '</div>';
  }
  function montarEfetivo() {
    document.querySelector('[data-escolhas-efetivo]').innerHTML = radios('Cenário', 'cen', [['normal', 'Dia normal da 1ª SB'], ['semescala', 'Dia sem escala aberta para quem vê']], E1.cen);
    ['pc', 'cel'].forEach(function (fr) {
      var el = document.querySelector('[data-tela-efetivo="' + fr + '"]');
      el.innerHTML = '<div class="vz-app">' + lado('efetivo', fr) + '<div style="min-width:0">' + topo(fr) + '<div class="vz-main">' + telaEfetivo(fr) + '</div></div></div>';
    });
    ajustar();
  }
  function montarGrade() {
    ['pc', 'cel'].forEach(function (fr) {
      var el = document.querySelector('[data-tela-grade="' + fr + '"]');
      el.innerHTML = '<div class="vz-app">' + lado('grade', fr) + '<div style="min-width:0">' + topo(fr) + '<div class="vz-main">' + telaGrade(fr) + '</div></div></div>';
    });
    ajustar();
  }
  function montarAberta() {
    document.querySelector('[data-escolhas-aberta]').innerHTML = radios('Dias no documento (cadastro da escala)', 'dias3', [['com_escalados', 'Só os dias com escalados', true], ['todos', 'Todos os dias']], E3.dias);
    var el = document.querySelector('[data-tela-aberta="pc"]');
    el.innerHTML = '<div class="vz-app">' + lado('escalas', 'pc') + '<div style="min-width:0">' + topo('pc') + '<div class="vz-main">' + telaAberta('pc') + '</div></div></div>';
    ajustar();
  }
  function montarEscolhasDoc() {
    document.querySelector('[data-escolhas-doc]').innerHTML = radios('Documento', 'tipo', [['mes', 'A escala do mês (Defensoria, dezembro)'], ['dia', 'O efetivo do dia (ter 8 dez)']], E4.tipo) +
      radios('Estado da escala', 'estado', [['publicada', 'Publicada'], ['previa', 'Prévia']], E4.estado) +
      radios('Militares no documento', 'militares', [['todos', 'Todos os militares da escala'], ['escalados', 'Só os escalados']], E4.militares) +
      radios('Dias no documento', 'dias4', [['com_escalados', 'Só os dias com escalados'], ['todos', 'Todos os dias']], E4.dias);
  }
  function ajustar() {
    document.querySelectorAll('[data-escala]').forEach(function (w) {
      var pc = w.querySelector('.vz-pc'); if (!pc) return;
      var s = Math.min(1, w.clientWidth / 1440); pc.style.transform = 'scale(' + s + ')'; w.style.height = Math.ceil(pc.offsetHeight * s) + 'px';
    });
    ajustarFolhas();
  }
  function ajustarFolhas() {
    var fila = document.querySelector('.vz-folhas-fila'); if (!fila) return;
    var larg = fila.clientWidth, duas = larg >= 794 * 2 + 24;
    fila.querySelectorAll('.vz-folha-wrap').forEach(function (w) {
      var f = w.querySelector('.vz-folha'), alvo = duas ? (larg - 24) / 2 : Math.min(larg, 794);
      var s = alvo / 794; w.style.width = Math.floor(alvo) + 'px'; f.style.transform = 'scale(' + s + ')'; w.style.height = Math.ceil(f.offsetHeight * s) + 'px';
    });
  }

  // ---------- os toques ----------
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-cen],[data-dia],[data-hoje],[data-pdf],[data-fecha],[data-fecha-fundo],[data-ver-dia],[data-dias3],[data-tipo],[data-estado],[data-militares],[data-dias4],[data-abrir-dia],[data-fecha-dia],[data-de-baixo],[data-equipe],[data-sem-afastados]');
    if (!t) return;
    if (t.dataset.cen) { E1.cen = t.dataset.cen; E1.doc = null; montarEfetivo(); return; }
    if (t.dataset.dia) { E1.dia = Math.min(31, Math.max(1, E1.dia + Number(t.dataset.dia))); E1.doc = null; montarEfetivo(); return; }
    if ('hoje' in t.dataset) { E1.dia = HOJE; montarEfetivo(); return; }
    if ('pdf' in t.dataset) {
      if (E1.cen === 'semescala') return;
      E1.gerando = true; montarEfetivo();
      setTimeout(function () {
        E1.gerando = false; E1.doc = true;
        E1.hist.unshift({ tipo: 'Efetivo do dia', de: diaC(E1.dia), quando: 'hoje às 14:32', por: 'você', previa: false });
        if (E1.hist.length > 4) E1.hist.pop();
        montarEfetivo();
      }, calmo ? 0 : 700);
      return;
    }
    if ('fecha' in t.dataset || ('fechaFundo' in t.dataset && ev.target === t)) { E1.doc = null; montarEfetivo(); return; }
    if (t.dataset.verDia) { E1.dia = Number(t.dataset.verDia); E1.doc = null; montarEfetivo(); document.getElementById('efetivo').scrollIntoView({ behavior: calmo ? 'auto' : 'smooth', block: 'start' }); return; }
    if (t.dataset.abrirDia) { var p = t.dataset.abrirDia.split(':'); E2.escolhida = { i: Number(p[0]), d: Number(p[1]) }; montarGrade(); return; }
    if ('fechaDia' in t.dataset) { E2.escolhida = null; montarGrade(); return; }
    if ('deBaixo' in t.dataset) { E2.deBaixo = !E2.deBaixo; montarGrade(); return; }
    if (t.dataset.equipe) { E2.equipes[t.dataset.equipe] = !E2.equipes[t.dataset.equipe]; montarGrade(); return; }
    if ('semAfastados' in t.dataset) { E2.semAfastados = t.checked; montarGrade(); return; }
    if (t.dataset.dias3) { E3.dias = t.dataset.dias3; montarAberta(); return; }
    if (t.dataset.tipo) { E4.tipo = t.dataset.tipo; montarEscolhasDoc(); montarDoc(); return; }
    if (t.dataset.estado) { E4.estado = t.dataset.estado; montarEscolhasDoc(); montarDoc(); return; }
    if (t.dataset.militares) { E4.militares = t.dataset.militares; montarEscolhasDoc(); montarDoc(); return; }
    if (t.dataset.dias4) { E4.dias = t.dataset.dias4; montarEscolhasDoc(); montarDoc(); return; }
  });
  montarEfetivo(); montarGrade(); montarAberta(); montarEscolhasDoc(); montarDoc();
  addEventListener('resize', ajustar);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajustar);
})();
