// Painel do mês das escalas: o mockup funciona de verdade sobre um dezembro inventado da unidade.
// Ligar e desligar serviços e estados muda o gráfico, a frase do mês e o detalhe; o mês e as unidades de baixo também.
(function () {
  'use strict';

  // ---------------- as escolhas da prancha (as propostas da CONCEPÇÃO e a do celular)
  var REC = { media: 'com', detalhe: 'painel', eixo: 'marcado', cel: 'deitado' };
  var E = {
    media: REC.media, detalhe: REC.detalhe, eixo: REC.eixo, cel: REC.cel,
    mes: 11, // dezembro (0 a 11)
    deBaixo: false,
    // o Expediente e o Sobreaviso ("Não usa escala nem guarnição") vêm desligados por padrão
    servs: { pronto: true, saldo: true, jes: true, pes: true, bioma: true, exp: false, sob: false },
    estados: { rascunho: true, previa: true, publicada: true, retificada: true },
    dia: null, // o dia marcado (número do dia)
    hover: null,
    ui: { pc: {}, cel: {} },
    nasce: true
  };

  var SERV = [
    { id: 'pronto', nome: 'Pronto', cor: '#2F8F5B', escala: 'ordinaria' },
    { id: 'saldo', nome: 'Saldo', cor: '#2B7BB9', escala: 'ordinaria' },
    { id: 'jes', nome: 'JES', cor: '#6E56A8', escala: 'jes' },
    { id: 'pes', nome: 'PE Seguro', cor: '#3C5F9C', escala: 'pes' },
    { id: 'bioma', nome: 'Bioma', cor: '#C08A1E', escala: 'bioma' },
    { id: 'exp', nome: 'Expediente', cor: '#8A94A1', semEscala: true },
    { id: 'sob', nome: 'Sobreaviso', cor: '#5B6675', semEscala: true }
  ];
  var ESCALAS = {
    ordinaria: { nome: 'Escala ordinária', estado: 'publicada' },
    jes: { nome: 'Escala JES', estado: 'rascunho' },
    pes: { nome: 'PE Seguro', estado: 'previa' },
    bioma: { nome: 'Operação Bioma', estado: 'retificada' }
  };
  var ESTADOS = [['rascunho', 'Rascunho'], ['previa', 'Prévia'], ['publicada', 'Publicada'], ['retificada', 'Retificada']];
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var SEMANA_LONGA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var FERIADOS = { 11: { 8: 'Nossa Senhora da Conceição', 25: 'Natal' }, 10: { 2: 'Finados', 15: 'Proclamação da República', 20: 'Consciência Negra' }, 0: { 1: 'Confraternização Universal' } };

  // ---------------- o mês inventado: horas e militares por dia e por serviço, com uma semente por mês
  function lcg(seed) { return function () { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
  var cacheMes = {};
  function dadosDoMes(mes, deBaixo) {
    var chave = mes + ':' + deBaixo; if (cacheMes[chave]) return cacheMes[chave];
    var r = lcg(2026 * 31 + mes * 7 + 3), ano = 2026, n = new Date(ano, mes + 1, 0).getDate(), dias = [];
    var fer = FERIADOS[mes] || {};
    for (var d = 1; d <= n; d++) {
      var wd = new Date(ano, mes, d).getDay(), fds = wd === 0 || wd === 6, feriado = fer[d] || null, folga = fds || !!feriado, m = {};
      // militares distintos por serviço; as horas vêm do turno (12 h no Pronto, Saldo, JES e PE Seguro; 8 h na diária do Bioma e no expediente; 24 h no sobreaviso)
      m.pronto = 10 + Math.floor(r() * 3);
      m.saldo = folga ? 0 : Math.floor(r() * 3);
      m.jes = folga ? 2 + Math.floor(r() * 3) : Math.floor(r() * 2.2);
      m.pes = folga ? 3 + Math.floor(r() * 2) : (r() < .15 ? 1 : 0);
      m.bioma = d >= 14 && d <= 18 && !fds ? 2 : 0;
      m.exp = folga ? 0 : 18 + Math.floor(r() * 3);
      m.sob = 2;
      if (mes === 11) {
        if (d === 24) { m.pronto = 8; m.saldo = 0; m.jes = 0; m.pes = 0; } // a véspera de Natal: o dia mais vazio
        if (d === 6) { m.jes = 2; m.pes = 3; }
        if (d === 12) { m.pronto = 12; m.jes = 4; m.pes = 4; } // o sábado mais cheio
        if (d === 31) { m.pronto = 9; m.jes = 1; }
      }
      if (deBaixo) { // as três unidades de baixo somam, por nome, como a legenda da Grade faz
        m.pronto += 24 + Math.floor(r() * 5); m.saldo += folga ? 0 : 2 + Math.floor(r() * 3); m.jes += folga ? 3 : 1; m.pes += folga ? 4 : 0; m.exp += folga ? 0 : 40; m.sob += 4;
      }
      var horas = { pronto: m.pronto * 12, saldo: m.saldo * 12, jes: m.jes * 12, pes: m.pes * 12, bioma: m.bioma * 8, exp: m.exp * 8, sob: m.sob * 24 };
      dias.push({ d: d, wd: wd, fds: fds, fer: feriado, m: m, h: horas });
    }
    return (cacheMes[chave] = dias);
  }

  // ---------------- o que entra no gráfico agora
  function servicoEntra(s) { return E.servs[s.id] && (s.semEscala || E.estados[ESCALAS[s.escala].estado]); }
  function visiveis() { return SERV.filter(servicoEntra); }
  function calculo() {
    var dias = dadosDoMes(E.mes, E.deBaixo), vs = visiveis(), total = 0, soma = 0, porDia = [], max = 0, maxD = null, minD = null, min = Infinity, porServ = {};
    SERV.forEach(function (s) { porServ[s.id] = 0; });
    dias.forEach(function (dia) {
      var h = 0, mil = 0;
      vs.forEach(function (s) { h += dia.h[s.id]; mil += dia.m[s.id]; });
      SERV.forEach(function (s) { porServ[s.id] += dia.h[s.id]; });
      porDia.push({ dia: dia, h: h, mil: mil });
      total += h;
      if (h > max) { max = h; maxD = dia.d; }
      if (h < min) { min = h; minD = dia.d; }
    });
    var media = dias.length ? total / dias.length : 0;
    // o teto do eixo: um passo redondo acima do maior dia
    var passo = max > 1200 ? 400 : max > 600 ? 200 : max > 300 ? 100 : 50, teto = Math.max(passo, Math.ceil((max * 1.08) / passo) * passo);
    return { dias: porDia, vs: vs, total: total, media: media, max: max, maxD: maxD, min: min, minD: minD, teto: teto, passo: passo, porServ: porServ };
  }
  var fmt = function (n) { return Math.round(n).toLocaleString('pt-BR'); };
  var horas = function (n) { return fmt(n) + ' h'; };
  function nomeDoDia(dia, longo) { return (longo ? SEMANA_LONGA[dia.wd] : SEMANA[dia.wd]) + ' ' + dia.d; }
  var pct = function (a, b) { return b ? (100 * a / b) : 0; };

  // ---------------- as peças
  function icone(nome) {
    var P = { seta: '<path d="m15 6-6 6 6 6"/>', seta2: '<path d="m9 6 6 6-6 6"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', rede: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="15" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><path d="M6 9v6a3 3 0 0 0 3 3h6M18 9v6"/>', visto: '<path d="m5 12 4 4L19 6"/>', grade: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v16"/>', dia: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>' };
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[nome] + '</svg>';
  }
  function cabecalho(fr) {
    return '<div class="pm-cab"><h1>Painel do mês</h1>' +
      '<div class="pm-mes" role="group" aria-label="Mês"><button type="button" data-mes="-1" aria-label="Mês anterior">' + icone('seta') + '</button><b>' + MESES[E.mes] + ' de 2026</b><button type="button" data-mes="1" aria-label="Próximo mês">' + icone('seta2') + '</button></div>' +
      '<button type="button" class="pm-debaixo" aria-pressed="' + E.deBaixo + '" data-debaixo title="Unidades subordinadas">' + icone('rede') + '<span class="t">Unidades subordinadas</span></button></div>';
  }
  function leitura(c) {
    if (!c.vs.length) return '<p class="pm-leitura"><span class="vazio">Nenhum serviço ligado. Ligue um serviço abaixo para ver o mês.</span></p>';
    if (!c.total) return '<p class="pm-leitura"><span class="vazio">Nada lançado em ' + MESES[E.mes] + ' nos serviços ligados.</span></p>';
    var dMax = c.dias[c.maxD - 1].dia, dMin = c.dias[c.minD - 1].dia;
    var botao = function (dia, h) { return '<button type="button" data-dia="' + dia.d + '" aria-pressed="' + (E.dia === dia.d) + '">' + nomeDoDia(dia) + '</button> (' + horas(h) + ')'; };
    var nome = MESES[E.mes]; nome = nome.charAt(0).toUpperCase() + nome.slice(1);
    return '<p class="pm-leitura">' + nome + ' tem <b>' + horas(c.total) + '</b> lançadas, <b>' + horas(c.media) + '</b> por dia em média. O dia mais cheio é ' + botao(dMax, c.max) + '; o mais vazio, ' + botao(dMin, c.min) + '.</p>';
  }
  function filtros(fr, c) {
    var servs = SERV.map(function (s, i) {
      var fora = E.servs[s.id] && !servicoEntra(s), sep = i === 5 ? '<span class="pm-sep" aria-hidden="true"></span>' : '';
      var titulo = s.semEscala ? 'Não usa escala nem guarnição' : ESCALAS[s.escala].nome + (fora ? ' (estado desligado)' : '');
      return sep + '<button type="button" class="pm-serv' + (fora ? ' fora' : '') + '" aria-pressed="' + E.servs[s.id] + '" data-serv="' + s.id + '" style="--c:' + s.cor + '" title="' + titulo + '"><i aria-hidden="true"></i>' + s.nome + '<small>' + horas(c.porServ[s.id]) + '</small></button>';
    }).join('');
    var est = ESTADOS.map(function (e) { return '<button type="button" aria-pressed="' + E.estados[e[0]] + '" data-estado="' + e[0] + '">' + icone('visto') + e[1] + '</button>'; }).join('');
    return '<div class="pm-filtros"><div class="pm-servs" role="group" aria-label="Serviços no gráfico">' + servs + '</div>' +
      '<div class="pm-grupo"><span>Escala</span><span class="pm-seg" role="group" aria-label="Estado da escala">' + est + '</span></div></div>';
  }
  function dica(c, d) {
    var x = c.dias[d - 1], linhas = c.vs.filter(function (s) { return x.dia.h[s.id] > 0; }).map(function (s) { return '<li><i style="--c:' + s.cor + '"></i><span>' + s.nome + '</span><span>' + horas(x.dia.h[s.id]) + '</span></li>'; }).join('');
    var nome = nomeDoDia(x.dia, true); nome = nome.charAt(0).toUpperCase() + nome.slice(1);
    return '<b>' + nome + (x.dia.fer ? ' · ' + x.dia.fer : '') + '</b>' + horas(x.h) + ' em ' + x.mil + (x.mil === 1 ? ' militar' : ' militares') + (linhas ? '<ul>' + linhas + '</ul>' : '');
  }
  function grafico(fr, c) {
    if (!c.vs.length || !c.total) return '<div class="pm-vazio"><b>' + (c.vs.length ? 'Nada lançado neste mês' : 'Ligue um serviço') + '</b><span>' + (c.vs.length ? 'Nos serviços ligados, nenhuma hora em ' + MESES[E.mes] + '.' : 'Os serviços ficam na linha acima; o Expediente e o Sobreaviso vêm desligados.') + '</span></div>';
    var alt = fr === 'cel' ? 260 : 360, ticks = '', grade = '';
    for (var t = c.passo; t <= c.teto; t += c.passo) { var b = pct(t, c.teto); ticks += '<span style="bottom:' + b + '%">' + fmt(t) + '</span>'; grade += '<div class="pm-grade" style="bottom:' + b + '%"></div>'; }
    var cols = c.dias.map(function (x, i) {
      var fatias = c.vs.map(function (s) { return '<div class="pm-fatia" style="--c:' + s.cor + ';height:' + pct(x.dia.h[s.id], c.teto) + '%;--i:' + i + '"></div>'; }).join('');
      var cls = 'pm-col' + (x.dia.fds ? ' fds' : '') + (E.dia === x.dia.d ? ' on' : '') + (x.dia.d === c.maxD ? ' pico' : x.dia.d === c.minD ? ' vale' : '');
      return '<button type="button" class="' + cls + '" style="--h-barra:' + pct(x.h, c.teto) + '%" data-col="' + x.dia.d + '" aria-pressed="' + (E.dia === x.dia.d) + '" aria-label="' + nomeDoDia(x.dia, true) + ', ' + horas(x.h) + '"><div class="pm-barra">' + fatias + '</div><span class="pm-topo-h" aria-hidden="true">' + fmt(x.h) + '</span></button>';
    }).join('');
    var eixo = c.dias.map(function (x) { return '<div class="pm-dia' + (x.dia.fds ? ' fds' : '') + (x.dia.fer ? ' fer' : '') + '"' + (x.dia.fer ? ' title="' + x.dia.fer + '"' : '') + '>' + x.dia.d + '<small>' + SEMANA[x.dia.wd] + '</small></div>'; }).join('');
    var media = '<div class="pm-media' + (E.media === 'com' ? '' : ' off') + '" style="bottom:' + pct(c.media, c.teto) + '%"><span>média ' + horas(c.media) + '</span></div>';
    return '<div class="pm-graf' + (E.eixo === 'liso' ? ' liso' : '') + '" style="--alt:' + alt + 'px"><div class="pm-eixo-y" aria-hidden="true">' + ticks + '</div><div class="pm-plano">' + grade + media + '<div class="pm-cols" data-cols>' + cols + '</div><div class="pm-dica" data-dica role="tooltip"></div></div><div class="pm-eixo-x" aria-hidden="true">' + eixo + '</div></div>' + pe(c);
  }
  function pe(c) {
    var fer = c.dias.filter(function (x) { return x.dia.fer; }).map(function (x) { return x.dia.d + ' (' + x.dia.fer + ')'; }).join(' e ');
    return '<div class="pm-pe">' + (E.media === 'com' ? '<span><i class="tr"></i>média do mês</span>' : '') + (E.eixo === 'marcado' ? '<span><i class="q"></i>sábado e domingo</span>' + (fer ? '<span><i class="p"></i>feriado: ' + fer + '</span>' : '') : '') + '<span>Dia de serviço: das 08h às 08h.</span></div>';
  }
  function lista(c) {
    if (!c.vs.length || !c.total) return grafico('cel', c);
    var linhas = c.dias.map(function (x, i) {
      var fatias = c.vs.filter(function (s) { return x.dia.h[s.id] > 0; }).map(function (s) { return '<i style="--c:' + s.cor + ';--w:' + pct(x.dia.h[s.id], c.teto) + '%;--i:' + i + '"></i>'; }).join('');
      var cls = 'pm-linha' + (x.dia.fds ? ' fds' : '') + (E.dia === x.dia.d ? ' on' : '') + (x.dia.d === c.maxD ? ' pico' : x.dia.d === c.minD ? ' vale' : '');
      return '<button type="button" class="' + cls + '" data-col="' + x.dia.d + '" aria-pressed="' + (E.dia === x.dia.d) + '" aria-label="' + nomeDoDia(x.dia, true) + ', ' + horas(x.h) + '"><span class="d">' + x.dia.d + '<small>' + SEMANA[x.dia.wd] + '</small>' + (x.dia.fer ? '<span class="pt" title="' + x.dia.fer + '"></span>' : '') + '</span><span class="trilho">' + fatias + (E.media === 'com' ? '<span class="med" style="--x:' + pct(c.media, c.teto) + '%"></span>' : '') + '</span><span class="h">' + fmt(x.h) + '</span></button>';
    }).join('');
    return '<div class="pm-lista' + (E.eixo === 'liso' ? ' liso' : '') + '">' + linhas + '</div>' + pe(c);
  }
  function painel(fr, c) {
    var x = c.dias[E.dia - 1], dif = x.h - c.media, cls = dif >= 0 ? ' mais' : '';
    var itens = c.vs.filter(function (s) { return x.dia.h[s.id] > 0; }).map(function (s) {
      var mil = x.dia.m[s.id];
      return '<li><i style="--c:' + s.cor + '"></i><span>' + s.nome + '</span><span class="h">' + horas(x.dia.h[s.id]) + ' <small>· ' + mil + (mil === 1 ? ' militar' : ' militares') + '</small></span><span class="faixa"><i style="--w:' + pct(x.dia.h[s.id], x.h) + '%;background:' + s.cor + '"></i></span></li>';
    }).join('');
    var nav = '<button type="button" data-dia="' + (E.dia - 1) + '" aria-label="Dia anterior"' + (E.dia === 1 ? ' disabled' : '') + '>' + icone('seta') + '</button><button type="button" data-dia="' + (E.dia + 1) + '" aria-label="Próximo dia"' + (E.dia === c.dias.length ? ' disabled' : '') + '>' + icone('seta2') + '</button>';
    var semana = SEMANA_LONGA[x.dia.wd]; semana = semana.charAt(0).toUpperCase() + semana.slice(1);
    return '<div class="pm-painel" role="region" aria-label="Detalhe do dia"><div class="cab"><h2>' + semana + ', ' + x.dia.d + ' de ' + MESES[E.mes] + (x.dia.fer ? '<small class="fer">' + x.dia.fer + '</small>' : '<small>das 08h às 08h do dia seguinte</small>') + '</h2>' + nav + '<button type="button" data-fecha aria-label="Fechar">' + icone('x') + '</button></div>' +
      '<div class="num"><b>' + horas(x.h) + '</b><span>' + x.mil + ' militares</span><span class="dif' + cls + '">' + (dif >= 0 ? '+' : '−') + horas(Math.abs(dif)) + ' da média</span></div>' +
      (itens ? '<ul>' + itens + '</ul>' : '<p class="nota">Nada lançado neste dia nos serviços ligados.</p>') +
      '<p class="nota">Conta o que a unidade lançou nas escalas dela' + (E.deBaixo ? ' e nas das unidades subordinadas' : '') + '; o militar que faz o serviço vale pela permuta, e o afastado com serviço lançado conta nas horas.</p>' +
      '<div class="acoes"><a href="#tela">' + icone('grade') + 'Ver na Grade</a><a href="#tela">' + icone('dia') + 'Efetivo do dia</a></div></div>';
  }
  function tela(fr) {
    var c = calculo();
    var lado = '<nav class="pm-lado" aria-label="Escalas"><div class="pm-casa"><img src="../img/brasao-2gb.png" alt=""><div><b>2º GB</b><small>Sistema de Gestão - 2º GB</small></div></div>' +
      ['Grade geral', ['Painel do mês', true], 'Escala do mês', 'Efetivo por dia', 'Oficiais', 'Voluntariado', 'Cotas', 'Militares', 'Turnos', 'Escalas', 'Feriados', 'Configurações da escala'].map(function (m) { return Array.isArray(m) ? '<a href="#tela" class="on" aria-current="page">' + m[0] + '</a>' : '<a href="#tela">' + m + '</a>'; }).join('') + '</nav>';
    var topo = fr === 'cel' ? '<div class="pm-topo"><span class="pm-menu" aria-hidden="true">≡</span><span class="n on">2º GB</span><span class="quem"><i>A</i></span></div>'
      : '<div class="pm-topo"><span class="n">CBMPE</span>›<span class="n">DGO</span>›<span class="n">DInter/1</span>›<span class="n on">2º GB</span><span class="quem"><i>A</i>Cb ALMEIDA</span></div>';
    var comDia = E.dia !== null && E.detalhe === 'painel' && c.total > 0;
    var corpo, folha = '';
    if (fr === 'cel') {
      var g = E.cel === 'deitado' ? lista(c) : '<div class="pm-rola">' + grafico('cel', c) + '</div>';
      corpo = '<div class="pm-corpo"><div class="pm-cartao">' + filtros(fr, c) + g + '</div></div>';
      // a folha do detalhe fica fora da área que rola, presa ao pé da tela
      if (comDia) folha = '<button type="button" class="pm-veu" data-fecha aria-label="Fechar o detalhe"></button><div class="pm-folha">' + painel(fr, c) + '</div>';
    } else {
      corpo = '<div class="pm-corpo' + (comDia ? ' com-dia' : '') + '"><div class="pm-cartao">' + filtros(fr, c) + grafico(fr, c) + '</div>' + (comDia ? painel(fr, c) : '') + '</div>';
    }
    return '<div class="pm-app">' + (fr === 'pc' ? lado : '') + '<div style="min-width:0">' + topo + '<main class="pm-main">' + cabecalho(fr) + leitura(c) + corpo + '</main></div></div>' + folha;
  }

  // ---------------- montar
  function ajustar() {
    var w = document.querySelector('[data-escala]'), pc = w && w.querySelector('.pm-pc');
    if (!pc) return; var s = Math.min(1, w.clientWidth / 1440); pc.style.transform = 'scale(' + s + ')'; w.style.height = Math.ceil(pc.offsetHeight * s) + 'px';
  }
  function escolhas() {
    var g = function (rot, chave, ops) {
      return '<div class="mf-grupo" role="radiogroup" aria-label="' + rot + '"><span class="rot">' + rot + '</span>' + ops.map(function (o) {
        return '<button type="button" role="radio" aria-checked="' + (E[chave] === o[0]) + '" data-escolha="' + chave + '" data-valor="' + o[0] + '"' + (REC[chave] === o[0] ? ' class="rec"' : '') + '>' + o[1] + '</button>'; }).join('') + '</div>';
    };
    return g('Linha da média', 'media', [['com', 'Com a linha da média'], ['sem', 'Sem a linha']]) +
      g('Detalhe do dia', 'detalhe', [['painel', 'Painel ao lado (no celular, uma folha embaixo)'], ['dica', 'Só a dica flutuante']]) +
      g('Eixo dos dias', 'eixo', [['marcado', 'Fim de semana e feriado marcados'], ['liso', 'Eixo liso']]) +
      g('Celular', 'cel', [['deitado', 'Barras deitadas, uma linha por dia'], ['lado', 'O gráfico rola de lado']]) +
      '<div class="mf-atalhos"><button type="button" class="botao discreto pequeno" data-recomeca>Recomeçar o exemplo</button></div>';
  }
  function montar() {
    document.querySelector('[data-escolhas]').innerHTML = escolhas();
    var pc = document.querySelector('[data-tela="pc"]'), cel = document.querySelector('[data-tela="cel"]');
    pc.innerHTML = tela('pc'); cel.innerHTML = tela('cel');
    ajustar();
    if (E.nasce) {
      // a entrada: as barras crescem do chão uma vez só, a primeira vez que a tela aparece
      [pc, cel].forEach(function (q) { q.classList.add('pm-nasce'); });
      requestAnimationFrame(function () { requestAnimationFrame(function () { [pc, cel].forEach(function (q) { q.classList.remove('pm-nasce'); q.classList.add('pm-vivo'); }); }); });
      E.nasce = false;
    }
  }
  function rolaAoDia(d) {
    // no gráfico que rola de lado, a coluna marcada vem para a vista
    var r = document.querySelector('[data-tela="cel"] .pm-rola'); if (!r || d === null) return;
    var col = r.querySelector('[data-col="' + d + '"]'); if (col) r.scrollLeft = Math.max(0, col.offsetLeft - r.clientWidth / 2);
  }

  document.addEventListener('click', function (e) {
    var b;
    if ((b = e.target.closest('[data-escolha]'))) { E[b.dataset.escolha] = b.dataset.valor; montar(); return; }
    if (e.target.closest('[data-recomeca]')) { E.mes = 11; E.deBaixo = false; E.dia = null; E.servs = { pronto: true, saldo: true, jes: true, pes: true, bioma: true, exp: false, sob: false }; E.estados = { rascunho: true, previa: true, publicada: true, retificada: true }; montar(); return; }
    if (!e.target.closest('[data-tela]')) return;
    if ((b = e.target.closest('[data-mes]'))) { E.mes = (E.mes + 12 + +b.dataset.mes) % 12; E.dia = null; montar(); return; }
    if ((b = e.target.closest('[data-debaixo]'))) { E.deBaixo = !E.deBaixo; montar(); return; }
    if ((b = e.target.closest('[data-serv]'))) { E.servs[b.dataset.serv] = !E.servs[b.dataset.serv]; montar(); return; }
    if ((b = e.target.closest('[data-estado]'))) { E.estados[b.dataset.estado] = !E.estados[b.dataset.estado]; montar(); return; }
    if ((b = e.target.closest('[data-col]'))) { var d = +b.dataset.col; E.dia = E.dia === d ? null : d; montar(); rolaAoDia(E.dia); return; }
    if ((b = e.target.closest('[data-dia]'))) { var dd = +b.dataset.dia; E.dia = (b.closest('.pm-leitura') && E.dia === dd) ? null : dd; montar(); rolaAoDia(E.dia); return; }
    if (e.target.closest('[data-fecha]')) { E.dia = null; montar(); return; }
  });
  // a dica flutuante: no passar do mouse ou no foco da coluna
  function mostrarDica(col) {
    var plano = col.closest('.pm-plano'), dica = plano && plano.querySelector('[data-dica]'); if (!dica) return;
    dica.innerHTML = dica_html(+col.dataset.col);
    var r = col.getBoundingClientRect(), p = plano.getBoundingClientRect(), s = r.width / col.offsetWidth || 1;
    dica.style.left = (r.left - p.left) / s + col.offsetWidth / 2 + 'px';
    dica.style.top = (col.offsetHeight - parseFloat(col.style.getPropertyValue('--h-barra')) / 100 * col.offsetHeight) + 'px';
    dica.classList.add('ver');
  }
  function dica_html(d) { return dica(calculo(), d); }
  function esconderDica(col) { var plano = col.closest('.pm-plano'), dica = plano && plano.querySelector('[data-dica]'); if (dica) dica.classList.remove('ver'); }
  document.addEventListener('mouseover', function (e) { var col = e.target.closest('.pm-col'); if (col) mostrarDica(col); });
  document.addEventListener('mouseout', function (e) { var col = e.target.closest('.pm-col'); if (col && !col.contains(e.relatedTarget)) esconderDica(col); });
  document.addEventListener('focusin', function (e) { var col = e.target.closest('.pm-col'); if (col) mostrarDica(col); });
  document.addEventListener('focusout', function (e) { var col = e.target.closest('.pm-col'); if (col) esconderDica(col); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && E.dia !== null) { E.dia = null; montar(); } });
  window.addEventListener('resize', ajustar);
  montar();
})();
