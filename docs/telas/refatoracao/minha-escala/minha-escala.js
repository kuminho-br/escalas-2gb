// Minha escala (item 157): o mockup funciona de verdade sobre um dezembro inventado de um cabo da 1ª SB.
// Abas, guarnições que abrem, a janela "Permuta" com os dois caminhos, o mural e as respostas: tudo responde ao toque.
(function () {
  'use strict';

  var HOJE = 8; // terça, 8 de dezembro de 2026
  var SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var SEM_L = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var COR = { Pronto: '#2F8F5B', JES: '#6E56A8', Saldo: '#2B7BB9', 'PE Seguro': '#3C5F9C', Bioma: '#C08A1E' };
  var wd = function (d) { return new Date(2026, 11, d).getDay(); };
  var fds = function (d) { var w = wd(d); return w === 0 || w === 6; };
  var dia = function (d) { return SEM[wd(d)] + ' ' + d; };
  var diaL = function (d) { var s = SEM_L[wd(d)]; return s.charAt(0).toUpperCase() + s.slice(1) + ', ' + d + ' de dezembro'; };

  // os meus serviços do mês (comp: patente, nome de guerra, função, sou eu)
  var ABT = [['2º Sgt', 'BARRETO', 'Chefe'], ['CB', 'ALMEIDA', 'Socorrista', true], ['SD', 'FARIAS', 'Socorrista'], ['CB', 'MORAES', 'Motorista']];
  var APH = [['3º Sgt', 'VIEIRA', 'Chefe'], ['CB', 'ALMEIDA', 'Socorrista', true], ['SD', 'PINTO', 'Motorista']];
  var BIO = [['ST', 'DUARTE', 'Chefe'], ['CB', 'ALMEIDA', 'Socorrista', true], ['SD', 'TAVARES', 'Motorista']];
  function base() {
    return {
      servicos: [
        { id: 's1', d: 2, serv: 'Pronto', ini: '8h', fim: '20h', letra: 'A', escala: 'Escala ordinária', uni: '1ª SB', estado: 'publicada', guar: 'ABT', fn: 'Socorrista', comp: ABT },
        { id: 's2', d: 5, serv: 'JES', ini: '20h', fim: '8h', letra: 'B', escala: 'Escala JES', uni: '1ª SB', estado: 'publicada', guar: 'APH', fn: 'Socorrista', comp: APH },
        { id: 's3', d: 9, serv: 'Pronto', ini: '8h', fim: '20h', letra: 'A', escala: 'Escala ordinária', uni: '1ª SB', estado: 'publicada', guar: 'ABT', fn: 'Socorrista', comp: ABT },
        { id: 's4', d: 12, serv: 'JES', ini: '20h', fim: '8h', letra: 'B', escala: 'Escala JES', uni: '1ª SB', estado: 'previa', guar: 'APH', fn: 'Socorrista', comp: APH },
        { id: 's5', d: 15, serv: 'Pronto', ini: '8h', fim: '20h', letra: 'A', escala: 'Escala ordinária', uni: '1ª SB', estado: 'publicada', guar: 'ABT', fn: 'Socorrista', comp: ABT },
        { id: 's6', d: 19, serv: 'PE Seguro', ini: '16h', fim: '24h', letra: 'A', escala: 'PE Seguro', uni: '1ª SB', estado: 'previa', guar: null, fn: null, comp: [] },
        { id: 's7', d: 23, serv: 'Pronto', ini: '8h', fim: '20h', letra: 'A', escala: 'Escala ordinária', uni: '1ª SB', estado: 'publicada', guar: 'ABT', fn: 'Socorrista', comp: ABT },
        { id: 's8', d: 26, serv: 'Bioma', ini: '8h', fim: '16h', letra: 'A', escala: 'Operação Bioma', uni: '1ª SB', estado: 'publicada', retif: true, guar: 'Equipe Bioma', fn: 'Socorrista', comp: BIO },
        { id: 's9', d: 30, serv: 'Pronto', ini: '20h', fim: '8h', letra: 'B', escala: 'Escala ordinária', uni: '1ª SB', estado: 'publicada', guar: 'ABT', fn: 'Socorrista', comp: ABT }
      ],
      // quem tem serviço que pode trocar com cada serviço meu (já conferido pelo sistema)
      opcoes: {
        Pronto: [{ quem: '3º Sgt VIEIRA', d: 17, serv: 'Pronto', ini: '8h', fim: '20h', vaga: 'ABT · Chefe' }, { quem: '3º Sgt VIEIRA', d: 20, serv: 'Pronto', ini: '8h', fim: '20h', vaga: 'ABT · Chefe' }, { quem: 'CB LIMA', d: 20, serv: 'Pronto', ini: '8h', fim: '20h', vaga: 'ACO · Socorrista' }, { quem: 'SD COSTA', d: 11, serv: 'Pronto', ini: '20h', fim: '8h', vaga: 'APH · Socorrista' }],
        JES: [{ quem: 'SD FARIAS', d: 18, serv: 'JES', ini: '20h', fim: '8h', vaga: 'APH · Socorrista' }, { quem: 'CB MORAES', d: 26, serv: 'JES', ini: '20h', fim: '8h', vaga: 'ABT · Motorista' }, { quem: 'SD PINTO', d: 27, serv: 'JES', ini: '20h', fim: '8h', vaga: 'APH · Motorista' }],
        'PE Seguro': [{ quem: 'SD TAVARES', d: 20, serv: 'PE Seguro', ini: '16h', fim: '24h', vaga: 'Posto · Socorrista' }],
        Bioma: []
      },
      esperando: [{ id: 'p1', quem: '3º Sgt VIEIRA', dele: { d: 17, serv: 'Pronto', ini: '8h', fim: '20h', vaga: 'ABT · Chefe' }, meu: 's7', motivo: 'Consulta médica da minha filha no dia 23.', aviso: false, estado: 'espera' }],
      mural: [
        { id: 'm1', quem: 'CB LIMA', d: 20, serv: 'Pronto', ini: '8h', fim: '20h', vaga: 'ACO · Socorrista', motivo: 'Aniversário de casamento.', meus: ['s3', 's7', 's9'], respondi: null },
        { id: 'm2', quem: 'SD TAVARES', d: 20, serv: 'PE Seguro', ini: '16h', fim: '24h', vaga: 'Posto · Socorrista', motivo: 'Prova no domingo de manhã.', meus: ['s6'], respondi: null }
      ],
      minhas: [
        { id: 'o1', tipo: 'oferta', meu: 's4', motivo: 'Viagem em família.', respostas: [{ quem: 'SD FARIAS', d: 18, serv: 'JES', ini: '20h', fim: '8h', vaga: 'APH · Socorrista' }, { quem: 'CB MORAES', d: 26, serv: 'JES', ini: '20h', fim: '8h', vaga: 'ABT · Motorista' }, { quem: 'SD PINTO', d: 27, serv: 'JES', ini: '20h', fim: '8h', vaga: 'APH · Motorista' }], fechada: null, retirada: false },
        { id: 'p2', tipo: 'pedido', num: 14, quem: 'CB MORAES', meu: 's5', dele: { d: 10, serv: 'Pronto', ini: '8h', fim: '20h', vaga: 'ABT · Motorista' }, motivo: 'Curso no dia 15.', sit: 'gestor' },
        { id: 'p3', tipo: 'pedido', num: 12, quem: 'CB LIMA', meu: 's9', dele: { d: 31, serv: 'Pronto', ini: '20h', fim: '8h', vaga: 'ACO · Socorrista' }, motivo: 'Réveillon com a família.', sit: 'recusada', recusa: 'CB LIMA recusou.' }
      ]
    };
  }

  var E = { cen: 'cheio', aba: 'servicos', abertos: {}, passados: false, janela: null, dados: base(), mesNome: 'Dezembro de 2026', cursor: {}, sinoTocou: {}, anima: true, dirAba: null };
  var calmo = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function aplicarCenario() {
    E.dados = base(); E.abertos = {}; E.passados = false; E.janela = null; E.aba = 'servicos'; E.mesNome = 'Dezembro de 2026'; E.sinoTocou = {}; E.anima = true;
    if (E.cen === 'semresposta') E.dados.minhas[0].respostas = [];
    if (E.cen === 'sempermuta') { E.dados.esperando = []; E.dados.mural = []; E.dados.minhas = []; }
    if (E.cen === 'vazio') { E.dados.servicos = []; E.dados.esperando = []; E.dados.mural = []; E.dados.minhas = []; E.mesNome = 'Janeiro de 2027'; }
  }
  var porId = function (id) { return E.dados.servicos.filter(function (s) { return s.id === id; })[0]; };
  /** O serviço está numa permuta viva (pedido esperando ou aguardando, oferta aberta)? Devolve o rótulo. */
  function emPermuta(s) {
    var r = null;
    E.dados.minhas.forEach(function (p) {
      if (p.meu !== s.id) return;
      if (p.tipo === 'oferta' && !p.retirada) r = p.fechada ? 'Em permuta, aguardando o gestor' : 'Oferta no mural';
      if (p.tipo === 'pedido' && (p.sit === 'militar' || p.sit === 'gestor')) r = 'Em permuta, nº ' + p.num;
    });
    E.dados.esperando.forEach(function (p) { if (p.meu === s.id && p.estado === 'aceita') r = 'Em permuta, aguardando o gestor'; });
    return r;
  }
  var futuros = function () { return E.dados.servicos.filter(function (s) { return s.d >= HOJE; }); };
  var passados = function () { return E.dados.servicos.filter(function (s) { return s.d < HOJE; }); };
  var pendentes = function () { return E.dados.esperando.filter(function (p) { return (p.estado === 'espera' || p.estado === 'confirmando'); }).length + E.dados.mural.filter(function (m) { return !m.respondi; }).length; };
  var opcoesDe = function (s) { return (E.dados.opcoes[s.serv] || []).filter(function (o) { return o.d >= HOJE; }); };

  // ---------------- peças
  var I = {
    seta: '<path d="m15 6-6 6 6 6"/>', seta2: '<path d="m9 6 6 6-6 6"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', chev: '<path d="m9 6 6 6-6 6"/>',
    troca: '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>', ok: '<path d="m5 12 4 4L19 6"/>', aviso: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/>',
    pessoa: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5v-1a6 6 0 0 1 6-6h3a6 6 0 0 1 6 6v1"/>', lupa: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    mural: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>', lista: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    sino: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>'
  };
  var ic = function (n, t) { return '<svg viewBox="0 0 24 24" width="' + (t || 16) + '" height="' + (t || 16) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[n] + '</svg>'; };
  var hor = function (s) { return s.fim === '24h' ? s.ini + ' às 24h' : (s.ini === '20h' && s.fim === '8h') ? '20h às 8h do dia seguinte' : s.ini + ' às ' + s.fim; };
  var horC = function (s) { return s.ini + ' às ' + s.fim; };
  function etiquetas(s) {
    return '<span class="me-etq' + (s.estado === 'previa' ? ' previa' : '') + '">' + (s.estado === 'previa' ? 'Prévia' : 'Publicada') + '</span>' + (s.retif ? '<span class="me-etq retif">Escala em retificação</span>' : '') +
      (emPermuta(s) ? '<span class="me-etq permuta">' + ic('troca', 12) + emPermuta(s) + '</span>' : '');
  }
  function ponta(rot, p, cor) { return '<div class="me-ponta" style="--cor:' + (cor || COR[p.serv]) + '"><small>' + rot + '</small><b>' + dia(p.d) + ', ' + p.serv + ' ' + horC(p) + '</b>' + (p.vaga ? '<span>' + p.vaga + '</span>' : '') + '</div>'; }
  var pontaMeu = function (rot, id) { var s = porId(id); return ponta(rot, { d: s.d, serv: s.serv, ini: s.ini, fim: s.fim, vaga: s.guar ? s.guar + ' · ' + s.fn : 'Guarnição a definir' }); };
  function guarnicao(s, fr) {
    var chave = fr + ':' + s.id, aberta = !!E.abertos[chave];
    if (!s.guar) return '<div class="me-guar"><button type="button" disabled style="cursor:default"><b>Guarnição a definir</b><small>o escalante ainda não pôs você numa guarnição</small></button></div>';
    var banco = s.comp.map(function (c, k) { return '<li class="me-lugar' + (c[3] ? ' eu' : '') + '" style="--i:' + k + '"><span class="fn">' + c[2] + '</span><span class="pat">' + c[0] + '</span><b>' + (c[3] ? 'Você' : c[1]) + '</b></li>'; }).join('');
    return '<div class="me-guar"><button type="button" aria-expanded="' + aberta + '" data-guar="' + chave + '">' + ic('chev') + '<b>Guarnição ' + s.guar + '</b><small>· ' + s.fn + ' · ' + s.comp.length + ' militares</small></button>' + (aberta ? '<ol class="me-banco">' + banco + '</ol>' : '') + '</div>';
  }
  function botaoPermuta(s) {
    if (s.d < HOJE) return '';
    if (emPermuta(s)) return '<span class="me-nota">' + emPermuta(s) + '. Veja na aba Permutas.</span>';
    return '<button type="button" class="me-bt" data-permuta="' + s.id + '">' + ic('troca') + 'Permuta</button>';
  }
  function proximo(s, fr) {
    var dias = s.d - HOJE, conta = dias === 0 ? '<b>hoje</b>' : dias === 1 ? '<b>amanhã</b>' : '<b>em ' + dias + ' dias</b>';
    return '<section class="me-prox" style="--cor:' + COR[s.serv] + '" aria-label="Próximo serviço"><span class="rot">Seu próximo serviço</span>' +
      '<div class="alto"><div class="dia' + (fds(s.d) ? ' fds' : '') + '"><b>' + s.d + '</b><small>' + SEM[wd(s.d)] + '</small></div><div><h2>' + s.serv + ', das ' + hor(s) + '</h2><p class="qd">' + diaL(s.d) + ', turno ' + s.letra + ' · ' + s.escala + ' · ' + s.uni + '</p><div class="etqs">' + etiquetas(s) + '</div></div>' +
      '<div class="conta">' + conta + '<span>' + (dias === 0 ? 'começa às ' + s.ini : 'das ' + s.ini) + '</span></div></div>' +
      (s.estado === 'previa' ? '<p class="me-aviso">' + ic('aviso') + '<span><b>Em prévia.</b> Pode mudar até o dia do serviço.</span></p>' : '') + (s.retif ? '<p class="me-aviso">' + ic('aviso') + '<span><b>Escala em retificação.</b> O escalante está corrigindo a escala. Confira de novo perto do dia.</span></p>' : '') +
      guarnicao(s, fr) + '<div class="me-acoes">' + botaoPermuta(s) + '</div></section>';
  }
  function item(s, fr, passado) {
    var chave = fr + ':i:' + s.id, aberto = !!E.abertos[chave];
    return '<div class="me-item' + (passado ? ' passado' : '') + '" style="--cor:' + COR[s.serv] + '" data-aberto="' + aberto + '"><button type="button" class="linha" aria-expanded="' + aberto + '" data-guar="' + chave + '">' +
      '<span class="dia' + (fds(s.d) ? ' fds' : '') + '">' + s.d + '<small>' + SEM[wd(s.d)] + '</small></span>' +
      '<span class="que"><span class="s">' + s.serv + '<span>' + hor(s) + '</span>' + etiquetas(s) + '</span><span class="g">' + (s.guar ? 'Guarnição ' + s.guar + ' · ' + s.fn : 'Guarnição a definir') + ' · ' + s.escala + '</span></span>' +
      '<span class="lado">' + ic('chev') + '</span></button>' +
      (aberto ? '<div class="corpo">' + (s.estado === 'previa' ? '<p class="me-aviso">' + ic('aviso') + '<span><b>Em prévia.</b> Pode mudar até o dia do serviço.</span></p>' : '') + (s.retif ? '<p class="me-aviso">' + ic('aviso') + '<span><b>Escala em retificação.</b> Confira de novo perto do dia.</span></p>' : '') +
        guarnicao(s, fr) + '<div class="me-acoes">' + botaoPermuta(s) + '</div></div>' : '') + '</div>';
  }
  function painelServicos(fr) {
    var fut = futuros(), pas = passados();
    if (!fut.length && !pas.length) return '<div class="me-vazio"><b>Nenhum serviço em ' + E.mesNome.toLowerCase().replace(' de', ' de') + '</b><span>Você não está em nenhuma escala deste mês que já tenha saído do rascunho. Quando o escalante publicar a prévia, o serviço aparece aqui.</span></div>';
    var prox = fut[0], resto = fut.slice(1);
    var lista = resto.length ? '<div class="me-lista"><h3>Depois</h3>' + resto.map(function (s) { return item(s, fr, false); }).join('') + passadosHtml(fr, pas) + '</div>' : (pas.length ? '<div class="me-lista">' + passadosHtml(fr, pas) + '</div>' : '');
    return (prox ? proximo(prox, fr) : '<div class="me-vazio"><b>Nenhum serviço daqui para a frente</b><span>Os deste mês já passaram.</span></div>') + lista;
  }
  function passadosHtml(fr, pas) {
    if (!pas.length) return '';
    return '<div class="me-passados"><button type="button" aria-expanded="' + E.passados + '" data-passados>' + ic('chev') + 'Já passaram (' + pas.length + ')</button>' + (E.passados ? pas.map(function (s) { return item(s, fr, true); }).join('') : '') + '</div>';
  }
  // ---- permutas
  function cardEspera(p) {
    var s = porId(p.meu), feito = p.estado !== 'espera' && p.estado !== 'confirmando';
    return '<article class="me-card' + (feito ? '' : ' pendente') + '" aria-label="Pedido de ' + p.quem + '">' + (p.estado === 'aceita' ? '<span class="me-carimbo">Aceita</span>' : p.estado === 'recusada' ? '<span class="me-carimbo nao">Recusada</span>' : '') +
      '<div class="cab"><b>Pedido de ' + p.quem + '</b>' + (feito ? '' : '<span class="me-sit pende">Esperando você</span>') + '</div>' +
      '<div class="me-troca">' + pontaMeu('Você deixa', p.meu) + '<span class="seta">' + ic('troca', 20) + '</span>' + ponta('Você assume', p.dele) + '</div>' +
      '<p class="me-motivo"><span>Motivo de ' + p.quem + ':</span> ' + p.motivo + '</p>' +
      (feito ? '<p class="me-feito' + (p.estado === 'recusada' ? ' nao' : '') + '">' + ic('ok', 18) + (p.estado === 'aceita' ? 'Você aceitou. O pedido foi ao gestor da unidade.' : 'Você recusou. ' + p.quem + ' foi avisado.') + '</p>'
        : p.estado === 'confirmando'
          ? '<div class="me-confirma" role="group" aria-label="Confirmar o aceite"><b>Confirmar o aceite?</b><p>Você deixa ' + dia(s.d) + ', ' + s.serv + ' ' + horC(s) + ' e assume ' + dia(p.dele.d) + ', ' + p.dele.serv + ' ' + horC(p.dele) + '. Confirmado, o pedido vai ao gestor da unidade, e só ele desfaz.</p><div class="me-acoes"><button type="button" class="me-bt" data-voltar-aceite="' + p.id + '">Voltar</button><button type="button" class="me-bt principal" data-confirmar-aceite="' + p.id + '">' + ic('ok') + 'Confirmar o aceite</button></div></div>'
          : '<p class="me-nota">Aceito, o pedido vai ao gestor da unidade, que autoriza ou recusa.</p><div class="me-acoes"><button type="button" class="me-bt" data-recusar="' + p.id + '">Recusar</button><button type="button" class="me-bt principal chama" data-aceitar="' + p.id + '">' + ic('ok') + 'Aceitar</button></div>') + '</article>';
  }
  function cardMural(m) {
    var meus = m.meus.map(porId).filter(function (s) { return s && !emPermuta(s); });
    return '<article class="me-card" aria-label="Oferta de ' + m.quem + '">' + (m.respondi ? '<span class="me-carimbo">Oferecido</span>' : '') +
      '<div class="me-oferta"><div class="quem"><b>' + m.quem + ' oferece</b><span>' + m.motivo + '</span></div>' + ponta('O serviço dele', m) +
      (m.respondi ? '' : '<button type="button" class="me-bt" data-responder="' + m.id + '"' + (meus.length ? '' : ' disabled') + '>' + ic('troca') + 'Oferecer um serviço meu</button>') + '</div>' +
      (m.respondi ? '<p class="me-feito">' + ic('ok', 18) + 'Você ofereceu ' + dia(porId(m.respondi).d) + ', ' + porId(m.respondi).serv + ' ' + horC(porId(m.respondi)) + '. ' + m.quem + ' escolhe entre as respostas que receber.</p>'
        : (meus.length ? '<p class="me-nota">' + (meus.length === 1 ? 'Um serviço seu pode trocar com este.' : meus.length + ' serviços seus podem trocar com este.') + ' Se ' + m.quem + ' escolher o seu, o pedido vai direto ao gestor.</p>' : '<p class="me-nota">Nenhum serviço seu pode trocar com este.</p>')) + '</article>';
  }
  function cardMinha(p) {
    if (p.tipo === 'oferta') {
      var s = porId(p.meu), n = p.respostas.length;
      var sit = p.retirada ? '<span class="me-sit fim">Retirada</span>' : p.fechada ? '' : '<span class="me-sit aberta">Oferta aberta</span>';
      var resp = p.retirada ? '' : p.fechada ? '<p class="me-feito">' + ic('ok', 18) + 'Você escolheu ' + p.fechada.quem + '. O pedido foi ao gestor da unidade.</p><p class="me-nota">Os outros militares recebem: "A oferta foi fechada com outro militar."</p>'
        : n ? '<div class="me-respostas"><span class="me-nota">' + (n === 1 ? '1 militar respondeu. Você escolhe.' : n + ' militares responderam. Você escolhe um.') + '</span>' + p.respostas.map(function (r, i) {
          return '<div class="me-resp' + (p.confirmando === i ? ' marcada' : '') + '" style="--cor:' + COR[r.serv] + ';--i:' + i + '"><div><b>' + r.quem + '</b> · ' + dia(r.d) + ', ' + r.serv + ' ' + horC(r) + '<br><span>' + r.vaga + '</span></div>' + (p.confirmando === undefined ? '<button type="button" class="me-bt pequeno principal" data-escolher="' + p.id + ':' + i + '">Escolher</button>' : '') + '</div>'; }).join('') +
          (p.confirmando !== undefined ? '<div class="me-confirma" role="group" aria-label="Confirmar a escolha"><b>Fechar a oferta com ' + p.respostas[p.confirmando].quem + '?</b><p>Você deixa ' + dia(s.d) + ', ' + s.serv + ' ' + horC(s) + ' e assume ' + dia(p.respostas[p.confirmando].d) + ', ' + p.respostas[p.confirmando].serv + ' ' + horC(p.respostas[p.confirmando]) + '. O seu aceite já está dado: o pedido vai direto ao gestor, e os outros militares recebem "A oferta foi fechada com outro militar.".</p><div class="me-acoes"><button type="button" class="me-bt" data-voltar-escolha="' + p.id + '">Voltar</button><button type="button" class="me-bt principal" data-confirmar-escolha="' + p.id + ':' + p.confirmando + '">' + ic('ok') + 'Confirmar</button></div></div>' : '') + '</div>'
        : '<p class="me-nota">Ainda ninguém respondeu. A oferta chegou a ' + (E.dados.opcoes[s.serv] || []).length + ' militares que podem trocar; ela some quando o dia chega, se você a retirar ou quando fechar o par.</p>';
      return '<article class="me-card" aria-label="Sua oferta">' + (p.fechada ? '<span class="me-carimbo">Fechada</span>' : '') + '<div class="cab"><b>Sua oferta no mural</b>' + sit + '</div>' +
        '<div class="me-troca">' + pontaMeu('Você deixa', p.meu) + '<span class="seta">' + ic('troca', 20) + '</span>' + (p.fechada ? ponta('Você assume', p.fechada) : '<div class="me-ponta" style="--cor:var(--linha)"><small>Você assume</small><b>' + (n ? 'uma das respostas' : 'quem responder') + '</b></div>') + '</div>' +
        '<p class="me-motivo"><span>Seu motivo:</span> ' + p.motivo + '</p>' + resp +
        (!p.retirada && !p.fechada ? '<div class="me-acoes"><button type="button" class="me-bt discreto" data-retirar="' + p.id + '">Retirar oferta</button></div>' : '') + '</article>';
    }
    var sitTxt = { militar: ['Aguardando ' + p.quem, 'pende'], gestor: ['Aguardando o gestor', 'pende'], autorizada: ['Autorizada', 'ok'], recusada: ['Recusada', 'nao'], cancelada: ['Cancelada por você', 'fim'] }[p.sit];
    var passada = p.sit === 'recusada' || p.sit === 'cancelada';
    return '<article class="me-card" aria-label="Permuta ' + p.num + '"><div class="cab"><b>Com ' + p.quem + '</b><span class="num">nº ' + p.num + '</span><span class="me-sit ' + sitTxt[1] + '">' + sitTxt[0] + '</span></div>' +
      '<div class="me-troca">' + pontaMeu(passada ? 'Você deixaria' : 'Você deixa', p.meu) + '<span class="seta">' + ic('troca', 20) + '</span>' + ponta(passada ? 'Você assumiria' : 'Você assume', p.dele) + '</div>' +
      '<p class="me-motivo"><span>Seu motivo:</span> ' + p.motivo + '</p>' +
      (p.sit === 'recusada' ? '<p class="me-nota">' + p.recusa + '</p>' : '') +
      (p.sit === 'militar' || p.sit === 'gestor' ? '<div class="me-acoes"><button type="button" class="me-bt discreto" data-cancelar="' + p.id + '">Cancelar pedido</button></div>' : '') + '</article>';
  }
  function painelPermutas() {
    var d = E.dados, esp = d.esperando, mu = d.mural, mi = d.minhas;
    if (!esp.length && !mu.length && !mi.length) return '<div class="me-vazio"><b>Nenhuma permuta</b><span>Quando você pedir uma permuta, publicar uma oferta ou alguém pedir a você, aparece aqui. Para começar, abra um serviço na aba Serviços e toque em "Permuta".</span></div>';
    var sec = function (titulo, n, pende, corpo, nada) { return '<section class="me-sec"><h3>' + titulo + '<span class="n' + (pende && n ? ' pende' : '') + '">' + n + '</span></h3>' + (corpo || '<p class="nada">' + nada + '</p>') + '</section>'; };
    return sec('Esperando você', esp.filter(function (p) { return (p.estado === 'espera' || p.estado === 'confirmando'); }).length, true, esp.map(cardEspera).join(''), 'Nenhum pedido espera o seu aceite.') +
      sec('Mural', mu.filter(function (m) { return !m.respondi; }).length, true, mu.map(cardMural).join(''), 'Ninguém publicou oferta que você possa atender.') +
      sec('Suas permutas e ofertas', mi.length, false, mi.map(cardMinha).join(''), 'Você ainda não pediu nem publicou nada neste mês.');
  }
  // ---- a janela "Permuta"
  function janela(fr) {
    var j = E.janela; if (!j) return '';
    var s = porId(j.sid), ops = opcoesDe(s), cor = COR[s.serv], corpo = '', titulo = 'Permuta', sub = '';
    var deixa = '<div class="me-deixa" style="--cor:' + cor + '">' + ic('troca') + '<div><b>' + dia(s.d) + ', ' + s.serv + ' ' + horC(s) + '</b><br><span>Você deixa este serviço · ' + (s.guar ? s.guar + ' · ' + s.fn : 'guarnição a definir') + '</span></div></div>';
    var opcao = function (o, k, marcado) { return '<button type="button" class="me-opcao" style="--cor:' + COR[o.serv] + '" aria-pressed="' + marcado + '" data-op="' + k + '"><span class="d"><b>' + o.d + '</b><small>' + SEM[wd(o.d)] + '</small></span><span class="q"><b>' + o.quem + '</b><span>' + o.serv + ', ' + horC(o) + ' · ' + o.vaga + '</span></span><span class="t">' + (o.ini === '20h' ? 'B' : 'A') + '</span></button>'; };
    var motivo = '<div class="me-campo"><label for="' + fr + '-motivo">Motivo (obrigatório)</label><textarea id="' + fr + '-motivo" data-motivo placeholder="Ex.: consulta médica, curso, compromisso de família.">' + (j.motivo || '') + '</textarea></div>';
    var pronto = j.motivo && j.motivo.trim().length >= 3;
    if (j.modo === 'oferecer') {
      var m = E.dados.mural.filter(function (x) { return x.id === j.mid; })[0], meus = m.meus.map(porId).filter(function (x) { return !emPermuta(x); });
      titulo = 'Oferecer um serviço a ' + m.quem; sub = 'Ele deixa ' + dia(m.d) + ', ' + m.serv + ' ' + horC(m) + ' (' + m.vaga + '). Escolha qual serviço seu você deixa no lugar.';
      if (j.feito) corpo = '<div class="me-ok"><span class="selo">' + ic('ok') + '</span><b>Oferta enviada a ' + m.quem + '</b><p>Ele escolhe entre as respostas que receber. Se escolher a sua, o pedido vai direto ao gestor, sem outro aceite.</p></div><div class="pe"><button type="button" class="me-bt principal" data-fecha>Fechar</button></div>';
      else corpo = '<div class="me-opcoes">' + meus.map(function (x, k) { return opcao({ d: x.d, serv: x.serv, ini: x.ini, fim: x.fim, quem: 'Você', vaga: x.guar ? x.guar + ' · ' + x.fn : 'guarnição a definir' }, k, j.op === k); }).join('') + '</div>' +
        '<p class="me-nota">O motivo é o de ' + m.quem + ': "' + m.motivo + '"</p><div class="pe"><button type="button" class="me-bt discreto" data-fecha>Cancelar</button><button type="button" class="me-bt principal" data-enviar' + (j.op === undefined ? ' disabled' : '') + '>Oferecer</button></div>';
      if (j.enviando) corpo = enviando(corpo);
      return '<button type="button" class="me-veu" data-fecha aria-label="Fechar"></button><div class="me-janela" role="dialog" aria-modal="true"><div class="cab"><h2>' + titulo + '<small>' + sub + '</small></h2><button type="button" data-fecha aria-label="Fechar">' + ic('x') + '</button></div>' + corpo + '</div>';
    }
    if (j.feito) {
      var txt = j.feito === 'mural' ? ['Oferta publicada', 'Ela chegou a ' + ops.length + ' militares que podem trocar com você. Quem topar responde com um serviço dele, e você escolhe. Como o seu aceite já está dado, o pedido vai direto ao gestor.']
        : ['Pedido enviado a ' + j.feito, j.feito + ' aceita ou recusa; aceito, o pedido vai ao gestor da unidade. Você acompanha na aba Permutas.'];
      corpo = '<div class="me-ok"><span class="selo">' + ic('ok') + '</span><b>' + txt[0] + '</b><p>' + txt[1] + '</p></div><div class="pe"><button type="button" class="me-bt principal" data-fecha>Fechar</button></div>';
    } else if (!ops.length) {
      sub = 'Ninguém pode trocar com este serviço agora.';
      corpo = deixa + '<div class="me-sem"><b>Nenhum militar tem, neste mês, um serviço que possa trocar com este.</b>Só entram serviços iguais, de mesma duração, em escala em prévia ou publicada, de hoje em diante, e de quem não está noutra permuta.' +
        '<span>Você pode publicar a oferta no mural: se alguém passar a poder trocar, ela chega a ele.</span></div>' +
        (j.passo === 'c2b' ? motivo + '<div class="pe"><button type="button" class="me-bt discreto" data-fecha>Cancelar</button><button type="button" class="me-bt principal" data-publicar' + (pronto ? '' : ' disabled') + '>' + ic('mural') + 'Publicar no mural</button></div>'
          : '<div class="pe"><button type="button" class="me-bt discreto" data-fecha>Fechar</button><button type="button" class="me-bt" data-passo="c2b">' + ic('mural') + 'Publicar no mural</button></div>');
    } else if (j.passo === 'caminho') {
      sub = 'Dois jeitos de trocar. O motivo é sempre obrigatório, e o outro militar sempre aceita.';
      corpo = deixa + '<div class="me-caminhos"><button type="button" class="me-caminho" data-passo="c1">' + ic('pessoa', 24) + '<b>Já combinei com um militar</b><span>Você escolhe o militar e o serviço dele que troca com o seu. Ele aceita no sistema, e o gestor autoriza.</span></button>' +
        '<button type="button" class="me-caminho" data-passo="c2">' + ic('lupa', 24) + '<b>Buscar quem pode trocar</b><span>Veja a lista de quem pode trocar com este serviço, ou publique uma oferta no mural e escolha entre as respostas.</span></button></div>';
    } else if (j.passo === 'c1') {
      var nomes = []; ops.forEach(function (o) { if (nomes.indexOf(o.quem) < 0) nomes.push(o.quem); });
      var dele = j.quem ? ops.filter(function (o) { return o.quem === j.quem; }) : [];
      var passo = !j.quem ? 0 : j.op === undefined ? 1 : 2;
      sub = 'Já combinei com um militar';
      corpo = deixa + passos(['Militar', 'Serviço dele', 'Motivo'], passo) +
        '<div class="me-campo"><label for="' + fr + '-mil">Militar</label><select id="' + fr + '-mil" data-quem><option value="">Escolha o militar</option>' + nomes.map(function (n) { return '<option' + (j.quem === n ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select><span class="me-nota">Só aparece quem tem, neste mês, um serviço que pode trocar com o seu.</span></div>' +
        (j.quem ? '<div class="me-campo"><span class="rot">Serviço dele que troca com o seu</span><div class="me-opcoes">' + dele.map(function (o, k) { return opcao(o, k, j.op === k); }).join('') + '</div></div>' : '') +
        (j.op !== undefined ? motivo : '') +
        '<div class="pe"><button type="button" class="me-bt discreto volta" data-passo="caminho">' + ic('seta') + 'Voltar</button><button type="button" class="me-bt discreto" data-fecha>Cancelar</button><button type="button" class="me-bt principal" data-enviar' + (j.op !== undefined && pronto ? '' : ' disabled') + '>' + (j.quem ? 'Enviar pedido a ' + j.quem : 'Enviar pedido') + '</button></div>';
    } else if (j.passo === 'c2') {
      sub = 'Buscar quem pode trocar';
      corpo = deixa + '<div class="me-caminhos"><button type="button" class="me-caminho" data-passo="c2a">' + ic('lista', 24) + '<b>Ver a lista</b><span>' + ops.length + ' serviços podem trocar com o seu. Você escolhe um e manda o pedido; o militar aceita ou recusa.</span></button>' +
        '<button type="button" class="me-caminho" data-passo="c2b">' + ic('mural', 24) + '<b>Publicar no mural</b><span>A oferta chega a todos que podem trocar. Quem topa responde com um serviço dele, e você escolhe. O pedido vai direto ao gestor.</span></button></div>' +
        '<div class="pe"><button type="button" class="me-bt discreto volta" data-passo="caminho">' + ic('seta') + 'Voltar</button><button type="button" class="me-bt discreto" data-fecha>Cancelar</button></div>';
    } else if (j.passo === 'c2a') {
      sub = 'Quem pode trocar com este serviço';
      corpo = deixa + '<div class="me-opcoes">' + ops.map(function (o, k) { return opcao(o, k, j.op === k); }).join('') + '</div>' + (j.op !== undefined ? motivo : '') +
        '<div class="pe"><button type="button" class="me-bt discreto volta" data-passo="c2">' + ic('seta') + 'Voltar</button><button type="button" class="me-bt discreto" data-fecha>Cancelar</button><button type="button" class="me-bt principal" data-enviar' + (j.op !== undefined && pronto ? '' : ' disabled') + '>' + (j.op !== undefined ? 'Enviar pedido a ' + ops[j.op].quem : 'Enviar pedido') + '</button></div>';
    } else if (j.passo === 'c2b') {
      sub = 'Publicar no mural';
      corpo = deixa + '<p class="me-nota">A oferta chega a ' + ops.length + ' militares que podem trocar com este serviço. Ela some quando o dia chega, se você a retirar ou quando fechar o par.</p>' + motivo +
        '<div class="pe"><button type="button" class="me-bt discreto volta" data-passo="c2">' + ic('seta') + 'Voltar</button><button type="button" class="me-bt discreto" data-fecha>Cancelar</button><button type="button" class="me-bt principal" data-publicar' + (pronto ? '' : ' disabled') + '>' + ic('mural') + 'Publicar</button></div>';
    }
    if (j.enviando) corpo = enviando(corpo);
    return '<button type="button" class="me-veu" data-fecha aria-label="Fechar"></button><div class="me-janela" role="dialog" aria-modal="true"><div class="cab"><h2>' + titulo + (sub ? '<small>' + sub + '</small>' : '') + '</h2><button type="button" data-fecha aria-label="Fechar">' + ic('x') + '</button></div>' + corpo + '</div>';
  }
  /** O botão de enviar vira "Enviando…" por meio segundo antes da confirmação. */
  function enviando(corpo) { return corpo.replace(/<button([^>]*)data-(enviar|publicar)([^>]*)>([\s\S]*?)<\/button>/, '<button$1data-$2 disabled$3><span class="gira" aria-hidden="true"></span>Enviando…</button>'); }
  function passos(nomes, atual) { return '<ol class="me-passos">' + nomes.map(function (n, i) { return '<li class="' + (i < atual ? 'feito' : i === atual ? 'atual' : '') + '"><i>' + (i + 1) + '</i>' + n + '</li>'; }).join('') + '</ol>'; }

  function tela(fr) {
    var lado = '<nav class="me-lado" aria-label="Menu"><div class="me-casa"><img src="../img/brasao-2gb.png" alt=""><div><b>1ª SB</b><small>Sistema de Gestão - 2º GB</small></div></div><a href="#tela" class="on" aria-current="page">Minha escala</a><a href="#tela">Escalas</a></nav>';
    var topo = fr === 'cel' ? '<div class="me-topo"><span class="me-menu" aria-hidden="true">≡</span><span class="n on">1ª SB</span><span class="quem"><i>A</i></span></div>'
      : '<div class="me-topo"><span class="n">CBMPE</span>›<span class="n">DGO</span>›<span class="n">DInter/1</span>›<span class="n">2º GB</span>›<span class="n on">1ª SB</span><span class="quem"><i>A</i>Cb ALMEIDA</span></div>';
    var nEsp = E.dados.esperando.filter(function (p) { return (p.estado === 'espera' || p.estado === 'confirmando'); }).length, nMu = E.dados.mural.filter(function (m) { return !m.respondi; }).length;
    var partes = []; if (nEsp) partes.push('<b>' + nEsp + (nEsp === 1 ? ' permuta espera' : ' permutas esperam') + ' o seu aceite</b>'); if (nMu) partes.push('<b>' + nMu + (nMu === 1 ? ' oferta' : ' ofertas') + ' no mural</b>');
    var faixa = partes.length && E.aba === 'servicos' ? '<div class="me-faixa" role="status">' + ic('sino', 18) + '<span>' + partes.join(' · ') + '</span><button type="button" data-aba="permutas">Ver</button></div>' : '';
    var pend = pendentes();
    var abas = '<div class="me-abas" role="tablist"><button type="button" role="tab" aria-selected="' + (E.aba === 'servicos') + '" data-aba="servicos">Serviços<span class="n">' + futuros().length + '</span></button>' +
      '<button type="button" role="tab" aria-selected="' + (E.aba === 'permutas') + '" data-aba="permutas">Permutas<span class="n' + (pend ? ' pende' : '') + (E.pulou ? ' pulou' : '') + '">' + (pend || E.dados.minhas.length) + '</span></button></div>';
    var painel = '<div class="me-painel" role="tabpanel">' + (E.aba === 'servicos' ? painelServicos(fr) : painelPermutas()) + '</div>';
    return '<div class="me-app">' + (fr === 'pc' ? lado : '') + '<div style="min-width:0">' + topo + '<main class="me-main"><div class="me-cab"><h1>Minha escala</h1><div class="me-mes" role="group" aria-label="Mês"><button type="button" data-mes="-1" aria-label="Mês anterior">' + ic('seta') + '</button><b>' + E.mesNome + '</b><button type="button" data-mes="1" aria-label="Próximo mês">' + ic('seta2') + '</button></div></div>' +
      faixa + abas + painel + '</main></div></div>' + janela(fr);
  }

  // ---------------- os efeitos: tudo em resposta ao toque, nada para quem pede menos movimento
  function rel(el, q) { var f = q.getBoundingClientRect(), s = f.width / q.offsetWidth || 1, r = el.getBoundingClientRect(); return { x: (r.x - f.x) / s, y: (r.y - f.y) / s, w: r.width / s, h: r.height / s }; }
  /** Um estouro curto de partículas a partir de um elemento, nas cores dadas. */
  function confete(q, el, cores) {
    if (calmo || !el || !q) return;
    var r = rel(el, q), cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    for (var i = 0; i < 14; i++) {
      var p = document.createElement('i'); p.className = 'me-part'; p.style.left = cx + 'px'; p.style.top = cy + 'px'; p.style.background = cores[i % cores.length]; q.appendChild(p);
      var ang = Math.random() * Math.PI * 2, dist = 36 + Math.random() * 64, dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist - 28;
      p.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: 'translate(calc(-50% + ' + dx + 'px),calc(-50% + ' + dy + 'px)) scale(.35) rotate(' + Math.round(Math.random() * 360) + 'deg)', opacity: 0 }], { duration: 520 + Math.random() * 260, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = function (ev) { ev.target.effect.target.remove(); };
    }
  }
  var coresDe = function (card) { var p = card && card.querySelector('.me-ponta'); return [(p && p.style.getPropertyValue('--cor')) || '#2F8F5B', '#2F8F5B', '#8E1B1B', '#C08A1E']; };
  /** As duas pontas da troca cruzam: cada uma parte do lugar da outra e volta ao seu. */
  function cruzar(q, card) {
    if (!card) return; card.classList.add('trocou');
    var pon = card.querySelectorAll('.me-ponta'); if (pon.length < 2 || calmo) return;
    var a = rel(pon[0], q), b = rel(pon[1], q), o = { duration: 540, easing: 'cubic-bezier(.2,.9,.25,1)' };
    pon[0].animate([{ transform: 'translate(' + (b.x - a.x) + 'px,' + (b.y - a.y) + 'px)' }, { transform: 'none' }], o);
    pon[1].animate([{ transform: 'translate(' + (a.x - b.x) + 'px,' + (a.y - b.y) + 'px)' }, { transform: 'none' }], o);
  }
  /** Um elemento voa de um retângulo até outro elemento (a resposta escolhida indo para "Você assume"). */
  function voar(q, de, para, fim) {
    if (calmo) { fim && fim(); return; }
    var r2 = rel(para, q), v = document.createElement('div'); v.className = 'me-voo'; v.innerHTML = de.html;
    v.style.cssText = 'left:' + de.x + 'px;top:' + de.y + 'px;width:' + de.w + 'px;height:' + de.h + 'px;padding:8px 10px 8px 14px;overflow:hidden;white-space:nowrap';
    q.appendChild(v);
    // anima a caixa (e não a escala), para o texto não esticar no caminho
    v.animate([{ left: de.x + 'px', top: de.y + 'px', width: de.w + 'px', height: de.h + 'px', opacity: 1 }, { left: r2.x + 'px', top: r2.y + 'px', width: r2.w + 'px', height: r2.h + 'px', opacity: .85 }], { duration: 480, easing: 'cubic-bezier(.2,.9,.25,1)' }).onfinish = function () { v.remove(); fim && fim(); };
  }
  var cardDe = function (q, rotulo) { return q.querySelector('.me-card[aria-label="' + rotulo + '"]'); };

  // ---------------- montar
  function ajustar() {
    var w = document.querySelector('[data-escala]'), pc = w && w.querySelector('.me-pc');
    if (!pc) return; var s = Math.min(1, w.clientWidth / 1440); pc.style.transform = 'scale(' + s + ')'; w.style.height = Math.ceil(pc.offsetHeight * s) + 'px';
  }
  var CENARIOS = [['cheio', 'Mês cheio: 1 pedido espera você, 2 ofertas no mural, a sua oferta com 3 respostas, um pedido recusado'], ['semresposta', 'A sua oferta sem resposta'], ['sempermuta', 'Sem permuta nenhuma'], ['vazio', 'Mês sem serviço']];
  function montar() {
    document.querySelector('[data-escolhas]').innerHTML = '<div class="mf-grupo" role="radiogroup" aria-label="Cenário"><span class="rot">Cenário</span>' + CENARIOS.map(function (c) { return '<button type="button" role="radio" aria-checked="' + (E.cen === c[0]) + '" data-cen="' + c[0] + '">' + c[1] + '</button>'; }).join('') + '</div>' +
      '<div class="mf-atalhos"><button type="button" class="botao discreto pequeno" data-recomeca>Recomeçar o exemplo</button></div>';
    ['pc', 'cel'].forEach(function (fr) {
      var q = document.querySelector('[data-tela="' + fr + '"]'); q.innerHTML = tela(fr);
      // o cursor das abas desliza da aba de antes para a de agora
      var abas = q.querySelector('.me-abas');
      if (abas) {
        var sel = abas.querySelector('[aria-selected="true"]'), cur = document.createElement('span'); cur.className = 'cursor'; cur.setAttribute('aria-hidden', 'true');
        cur.style.left = sel.offsetLeft + 'px'; cur.style.width = sel.offsetWidth + 'px'; abas.appendChild(cur);
        var antes = E.cursor[fr];
        if (antes && !calmo && antes.l !== sel.offsetLeft) cur.animate([{ left: antes.l + 'px', width: antes.w + 'px' }, { left: sel.offsetLeft + 'px', width: sel.offsetWidth + 'px' }], { duration: 320, easing: 'cubic-bezier(.2,.9,.25,1)' });
        E.cursor[fr] = { l: sel.offsetLeft, w: sel.offsetWidth };
      }
      // a cascata da entrada, só quando a tela ou a aba muda
      var painel = q.querySelector('.me-painel');
      if (painel) {
        [].forEach.call(painel.children, function (c, i) { c.style.setProperty('--i', i); });
        [].forEach.call(painel.querySelectorAll('.me-lista .me-item'), function (c, i) { c.style.setProperty('--i', i); });
        if (!E.anima) painel.classList.add('quieto');
        if (E.dirAba) painel.classList.add('desliza-' + E.dirAba);
      }
      var faixa = q.querySelector('.me-faixa'); if (faixa && !E.sinoTocou[fr]) { faixa.classList.add('toca'); E.sinoTocou[fr] = true; }
    });
    ajustar(); E.pulou = false; E.anima = false; E.dirAba = null;
  }
  function marcarPulo() { E.pulou = true; }
  document.addEventListener('click', function (e) {
    var b;
    if ((b = e.target.closest('[data-cen]'))) { E.cen = b.dataset.cen; aplicarCenario(); montar(); return; }
    if (e.target.closest('[data-recomeca]')) { aplicarCenario(); montar(); return; }
    var q = e.target.closest('[data-tela]'); if (!q) return;
    var fr = q.dataset.tela;
    if ((b = e.target.closest('[data-aba]'))) { if (E.aba !== b.dataset.aba) { E.dirAba = b.dataset.aba === 'permutas' ? 'esq' : 'dir'; E.anima = true; } E.aba = b.dataset.aba; montar(); return; }
    if ((b = e.target.closest('[data-guar]'))) { E.abertos[b.dataset.guar] = !E.abertos[b.dataset.guar]; montar(); return; }
    if (e.target.closest('[data-passados]')) { E.passados = !E.passados; montar(); return; }
    if ((b = e.target.closest('[data-mes]'))) { return; } // o mês é fixo no exemplo
    if ((b = e.target.closest('[data-permuta]'))) { E.janela = { sid: b.dataset.permuta, passo: 'caminho', motivo: '' }; montar(); return; }
    if ((b = e.target.closest('[data-responder]'))) { var m = E.dados.mural.filter(function (x) { return x.id === b.dataset.responder; })[0]; E.janela = { modo: 'oferecer', mid: m.id, sid: m.meus[0] }; montar(); return; }
    if ((b = e.target.closest('[data-aceitar]'))) { E.dados.esperando.forEach(function (p) { if (p.id === b.dataset.aceitar) p.estado = 'confirmando'; }); montar(); return; }
    if ((b = e.target.closest('[data-voltar-aceite]'))) { E.dados.esperando.forEach(function (p) { if (p.id === b.dataset.voltarAceite) p.estado = 'espera'; }); montar(); return; }
    if ((b = e.target.closest('[data-confirmar-aceite]'))) {
      var rot = b.closest('.me-card').getAttribute('aria-label');
      E.dados.esperando.forEach(function (p) { if (p.id === b.dataset.confirmarAceite) p.estado = 'aceita'; }); marcarPulo(); montar();
      var cardA = cardDe(q, rot); cruzar(q, cardA); setTimeout(function () { confete(q, cardA && cardA.querySelector('.me-carimbo'), coresDe(cardA)); }, 180); return;
    }
    if ((b = e.target.closest('[data-recusar]'))) { var rotR = b.closest('.me-card').getAttribute('aria-label'); E.dados.esperando.forEach(function (p) { if (p.id === b.dataset.recusar) p.estado = 'recusada'; }); marcarPulo(); montar(); var cardR = cardDe(q, rotR); if (cardR) cardR.classList.add('recusou'); return; }
    if ((b = e.target.closest('[data-escolher]'))) { var pe = b.dataset.escolher.split(':'); E.dados.minhas.forEach(function (p) { if (p.id === pe[0]) p.confirmando = +pe[1]; }); montar(); return; }
    if ((b = e.target.closest('[data-voltar-escolha]'))) { E.dados.minhas.forEach(function (p) { if (p.id === b.dataset.voltarEscolha) p.confirmando = undefined; }); montar(); return; }
    if ((b = e.target.closest('[data-confirmar-escolha]'))) {
      var par = b.dataset.confirmarEscolha.split(':'), row = b.closest('.me-card').querySelector('.me-resp.marcada'), de = rel(row, q); de.html = row.firstElementChild.outerHTML;
      // as outras respostas saem; a escolhida voa até "Você assume"
      [].forEach.call(row.parentElement.querySelectorAll('.me-resp'), function (x) { if (x !== row) x.classList.add('sai'); });
      setTimeout(function () {
        E.dados.minhas.forEach(function (p) { if (p.id === par[0]) { p.fechada = p.respostas[+par[1]]; p.confirmando = undefined; } }); montar();
        var cardO = cardDe(q, 'Sua oferta'), alvo = cardO && cardO.querySelectorAll('.me-ponta')[1]; if (!alvo) return;
        alvo.classList.add('chegando');
        voar(q, de, alvo, function () { alvo.classList.remove('chegando'); cruzar(q, cardO); confete(q, cardO.querySelector('.me-carimbo'), coresDe(cardO)); });
      }, calmo ? 0 : 200); return;
    }
    if ((b = e.target.closest('[data-retirar],[data-cancelar]'))) {
      var id = b.dataset.retirar || b.dataset.cancelar, retira = 'retirar' in b.dataset; b.closest('.me-card').classList.add('some');
      setTimeout(function () { E.dados.minhas.forEach(function (p) { if (p.id === id) { if (retira) p.retirada = true; else p.sit = 'cancelada'; } }); montar(); }, calmo ? 0 : 170); return;
    }
    if (!E.janela) return;
    if (e.target.closest('[data-fecha]')) { E.janela = null; montar(); return; }
    if ((b = e.target.closest('[data-passo]'))) { E.janela.passo = b.dataset.passo; E.janela.op = undefined; if (b.dataset.passo === 'caminho' || b.dataset.passo === 'c2') E.janela.quem = undefined; montar(); return; }
    if ((b = e.target.closest('[data-op]'))) { E.janela.op = E.janela.op === +b.dataset.op ? undefined : +b.dataset.op; montar(); var t = document.querySelector('[data-tela="' + fr + '"] [data-motivo]'); if (t) t.focus(); return; }
    if (e.target.closest('[data-publicar]')) {
      E.janela.enviando = true; montar();
      setTimeout(function () { var s = porId(E.janela.sid); E.dados.minhas.unshift({ id: 'o' + Date.now(), tipo: 'oferta', meu: s.id, motivo: E.janela.motivo.trim(), respostas: [], fechada: null, retirada: false }); E.janela.enviando = false; E.janela.feito = 'mural'; montar(); festejar(q); }, calmo ? 0 : 550); return;
    }
    if (e.target.closest('[data-enviar]')) {
      var j = E.janela; j.enviando = true; montar();
      setTimeout(function () {
        j.enviando = false;
        if (j.modo === 'oferecer') { var mu = E.dados.mural.filter(function (x) { return x.id === j.mid; })[0], meus = mu.meus.map(porId).filter(function (x) { return !emPermuta(x); }); mu.respondi = meus[j.op].id; j.feito = true; montar(); festejar(q); return; }
        var s2 = porId(j.sid), ops = opcoesDe(s2), o = j.passo === 'c1' ? ops.filter(function (x) { return x.quem === j.quem; })[j.op] : ops[j.op];
        E.dados.minhas.unshift({ id: 'p' + Date.now(), tipo: 'pedido', num: 15, quem: o.quem, meu: s2.id, dele: o, motivo: j.motivo.trim(), sit: 'militar' });
        j.feito = o.quem; montar(); festejar(q);
      }, calmo ? 0 : 550); return;
    }
  });
  /** A confirmação da janela: o estouro sai do selo verde. */
  function festejar(q) { setTimeout(function () { confete(q, q.querySelector('.me-ok .selo'), ['#2F8F5B', '#8E1B1B', '#C08A1E', '#2B7BB9']); }, 120); }
  document.addEventListener('change', function (e) { var b = e.target.closest('[data-quem]'); if (b && E.janela) { E.janela.quem = b.value || undefined; E.janela.op = undefined; montar(); } });
  document.addEventListener('input', function (e) {
    var t = e.target.closest('[data-motivo]'); if (!t || !E.janela) return;
    E.janela.motivo = t.value;
    // só o botão de enviar muda, para o foco ficar no campo
    var q = t.closest('[data-tela]'), bt = q.querySelector('[data-enviar],[data-publicar]'); if (bt) bt.disabled = t.value.trim().length < 3 || (bt.hasAttribute('data-enviar') && E.janela.op === undefined);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && E.janela) { E.janela = null; montar(); } });
  window.addEventListener('resize', ajustar);
  aplicarCenario(); montar();
})();
