/* Registro de ocorrências, prancha 1: o serviço em si (14/12/2026, pedido da CONCEPÇÃO, docs/ideias/ocorrencias.md).
   Um modelo só para a tela do despachante, o celular do chefe, o painel das guarnições e o mapa: o toque num horário no celular muda as outras telas.
   Tudo inventado: nomes, matrículas, viaturas, endereços e protocolos. "Agora" é 14/12/2026, 18h52, no dia de serviço das 08h de 14/12 às 08h de 15/12. */
(function () {
  'use strict';
  var AGORA = '18h52';
  var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); };
  var ic = function (d, cls) { return '<svg class="oi' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; };
  var I = {
    sino: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    anda: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    feito: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 9.5"/>',
    mais: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    rota: '<path d="M9 18l-6 3V6l6-3 6 3 6-3v15l-6 3-6-3z"/><path d="M9 3v15M15 6v15"/>',
    msg: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    copia: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    lapis: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/>',
    tel: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    pino: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    semsinal: '<path d="M3 3l18 18"/><path d="M5 12.5a10 10 0 0 1 3.2-2.2M12 8a10 10 0 0 1 7 2.9M8.5 16a5 5 0 0 1 5.6-.7"/><circle cx="12" cy="19" r="1"/>',
    relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5h4"/>',
    caminhao: '<path d="M2 16V8h9v8"/><path d="M11 10h5l4 3v3h-9"/><circle cx="6.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/><path d="M4 8V6h5"/>',
    ambulancia: '<path d="M2 16V8h12v8"/><path d="M14 10h4l3 3v3h-7"/><circle cx="6.5" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M8 10v4M6 12h4"/>',
    picape: '<path d="M2 16v-4h7l2-3h5l3 3h3v4"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
    lista: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    mapa: '<path d="M9 18l-6 3V6l6-3 6 3 6-3v15l-6 3-6-3z"/>',
    grupo: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5a3.5 3.5 0 0 1 0 7M21.5 20a6 6 0 0 0-4-5.6"/>',
    seta: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    volta: '<path d="M4 9h11a5 5 0 0 1 0 10H9"/><path d="m8 5-4 4 4 4"/>',
    hosp: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v8M8 12h8"/>',
    baixa: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
    tabela: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M9 5v14"/>',
    hist: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4h4M12 8v4l3 2"/>'
  };

  // ---------- as unidades e as guarnições do dia (vêm da escala; aqui, de exemplo) ----------
  var SBS = [['1', '1ª SB', 'Caruaru'], ['2', '2ª SB', 'Bezerros'], ['3', '3ª SB', 'Belo Jardim'], ['4', '4ª SB', 'Bonito'], ['5', '5ª SB', 'Santa Cruz'], ['6', '6ª SB', 'Toritama'], ['7', '7ª SB', 'Mergulho']];
  var nomeSB = function (id) { var s = SBS.filter(function (x) { return x[0] === id; })[0]; return s[1] + ', ' + s[2]; };
  var G = {
    abt101: { v: 'ABT 101', t: 'caminhao', sb: '1', tel: '(81) 90000-0101', gente: [['Chefe', '2º Sgt BARRETO'], ['Motorista', 'Cb VIANA'], ['Auxiliar de linha', 'Sd QUEIROZ'], ['Chefe de linha', 'Sd RAMALHO']] },
    ar102: { v: 'AR 102', t: 'ambulancia', sb: '1', tel: '(81) 90000-0102', gente: [['Chefe', '3º Sgt MORAES'], ['Motorista', 'Sd TEIXEIRA'], ['Socorrista', 'Sd LACERDA']] },
    abs103: { v: 'ABS 103', t: 'caminhao', sb: '1', tel: '(81) 90000-0103', gente: [['Chefe', '3º Sgt PINTO'], ['Motorista', 'Cb AMORIM'], ['Resgatista', 'Sd REBOUÇAS']] },
    aco104: { v: 'ACO 104', t: 'picape', sb: '1', tel: '(81) 90000-0104', gente: [['Oficial de operações', '2º Ten MEDEIROS'], ['Motorista', 'Sd PRADO']] },
    at105: { v: 'AT 105', t: 'caminhao', sb: '1', tel: '(81) 90000-0105', gente: [] },
    abt201: { v: 'ABT 201', t: 'caminhao', sb: '2', tel: '(81) 90000-0201', gente: [['Chefe', '2º Sgt TAVARES'], ['Motorista', 'Cb FALCÃO'], ['Auxiliar de linha', 'Sd BEZERRA']] },
    ar202: { v: 'AR 202', t: 'ambulancia', sb: '2', tel: '(81) 90000-0202', gente: [['Chefe', '3º Sgt FONSECA'], ['Motorista', 'Sd DANTAS']] },
    abt301: { v: 'ABT 301', t: 'caminhao', sb: '3', tel: '(81) 90000-0301', gente: [['Chefe', '3º Sgt BRANDÃO'], ['Motorista', 'Cb SIQUEIRA'], ['Auxiliar de linha', 'Sd LEMOS']] },
    ar302: { v: 'AR 302', t: 'ambulancia', sb: '3', tel: '(81) 90000-0302', gente: [['Chefe', 'Cb GALVÃO'], ['Motorista', 'Sd MOURA']] },
    abt401: { v: 'ABT 401', t: 'caminhao', sb: '4', tel: '(81) 90000-0401', gente: [['Chefe', 'Cb NOGUEIRA'], ['Motorista', 'Sd PAIVA']], baixa: { desde: '16h10', motivo: 'Pane na bomba', volta: '21h', por: 'Cb NOGUEIRA' } },
    abt501: { v: 'ABT 501', t: 'caminhao', sb: '5', tel: '(81) 90000-0501', gente: [['Chefe', '3º Sgt MACEDO'], ['Motorista', 'Cb CARDOSO'], ['Auxiliar de linha', 'Sd SAMPAIO']] },
    ar502: { v: 'AR 502', t: 'ambulancia', sb: '5', tel: '(81) 90000-0502', gente: [['Chefe', '3º Sgt LUIZ FERNANDO'], ['Motorista', 'Sd ANA BEATRIZ']] },
    ar601: { v: 'AR 601', t: 'ambulancia', sb: '6', tel: '(81) 90000-0601', gente: [['Chefe', 'Cb VIANA FILHO'], ['Motorista', 'Sd QUEIROZ NETO']] },
    abs701: { v: 'ABS 701', t: 'picape', sb: '7', tel: '(81) 90000-0701', gente: [['Chefe', '2º Sgt SAMPAIO'], ['Mergulhador', 'Cb RAMALHO'], ['Mergulhador', 'Sd TEIXEIRA']] }
  };
  var chefe = function (g) { return G[g].gente.length ? G[g].gente[0][1] : ''; };

  // os horários da guarnição na ocorrência (decisão 10): cada um num botão, que grava a hora do toque
  var PASSOS = ['ac', 'sq', 'cl', 'sl', 'ch', 'sh', 'z0'];
  var ROT = { ac: 'Acionada', sq: 'Saiu do quartel', cl: 'Chegou ao local', sl: 'Saiu do local', ch: 'Chegou ao hospital', sh: 'Saiu do hospital', z0: 'Chegou no zero' };
  var CURTO = { ac: 'Acionada', sq: 'Saiu do quartel', cl: 'No local', sl: 'Saiu do local', ch: 'No hospital', sh: 'Saiu do hospital', z0: 'No zero' };
  function ultimo(e) { var u = 'ac'; PASSOS.forEach(function (p) { if (e.h[p]) u = p; }); return u; }
  function proximos(e) { var u = ultimo(e); return { ac: ['sq'], sq: ['cl'], cl: ['sl'], sl: ['z0', 'ch'], ch: ['sh'], sh: ['z0'], z0: [] }[u]; }
  function fase(e) {
    var u = ultimo(e), h = e.h[u];
    return { ac: 'acionada às ' + h, sq: 'a caminho desde ' + h, cl: 'no local desde ' + h, sl: 'voltando desde ' + h, ch: 'no hospital desde ' + h, sh: 'voltando do hospital desde ' + h, z0: 'no zero às ' + h }[u];
  }

  // ---------- as ocorrências do dia de serviço ----------
  var EST = { acionada: ['Acionada', 'sino'], andamento: ['Em andamento', 'anda'], finalizada: ['Finalizada', 'feito'] };
  var O = [
    { id: 'o1', est: 'acionada', h: '18h48', sb: '1', cid: 'Caruaru', nat: 'Incêndio', gru: 'Incêndio em vegetação', sub: '', end: 'Rua das Acácias, 120, Boa Vista', relato: 'Solicitante informa fogo num terreno baldio, ao lado de uma casa. Muita fumaça.', origem: 'Telefone 193', prot: '', vit: 0, vitEst: '', oficial: false, por: 'Sd LEMOS', emp: [], and: [] },
    { id: 'o2', est: 'acionada', h: '18h41', sb: '3', cid: 'Belo Jardim', nat: 'Atendimento pré-hospitalar', gru: 'Acidente de trânsito', sub: 'Colisão entre carro e moto', end: 'Avenida das Palmeiras, em frente ao mercado, Centro', relato: 'Colisão entre um carro e uma moto. O motociclista está no chão, consciente.', origem: 'CIODS', prot: 'CAD 2026-000412', vit: 1, vitEst: 'Consciente, com dor na perna', oficial: false, por: 'Sd LEMOS', emp: [{ g: 'ar302', h: { ac: '18h43', sq: '18h45' } }], and: [] },
    { id: 'o3', est: 'andamento', h: '17h32', sb: '1', cid: 'Caruaru', nat: 'Incêndio', gru: 'Incêndio em edificação', sub: 'Incêndio em residência', end: 'Rua do Sossego, 48, Salgado', relato: 'Fogo num quarto da casa. Os moradores já saíram. O vizinho desligou a energia.', origem: 'Telefone 193', prot: 'CAD 2026-000409', vit: 1, vitEst: 'Inalou fumaça, consciente', oficial: true, por: 'Sd LEMOS',
      emp: [{ g: 'abt101', h: { ac: '17h34', sq: '17h36', cl: '17h51' } }, { g: 'ar102', h: { ac: '17h40', sq: '17h42', cl: '17h58', sl: '18h20', ch: '18h36' } }],
      and: [{ h: '18h25', por: 'Sd LEMOS, despachante', sit: 'Fogo controlado. Rescaldo em andamento.', acoes: 'Uma vítima levada ao hospital pela AR 102.', riscos: 'Telhado do quarto comprometido.', reforco: false, apoio: 'Neoenergia no local.', prev: 'Encerrar em cerca de uma hora.' },
        { h: '17h55', por: '2º Sgt BARRETO, chefe da ABT 101', sit: 'Fogo em um cômodo, moradores fora da casa.', acoes: 'Combate com uma linha.', riscos: 'Botijão de gás na cozinha, já retirado.', reforco: false, apoio: '', prev: '' }] },
    { id: 'o4', est: 'andamento', h: '08h48', sb: '6', cid: 'Brejo da Madre de Deus', nat: 'Salvamento', gru: 'Busca e resgate', sub: 'Afogamento', end: 'Açude do Sítio Novo, zona rural', relato: 'Um homem entrou no açude ontem à tarde e não voltou. A família fez buscas na margem.', origem: 'CIODS', prot: 'CAD 2026-000398', vit: 1, vitEst: 'Desaparecida', oficial: true, por: 'Sd AMORIM',
      emp: [{ g: 'abs701', h: { ac: '08h50', sq: '09h05', cl: '10h20' } }, { g: 'ar601', h: { ac: '08h50', sq: '08h53', cl: '09h30' } }],
      and: [{ h: '15h10', por: '2º Sgt SAMPAIO, chefe da ABS 701', sit: 'Buscas com mergulho no trecho mais fundo, sem resultado até agora.', acoes: 'Três mergulhos. Varredura da margem com a AR 601.', riscos: 'Água turva, visibilidade quase nula.', reforco: false, apoio: 'Polícia Militar no local.', prev: 'Buscas seguem até escurecer.' }] },
    { id: 'o5', est: 'andamento', h: '18h02', sb: '2', cid: 'Bezerros', nat: 'Atendimento pré-hospitalar', gru: 'Caso clínico', sub: 'Mal súbito', end: 'Rua da Matriz, 300, Centro', relato: 'Idoso desmaiou na calçada. Respira, mas não responde.', origem: 'Telefone 193', prot: '', vit: 1, vitEst: 'Inconsciente, respirando', oficial: false, por: 'Sd LEMOS', emp: [{ g: 'ar202', h: { ac: '18h03', sq: '18h05', cl: '18h14', sl: '18h31' } }], and: [{ h: '18h16', por: '3º Sgt FONSECA, chefe da AR 202', sit: 'Vítima voltou a responder. Pressão baixa.', acoes: 'Imobilização e transporte.', riscos: '', reforco: false, apoio: '', prev: '' }] },
    { id: 'o6', est: 'finalizada', h: '15h27', sb: '5', cid: 'Santa Cruz do Capibaribe', nat: 'Incêndio', gru: 'Incêndio em vegetação', sub: 'Incêndio em terreno baldio', end: 'Loteamento Novo Horizonte, quadra 7', relato: 'Fogo em mato alto perto de um galpão.', origem: 'Telefone 193', prot: 'CAD 2026-000405', vit: 0, vitEst: '', oficial: false, por: 'Sd AMORIM', emp: [{ g: 'abt501', h: { ac: '15h29', sq: '15h31', cl: '15h44', sl: '16h30', z0: '16h46' } }], and: [], fim: { h: '16h32', motivo: 'Atendida', resumo: 'Fogo extinto. O galpão não foi atingido.', area: '300 m²', por: '3º Sgt MACEDO, chefe da ABT 501' } },
    { id: 'o7', est: 'finalizada', h: '14h09', sb: '1', cid: 'Caruaru', nat: 'Incêndio', gru: '', sub: '', end: 'Sem endereço confirmado', relato: 'Criança ao telefone dizendo que a escola pegava fogo. A escola negou.', origem: 'Telefone 193', prot: '', vit: 0, vitEst: '', oficial: false, por: 'Sd AMORIM', emp: [], and: [], fim: { h: '14h15', motivo: 'Trote', resumo: 'A direção da escola confirmou que não havia fogo.', por: 'Sd AMORIM, despachante' } },
    { id: 'o8', est: 'finalizada', h: '12h53', sb: '2', cid: 'Bezerros', nat: 'Atendimento pré-hospitalar', gru: 'Acidente de trânsito', sub: '', end: 'BR-232, perto do posto', relato: 'Queda de moto. Um carro particular levou a vítima antes da viatura chegar.', origem: 'Telefone 193', prot: '', vit: 1, vitEst: '', oficial: false, por: 'Sd AMORIM', emp: [{ g: 'ar202', h: { ac: '12h55', sq: '12h57', z0: '13h10' } }], and: [], fim: { h: '13h02', motivo: 'Cancelada', resumo: 'Solicitante avisou que a vítima foi levada por terceiros.', por: 'Sd AMORIM, despachante' } },
    { id: 'o9', est: 'finalizada', h: '11h46', sb: '1', cid: 'Caruaru', nat: 'Incêndio', gru: 'Vazamento de gás', sub: 'Botijão com fogo', end: 'Rua Nova, 15, Indianópolis', relato: 'Botijão vazando com fogo na cozinha depois da troca.', origem: 'Telefone 193', prot: 'CAD 2026-000401', vit: 0, vitEst: '', oficial: false, por: 'Sd AMORIM', emp: [{ g: 'abt101', h: { ac: '11h48', sq: '11h50', cl: '12h01', sl: '12h30', z0: '12h41' } }], and: [], fim: { h: '12h32', motivo: 'Atendida', resumo: 'Fogo extinto e botijão resfriado. Sem feridos.', por: '2º Sgt BARRETO, chefe da ABT 101' } }
  ];
  var achar = function (id) { return O.filter(function (o) { return o.id === id; })[0]; };
  var classe = function (o) { return [o.nat, o.gru, o.sub].filter(Boolean).join(' › '); };
  var titulo = function (o) { return o.sub || o.gru || o.nat; };

  // quem está com o aparelho: o despachante no computador, o chefe da ABT 101 no celular
  var E = { sel: 'o3', quem: 'desp', sinal: 'com', sb: 'todas', jan: null, celJan: null, celVer: '', dAba: 'andamento', dVer: '', dJan: null, cel: 'minha', motivo: 'Atendida', nat: 'Incêndio', gru: 'Incêndio em vegetação', sub: 'Incêndio em terreno baldio', mapa: 'aberto', fila: [], aviso: '', avisoCel: '' };
  var EU = 'abt101';
  function meuEmpenho() { var r = null; O.forEach(function (o) { o.emp.forEach(function (e) { if (e.g === EU && !e.h.z0 && !e.desvio) r = { o: o, e: e }; }); }); return r; }
  function situacao(g) {
    var x = G[g], r = { tipo: 'disp', txt: 'Disponível' };
    if (!x.gente.length) return { tipo: 'indisp', txt: 'Indisponível', motivo: 'Sem ninguém escalado agora' };
    if (x.baixa) return { tipo: 'indisp', txt: 'Baixada', motivo: x.baixa.motivo + ', desde ' + x.baixa.desde + (x.baixa.volta ? '. Volta prevista às ' + x.baixa.volta : ''), baixa: true };
    O.forEach(function (o) { o.emp.forEach(function (e) { if (e.g === g && !e.h.z0 && !e.desvio) r = { tipo: 'emp', txt: 'Empenhada', o: o, e: e }; }); });
    return r;
  }
  function guardar(txt) { if (E.sinal === 'sem') E.fila.push({ h: AGORA, txt: txt }); }

  // ---------- as peças ----------
  function selo(est, peq) { return '<span class="oc-est ' + est + (peq ? ' peq' : '') + '">' + ic(I[EST[est][1]]) + EST[est][0] + '</span>'; }
  function trilho(e, vertical) {
    var u = ultimo(e), comHosp = !!(e.h.ch || e.h.sh);
    var ps = PASSOS.filter(function (p) { return comHosp || (p !== 'ch' && p !== 'sh'); });
    return '<ol class="oc-trilho' + (vertical ? ' v' : '') + '">' + ps.map(function (p) {
      var feito = !!e.h[p], atual = p === u && p !== 'z0';
      return '<li class="' + (feito ? 'feito' : 'falta') + (atual ? ' atual' : '') + '"><i></i><span>' + (vertical ? ROT[p] : CURTO[p]) + '</span><b>' + (e.h[p] || (vertical ? '' : '·')) + '</b></li>';
    }).join('') + '</ol>';
  }
  function chipGuarnicao(o, e) { return '<span class="oc-chip">' + ic(I[G[e.g].t]) + '<b>' + G[e.g].v + '</b>' + (e.desvio ? 'desviada' : fase(e).replace(/ (às|desde) .*/, '')) + '</span>'; }
  function naoEnviado(o) { return E.sinal === 'sem' && o.pend ? '<span class="oc-pend">' + ic(I.semsinal) + 'Não enviado</span>' : ''; }

  function cartao(o) {
    var g = o.emp.filter(function (e) { return !e.h.z0; });
    return '<li><button type="button" class="oc-cartao ' + o.est + (E.sel === o.id ? ' sel' : '') + '" data-oc="sel:' + o.id + '" aria-pressed="' + (E.sel === o.id) + '">' +
      '<span class="alto"><b class="hora">' + o.h + '</b><span class="sb">' + nomeSB(o.sb).split(',')[0] + '</span>' + naoEnviado(o) + '</span>' +
      '<span class="tit">' + esc(titulo(o)) + '</span><span class="onde">' + esc(o.nat === titulo(o) ? o.cid : o.nat + ', ' + o.cid) + '</span>' +
      (o.est === 'finalizada' ? '<span class="fim">' + o.fim.motivo + ', às ' + o.fim.h + '</span>' : '<span class="relato">' + esc(o.relato) + '</span>') +
      (o.est !== 'finalizada' ? '<span class="chips">' + (g.length ? g.map(function (e) { return chipGuarnicao(o, e); }).join('') : '<span class="oc-chip falta">Sem guarnição empenhada</span>') + '</span>' : '') +
    '</button></li>';
  }

  // o detalhe da ocorrência: as guarnições com o trilho dos horários, o acionamento, a linha do tempo do andamento e o encerramento
  function detalhe(o, noCel) {
    var aberta = o.est !== 'finalizada', meu = noCel;
    var dado = function (r, v) { return v ? '<div><dt>' + r + '</dt><dd>' + esc(v) + '</dd></div>' : ''; };
    var emp = o.emp.map(function (e, i) {
      var px = proximos(e), x = G[e.g];
      return '<li class="oc-emp"><div class="cab">' + ic(I[x.t]) + '<b>' + x.v + '</b><span>' + chefe(e.g) + ', ' + nomeSB(x.sb).split(',')[0] + '</span><a class="oc-liga" href="#despacho" aria-label="Ligar para a ' + x.v + '">' + ic(I.tel) + '</a></div>' +
        trilho(e) + (aberta && px.length && !noCel ? '<div class="oc-marca"><span>' + (e.desvio ? 'Desviada para outra ocorrência' : fase(e)) + '</span>' + px.map(function (p, k) { return '<button type="button" class="botao ' + (k ? 'discreto' : 'secundario') + ' peq" data-oc="passo:' + o.id + ':' + i + ':' + p + '">' + ROT[p] + '</button>'; }).join('') + '</div>' : '') + '</li>';
    }).join('');
    return '<div class="oc-det' + (noCel ? ' cel' : '') + '">' +
      '<header><div class="l1">' + selo(o.est) + '<span class="desde">acionada às ' + o.h + '</span>' + naoEnviado(o) + (noCel ? '' : '<button type="button" class="botao discreto so-icone" data-oc="sel:" aria-label="Fechar o detalhe">' + ic(I.x) + '</button>') + '</div>' +
        '<h4>' + esc(titulo(o)) + '</h4><p class="cls">' + esc(classe(o)) + '</p>' +
        '<p class="end">' + ic(I.pino) + '<span>' + esc(o.end) + ', ' + o.cid + '<small>' + nomeSB(o.sb) + '</small></span></p>' +
        '<div class="acoes">' + (noCel ? '' : aberta ? '<button type="button" class="botao principal" data-oc="jan:andamento">Atualizar andamento</button><button type="button" class="botao secundario" data-oc="jan:fim">Finalizar</button>' : '<button type="button" class="botao secundario" data-oc="reabrir:' + o.id + '">' + ic(I.volta) + 'Reabrir</button>') +
          '<button type="button" class="botao discreto" data-oc="rota:">' + ic(I.rota) + 'Traçar rota</button><button type="button" class="botao discreto" data-oc="zap:">' + ic(I.msg) + 'WhatsApp</button><button type="button" class="botao discreto" data-oc="copia:">' + ic(I.copia) + 'Copiar</button></div></header>' +
      '<section><h5>Guarnições empenhadas <span class="n">' + o.emp.length + '</span>' + (aberta && !noCel ? '<button type="button" class="botao discreto peq" data-oc="jan:empenho">' + ic(I.mais) + 'Empenhar</button>' : '') + '</h5>' +
        (o.emp.length ? '<ul class="oc-emps">' + emp + '</ul>' : '<p class="oc-vazio alerta">Nenhuma guarnição empenhada ainda.' + (noCel ? '' : ' <button type="button" class="oc-link" data-oc="jan:empenho">Empenhar agora</button>') + '</p>') + '</section>' +
      (o.fim ? '<section><h5>Encerramento</h5><dl class="oc-dados">' + dado('Motivo', o.fim.motivo) + dado('Encerrada às', o.fim.h) + dado('Resumo final', o.fim.resumo) + dado('Área atingida', o.fim.area) + dado('Quem finalizou', o.fim.por) + '</dl></section>' : '') +
      '<section><h5>Andamento <span class="n">' + o.and.length + '</span></h5>' + (o.and.length ? '<ol class="oc-tempo">' + o.and.map(function (a) {
        return '<li' + (a.pend && E.sinal === 'sem' ? ' class="pend"' : '') + '><div class="q"><b>' + a.h + '</b><span>' + esc(a.por) + '</span>' + (a.pend && E.sinal === 'sem' ? '<span class="oc-pend">' + ic(I.semsinal) + 'Não enviado</span>' : '') + '</div><p>' + esc(a.sit) + '</p>' +
          '<dl class="oc-dados curto">' + dado('Ações realizadas', a.acoes) + dado('Riscos que continuam', a.riscos) + dado('Apoio de outras instituições', a.apoio) + dado('Previsão', a.prev) + (a.reforco ? dado('Reforço', 'Precisa de reforço') : '') + '</dl></li>';
      }).join('') + '</ol>' : '<p class="oc-vazio">Sem registro de andamento. O primeiro passa a ocorrência para "Em andamento".</p>') + '</section>' +
      '<section><h5>Acionamento' + (aberta && !noCel ? '<button type="button" class="botao discreto peq" data-oc="jan:editar">' + ic(I.lapis) + 'Editar</button>' : '') + '</h5><dl class="oc-dados">' + dado('Relato de quem ligou', o.relato) + dado('Origem do chamado', o.origem) + dado('Protocolo externo', o.prot) + dado('Vítimas', o.vit ? o.vit + (o.vitEst ? ': ' + o.vitEst.charAt(0).toLowerCase() + o.vitEst.slice(1) : '') : 'Nenhuma informada') + dado('Oficial de operações', o.oficial ? 'Acionado' : 'Não acionado') + dado('Registrada por', o.por + ', despachante') + '</dl></section>' +
    '</div>';
  }

  // ---------- os formulários (os mesmos na janela do computador e na tela cheia do celular) ----------
  var NAT = { 'Incêndio': { 'Incêndio em vegetação': ['Incêndio em terreno baldio', 'Incêndio em mata', 'Incêndio em canavial'], 'Incêndio em edificação': ['Incêndio em residência', 'Incêndio em comércio', 'Incêndio em indústria'], 'Vazamento de gás': ['Botijão com fogo', 'Botijão sem fogo'] },
    'Atendimento pré-hospitalar': { 'Acidente de trânsito': ['Colisão entre carro e moto', 'Colisão entre carros', 'Atropelamento', 'Queda de moto'], 'Caso clínico': ['Mal súbito', 'Convulsão'] },
    'Salvamento': { 'Busca e resgate': ['Afogamento', 'Pessoa perdida em mata'], 'Animais': ['Captura de animal', 'Animal em risco'] }, 'Prevenção': {}, 'Atividade comunitária': {} };
  var MOTIVOS = [['Atendida', 'A guarnição atuou. Conta no Mapa pela natureza.'], ['Sem atuação', 'A guarnição foi, mas não precisou atuar.'], ['Cancelada', 'Chamado real, encerrado antes da chegada.'], ['Trote', 'Chamada falsa.'], ['Destaque', 'Linha própria no Mapa.'], ['Anulada', 'Registro que não devia existir. Não conta em lugar nenhum.']];
  function campo(rot, corpo, extra) { return '<div class="campo' + (extra ? ' ' + extra : '') + '"><span class="rot">' + rot + '</span>' + corpo + '</div>'; }
  function texto(v, ph, linhas) { return linhas ? '<textarea rows="' + linhas + '" placeholder="' + esc(ph || '') + '">' + esc(v || '') + '</textarea>' : '<input type="text" value="' + esc(v || '') + '" placeholder="' + esc(ph || '') + '">'; }
  function opcoes(nome, lista, sel, k) { return '<div class="oc-ops" role="radiogroup" aria-label="' + nome + '">' + lista.map(function (x) { return '<button type="button" role="radio" aria-checked="' + (x === sel) + '" data-oc="' + k + ':' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>'; }
  function simNao(v) { return '<div class="oc-ops"><button type="button" role="radio" aria-checked="' + !v + '">Não</button><button type="button" role="radio" aria-checked="' + !!v + '">Sim</button></div>'; }

  // a classificação em três níveis (decisões 13 e 14): natureza, grupo, subgrupo, com "Outro" no fim
  function classificacao(obrigatoria) {
    var grupos = Object.keys(NAT[E.nat] || {}), subs = (NAT[E.nat] || {})[E.gru] || [];
    return '<div class="oc-classe">' +
      campo('Natureza', opcoes('Natureza', Object.keys(NAT), E.nat, 'nat')) +
      (grupos.length ? campo('Grupo' + (obrigatoria ? '' : ' <span class="opc">(pode ficar para depois)</span>'), opcoes('Grupo', grupos, E.gru, 'gru')) : '') +
      (subs.length ? campo('Subgrupo' + (obrigatoria ? '' : ' <span class="opc">(pode ficar para depois)</span>'), opcoes('Subgrupo', subs.concat(['Outro']), E.sub, 'sub') + (E.sub === 'Outro' ? '<input type="text" class="outro" placeholder="Escreva o que não achou na lista" aria-label="Outro subgrupo">' : '')) : '') +
      '<p class="oc-caminho">' + [E.nat, grupos.length ? E.gru : '', subs.length ? E.sub : ''].filter(Boolean).join(' › ') + '</p></div>';
  }
  function formAcionar() {
    return '<header><div><h4>Nova ocorrência</h4><p>Só a natureza e a cidade são obrigatórias. O resto pode entrar depois.</p></div><button type="button" class="botao discreto so-icone" data-oc="jan:" aria-label="Fechar">' + ic(I.x) + '</button></header><div class="corpo">' +
      classificacao(false) +
      '<div class="oc-dois">' + campo('Cidade', '<input type="text" value="Caruaru"><span class="ajuda">Atendida pela 1ª SB.</span>') + campo('SB da ocorrência', '<select><option>1ª SB, Caruaru</option><option>2ª SB, Bezerros</option><option>3ª SB, Belo Jardim</option><option>7ª SB, Mergulho</option></select><span class="ajuda">Vem com a da cidade. Você pode trocar.</span>') + '</div>' +
      campo('Endereço <span class="opc">(opcional)</span>', '<div class="oc-end"><input type="text" value="Rua das Ac" aria-label="Endereço"><button type="button" class="botao secundario">' + ic(I.pino) + 'Marcar no mapa</button></div><ul class="oc-sug"><li><b>Rua das Acácias</b>, Boa Vista, Caruaru</li><li><b>Rua das Açucenas</b>, Indianópolis, Caruaru</li></ul>') +
      campo('Relato de quem ligou <span class="opc">(opcional)</span>', texto('', 'O que a pessoa contou', 3)) +
      '<div class="oc-dois">' + campo('Origem do chamado', '<select><option>Telefone 193</option><option>CIODS</option><option>Presencial</option></select>') + campo('Acionada às', '<input type="text" value="' + AGORA + '"><span class="ajuda">A hora de agora. Ajuste se registrar depois.</span>') + '</div>' +
      '</div><footer><span class="oc-quem">Registrada por Sd LEMOS, despachante</span><button type="button" class="botao secundario" data-oc="jan:">Cancelar</button><button type="button" class="botao principal" data-oc="salvar:acionar">Registrar e empenhar</button></footer>';
  }
  function formAndamento(o) {
    return '<header><div><h4>Atualizar andamento</h4><p>' + esc(titulo(o)) + ', ' + o.cid + '. Cada registro fica na linha do tempo, com a hora e o seu nome.</p></div><button type="button" class="botao discreto so-icone" data-oc="jan:" aria-label="Fechar">' + ic(I.x) + '</button></header><div class="corpo">' +
      campo('Situação constatada no local', texto('', 'O que a guarnição encontrou', 3)) + campo('Ações realizadas <span class="opc">(opcional)</span>', texto('', '', 2)) + campo('Riscos que continuam <span class="opc">(opcional)</span>', texto('', '', 2)) +
      '<div class="oc-dois">' + campo('Precisa de reforço?', simNao(false)) + campo('Apoio de outras instituições <span class="opc">(opcional)</span>', texto('', 'PM, SAMU, Neoenergia…')) + '</div>' +
      campo('Previsão <span class="opc">(opcional)</span>', texto('', 'Como deve evoluir')) +
      '<p class="oc-nota">Um registro não se edita depois. Errou? Faça outro corrigindo.</p>' +
      '</div><footer><span class="oc-quem">' + AGORA + '</span><button type="button" class="botao secundario" data-oc="jan:">Cancelar</button><button type="button" class="botao principal" data-oc="salvar:andamento">Registrar andamento</button></footer>';
  }
  function formFim(o) {
    var m = E.motivo, atendida = m === 'Atendida', anulada = m === 'Anulada', veg = atendida && (o ? o.gru : E.gru) === 'Incêndio em vegetação';
    return '<header><div><h4>Finalizar ocorrência</h4><p>' + (o ? esc(titulo(o)) + ', ' + o.cid + '. ' : '') + 'Os campos mudam com o motivo.</p></div><button type="button" class="botao discreto so-icone" data-oc="jan:" aria-label="Fechar">' + ic(I.x) + '</button></header><div class="corpo">' +
      campo('Motivo', '<div class="oc-motivos" role="radiogroup" aria-label="Motivo">' + MOTIVOS.map(function (x) { return '<button type="button" role="radio" aria-checked="' + (x[0] === m) + '" data-oc="motivo:' + x[0] + '"><b>' + x[0] + '</b><small>' + x[1] + '</small></button>'; }).join('') + '</div>') +
      (anulada ? '<p class="oc-nota forte">A ocorrência anulada não conta no Mapa e não gera mensagem. Ela continua no Histórico, com o seu nome e a hora.</p>' + campo('Por que anular', texto('', 'Registro repetido, teste, erro de digitação…', 2))
        : (atendida ? '<div class="oc-exige"><p><b>Confirme a classificação.</b> Na Atendida, a natureza, o grupo e o subgrupo são obrigatórios: é comum mudarem depois que a guarnição chega.</p>' + classificacao(true) + '</div>' : '') +
          '<div class="oc-dois">' + campo('Encerrada às', '<input type="text" value="' + AGORA + '"><span class="ajuda">A hora de agora. Ajuste se precisar.</span>') + (veg ? campo('Área atingida', '<div class="oc-end"><input type="text" value="" placeholder="Quanto" aria-label="Área atingida"><select aria-label="Unidade"><option>m²</option><option>hectare</option></select></div><span class="ajuda">Pedida nos incêndios em vegetação.</span>') : '<span></span>') + '</div>' +
          campo('Resumo final', texto('', 'O que foi feito e como ficou', 3)) +
          (atendida ? '<div class="oc-dois">' + campo('Danos materiais <span class="opc">(opcional)</span>', texto('', '')) + campo('Causa provável <span class="opc">(opcional)</span>', texto('', '')) + '</div><div class="oc-dois">' + campo('Houve apoio de outras instituições?', simNao(false)) + campo('AVCB', '<div class="oc-ops"><button type="button" role="radio" aria-checked="false">Sim</button><button type="button" role="radio" aria-checked="false">Não</button><button type="button" role="radio" aria-checked="true">Não se aplica</button></div>') + '</div>' + campo('Situação do local depois <span class="opc">(opcional)</span>', texto('', '')) : '')) +
      '</div><footer><span class="oc-quem">' + (o && o.emp.some(function (e) { return !e.h.z0; }) && !anulada ? 'As guarnições continuam marcando os horários até chegar no zero.' : '') + '</span><button type="button" class="botao secundario" data-oc="jan:">Cancelar</button><button type="button" class="botao ' + (anulada ? 'perigoso cheio' : 'principal') + '" data-oc="salvar:fim">' + (anulada ? 'Anular ocorrência' : 'Finalizar como ' + m) + '</button></footer>';
  }
  function formEmpenho(o) {
    var ja = o ? o.emp.map(function (e) { return e.g; }) : [], sb = o ? o.sb : '1';
    var linha = function (g) {
      var s = situacao(g), x = G[g], dentro = ja.indexOf(g) >= 0, volta = s.tipo === 'emp' && ultimo(s.e) !== 'ac' && (ultimo(s.e) === 'sl' || ultimo(s.e) === 'sh');
      var pode = !dentro && (s.tipo === 'disp' || volta);
      return '<li class="' + s.tipo + (dentro ? ' dentro' : '') + '"><span class="v">' + ic(I[x.t]) + '<b>' + x.v + '</b></span><span class="q">' + (chefe(g) || 'Ninguém escalado') + (x.gente.length ? '<small>' + x.gente.length + ' na guarnição</small>' : '') + '</span>' +
        '<span class="s">' + (dentro ? 'Já está nesta ocorrência' : s.tipo === 'disp' ? '<i class="pt"></i>Disponível' : s.tipo === 'emp' ? esc(titulo(s.o)) + ', ' + fase(s.e) : s.motivo) + '</span>' +
        (pode ? '<button type="button" class="botao ' + (volta ? 'secundario' : 'principal') + ' peq" data-oc="empenhar:' + g + '">' + (volta ? 'Desviar para cá' : 'Empenhar') + '</button>' : '<span></span>') + '</li>';
    };
    var da = Object.keys(G).filter(function (g) { return G[g].sb === sb; }), outras = Object.keys(G).filter(function (g) { return G[g].sb !== sb; });
    return '<header><div><h4>Empenhar guarnição</h4><p>' + (o ? esc(titulo(o)) + ', ' + o.cid + '. ' : '') + 'Quem está escalado em cada uma vem da escala de agora.</p></div><button type="button" class="botao discreto so-icone" data-oc="jan:" aria-label="Fechar">' + ic(I.x) + '</button></header><div class="corpo">' +
      '<h5 class="oc-sub">Da ' + nomeSB(sb) + '</h5><ul class="oc-lista-g">' + da.map(linha).join('') + '</ul><h5 class="oc-sub">Das outras SBs</h5><ul class="oc-lista-g">' + outras.map(linha).join('') + '</ul>' +
      '<p class="oc-nota">A guarnição que está voltando pode ser desviada: a volta da outra ocorrência fica encerrada, com a marca "desviada".</p>' +
      '</div><footer><span class="oc-quem">A hora do empenho é a de agora, ' + AGORA + '.</span><button type="button" class="botao secundario" data-oc="jan:">Fechar</button></footer>';
  }
  function formBaixa() {
    return '<header><div><h4>Baixar a ABT 101</h4><p>A guarnição fica indisponível até alguém marcar "Voltou ao serviço". A escala não muda.</p></div><button type="button" class="botao discreto so-icone" data-oc="jan:" aria-label="Fechar">' + ic(I.x) + '</button></header><div class="corpo">' +
      campo('Motivo', texto('', 'Pane, abastecimento, falta de material…')) + campo('Previsão de volta <span class="opc">(opcional)</span>', '<input type="text" placeholder="Que horas">') +
      '</div><footer><span class="oc-quem">Marcada por 2º Sgt BARRETO, às ' + AGORA + '</span><button type="button" class="botao secundario" data-oc="jan:">Cancelar</button><button type="button" class="botao principal" data-oc="salvar:baixa">Baixar guarnição</button></footer>';
  }
  function janela() {
    var o = achar(E.sel);
    var f = { acionar: formAcionar, andamento: function () { return formAndamento(o); }, fim: function () { return formFim(o); }, empenho: function () { return formEmpenho(o); }, editar: formAcionar, baixa: formBaixa }[E.jan];
    return f ? '<div class="oc-veu"><div class="oc-jan" role="dialog" aria-label="Formulário">' + f() + '</div></div>' : '';
  }

  // ---------- a tela do despachante, no computador ----------
  function faixaSinal() {
    return E.sinal === 'sem' ? '<div class="oc-semsinal" role="status">' + ic(I.semsinal) + '<span><b>Sem sinal.</b> ' + (E.fila.length ? (E.fila.length === 1 ? '1 registro guardado' : E.fila.length + ' registros guardados') + ' neste aparelho. Seguem sozinhos quando o sinal voltar.' : 'Você pode continuar: o que registrar fica guardado neste aparelho e segue sozinho quando o sinal voltar.') + '</span>' + (E.fila.length ? '<button type="button" class="oc-link" data-oc="verfila:">Ver o que falta enviar</button>' : '') + '</div>' : '';
  }
  function resumoGuarnicoes() {
    var c = { disp: 0, emp: 0, indisp: 0 }; Object.keys(G).forEach(function (g) { c[situacao(g).tipo]++; });
    return '<a class="oc-resumo" href="#guarnicoes"><span>Guarnições agora</span><b class="disp">' + c.disp + '</b>disponíveis<b class="emp">' + c.emp + '</b>empenhadas<b class="indisp">' + c.indisp + '</b>indisponíveis<u>Ver o painel</u></a>';
  }
  function menu(atual) {
    var it = [['lista', 'Ocorrências'], ['grupo', 'Guarnições do dia'], ['mapa', 'Mapa'], ['tabela', 'Tabela'], ['hist', 'Histórico']];
    return '<nav class="oc-menu" aria-label="Módulo de ocorrências"><div class="casa"><b>Ocorrências</b><small>2º GB</small></div><ul>' + it.map(function (x) { return '<li' + (x[1] === atual ? ' class="atual"' : '') + '>' + ic(I[x[0]]) + x[1] + '</li>'; }).join('') + '</ul><ul><li>' + ic(I.tabela) + 'Espelho do Mapa</li></ul></nav>';
  }
  function telaDespacho() {
    var el = document.querySelector('[data-oc-tela="pc"]'); if (!el) return;
    var militar = E.quem === 'militar', lista = O.filter(function (o) { return E.sb === 'todas' || o.sb === E.sb; });
    var col = function (est, tit) { var l = lista.filter(function (o) { return o.est === est; }); return '<section class="oc-col ' + est + '" aria-label="' + tit + '"><h4>' + ic(I[EST[est][1]]) + tit + '<span class="n">' + l.length + '</span></h4><ul>' + (l.length ? l.map(cartao).join('') : '<li class="oc-vazio">Nenhuma.</li>') + '</ul></section>'; };
    var o = achar(E.sel);
    el.innerHTML = '<div class="oc-app">' + menu('Ocorrências') + '<div class="oc-palco">' +
      '<header class="oc-topo"><div><h3>Ocorrências</h3><p>Dia de serviço de 14/12, das 08h às 08h. Agora são ' + AGORA + '.</p></div>' +
        (militar ? '<div class="oc-assumir"><span>Você está de serviço na ABT 201 e não está despachando.</span><button type="button" class="botao secundario" data-oc="quem:assumiu">Assumir o despacho</button></div>'
          : '<span class="oc-despacha">' + (E.quem === 'assumiu' ? 'Você assumiu o despacho até as 08h, junto com Sd LEMOS' : 'Despachando: Sd LEMOS, Despachante 1 da 1ª SB') + '</span><button type="button" class="botao principal" data-oc="jan:acionar">' + ic(I.mais) + 'Nova ocorrência</button>') + '</header>' +
      faixaSinal() +
      '<div class="oc-filtros"><div class="oc-sbs" role="group" aria-label="SB">' + [['todas', 'Todas']].concat(SBS.map(function (s) { return [s[0], s[1]]; })).map(function (s) { var n = O.filter(function (o) { return (s[0] === 'todas' || o.sb === s[0]) && o.est !== 'finalizada'; }).length; return '<button type="button" aria-pressed="' + (E.sb === s[0]) + '" data-oc="sb:' + s[0] + '">' + s[1] + (n ? '<span>' + n + '</span>' : '') + '</button>'; }).join('') + '</div>' + resumoGuarnicoes() + '</div>' +
      '<div class="oc-quadro' + (o ? ' com-det' : '') + '"><div class="oc-cols">' + col('acionada', 'Acionadas') + col('andamento', 'Em andamento') + col('finalizada', 'Finalizadas neste serviço') + '</div>' + (o ? '<aside class="oc-lado" aria-label="Detalhe da ocorrência">' + (militar ? detalhe(o, true) : detalhe(o)) + '</aside>' : '') + '</div>' +
      (E.aviso ? '<div class="oc-aviso"><div class="aviso" role="status"><span class="dito">' + esc(E.aviso) + '</span><button type="button" class="fecha" data-oc="aviso:" aria-label="Fechar">' + ic(I.x) + '</button></div></div>' : '') +
      (militar ? '' : janela()) + '</div></div>';
  }

  // ---------- o celular do chefe da guarnição ----------
  function barraCel(ativo) {
    return '<nav class="oc-nav" aria-label="Ocorrências no celular"><button type="button" data-oc="cel:minha" aria-current="' + (ativo === 'minha') + '">' + ic(I.sino) + 'Minha</button><button type="button" data-oc="cel:outras" aria-current="' + (ativo === 'outras') + '">' + ic(I.lista) + 'Todas</button><button type="button" data-oc="cel:guarn" aria-current="' + (ativo === 'guarn') + '">' + ic(I.grupo) + 'Guarnição</button></nav>';
  }
  function telaChefe() {
    var el = document.querySelector('[data-oc-tela="cel"]'); if (!el) return;
    var m = meuEmpenho(), h = '<div class="oc-cel"><header class="oc-cel-topo">' + ic(I.caminhao) + '<div><b>ABT 101</b><small>2º Sgt BARRETO, chefe</small></div>' + (E.sinal === 'sem' ? '<span class="oc-pend">' + ic(I.semsinal) + (E.fila.length ? E.fila.length + ' para enviar' : 'Sem sinal') + '</span>' : '<span class="oc-ok">Tudo enviado</span>') + '</header>';
    if (E.cel === 'outras' && E.celVer && achar(E.celVer)) {
      h += '<div class="oc-cel-corpo sem-borda"><button type="button" class="oc-volta" data-oc="celver:">' + ic(I.volta) + 'Todas as ocorrências</button>' + detalhe(achar(E.celVer), true) + '</div>';
    } else if (E.cel === 'outras') {
      h += '<div class="oc-cel-corpo"><h4 class="oc-cel-tit">Ocorrências do serviço</h4><p class="oc-cel-sub">Você vê todas. Edita só aquela em que a sua guarnição está empenhada.</p><ul class="oc-cel-lista">' + O.filter(function (o) { return o.est !== 'finalizada'; }).map(function (o) {
        var minha = o.emp.some(function (e) { return e.g === EU && !e.h.z0 && !e.desvio; });
        return '<li><button type="button" class="' + o.est + '" data-oc="celver:' + o.id + '">' + selo(o.est, true) + '<b>' + esc(titulo(o)) + '</b><span>' + o.h + ', ' + o.cid + '</span>' + (minha ? '<i>Sua guarnição</i>' : '') + '</button></li>'; }).join('') + '</ul></div>';
    } else if (E.cel === 'guarn') {
      var s = situacao(EU);
      h += '<div class="oc-cel-corpo"><h4 class="oc-cel-tit">ABT 101</h4><p class="oc-cel-sub">' + nomeSB('1') + '. Quem está escalado agora, pela escala.</p><ul class="oc-gente">' + G[EU].gente.map(function (p) { return '<li><span>' + p[0] + '</span><b>' + p[1] + '</b></li>'; }).join('') + '</ul>' +
        (G[EU].baixa ? '<div class="oc-baixada"><b>Baixada desde ' + G[EU].baixa.desde + '</b><span>' + esc(G[EU].baixa.motivo) + '</span><button type="button" class="botao principal" data-oc="voltou:' + EU + '">Voltou ao serviço</button></div>' : '<button type="button" class="botao secundario largo" data-oc="baixar:"' + (s.tipo === 'emp' ? ' disabled' : '') + '>' + ic(I.baixa) + 'Baixar a guarnição</button>' + (s.tipo === 'emp' ? '<p class="oc-cel-sub">Não dá para baixar com a guarnição empenhada.</p>' : '')) + '</div>';
    } else if (m) {
      var o = m.o, e = m.e, px = proximos(e);
      h += '<div class="oc-cel-corpo com-pe"><div class="oc-cel-cab ' + o.est + '">' + selo(o.est) + '<span>acionada às ' + o.h + '</span></div>' +
        '<h4 class="oc-cel-tit">' + esc(titulo(o)) + '</h4><p class="oc-cel-end">' + esc(o.end) + ', ' + o.cid + '</p>' +
        '<div class="oc-cel-atalhos"><button type="button" class="botao secundario" data-oc="rota:">' + ic(I.rota) + 'Traçar rota</button><button type="button" class="botao secundario" data-oc="cel:' + (E.cel === 'relato' ? 'minha' : 'relato') + '" aria-expanded="' + (E.cel === 'relato') + '">' + (E.cel === 'relato' ? 'Esconder o relato' : 'Ver o relato') + '</button></div>' +
        (E.cel === 'relato' ? '<p class="oc-cel-relato">' + esc(o.relato) + (o.vit ? ' Vítimas: ' + o.vit + (o.vitEst ? ', ' + o.vitEst.charAt(0).toLowerCase() + o.vitEst.slice(1) : '') + '.' : '') + '</p>' : '') +
        '<h5 class="oc-cel-h">Horários da ABT 101</h5>' + trilho(e, true) +
        (o.est === 'finalizada' ? '<p class="oc-cel-sub">Ocorrência finalizada às ' + o.fim.h + '. Continue marcando os horários até chegar no zero.</p>' : '<div class="oc-cel-atalhos"><button type="button" class="botao secundario" data-oc="celand:">Atualizar andamento</button><button type="button" class="botao secundario" data-oc="celfim:">Finalizar</button></div>') + '</div>' +
        '<div class="oc-cel-pe">' + (E.avisoCel ? '<p class="oc-toque" role="status"><span>' + esc(E.avisoCel) + '</span><button type="button" data-oc="desfaz:">Desfazer</button><button type="button" data-oc="ajusta:">Ajustar hora</button></p>' : '<p class="oc-toque quieto">' + fase(e).charAt(0).toUpperCase() + fase(e).slice(1) + '.</p>') +
        px.map(function (p, k) { return '<button type="button" class="' + (k ? 'oc-segundo' : 'oc-grande') + '" data-oc="toque:' + p + '">' + (k ? ic(I.hosp) : '') + '<b>' + ROT[p] + '</b>' + (k ? '' : '<span>' + AGORA + '</span>') + '</button>'; }).join('') + '</div>';
    } else {
      h += '<div class="oc-cel-corpo"><div class="oc-livre">' + ic(I.feito) + '<h4>ABT 101 disponível</h4><p>Nenhuma ocorrência para a sua guarnição agora. Quando o despachante empenhar a ABT 101, a ocorrência abre aqui.</p><button type="button" class="botao secundario" data-oc="cel:outras">Ver as ocorrências do serviço</button></div></div>';
    }
    var alvo = m ? m.o : achar('o3');
    var folha = E.celJan ? '<div class="oc-cel-folha"><div class="oc-jan" role="dialog" aria-label="Formulário">' + ({ andamento: function () { return formAndamento(alvo); }, fim: function () { return formFim(alvo); }, baixa: formBaixa }[E.celJan])() + '</div></div>' : '';
    el.innerHTML = h + barraCel(E.cel === 'relato' ? 'minha' : E.cel) + folha + '</div>';
  }
  // o celular do despachante: as três colunas viram abas; o detalhe e os formulários ocupam a tela toda
  function telaDespachoCel() {
    var el = document.querySelector('[data-oc-tela="despcel"]'); if (!el) return;
    var h = '<div class="oc-cel"><header class="oc-cel-topo"><div><b>Ocorrências</b><small>Sd LEMOS, despachando</small></div>' + (E.sinal === 'sem' ? '<span class="oc-pend">' + ic(I.semsinal) + (E.fila.length ? E.fila.length + ' para enviar' : 'Sem sinal') + '</span>' : '<span class="oc-ok">Tudo enviado</span>') + '</header>';
    var o = E.dVer && achar(E.dVer);
    if (o) h += '<div class="oc-cel-corpo sem-borda"><button type="button" class="oc-volta" data-oc="dver:">' + ic(I.volta) + 'Ocorrências</button>' + detalhe(o).replace(/data-oc="jan:/g, 'data-oc="djan:').replace(/data-oc="sel:"/g, 'data-oc="dver:" hidden') + '</div>';
    else h += '<div class="oc-abas-est" role="tablist" aria-label="Estado">' + ['acionada', 'andamento', 'finalizada'].map(function (s) { return '<button type="button" role="tab" class="' + s + '" aria-selected="' + (E.dAba === s) + '" data-oc="daba:' + s + '">' + ic(I[EST[s][1]]) + (s === 'finalizada' ? 'Finalizadas' : s === 'acionada' ? 'Acionadas' : 'Em andamento') + '<b>' + O.filter(function (x) { return x.est === s; }).length + '</b></button>'; }).join('') + '</div>' +
      '<div class="oc-cel-corpo"><ul class="oc-cel-cartoes">' + (O.filter(function (x) { return x.est === E.dAba; }).map(cartao).join('').replace(/data-oc="sel:/g, 'data-oc="dver:').replace(/ sel"/g, '"') || '<li class="oc-vazio">Nenhuma.</li>') + '</ul></div><div class="oc-cel-pe"><button type="button" class="oc-grande nova" data-oc="djan:acionar">' + ic(I.mais) + '<b>Nova ocorrência</b></button></div>';
    var f = E.dJan && { acionar: formAcionar, andamento: function () { return formAndamento(o); }, fim: function () { return formFim(o); }, empenho: function () { return formEmpenho(o); }, editar: formAcionar }[E.dJan];
    el.innerHTML = h + (f ? '<div class="oc-cel-folha"><div class="oc-jan" role="dialog" aria-label="Formulário">' + f() + '</div></div>' : '') + '</div>';
  }
  // os estados do celular, lado a lado, sem interação: para ver de uma vez
  function estadosDoCelular() {
    var el = document.querySelector('[data-oc-estados]'); if (!el) return;
    var falso = function (h, rot) { var e = { g: EU, h: h }, px = proximos(e); return '<figure><div class="oc-cel mini"><div class="oc-cel-pe solto"><p class="oc-toque quieto">' + fase(e).charAt(0).toUpperCase() + fase(e).slice(1) + '.</p>' + (px.length ? px.map(function (p, k) { return '<span class="' + (k ? 'oc-segundo' : 'oc-grande') + '">' + (k ? ic(I.hosp) : '') + '<b>' + ROT[p] + '</b>' + (k ? '' : '<span>' + AGORA + '</span>') + '</span>'; }).join('') : '<span class="oc-grande feito">' + ic(I.feito) + '<b>Disponível de novo</b></span>') + '</div></div><figcaption>' + rot + '</figcaption></figure>'; };
    el.innerHTML = falso({ ac: '17h34' }, 'Acabou de ser acionada: um botão só.') + falso({ ac: '17h34', sq: '17h36', cl: '17h51', sl: '18h40' }, 'Saiu do local: voltar ao zero é o botão grande; o hospital fica embaixo.') + falso({ ac: '17h34', sq: '17h36', cl: '17h51', sl: '18h40', ch: '18h50' }, 'No hospital.') + falso({ ac: '17h34', sq: '17h36', cl: '17h51', sl: '18h40', z0: '18h52' }, 'Chegou no zero: a guarnição volta a ficar disponível.');
  }

  // ---------- os formulários, de perto ----------
  function formularios() {
    var q = function (sel, html) { var el = document.querySelector(sel); if (el) el.innerHTML = '<div class="oc-jan solta">' + html + '</div>'; };
    q('[data-oc-form="acionar"]', formAcionar()); q('[data-oc-form="andamento"]', formAndamento(achar('o3'))); q('[data-oc-form="fim"]', formFim(null)); q('[data-oc-form="empenho"]', formEmpenho(achar('o1'))); q('[data-oc-form="baixa"]', formBaixa());
  }

  // ---------- o painel diário das guarnições ----------
  function painel() {
    var el = document.querySelector('[data-oc-painel]'); if (!el) return;
    el.innerHTML = '<div class="oc-app"><div class="oc-palco so"><header class="oc-topo"><div><h3>Guarnições do dia</h3><p>Quem está em cada guarnição vem da escala, hora a hora. A situação muda com as ocorrências.</p></div>' + resumoGuarnicoes().replace('<u>Ver o painel</u>', '') + '</header><div class="oc-painel">' +
      SBS.map(function (s) {
        var gs = Object.keys(G).filter(function (g) { return G[g].sb === s[0]; }); if (!gs.length) return '';
        return '<section><h4>' + s[1] + '<small>' + s[2] + '</small></h4><ul>' + gs.map(function (g) {
          var x = G[g], st = situacao(g);
          return '<li class="oc-g ' + st.tipo + '"><div class="cab">' + ic(I[x.t]) + '<b>' + x.v + '</b><span class="st">' + (st.tipo === 'disp' ? '<i class="pt"></i>' : '') + st.txt + '</span></div>' +
            (st.tipo === 'emp' ? '<p class="oq"><b>' + esc(titulo(st.o)) + '</b>, ' + st.o.cid + '</p><p class="fase">' + ic(I.relogio) + fase(st.e) + '</p>' : st.tipo === 'indisp' ? '<p class="oq">' + esc(st.motivo) + '.</p>' + (st.baixa ? '<button type="button" class="botao secundario peq" data-oc="voltou:' + g + '">Voltou ao serviço</button>' : '') : '') +
            (x.gente.length ? '<p class="quem">' + x.gente.map(function (p) { return '<span>' + p[1] + '<small>' + p[0] + '</small></span>'; }).slice(0, 2).join('') + (x.gente.length > 2 ? '<span class="mais">e mais ' + (x.gente.length - 2) + '</span>' : '') + '</p><div class="pe"><a href="#guarnicoes" aria-label="Ligar para a ' + x.v + '">' + ic(I.tel) + x.tel + '</a><a href="#guarnicoes" aria-label="Mandar mensagem para a ' + x.v + '">' + ic(I.msg) + '</a></div>' : '') + '</li>';
        }).join('') + '</ul></section>';
      }).join('') + '</div></div></div>';
  }

  // ---------- o mapa ----------
  var PONTOS = { o1: [596, 404], o2: [214, 486], o3: [668, 446], o4: [292, 214], o5: [846, 362], o6: [452, 98], o7: [636, 372], o8: [900, 404], o9: [712, 398] };
  function mapa() {
    var el = document.querySelector('[data-oc-mapa]'); if (!el) return;
    var o = achar(E.sel) || achar('o3'), corpo;
    if (E.mapa === 'fechado') corpo = '<div class="oc-mapa-espera">' + ic(I.mapa) + '<h4>O mapa abre quando você pedir</h4><p>Ele só carrega ao abrir esta tela ou ao pedir o local de uma ocorrência, para caber no uso gratuito do Google Maps.</p><button type="button" class="botao principal" data-oc="mapa:aberto">Abrir o mapa</button></div>';
    else if (E.mapa === 'limite') corpo = '<div class="oc-mapa-espera">' + ic(I.baixa) + '<h4>O mapa volta amanhã</h4><p>O limite de uso de hoje acabou. As ocorrências continuam normais: use o endereço escrito e o "Traçar rota", que abre o aplicativo de mapas do celular.</p></div>';
    else corpo = '<div class="oc-mapa-area"><svg class="carta" viewBox="0 0 1000 640" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Mapa com as ocorrências do serviço"><rect width="1000" height="640" class="chao"/>' +
      '<path class="mata" d="M0 0h240l50 80-110 100-180 10zM740 520l130-50 130 40v130H700z"/><path class="rio" d="M60 640c60-120 180-170 300-220s260-60 380-130 180-150 260-190"/>' +
      '<path class="br" d="M0 512c170-10 330 0 500-20s330-70 500-90"/><path class="pe" d="M640 470c-10-110-40-230-60-380M590 90c-50 10-100 20-140 40M200 520c10-90 40-190 80-270"/>' +
      [['Belo Jardim', 150, 548], ['Caruaru', 610, 506], ['Bezerros', 820, 448], ['Brejo da Madre de Deus', 318, 262], ['Santa Cruz do Capibaribe', 478, 146], ['Toritama', 612, 84]].map(function (c) { return '<text x="' + c[1] + '" y="' + c[2] + '" class="cid">' + c[0] + '</text>'; }).join('') +
      O.map(function (x) { var p = PONTOS[x.id] || [556, 440]; return '<g class="pino ' + x.est + (x.id === o.id ? ' sel' : '') + '" transform="translate(' + p[0] + ' ' + p[1] + ')" data-oc="sel:' + x.id + '" tabindex="0" role="button" aria-label="' + esc(titulo(x)) + ', ' + EST[x.est][0] + '"><path d="M0 0c-9-12-14-18-14-26a14 14 0 0 1 28 0c0 8-5 14-14 26z"/><circle cy="-26" r="5.5"/></g>'; }).join('') +
      '</svg><ul class="oc-mapa-leg">' + ['acionada', 'andamento', 'finalizada'].map(function (s) { return '<li>' + selo(s, true) + '</li>'; }).join('') + '</ul><p class="oc-mapa-nota">Mapa de exemplo, desenhado à mão. No sistema é o Google Maps.</p></div>';
    el.innerHTML = '<div class="oc-app"><div class="oc-palco so"><header class="oc-topo"><div><h3>Mapa</h3><p>As ocorrências do serviço, pela cor do estado. Toque num ponto para ver a ocorrência; segure num lugar vazio para registrar uma nova ali.</p></div></header><div class="oc-mapa' + (E.mapa === 'aberto' ? ' com-det' : '') + '">' + corpo + (E.mapa === 'aberto' ? '<aside class="oc-lado">' + detalhe(o, true) + '</aside>' : '') + '</div></div></div>';
  }

  // ---------- a fila sem sinal ----------
  function fila() {
    var el = document.querySelector('[data-oc-fila]'); if (!el) return;
    var itens = E.fila.length ? E.fila : [{ h: '18h46', txt: 'ABT 101: "Chegou ao local" na ocorrência Incêndio em residência, Caruaru' }, { h: '18h49', txt: 'Andamento na ocorrência Incêndio em residência, Caruaru' }, { h: '18h52', txt: 'ABT 101: "Saiu do local" na ocorrência Incêndio em residência, Caruaru' }];
    el.innerHTML = '<div class="oc-fila"><header>' + ic(I.semsinal) + '<div><h4>' + itens.length + ' para enviar</h4><p>Guardados neste aparelho. Seguem sozinhos, na ordem, quando o sinal voltar. Não feche o aplicativo antes disso.</p></div></header><ol>' + itens.map(function (i) { return '<li><b>' + i.h + '</b><span>' + esc(i.txt) + '</span><i>Esperando sinal</i></li>'; }).join('') + '</ol><footer><span>Cada registro leva a hora do toque, e não a hora do envio.</span><button type="button" class="botao secundario" disabled>Tentar agora</button></footer></div>';
  }

  // ---------- as escolhas ----------
  var GRUPOS = {
    despacho: [['quem', 'Quem abre', [['desp', 'Despachante escalado'], ['militar', 'Militar de serviço, sem despacho']]], ['sinal', 'Sinal', [['com', 'Com sinal'], ['sem', 'Sem sinal']]]],
    mapa: [['mapa', 'O mapa', [['fechado', 'Antes de abrir'], ['aberto', 'Aberto'], ['limite', 'Limite do dia atingido']]]]
  };
  function escolhas() {
    document.querySelectorAll('[data-oc-escolhas]').forEach(function (el) {
      el.innerHTML = GRUPOS[el.dataset.ocEscolhas].map(function (gr) {
        var v = gr[0] === 'quem' && E.quem === 'assumiu' ? 'militar' : E[gr[0]];
        return '<div class="mf-grupo" role="radiogroup" aria-label="' + gr[1] + '"><span class="rot">' + gr[1] + '</span>' + gr[2].map(function (o) { return '<button type="button" role="radio" aria-checked="' + (v === o[0]) + '" data-oc="' + gr[0] + ':' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>';
      }).join('');
    });
  }
  function tudo() { escolhas(); telaDespacho(); telaChefe(); telaDespachoCel(); formularios(); painel(); mapa(); fila(); }

  // ---------- os gestos ----------
  var ultimoToque = null;
  function agir(k, v, resto) {
    var doCel = !!E.celJan, doD = !!E.dJan, mm = meuEmpenho(), o = doCel && mm ? mm.o : doD && E.dVer ? achar(E.dVer) : achar(E.sel), quemFez = doCel ? '2º Sgt BARRETO, chefe da ABT 101' : 'Sd LEMOS, despachante';
    if (k === 'sel') { E.sel = v; E.jan = null; }
    else if (k === 'jan') { if (doCel) E.celJan = null; else if (doD) E.dJan = null; else E.jan = v || null; }
    else if (k === 'djan') E.dJan = v || null;
    else if (k === 'dver') { E.dVer = v || ''; E.dJan = null; }
    else if (k === 'daba') E.dAba = v;
    else if (k === 'quem' || k === 'sinal' || k === 'sb' || k === 'mapa' || k === 'cel' || k === 'motivo') { E[k] = v; if (k === 'sinal' && v === 'com' && E.fila.length) { E.aviso = (E.fila.length === 1 ? '1 registro enviado' : E.fila.length + ' registros enviados') + ' agora que o sinal voltou.'; E.fila = []; O.forEach(function (x) { x.pend = false; x.and.forEach(function (a) { a.pend = false; }); }); } if (k === 'quem' && v === 'assumiu') E.aviso = 'Você assumiu o despacho até as 08h. Sd LEMOS continua despachando.'; }
    else if (k === 'nat') { E.nat = v; E.gru = Object.keys(NAT[v])[0] || ''; E.sub = ''; }
    else if (k === 'gru') { E.gru = v; E.sub = ''; }
    else if (k === 'sub') E.sub = v;
    else if (k === 'aviso') E.aviso = '';
    else if (k === 'passo') { var oo = achar(v), e = oo.emp[+resto[0]]; e.h[resto[1]] = AGORA; oo.pend = true; guardar(G[e.g].v + ': "' + ROT[resto[1]] + '" na ocorrência ' + titulo(oo) + ', ' + oo.cid); E.aviso = G[e.g].v + ': ' + ROT[resto[1]].toLowerCase() + ' às ' + AGORA + '.'; }
    else if (k === 'toque') { var m = meuEmpenho(); if (m) { m.e.h[v] = AGORA; ultimoToque = { e: m.e, p: v }; m.o.pend = true; guardar('ABT 101: "' + ROT[v] + '" na ocorrência ' + titulo(m.o) + ', ' + m.o.cid); E.avisoCel = ROT[v] + ' às ' + AGORA + '.'; } }
    else if (k === 'desfaz') { if (ultimoToque) { delete ultimoToque.e.h[ultimoToque.p]; ultimoToque = null; if (E.fila.length) E.fila.pop(); } E.avisoCel = ''; }
    else if (k === 'ajusta') E.avisoCel = 'Aqui abre o relógio para corrigir a hora do toque.';
    else if (k === 'empenhar') { var s = situacao(v); if (s.tipo === 'emp') { s.e.desvio = true; s.e.h.z0 = ''; } o.emp.push({ g: v, h: { ac: AGORA } }); o.pend = true; guardar(G[v].v + ' empenhada na ocorrência ' + titulo(o) + ', ' + o.cid); E.jan = null; E.dJan = null; E.aviso = G[v].v + ' empenhada às ' + AGORA + (s.tipo === 'emp' ? ', desviada de ' + titulo(s.o) + '.' : '. Quem estava na guarnição ficou guardado na ocorrência.'); }
    else if (k === 'salvar') {
      if (v === 'andamento') { o.and.unshift({ h: AGORA, por: quemFez, sit: 'Rescaldo terminado. Guarnição recolhendo o material.', acoes: '', riscos: '', reforco: false, apoio: '', prev: '', pend: true }); if (o.est === 'acionada') o.est = 'andamento'; o.pend = true; guardar('Andamento na ocorrência ' + titulo(o) + ', ' + o.cid); E.aviso = 'Andamento registrado às ' + AGORA + '.'; }
      else if (v === 'fim') { o.est = 'finalizada'; o.fim = { h: AGORA, motivo: E.motivo, resumo: 'Fogo extinto, casa entregue ao morador.', por: quemFez }; o.pend = true; guardar('Ocorrência ' + titulo(o) + ' finalizada como ' + E.motivo); E.aviso = 'Ocorrência finalizada como ' + E.motivo + ' às ' + AGORA + '.'; }
      else if (v === 'acionar') { var nv = { id: 'n' + O.length, est: 'acionada', h: AGORA, sb: '1', cid: 'Caruaru', nat: E.nat, gru: E.gru, sub: E.sub === 'Outro' ? '' : E.sub, end: 'Rua das Acácias, Boa Vista', relato: 'Registrada agora, sem relato.', origem: 'Telefone 193', prot: '', vit: 0, vitEst: '', oficial: false, por: 'Sd LEMOS', emp: [], and: [], pend: true }; O.unshift(nv); guardar('Ocorrência nova: ' + titulo(nv) + ', Caruaru'); if (doD) { E.dVer = nv.id; E.dJan = 'empenho'; } else { E.sel = nv.id; E.jan = 'empenho'; } E.aviso = ''; tudo(); return; }
      else if (v === 'baixa') { G[EU].baixa = { desde: AGORA, motivo: 'Pane elétrica', volta: '', por: '2º Sgt BARRETO' }; E.cel = 'guarn'; }
      E.jan = null; E.celJan = null; E.dJan = null;
    }
    else if (k === 'reabrir') { var r = achar(v); r.est = 'andamento'; delete r.fim; E.aviso = 'Ocorrência reaberta. Ela volta para "Em andamento".'; }
    else if (k === 'voltou') { delete G[v].baixa; E.aviso = G[v].v + ' voltou ao serviço às ' + AGORA + '.'; }
    else if (k === 'baixar') E.celJan = 'baixa';
    else if (k === 'rota') E.aviso = 'Aqui abre o aplicativo de mapas do celular, com o trajeto até o endereço.';
    else if (k === 'zap') E.aviso = 'Aqui abre o WhatsApp com a mensagem pronta, montada pelo estado da ocorrência.';
    else if (k === 'copia') E.aviso = 'Mensagem copiada.';
    else if (k === 'celand') E.celJan = 'andamento';
    else if (k === 'celfim') E.celJan = 'fim';
    else if (k === 'celver') E.celVer = v || '';
    else if (k === 'verfila') { var f = document.getElementById('sem-sinal'); if (f) f.scrollIntoView({ behavior: 'smooth' }); }
    if (k !== 'toque' && k !== 'desfaz' && k !== 'ajusta' && k !== 'cel') E.avisoCel = '';
    if (k === 'cel') E.celVer = '';
    tudo();
  }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-oc]'); if (!t || t.disabled) return;
    var p = t.dataset.oc.split(':'); agir(p[0], p[1], p.slice(2));
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && E.jan) { E.jan = null; tudo(); return; }
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('g[data-oc]')) { ev.preventDefault(); ev.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });

  // o palco do computador é desenhado em 1440 px e reduzido para caber na página
  function ajustar() { document.querySelectorAll('[data-oc-palco]').forEach(function (el) { var q = el.firstElementChild; if (q) q.style.zoom = Math.min(1, (el.clientWidth - 2) / 1440); }); }
  window.addEventListener('resize', ajustar);
  tudo(); estadosDoCelular(); ajustar();
  window.Ocorrencias = { E: E, agir: agir };
})();
