// A tela inicial, versão 4: seis propostas no tema escuro. window.InicioV4.montar(raiz, prop, perfil): prop 'a' a 'f'; perfil 'escalante' ou 'militar'.
// A F é a E com o game feel: o carimbo da missão, o peso do botão, a volta do módulo, a carga (mangueira ou faixa), a placa acesa e o som.
// Nomes, números e avisos são de exemplo; o dia é terça, 1/12/2026, às 21h14.
(function () {
  'use strict';
  function ic(n) { return '<svg class="ic" aria-hidden="true"><use href="#t-' + n + '"/></svg>'; }
  var COR = { pronto: '#2F8F5B', jes: '#6E56A8', bioma: '#C08A1E' };   // as cores dos serviços vêm de Configurações (cadastro)
  var PROXIMOS = [
    { sem: 'qui', d: 3, serv: 'Pronto', cor: COR.pronto, h: '7h às 19h', onde: 'ABT, motorista' },
    { sem: 'sáb', d: 5, serv: 'Pronto', cor: COR.pronto, h: '19h às 7h', onde: 'ABT, motorista' },
    { sem: 'dom', d: 6, serv: 'JES', cor: COR.jes, h: '8h às 20h', onde: 'APH' },
    { sem: 'ter', d: 8, serv: 'Bioma', cor: COR.bioma, h: '8h às 16h', onde: 'Operação' } ];
  var AVISOS = [
    { t: 'ABT-014 em manutenção', p: 'Até sexta, 4, a guarnição de ABT sai na ABT-009.', q: '2º TEN MARQUES, 30/11', fixo: true },
    { t: 'Escala de dezembro publicada', p: 'Confira os seus serviços em Visualização de escalas.', q: '2º TEN MARQUES, 28/11' },
    { t: 'Instrução: salvamento aquático', p: 'Leia o material até quinta.', q: '1º SGT FALCÃO, 30/11' } ];
  // os módulos, nas três partes: para todos, da sua função e o Laboratório
  var MODULOS = {
    todos: [
      { id: 'ver', nome: 'Visualização de escalas', sit: 'Sua escala e o seu voluntariado', foto: 'boas', pos: '30% 60%' },
      { id: 'ficha', nome: 'Minha ficha', sit: 'Seus dados e o seu telefone', foto: '', pos: '' },
      { id: 'instr', nome: 'Instruções', sit: 'Salvamento aquático: falta ler', n: 1, foto: 'quartel', pos: '50% 20%' },
      { id: 'busca', nome: 'Pesquisar militares', sit: 'Contatos da corporação', foto: '', pos: '' } ],
    funcao: [
      { id: 'grade', nome: 'Confecção de escalas', sit: 'Dezembro: 3 vagas vazias', n: 3, foto: 'boas', pos: '85% 30%' },
      { id: 'peculio', nome: 'Pecúlio Geral', sit: 'Contatos e cadastros da 1ª SB', foto: 'quartel', pos: '20% 80%' },
      { id: 'estrutura', nome: 'Estrutura', sit: 'A árvore de unidades', foto: '', pos: '' },
      { id: 'config', nome: 'Configurações', sit: 'Regras do processo e preferências', foto: '', pos: '' } ],
    lab: [
      { id: 'lab', nome: 'Laboratório', sit: 'Ferramentas novas com dados de teste', n: 2 },
      { id: 'retornos', nome: 'Retornos do Laboratório', sit: 'O que acharam das ferramentas' } ] };
  var OUTROS = [{ id: 'doc', nome: 'SEI' }, { id: 'mail', nome: 'E-mail institucional' }, { id: 'portal', nome: 'Portal do servidor' }, { id: 'link', nome: 'Intranet do CBMPE' }];

  function topo(semLupa) {   // na E, a lupa sai do cabeçalho: a busca grande já está na foto
    return '<header class="ti-topo"><span class="ti-marca"><img src="../img/brasao-2gb.png" alt=""><span>Sistema de Gestão - 2º GB</span></span>' +
      '<nav class="ti-degraus" aria-label="Unidade"><span>CBMPE</span><i>›</i><span>DGO</span><i>›</i><span>DInter/1</span><i>›</i><span>2º GB</span><i>›</i><span>1ª SB</span></nav>' +
      '<span class="ti-direita">' + (semLupa ? '' : '<button type="button" class="ti-btn" aria-label="Buscar">' + ic('busca') + '</button>') + '<button type="button" class="ti-btn" aria-label="3 novidades">' + ic('sino') + '<span class="n">3</span></button>' +
      '<span class="ti-quem"><span class="ini" aria-hidden="true">A</span><div><b>CB ALMEIDA</b><small>Escalante</small></div></span></span></header>';
  }
  function servico(s, i) {
    return '<li class="ti-serv' + (i === 0 ? ' primeiro' : '') + (s.agora ? ' agora' : '') + '" style="--cor:' + s.cor + '">' + (s.agora ? '<span class="lamp"><i aria-hidden="true"></i>Em serviço agora</span>' : '') + '<span class="dia"><small>' + s.sem + '</small><b>' + s.d + '</b></span><span class="o">' + s.serv + '</span><span class="h">' + s.h + '</span></li>';
  }
  function grupos(perfil) {
    var g = [{ id: 'todos', nome: 'Para todos', sub: 'Escalas, ficha, instruções e contatos', mods: MODULOS.todos }];
    if (perfil === 'escalante') g.push({ id: 'funcao', nome: 'Da sua função', sub: 'Escalante da 1ª SB', mods: MODULOS.funcao });
    g.push({ id: 'lab', nome: 'Laboratório', sub: 'Em teste, com dados falsos', mods: MODULOS.lab });
    return g;
  }

  /* ---- A: Sala de operações ---- */
  function propostaA(perfil) {
    var esc = perfil === 'escalante';
    var vista = esc
      ? [{ n: '3', u: 'vagas', p: 'vazias na escala de dezembro', b: 93, at: true }, { n: '24', u: 'de 28', p: 'de serviço hoje na 1ª SB', b: 86 }, { n: '1', u: '', p: 'permuta aguardando aprovação', b: 0, at: true }, { n: '3', u: '', p: 'afastados hoje (férias e licença)', b: 11 }, { n: '18', u: 'de 24', p: 'leram a instrução da semana', b: 75 }]
      : [{ n: '1d 10h', u: '', p: 'para o seu próximo serviço', b: 0 }, { n: '6', u: 'serviços', p: 'seus em dezembro', b: 0 }, { n: '72', u: 'horas', p: 'escaladas para você em dezembro', b: 50 }, { n: '0', u: '', p: 'permutas suas pendentes', b: 0 }, { n: '1', u: '', p: 'instrução para ler', b: 0, at: true }];
    return topo() +
      '<section class="a-hero" aria-label="Boas-vindas"><div class="a-saud"><p class="data">Terça-feira, 1 de dezembro de 2026</p><h1>Boa noite, CB ALMEIDA</h1>' +
        '<div class="linha"><span class="chip"><i></i>Turno B em serviço desde 19h</span><span class="chip">Equipe Alfa · 1ª SB</span></div></div>' +
        '<ol class="a-servicos" aria-label="Seus próximos serviços">' + PROXIMOS.map(servico).join('') + '</ol>' +
        '<aside class="a-avisos" aria-label="Avisos"><header><h2>Avisos</h2><span class="n">' + AVISOS.length + '</span>' + (esc ? '<a href="#tela">Publicar</a>' : '') + '</header>' +
          AVISOS.map(function (a) { return '<div class="a-aviso' + (a.fixo ? ' fixo' : '') + '"><b>' + a.t + '</b><p>' + a.p + '</p><small>' + a.q + '</small></div>'; }).join('') + '</aside></section>' +
      '<div class="ti-refl" aria-hidden="true"></div>' +
      '<div class="a-corpo"><section aria-labelledby="av"><div class="a-titulo"><h2 id="av">' + (esc ? 'Gestão à vista' : 'Você, em dezembro') + '</h2><small>' + (esc ? '1ª SB, agora' : 'CB ALMEIDA') + '</small></div>' +
        '<div class="a-vista">' + vista.map(function (v) { return '<div class="a-mostrador' + (v.at ? ' atencao' : '') + '"><span class="num">' + v.n + (v.u ? '<small>' + v.u + '</small>' : '') + '</span><p>' + v.p + '</p>' + (v.b ? '<span class="barra"><i style="width:' + v.b + '%"></i></span>' : '') + '</div>'; }).join('') + '</div></section>' +
        '<div class="a-grupos">' + grupos(perfil).map(function (g) {
          return '<section class="a-grupo g' + g.id + '" aria-labelledby="ga-' + g.id + '"><header><h3 id="ga-' + g.id + '">' + g.nome + '</h3><small>' + g.sub + '</small></header><div class="a-mods">' +
            g.mods.map(function (m) { return '<a class="a-mod" href="#tela"><span class="porta">' + ic(m.id) + '</span><span class="txt"><b>' + m.nome + '</b><small>' + m.sit + '</small></span>' + (m.n ? '<span class="n">' + m.n + '</span>' : '') + '</a>'; }).join('') + '</div></section>'; }).join('') +
          '<section class="a-grupo" aria-labelledby="ga-outros"><header><h3 id="ga-outros">Outros sistemas</h3><small>Acessos que hoje ficam em outros lugares</small></header><div class="a-outros">' + OUTROS.map(function (o) { return '<a href="#tela">' + ic(o.id) + o.nome + '</a>'; }).join('') + '</div></section>' +
        '</div></div>';
  }

  /* ---- B: Quadro de prontidão ---- */
  var GUAR = [
    { nome: 'ABT', viat: 'ABT-009', ok: true, gente: [['2º SGT', 'VIEIRA', 'chefe'], ['CB', 'ROCHA', 'motorista'], ['SD', 'DUARTE', 'auxiliar']] },
    { nome: 'APH', viat: 'UR-03', ok: false, gente: [['CB', 'SANTANA', 'motorista'], ['SD', 'MOURA', 'socorrista'], null] },
    { nome: 'Apoio', viat: 'Aquartelado', ok: true, gente: [['1º SGT', 'FALCÃO', 'adjunto'], ['SD', 'PEIXOTO', 'despachante']] } ];
  function propostaB(perfil) {
    var esc = perfil === 'escalante';
    var alertas = esc ? [['3', 'vagas vazias em dezembro', true], ['1', 'permuta aguardando', true], ['3', 'avisos']] : [['3', 'avisos'], ['1', 'instrução para ler', true]];
    var doca = grupos(perfil).map(function (g) {
      return '<div class="grupo"><span>' + g.nome + '</span>' + g.mods.map(function (m) { return '<a class="b-item' + (g.id === 'lab' ? ' lab' : '') + '" href="#tela">' + ic(m.id) + m.nome + (m.n ? '<span class="n">' + m.n + '</span>' : '') + '</a>'; }).join('') + '</div>'; }).join('') +
      '<div class="grupo"><span>Outros</span>' + OUTROS.slice(0, 2).map(function (o) { return '<a class="b-item" href="#tela">' + ic(o.id) + o.nome + '</a>'; }).join('') + '</div>';
    return topo() +
      '<section class="b-faixa" aria-label="Agora"><div class="b-relogio"><b>21:14</b><small>terça, 1 de dezembro</small></div>' +
        '<div class="b-saud"><h1>Boa noite, CB ALMEIDA</h1><p>Turno <b>B</b> em serviço desde 19h. Seu próximo serviço: <b>quinta, 3, às 7h</b>.</p></div>' +
        '<div class="b-alertas">' + alertas.map(function (a) { return '<span class="b-alerta' + (a[2] ? ' quente' : '') + '"><b>' + a[0] + '</b>' + a[1] + '</span>'; }).join('') + '</div></section>' +
      '<div class="b-corpo"><section class="b-painel" aria-labelledby="bp"><header><h2 id="bp">Prontidão agora</h2><small>1ª SB · turno B, 19h às 7h</small><span class="dir"><span class="b-led falta"></span> <small>APH: falta 1</small></span></header>' +
          '<div class="b-linha-dia" aria-hidden="true"><span class="turno" style="left:0;width:50%">A · 7h às 19h</span><span class="turno agora" style="left:50%;width:50%">B · 19h às 7h</span><span class="ponteiro" style="left:59.5%"></span></div>' +
          '<div class="b-guarnicoes">' + GUAR.map(function (g) {
            return '<div class="b-guar"><header><span class="b-led' + (g.ok ? '' : ' falta') + '"></span><b>' + g.nome + '</b><small>' + g.viat + '</small></header>' +
              g.gente.map(function (p) { return p ? '<div class="b-pessoa" style="--cor:' + COR.pronto + '"><small>' + p[0] + '</small>' + p[1] + '<span class="fn">' + p[2] + '</span></div>' : '<div class="b-pessoa vaga">+ vaga de chefe</div>'; }).join('') + '</div>'; }).join('') + '</div>' +
          '<p class="b-rodape-pr"><span><b>8</b>de serviço agora</span><span><b>3</b>afastados</span><span><b>24</b>no dia</span>' + (esc ? '<span><b>41/44</b>vagas de dezembro</span>' : '') + '</p></section>' +
        '<div class="b-voce"><section class="b-proximo" aria-label="Seu próximo serviço"><small>Seu próximo serviço começa em</small><p class="conta">1<span>d</span>10<span>h</span></p><p>Quinta, 3 de dezembro, Pronto das 7h às 19h. ABT, como motorista.</p></section>' +
          '<section class="b-painel" aria-label="Depois"><header><h2>Depois</h2></header><ul class="b-lista">' + PROXIMOS.slice(1).map(function (s) { return '<li><b>' + s.sem + ' ' + s.d + '</b>' + s.serv + ', ' + s.h + '<small>' + s.onde + '</small></li>'; }).join('') + '</ul></section>' +
          '<section class="b-painel" aria-label="Avisos"><header><h2>Avisos</h2>' + (esc ? '<a class="dir" href="#tela" style="font-size:var(--t13);color:var(--medio);text-decoration:underline">Publicar</a>' : '') + '</header>' + AVISOS.map(function (a) { return '<div class="b-aviso"><b>' + a.t + '</b><small>' + a.q + '</small></div>'; }).join('') + '</section></div></div>' +
      '<nav class="b-doca" aria-label="Módulos">' + doca + '</nav>';
  }

  /* ---- C: Portal do quartel ---- */
  var FOTO = { boas: "url('../img/boas-vindas.jpg')", quartel: "url('../img/quartel.jpg')" };
  function propostaC(perfil) {
    var esc = perfil === 'escalante';
    var tiles = [];
    MODULOS.todos.forEach(function (m, i) { tiles.push({ m: m, cls: i === 0 ? 'g2 a2' : '' }); });
    if (esc) MODULOS.funcao.forEach(function (m, i) { tiles.push({ m: m, cls: 'gfuncao' + (i === 0 ? ' g2' : ''), tag: 'Sua função' }); });
    MODULOS.lab.forEach(function (m, i) { tiles.push({ m: m, cls: 'lab' + (i === 0 ? ' g2' : '') }); });
    var mosaico = tiles.map(function (x) {
      var m = x.m, foto = m.foto ? ' style="--foto:' + FOTO[m.foto] + ';--pos:' + m.pos + '"' : '';
      return '<a class="c-tile ' + x.cls + (m.foto || x.cls.indexOf('lab') >= 0 ? '' : ' sem-foto') + '" href="#tela"' + foto + '>' + ic(m.id) + (x.tag ? '<span class="tag">' + x.tag + '</span>' : '') + '<b>' + m.nome + '</b><small>' + m.sit + '</small>' + (m.n ? '<span class="n">' + m.n + '</span>' : '') + '</a>'; }).join('');
    var nums = esc ? [['3', 'vagas vazias em dezembro', true], ['24', 'de serviço hoje'], ['1', 'permuta aguardando', true], ['18/24', 'leram a instrução']] : [['6', 'serviços seus em dezembro'], ['72 h', 'escaladas para você'], ['1', 'instrução para ler', true], ['0', 'permutas pendentes']];
    return topo() +
      '<section class="c-hero" aria-label="Boas-vindas"><h1>Boa noite, CB ALMEIDA</h1><p class="data">Terça-feira, 1 de dezembro de 2026 · 1ª SB</p>' +
        '<div class="c-busca" role="search">' + ic('busca') + '<span>Buscar militar, escala, documento ou sistema</span><kbd>Ctrl K</kbd></div>' +
        '<div class="c-sugere"><a href="#tela">Minha escala de dezembro</a><a href="#tela">Telefone do 1º SGT FALCÃO</a><a href="#tela">SEI</a><a href="#tela">Material da instrução</a></div></section>' +
      '<div class="c-corpo"><div class="c-mosaico">' + mosaico + '</div>' +
        '<aside class="c-lado"><section class="c-caixa" aria-labelledby="cp"><h2 id="cp">Seus próximos serviços</h2><ol class="c-tempo">' + PROXIMOS.map(function (s) { return '<li style="--cor:' + s.cor + '"><b>' + s.sem + ' ' + s.d + ' · ' + s.serv + '</b><small>' + s.h + ', ' + s.onde + '</small></li>'; }).join('') + '</ol></section>' +
          '<section class="c-caixa" aria-labelledby="cn"><h2 id="cn">' + (esc ? 'Gestão à vista' : 'Você, em dezembro') + '</h2><div class="c-num">' + nums.map(function (n) { return '<div class="' + (n[2] ? 'atencao' : '') + '"><b>' + n[0] + '</b><small>' + n[1] + '</small></div>'; }).join('') + '</div></section>' +
          '<section class="c-caixa" aria-labelledby="ca"><h2 id="ca">Avisos</h2>' + AVISOS.map(function (a) { return '<div class="b-aviso"><b>' + a.t + '</b><small>' + a.q + '</small></div>'; }).join('') + '</section></aside></div>';
  }

  /* ---- D: a junção (C com as placas da A e a doca da B), com pitadas de game design ---- */
  var FOTOD = { boas: "url('../img/boas-vindas.jpg')", quartel: "url('../img/quartel.jpg')", combate: "url('../img/combate.jpg')" };
  var ARTE = { ver: ['boas', '35% 60%'], instr: ['quartel', '50% 15%'], grade: ['combate', '60% 40%'], peculio: ['quartel', '20% 85%'] };
  var LINKS_INICIAIS = [{ id: 'doc', nome: 'SEI' }, { id: 'mail', nome: 'E-mail' }, { id: 'portal', nome: 'Portal do servidor' }, { id: 'link', nome: 'Intranet' }];
  function propostaD(perfil, est) {
    var esc = perfil === 'escalante', tiles = [];
    MODULOS.todos.forEach(function (m, i) { tiles.push({ m: m, cls: i === 0 ? 'g2 a2' : i === 3 ? 'g2' : '' }); });
    if (esc) MODULOS.funcao.forEach(function (m, i) { tiles.push({ m: m, cls: i === 0 ? 'g2' : '', tag: 'Sua função' }); });
    MODULOS.lab.forEach(function (m, i) { tiles.push({ m: m, cls: 'lab' + (i === 0 ? ' g2' : '') }); });
    var mosaico = tiles.map(function (x) {
      var m = x.m, a = ARTE[m.id], lab = x.cls.indexOf('lab') >= 0, est2 = a ? ' style="--foto:' + FOTOD[a[0]] + ';--pos:' + a[1] + '"' : '';
      return '<a class="d-tile ' + x.cls + (a || lab ? '' : ' sem-foto') + '" href="#tela" data-mod="' + m.id + '"' + est2 + '><span class="arte">' + ic(m.id) + (a || lab ? '' : '<svg class="marca-dagua" aria-hidden="true"><use href="#t-' + m.id + '"/></svg>') +
        (x.tag ? '<span class="tag">' + x.tag + '</span>' : '') + '<b>' + m.nome + '</b><small>' + m.sit + '</small></span>' + (m.n ? '<span class="n">' + m.n + '</span>' : '') + '</a>'; }).join('');
    var missoes = esc
      ? [{ t: 'Preencher as vagas vazias de dezembro', f: false, b: 93, p: '41/44' }, { t: 'Aprovar a permuta nº 13', f: false, p: '0/1' }, { t: 'Ler a instrução de salvamento aquático', f: false, p: '0/1' }, { t: 'Publicar a escala de dezembro', f: true, p: 'feito' }]
      : [{ t: 'Ler a instrução de salvamento aquático', f: false, p: '0/1' }, { t: 'Conferir a sua escala de dezembro', f: true, p: 'feito' }, { t: 'Atualizar o telefone na ficha', f: false, p: '0/1' }];
    var nums = esc ? [['3', 'vagas vazias em dezembro', true], ['24', 'de serviço hoje'], ['1', 'permuta aguardando', true], ['18/24', 'leram a instrução']] : [['6', 'serviços seus em dezembro'], ['72 h', 'escaladas para você'], ['1', 'instrução para ler', true], ['0', 'permutas pendentes']];
    var slots = est.links.map(function (l, i) { return '<button type="button" class="d-slot" data-link="' + i + '">' + ic(l.id) + l.nome + (est.editando ? '<span class="tira" data-tira="' + i + '" aria-label="Tirar ' + l.nome + '">×</span>' : '') + '</button>'; }).join('');
    for (var v = est.links.length; v < 7; v++) slots += '<button type="button" class="d-slot vazio" data-novo>' + ic('mais') + (v === est.links.length ? 'Adicionar' : '&nbsp;') + '</button>';
    return topo() +
      '<section class="d-hero" aria-label="Boas-vindas"><div class="d-topo-hero"><div><h1>Boa noite, CB ALMEIDA</h1><p class="data">Terça-feira, 1 de dezembro de 2026 · 1ª SB</p></div></div>' +
        '<div class="d-busca" role="search">' + ic('busca') + '<span>Buscar militar, escala, documento ou sistema</span><kbd>Ctrl K</kbd></div>' +
        '<div class="d-sugere"><a href="#tela">Minha escala de dezembro</a><a href="#tela">Telefone do 1º SGT FALCÃO</a><a href="#tela">SEI</a><a href="#tela">Material da instrução</a></div>' +
        '<ol class="d-servicos" aria-label="Seus próximos serviços"><li class="rot">Seus próximos serviços</li>' + PROXIMOS.map(servico).join('') + '</ol></section>' +
      '<div class="d-corpo"><section class="d-secao" aria-labelledby="dm"><header><h2 id="dm">Módulos</h2><small>' + (esc ? 'para todos, da sua função e o Laboratório' : 'para todos e o Laboratório') + '</small></header><div class="d-mosaico">' + mosaico + '</div></section>' +
        '<aside class="d-lado"><section class="d-hud" aria-labelledby="dmi"><h2 id="dmi">Missões da semana</h2>' + missoes.map(function (x) { return '<div class="d-missao' + (x.f ? ' feita' : '') + '"><span class="selo" aria-hidden="true"></span><b>' + x.t + '</b><span class="pt">' + x.p + '</span>' + (x.b ? '<span class="barra"><i style="width:' + x.b + '%"></i></span>' : '') + '</div>'; }).join('') + '</section>' +
          '<section class="d-hud" aria-labelledby="dg"><h2 id="dg">' + (esc ? 'Gestão à vista' : 'Você, em dezembro') + '</h2><div class="d-nums">' + nums.map(function (n) { return '<div class="' + (n[2] ? 'atencao' : '') + '"><b>' + n[0] + '</b><small>' + n[1] + '</small></div>'; }).join('') + '</div></section>' +
          '<section class="d-hud" aria-labelledby="dv"><h2 id="dv">Avisos</h2>' + AVISOS.map(function (a) { return '<div class="d-aviso"><b>' + a.t + '</b><small>' + a.q + '</small></div>'; }).join('') + '</section></aside></div>' +
      '<nav class="d-doca' + (est.editando ? ' editando' : '') + '" aria-label="Links úteis"><span>Links úteis</span>' + slots + '<button type="button" class="editar" data-editar aria-pressed="' + !!est.editando + '">' + (est.editando ? 'Concluir' : 'Editar') + '</button></nav>';
  }
  /* ---- E: a D revisada (02/12): avisos no alto, publicações, links logo abaixo dos serviços, módulos que crescem com o uso e o rodapé ---- */
  var NOME_E = { busca: ['Pecúlio Digital', 'Contatos e dados dos militares'], estrutura: ['Árvore hierárquica', 'Do CBMPE até a sua seção'] };
  var ARTE_E = { ver: ['boas', '35% 60%'], instr: ['quartel', '50% 15%'], grade: ['combate', '60% 40%'], peculio: ['quartel', '20% 85%'] };
  // acessos de cada um nos últimos 30 dias (exemplo). O módulo mais usado fica grande; os dois seguintes, largos.
  var USO_E = { escalante: { grade: 31, ver: 20, busca: 18, peculio: 17, instr: 9, config: 6, ficha: 4, estrutura: 3 }, militar: { ver: 25, busca: 12, instr: 11, ficha: 3 } };
  var GALERIA = ['doc', 'mail', 'portal', 'link', 'dinheiro', 'jornal', 'tel', 'cal', 'mapa', 'pasta', 'escudo', 'cruz', 'chama', 'chat'];
  var CORES_INI = ['#8E1B1B', '#2F6FB0', '#2F8F5B', '#6E56A8', '#C08A1E', '#4A5765'];
  var LINKS_E = [{ nome: 'SEI', ic: 'doc' }, { nome: 'E-mail', ic: 'mail' }, { nome: 'Portal do servidor', ic: 'portal' }, { nome: 'Intranet', ic: 'link' },
    { nome: 'Contracheque', ic: 'dinheiro' }, { nome: 'Diário Oficial', ini: 'DO', cor: '#2F6FB0' }];
  var PUBS = [
    { id: 'p1', t: 'Operação Verão 2027: o reforço nas praias', r: 'De 19/12 a 2/3, a 1ª SB cede duas guarnições por fim de semana aos postos de praia. Veja quem entra no rodízio e como pedir troca.', q: '2º TEN MARQUES', d: '1/12/2026', para: 'todo o 2º GB', nova: true, foto: 'boas', pos: '50% 45%',
      anexo: { ic: 'doc', nome: 'Plano da Operação Verão 2027.pdf', tam: 'PDF, 1,2 MB' }, end: 'operacao-verao-2027',
      corpo: ['A Operação Verão começa no sábado, 19 de dezembro, e vai até a terça de Carnaval, 2 de março. Nos fins de semana e feriados, a 1ª SB cede duas guarnições para os postos de praia, das 8h às 17h.',
        'O rodízio segue a escala do Pronto: quem está de serviço no dia vai para o posto indicado no plano. Quem precisa trocar pede a permuta pelo sistema, como sempre, com pelo menos três dias de antecedência.',
        'O plano completo, com os postos, os horários e o material de cada guarnição, está no documento anexo. Dúvidas, com o adjunto de dia.'] },
    { id: 'p2', t: 'Como pedir uma permuta pelo sistema', r: 'A permuta agora é pedida no sistema, e o escalante aprova na mesma tela. O passo a passo, com as telas.', q: 'CB ALMEIDA', d: '27/11/2026', para: 'a 1ª SB',
      anexo: { ic: 'link', nome: 'Abrir o passo a passo', tam: 'Página do sistema' }, end: 'como-pedir-permuta',
      corpo: ['Desde dezembro, a permuta é pedida pelo sistema. Você escolhe o seu serviço, o colega que vai cobrir e envia; o colega confirma, e o escalante aprova.',
        'Enquanto a permuta espera a aprovação, ela aparece como "Aguardando aprovação" na sua escala. Depois de aprovada, a escala já mostra o colega no seu lugar.'] },
    { id: 'p3', t: 'Resultado do TAF do 2º semestre', r: 'A lista de quem fez o teste e a nova data para quem não pôde comparecer.', q: '1º SGT FALCÃO', d: '24/11/2026', para: 'todo o 2º GB',
      anexo: { ic: 'doc', nome: 'Resultado do TAF 2026-2.pdf', tam: 'PDF, 340 KB' }, end: 'taf-2026-2',
      corpo: ['O resultado do Teste de Aptidão Física do 2º semestre está no documento anexo.', 'Quem não pôde comparecer faz o teste na nova data, quarta, 9 de dezembro, às 7h, no quartel.'] } ];

  // as unidades do mapa: no sistema, cada ponto vem do endereço do cadastro da unidade; aqui, endereços e posições de exemplo
  var UNIDADES = [
    { id: 'sb1', n: '1ª SB', s: 'Sede do 2º GB', end: 'Av. Exemplo, 1000, Bairro Exemplo', x: 45, y: 57, gb: 2, sua: true },
    { id: 'sb2', n: '2ª SB', s: '2º GB', end: 'Rua Modelo, 250, Bairro Modelo', x: 60, y: 35, gb: 2 },
    { id: 'sb3', n: '3ª SB Destacada do Litoral Norte', s: '2º GB', end: 'Av. Beira-Mar Exemplo, 40, Praia Exemplo', x: 71, y: 13, gb: 2 },
    { id: 'gb4a', n: '4º GB / 1ª SB', s: '4º GB', end: 'Rua Exemplo, 77, Centro Exemplo', x: 25, y: 78, gb: 4 },
    { id: 'gb4b', n: '4º GB / 2ª SB', s: '4º GB', end: 'Av. Modelo, 500, Vila Modelo', x: 13, y: 40, gb: 4 } ];

  var AGORA = { sem: 'ter', d: 1, serv: 'Pronto', cor: COR.pronto, h: '19h às 7h', onde: 'ABT, motorista', agora: true };   // F: o serviço em andamento, com a placa acesa
  var MISSOES_E = {
    escalante: [{ t: 'Preencher as vagas vazias de dezembro', b: 93, p: '41/44' }, { t: 'Aprovar a permuta nº 13', p: '0/1' }, { t: 'Conferir o EPI da guarnição de ABT', p: '0/1', de: 'Cadastrada pelo 1º SGT FALCÃO, até sexta, 4' }, { t: 'Ler a instrução de salvamento aquático', p: '0/1' }],
    militar: [{ t: 'Ler a instrução de salvamento aquático', p: '0/1' }, { t: 'Levar o EPI para a inspeção de sexta', p: '0/1', de: 'Cadastrada pelo 1º SGT FALCÃO, até sexta, 4' }, { t: 'Atualizar o telefone na ficha', p: '0/1' }] };
  var CUMPRIDA_E = { escalante: 'Publicar a escala de dezembro', militar: 'Conferir a sua escala de dezembro' };
  var CARIMBO = '<circle cx="24" cy="24" r="20.5" stroke-dasharray="58 3 34 2 26 4"/><circle class="fino" cx="24" cy="24" r="15.5"/><path d="M15.5 24.5l6 6 11.5-13"/>';
  function carimbo(cls) { return '<svg class="' + cls + '" viewBox="0 0 48 48" aria-hidden="true">' + CARIMBO + '</svg>'; }
  function calmo() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  // o som e a vibração: desligados de início; no sistema, a pessoa liga nas preferências
  var SOM = { ligado: false, ctx: null };
  var VIBRA = { clique: 8, carimbo: 22, encaixe: 14, recusa: [28, 40, 28] };
  function tocar(tipo) {
    if (!SOM.ligado) return;
    try { if (VIBRA[tipo] && navigator.vibrate) navigator.vibrate(VIBRA[tipo]); } catch (x) {}
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      var c = SOM.ctx || (SOM.ctx = new AC()); if (c.state === 'suspended') c.resume();
      var t = c.currentTime;
      var nota = function (forma, f0, f1, dur, vol, apos) {
        var o = c.createOscillator(), g = c.createGain(), i = t + (apos || 0);
        o.type = forma; o.frequency.setValueAtTime(f0, i); o.frequency.exponentialRampToValueAtTime(f1, i + dur);
        g.gain.setValueAtTime(vol, i); g.gain.exponentialRampToValueAtTime(.0001, i + dur);
        o.connect(g); g.connect(c.destination); o.start(i); o.stop(i + dur + .02);
      };
      var chiado = function (dur, vol, corte, apos) {
        var n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
        for (var k = 0; k < n; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / n);
        var f = c.createBufferSource(), fi = c.createBiquadFilter(), g = c.createGain(); f.buffer = buf; fi.type = 'lowpass'; fi.frequency.value = corte; g.gain.value = vol;
        f.connect(fi); fi.connect(g); g.connect(c.destination); f.start(t + (apos || 0));
      };
      if (tipo === 'clique') nota('square', 240, 120, .04, .04);
      else if (tipo === 'carimbo') { nota('sine', 150, 46, .18, .5, .22); chiado(.08, .3, 900, .22); }
      else if (tipo === 'encaixe') { nota('triangle', 540, 530, .035, .12); nota('triangle', 900, 890, .06, .14, .05); }
      else if (tipo === 'recusa') nota('sawtooth', 130, 85, .18, .1);
      else if (tipo === 'entrar') nota('sine', 160, 420, .38, .07);
      else if (tipo === 'voltar') nota('sine', 420, 160, .3, .07);
    } catch (x) {}
  }
  function chaveSom() { return '<button type="button" class="f-chave" role="switch" aria-checked="' + SOM.ligado + '" data-som><span class="trilho" aria-hidden="true"><i></i></span>Som e vibração</button>'; }
  function alternarSom() { SOM.ligado = !SOM.ligado; document.querySelectorAll('[data-som]').forEach(function (b) { b.setAttribute('aria-checked', String(SOM.ligado)); }); tocar('encaixe'); }

  // as peças da mangueira, desenhadas uma vez só: a junta de engate rápido, o esguicho regulável e a alavanca dele
  function pecasDaMangueira() {
    if (document.getElementById('f-pecas')) return;
    var alu = function (id, a) { return '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' + a.map(function (p) { return '<stop offset="' + p[0] + '" stop-color="' + p[1] + '"/>'; }).join('') + '</linearGradient>'; };
    var d = document.createElement('div');
    d.innerHTML = '<svg id="f-pecas" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
      alu('f-alu', [[0, '#545c65'], [.1, '#aab2ba'], [.24, '#f3f5f7'], [.4, '#c3c9cf'], [.62, '#8c959e'], [.84, '#565e67'], [1, '#2b3035']]) +
      alu('f-alu2', [[0, '#3f464e'], [.3, '#b9c0c7'], [.6, '#7d8690'], [1, '#30363c']]) +
      alu('f-verm', [[0, '#5a0e0a'], [.22, '#e2493b'], [.5, '#b3261e'], [1, '#5e100c']]) +
      alu('f-borr', [[0, '#08090a'], [.22, '#41464d'], [.5, '#1c1f22'], [1, '#060708']]) +
      '<linearGradient id="f-jato" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f4fbff" stop-opacity=".95"/><stop offset=".5" stop-color="#cfe9fb" stop-opacity=".45"/><stop offset="1" stop-color="#cfe9fb" stop-opacity="0"/></linearGradient>' +
      // a junta de engate rápido (de lado): as garras, a borracha de vedação, o anel e a espiga com a abraçadeira
      '<symbol id="f-junta" viewBox="0 0 60 64">' +
        '<rect x="36" y="7" width="24" height="50" rx="2" fill="url(#f-alu)"/>' +
        '<path d="M42 7v50M48 7v50M54 7v50" stroke="#4a5159" stroke-width="1.6"/><path d="M43.4 7v50M49.4 7v50M55.4 7v50" stroke="#fff" stroke-opacity=".35" stroke-width=".8"/>' +
        '<rect x="7" y="2" width="31" height="60" rx="3.5" fill="url(#f-alu)"/>' +
        '<path d="M22 2v60" stroke="#3d444b" stroke-width="2"/><path d="M23.5 2v60" stroke="#fff" stroke-opacity=".4"/>' +
        '<rect x="3" y="14" width="6" height="36" fill="#141618"/>' +
        '<path d="M0 4.5Q0 1 3.5 1H12v13H5.5L0 9z" fill="url(#f-alu2)"/><path d="M0 59.5Q0 63 3.5 63H12V50H5.5L0 55z" fill="url(#f-alu2)"/>' +
      '</symbol>' +
      // o esguicho regulável: o giratório, o corpo com a lupa gravada, o anel vermelho, o protetor de borracha e a ponta
      '<symbol id="f-esguicho" viewBox="0 0 140 64">' +
        '<rect x="0" y="6" width="17" height="52" rx="2" fill="url(#f-alu)"/>' +
        '<path d="M3 6v52M6 6v52M9 6v52M12 6v52M15 6v52" stroke="#2b3035" stroke-opacity=".45" stroke-width=".9"/>' +
        '<path d="M17 10L74 14V50L17 54Z" fill="url(#f-alu)"/>' +
        '<circle cx="42" cy="30.5" r="6.2" fill="none" stroke="#3a4148" stroke-width="2.2"/><path d="M46.6 35.2l5 5" stroke="#3a4148" stroke-width="2.6" stroke-linecap="round"/>' +
        '<rect x="60" y="13" width="15" height="38" fill="url(#f-verm)"/>' +
        '<rect x="74" y="4" width="54" height="56" rx="9" fill="url(#f-borr)"/>' +
        '<path d="M80 7v50M86 6v52M92 6v52M98 6v52M104 6v52M110 6v52M116 6v52M122 7v50" stroke="#fff" stroke-opacity=".11" stroke-width="2.4"/>' +
        '<rect x="127" y="16" width="9" height="32" rx="3" fill="url(#f-alu)"/><ellipse cx="136" cy="32" rx="2" ry="9" fill="#202428"/>' +
      '</symbol>' +
      '<symbol id="f-alavanca" viewBox="0 0 140 64" overflow="visible"><path d="M30.5 15.5L38.6 2.6Q40.2 0 43.4 0H90Q94 0 94 4V8.5H87.5V6.2H45L36.6 19Z" fill="url(#f-verm)"/><circle cx="34" cy="14" r="5" fill="url(#f-alu2)" stroke="#2b3035" stroke-width=".8"/></symbol>' +
      '</defs></svg>';
    document.body.appendChild(d.firstChild);
  }
  function pecaSVG(id, cls) { return '<svg class="' + cls + '" aria-hidden="true" focusable="false"><use href="#' + id + '"/></svg>'; }
  function esguichoSVG() { return '<svg class="esg" viewBox="0 0 140 64" aria-hidden="true" focusable="false"><use href="#f-esguicho"/><use class="alav" href="#f-alavanca"/></svg>'; }
  var JATO = '<svg class="jato" viewBox="0 0 160 64" preserveAspectRatio="none" aria-hidden="true"><path d="M0 26L160 0V64L0 38Z" fill="url(#f-jato)"/><g fill="#e8f6ff"><circle cx="58" cy="17" r="1.6"/><circle cx="92" cy="49" r="2"/><circle cx="120" cy="12" r="1.4"/><circle cx="134" cy="44" r="2.2"/><circle cx="76" cy="40" r="1.2"/></g></svg>';

  // a busca da F é a própria mangueira: a junta à esquerda, a lona onde se digita, e o esguicho, que é o botão de buscar
  var BUSCA = 'mangueira';
  function buscaMangueira() {
    return '<form class="f-busca" role="search" data-busca-m><span class="lona"><svg class="ic" aria-hidden="true"><use href="#t-busca"/></svg>' +
      '<input type="search" name="q" placeholder="Buscar militar, escala, documento ou sistema" aria-label="Buscar militar, escala, documento ou sistema" autocomplete="off">' +
      '<span class="impresso" aria-hidden="true">CBMPE&#8195;38 mm</span></span>' +
      '<button type="submit" class="bocal" aria-label="Buscar" title="Buscar (Enter)">' + esguichoSVG() + JATO + '</button>' + pecaSVG('f-junta', 'jt') + '</form>' +
      '<p class="f-busca-msg" role="status"></p>';
  }
  function dispararBusca(raiz, f) {   // a água corre pela lona, a alavanca abre e o esguicho solta o jato
    var q = f.q.value.trim(), msg = f.parentNode.querySelector('.f-busca-msg');
    f.classList.remove('jorra'); void f.offsetWidth; f.classList.add('jorra'); tocar('encaixe');
    clearTimeout(f._t); f._t = setTimeout(function () { f.classList.remove('jorra'); }, 1300);
    if (msg) msg.textContent = q ? 'No sistema, aqui abririam os resultados de "' + q + '".' : 'Digite o que procura: um militar, uma escala, um documento ou um sistema.';
  }

  // a carga ao entrar no módulo: duas versões para escolher
  var CARGA = 'mangueira';
  function cargaHTML(tipo) {
    return tipo === 'faixa' ? '<span class="f-faixa" aria-hidden="true"><i></i></span>'
      : '<span class="f-mang" aria-hidden="true">' + pecaSVG('f-junta', 'jt') + '<span class="chata"><i class="cheia"></i></span>' + esguichoSVG() + JATO + '</span>';
  }

  function iconeLink(l) { return l.img ? '<img class="img" src="' + l.img + '" alt="">' : l.ini ? '<span class="ini" style="--c:' + l.cor + '">' + l.ini + '</span>' : ic(l.ic); }
  function tamanhos(perfil, uso) {   // ordena pelos acessos: o primeiro fica grande (2×2), os dois seguintes, largos (2×1)
    var esc = perfil === 'escalante', base = MODULOS.todos.concat(esc ? MODULOS.funcao : []);
    var lista = base.map(function (m, i) { return { m: m, i: i, u: uso[m.id] || 0, tag: MODULOS.funcao.indexOf(m) >= 0 ? 'Sua função' : '' }; });
    lista.sort(function (a, b) { return b.u - a.u || a.i - b.i; });
    lista.forEach(function (x, k) { x.cls = k === 0 ? 'g2 a2' : k < 3 ? 'g2' : ''; });
    return lista.concat(MODULOS.lab.map(function (m, i) { return { m: m, u: 0, cls: 'lab' + (i === 0 ? ' g2' : ''), lab: true }; }));
  }
  function propostaE(perfil, est, F) {
    var esc = perfil === 'escalante', uso = est.uso[perfil];
    var mosaico = tamanhos(perfil, uso).map(function (x) {
      var m = x.m, nome = NOME_E[m.id] ? NOME_E[m.id][0] : m.nome, sit = NOME_E[m.id] ? NOME_E[m.id][1] : m.sit, a = ARTE_E[m.id], est2 = a ? ' style="--foto:' + FOTOD[a[0]] + ';--pos:' + a[1] + '"' : '';
      return '<a class="d-tile ' + x.cls + (a || x.lab ? '' : ' sem-foto') + '" href="#tela" data-mod="' + m.id + '"' + est2 + (x.lab ? '' : ' title="' + x.u + ' acessos seus nos últimos 30 dias"') + '><span class="arte">' + ic(m.id) +
        (a || x.lab ? '' : '<svg class="marca-dagua" aria-hidden="true"><use href="#t-' + m.id + '"/></svg>') + (x.tag ? '<span class="tag">' + x.tag + '</span>' : '') + '<b>' + nome + '</b><small>' + sit + '</small></span>' + (m.n ? '<span class="n">' + m.n + '</span>' : '') + '</a>'; }).join('');
    var todas = F ? est.missoes[perfil] : MISSOES_E[perfil], missoes = todas.filter(function (x) { return !x.feita; }), cumprida = CUMPRIDA_E[perfil];
    var linha = function (x) { return '<span class="selo" aria-hidden="true"></span><b>' + x.t + '</b><span class="pt">' + x.p + '</span>' + (x.b ? '<span class="barra"><i style="width:' + x.b + '%"></i></span>' : '') + (x.de ? '<small class="de">' + x.de + '</small>' : ''); };
    var blocoMissoes = !F
      ? missoes.map(function (x) { return '<div class="d-missao">' + linha(x) + '</div>'; }).join('') + '<p class="e-cumpridas"><span class="selo" aria-hidden="true"></span>Cumprida nesta semana: ' + cumprida + '</p>'
      : (missoes.length ? missoes.map(function (x) { return '<button type="button" class="d-missao f-missao" data-missao="' + todas.indexOf(x) + '" title="Marcar como cumprida">' + linha(x) + '</button>'; }).join('')
          : '<div class="f-em-dia' + (est.ultima ? ' agora' : '') + '"><span class="ti-refl" aria-hidden="true"></span><b>Tudo em dia</b><small>Nenhuma missão pendente</small></div>') +
        '<div class="f-cumpridas"><h3>Cumpridas nesta semana</h3><ul>' + todas.filter(function (x) { return x.feita; }).sort(function (m, n) { return n.feita - m.feita; }).map(function (x) { return '<li' + (x === est.ultima ? ' class="nova"' : '') + '>' + carimbo('f-carimbinho') + x.t + '</li>'; }).join('') +
          '<li>' + carimbo('f-carimbinho') + cumprida + '</li></ul></div><span class="f-voz" role="status"></span>';
    var nums = esc ? [['3', 'vagas vazias em dezembro', true], ['24', 'de serviço hoje'], ['1', 'permuta aguardando', true], ['18/24', 'leram a instrução']] : [['6', 'serviços seus em dezembro'], ['72 h', 'escaladas para você'], ['1', 'instrução para ler', true], ['0', 'permutas pendentes']];
    var slots = est.links.map(function (l, i) { return '<button type="button" class="d-slot" data-link="' + i + '">' + iconeLink(l) + '<span class="nome">' + l.nome + '</span>' + (est.editando ? '<span class="tira" data-tira="' + i + '" aria-label="Tirar ' + l.nome + '">×</span>' : '') + '</button>'; }).join('') +
      '<button type="button" class="d-slot vazio" data-novo>' + ic('mais') + '<span class="nome">Adicionar</span></button>';
    var pubs = PUBS.map(function (p, i) {
      return '<button type="button" class="e-pub' + (i === 0 ? ' destaque' : '') + '" data-pub="' + p.id + '">' + (i === 0 ? '<span class="img" style="--foto:' + FOTOD[p.foto] + ';--pos:' + p.pos + '"></span>' : '') +
        (p.nova ? '<span class="nova">Nova</span>' : '') + '<b>' + p.t + '</b><small class="r">' + p.r + '</small><small class="q">' + p.q + ', ' + p.d.slice(0, -5) + '<span class="e-anexo">' + ic(p.anexo.ic === 'doc' ? 'anexo' : 'link') + (p.anexo.ic === 'doc' ? 'Documento' : 'Link') + '</span></small></button>'; }).join('');
    return topo(true) +
      '<section class="e-hero" aria-label="Boas-vindas"><div class="e-saud"><h1>Boa noite, CB ALMEIDA</h1><p class="data">Terça-feira, 1 de dezembro de 2026 · 1ª SB</p></div>' +
        '<div class="e-procura">' + (F && BUSCA === 'mangueira' ? buscaMangueira() : '<div class="d-busca" role="search">' + ic('busca') + '<span>Buscar militar, escala, documento ou sistema</span><kbd>Ctrl K</kbd></div>') +
          '<div class="e-recentes"><span>' + ic('relogio') + 'Últimas pesquisas</span><a href="#tela">Telefone do 1º SGT FALCÃO</a><a href="#tela">Escala de dezembro</a><a href="#tela">SEI</a><a href="#tela">ABT-014</a></div></div>' +
        '<aside class="a-avisos" aria-label="Avisos"><header><h2>Avisos</h2><span class="n">' + AVISOS.length + '</span>' + (esc ? '<a href="#tela">Novo aviso</a>' : '') + '</header>' +
          AVISOS.map(function (a) { return '<div class="a-aviso' + (a.fixo ? ' fixo' : '') + '"><b>' + a.t + '</b><p>' + a.p + '</p><small>' + a.q + '</small></div>'; }).join('') + '</aside></section>' +
      '<section class="e-faixa" aria-labelledby="es"><header class="e-cab"><h2 id="es">Seus próximos serviços</h2><span class="fio"></span><a class="acao" href="#tela">Ver a minha escala</a></header>' +
        '<ol class="e-servicos">' + (F ? [AGORA].concat(PROXIMOS) : PROXIMOS).map(servico).join('') + '</ol></section>' +
      '<nav class="e-links' + (est.editando ? ' editando' : '') + '" aria-labelledby="el"><header class="e-cab"><h2 id="el">Links úteis</h2><small>Seus atalhos para outros sistemas</small><span class="fio"></span>' +
          '<button type="button" class="e-seta" data-seta="-1" aria-label="Links anteriores">' + ic('seta-e') + '</button><button type="button" class="e-seta" data-seta="1" aria-label="Mais links">' + ic('seta-d') + '</button>' +
          '<button type="button" class="editar" data-editar aria-pressed="' + !!est.editando + '">' + (est.editando ? 'Concluir' : 'Editar') + '</button></header>' +
        '<div class="e-trilho">' + slots + '</div></nav>' +
      '<div class="d-corpo e-corpo"><section class="d-secao" aria-labelledby="em"><header><h2 id="em">Módulos</h2><small>O tamanho acompanha o quanto você usa cada um</small></header><div class="d-mosaico e-mosaico">' + mosaico + '</div>' +
          '<section class="d-hud e-vista" aria-labelledby="eg"><h2 id="eg">' + (esc ? 'Gestão à vista' : 'Você, em dezembro') + '</h2><div class="d-nums">' + nums.map(function (n) { return '<div class="' + (n[2] ? 'atencao' : '') + '"><b>' + n[0] + '</b><small>' + n[1] + '</small></div>'; }).join('') + '</div></section></section>' +
        '<aside class="d-lado"><section class="d-hud" aria-labelledby="emi"><h2 id="emi" class="e-hud-t">Missões pendentes' + (missoes.length ? '<span class="n' + (F && est.ultima ? ' pop' : '') + '">' + missoes.length + '</span>' : '') + (esc ? '<a class="acao" href="#tela">Nova missão</a>' : '') + '</h2>' +
            blocoMissoes + '</section>' +
          '<section class="d-hud e-pubs" aria-labelledby="ep"><h2 id="ep" class="e-hud-t">Publicações' + (esc ? '<a class="acao" href="#tela">Publicar</a>' : '') + '</h2>' + pubs + '<a class="e-ver-todas" href="#tela">Ver todas as publicações</a></section></aside></div>' +
      '<footer class="e-rodape"><div class="ti-refl fino" aria-hidden="true"></div><div class="e-rod-grade">' +
          '<div class="e-ident"><img src="../img/brasao-cbmpe.png" alt=""><div><b>Sistema de Gestão - 2º GB</b><small>1ª SB, 2º GB, Corpo de Bombeiros Militar de Pernambuco</small><address>Av. Exemplo, 1000, Bairro Exemplo<br>Recife, PE, 50000-000</address><button type="button" class="mapa" data-mapa>' + ic('mapa') + 'Ver no mapa</button></div></div>' +
          '<section class="e-emerg" aria-labelledby="ee"><h2 id="ee">Telefones de emergência</h2><ul><li><b>193</b>Bombeiros</li><li><b>192</b>SAMU</li><li><b>190</b>Polícia Militar</li><li><b>199</b>Defesa Civil</li></ul></section>' +
          '<section class="e-sis" aria-labelledby="ez"><h2 id="ez">O sistema</h2><p><span class="b-led"></span>Tudo funcionando</p><p>Versão 6.98, de 1/12/2026</p>' + (F ? '<p>' + chaveSom() + '</p>' : '') + '<nav aria-label="Sobre o sistema"><a href="#tela">O que há de novo</a><a href="#tela">Ajuda</a><a href="#tela">Laboratório</a></nav></section></div>' +
        '<p class="e-rod-fim"><span>Você entrou como CB ALMEIDA, ' + (esc ? 'escalante da 1ª SB' : 'da 1ª SB') + '.</span><a href="#tela">Sair</a></p></footer>';
  }
  function setas(raiz) {   // as setas do carrossel só aparecem quando há links fora da vista
    var tr = raiz.querySelector('.e-trilho'); if (!tr) return;
    var sobra = tr.scrollWidth > tr.clientWidth + 2;
    raiz.querySelectorAll('[data-seta]').forEach(function (b) { b.hidden = !sobra; });
  }
  function crescer(raiz, idSubiu) {   // redesenha e anima cada quadro do lugar antigo para o novo; o que foi usado ganha um "+1"
    var antes = {};
    raiz.querySelectorAll('.e-mosaico [data-mod]').forEach(function (el) { antes[el.dataset.mod] = el.getBoundingClientRect(); });
    raiz._redesenhar();
    var calmo = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    raiz.querySelectorAll('.e-mosaico [data-mod]').forEach(function (el) {
      var a = antes[el.dataset.mod], d = el.getBoundingClientRect();
      if (a && !calmo && el.animate && (a.left !== d.left || a.top !== d.top || a.width !== d.width || a.height !== d.height))
        el.animate([{ transformOrigin: '0 0', transform: 'translate(' + (a.left - d.left) + 'px,' + (a.top - d.top) + 'px) scale(' + (a.width / d.width) + ',' + (a.height / d.height) + ')' }, { transformOrigin: '0 0', transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
      if (el.dataset.mod === idSubiu) { var s = document.createElement('span'); s.className = 'e-mais1'; s.textContent = '+1'; s.setAttribute('aria-hidden', 'true'); el.appendChild(s); }
    });
  }
  function sobrepor(raiz, ov) {   // põe o painel na parte visível da tela, sem passar do fim dela
    var b = raiz.getBoundingClientRect(), vis = Math.max(0, -b.top), alto = Math.min(window.innerHeight, raiz.clientHeight);
    raiz.appendChild(ov); ov.style.height = raiz.scrollHeight + 'px';
    var pn = ov.querySelector('.e-folha');
    pn.style.maxHeight = (alto - 32) + 'px';
    var topo = raiz.scrollTop + (raiz.clientHeight > window.innerHeight ? vis : 0) + 16;
    pn.style.top = Math.max(16, Math.min(topo, raiz.scrollHeight - pn.offsetHeight - 16)) + 'px';
    pn.focus({ preventScroll: true });
    if (pn.scrollIntoView) pn.scrollIntoView({ block: 'nearest' });
  }
  function abrirPub(raiz, id) {   // a publicação abre grande, por cima da tela inicial, e tem endereço próprio para mandar a alguém
    var p = PUBS.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    var ov = document.createElement('div'); ov.className = 'e-leitor';
    ov.innerHTML = '<article class="e-folha' + (p.foto ? '' : ' sem-capa') + '" role="dialog" aria-modal="true" aria-labelledby="lt-' + p.id + '" tabindex="-1">' +
      '<header class="capa"' + (p.foto ? ' style="--foto:' + FOTOD[p.foto] + ';--pos:' + p.pos + '"' : '') + '><button type="button" class="fechar" data-fecha-leitor aria-label="Fechar">×</button></header>' +
      '<div class="txt"><p class="meta">Publicação de ' + p.q + ', em ' + p.d + ', para ' + p.para + '</p><h2 id="lt-' + p.id + '">' + p.t + '</h2>' +
        '<div class="e-texto">' + p.corpo.map(function (x) { return '<p>' + x + '</p>'; }).join('') + '</div>' +
        '<a class="e-anexo-g" href="#tela">' + ic(p.anexo.ic) + '<span><b>' + p.anexo.nome + '</b><small>' + p.anexo.tam + '</small></span><span class="abrir">Abrir</span></a>' +
        '<div class="pe"><span class="endereco">sistema-2gb/publicacoes/' + p.end + '</span><button type="button" class="sec" data-copia-end>Copiar o endereço</button><span class="copiou" role="status"></span><button type="button" data-fecha-leitor>Voltar à tela inicial</button></div></div></article>';
    sobrepor(raiz, ov);
  }
  function abrirMapa(raiz) {   // "Ver no mapa" abre a unidade da pessoa e as demais; escolher um ponto ou uma linha mostra o endereço
    var carta = '<svg viewBox="0 0 1000 640" preserveAspectRatio="none" aria-hidden="true">' +
      '<path class="mar" d="M800 0C778 120 842 205 812 300C790 384 852 470 822 640H1000V0Z"/>' +
      '<path class="rio" d="M0 430C150 405 250 475 390 446C520 420 610 478 814 404"/>' +
      '<path class="via g" d="M430 640C442 486 522 360 562 240C592 150 662 82 702 0"/><path class="via g" d="M0 246C200 268 382 300 582 330L806 348"/>' +
      '<path class="via" d="M120 0C150 150 110 300 180 430S260 560 240 640"/><path class="via" d="M0 560C180 520 330 560 470 520S700 540 820 500"/><path class="via" d="M300 0C330 120 420 170 560 240"/><path class="via" d="M562 240C640 250 720 220 808 232"/><path class="via" d="M180 430C280 380 380 400 470 370"/><path class="via" d="M640 0C650 60 690 110 800 120"/>' +
      '</svg>';
    var pinos = UNIDADES.map(function (u, i) { return '<button type="button" class="e-pino' + (u.sua ? ' sua' : '') + '" data-uni="' + u.id + '" data-gb="' + u.gb + '" style="left:' + u.x + '%;top:' + u.y + '%;--i:' + i + '" aria-pressed="' + !!u.sua + '" aria-label="' + u.n + (u.sua ? ', a sua unidade' : '') + '"' + (u.gb === 2 ? '' : ' hidden') + '><i></i><span>' + u.n + '</span></button>'; }).join('');
    var lista = UNIDADES.map(function (u) { return '<li data-gb="' + u.gb + '"' + (u.gb === 2 ? '' : ' hidden') + '><button type="button" data-uni="' + u.id + '" aria-pressed="' + !!u.sua + '"><i aria-hidden="true"></i><b>' + u.n + '</b>' + (u.sua ? '<span class="tag">A sua unidade</span>' : '') + '<small>' + u.s + '</small><small class="end">' + u.end + '</small></button>' +
      '<p class="acoes"><a href="#tela">Abrir a rota</a><a href="#tela">Ver na Árvore hierárquica</a></p></li>'; }).join('');
    var ov = document.createElement('div'); ov.className = 'e-leitor mapa';
    ov.innerHTML = '<article class="e-folha" role="dialog" aria-modal="true" aria-labelledby="mp-t" tabindex="-1">' +
      '<header class="cab"><h2 id="mp-t">As unidades no mapa</h2><div class="e-escopo" role="group" aria-label="Quais unidades aparecem"><button type="button" data-escopo="2" aria-pressed="true">2º GB</button><button type="button" data-escopo="todas" aria-pressed="false">Todas</button></div>' +
        '<button type="button" class="fechar" data-fecha-leitor aria-label="Fechar">×</button></header>' +
      '<div class="e-mapa-corpo"><div class="e-carta">' + carta + '<span class="norte" aria-hidden="true">N</span>' + pinos + '</div><ul class="e-unis">' + lista + '</ul></div>' +
      '<div class="pe"><span class="conta" role="status"></span><button type="button" data-fecha-leitor>Voltar à tela inicial</button></div></article>';
    sobrepor(raiz, ov); contarUnidades(ov);
  }
  function contarUnidades(ov) { var n = ov.querySelectorAll('.e-unis li:not([hidden])').length; ov.querySelector('.conta').textContent = n + ' unidades no mapa'; }
  function escolherUnidade(raiz, id) {
    raiz.querySelectorAll('.e-leitor.mapa [data-uni]').forEach(function (el) { el.setAttribute('aria-pressed', String(el.dataset.uni === id)); });
    var li = raiz.querySelector('.e-unis [data-uni="' + id + '"]'); if (li && li.scrollIntoView) li.scrollIntoView({ block: 'nearest' });
  }
  function escopoMapa(raiz, qual) {
    var ov = raiz.querySelector('.e-leitor.mapa'), todas = qual === 'todas';
    ov.querySelectorAll('[data-escopo]').forEach(function (bt) { bt.setAttribute('aria-pressed', String(bt.dataset.escopo === qual)); });
    ov.querySelectorAll('[data-gb]').forEach(function (el) { el.hidden = !todas && el.dataset.gb !== '2'; });
    var sel = ov.querySelector('.e-pino[aria-pressed="true"]'); if (!sel || sel.hidden) escolherUnidade(raiz, 'sb1');
    contarUnidades(ov);
  }
  function novoLinkE(raiz, est) {   // o novo link: nome, endereço e o ícone (um da galeria ou as iniciais, com a cor)
    var ja = raiz.querySelector('.e-novo'); if (ja) { ja.remove(); return; }
    var sec = raiz.querySelector('.e-links'), r = sec.getBoundingClientRect(), b = raiz.getBoundingClientRect();
    var esc = { modo: 'galeria', ic: 'jornal', cor: CORES_INI[0] };
    var f = document.createElement('form'); f.className = 'e-novo'; f.setAttribute('aria-label', 'Novo link');
    f.innerHTML = '<div class="topo-f"><b>Novo link</b><span class="previa" aria-hidden="true"></span></div>' +
      '<label>Nome<input name="nome" placeholder="Ex.: Diário Oficial" required></label>' +
      '<label>Endereço<input name="url" placeholder="https://…"></label>' +
      '<div class="rotulo">Ícone</div><div class="modo" role="group" aria-label="Tipo de ícone"><button type="button" data-modo="galeria" aria-pressed="true">Da galeria</button><button type="button" data-modo="iniciais" aria-pressed="false">Iniciais</button><button type="button" data-modo="imagem" aria-pressed="false">Enviar imagem</button></div>' +
      '<div class="e-galeria" role="group" aria-label="Galeria de ícones">' + GALERIA.map(function (g) { return '<button type="button" data-g="' + g + '" aria-pressed="' + (g === esc.ic) + '" aria-label="' + g + '">' + ic(g) + '</button>'; }).join('') + '</div>' +
      '<div class="e-cores" role="group" aria-label="Cor das iniciais" hidden>' + CORES_INI.map(function (c, i) { return '<button type="button" data-cor="' + c + '" style="--c:' + c + '" aria-pressed="' + (i === 0) + '" aria-label="Cor ' + (i + 1) + '"></button>'; }).join('') + '</div>' +
      '<div class="e-upa" hidden><label class="e-arquivo"><input type="file" accept="image/png" data-arquivo>' + ic('mais') + '<span>Escolher um PNG</span></label><small>Quadrado, de 32 a 256 px, até 100 KB. O sistema ajusta ao tamanho do ícone.</small><small class="erro" role="alert"></small></div>' +
      '<div class="pe"><button type="button" class="sec" data-cancela>Cancelar</button><button type="submit">Pôr nos links</button></div>';
    var w = Math.min(340, raiz.clientWidth - 16);
    f.style.width = w + 'px';
    f.style.left = Math.max(8, Math.min(r.right - b.left - w - 12, raiz.clientWidth - w - 8)) + 'px';
    f.style.top = (r.bottom - b.top + raiz.scrollTop + 8) + 'px';
    raiz.appendChild(f);
    function iniciais() { var n = f.nome.value.trim().split(/\s+/).filter(function (x) { return x.length > 2 || /^[A-ZÀ-Ú]/.test(x); }); return ((n[0] || '?')[0] + (n[1] ? n[1][0] : (n[0] || '')[1] || '')).toUpperCase(); }
    function previa() {
      f.querySelector('.previa').innerHTML = esc.modo === 'iniciais' ? '<span class="ini" style="--c:' + esc.cor + '">' + iniciais() + '</span>' : esc.modo === 'imagem' ? (esc.img ? '<img src="' + esc.img + '" alt="">' : ic('mais')) : ic(esc.ic);
      f.querySelector('.e-galeria').hidden = esc.modo !== 'galeria'; f.querySelector('.e-cores').hidden = esc.modo !== 'iniciais'; f.querySelector('.e-upa').hidden = esc.modo !== 'imagem';
    }
    f.addEventListener('click', function (ev) {
      var m = ev.target.closest('[data-modo]'), g = ev.target.closest('[data-g]'), c = ev.target.closest('[data-cor]');
      if (m) { esc.modo = m.dataset.modo; f.querySelectorAll('[data-modo]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === m)); }); }
      if (g) { esc.ic = g.dataset.g; f.querySelectorAll('[data-g]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === g)); }); }
      if (c) { esc.cor = c.dataset.cor; f.querySelectorAll('[data-cor]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === c)); }); }
      if (ev.target.closest('[data-cancela]')) { f.remove(); return; }
      previa();
    });
    f.nome.addEventListener('input', previa);
    f.querySelector('[data-arquivo]').addEventListener('change', function (ev) {   // confere o PNG antes de aceitar
      var arq = ev.target.files[0], erro = f.querySelector('.e-upa .erro'); erro.textContent = ''; if (!arq) return;
      if (arq.type !== 'image/png') { erro.textContent = 'O arquivo precisa ser PNG.'; return; }
      if (arq.size > 100 * 1024) { erro.textContent = 'A imagem tem ' + Math.round(arq.size / 1024) + ' KB; o limite é 100 KB.'; return; }
      var rd = new FileReader(); rd.onload = function () { var im = new Image(); im.onload = function () {
        if (im.width < 32 || im.width > 256 || Math.abs(im.width - im.height) > 2) { erro.textContent = 'A imagem tem ' + im.width + '×' + im.height + ' px; ela precisa ser quadrada, de 32 a 256 px.'; return; }
        esc.img = rd.result; f.querySelector('.e-arquivo span').textContent = arq.name; previa(); }; im.src = rd.result; }; rd.readAsDataURL(arq);
    });
    f.addEventListener('submit', function (ev) {
      ev.preventDefault(); var n = f.nome.value.trim(); if (!n) return;
      if (esc.modo === 'imagem' && !esc.img) { f.querySelector('.e-upa .erro').textContent = 'Escolha um PNG, ou use a galeria ou as iniciais.'; return; }
      est.links.push(esc.modo === 'iniciais' ? { nome: n, ini: iniciais(), cor: esc.cor } : esc.modo === 'imagem' ? { nome: n, img: esc.img } : { nome: n, ic: esc.ic });
      f.remove(); raiz._redesenhar();
      var tr = raiz.querySelector('.e-trilho'); if (tr) tr.scrollLeft = tr.scrollWidth;
    });
    previa(); f.nome.focus();
  }

  function ehE(raiz) { return raiz._prop === 'e' || raiz._prop === 'f'; }
  function area(raiz) {   // na E e na F, a entrada ocupa só a parte da tela que a pessoa está vendo
    if (!ehE(raiz) || raiz.clientHeight <= window.innerHeight) return { top: raiz.scrollTop, alto: raiz.clientHeight };
    var b = raiz.getBoundingClientRect(), de = Math.max(0, -b.top), ate = Math.min(raiz.clientHeight, window.innerHeight - b.top), alto = Math.max(360, ate - de);
    return { top: Math.min(de, raiz.clientHeight - alto), alto: alto };
  }
  function entrar(raiz, tile) {   // o quadro cresce até a tela inteira e mostra o "carregando", como ao entrar numa fase
    var r = tile.getBoundingClientRect(), b = raiz.getBoundingClientRect(), nome = tile.querySelector('b').textContent, a = area(raiz), F = raiz._prop === 'f';
    var e = document.createElement('div'); e.dataset.mod = tile.dataset.mod;
    e.className = 'd-entrar' + (tile.classList.contains('sem-foto') || tile.classList.contains('lab') ? ' sem-foto' : '');
    e.style.cssText = tile.getAttribute('style') || '';
    e.style.left = (r.left - b.left) + 'px'; e.style.top = (r.top - b.top + raiz.scrollTop) + 'px'; e.style.width = r.width + 'px'; e.style.height = r.height + 'px';
    e.innerHTML = (ehE(raiz) && e.classList.contains('sem-foto') ? '<svg class="e-marca" aria-hidden="true"><use href="#t-' + tile.dataset.mod + '"/></svg>' : '') + '<div class="miolo"><small>Entrando em</small><b>' + nome + '</b>' +
      (F ? cargaHTML(CARGA) : '<span class="d-carga"><i></i></span>') + '<button type="button" class="voltar-fase" data-voltar-fase>Voltar à tela inicial</button></div>';
    raiz.appendChild(e); void e.offsetWidth;
    e.style.left = '0px'; e.style.top = a.top + 'px'; e.style.width = raiz.clientWidth + 'px'; e.style.height = a.alto + 'px';
    e.classList.add('cheio'); if (F) tocar('entrar');
    var b2 = e.querySelector('[data-voltar-fase]'); setTimeout(function () { if (b2.isConnected && !e.classList.contains('saindo')) b2.focus({ preventScroll: true }); }, 1800);
  }
  function sair(raiz, ov, depois) {   // na F, a tela encolhe de volta para o quadro do módulo: o inverso da entrada
    if (ov.classList.contains('saindo')) return;
    var tile = raiz.querySelector('.d-tile[data-mod="' + ov.dataset.mod + '"]');
    if (raiz._prop !== 'f' || !tile || calmo()) { ov.remove(); depois(); return; }
    var r = tile.getBoundingClientRect(), b = raiz.getBoundingClientRect();
    ov.classList.remove('cheio'); ov.classList.add('saindo'); tocar('voltar');
    ov.style.left = (r.left - b.left) + 'px'; ov.style.top = (r.top - b.top + raiz.scrollTop) + 'px'; ov.style.width = r.width + 'px'; ov.style.height = r.height + 'px';
    setTimeout(function () { ov.remove(); depois(); }, 460);
  }
  function carimbar(raiz, bt) {   // F: a missão cumprida leva o carimbo vermelho, o contador desce e a linha vai para as cumpridas
    if (bt.classList.contains('batida')) return;
    var est = raiz._estF, x = est.missoes[raiz._perfil][+bt.dataset.missao];
    bt.classList.add('batida'); bt.insertAdjacentHTML('beforeend', carimbo('f-carimbo')); tocar('carimbo');
    setTimeout(function () {
      x.feita = Date.now(); est.ultima = x; raiz._redesenhar(); est.ultima = null;
      var voz = raiz.querySelector('.f-voz'); if (voz) voz.textContent = 'Missão cumprida: ' + x.t;
      var prox = raiz.querySelector('.f-missao'); if (prox) prox.focus({ preventScroll: true });
    }, calmo() ? 0 : 820);
  }
  // F: o botão com peso. Afunda ao apertar e solta com uma pequena mola
  var PESO = 'button, a.acao, .d-slot, .d-tile, .e-pub, .e-anexo-g, .e-ver-todas, .e-recentes a';
  var FUNDO = function (el) { return { transform: 'translateY(2px) scale(' + (el.classList.contains('d-tile') ? '.985' : '.96') + ')', filter: 'brightness(.86)' }; };
  function apertar(el) { if (!el.animate || calmo()) return; soltar(el); el._peso = el.animate([FUNDO(el)], { duration: 70, fill: 'forwards', easing: 'ease-out' }); }
  function soltar(el) { if (!el || !el._peso) return; el._peso.cancel(); el._peso = null; var k = FUNDO(el); k.offset = 0; el.animate([k], { duration: 280, easing: 'cubic-bezier(.3,1.7,.5,1)' }); }
  function novoLink(raiz, est, redesenhar) {
    var ja = raiz.querySelector('.d-novo'); if (ja) ja.remove();
    var doca = raiz.querySelector('.d-doca'), r = doca.getBoundingClientRect(), b = raiz.getBoundingClientRect();
    var f = document.createElement('form'); f.className = 'd-novo';
    f.innerHTML = '<b>Novo link</b><input name="nome" placeholder="Nome (ex.: Diário Oficial)" aria-label="Nome do link" required><input name="url" placeholder="Endereço (https://…)" aria-label="Endereço do link"><div class="pe"><button type="button" class="disc" data-cancela>Cancelar</button><button type="submit">Pôr na doca</button></div>';
    f.style.left = Math.min(r.left - b.left + 40, raiz.clientWidth - 280) + 'px'; f.style.top = (r.top - b.top + raiz.scrollTop - 170) + 'px';
    raiz.appendChild(f); f.querySelector('input').focus();
    f.addEventListener('submit', function (ev) { ev.preventDefault(); var n = f.nome.value.trim(); if (!n) return; est.links.push({ id: 'link', nome: n }); f.remove(); redesenhar(); });
    f.querySelector('[data-cancela]').addEventListener('click', function () { f.remove(); });
  }

  function montar(raiz, prop, perfil) {
    pecasDaMangueira();
    raiz.className = 'ti' + (prop === 'f' ? ' f' : '');
    var novoE = function () { return { links: LINKS_E.slice(), editando: false, uso: { escalante: Object.assign({}, USO_E.escalante), militar: Object.assign({}, USO_E.militar) } }; };
    var estF = raiz._estF; if (!estF) { estF = raiz._estF = novoE(); estF.ultima = null; estF.missoes = { escalante: MISSOES_E.escalante.map(function (x) { return Object.assign({}, x); }), militar: MISSOES_E.militar.map(function (x) { return Object.assign({}, x); }) }; }
    var estD = raiz._estD || (raiz._estD = { links: LINKS_INICIAIS.slice(), editando: false });
    var estE = raiz._estE || (raiz._estE = { links: LINKS_E.slice(), editando: false, uso: { escalante: Object.assign({}, USO_E.escalante), militar: Object.assign({}, USO_E.militar) } });
    function desenhar() {
      raiz.innerHTML = prop === 'b' ? propostaB(perfil) : prop === 'c' ? propostaC(perfil) : prop === 'd' ? propostaD(perfil, estD) : prop === 'e' ? propostaE(perfil, estE) : prop === 'f' ? propostaE(perfil, estF, true) : propostaA(perfil);
      setas(raiz);
    }
    raiz._redesenhar = desenhar; raiz._prop = prop; raiz._perfil = perfil;
    desenhar();
    if (raiz.dataset.ouvindo) return;
    raiz.dataset.ouvindo = '1';
    window.addEventListener('resize', function () { setas(raiz); });
    raiz.addEventListener('click', function (e) {
      var t = e.target, E = ehE(raiz), est = raiz._prop === 'f' ? raiz._estF : E ? raiz._estE : raiz._estD;
      if (t.closest('.e-novo')) return;
      var volta = t.closest('[data-voltar-fase]');
      if (volta) { var ov = volta.closest('.d-entrar'), id = ov.dataset.mod; sair(raiz, ov, function () { if (E && est.uso[raiz._perfil][id] != null) { est.uso[raiz._perfil][id]++; crescer(raiz, id); } }); return; }
      if (t.closest('[data-som]')) { alternarSom(); return; }
      var mi = t.closest('[data-missao]'); if (mi) { carimbar(raiz, mi); return; }
      var tile = t.closest('.d-tile'); if (tile) { e.preventDefault(); entrar(raiz, tile); return; }
      if (t.closest('[data-editar]')) { est.editando = !est.editando; raiz._redesenhar(); return; }
      var tira = t.closest('[data-tira]'); if (tira) { est.links.splice(+tira.dataset.tira, 1); raiz._redesenhar(); return; }
      if (t.closest('[data-novo]')) { if (E) novoLinkE(raiz, est); else novoLink(raiz, est, raiz._redesenhar); return; }
      var seta = t.closest('[data-seta]'); if (seta) { raiz.querySelector('.e-trilho').scrollBy({ left: 260 * seta.dataset.seta, behavior: 'smooth' }); return; }
      var pub = t.closest('[data-pub]'); if (pub) { abrirPub(raiz, pub.dataset.pub); return; }
      if (t.closest('[data-mapa]')) { abrirMapa(raiz); return; }
      var uni = t.closest('[data-uni]'); if (uni) { escolherUnidade(raiz, uni.dataset.uni); return; }
      var escp = t.closest('[data-escopo]'); if (escp) { escopoMapa(raiz, escp.dataset.escopo); return; }
      if (t.closest('[data-fecha-leitor]') || t.classList.contains('e-leitor')) { var l = raiz.querySelector('.e-leitor'); if (l) l.remove(); return; }
      var cp = t.closest('[data-copia-end]');
      if (cp) {
        var end = 'https://' + raiz.querySelector('.e-leitor .endereco').textContent, aviso = raiz.querySelector('.e-leitor .copiou');
        var ok = function () { aviso.textContent = 'Endereço copiado'; }, nao = function () { var s = getSelection(), rg = document.createRange(); rg.selectNodeContents(raiz.querySelector('.e-leitor .endereco')); s.removeAllRanges(); s.addRange(rg); aviso.textContent = 'Selecionado: copie com Ctrl C'; };
        try { navigator.clipboard.writeText(end).then(ok, nao); } catch (x) { nao(); }
        return;
      }
      if (t.closest('a[href="#tela"]')) e.preventDefault();
    });
    raiz.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { var x = raiz.querySelector('.d-entrar, .d-novo, .e-novo, .e-leitor'); if (x) { if (x.classList.contains('d-entrar')) sair(raiz, x, function () {}); else x.remove(); } }
      if (raiz._prop === 'f' && (e.key === 'Enter' || e.key === ' ') && !e.repeat) { var k = e.target.closest(PESO); if (k) { apertar(k); raiz._apertado = k; } }
    });
    raiz.addEventListener('keyup', function () { soltar(raiz._apertado); raiz._apertado = null; });
    raiz.addEventListener('pointerdown', function (e) {
      if (raiz._prop !== 'f' || e.button > 0) return;
      var k = e.target.closest(PESO); if (!k || !raiz.contains(k) || k.disabled) return;
      apertar(k); raiz._apertado = k; tocar('clique');
    });
    raiz.addEventListener('submit', function (e) { var f = e.target.closest('[data-busca-m]'); if (!f) return; e.preventDefault(); dispararBusca(raiz, f); });
    ['pointerup', 'pointercancel'].forEach(function (n) { document.addEventListener(n, function () { soltar(raiz._apertado); raiz._apertado = null; }); });
  }
  function amostras(raiz) {   // as duas cargas lado a lado, para escolher
    pecasDaMangueira();
    raiz.className = 'ti f';
    raiz.innerHTML = '<div class="f-amostras"><div><b>Mangueira</b><small>A mangueira chata enche da junta ao esguicho, e o jato sai quando termina.</small>' + cargaHTML('mangueira') + '</div>' +
      '<div><b>Faixa refletiva</b><small>A faixa da farda acende da esquerda para a direita, com um brilho na ponta.</small>' + cargaHTML('faixa') + '</div><button type="button" data-de-novo>Carregar de novo</button></div>';
    var ir = function () { raiz.classList.remove('cheio'); void raiz.offsetWidth; raiz.classList.add('cheio'); };
    raiz.querySelector('[data-de-novo]').addEventListener('click', ir);
    if (window.IntersectionObserver) { var io = new IntersectionObserver(function (v) { if (v[0].isIntersecting) { ir(); io.disconnect(); } }, { threshold: .6 }); io.observe(raiz); } else ir();
  }

  function encaixe(raiz) {   // o encaixe ao arrastar, da Confecção de escalas: a placa encaixa na vaga com um pequeno quique; na vaga errada, a vaga treme e diz por quê
    var MIL = [{ id: 'nunes', n: '3º SGT NUNES', cnh: 'D' }, { id: 'lima', n: 'CB LIMA', cnh: 'B' }, { id: 'rocha', n: 'SD ROCHA', cnh: 'B' }];
    var VAGAS = [{ id: 'cmt', n: 'Comandante' }, { id: 'mot', n: 'Motorista', pede: 'D' }, { id: 'aux', n: 'Auxiliar' }];
    var HABILITA = { B: ['B'], C: ['C', 'B'], D: ['D', 'C'], E: ['E', 'D', 'C', 'B'] };   // a hierarquia de CNH do CTB
    var pos = {}, escolhido = null, aviso = null, gesto = null, ignorar = false;
    function mil(id) { return MIL.filter(function (m) { return m.id === id; })[0]; }
    function vaga(id) { return VAGAS.filter(function (v) { return v.id === id; })[0]; }
    function ocupante(v) { return MIL.filter(function (m) { return pos[m.id] === v; })[0]; }
    function placa(m) { return '<button type="button" class="fe-mil' + (escolhido === m.id ? ' escolhido' : '') + '" data-mil="' + m.id + '"><b>' + m.n + '</b><small>CNH ' + m.cnh + '</small></button>'; }
    function desenhar() {
      raiz.className = 'fe' + (escolhido ? ' pegando' : '');
      raiz.innerHTML = '<div class="fe-cab"><b>ABT, turno A</b><small>Quinta, 3/12/2026</small>' + chaveSom() + '<button type="button" class="botao secundario" data-recomeca>Recomeçar</button></div>' +
        '<div class="fe-corpo"><div class="fe-lado" data-volta><h4>Sem função no turno</h4>' + MIL.filter(function (m) { return !pos[m.id]; }).map(placa).join('') + '</div>' +
        '<div class="fe-vagas">' + VAGAS.map(function (v) { var o = ocupante(v.id); return '<div class="fe-vaga" data-vaga="' + v.id + '"><span class="rot">' + v.n + (v.pede ? '<small>Pede CNH ' + v.pede + '</small>' : '') + '</span>' + (o ? placa(o) : '<button type="button" class="oco">Solte aqui</button>') + '</div>'; }).join('') + '</div></div>' +
        '<p class="fe-aviso' + (aviso && aviso.erro ? ' erro' : '') + '" role="status">' + (aviso ? aviso.texto : 'Arraste um militar para uma vaga. No celular, segure a placa e arraste, ou toque no militar e depois na vaga.') + '</p>';
    }
    function voar(el, de, mola) {
      if (!el || !de || !el.animate || calmo()) return;
      var p = el.getBoundingClientRect();
      el.animate([{ transform: 'translate(' + (de.left - p.left) + 'px,' + (de.top - p.top) + 'px) scale(1.05)' }, { transform: 'none' }], { duration: mola ? 340 : 300, easing: mola ? 'cubic-bezier(.3,1.7,.5,1)' : 'cubic-bezier(.2,.8,.2,1)' });
    }
    function marcar(v, cls) { var el = raiz.querySelector('[data-vaga="' + v + '"]'); if (el) el.classList.add(cls); }
    function soltarEm(id, v, de) {
      var m = mil(id), vg = vaga(v); escolhido = null;
      if (ocupante(v) && ocupante(v).id !== id) { desenhar(); voar(raiz.querySelector('[data-mil="' + id + '"]'), de); return; }
      if (vg.pede && HABILITA[m.cnh].indexOf(vg.pede) < 0) {
        aviso = { erro: true, texto: m.n + ' não cabe nesta vaga: o ' + vg.n.toLowerCase() + ' precisa da CNH ' + vg.pede + '.' };
        desenhar(); marcar(v, 'recusou'); voar(raiz.querySelector('[data-mil="' + id + '"]'), de); tocar('recusa'); return;
      }
      pos[id] = v; aviso = { texto: m.n + ' foi para ' + vg.n + '.' };
      desenhar(); marcar(v, 'encaixou'); voar(raiz.querySelector('[data-mil="' + id + '"]'), de, true); tocar('encaixe');
    }
    function devolver(id, de) { escolhido = null; if (pos[id]) { aviso = { texto: mil(id).n + ' voltou para sem função.' }; delete pos[id]; } desenhar(); voar(raiz.querySelector('[data-mil="' + id + '"]'), de); }
    function alvoEm(x, y) { var el = document.elementFromPoint(x, y); if (!el || !raiz.contains(el)) return null; return el.closest('[data-vaga]') || el.closest('[data-volta]'); }
    function comecar(x, y) {
      var el = raiz.querySelector('[data-mil="' + gesto.id + '"]'), r = el.getBoundingClientRect();
      gesto.ativo = true; gesto.dx = x - r.left; gesto.dy = y - r.top; escolhido = null; raiz.classList.add('pegando'); el.classList.add('pego');
      var f = document.createElement('div'); f.className = 'fe-fantasma'; f.style.width = r.width + 'px'; f.innerHTML = placa(mil(gesto.id));
      document.body.appendChild(f); gesto.fantasma = f; mover(x, y); tocar('clique');
    }
    function mover(x, y) {
      gesto.fantasma.style.left = (x - gesto.dx) + 'px'; gesto.fantasma.style.top = (y - gesto.dy) + 'px';
      var a = alvoEm(x, y); if (a !== gesto.sob) { if (gesto.sob) gesto.sob.classList.remove('sob'); if (a) a.classList.add('sob'); gesto.sob = a; }
    }
    raiz.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return; var p = e.target.closest('[data-mil]'); if (!p) return;
      gesto = { id: p.dataset.mil, x: e.clientX, y: e.clientY, tipo: e.pointerType };
      if (e.pointerType === 'touch') gesto.longo = setTimeout(function () { if (gesto) comecar(e.clientX, e.clientY); }, 380);
    });
    document.addEventListener('pointermove', function (e) {
      if (!gesto) return;
      if (!gesto.ativo) {
        var d = Math.abs(e.clientX - gesto.x) + Math.abs(e.clientY - gesto.y);
        if (gesto.tipo === 'touch') { if (d > 8) { clearTimeout(gesto.longo); gesto = null; } return; }
        if (d > 5) comecar(e.clientX, e.clientY); else return;
      }
      e.preventDefault(); mover(e.clientX, e.clientY);
    });
    document.addEventListener('pointerup', function (e) {
      if (!gesto) return; clearTimeout(gesto.longo);
      var g = gesto; gesto = null; if (!g.ativo) return;
      var de = g.fantasma.getBoundingClientRect(); g.fantasma.remove(); ignorar = true; setTimeout(function () { ignorar = false; }, 0);
      var a = alvoEm(e.clientX, e.clientY);
      if (a && a.dataset.vaga) soltarEm(g.id, a.dataset.vaga, de); else if (a) devolver(g.id, de); else { desenhar(); voar(raiz.querySelector('[data-mil="' + g.id + '"]'), de); }
    });
    document.addEventListener('pointercancel', function () { if (!gesto) return; clearTimeout(gesto.longo); if (gesto.fantasma) gesto.fantasma.remove(); gesto = null; desenhar(); });
    raiz.addEventListener('click', function (e) {
      if (ignorar) return; var t = e.target;
      if (t.closest('[data-som]')) { alternarSom(); return; }
      if (t.closest('[data-recomeca]')) { pos = {}; escolhido = null; aviso = null; desenhar(); return; }
      var p = t.closest('[data-mil]'); if (p) { escolhido = escolhido === p.dataset.mil ? null : p.dataset.mil; desenhar(); var f = raiz.querySelector('[data-mil="' + p.dataset.mil + '"]'); if (f) f.focus(); return; }
      if (!escolhido) return;
      var de = raiz.querySelector('[data-mil="' + escolhido + '"]').getBoundingClientRect(), v = t.closest('[data-vaga]');
      if (v) soltarEm(escolhido, v.dataset.vaga, de); else if (t.closest('[data-volta]')) devolver(escolhido, de);
    });
    desenhar();
  }
  window.InicioV4 = { montar: montar, amostras: amostras, encaixe: encaixe, carga: function (t) { CARGA = t === 'faixa' ? 'faixa' : 'mangueira'; }, busca: function (t) { BUSCA = t === 'caixa' ? 'caixa' : 'mangueira'; } };
})();
