// Pecúlio Geral (item 23 do pool da VALIDAÇÃO e a refatoração da tela, 06/12/2026).
// A tela de hoje (peculio_.pesquisar.tsx, 6.11, 6.50 a 6.52, 6.63) com outro desenho, e as três propostas do item 23 para trazer quem NÃO tem o valor:
// A, "Possui / Não possui" em cada filtro; B, uma chave que inverte os filtros; C, "é / não é" com vários valores.
// Tudo funciona de verdade sobre os militares de exemplo: a busca, os critérios, as etiquetas, a seleção e o agrupamento. Nomes e matrículas são fictícios.
(function () {
  'use strict';
  var POSTOS = ['Cap', '1º Ten', '2º Ten', 'Asp', 'St', '1º Sgt', '2º Sgt', '3º Sgt', 'Cb', 'Sd'];
  var LISTAS = {
    posto: POSTOS, quadro: ['QOC', 'QOA', 'QBMG'], jornada: ['Pronto', 'ADM'], equipe: ['Alfa', 'Bravo', 'Charlie', 'Delta'],
    situacao: ['Ativa', 'Agregada'], funcao: ['Combatente', 'Socorrista', 'Motorista', 'Auxiliar administrativo', 'Salva-vidas'], cnh: ['A', 'B', 'C', 'D', 'E'] };
  var NOMES = { posto: 'Posto ou graduação', quadro: 'Quadro', jornada: 'Jornada', equipe: 'Equipe', situacao: 'Situação do militar', funcao: 'Função', cnh: 'Categoria de CNH' };
  var TODOS = { posto: 'Todos', quadro: 'Todos', jornada: 'Todas', equipe: 'Todas', situacao: 'Todas', funcao: 'Todas', cnh: '' };
  var SN = [['pjes', 'Voluntário PJES'], ['mot', 'No quadro de motoristas'], ['afast', 'Afastado hoje'], ['inc', 'Cadastro incompleto']];
  // a hierarquia da CNH (CTB, fixa no código): quem tem a categoria da esquerda está habilitado nas da direita
  var HABILITA = { A: ['A'], B: ['B'], C: ['C', 'B'], D: ['D', 'C', 'B'], E: ['E', 'D', 'C', 'B'] };
  // [posto, guerra, nome completo, matrícula, quadro, jornada, situação, equipe, função, CNH, unidade, PJES, motorista, afastado, incompleto]
  var MIL = [
    ['2º Ten', 'ARAGÃO', 'Ricardo Aragão Lins', '108412-3', 'QOC', 'ADM', 'Ativa', null, 'Auxiliar administrativo', ['B'], 'sb1', 0, 0, 0, 0],
    ['1º Sgt', 'FALCÃO', 'Severino Falcão de Melo', '101530-8', 'QBMG', 'Pronto', 'Ativa', 'Alfa', 'Combatente', ['D'], 'sb1', 1, 1, 0, 0],
    ['2º Sgt', 'VIEIRA', 'Marcos Vieira Cavalcanti', '102330-1', 'QBMG', 'Pronto', 'Ativa', 'Bravo', 'Combatente', ['E'], 'sb1', 1, 1, 0, 0],
    ['3º Sgt', 'DUARTE', 'Ana Paula Duarte Rocha', '102871-4', 'QBMG', 'Pronto', 'Ativa', 'Alfa', 'Socorrista', ['B'], 'sb1', 0, 0, 1, 0],
    ['3º Sgt', 'PEIXOTO', 'Joel Peixoto Brandão', '102764-5', 'QBMG', 'Pronto', 'Ativa', 'Charlie', 'Combatente', ['C'], 'sb1', 1, 0, 0, 1],
    ['Cb', 'BARRETO', 'Luciano Barreto Neves', '104211-3', 'QBMG', 'Pronto', 'Ativa', 'Bravo', 'Motorista', ['D'], 'sb1', 0, 1, 0, 0],
    ['Cb', 'CAMPOS', 'Fernanda Campos Lira', '103118-4', 'QBMG', 'ADM', 'Ativa', null, 'Auxiliar administrativo', [], 'sb1', 0, 0, 0, 1],
    ['Sd', 'MACEDO', 'Thiago Macedo Pires', '105377-0', 'QBMG', 'Pronto', 'Ativa', 'Alfa', 'Combatente', ['B'], 'sb2', 1, 0, 0, 0],
    ['Sd', 'TEIXEIRA', 'Bruna Teixeira Gondim', '105902-6', 'QBMG', 'Pronto', 'Ativa', 'Delta', 'Salva-vidas', ['A', 'B'], 'sb2', 0, 0, 0, 0],
    ['Sd', 'QUIRINO', 'Diego Quirino Sales', '106045-2', 'QBMG', 'Pronto', 'Ativa', 'Charlie', 'Motorista', ['E'], 'sb2', 1, 1, 0, 0],
    ['St', 'MONTEIRO', 'Edson Monteiro Paz', '100877-9', 'QBMG', 'ADM', 'Ativa', null, 'Auxiliar administrativo', ['B'], 'sb2', 0, 0, 0, 0],
    ['Cap', 'AZEVEDO', 'Patrícia Azevedo Lemos', '107001-5', 'QOC', 'ADM', 'Ativa', null, 'Auxiliar administrativo', ['B'], 'sb2', 0, 0, 0, 0],
    ['Cb', 'SANTANA', 'Rafael Santana Brito', '106688-0', 'QBMG', 'Pronto', 'Agregada', 'Delta', 'Socorrista', ['D'], 'sb3', 0, 1, 1, 0],
    ['Sd', 'SOUZA', 'Carlos Souza Marinho', '106233-1', 'QBMG', 'Pronto', 'Ativa', 'Alfa', 'Combatente', ['B'], 'sb3', 1, 0, 0, 0],
    ['Asp', 'NOBREGA', 'Lívia Nóbrega Arruda', '108990-4', 'QOC', 'Pronto', 'Ativa', 'Bravo', 'Combatente', ['B'], 'sb3', 0, 0, 0, 0],
    ['1º Ten', 'BEZERRA', 'Otávio Bezerra Maciel', '107654-1', 'QOA', 'ADM', 'Ativa', null, 'Auxiliar administrativo', ['C'], 'sb3', 0, 0, 0, 1]
  ].map(function (m, i) {
    return { id: 'm' + i, posto: m[0], guerra: m[1], nome: m[2], mat: m[3], quadro: m[4], jornada: m[5], situacao: m[6], equipe: m[7], funcao: m[8], cnh: m[9], uni: m[10], pjes: !!m[11], mot: !!m[12], afast: !!m[13], inc: !!m[14] };
  });
  var UNI = { sb1: '1ª SB / 2º GB', sb2: '2ª SB / 2º GB', sb3: '3ª SB / 2º GB' };
  // a árvore: [id, nome, nível, folhas que ela inclui]
  var ARVORE = [['cbmpe', 'CBMPE', 0, ['sb1', 'sb2', 'sb3']], ['dgo', 'DGO', 1, ['sb1', 'sb2', 'sb3']], ['dinter1', 'DInter/1', 2, ['sb1', 'sb2', 'sb3']], ['gb1', '1º GB', 3, []],
    ['gb2', '2º GB', 3, ['sb1', 'sb2', 'sb3']], ['sb1', '1ª SB', 4, ['sb1']], ['sb2', '2ª SB', 4, ['sb2']], ['sb3', '3ª SB', 4, ['sb3']]];

  function critVazio() { var f = {}; Object.keys(LISTAS).forEach(function (k) { f[k] = { nao: false, v: [] }; }); return { uni: [], f: f, sn: { pjes: '', mot: '', afast: '', inc: '' }, inv: false }; }
  function copia(c) { return JSON.parse(JSON.stringify(c)); }
  var REC = { prop: 'A' };
  var E = { prop: 'A', nivel: true, por: { mat: true, guerra: true, completo: false }, texto: '', textoAplic: '', rascunho: null, aplic: null, sel: [], novo: null, agrupar: 'uni', ui: { pc: { painel: true, aba: 'outros' }, cel: { painel: false, aba: 'outros', prancha: false } }, status: '', pedeFiltro: false };
  function inicio() { var c = critVazio(); c.uni = ['gb2']; c.f.equipe = { nao: true, v: ['Alfa'] }; E.rascunho = copia(c); E.aplic = copia(c); E.sel = ['m2', 'm6']; }

  // ---------------- a busca (o que a API faria)
  function folhas(c) { var s = {}; c.uni.forEach(function (u) { ARVORE.filter(function (a) { return a[0] === u; })[0][3].forEach(function (x) { s[x] = 1; }); }); return s; }
  function ativos(c) { return Object.keys(c.f).filter(function (k) { return c.f[k].v.length; }); }
  function tem(m, k, v) { if (k === 'cnh') return v.some(function (cat) { return m.cnh.some(function (x) { return HABILITA[x].indexOf(cat) >= 0; }); }); return v.indexOf(m[k]) >= 0; }
  function qtdCrit(c) { var n = c.uni.length + ativos(c).length; Object.keys(c.sn).forEach(function (k) { if (c.sn[k]) n++; }); return n; }
  function resultado() {
    var c = E.aplic, t = E.textoAplic.trim().toLowerCase();
    if (!qtdCrit(c) && t.length < 3) return null;
    var fl = folhas(c), at = ativos(c);
    return MIL.filter(function (m) {
      if (c.uni.length && !fl[m.uni]) return false;
      if (t && !((E.por.mat && m.mat.indexOf(t) >= 0) || (E.por.guerra && m.guerra.toLowerCase().indexOf(t) >= 0) || (E.por.completo && m.nome.toLowerCase().indexOf(t) >= 0))) return false;
      for (var k in c.sn) if (c.sn[k] && (c.sn[k] === 'sim') !== m[k]) return false;
      if (!at.length) return true;
      if (E.prop === 'B') { var todos = at.every(function (k) { return tem(m, k, c.f[k].v); }); return c.inv ? !todos : todos; }
      return at.every(function (k) { var h = tem(m, k, c.f[k].v); return c.f[k].nao ? !h : h; });
    });
  }

  // ---------------- as etiquetas
  function etiquetas() {
    var c = E.aplic, l = [];
    c.uni.forEach(function (u, i) { l.push(['uni:' + i, 'Lotação: <b>' + ARVORE.filter(function (a) { return a[0] === u; })[0][1] + '</b>']); });
    var at = ativos(c);
    if (E.prop === 'B' && c.inv && at.length) l.push(['inv', '<span class="nao">não atende</span> ' + at.map(function (k) { return NOMES[k] + ' <b>' + c.f[k].v.join(' ou ') + '</b>'; }).join(' e ')]);
    else at.forEach(function (k) {
      var f = c.f[k], nao = f.nao && E.prop !== 'B' ? '<span class="nao">' + (E.prop === 'C' ? 'não é' : 'não') + '</span> ' : '';
      l.push(['f:' + k, NOMES[k] + ': ' + nao + '<b>' + f.v.join(' ou ') + '</b>']);
    });
    SN.forEach(function (s) { if (c.sn[s[0]]) l.push(['sn:' + s[0], s[1] + ': <b>' + (c.sn[s[0]] === 'sim' ? 'Sim' : 'Não') + '</b>']); });
    if (!l.length) return '';
    return '<div class="pg-etqs" aria-label="Critérios em uso"><small>Em uso:</small>' + l.map(function (x) {
      return '<span class="pg-etq">' + x[1] + '<button type="button" data-tira="' + x[0] + '" aria-label="Tirar este critério">×</button></span>'; }).join('') +
      (l.length > 1 ? '<button type="button" class="limpar" data-limpa-tudo>Tirar todos</button>' : '') + '</div>';
  }

  // ---------------- os critérios (abas de pasta)
  function opcoes(k, sel, vazio) { return (vazio ? '<option value="">' + vazio + '</option>' : '') + LISTAS[k].map(function (v) { return '<option' + (v === sel ? ' selected' : '') + '>' + v + '</option>'; }).join(''); }
  function dica(k, f) {
    if (!f.v.length) return k === 'cnh' ? '<span class="hint neutro">Inclui quem tem uma categoria que habilita a escolhida.</span>' : '';
    if (k === 'cnh') return f.nao ? '<span class="hint">Tira também quem tem uma categoria que habilita a escolhida: E habilita D.</span>' : '<span class="hint neutro">Inclui quem tem uma categoria que habilita a escolhida: E habilita D.</span>';
    if (f.nao) return '<span class="hint">Inclui quem está sem ' + NOMES[k].toLowerCase().replace('situação do militar', 'situação') + ' cadastrada.</span>';
    return '';
  }
  function filtroA(k) {
    var f = E.rascunho.f[k];
    var seg = E.prop === 'A' ? '<span class="pg-seg" role="group" aria-label="' + NOMES[k] + ': possui ou não possui"><button type="button" data-nao="' + k + ':0" aria-pressed="' + !f.nao + '">Possui</button><button type="button" class="n" data-nao="' + k + ':1" aria-pressed="' + f.nao + '">Não possui</button></span>' : '';
    var campo = k === 'cnh'
      ? '<div class="pg-cnh">' + LISTAS.cnh.map(function (c) { return '<label><input type="checkbox" data-cnh="' + c + '"' + (f.v.indexOf(c) >= 0 ? ' checked' : '') + '>' + c + '</label>'; }).join('') + '</div>'
      : '<select data-val="' + k + '" aria-label="' + NOMES[k] + '">' + opcoes(k, f.v[0], TODOS[k]) + '</select>';
    return '<div class="pg-f' + (f.v.length ? ' ativo' : '') + (f.v.length && f.nao && E.prop === 'A' ? ' negado' : '') + '"><div class="l1"><span class="t">' + NOMES[k] + '</span>' + seg + '</div>' + campo + (E.prop === 'A' ? dica(k, f) : '') + '</div>';
  }
  function filtroC(k) {
    var f = E.rascunho.f[k];
    var toks = f.v.map(function (v) { return '<span class="tok">' + v + '<button type="button" data-tok="' + k + ':' + v + '" aria-label="Tirar ' + v + '">×</button></span>'; }).join('');
    var resto = LISTAS[k].filter(function (v) { return f.v.indexOf(v) < 0; });
    return '<div class="pg-f' + (f.v.length ? ' ativo' : '') + (f.v.length && f.nao ? ' negado' : '') + '"><span class="t">' + NOMES[k] + '</span><div class="pg-c">' +
      '<select class="op' + (f.nao ? ' n' : '') + '" data-op="' + k + '" aria-label="' + NOMES[k] + ': é ou não é"><option value="e"' + (f.nao ? '' : ' selected') + '>é</option><option value="n"' + (f.nao ? ' selected' : '') + '>não é</option></select>' + toks +
      (resto.length ? '<select class="mais" data-add="' + k + '" aria-label="Acrescentar em ' + NOMES[k] + '"><option value="">' + (f.v.length ? '+ ou…' : 'qualquer') + '</option>' + resto.map(function (v) { return '<option>' + v + '</option>'; }).join('') + '</select>' : '') + '</div>' + dica(k, f) + '</div>';
  }
  function outros() {
    var r = E.rascunho;
    var topo = E.prop === 'B' ? '<div class="pg-inverte' + (r.inv ? ' on' : '') + '"><button type="button" class="pg-chave" role="switch" aria-checked="' + r.inv + '" data-inv aria-label="Trazer quem não atende"></button><div><b>Trazer quem NÃO atende a estes filtros</b><small>' +
      (r.inv ? 'Vêm todos menos quem atende a todos os filtros abaixo. Inclui quem está sem o dado; na CNH, tira também quem tem uma categoria que habilita a escolhida.' : 'Desligada: vêm só os que atendem a todos os filtros abaixo.') + '</small></div></div>' : '';
    var filtros = Object.keys(LISTAS).map(function (k) { return E.prop === 'C' ? filtroC(k) : filtroA(k); }).join('');
    var sn = '<h4>Sim ou não</h4>' + SN.map(function (s) {
      return '<div class="pg-f' + (r.sn[s[0]] ? ' ativo' : '') + '"><span class="t">' + s[1] + '</span><select data-sn="' + s[0] + '" aria-label="' + s[1] + '"><option value="">Tanto faz</option><option value="sim"' + (r.sn[s[0]] === 'sim' ? ' selected' : '') + '>Sim</option><option value="nao"' + (r.sn[s[0]] === 'nao' ? ' selected' : '') + '>Não</option></select></div>'; }).join('');
    return topo + '<div class="pg-filtros">' + filtros + '</div><div class="pg-filtros pg-sn">' + sn + '</div>';
  }
  function arvore() {
    return '<p class="pg-dica">Marque uma ou várias unidades. Marcar uma unidade traz quem está lotado nela e abaixo dela.</p><div class="pg-arvore">' + ARVORE.map(function (a) {
      return '<label style="--n:' + a[2] + '"><input type="checkbox" data-uni="' + a[0] + '"' + (E.rascunho.uni.indexOf(a[0]) >= 0 ? ' checked' : '') + '>' + a[1] + '</label>'; }).join('') + '</div>';
  }
  function pasta(fr) {
    var ui = E.ui[fr], r = E.rascunho;
    var abas = [['arvore', 'Pela árvore', r.uni.length]];
    if (E.nivel) abas.push(['arquivo', 'Arquivo de matrículas', 0], ['outros', 'Outros filtros', ativos(r).length + Object.keys(r.sn).filter(function (k) { return r.sn[k]; }).length]);
    if (!E.nivel && ui.aba !== 'arvore') ui.aba = 'arvore';
    var corpo = ui.aba === 'arvore' ? arvore() : ui.aba === 'arquivo' ? '<div class="pg-arquivo"><b>Solte aqui o arquivo de matrículas</b><span>Um arquivo .txt ou .csv, uma matrícula por linha.</span><button type="button" class="botao secundario">Escolher o arquivo</button></div>' : outros();
    return '<div class="pg-pasta"><div class="pg-abas" role="tablist" aria-label="Critérios de pesquisa">' + abas.map(function (a) {
      return '<button type="button" role="tab" aria-selected="' + (ui.aba === a[0]) + '" data-aba="' + fr + ':' + a[0] + '">' + a[1] + (a[2] ? '<span class="n">' + a[2] + '</span>' : '') + '</button>'; }).join('') + '</div>' +
      '<div class="pg-folha" role="tabpanel">' + corpo + '<div class="pe"><button type="button" class="botao discreto" data-limpa-rasc>Limpar critérios</button><button type="button" class="botao secundario" data-fecha-painel="' + fr + '">Fechar</button><button type="button" class="pg-buscar" data-buscar="' + fr + '">Buscar</button></div></div></div>';
  }

  // ---------------- o resultado e a prancheta
  function iniciais(m) { return m.guerra.slice(0, 2); }
  function ficha(m) {
    var sel = E.sel.indexOf(m.id) >= 0;
    return '<li class="pg-ficha' + (sel ? ' sel' : '') + '">' + (E.nivel ? '<input type="checkbox" class="pg-marca" data-sel="' + m.id + '"' + (sel ? ' checked' : '') + ' aria-label="Selecionar ' + m.posto + ' ' + m.guerra + '">' : '<span></span>') +
      '<span class="ini" aria-hidden="true">' + iniciais(m) + '</span><div class="q"><div class="l1"><span class="pat">' + m.posto + '</span><a href="#tela" data-abre="' + m.id + '">' + m.guerra + '</a></div>' +
      '<div class="l2"><span class="nc">' + m.nome + ', </span>' + m.mat + ', ' + m.quadro + ', ' + m.jornada + ', ' + m.situacao + '</div></div>' +
      '<div class="tags">' + (m.equipe ? '<span class="eq">Equipe ' + m.equipe + '</span>' : '<span class="sem">Sem equipe</span>') + (m.cnh.length ? '<span>CNH ' + m.cnh.join(', ') + '</span>' : '') + '</div>' +
      '<span class="pg-orelha" title="Lotação: ' + UNI[m.uni] + '"><b>' + UNI[m.uni].split(' / ')[0] + '</b><small>' + UNI[m.uni].split(' / ')[1] + '</small></span></li>';
  }
  function prancheta(dentro) {
    var sel = MIL.filter(function (m) { return E.sel.indexOf(m.id) >= 0; });
    var grupos = {};
    sel.forEach(function (m) { var g = E.agrupar === 'uni' ? UNI[m.uni] : E.agrupar === 'posto' ? m.posto : 'Todos'; (grupos[g] = grupos[g] || []).push(m); });
    var lista = sel.length ? '<div class="grupos">' + Object.keys(grupos).map(function (g) {
      return (E.agrupar === 'nada' ? '' : '<h5>' + g + ' · ' + grupos[g].length + '</h5>') + '<ul>' + grupos[g].map(function (m) {
        return '<li' + (m.id === E.novo ? ' class="novo"' : '') + '><small>' + m.mat + '</small><span>' + m.posto + ' <b>' + m.guerra + '</b></span><button type="button" data-sel-x="' + m.id + '" aria-label="Tirar ' + m.guerra + ' da seleção">×</button></li>'; }).join('') + '</ul>'; }).join('') + '</div>'
      : '<p class="vazia">Marque militares na lista para juntá-los aqui. A seleção fica mesmo quando você muda a busca.</p>';
    return '<aside class="pg-prancheta"' + (dentro ? ' style="display:grid"' : '') + ' aria-label="Selecionados"><header><b>' + sel.length + '</b><span>' + (sel.length === 1 ? 'selecionado' : 'selecionados') + '</span>' + (sel.length ? '<button type="button" data-sel-limpa>Limpar</button>' : '') + '</header>' +
      '<div class="agr">Agrupar por <select data-agrupar><option value="uni"' + (E.agrupar === 'uni' ? ' selected' : '') + '>Unidade</option><option value="posto"' + (E.agrupar === 'posto' ? ' selected' : '') + '>Posto ou graduação</option><option value="nada"' + (E.agrupar === 'nada' ? ' selected' : '') + '>Não agrupar</option></select></div>' +
      lista + '<button type="button" class="lote"' + (sel.length ? '' : ' disabled') + '>Atualizar em lote</button></aside>';
  }
  function corpo(fr) {
    var res = resultado(), ui = E.ui[fr];
    var lista;
    if (E.pedeFiltro) lista = '<div class="pg-vazio"><b>Escolha pelo menos um filtro.</b><span>Ou digite pelo menos 3 letras na busca.</span></div>';
    else if (!res) lista = '<div class="pg-vazio"><b>Busque um militar da corporação</b><span>Pela matrícula ou pelo nome de guerra. Para ver quem está lotado numa unidade, abra "Critérios de pesquisa" e marque a unidade na aba "Pela árvore".</span></div>';
    else if (!res.length) lista = '<div class="pg-vazio"><b>Nenhum militar com estes critérios.</b><span>Tire uma etiqueta ou mude os critérios.</span></div>';
    else lista = '<div class="pg-res-cab">' + (E.nivel ? '<button type="button" class="botao secundario pequeno" data-sel-todos>Selecionar estes ' + res.length + '</button>' : '') + '<span class="conta">' + res.length + ' <small>militares</small></span></div><ul class="pg-lista">' + res.map(ficha).join('') + '</ul>';
    var nsel = E.sel.length;
    var barra = E.nivel && fr === 'cel' ? '<div class="pg-barra"><b>' + nsel + '</b><span>' + (nsel === 1 ? 'selecionado' : 'selecionados') + '</span><button type="button" data-prancha="cel">' + (ui.prancha ? 'Fechar' : 'Ver') + '</button></div>' : '';
    var folha = fr === 'cel' && ui.prancha ? '<div class="pg-sheet">' + prancheta(true) + '</div>' : '';
    return '<div class="pg-corpo"><div>' + lista + '</div>' + (E.nivel ? prancheta(false) : '') + '</div>' + (barra ? '<div class="pg-fundo">' + folha + barra + '</div>' : '');
  }
  function tela(fr) {
    var ui = E.ui[fr], n = qtdCrit(E.rascunho);
    var por = [['mat', 'Matrícula'], ['guerra', 'Nome de guerra'], ['completo', 'Nome completo']].map(function (p) { return '<button type="button" aria-pressed="' + E.por[p[0]] + '" data-por="' + p[0] + '">' + p[1] + '</button>'; }).join('');
    var lado = '<nav class="pg-lado" aria-label="Pecúlio"><div class="pg-casa"><img src="../img/brasao-2gb.png" alt=""><div><b>1ª SB</b><small>Sistema de Gestão - 2º GB</small></div></div>' +
      '<a href="#tela">Pecúlio da unidade</a><a href="#tela" class="on" aria-current="page">Pecúlio Geral</a><a href="#tela">Aniversários</a><a href="#tela">Atualizações pedidas</a></nav>';
    var topo = fr === 'cel' ? '<div class="pg-topo"><span class="pg-menu" aria-hidden="true">≡</span><span class="n on">1ª SB</span><span class="quem"><i>A</i></span></div>'
      : '<div class="pg-topo"><span class="n">CBMPE</span>›<span class="n">DGO</span>›<span class="n">DInter/1</span>›<span class="n">2º GB</span>›<span class="n on">1ª SB</span><span class="quem"><i>A</i>Cb ALMEIDA</span></div>';
    return '<div class="pg-app">' + (fr === 'pc' ? lado : '') + '<div style="min-width:0">' + topo + '<main class="pg-main">' +
      '<div class="pg-cab"><h1>Pecúlio Geral</h1><p>Qualquer militar da corporação, pela matrícula, pelo nome ou pelos critérios.</p>' + (E.nivel ? '<div class="acoes"><button type="button" class="botao secundario">Importar</button><button type="button" class="botao secundario">Exportar</button></div>' : '') + '</div>' +
      '<div class="pg-console"><label class="pg-campo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
        '<input data-texto placeholder="Matrícula ou nome" aria-label="Buscar militar" value="' + E.texto.replace(/"/g, '&quot;') + '"><span class="pg-por" role="group" aria-label="Pesquisar por"><small>Por</small>' + por + '</span></label>' +
        '<button type="button" class="pg-crit-bt" aria-expanded="' + !!ui.painel + '" data-painel="' + fr + '"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 5h18M6 12h12M10 19h4"/></svg><span class="t">Critérios de pesquisa</span>' + (n ? '<span class="n">' + n + '</span>' : '') + '</button>' +
        '<button type="button" class="pg-buscar" data-buscar="' + fr + '">Buscar</button></div>' +
      '<div class="pg-por-cel" role="group" aria-label="Pesquisar por">' + por + '</div>' +
      etiquetas() + (ui.painel ? pasta(fr) : '') + '<p class="pg-status" role="status">' + (E.status || '') + '</p>' + corpo(fr) + '</main></div></div>';
  }

  // ---------------- montar
  function ajustar() {
    var w = document.querySelector('[data-escala]'), pc = w && w.querySelector('.pg-pc');
    if (!pc) return; var s = Math.min(1, w.clientWidth / 1440); pc.style.transform = 'scale(' + s + ')'; w.style.height = Math.ceil(pc.offsetHeight * s) + 'px';
  }
  function render() {
    document.querySelector('[data-escolhas]').innerHTML =
      '<div class="mf-grupo" role="radiogroup" aria-label="Item 23"><span class="rot">Item 23</span>' + [['A', 'A · Possui / Não possui'], ['B', 'B · Uma chave que inverte'], ['C', 'C · É / não é, com vários']].map(function (o) {
        return '<button type="button" role="radio" aria-checked="' + (E.prop === o[0]) + '" data-prop="' + o[0] + '"' + (REC.prop === o[0] ? ' class="rec"' : '') + '>' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div class="mf-grupo" role="radiogroup" aria-label="Quem usa"><span class="rot">Quem usa</span><button type="button" role="radio" aria-checked="' + E.nivel + '" data-nivel="1">Com nível de acesso</button><button type="button" role="radio" aria-checked="' + !E.nivel + '" data-nivel="0">Militar sem nível de acesso</button></div>' +
      '<div class="mf-atalhos"><button type="button" class="botao discreto pequeno" data-recomeca>Recomeçar o exemplo</button></div>';
    document.querySelector('[data-tela="pc"]').innerHTML = tela('pc');
    document.querySelector('[data-tela="cel"]').innerHTML = tela('cel');
    ajustar(); E.novo = null;
  }
  function buscar() {
    E.aplic = copia(E.rascunho); E.textoAplic = E.texto;
    E.pedeFiltro = false; E.status = '';
    var r = resultado(); E.status = r ? r.length + (r.length === 1 ? ' militar encontrado.' : ' militares encontrados.') : '';
  }
  function trocarProp(p) {
    E.prop = p;
    [E.rascunho, E.aplic].forEach(function (c) {
      Object.keys(c.f).forEach(function (k) { var f = c.f[k]; if (p !== 'C' && k !== 'cnh' && f.v.length > 1) f.v = f.v.slice(0, 1); if (p === 'B') f.nao = false; });
    });
    if (p === 'B') { E.rascunho.inv = true; E.aplic.inv = true; } else { E.rascunho.inv = false; E.aplic.inv = false; if (E.rascunho.f.equipe.v.length) { E.rascunho.f.equipe.nao = true; E.aplic.f.equipe.nao = true; } }
  }
  var raiz = document.querySelector('[data-pg]');
  raiz.addEventListener('click', function (e) {
    var t = e.target, b;
    if ((b = t.closest('[data-prop]'))) { trocarProp(b.dataset.prop); render(); return; }
    if ((b = t.closest('[data-nivel]'))) { E.nivel = b.dataset.nivel === '1'; render(); return; }
    if (t.closest('[data-recomeca]')) { E.texto = E.textoAplic = ''; E.status = ''; E.pedeFiltro = false; inicio(); if (E.prop === 'B') trocarProp('B'); render(); return; }
    if ((b = t.closest('[data-por]'))) { var k = b.dataset.por, on = !E.por[k], outros2 = Object.keys(E.por).filter(function (x) { return x !== k && E.por[x]; }); if (!on && !outros2.length) { E.status = 'Deixe pelo menos um ligado em "Pesquisar por".'; } else E.por[k] = on; render(); return; }
    if ((b = t.closest('[data-painel]'))) { var u = E.ui[b.dataset.painel]; u.painel = !u.painel; render(); return; }
    if ((b = t.closest('[data-fecha-painel]'))) { E.ui[b.dataset.fechaPainel].painel = false; render(); return; }
    if ((b = t.closest('[data-aba]'))) { var p = b.dataset.aba.split(':'); E.ui[p[0]].aba = p[1]; render(); return; }
    if ((b = t.closest('[data-buscar]'))) { buscar(); render(); return; }
    if (t.closest('[data-limpa-rasc]')) { E.rascunho = critVazio(); render(); return; }
    if ((b = t.closest('[data-nao]'))) { var q = b.dataset.nao.split(':'); E.rascunho.f[q[0]].nao = q[1] === '1'; render(); return; }
    if ((b = t.closest('[data-inv]'))) { E.rascunho.inv = !E.rascunho.inv; render(); return; }
    if ((b = t.closest('[data-tok]'))) { var w = b.dataset.tok.split(':'), f = E.rascunho.f[w[0]]; f.v = f.v.filter(function (v) { return v !== w[1]; }); render(); return; }
    if ((b = t.closest('[data-tira]'))) {
      var x = b.dataset.tira.split(':');
      [E.rascunho, E.aplic].forEach(function (c) {
        if (x[0] === 'uni') c.uni.splice(Number(x[1]), 1);
        else if (x[0] === 'f') c.f[x[1]] = { nao: false, v: [] };
        else if (x[0] === 'sn') c.sn[x[1]] = '';
        else if (x[0] === 'inv') { Object.keys(c.f).forEach(function (k) { c.f[k] = { nao: false, v: [] }; }); c.inv = E.prop === 'B'; }
      });
      E.pedeFiltro = !qtdCrit(E.aplic) && E.textoAplic.trim().length < 3; E.status = ''; render(); return;
    }
    if (t.closest('[data-limpa-tudo]')) { E.rascunho = critVazio(); E.aplic = critVazio(); if (E.prop === 'B') { E.rascunho.inv = E.aplic.inv = true; } E.pedeFiltro = E.textoAplic.trim().length < 3; render(); return; }
    if (t.closest('[data-sel-todos]')) { (resultado() || []).forEach(function (m) { if (E.sel.indexOf(m.id) < 0) E.sel.push(m.id); }); render(); return; }
    if ((b = t.closest('[data-sel-x]'))) { E.sel = E.sel.filter(function (i) { return i !== b.dataset.selX; }); render(); return; }
    if (t.closest('[data-sel-limpa]')) { E.sel = []; render(); return; }
    if ((b = t.closest('[data-prancha]'))) { E.ui.cel.prancha = !E.ui.cel.prancha; render(); return; }
    if ((b = t.closest('[data-abre]'))) { e.preventDefault(); var m = MIL.filter(function (z) { return z.id === b.dataset.abre; })[0]; E.status = 'Abre a ' + (E.nivel ? 'ficha completa' : 'ficha de consulta') + ' de ' + m.posto + ' ' + m.guerra + ', no Pecúlio. Voltar traz esta mesma busca e a mesma seleção.'; render(); return; }
    if (t.closest('a[href="#tela"]')) e.preventDefault();
  });
  raiz.addEventListener('change', function (e) {
    var t = e.target, r = E.rascunho;
    if (t.matches('[data-sel]')) { var id = t.dataset.sel; if (t.checked) { E.sel.push(id); E.novo = id; } else E.sel = E.sel.filter(function (i) { return i !== id; }); render(); }
    else if (t.matches('[data-val]')) { r.f[t.dataset.val].v = t.value ? [t.value] : []; render(); }
    else if (t.matches('[data-cnh]')) { var f = r.f.cnh, c = t.dataset.cnh; f.v = t.checked ? f.v.concat(c) : f.v.filter(function (v) { return v !== c; }); f.v.sort(); render(); }
    else if (t.matches('[data-sn]')) { r.sn[t.dataset.sn] = t.value; render(); }
    else if (t.matches('[data-op]')) { r.f[t.dataset.op].nao = t.value === 'n'; render(); }
    else if (t.matches('[data-add]')) { if (t.value) { r.f[t.dataset.add].v.push(t.value); render(); } }
    else if (t.matches('[data-uni]')) { var u = t.dataset.uni; r.uni = t.checked ? r.uni.concat(u) : r.uni.filter(function (x) { return x !== u; }); render(); }
    else if (t.matches('[data-agrupar]')) { E.agrupar = t.value; render(); }
  });
  raiz.addEventListener('input', function (e) { if (e.target.matches('[data-texto]')) { E.texto = e.target.value; document.querySelectorAll('[data-texto]').forEach(function (x) { if (x !== e.target) x.value = E.texto; }); } });
  raiz.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('[data-texto]')) { buscar(); render(); } });
  window.addEventListener('resize', ajustar);
  inicio(); render();
})();
