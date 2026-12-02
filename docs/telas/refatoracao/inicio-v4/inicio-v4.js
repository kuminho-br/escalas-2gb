// A tela inicial, versão 4: três propostas no tema escuro. window.InicioV4.montar(raiz, prop, perfil): prop 'a', 'b' ou 'c'; perfil 'escalante' ou 'militar'.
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

  function topo() {
    return '<header class="ti-topo"><span class="ti-marca"><img src="../img/brasao-2gb.png" alt=""><span>Sistema de Gestão - 2º GB</span></span>' +
      '<nav class="ti-degraus" aria-label="Unidade"><span>CBMPE</span><i>›</i><span>DGO</span><i>›</i><span>DInter/1</span><i>›</i><span>2º GB</span><i>›</i><span>1ª SB</span></nav>' +
      '<span class="ti-direita"><button type="button" class="ti-btn" aria-label="Buscar">' + ic('busca') + '</button><button type="button" class="ti-btn" aria-label="3 novidades">' + ic('sino') + '<span class="n">3</span></button>' +
      '<span class="ti-quem"><span class="ini" aria-hidden="true">A</span><div><b>CB ALMEIDA</b><small>Escalante</small></div></span></span></header>';
  }
  function servico(s, i) {
    return '<li class="ti-serv' + (i === 0 ? ' primeiro' : '') + '" style="--cor:' + s.cor + '"><span class="dia"><small>' + s.sem + '</small><b>' + s.d + '</b></span><span class="o">' + s.serv + '</span><span class="h">' + s.h + '</span></li>';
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

  function montar(raiz, prop, perfil) {
    raiz.className = 'ti';
    raiz.innerHTML = prop === 'b' ? propostaB(perfil) : prop === 'c' ? propostaC(perfil) : propostaA(perfil);
    if (!raiz.dataset.ouvindo) { raiz.dataset.ouvindo = '1'; raiz.addEventListener('click', function (e) { if (e.target.closest('a[href="#tela"]')) e.preventDefault(); }); }
  }
  window.InicioV4 = { montar: montar };
})();
