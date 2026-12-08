// Painel do mês das escalas, prancha 2: o mockup funciona de verdade sobre um dezembro inventado da unidade.
// Três modos (Serviços, Guarnições, Cotas), cada um com a sua paleta; ligar e desligar itens e estados muda o gráfico no lugar,
// a frase do mês e o detalhe; o mês e as unidades de baixo também.
(function () {
  'use strict';

  // ---------------- as escolhas da prancha 1 (aprovadas em 07/12) e o estado da tela
  var REC = { media: 'com', detalhe: 'painel', eixo: 'marcado', cel: 'deitado' };
  var E = {
    media: REC.media, detalhe: REC.detalhe, eixo: REC.eixo, cel: REC.cel,
    modo: 'servicos', // servicos | guarnicoes | cotas
    unidade: 'horas', // no modo Cotas: horas | cotas (começa em horas, decisão de 07/12)
    mes: 11, // dezembro (0 a 11)
    deBaixo: false,
    // o Expediente e o Sobreaviso ("Não usa escala nem guarnição") vêm desligados por padrão
    ligados: {
      servicos: { pronto: true, saldo: true, jes: true, pes: true, bioma: true, exp: false, sob: false },
      guarnicoes: { abt: true, aph: true, aco: true, abs: true, gpes: true, gbioma: true, sem: true },
      cotas: { cjes: true, cpes: true, cbioma: true }
    },
    estados: { rascunho: true, previa: true, publicada: true, retificada: true },
    dia: null, // o dia marcado
    dir: 0 // a direção da troca de mês, para o gráfico deslizar
  };

  // ---------------- as três paletas: a dos serviços é o cadastro; as outras duas são próprias, dadas pela ordem
  var PALETA_GUAR = ['#B5452B', '#1F7A8C', '#6B7F2E', '#A23E6E', '#E07B39', '#4F6D7A', '#8E6C3B', '#3BA99C'];
  var PALETA_COTA = ['#D9480F', '#BF8B0E', '#C2185B', '#7B5E2A', '#E09F3E', '#9C2F2F', '#5C7F3A', '#B06A9E'];
  var SEM_FUNCAO = 'repeating-linear-gradient(135deg,#5B6675 0 4px,#9AA3AE 4px 8px)';

  var SERV = [
    { id: 'pronto', nome: 'Pronto', cor: '#2F8F5B', escala: 'ordinaria', turno: 12 },
    { id: 'saldo', nome: 'Saldo', cor: '#2B7BB9', escala: 'ordinaria', turno: 12 },
    { id: 'jes', nome: 'JES', cor: '#6E56A8', escala: 'jes', turno: 12 },
    { id: 'pes', nome: 'PE Seguro', cor: '#3C5F9C', escala: 'pes', turno: 12 },
    { id: 'bioma', nome: 'Bioma', cor: '#C08A1E', escala: 'bioma', turno: 8 },
    { id: 'exp', nome: 'Expediente', cor: '#8A94A1', semEscala: true, turno: 8 },
    { id: 'sob', nome: 'Sobreaviso', cor: '#5B6675', semEscala: true, turno: 24 }
  ];
  // os modelos de guarnição, na ordem da meta padrão e depois por nome; "Sem função" por último
  var GUAR = [
    { id: 'abt', nome: 'ABT', de: 'Pronto', cor: PALETA_GUAR[0] },
    { id: 'aph', nome: 'APH', de: 'Pronto', cor: PALETA_GUAR[1] },
    { id: 'aco', nome: 'ACO', de: 'Pronto', cor: PALETA_GUAR[2] },
    { id: 'abs', nome: 'ABS', de: 'Pronto, fim de semana e feriado', cor: PALETA_GUAR[3] },
    { id: 'gpes', nome: 'Posto PE Seguro', de: 'PE Seguro', cor: PALETA_GUAR[4] },
    { id: 'gbioma', nome: 'Equipe Bioma', de: 'Bioma', cor: PALETA_GUAR[5] },
    { id: 'sem', nome: 'Sem função', de: 'no turno, sem vaga', cor: SEM_FUNCAO, listrada: true }
  ];
  // as cotas do mês (serviços PJES e diária): a quantidade, as horas de uma cota e os dias com meta
  var COTAS = [
    { id: 'cjes', nome: 'JES', serv: 'jes', quantidade: 48, horas: 12, cor: PALETA_COTA[0], metas: { 12: 4, 25: 3 } },
    { id: 'cpes', nome: 'PE Seguro', serv: 'pes', quantidade: 40, horas: 12, cor: PALETA_COTA[1], metas: { 5: 3, 6: 3, 12: 3, 13: 3, 19: 3, 20: 3, 26: 3, 27: 3 } },
    { id: 'cbioma', nome: 'Bioma', serv: 'bioma', quantidade: 12, horas: 8, cor: PALETA_COTA[2], metas: {} }
  ];
  var ESCALAS = {
    ordinaria: { nome: 'Escala ordinária', estado: 'publicada' },
    jes: { nome: 'Escala JES', estado: 'rascunho' },
    pes: { nome: 'PE Seguro', estado: 'previa' },
    bioma: { nome: 'Operação Bioma', estado: 'retificada' }
  };
  var ESTADOS = [['rascunho', 'Rascunho'], ['previa', 'Prévia'], ['publicada', 'Publicada'], ['retificada', 'Retificada']];
  var MODOS = [['servicos', 'Serviços'], ['guarnicoes', 'Guarnições'], ['cotas', 'Cotas']];
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var SEMANA_LONGA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var FERIADOS = { 11: { 8: 'Nossa Senhora da Conceição', 25: 'Natal' }, 10: { 2: 'Finados', 15: 'Proclamação da República', 20: 'Consciência Negra' }, 0: { 1: 'Confraternização Universal' } };

  // ---------------- o mês inventado: militares por dia e por serviço, com uma semente por mês
  function lcg(seed) { return function () { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
  var cacheMes = {};
  function dadosDoMes(mes, deBaixo) {
    var chave = mes + ':' + deBaixo; if (cacheMes[chave]) return cacheMes[chave];
    var r = lcg(2026 * 31 + mes * 7 + 3), ano = 2026, n = new Date(ano, mes + 1, 0).getDate(), dias = [];
    var fer = FERIADOS[mes] || {};
    for (var d = 1; d <= n; d++) {
      var wd = new Date(ano, mes, d).getDay(), fds = wd === 0 || wd === 6, feriado = fer[d] || null, folga = fds || !!feriado, m = {};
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
      if (deBaixo) { m.pronto += 24 + Math.floor(r() * 5); m.saldo += folga ? 0 : 2 + Math.floor(r() * 3); m.jes += folga ? 3 : 1; m.pes += folga ? 4 : 0; m.exp += folga ? 0 : 40; m.sob += 4; }
      dias.push({ d: d, wd: wd, fds: fds, fer: feriado, folga: folga, m: m });
    }
    return (cacheMes[chave] = dias);
  }
  var servPorId = {}; SERV.forEach(function (s) { servPorId[s.id] = s; });
  var estadoDeixa = function (s) { return s.semEscala || E.estados[ESCALAS[s.escala].estado]; };
  /** O serviço entra na conta do modo? Nos modos Guarnições e Cotas só o estado filtra (o seletor de serviços é do modo Serviços). */
  function servicoConta(s) {
    if (E.modo === 'servicos') return (bruto || E.ligados.servicos[s.id]) && estadoDeixa(s);
    return !s.semEscala && estadoDeixa(s);
  }
  // com `bruto` ligado, o item desligado também é contado: é o total que a legenda mostra ao lado do nome
  var bruto = false;
  /** Militares e horas de um serviço num dia. */
  function doServico(dia, s) { var m = servicoConta(s) ? dia.m[s.id] : 0; return { m: m, h: m * s.turno }; }
  /** A divisão do dia pelas guarnições: quem está no Pronto, no Saldo e no JES ocupa as vagas do ABT, do APH, do ACO e (na folga) do ABS; o resto fica sem função. */
  function guarnicoesDoDia(dia) {
    var T = doServico(dia, servPorId.pronto).m + doServico(dia, servPorId.saldo).m + doServico(dia, servPorId.jes).m, g = {}, resto = T;
    var cabe = function (id, max) { var q = Math.min(max, resto); resto -= q; g[id] = { m: q, h: q * 12 }; };
    // as vagas de cada modelo (com as unidades de baixo ligadas, as guarnições delas somam por nome)
    var k = E.deBaixo ? 4 : 1;
    cabe('abt', 5 * k); cabe('aph', 4 * k); cabe('aco', 3 * k); cabe('abs', dia.folga ? 2 * k : 0);
    g.sem = { m: resto, h: resto * 12 };
    g.gpes = doServico(dia, servPorId.pes); g.gbioma = doServico(dia, servPorId.bioma);
    return g;
  }
  /** O valor de um item num dia, no modo: `v` é o que a coluna mede (horas, ou cotas no modo Cotas em cotas), `m` são os militares, `h` as horas. */
  function valor(dia, item) {
    var r;
    if (E.modo === 'servicos') r = doServico(dia, item);
    else if (E.modo === 'guarnicoes') r = guarnicoesDoDia(dia)[item.id];
    else { var s = doServico(dia, servPorId[item.serv]); r = { m: s.m, h: s.m * item.horas }; }
    return { v: E.modo === 'cotas' && E.unidade === 'cotas' ? r.m : r.h, m: r.m, h: r.h };
  }
  var itensDoModo = function () { return E.modo === 'servicos' ? SERV : E.modo === 'guarnicoes' ? GUAR : COTAS; };
  var ligados = function () { return E.ligados[E.modo]; };
  function itemEntra(it) {
    if (!ligados()[it.id]) return false;
    if (E.modo === 'servicos') return estadoDeixa(it);
    if (E.modo === 'cotas') return estadoDeixa(servPorId[it.serv]);
    return true;
  }

  // ---------------- o cálculo do mês, no modo
  function calculo() {
    var dias = dadosDoMes(E.mes, E.deBaixo), itens = itensDoModo(), vs = itens.filter(itemEntra), total = 0, porDia = [], max = -1, maxD = null, minD = null, min = Infinity, porItem = {}, horas = 0;
    itens.forEach(function (it) { porItem[it.id] = { v: 0, m: 0, h: 0 }; });
    dias.forEach(function (dia) {
      var v = 0, mil = 0, h = 0, cel = {};
      itens.forEach(function (it) { var x = valor(dia, it); cel[it.id] = x; bruto = true; var t = valor(dia, it); bruto = false; porItem[it.id].v += t.v; porItem[it.id].m += t.m; porItem[it.id].h += t.h; });
      vs.forEach(function (it) { v += cel[it.id].v; mil += cel[it.id].m; h += cel[it.id].h; });
      porDia.push({ dia: dia, v: v, mil: mil, h: h, cel: cel });
      total += v; horas += h;
      if (v > max) { max = v; maxD = dia.d; }
      if (v < min) { min = v; minD = dia.d; }
    });
    var media = dias.length ? total / dias.length : 0, ref = media, refNome = 'média';
    if (E.modo === 'cotas') {
      // a referência do modo Cotas é o ritmo: a quantidade do mês dividida pelos dias
      var q = 0; vs.forEach(function (c) { q += E.unidade === 'cotas' ? c.quantidade : c.quantidade * c.horas; });
      ref = dias.length ? q / dias.length : 0; refNome = 'ritmo';
    }
    var emCotas = E.modo === 'cotas' && E.unidade === 'cotas', alvo = Math.max(max, ref);
    var passo = emCotas ? (alvo > 40 ? 10 : alvo > 16 ? 4 : alvo > 8 ? 2 : 1) : (alvo > 1200 ? 400 : alvo > 600 ? 200 : alvo > 300 ? 100 : 50);
    var teto = Math.max(passo, Math.ceil((alvo * 1.08) / passo) * passo);
    return { dias: porDia, itens: itens, vs: vs, total: total, horas: horas, media: media, ref: ref, refNome: refNome, max: max, maxD: maxD, min: min, minD: minD, teto: teto, passo: passo, porItem: porItem, emCotas: emCotas };
  }
  var fmt = function (n) { return Math.round(n).toLocaleString('pt-BR'); };
  var fmt1 = function (n) { return (Math.round(n * 10) / 10).toLocaleString('pt-BR'); };
  var horas = function (n) { return fmt(n) + ' h'; };
  /** O valor no modo, com a unidade: "144 h" ou "4 cotas". */
  function un(n, c) { if (!(c || calculo()).emCotas) return horas(n); return fmt1(n) + (Math.round(n * 10) === 10 ? ' cota' : ' cotas'); }
  function nomeDoDia(dia, longo) { return (longo ? SEMANA_LONGA[dia.wd] : SEMANA[dia.wd]) + ' ' + dia.d; }
  var pct = function (a, b) { return b ? Math.min(100, 100 * a / b) : 0; };
  var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  var corCss = function (it) { return it.listrada ? it.cor : it.cor; };

  // ---------------- as peças
  function icone(nome) {
    var P = { seta: '<path d="m15 6-6 6 6 6"/>', seta2: '<path d="m9 6 6 6-6 6"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', rede: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="15" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><path d="M6 9v6a3 3 0 0 0 3 3h6M18 9v6"/>', visto: '<path d="m5 12 4 4L19 6"/>', grade: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v16"/>', dia: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', cota: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>' };
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[nome] + '</svg>';
  }
  function cabecalho() {
    return '<div class="pm-cab"><h1>Painel do mês</h1>' +
      '<div class="pm-mes" role="group" aria-label="Mês"><button type="button" data-mes="-1" aria-label="Mês anterior">' + icone('seta') + '</button><b>' + MESES[E.mes] + ' de 2026</b><button type="button" data-mes="1" aria-label="Próximo mês">' + icone('seta2') + '</button></div>' +
      '<button type="button" class="pm-debaixo" aria-pressed="' + E.deBaixo + '" data-debaixo title="Unidades subordinadas">' + icone('rede') + '<span class="t">Unidades subordinadas</span></button></div>';
  }
  function botaoDia(c, d) { var dia = c.dias[d - 1].dia; return '<button type="button" data-dia="' + d + '" aria-pressed="' + (E.dia === d) + '">' + nomeDoDia(dia) + '</button>'; }
  function leitura(c) {
    var nome = cap(MESES[E.mes]);
    if (!c.vs.length) return '<span class="vazio">Nenhum item ligado. Ligue um na legenda para ver o mês.</span>';
    if (!c.total) return '<span class="vazio">Nada lançado em ' + MESES[E.mes] + ' no que está ligado.</span>';
    var pico = botaoDia(c, c.maxD) + ' (' + un(c.max, c) + ')', vale = botaoDia(c, c.minD) + ' (' + un(c.min, c) + ')';
    if (E.modo === 'servicos') return nome + ' tem <b>' + horas(c.total) + '</b> lançadas, <b>' + horas(c.media) + '</b> por dia em média. O dia mais cheio é ' + pico + '; o mais vazio, ' + vale + '.';
    if (E.modo === 'guarnicoes') {
      var maior = null; c.vs.forEach(function (it) { if (it.id !== 'sem' && (!maior || c.porItem[it.id].h > c.porItem[maior.id].h)) maior = it; });
      var sem = c.vs.some(function (it) { return it.id === 'sem'; }) ? ' Ficaram <b>' + horas(c.porItem.sem.h) + '</b> sem função.' : '';
      return nome + ' tem <b>' + horas(c.total) + '</b> nas guarnições ligadas, <b>' + horas(c.media) + '</b> por dia em média.' + (maior ? ' A que mais recebeu foi <b>' + maior.nome + '</b> (' + horas(c.porItem[maior.id].h) + ').' : '') + sem + ' O dia mais cheio é ' + pico + '; o mais vazio, ' + vale + '.';
    }
    var q = 0, usadas = 0, partes = [];
    c.vs.forEach(function (ct) { var qt = c.emCotas ? ct.quantidade : ct.quantidade * ct.horas, us = c.porItem[ct.id].v; q += qt; usadas += us; partes.push(ct.nome + ' ' + fmt(us) + ' de ' + fmt(qt)); });
    var pc = q ? Math.round(100 * usadas / q) : 0;
    return nome + ' usou <b>' + (c.emCotas ? fmt(usadas) : horas(usadas)) + '</b> das <b>' + (c.emCotas ? fmt(q) + ' cotas' : horas(q) + ' de cotas') + '</b> ligadas (' + pc + '%): ' + partes.join(', ') + '. O dia que mais usou foi ' + pico + '; o que menos, ' + vale + '.';
  }
  function filtros(c) {
    var modos = MODOS.map(function (m) { return '<button type="button" aria-pressed="' + (E.modo === m[0]) + '" data-modo="' + m[0] + '">' + m[1] + '</button>'; }).join('');
    var unidade = E.modo === 'cotas' ? '<span class="pm-seg pm-unidade" role="group" aria-label="Medir em"><button type="button" aria-pressed="' + (E.unidade === 'horas') + '" data-unidade="horas">' + icone('visto') + 'Horas</button><button type="button" aria-pressed="' + (E.unidade === 'cotas') + '" data-unidade="cotas">' + icone('visto') + 'Cotas</button></span>' : '';
    var est = ESTADOS.map(function (e) { return '<button type="button" aria-pressed="' + E.estados[e[0]] + '" data-estado="' + e[0] + '">' + icone('visto') + e[1] + '</button>'; }).join('');
    var itens = c.itens.map(function (it, i) {
      var on = ligados()[it.id], fora = on && !itemEntra(it), sep = E.modo === 'servicos' && i === 5 ? '<span class="pm-sep" aria-hidden="true"></span>' : '';
      var titulo = E.modo === 'servicos' ? (it.semEscala ? 'Não usa escala nem guarnição' : ESCALAS[it.escala].nome + (fora ? ' (estado desligado)' : '')) : E.modo === 'guarnicoes' ? it.de : ESCALAS[servPorId[it.serv].escala].nome + ' · ' + it.quantidade + ' cotas no mês' + (fora ? ' (estado desligado)' : '');
      var tot = E.modo === 'cotas' ? fmt(c.porItem[it.id].m) + ' de ' + it.quantidade : horas(c.porItem[it.id].h);
      return sep + '<button type="button" class="pm-serv' + (fora ? ' fora' : '') + '" aria-pressed="' + on + '" data-item="' + it.id + '" style="--c:' + corCss(it) + '" title="' + titulo + '"><i aria-hidden="true"></i>' + it.nome + '<small>' + tot + '</small></button>';
    }).join('');
    var aviso = E.modo === 'guarnicoes' ? '<span class="pm-aviso">Expediente e Sobreaviso não usam guarnição e ficam de fora.</span>' : '';
    return '<div class="pm-modos"><span class="pm-seg pm-modo" role="group" aria-label="Modo">' + modos + '</span>' + unidade + '<div class="pm-grupo"><span>Escala</span><span class="pm-seg" role="group" aria-label="Estado da escala">' + est + '</span></div></div>' +
      '<div class="pm-legenda"><div class="pm-servs" role="group" aria-label="Itens no gráfico">' + itens + '</div>' + aviso + '</div>';
  }
  function dica(c, d) {
    var x = c.dias[d - 1], linhas = c.vs.filter(function (it) { return x.cel[it.id].v > 0; }).map(function (it) { return '<li><i style="--c:' + corCss(it) + '"></i><span>' + it.nome + '</span><span>' + un(x.cel[it.id].v, c) + '</span></li>'; }).join('');
    return '<b>' + cap(nomeDoDia(x.dia, true)) + (x.dia.fer ? ' · ' + x.dia.fer : '') + '</b>' + un(x.v, c) + ' em ' + x.mil + (x.mil === 1 ? ' militar' : ' militares') + (linhas ? '<ul>' + linhas + '</ul>' : '');
  }
  function vazio(c) {
    return '<div class="pm-vazio"><b>' + (c.vs.length ? 'Nada lançado neste mês' : 'Ligue um item na legenda') + '</b><span>' + (c.vs.length ? 'No que está ligado, nada em ' + MESES[E.mes] + '.' : 'Os itens ficam na linha acima do gráfico.') + '</span></div>';
  }
  function marcaDaCota(x, c) {
    // os dias com meta da cota: um tracinho na altura da meta (somada, quando há mais de uma cota ligada)
    if (E.modo !== 'cotas') return '';
    var meta = 0; c.vs.forEach(function (ct) { if (ct.metas[x.dia.d]) meta += c.emCotas ? ct.metas[x.dia.d] : ct.metas[x.dia.d] * ct.horas; });
    return meta ? '<span class="pm-meta" style="bottom:' + pct(meta, c.teto) + '%" title="meta do dia: ' + un(meta, c) + '"></span>' : '';
  }
  function grafico(fr, c) {
    if (!c.vs.length || !c.total) return vazio(c);
    var alt = fr === 'cel' ? 260 : 360, ticks = '', grade = '';
    for (var t = c.passo; t <= c.teto; t += c.passo) { var b = pct(t, c.teto); ticks += '<span style="bottom:' + b + '%">' + fmt(t) + '</span>'; grade += '<div class="pm-grade" style="bottom:' + b + '%"></div>'; }
    var cols = c.dias.map(function (x, i) {
      var fatias = c.itens.map(function (it) { return '<div class="pm-fatia" data-item="' + it.id + '" style="--c:' + corCss(it) + ';height:' + (itemEntra(it) ? pct(x.cel[it.id].v, c.teto) : 0) + '%;--i:' + i + '"></div>'; }).join('');
      return '<button type="button" class="' + classeDoDia(x, c, 'pm-col') + '" style="--h-barra:' + pct(x.v, c.teto) + '%" data-col="' + x.dia.d + '" aria-pressed="' + (E.dia === x.dia.d) + '" aria-label="' + rotuloDoDia(x, c) + '"><div class="pm-barra">' + fatias + '</div>' + marcaDaCota(x, c) + '<span class="pm-topo-h" aria-hidden="true"><em></em>' + fmt(x.v) + '</span></button>';
    }).join('');
    var eixo = c.dias.map(function (x) { return '<div class="pm-dia' + (x.dia.fds ? ' fds' : '') + (x.dia.fer ? ' fer' : '') + '"' + (x.dia.fer ? ' title="' + x.dia.fer + '"' : '') + '>' + x.dia.d + '<small>' + SEMANA[x.dia.wd] + '</small></div>'; }).join('');
    var media = '<div class="pm-media' + (E.media === 'com' ? '' : ' off') + '" style="bottom:' + pct(c.ref, c.teto) + '%"><span>' + c.refNome + ' ' + (c.emCotas ? fmt1(c.ref) + '/dia' : horas(c.ref)) + '</span></div>';
    var desliza = E.dir ? ' pm-desliza-' + (E.dir > 0 ? 'esq' : 'dir') : '';
    return '<div class="pm-graf' + (E.eixo === 'liso' ? ' liso' : '') + '" style="--alt:' + alt + 'px"><div class="pm-eixo-y" aria-hidden="true">' + ticks + '</div><div class="pm-plano">' + grade + media + '<div class="pm-cols' + desliza + '" data-cols>' + cols + '</div><div class="pm-dica" data-dica role="tooltip"></div></div><div class="pm-eixo-x" aria-hidden="true">' + eixo + '</div></div>' + pe(c);
  }
  function classeDoDia(x, c, base) { return base + (x.dia.fds ? ' fds' : '') + (E.dia === x.dia.d ? ' on' : '') + (x.dia.d === c.maxD ? ' pico' : x.dia.d === c.minD ? ' vale' : ''); }
  function rotuloDoDia(x, c) { return cap(nomeDoDia(x.dia, true)) + ', ' + un(x.v, c); }
  function pe(c) {
    var fer = c.dias.filter(function (x) { return x.dia.fer; }).map(function (x) { return x.dia.d + ' (' + x.dia.fer + ')'; }).join(' e ');
    var ref = E.media === 'com' ? '<span><i class="tr"></i>' + (E.modo === 'cotas' ? 'ritmo: a quantidade do mês dividida pelos dias' : 'média do mês') + '</span>' : '';
    var meta = E.modo === 'cotas' ? '<span><i class="mt"></i>meta do dia da cota</span>' : '';
    return '<div class="pm-pe">' + ref + meta + (E.eixo === 'marcado' ? '<span><i class="q"></i>sábado e domingo</span>' + (fer ? '<span><i class="p"></i>feriado: ' + fer + '</span>' : '') : '') + '<span>Dia de serviço: das 08h às 08h.</span></div>';
  }
  function lista(c) {
    if (!c.vs.length || !c.total) return vazio(c);
    var desliza = E.dir ? ' pm-desliza-' + (E.dir > 0 ? 'esq' : 'dir') : '';
    var linhas = c.dias.map(function (x, i) {
      var fatias = c.itens.map(function (it) { return '<i data-item="' + it.id + '" style="--c:' + corCss(it) + ';--w:' + (itemEntra(it) ? pct(x.cel[it.id].v, c.teto) : 0) + '%;--i:' + i + '"></i>'; }).join('');
      return '<button type="button" class="' + classeDoDia(x, c, 'pm-linha') + '" data-col="' + x.dia.d + '" aria-pressed="' + (E.dia === x.dia.d) + '" aria-label="' + rotuloDoDia(x, c) + '"><span class="d">' + x.dia.d + '<small>' + SEMANA[x.dia.wd] + '</small>' + (x.dia.fer ? '<span class="pt" title="' + x.dia.fer + '"></span>' : '') + '</span><span class="trilho">' + fatias + (E.media === 'com' ? '<span class="med" style="--x:' + pct(c.ref, c.teto) + '%"></span>' : '') + '</span><span class="h">' + fmt(x.v) + '</span></button>';
    }).join('');
    return '<div class="pm-lista' + (E.eixo === 'liso' ? ' liso' : '') + desliza + '" data-cols>' + linhas + '</div>' + pe(c);
  }
  function painel(c) {
    var x = c.dias[E.dia - 1], dif = x.v - c.ref, cls = dif >= 0 ? ' mais' : '';
    var itens = c.vs.filter(function (it) { return x.cel[it.id].v > 0; }).map(function (it) {
      var cel = x.cel[it.id], meta = E.modo === 'cotas' && it.metas[x.dia.d] ? '<small> · meta do dia ' + it.metas[x.dia.d] + '</small>' : '';
      var det = E.modo === 'cotas' ? (c.emCotas ? un(cel.v, c) + ' <small>· ' + horas(cel.h) + '</small>' : horas(cel.h) + ' <small>· ' + fmt(cel.m) + (cel.m === 1 ? ' cota' : ' cotas') + '</small>') + meta : horas(cel.h) + ' <small>· ' + cel.m + (cel.m === 1 ? ' militar' : ' militares') + '</small>';
      return '<li><i style="--c:' + corCss(it) + '"></i><span>' + it.nome + '</span><span class="h">' + det + '</span><span class="faixa"><i style="--w:' + pct(cel.v, x.v) + '%;background:' + corCss(it) + '"></i></span></li>';
    }).join('');
    var nav = '<button type="button" data-dia="' + (E.dia - 1) + '" aria-label="Dia anterior"' + (E.dia === 1 ? ' disabled' : '') + '>' + icone('seta') + '</button><button type="button" data-dia="' + (E.dia + 1) + '" aria-label="Próximo dia"' + (E.dia === c.dias.length ? ' disabled' : '') + '>' + icone('seta2') + '</button>';
    var nota = E.modo === 'cotas' ? 'Uma vaga preenchida consome uma cota (RN-33). Conta o que a unidade lançou nas escalas dela' + (E.deBaixo ? ' e nas das unidades subordinadas' : '') + '.' : 'Conta o que a unidade lançou nas escalas dela' + (E.deBaixo ? ' e nas das unidades subordinadas' : '') + '; o militar que faz o serviço vale pela permuta, e o afastado com serviço lançado conta nas horas.';
    return '<div class="pm-painel" role="region" aria-label="Detalhe do dia"><div class="cab"><h2>' + cap(SEMANA_LONGA[x.dia.wd]) + ', ' + x.dia.d + ' de ' + MESES[E.mes] + (x.dia.fer ? '<small class="fer">' + x.dia.fer + '</small>' : '<small>das 08h às 08h do dia seguinte</small>') + '</h2>' + nav + '<button type="button" data-fecha aria-label="Fechar">' + icone('x') + '</button></div>' +
      '<div class="num"><b>' + un(x.v, c) + '</b><span>' + (E.modo === 'cotas' ? (c.emCotas ? horas(x.h) : fmt(x.mil) + ' cotas') : x.mil + ' militares') + '</span><span class="dif' + cls + '">' + (dif >= 0 ? '+' : '−') + un(Math.abs(dif), c) + ' ' + (E.modo === 'cotas' ? 'do ritmo' : 'da média') + '</span></div>' +
      (itens ? '<ul>' + itens + '</ul>' : '<p class="nota">Nada lançado neste dia no que está ligado.</p>') +
      '<p class="nota">' + nota + '</p>' +
      '<div class="acoes"><a href="#tela">' + icone('grade') + 'Ver na Grade</a><a href="#tela">' + icone('dia') + 'Efetivo do dia</a>' + (E.modo === 'cotas' ? '<a href="#tela">' + icone('cota') + 'Cotas do mês</a>' : '') + '</div></div>';
  }
  var comDia = function (c) { return E.dia !== null && E.detalhe === 'painel' && c.total > 0 && c.vs.length > 0; };
  function tela(fr) {
    var c = calculo();
    var menu = [['Grade geral'], ['Escala do mês'], ['Efetivo por dia'], ['Escala dos oficiais'], null, ['Painel do mês', true], ['Voluntariado'], ['Cotas'], null, ['Militares'], ['Turnos'], ['Escalas'], ['Feriados']];
    var lado = '<nav class="pm-lado" aria-label="Escalas"><div class="pm-casa"><img src="../img/brasao-2gb.png" alt=""><div><b>2º GB</b><small>Sistema de Gestão - 2º GB</small></div></div>' +
      menu.map(function (m) { return m === null ? '<hr>' : m[1] ? '<a href="#tela" class="on" aria-current="page">' + m[0] + '</a>' : '<a href="#tela">' + m[0] + '</a>'; }).join('') + '<hr><a href="#tela">Configurações da escala</a></nav>';
    var topo = fr === 'cel' ? '<div class="pm-topo"><span class="pm-menu" aria-hidden="true">≡</span><span class="n on">2º GB</span><span class="quem"><i>A</i></span></div>'
      : '<div class="pm-topo"><span class="n">CBMPE</span>›<span class="n">DGO</span>›<span class="n">DInter/1</span>›<span class="n on">2º GB</span><span class="quem"><i>A</i>Cb ALMEIDA</span></div>';
    var graf = fr === 'cel' ? (E.cel === 'deitado' ? lista(c) : '<div class="pm-rola">' + grafico('cel', c) + '</div>') : grafico('pc', c);
    var corpo = '<div class="pm-corpo' + (fr === 'pc' && comDia(c) ? ' com-dia' : '') + '" data-corpo><div class="pm-cartao"><div data-filtros>' + filtros(c) + '</div><div data-graf>' + graf + '</div></div>' + (fr === 'pc' ? '<div data-painel>' + (comDia(c) ? painel(c) : '') + '</div>' : '') + '</div>';
    var folha = fr === 'cel' ? '<div data-painel>' + (comDia(c) ? folhaDoCel(c) : '') + '</div>' : '';
    return '<div class="pm-app">' + (fr === 'pc' ? lado : '') + '<div style="min-width:0">' + topo + '<main class="pm-main">' + cabecalho() + '<p class="pm-leitura" data-leitura>' + leitura(c) + '</p>' + corpo + '</main></div></div>' + folha;
  }
  var folhaDoCel = function (c) { return '<button type="button" class="pm-veu" data-fecha aria-label="Fechar o detalhe"></button><div class="pm-folha">' + painel(c) + '</div>'; };

  // ---------------- montar e atualizar
  var quadros = { pc: null, cel: null };
  function ajustar() {
    var w = document.querySelector('[data-escala]'), pc = w && w.querySelector('.pm-pc');
    if (!pc) return; var s = Math.min(1, w.clientWidth / 1440); pc.style.transform = 'scale(' + s + ')'; w.style.height = Math.ceil(pc.offsetHeight * s) + 'px';
  }
  function nascer(q) {
    q.classList.remove('pm-vivo'); q.classList.add('pm-nasce');
    requestAnimationFrame(function () { requestAnimationFrame(function () { q.classList.remove('pm-nasce'); q.classList.add('pm-vivo'); }); });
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
  /** Monta tudo de novo (troca de mês, de modo, de escolha): as barras crescem do chão. */
  function montar() {
    document.querySelector('[data-escolhas]').innerHTML = escolhas();
    ['pc', 'cel'].forEach(function (fr) { var q = document.querySelector('[data-tela="' + fr + '"]'); quadros[fr] = q; q.innerHTML = tela(fr); nascer(q); });
    ajustar(); E.dir = 0;
  }
  /** Atualiza no lugar (ligar e desligar itens e estados, marcar dia): as fatias deslizam para a altura nova; o resto é trocado. */
  function atualizar() {
    var c = calculo();
    ['pc', 'cel'].forEach(function (fr) {
      var q = quadros[fr], cols = q.querySelector('[data-cols]');
      q.querySelector('[data-leitura]').innerHTML = leitura(c);
      q.querySelector('[data-filtros]').innerHTML = filtros(c);
      var podeNoLugar = cols && c.vs.length && c.total && cols.children.length === c.dias.length && cols.querySelector('[data-item]');
      if (!podeNoLugar) {
        q.querySelector('[data-graf]').innerHTML = fr === 'cel' ? (E.cel === 'deitado' ? lista(c) : '<div class="pm-rola">' + grafico('cel', c) + '</div>') : grafico('pc', c);
        nascer(q);
      } else {
        var deitado = fr === 'cel' && E.cel === 'deitado';
        c.dias.forEach(function (x, i) {
          var col = cols.children[i];
          col.className = classeDoDia(x, c, deitado ? 'pm-linha' : 'pm-col');
          col.setAttribute('aria-pressed', String(E.dia === x.dia.d)); col.setAttribute('aria-label', rotuloDoDia(x, c));
          if (deitado) { col.querySelector('.h').textContent = fmt(x.v); var med = col.querySelector('.med'); if (med) med.style.setProperty('--x', pct(c.ref, c.teto) + '%'); }
          else { col.style.setProperty('--h-barra', pct(x.v, c.teto) + '%'); col.querySelector('.pm-topo-h').lastChild.textContent = fmt(x.v); var mt = col.querySelector('.pm-meta'); if (mt) mt.remove(); col.insertAdjacentHTML('beforeend', marcaDaCota(x, c)); }
          [].forEach.call(col.querySelectorAll('[data-item]'), function (f) {
            var it = c.itens.filter(function (y) { return y.id === f.dataset.item; })[0], v = it && itemEntra(it) ? pct(x.cel[it.id].v, c.teto) : 0;
            if (deitado) f.style.setProperty('--w', v + '%'); else f.style.height = v + '%';
          });
        });
        var graf = q.querySelector('.pm-graf');
        if (graf) {
          var ticks = '', grade = ''; for (var t = c.passo; t <= c.teto; t += c.passo) { var b = pct(t, c.teto); ticks += '<span style="bottom:' + b + '%">' + fmt(t) + '</span>'; grade += '<div class="pm-grade" style="bottom:' + b + '%"></div>'; }
          graf.querySelector('.pm-eixo-y').innerHTML = ticks;
          [].forEach.call(graf.querySelectorAll('.pm-grade'), function (g) { g.remove(); });
          var media = graf.querySelector('.pm-media'); media.insertAdjacentHTML('beforebegin', grade);
          var antes = media.style.bottom, depois = pct(c.ref, c.teto) + '%';
          media.style.bottom = depois; media.classList.toggle('off', E.media !== 'com'); media.firstChild.textContent = c.refNome + ' ' + (c.emCotas ? fmt1(c.ref) + '/dia' : horas(c.ref));
          if (antes !== depois) { media.classList.remove('pulsa'); void media.offsetWidth; media.classList.add('pulsa'); }
          graf.nextElementSibling.outerHTML = pe(c);
        } else { var p = q.querySelector('.pm-pe'); if (p) p.outerHTML = pe(c); }
      }
      var slot = q.querySelector('[data-painel]'); slot.innerHTML = comDia(c) ? (fr === 'cel' ? folhaDoCel(c) : painel(c)) : '';
      var corpo = q.querySelector('[data-corpo]'); if (corpo && fr === 'pc') corpo.classList.toggle('com-dia', comDia(c));
    });
    ajustar();
  }
  function rolaAoDia(d) {
    var r = document.querySelector('[data-tela="cel"] .pm-rola'); if (!r || d === null) return;
    var col = r.querySelector('[data-col="' + d + '"]'); if (col) r.scrollLeft = Math.max(0, col.offsetLeft - r.clientWidth / 2);
  }

  document.addEventListener('click', function (e) {
    var b;
    if ((b = e.target.closest('[data-escolha]'))) { E[b.dataset.escolha] = b.dataset.valor; montar(); return; }
    if (e.target.closest('[data-recomeca]')) { E.mes = 11; E.deBaixo = false; E.dia = null; E.modo = 'servicos'; E.unidade = 'horas'; E.ligados = { servicos: { pronto: true, saldo: true, jes: true, pes: true, bioma: true, exp: false, sob: false }, guarnicoes: { abt: true, aph: true, aco: true, abs: true, gpes: true, gbioma: true, sem: true }, cotas: { cjes: true, cpes: true, cbioma: true } }; E.estados = { rascunho: true, previa: true, publicada: true, retificada: true }; montar(); return; }
    if (!e.target.closest('[data-tela]')) return;
    if ((b = e.target.closest('[data-mes]'))) { E.dir = +b.dataset.mes; E.mes = (E.mes + 12 + E.dir) % 12; E.dia = null; montar(); return; }
    if ((b = e.target.closest('[data-modo]'))) { if (E.modo !== b.dataset.modo) { E.modo = b.dataset.modo; montar(); } return; }
    if ((b = e.target.closest('[data-unidade]'))) { E.unidade = b.dataset.unidade; atualizar(); return; }
    if ((b = e.target.closest('[data-debaixo]'))) { E.deBaixo = !E.deBaixo; atualizar(); return; }
    if ((b = e.target.closest('[data-item]')) && b.tagName === 'BUTTON') { ligados()[b.dataset.item] = !ligados()[b.dataset.item]; atualizar(); return; }
    if ((b = e.target.closest('[data-estado]'))) { E.estados[b.dataset.estado] = !E.estados[b.dataset.estado]; atualizar(); return; }
    if ((b = e.target.closest('[data-col]'))) { var d = +b.dataset.col; E.dia = E.dia === d ? null : d; atualizar(); rolaAoDia(E.dia); return; }
    if ((b = e.target.closest('[data-dia]'))) { var dd = +b.dataset.dia; E.dia = (b.closest('.pm-leitura') && E.dia === dd) ? null : dd; atualizar(); rolaAoDia(E.dia); return; }
    if (e.target.closest('[data-fecha]')) { E.dia = null; atualizar(); return; }
  });
  // a dica flutuante: no passar do mouse ou no foco da coluna
  function mostrarDica(col) {
    var plano = col.closest('.pm-plano'), dica = plano && plano.querySelector('[data-dica]'); if (!dica) return;
    dica.innerHTML = dicaHtml(+col.dataset.col);
    var r = col.getBoundingClientRect(), p = plano.getBoundingClientRect(), s = r.width / col.offsetWidth || 1;
    dica.style.left = (r.left - p.left) / s + col.offsetWidth / 2 + 'px';
    dica.style.top = (col.offsetHeight - parseFloat(col.style.getPropertyValue('--h-barra')) / 100 * col.offsetHeight) + 'px';
    dica.classList.add('ver');
  }
  function dicaHtml(d) { return dica(calculo(), d); }
  function esconderDica(col) { var plano = col.closest('.pm-plano'), dica = plano && plano.querySelector('[data-dica]'); if (dica) dica.classList.remove('ver'); }
  // acender um item da legenda: as fatias dele ficam e as outras esmaecem, o mês inteiro
  function acender(botao, liga) {
    var q = botao.closest('[data-tela]'); if (!q) return;
    [].forEach.call(q.querySelectorAll('[data-cols] [data-item]'), function (f) { f.classList.toggle('apagada', liga && f.dataset.item !== botao.dataset.item); });
  }
  document.addEventListener('mouseover', function (e) { var col = e.target.closest('.pm-col'); if (col) mostrarDica(col); var it = e.target.closest('.pm-serv'); if (it) acender(it, true); });
  document.addEventListener('mouseout', function (e) { var col = e.target.closest('.pm-col'); if (col && !col.contains(e.relatedTarget)) esconderDica(col); var it = e.target.closest('.pm-serv'); if (it && !it.contains(e.relatedTarget)) acender(it, false); });
  document.addEventListener('focusin', function (e) { var col = e.target.closest('.pm-col'); if (col) mostrarDica(col); var it = e.target.closest('.pm-serv'); if (it) acender(it, true); });
  document.addEventListener('focusout', function (e) { var col = e.target.closest('.pm-col'); if (col) esconderDica(col); var it = e.target.closest('.pm-serv'); if (it) acender(it, false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && E.dia !== null) { E.dia = null; atualizar(); } });
  window.addEventListener('resize', ajustar);
  // as paletas, na página
  var pal = document.querySelector('[data-paletas]');
  if (pal) pal.innerHTML = [['Serviços (cadastro)', SERV.map(function (s) { return [s.nome, s.cor]; })], ['Guarnições (paleta própria, pela ordem da meta)', GUAR.map(function (g) { return [g.nome, g.cor]; })], ['Cotas (paleta própria, pela ordem da prioridade)', COTAS.map(function (c) { return [c.nome, c.cor]; }).concat(PALETA_COTA.slice(3).map(function (c, i) { return ['cota ' + (i + 4), c]; }))]]
    .map(function (p) { return '<div class="pm-paleta"><b>' + p[0] + '</b><div>' + p[1].map(function (x) { return '<span><i style="--c:' + x[1] + '"></i>' + x[0] + '</span>'; }).join('') + '</div></div>'; }).join('');
  montar();
})();
