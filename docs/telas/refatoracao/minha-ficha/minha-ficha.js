// Área "Minha ficha: consultar, pedir e decidir" do Manual (item 146 do pool da VALIDAÇÃO, retorno da 6.116).
// A Minha ficha do militar (consulta, edição, estados do pedido, PDF) e a fila "Atualizações pedidas" de quem cuida do Pecúlio, com as alternativas de cada ponto. Nomes e matrículas fictícios.
(function () {
  'use strict';

  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function svg(d) { return '<svg class="mf-ic" viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
  var IC = {
    lapis: svg('<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>'),
    cadeado: svg('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'),
    relogio: svg('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
    lupa: svg('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'),
    visto: svg('<path d="M20 6 9 17l-5-5"/>'),
    x: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    baixar: svg('<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>'),
    mais: svg('<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>'),
    alerta: svg('<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>'),
    seta: svg('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
    chave: svg('<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>'),
    assumir: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>'),
    largar: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 11h-6"/>')
  };

  // ---------------- a ficha do exemplo (fictícia). Dados pessoais: a unidade do exemplo não liberou pedidos ali.
  var SECOES = [
    { id: 'identificacao', n: 'Identificação', liberada: true, campos: [
      { id: 'nomeCompleto', n: 'Nome completo', v: 'Rafael Alencar Moreira' },
      { id: 'nomeGuerra', n: 'Nome de guerra', v: 'ALENCAR' },
      { id: 'sexo', n: 'Sexo', v: 'Masculino', tipo: 'sexo' } ] },
    { id: 'contato', n: 'Contato', liberada: true, campos: [
      { id: 'telefone', n: 'Telefone', v: '(81) 9 8765-4321' },
      { id: 'email', n: 'E-mail institucional', v: 'r.alencar@exemplo.pe.gov.br' },
      { id: 'emailPessoal', n: 'E-mail pessoal', v: null } ] },
    { id: 'dados_pessoais', n: 'Dados pessoais', liberada: false, campos: [
      { id: 'nascimento', n: 'Nascimento', v: '14/03/1991' },
      { id: 'cpf', n: 'CPF', v: '111.444.777-35' },
      { id: 'rg', n: 'RG funcional', v: '12345' },
      { id: 'endereco', n: 'Endereço', v: 'Rua das Acácias, 120, ap. 302, Casa Amarela, Recife / PE, 52070-000', largo: true } ] },
    { id: 'habilitacoes', n: 'Habilitações', liberada: true, campos: [
      { id: 'motorista', n: 'No quadro de motoristas', v: 'Sim', tipo: 'simnao' },
      { id: 'cnh', n: 'CNH', v: 'B', tipo: 'cnh' } ] }
  ];
  var FUNCIONAL = [
    ['Posto-graduação', '3º Sargento'], ['Função', 'Chefe de guarnição'], ['Abono de permanência', 'Não'],
    ['Comportamento', 'Ótimo (boletim 212/2026)'], ['Lotação', '1ª SB / 2º GB'], ['Equipe', 'Alfa'],
    ['Jornada', 'Pronto'], ['Quadro', 'QBMG'], ['Situação', 'Ativo'], ['Voluntário PJES', 'Sim']
  ];
  var CAMPOS = {};
  SECOES.forEach(function (s) { s.campos.forEach(function (c) { c.secao = s; CAMPOS[c.id] = c; }); });

  // ---------------- o pedido do exemplo, em quatro momentos
  var PEDIDO_V = { nomeCompleto: 'Rafael Alencar Moreira Filho', telefone: '(81) 9 9123-4567', emailPessoal: 'rafa.alencar@exemplo.com', cnh: 'D (e C e B pela hierarquia)' };
  var MOMENTOS = {
    sem: null,
    aguardando: { nomeCompleto: { s: 'pendente' }, telefone: { s: 'pendente' }, emailPessoal: { s: 'pendente' }, cnh: { s: 'pendente' } },
    andamento: { nomeCompleto: { s: 'aprovado', em: '04/12' }, telefone: { s: 'analise', quem: '2º Sgt QUIRINO', desde: '04/12' }, emailPessoal: { s: 'pendente' }, cnh: { s: 'analise', quem: 'Cb SOUZA', desde: '05/12' } },
    analisado: { nomeCompleto: { s: 'aprovado', em: '04/12' }, telefone: { s: 'aprovado', em: '05/12' }, emailPessoal: { s: 'aprovado', em: '05/12' },
      cnh: { s: 'recusado', em: '05/12', motivo: 'Falta a cópia da CNH D. Entregue a cópia na 1ª SB e peça de novo.' } }
  };

  // ---------------- as escolhas
  var REC = { p1: 'A', p2: 'B', p3: 'C', q: 'B', pdf: 'A' };   // a versão aprovada pelo usuário em 06/12
  var E = { p1: 'A', p2: 'B', p3: 'C', q: 'B', pdf: 'A', momento: 'andamento', larg: 'larga' };
  var NOMES = {
    p1: { A: 'A. Editar em cada seção', B: 'B. A ficha inteira', C: 'C. Campo a campo' },
    p2: { A: 'A. Uma coluna', B: 'B. Duas colunas' },
    momento: { sem: 'Sem pedido', aguardando: 'Aguardando', andamento: 'Em andamento', analisado: 'Analisado' },
    p3: { A: 'A. No lugar, com o que vale', B: 'B. Registrado e pedido', C: 'C. No lugar, detalhes ao tocar' },
    q: { A: 'A. Em análise desde', B: 'B. Também quem analisa' },
    pdf: { A: 'A. No alto da ficha', B: 'B. No menu "Mais"' }
  };
  var ROT = { p1: '1. Editar', p2: '2. Organização', momento: 'Exemplo do pedido', p3: '3. Valor pedido', q: '3. O militar vê', pdf: '5. Botão do PDF' };

  // a demonstração: o que o militar pediu agora, e a edição aberta
  var extra = {};
  var cientes = {};   // os campos decididos em que o militar já marcou "Ciente"
  var ed = { secao: null, ficha: false, campo: null, rascunho: {}, revisao: null };

  function info(id) {
    if (extra[id]) return { s: 'pendente', pedido: extra[id].pedido, novo: true };
    var m = MOMENTOS[E.momento], i = m && m[id];
    if (!i) return null;
    var o = { pedido: PEDIDO_V[id] }; for (var k in i) o[k] = i[k];
    if (cientes[id]) o.ciente = true;
    return o;
  }
  function registrado(c) { var i = info(c.id); return i && i.s === 'aprovado' ? i.pedido : c.v; }
  function esperando(i) { return i && (i.s === 'pendente' || i.s === 'analise'); }
  function mostrado(c) { var i = info(c.id); return esperando(i) ? i.pedido : registrado(c); }
  function abertos() { return Object.keys(CAMPOS).filter(function (id) { return esperando(info(id)); }); }

  // ---------------- os estados, para o militar
  function chip(i, q, comoBotao) {
    var t, cls, ic;
    if (i.s === 'pendente') { t = 'Aguardando'; cls = 'aguarda'; ic = IC.relogio; }
    else if (i.s === 'analise') { t = 'Em análise ' + (q === 'B' ? 'por ' + i.quem + ' ' : '') + 'desde ' + i.desde; cls = 'analise'; ic = IC.lupa; }
    else if (i.s === 'aprovado') { t = 'Aprovado em ' + i.em; cls = 'aprovado'; ic = IC.visto; }
    else { t = 'Recusado em ' + i.em; cls = 'recusado'; ic = IC.x; }
    if (comoBotao) return '<button type="button" class="mf-est ' + cls + ' toca" aria-expanded="false" data-det>' + ic + '<span>' + t + '</span></button>';
    return '<span class="mf-est ' + cls + '">' + ic + '<span>' + t + '</span></span>';
  }
  function v(x, cls) { return '<span class="mf-v' + (cls ? ' ' + cls : '') + '">' + (x ? esc(x) : '<span class="nada">Sem registro</span>') + '</span>'; }

  // o "Ciente" de cada campo decidido: tira a marca do campo (decisão do usuário, 06/12)
  function ciente(c, i) {
    return '<button type="button" class="mf-ciente" data-ciente="' + c.id + '" aria-label="Ciente: ' + c.n + ' ' + (i.s === 'aprovado' ? 'aprovado' : 'recusado') + '">' + IC.visto + '<span>Ciente</span></button>';
  }
  function valorComEstado(c, i, p3, q, reg) {
    if (reg === undefined) reg = registrado(c);
    if (!i) return v(reg);
    var espera = esperando(i);
    if (!espera && i.ciente) return v(i.s === 'aprovado' ? i.pedido : reg);
    var ok = espera ? '' : ciente(c, i);
    if (p3 === 'A') {
      if (espera) return '<span class="mf-linha">' + v(i.pedido) + chip(i, q) + '</span><small class="mf-vale">Valor atual: ' + (reg ? esc(reg) : 'sem registro') + '</small>';
      if (i.s === 'aprovado') return '<span class="mf-linha">' + v(i.pedido) + chip(i, q) + ok + '</span>';
      return '<span class="mf-linha">' + v(reg) + chip(i, q) + ok + '</span><small class="mf-vale recusa">Você pediu ' + esc(i.pedido) + '. Motivo: ' + esc(i.motivo) + '</small>';
    }
    if (p3 === 'B') {
      var antes = i.s === 'aprovado' ? c.v : null;
      return '<span class="mf-par">' +
        '<span><small>Valor atual</small>' + v(i.s === 'aprovado' ? i.pedido : reg) + '</span>' +
        (i.s === 'aprovado' ? '<span class="antes"><small>Valor antigo</small>' + v(antes, 'apagado') + '</span>'
          : '<span class="pedido"><small>Pedido</small>' + v(i.pedido, i.s === 'recusado' ? 'riscado' : 'forte') + '</span>') +
        '</span><span class="mf-linha">' + chip(i, q) + ok + '</span>' + (i.s === 'recusado' ? '<small class="mf-vale recusa">Motivo: ' + esc(i.motivo) + '</small>' : '');
    }
    // C: o valor no lugar e o selo; os detalhes abrem ao tocar no selo
    var det = espera ? 'Valor atual: ' + (reg ? esc(reg) : 'sem registro') + '.'
      : i.s === 'aprovado' ? 'Valor antigo: ' + (c.v ? esc(c.v) : 'sem registro') + '. O novo já vale.'
        : 'Você pediu ' + esc(i.pedido) + '. Motivo: ' + esc(i.motivo);
    return '<span class="mf-linha">' + v(espera || i.s === 'aprovado' ? i.pedido : reg) + '<span class="mf-toca">' + chip(i, q, true) + '<span class="mf-det" role="note" hidden>' + det + '</span></span>' + ok + '</span>';
  }

  // ---------------- a edição
  function cnhLetras(t) { return t ? t.split(' (')[0].split(', ') : []; }
  var CADEIA = { E: ['D', 'C', 'B'], D: ['C', 'B'], C: ['B'], B: [], A: [] };
  function cnhTexto(l) {
    if (!l.length) return null;
    var por = [];
    l.forEach(function (x) { CADEIA[x].forEach(function (y) { if (l.indexOf(y) < 0 && por.indexOf(y) < 0) por.push(y); }); });
    return l.join(', ') + (por.length ? ' (e ' + por.join(' e ') + ' pela hierarquia)' : '');
  }
  function entrada(c, val) {
    var a = ' id="in-' + c.id + '" data-campo="' + c.id + '" data-orig="' + esc(val || '') + '"';
    if (c.tipo === 'sexo') return '<select class="mf-sel"' + a + '>' + ['', 'Masculino', 'Feminino'].map(function (o) { return '<option value="' + o + '"' + ((val || '') === o ? ' selected' : '') + '>' + (o || 'Sem informação') + '</option>'; }).join('') + '</select>';
    if (c.tipo === 'simnao') return '<select class="mf-sel"' + a + '>' + ['Sim', 'Não'].map(function (o) { return '<option' + (val === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>';
    if (c.tipo === 'cnh') {
      var l = cnhLetras(val);
      return '<div class="mf-cnh" role="group" aria-label="Categorias da CNH"' + a + '>' + ['A', 'B', 'C', 'D', 'E'].map(function (x) {
        return '<label class="marcar"><input type="checkbox" value="' + x + '"' + (l.indexOf(x) >= 0 ? ' checked' : '') + '>' + x + '</label>';
      }).join('') + '</div>';
    }
    return '<input type="text" class="mf-in"' + a + ' value="' + esc(val || '') + '">';
  }
  function ler(el) {
    if (el.classList.contains('mf-cnh')) return cnhTexto([].slice.call(el.querySelectorAll('input:checked')).map(function (i) { return i.value; })) || '';
    return el.value.trim();
  }
  function mudancasEm(raiz) {
    var out = [];
    raiz.querySelectorAll('[data-campo][data-orig]').forEach(function (el) {
      var val = ler(el), orig = el.getAttribute('data-orig');
      if (el.classList.contains('mf-cnh')) orig = cnhTexto(cnhLetras(orig)) || '';
      if (val !== orig) out.push({ id: el.getAttribute('data-campo'), val: val, de: mostrado(CAMPOS[el.getAttribute('data-campo')]) });
    });
    return out;
  }
  function frase(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  function notaDoPedido() {
    var n = abertos().length;
    if (!n) return '<p class="mf-soma">' + IC.seta + '<span>O pedido vai para quem cuida do Pecúlio, que aprova ou recusa cada campo. O que for aprovado vale na hora.</span></p>';
    return '<p class="mf-soma tem">' + IC.relogio + '<span>Você já tem um pedido aguardando, com ' + frase(n, 'campo', 'campos') + '. O que mudar aqui entra nesse pedido. Se mudar um campo que já está em análise, quem analisa é avisado.</span></p>';
  }
  function ajudaDoCampo(c) {
    var i = info(c.id);
    if (!esperando(i)) return '';
    return '<span class="ajuda">' + (i.s === 'analise' ? 'Em análise' : 'Aguardando') + ': mudar aqui troca o valor pedido.</span>';
  }

  // ---------------- a ficha
  function dado(c) {
    var s = c.secao, i = info(c.id), r = ed.rascunho[c.id];
    if (E.p1 === 'C' && ed.campo === c.id) {
      return '<div class="mf-dado aberto' + (c.largo ? ' largo' : '') + '" id="mf-' + c.id + '"><dt><label for="in-' + c.id + '">' + c.n + '</label></dt><dd>' +
        entrada(c, r !== undefined ? r : mostrado(c)) + ajudaDoCampo(c) +
        '<span class="mf-mini"><button type="button" class="botao principal pequeno" data-por="' + c.id + '">Pôr no pedido</button><button type="button" class="botao discreto pequeno" data-fecha-campo>Cancelar</button></span></dd></div>';
    }
    var mudar = E.p1 === 'C' && s.liberada && !ed.campo ? '<button type="button" class="mf-mudar" data-mudar="' + c.id + '" aria-label="Mudar ' + c.n + '">' + IC.lapis + '<span>Mudar</span></button>' : '';
    var corpo = r !== undefined
      ? '<span class="mf-linha">' + v(r) + '<span class="mf-est preparo">' + IC.lapis + '<span>No pedido em preparo</span></span></span><small class="mf-vale">Valor atual: ' + (mostrado(c) ? esc(mostrado(c)) : 'sem registro') + '</small>'
      : valorComEstado(c, i, E.p3, E.q);
    return '<div class="mf-dado' + (c.largo ? ' largo' : '') + '" id="mf-' + c.id + '"><dt><span>' + c.n + '</span>' + mudar + '</dt><dd>' + corpo + '</dd></div>';
  }

  function secao(s) {
    var editando = (E.p1 === 'A' && ed.secao === s.id) || (E.p1 === 'B' && ed.ficha && s.liberada);
    var acao = '';
    if (!s.liberada) acao = '<span class="mf-so">' + IC.cadeado + 'Só consulta</span>';
    else if (E.p1 === 'A' && !editando) acao = '<button type="button" class="botao secundario pequeno" data-editar="' + s.id + '"' + (ed.secao ? ' disabled title="Termine a seção que está editando"' : '') + '>' + IC.lapis + 'Editar</button>';
    else if (editando) acao = '<span class="mf-editando">' + IC.lapis + 'Editando</span>';
    var corpo;
    if (editando) {
      corpo = '<div class="mf-form">' + s.campos.map(function (c) {
        return '<div class="campo' + (c.largo ? ' largo' : '') + '"><label for="in-' + c.id + '">' + c.n + '</label>' + entrada(c, mostrado(c)) + ajudaDoCampo(c) + '</div>';
      }).join('') + '</div>';
      if (E.p1 === 'A') corpo += notaDoPedido() + '<div class="mf-acoes"><button type="button" class="botao principal" data-pedir disabled>Pedir atualização</button><button type="button" class="botao discreto" data-cancelar>Cancelar</button><span class="mf-conta" aria-live="polite">Nada mudou ainda</span></div>';
    } else {
      corpo = '<dl class="mf-dados">' + s.campos.map(dado).join('') + '</dl>';
      if (!s.liberada) corpo += '<p class="mf-nota">A sua unidade não liberou pedidos nesta parte. Para mudar algo aqui, fale com quem cuida do Pecúlio.</p>';
    }
    return '<section class="mf-secao' + (editando ? ' editando' : '') + (s.liberada ? '' : ' fechada') + '" data-secao="' + s.id + '" aria-label="' + s.n + '"><header><h3>' + s.n + '</h3>' + acao + '</header>' + corpo + '</section>';
  }

  function funcional() {
    return '<section class="mf-secao consulta" aria-label="Situação funcional"><header><h3>Situação funcional</h3><span class="mf-so">' + IC.cadeado + 'Vem do Pecúlio e da unidade</span></header>' +
      '<dl class="mf-dados">' + FUNCIONAL.map(function (f) { return '<div class="mf-dado"><dt><span>' + f[0] + '</span></dt><dd>' + v(f[1]) + '</dd></div>'; }).join('') + '</dl></section>';
  }
  function senha() {
    return '<section class="mf-secao consulta senha" aria-label="Senha"><header><h3>Senha</h3><button type="button" class="botao secundario pequeno">' + IC.chave + 'Trocar senha</button></header></section>';
  }

  function cabecalho() {
    var acoes = '';
    if (E.p1 === 'B' && !ed.ficha) acoes += '<button type="button" class="botao secundario" data-ficha-inteira>' + IC.lapis + 'Pedir atualização</button>';
    if (E.pdf === 'A') acoes += '<button type="button" class="botao secundario" data-pdf>' + IC.baixar + 'Exportar PDF</button>';
    else acoes += '<span class="mf-menu-mais"><button type="button" class="botao secundario so-icone" aria-label="Mais ações" aria-expanded="false" data-mais>' + IC.mais + '</button>' +
      '<span class="mf-menu" role="menu" hidden><button type="button" role="menuitem" data-pdf>' + IC.baixar + 'Exportar ficha em PDF</button><button type="button" role="menuitem">' + IC.chave + 'Trocar senha</button></span></span>';
    var nome = registrado(CAMPOS.nomeCompleto);
    return '<div class="mf-titulo"><h2>Minha ficha</h2><div class="mf-titulo-acoes">' + acoes + '</div></div>' +
      '<header class="mf-quem"><p class="mf-nome"><span class="posto">3º Sgt</span> ALENCAR</p><p class="mf-completo">' + esc(nome) + '</p>' +
      '<ul class="mf-fatos" aria-label="Resumo"><li>Matrícula <b>000412-3</b></li><li>1ª SB / 2º GB</li><li>Pronto, equipe Alfa</li><li>Ativo</li><li>Comportamento ótimo</li></ul></header>';
  }

  function aviso() {
    var ids = Object.keys(CAMPOS).filter(function (id) { return info(id); });
    // pedido novo depois de um já concluído: o aviso fala só do novo
    if (E.momento === 'analisado' && Object.keys(extra).length) ids = ids.filter(function (id) { return extra[id]; });
    ids = ids.filter(function (id) { var i = info(id); return esperando(i) || !i.ciente; });
    if (!ids.length) return '';
    var n = { pendente: 0, analise: 0, aprovado: 0, recusado: 0 };
    ids.forEach(function (id) { n[info(id).s]++; });
    var aberto = n.pendente + n.analise > 0;
    var data = ids.some(function (id) { return !info(id).novo; }) ? '03/12' : '06/12';
    var tom = n.analise ? 'analise' : n.pendente ? 'aguarda' : n.recusado ? 'recusado' : 'aprovado';
    var partes = [];
    if (n.pendente) partes.push(frase(n.pendente, 'aguardando', 'aguardando'));
    if (n.analise) partes.push(frase(n.analise, 'em análise', 'em análise'));
    if (n.aprovado) partes.push(frase(n.aprovado, 'aprovado', 'aprovados'));
    if (n.recusado) partes.push(frase(n.recusado, 'recusado', 'recusados'));
    var titulo = aberto ? 'Seu pedido de ' + data + ': ' + frase(ids.length, 'campo', 'campos') : 'Seu pedido de ' + data + ' foi analisado em 05/12';
    var txt = partes.join(', ').replace(/, ([^,]*)$/, ' e $1') + '.' + (n.recusado ? ' O motivo da recusa está no campo.' : '') + (n.aprovado + n.recusado ? ' Marque "Ciente" em cada campo decidido para tirar a marca.' : '');
    return '<section class="mf-aviso ' + tom + '" aria-label="Seu pedido"><div><h3>' + titulo + '</h3><p>' + txt + '</p></div><ul>' + ids.map(function (id) {
      var i = info(id), c = CAMPOS[id];
      return '<li><button type="button" class="mf-ir" data-ir="' + id + '"><span>' + c.n + '</span><i class="pt ' + ({ pendente: 'aguarda', analise: 'analise', aprovado: 'aprovado', recusado: 'recusado' })[i.s] + '" aria-hidden="true"></i><span class="so-leitor">' + ({ pendente: 'aguardando', analise: 'em análise', aprovado: 'aprovado', recusado: 'recusado' })[i.s] + '</span></button></li>';
    }).join('') + '</ul></section>';
  }

  function barra() {
    if (E.p1 === 'B' && ed.ficha) return '<div class="mf-barra"><span class="mf-conta" aria-live="polite">Nada mudou ainda</span><span class="fim"><button type="button" class="botao discreto" data-cancelar>Cancelar</button><button type="button" class="botao principal" data-revisar disabled>Revisar e pedir</button></span></div>';
    var n = Object.keys(ed.rascunho).length;
    if (E.p1 === 'C' && n) return '<div class="mf-barra"><span class="mf-conta">Pedido em preparo: ' + frase(n, 'campo', 'campos') + (abertos().length ? '. Entra no pedido que já aguarda.' : '') + '</span><span class="fim"><button type="button" class="botao discreto" data-descartar>Descartar</button><button type="button" class="botao principal" data-enviar-rascunho>Pedir atualização</button></span></div>';
    return '';
  }
  function dialogo() {
    if (!ed.revisao) return '';
    return '<div class="mf-veu"><div class="dialogo" role="dialog" aria-modal="true" aria-labelledby="mf-rev-t"><h4 id="mf-rev-t">Revisar o pedido</h4><ul class="mf-rev">' + ed.revisao.map(function (m) {
      return '<li><b>' + CAMPOS[m.id].n + '</b><span>' + (m.de ? esc(m.de) : 'sem registro') + '</span>' + IC.seta + '<span class="novo">' + (m.val ? esc(m.val) : 'sem registro') + '</span></li>';
    }).join('') + '</ul>' + notaDoPedido() + '<div class="acoes"><button type="button" class="botao discreto" data-voltar>Voltar</button><button type="button" class="botao principal" data-confirmar>Pedir atualização</button></div></div></div>';
  }

  function ficha() {
    var pede = SECOES.map(secao).join('');
    var corpo = E.p2 === 'A'
      ? pede + funcional() + senha()
      : '<div class="mf-colunas"><div class="mf-pede"><p class="mf-col">O que você pode pedir</p>' + pede + '</div><div class="mf-consulta"><p class="mf-col">Só consulta</p>' + funcional() + senha() + '</div></div>';
    return '<div class="mf-tela' + (E.larg === 'celular' ? ' celular' : '') + '">' + cabecalho() + '<div class="mf-ficha org-' + E.p2 + '">' + aviso() + corpo + '</div>' + barra() + dialogo() + '</div>';
  }

  // ---------------- as escolhas no alto
  function grupo(k, chaves, ativo, rec, attr) {
    return '<div class="mf-grupo" role="radiogroup" aria-label="' + ROT[k] + '"><span class="rot">' + ROT[k] + '</span>' + chaves.map(function (x) {
      return '<button type="button" role="radio" aria-checked="' + (ativo === x) + '" ' + (attr || 'data-op') + '="' + k + ':' + x + '"' + (rec === x ? ' class="rec" title="Aprovada por você"' : '') + '>' + NOMES[k][x] + '</button>';
    }).join('') + '</div>';
  }
  function escolhas() {
    return grupo('p1', ['A', 'B', 'C'], E.p1, REC.p1) + grupo('p2', ['A', 'B'], E.p2, REC.p2) + grupo('momento', ['sem', 'aguardando', 'andamento', 'analisado'], E.momento) +
      grupo('p3', ['A', 'B', 'C'], E.p3, REC.p3) + grupo('q', ['A', 'B'], E.q, REC.q) + grupo('pdf', ['A', 'B'], E.pdf, REC.pdf) +
      '<div class="mf-grupo" role="radiogroup" aria-label="Largura"><span class="rot">Largura</span><button type="button" role="radio" aria-checked="' + (E.larg === 'larga') + '" data-larg="larga">Tela larga</button><button type="button" role="radio" aria-checked="' + (E.larg === 'celular') + '" data-larg="celular">Celular (390 px)</button></div>' +
      '<div class="mf-atalhos"><button type="button" class="botao secundario pequeno" data-rec>A versão aprovada</button><button type="button" class="botao discreto pequeno" data-recomeca>Recomeçar o exemplo</button></div>';
  }

  // ---------------- os cinco estados de perto (seção 3)
  function galeria() {
    var tel = { id: 'g', n: 'Telefone', v: '(81) 9 8765-4321' };
    var casos = [
      ['Registrado, sem pedido', null],
      ['Pedido, aguardando', { s: 'pendente', pedido: '(81) 9 9123-4567' }],
      ['Em análise', { s: 'analise', pedido: '(81) 9 9123-4567', quem: '2º Sgt QUIRINO', desde: '04/12' }],
      ['Aprovado', { s: 'aprovado', pedido: '(81) 9 9123-4567', em: '05/12' }],
      ['Recusado', { s: 'recusado', pedido: '(81) 9 9123-4567', em: '05/12', motivo: 'O número não atende. Confira e peça de novo.' }],
      ['Aprovado, depois do "Ciente"', { s: 'aprovado', pedido: '(81) 9 9123-4567', em: '05/12', ciente: true }]
    ];
    return ['A', 'B', 'C'].map(function (p) {
      return '<div class="mf-perto' + (E.p3 === p ? ' na-tela' : '') + '"><p class="t">' + NOMES.p3[p] + '</p><dl class="mf-dados uma">' + casos.map(function (k) {
        var reg = k[1] && k[1].s === 'aprovado' ? k[1].pedido : tel.v;
        return '<div class="mf-dado"><dt><span>' + k[0] + '</span></dt><dd>' + valorComEstado(tel, k[1], p, E.q, reg) + '</dd></div>';
      }).join('') + '</dl><button type="button" class="botao discreto pequeno" data-ver="p3:' + p + '">' + (E.p3 === p ? 'Na tela, no alto' : 'Ver na tela') + '</button></div>';
    }).join('');
  }

  // ---------------- até quando a marca fica (seção 3, d): decidido em 06/12, um "Ciente" em cada campo decidido
  function marcas() {
    var tel = { id: 'm1', n: 'Telefone', v: '(81) 9 8765-4321' }, cnh = { id: 'm2', n: 'CNH', v: 'B' };
    var ap = { s: 'aprovado', pedido: '(81) 9 9123-4567', em: '05/12' }, re = { s: 'recusado', pedido: 'D (e C e B pela hierarquia)', em: '05/12', motivo: 'Falta a cópia da CNH D. Entregue a cópia na 1ª SB e peça de novo.' };
    function caso(t, c, i, reg) { return '<div class="mf-dado"><dt><span>' + t + '</span></dt><dd>' + valorComEstado(c, i, E.p3, E.q, reg) + '</dd></div>'; }
    function com(i) { var o = {}; for (var k in i) o[k] = i[k]; o.ciente = true; return o; }
    return '<div class="mf-pertos"><div class="mf-perto"><p class="t">Depois da análise</p><dl class="mf-dados uma">' + caso('Telefone', tel, ap, ap.pedido) + caso('CNH', cnh, re, 'B') + '</dl></div>' +
      '<div class="mf-perto"><p class="t">Depois do "Ciente" em cada um</p><dl class="mf-dados uma">' + caso('Telefone', tel, com(ap), ap.pedido) + caso('CNH', cnh, com(re), 'B') + '</dl></div></div>';
  }

  // ---------------- a fila de quem cuida do Pecúlio
  var EUS = { QUIRINO: '2º Sgt QUIRINO', SOUZA: 'Cb SOUZA' };
  var F = { eu: 'QUIRINO', trava: 'A', hab: 'peculio', larg: 'larga', filtro: 'todos', recusando: null, assumindo: null, motivos: {}, erro: {}, feito: null };
  function filaBase() {
    return [
      { id: 'm1', posto: '3º Sgt', nome: 'ALENCAR', mat: '000412-3', lot: '1ª SB / 2º GB', em: '03/12', secoes: [
        { n: 'Identificação', campos: [{ id: 'f1', n: 'Nome completo', atual: 'Rafael Alencar Moreira', pedido: 'Rafael Alencar Moreira Filho', s: 'pendente' }] },
        { n: 'Contato', campos: [
          { id: 'f2', n: 'Telefone', atual: '(81) 9 8765-4321', pedido: '(81) 9 9123-4567', s: 'analise', quem: '2º Sgt QUIRINO', desde: '04/12' },
          { id: 'f3', n: 'E-mail pessoal', atual: null, pedido: 'rafa.alencar@exemplo.com', s: 'pendente' }] },
        { n: 'Habilitações', hab: true, campos: [{ id: 'f4', n: 'CNH', atual: 'B', pedido: 'D (e C e B pela hierarquia)', s: 'analise', quem: 'Cb SOUZA', desde: '05/12' }] }
      ] },
      { id: 'm2', posto: 'Cb', nome: 'FALCÃO', mat: '000233-7', lot: '1ª SB / 2º GB', em: '02/12', secoes: [
        { n: 'Identificação', campos: [{ id: 'f5', n: 'Sexo', atual: 'Sem informação', pedido: 'Masculino', s: 'aprovado', por: '2º Sgt QUIRINO', quando: '03/12' }] },
        { n: 'Contato', campos: [{ id: 'f6', n: 'E-mail pessoal', atual: 'falcao.cb@exemplo.com', pedido: 'falcao.bombeiro@exemplo.com', antes: 'falcao.cb2@exemplo.com', mudou: true, s: 'analise', quem: 'Cb SOUZA', desde: '03/12' }] }
      ] },
      { id: 'm3', posto: 'Sd', nome: 'BRITO', mat: '000588-1', lot: '2ª SB / 2º GB', em: '04/12', secoes: [
        { n: 'Dados pessoais', campos: [
          { id: 'f7', n: 'Endereço', atual: 'Rua do Sossego, 45, Boa Vista, Recife / PE', pedido: 'Av. Norte, 1300, ap. 12, Encruzilhada, Recife / PE', s: 'pendente' },
          { id: 'f8', n: 'RG funcional', atual: null, pedido: '98765', s: 'pendente' }] }
      ] }
    ];
  }
  var FILA = filaBase();
  function todosCampos(m) { return m.secoes.reduce(function (a, s) { return a.concat(s.campos.map(function (c) { c._sec = s; return c; })); }, []); }
  function eu() { return EUS[F.eu]; }
  function passa(c) {
    if (F.filtro === 'todos') return true;
    if (F.filtro === 'aguardando') return c.s === 'pendente';
    if (F.filtro === 'meus') return c.s === 'analise' && c.quem === eu();
    return !!c.mudou;
  }
  function contaFiltro(f) { var o = F.filtro; F.filtro = f; var n = 0; FILA.forEach(function (m) { todosCampos(m).forEach(function (c) { if (passa(c)) n++; }); }); F.filtro = o; return n; }

  function estadoNaFila(c) {
    if (c.s === 'pendente') return '<span class="mf-est aguarda">' + IC.relogio + '<span>Aguardando</span></span>';
    if (c.s === 'analise') return '<span class="mf-est analise">' + IC.lupa + '<span>Em análise por ' + (c.quem === eu() ? 'você' : c.quem) + ' desde ' + c.desde + '</span></span>';
    if (c.s === 'aprovado') return '<span class="mf-est aprovado">' + IC.visto + '<span>Aprovado por ' + (c.por === eu() ? 'você' : c.por) + ' em ' + c.quando + '. Já vale.</span></span>';
    return '<span class="mf-est recusado">' + IC.x + '<span>Recusado por ' + (c.por === eu() ? 'você' : c.por) + ' em ' + c.quando + '</span></span><small class="fl-motivo">Motivo: ' + esc(c.motivo) + '</small>';
  }
  function linhaDaFila(m, c) {
    var escalas = c._sec.hab && F.hab === 'escalas';
    var meu = c.quem === eu(), de = m.posto + ' ' + m.nome;
    var acoes = '';
    if (escalas) acoes = '<p class="fl-outro">' + IC.seta + 'Quem decide a CNH são as Escalas. Aqui é só consulta.</p>';
    else if (c.s === 'pendente' || c.s === 'analise') {
      var travado = c.s === 'analise' && !meu && F.trava === 'B';
      if (F.assumindo === c.id) {
        acoes = '<div class="fl-confirma" role="group" aria-label="Assumir a análise"><p>Assumir a análise de ' + c.n + '? ' + c.quem + ' deixa de analisar este campo e vê que você assumiu.</p><span class="fl-botoes"><button type="button" class="botao principal pequeno" data-assumir-ok="' + c.id + '">Assumir</button><button type="button" class="botao discreto pequeno" data-volta-fila>Voltar</button></span></div>';
      } else if (F.recusando === c.id) {
        var mot = F.motivos[c.id] || '';
        acoes = '<div class="fl-recusa"><label for="mot-' + c.id + '">Motivo da recusa de ' + c.n + ' (de ' + m.nome + ')</label><textarea id="mot-' + c.id + '" maxlength="300" data-motivo="' + c.id + '" rows="2">' + esc(mot) + '</textarea>' +
          '<span class="fl-cont"><span data-conta-motivo="' + c.id + '">' + mot.length + '</span> de 300</span>' + (F.erro[c.id] ? '<p class="fl-erro" role="alert">' + F.erro[c.id] + '</p>' : '') +
          '<span class="fl-botoes"><button type="button" class="botao perigoso pequeno" data-recusa-ok="' + c.id + '">Confirmar recusa</button><button type="button" class="botao discreto pequeno" data-volta-fila>Voltar</button></span></div>';
      } else if (travado) {
        acoes = '<p class="fl-trava">' + IC.cadeado + 'Só ' + c.quem + ' decide enquanto analisa.</p><span class="fl-botoes"><button type="button" class="botao secundario pequeno" data-assumir="' + c.id + '">' + IC.assumir + 'Assumir a análise</button></span>';
      } else {
        acoes = '<span class="fl-botoes"><button type="button" class="botao principal pequeno" data-aprovar="' + c.id + '" aria-label="Aprovar ' + c.n + ' de ' + de + '">' + IC.visto + 'Aprovar</button>' +
          '<button type="button" class="botao secundario pequeno" data-recusar="' + c.id + '" aria-label="Recusar ' + c.n + ' de ' + de + '">' + IC.x + 'Recusar</button>' +
          (c.s === 'pendente' ? '<button type="button" class="botao discreto pequeno" data-analisar="' + c.id + '">' + IC.lupa + 'Analisar</button>'
            : meu ? '<button type="button" class="botao discreto pequeno" data-largar="' + c.id + '">' + IC.largar + 'Largar a análise</button>'
              : '<button type="button" class="botao discreto pequeno" data-assumir="' + c.id + '">' + IC.assumir + 'Assumir a análise</button>') + '</span>';
      }
    }
    return '<li class="fl-campo s-' + c.s + (escalas ? ' de-fora' : '') + (F.feito === c.id ? ' acabou' : '') + '" data-id="' + c.id + '">' +
      '<p class="fl-nome">' + c.n + '</p>' +
      '<div class="fl-valores"><span><small>Registrado</small>' + v(c.atual) + '</span>' + IC.seta + '<span class="pedido"><small>Pedido</small>' + v(c.pedido, c.s === 'recusado' ? 'riscado' : 'forte') +
      (c.mudou ? '<small class="fl-antes">Antes pedia <s>' + esc(c.antes) + '</s></small>' : '') + '</span></div>' +
      '<div class="fl-estado">' + (c.mudou && c.s !== 'aprovado' && c.s !== 'recusado' ? '<p class="fl-mudou">' + IC.alerta + 'O militar mudou o pedido. Confira o valor novo e decida de novo.</p>' : '') + (escalas ? '' : estadoNaFila(c)) + acoes + '</div></li>';
  }
  function militarDaFila(m) {
    var cs = todosCampos(m), vis = cs.filter(passa);
    if (!vis.length) return '';
    var n = { pendente: 0, analise: 0, decid: 0 };
    cs.forEach(function (c) { if (c.s === 'pendente') n.pendente++; else if (c.s === 'analise') n.analise++; else n.decid++; });
    var acabou = !n.pendente && !n.analise;
    var conta = acabou ? '<span class="mf-est aprovado">' + IC.visto + '<span>Pedido concluído. Sai da fila.</span></span>'
      : [n.pendente ? frase(n.pendente, 'aguardando', 'aguardando') : '', n.analise ? frase(n.analise, 'em análise', 'em análise') : '', n.decid ? frase(n.decid, 'decidido', 'decididos') : ''].filter(Boolean).join(', ');
    return '<article class="fl-militar' + (acabou ? ' concluido' : '') + '" aria-label="Pedido de ' + m.posto + ' ' + m.nome + '"><header><div><h4><span class="posto">' + m.posto + '</span> ' + m.nome + '</h4><p>Matrícula ' + m.mat + '. ' + m.lot + '. Pedido em ' + m.em + '.</p></div>' +
      '<div class="fl-resumo"><span class="fl-conta">' + conta + '</span>' + (n.pendente ? '<button type="button" class="botao discreto pequeno" data-analisar-todos="' + m.id + '">' + IC.lupa + 'Analisar os que aguardam</button>' : '') + '</div></header>' +
      m.secoes.map(function (s) {
        var lis = s.campos.filter(passa);
        if (!lis.length) return '';
        return '<section class="fl-secao"><h5>' + s.n + (s.hab ? '<span class="fl-144">Quem decide: em aberto no item 144</span>' : '') + '</h5><ul>' + lis.map(function (c) { return linhaDaFila(m, c); }).join('') + '</ul></section>';
      }).join('') + '</article>';
  }
  function fila() {
    var filtros = [['todos', 'Todos'], ['aguardando', 'Aguardando'], ['meus', 'Em análise por mim'], ['mudou', 'Mudados pelo militar']];
    var lista = FILA.map(militarDaFila).join('');
    return '<div class="mf-tela fl' + (F.larg === 'celular' ? ' celular' : '') + '"><div class="mf-titulo"><h2>Atualizações pedidas</h2></div>' +
      '<p class="fl-sub">Os pedidos dos militares da 1ª SB e das unidades de baixo. Cada campo pedido é um item: aprove, recuse ou marque que está analisando.</p>' +
      '<div class="fl-filtros" role="radiogroup" aria-label="Mostrar">' + filtros.map(function (f) {
        return '<button type="button" role="radio" aria-checked="' + (F.filtro === f[0]) + '" data-filtro="' + f[0] + '">' + f[1] + ' <b>' + contaFiltro(f[0]) + '</b></button>';
      }).join('') + '</div>' + (lista || '<p class="fl-vazio">Nenhum campo neste filtro.</p>') + '</div>';
  }
  function filaEscolhas() {
    function g(rot, k, ops, rec) {
      return '<div class="mf-grupo" role="radiogroup" aria-label="' + rot + '"><span class="rot">' + rot + '</span>' + ops.map(function (o) {
        return '<button type="button" role="radio" aria-checked="' + (F[k] === o[0]) + '" data-fop="' + k + ':' + o[0] + '"' + (rec === o[0] ? ' class="rec" title="Aprovada por você"' : '') + '>' + o[1] + '</button>';
      }).join('') + '</div>';
    }
    return g('Você é', 'eu', [['QUIRINO', '2º Sgt QUIRINO'], ['SOUZA', 'Cb SOUZA']]) +
      g('4b. Em análise por outro', 'trava', [['A', 'A. Não trava'], ['B', 'B. Trava']], 'A') +
      g('Habilitações (item 144)', 'hab', [['peculio', 'O Pecúlio decide'], ['escalas', 'As Escalas decidem']]) +
      g('Largura', 'larg', [['larga', 'Tela larga'], ['celular', 'Celular (390 px)']]) +
      '<div class="mf-atalhos"><button type="button" class="botao discreto pequeno" data-recomeca-fila>Recomeçar a fila</button></div>';
  }

  // ---------------- o PDF
  function pdf() {
    function bloco(t, pares) {
      return '<section><h3>' + t + '</h3><table><tbody>' + pares.map(function (p) { return '<tr><th scope="row">' + p[0] + '</th><td>' + (p[1] ? esc(p[1]) : '<span class="nada">Sem registro</span>') + '</td></tr>'; }).join('') + '</tbody></table></section>';
    }
    function de(id) { return [CAMPOS[id].n, registrado(CAMPOS[id])]; }
    return '<div class="pdf-rola"><article class="pdf-folha" aria-label="Prévia do PDF da ficha">' +
      '<header class="pdf-cab"><img src="../img/brasao-cbmpe.png" alt=""><div><p>Governo do Estado de Pernambuco</p><p>Corpo de Bombeiros Militar de Pernambuco</p><p class="gb">2º Grupamento de Bombeiros</p></div><img src="../img/brasao-2gb.png" alt=""></header>' +
      '<div class="pdf-titulo"><h2>Ficha do militar</h2><p><b>3º Sgt ALENCAR</b>, matrícula 000412-3</p></div>' +
      '<div class="pdf-corpo">' +
      bloco('Identificação', [de('nomeCompleto'), de('nomeGuerra'), de('sexo')]) +
      bloco('Situação funcional', FUNCIONAL) +
      bloco('Contato', [de('telefone'), de('email'), de('emailPessoal')]) +
      bloco('Dados pessoais', [de('nascimento'), de('cpf'), de('rg'), de('endereco')]) +
      bloco('Habilitações', [de('motorista'), de('cnh')]) +
      '</div><footer class="pdf-pe"><p>Emitida pelo próprio militar em 06/12/2026, às 14h32, no Sistema de Gestão do 2º GB. Traz os dados registrados nesse momento; pedidos de atualização que aguardam análise não entram.</p><p class="pag">Página 1 de 1</p></footer></article></div>';
  }

  // ---------------- desenhar
  function q(s) { return document.querySelector(s); }
  function desenha() {
    q('[data-escolhas]').innerHTML = escolhas();
    q('[data-ficha]').innerHTML = ficha();
    q('[data-galeria]').innerHTML = galeria();
    q('[data-marcas]').innerHTML = marcas();
    q('[data-pdf-folha]').innerHTML = pdf();
    document.querySelectorAll('[data-ver]').forEach(function (b) {
      if (b.closest('.mf-perto')) return;
      var x = b.getAttribute('data-ver').split(':'), ativo = E[x[0]] === x[1];
      b.textContent = ativo ? 'Na tela, no alto' : 'Ver na tela';
      b.closest('.mf-alt').classList.toggle('na-tela', ativo);
    });
    atualizaConta();
  }
  function desenhaFila() {
    q('[data-fila-escolhas]').innerHTML = filaEscolhas();
    q('[data-fila]').innerHTML = fila();
    F.feito = null;
  }

  function atualizaConta() {
    var raiz = q('[data-ficha]'), muds = mudancasEm(raiz), n = muds.length;
    raiz.querySelectorAll('.mf-conta').forEach(function (el) { if (!el.closest('.mf-barra') || E.p1 === 'B') el.textContent = n ? frase(n, 'mudança', 'mudanças') + ' para pedir' : 'Nada mudou ainda'; });
    raiz.querySelectorAll('[data-pedir],[data-revisar]').forEach(function (b) { b.disabled = !n; });
  }

  function avisa(t) {
    var a = q('[data-aviso]');
    a.textContent = t; a.hidden = false;
    clearTimeout(avisa._t); avisa._t = setTimeout(function () { a.hidden = true; }, 3600);
  }
  function enviar(muds) {
    var tinha = abertos().length;
    muds.forEach(function (m) { extra[m.id] = { pedido: m.val || null }; });
    ed = { secao: null, ficha: false, campo: null, rascunho: {}, revisao: null };
    desenha();
    muds.forEach(function (m) { var el = document.getElementById('mf-' + m.id); if (el) el.classList.add('acabou'); });
    var total = abertos().length;
    avisa(tinha ? 'Pedido atualizado: agora são ' + frase(total, 'campo', 'campos') + ' esperando a decisão.' : 'Pedido enviado. Aguarde a análise de quem cuida do Pecúlio.');
  }
  function acharCampo(id) { var achado = null; FILA.forEach(function (m) { todosCampos(m).forEach(function (c) { if (c.id === id) achado = { m: m, c: c }; }); }); return achado; }

  document.addEventListener('input', function (e) {
    if (e.target.closest('[data-ficha]')) atualizaConta();
    var mot = e.target.getAttribute && e.target.getAttribute('data-motivo');
    if (mot) { F.motivos[mot] = e.target.value; var c = q('[data-conta-motivo="' + mot + '"]'); if (c) c.textContent = e.target.value.length; }
  });
  document.addEventListener('change', function (e) { if (e.target.closest('[data-ficha]')) atualizaConta(); });

  document.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!e.target.closest('.mf-toca')) document.querySelectorAll('.mf-det').forEach(function (d) { d.hidden = true; d.previousElementSibling.setAttribute('aria-expanded', 'false'); });
    if (!e.target.closest('.mf-menu-mais')) document.querySelectorAll('.mf-menu').forEach(function (m) { m.hidden = true; });
    if (!b) return;
    var a = function (n) { return b.getAttribute(n); };
    // as escolhas
    if (a('data-ciente')) {
      var cid = a('data-ciente'); if (!CAMPOS[cid]) return;
      var dd = document.getElementById('mf-' + cid);
      var feito = function () {
        cientes[cid] = true; desenha();
        var prox = q('[data-ficha] [data-ciente]'); if (prox) prox.focus(); else { var tit = q('[data-ficha] .mf-titulo h2'); if (tit) { tit.tabIndex = -1; tit.focus(); } }
      };
      if (dd && !matchMedia('(prefers-reduced-motion: reduce)').matches) { dd.classList.add('saindo'); setTimeout(feito, 200); } else feito();
      return;
    }
    if (a('data-op')) { var x = a('data-op').split(':'); if (x[0] === 'momento') cientes = {}; E[x[0]] = x[1]; ed = { secao: null, ficha: false, campo: null, rascunho: {}, revisao: null }; desenha(); return; }
    if (a('data-larg')) { E.larg = a('data-larg'); desenha(); return; }
    if (b.hasAttribute('data-rec')) { for (var k in REC) E[k] = REC[k]; desenha(); return; }
    if (b.hasAttribute('data-recomeca')) { extra = {}; cientes = {}; ed = { secao: null, ficha: false, campo: null, rascunho: {}, revisao: null }; desenha(); return; }
    if (a('data-ver')) { var y = a('data-ver').split(':'); E[y[0]] = y[1]; desenha(); q('#tela').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
    // a ficha
    if (a('data-editar')) { ed.secao = a('data-editar'); desenha(); var f = q('[data-secao="' + ed.secao + '"] [data-campo]'); if (f) (f.querySelector('input') || f).focus(); return; }
    if (b.hasAttribute('data-ficha-inteira')) { ed.ficha = true; desenha(); var g = q('[data-ficha] [data-campo]'); if (g) g.focus(); return; }
    if (b.hasAttribute('data-cancelar')) { var volta = ed.secao; ed = { secao: null, ficha: false, campo: null, rascunho: {}, revisao: null }; desenha(); var bt = volta && q('[data-editar="' + volta + '"]'); if (bt) bt.focus(); return; }
    if (b.hasAttribute('data-pedir')) { var muds = mudancasEm(b.closest('.mf-secao')); if (muds.length) enviar(muds); return; }
    if (b.hasAttribute('data-revisar')) { ed.revisao = mudancasEm(q('[data-ficha]')); if (ed.revisao.length) { desenha(); q('[data-confirmar]').focus(); } return; }
    if (b.hasAttribute('data-voltar')) { var r = ed.revisao; ed.revisao = null; desenha(); r.forEach(function (m) { var el = q('#in-' + m.id); if (el) { if (el.classList.contains('mf-cnh')) { el.querySelectorAll('input').forEach(function (i) { i.checked = cnhLetras(m.val).indexOf(i.value) >= 0; }); } else el.value = m.val; } }); atualizaConta(); return; }
    if (b.hasAttribute('data-confirmar')) { enviar(ed.revisao); return; }
    if (a('data-mudar')) { ed.campo = a('data-mudar'); desenha(); var h = q('#in-' + ed.campo); if (h) (h.querySelector ? (h.querySelector('input') || h) : h).focus(); return; }
    if (b.hasAttribute('data-fecha-campo')) { var cid = ed.campo; ed.campo = null; desenha(); var mb = q('[data-mudar="' + cid + '"]'); if (mb) mb.focus(); return; }
    if (a('data-por')) {
      var id = a('data-por'), el = q('#in-' + id), val = ler(el), orig = mostrado(CAMPOS[id]) || '';
      if (CAMPOS[id].tipo === 'cnh') orig = cnhTexto(cnhLetras(orig)) || '';
      if (val !== orig) ed.rascunho[id] = val; else delete ed.rascunho[id];
      ed.campo = null; desenha(); return;
    }
    if (b.hasAttribute('data-descartar')) { ed.rascunho = {}; desenha(); return; }
    if (b.hasAttribute('data-enviar-rascunho')) { enviar(Object.keys(ed.rascunho).map(function (id) { return { id: id, val: ed.rascunho[id] }; })); return; }
    if (a('data-ir')) { var alvo = document.getElementById('mf-' + a('data-ir')); if (alvo) { alvo.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); alvo.classList.remove('acabou'); void alvo.offsetWidth; alvo.classList.add('acabou'); } return; }
    if (b.hasAttribute('data-det')) { var d = b.nextElementSibling, abre = d.hidden; d.hidden = !abre; b.setAttribute('aria-expanded', String(abre)); return; }
    if (b.hasAttribute('data-mais')) { var mn = b.nextElementSibling; mn.hidden = !mn.hidden; b.setAttribute('aria-expanded', String(!mn.hidden)); return; }
    if (b.hasAttribute('data-pdf')) { avisa('Ficha gerada: Ficha-ALENCAR-000412-3.pdf. A prévia está na seção 5.'); return; }
    // a fila
    if (a('data-fop')) { var z = a('data-fop').split(':'); F[z[0]] = z[1]; F.recusando = F.assumindo = null; desenhaFila(); return; }
    if (b.hasAttribute('data-recomeca-fila')) { FILA = filaBase(); F.recusando = F.assumindo = null; F.motivos = {}; F.erro = {}; F.filtro = 'todos'; desenhaFila(); return; }
    if (a('data-filtro')) { F.filtro = a('data-filtro'); desenhaFila(); return; }
    var x2;
    if (a('data-aprovar')) { x2 = acharCampo(a('data-aprovar')); x2.c.s = 'aprovado'; x2.c.por = eu(); x2.c.quando = '06/12'; x2.c.mudou = false; F.feito = x2.c.id; desenhaFila(); avisa(x2.c.n + ' de ' + x2.m.nome + ' aprovado. Já vale na ficha.'); return; }
    if (a('data-recusar')) { F.recusando = a('data-recusar'); F.assumindo = null; desenhaFila(); var t = q('#mot-' + F.recusando); if (t) t.focus(); return; }
    if (a('data-recusa-ok')) {
      x2 = acharCampo(a('data-recusa-ok')); var mot = (F.motivos[x2.c.id] || '').trim();
      if (!mot) { F.erro[x2.c.id] = 'Diga o motivo da recusa.'; desenhaFila(); q('#mot-' + x2.c.id).focus(); return; }
      x2.c.s = 'recusado'; x2.c.por = eu(); x2.c.quando = '06/12'; x2.c.motivo = mot; x2.c.mudou = false; F.recusando = null; delete F.erro[x2.c.id]; F.feito = x2.c.id; desenhaFila(); avisa(x2.c.n + ' de ' + x2.m.nome + ' recusado. O militar vê o motivo na ficha.'); return;
    }
    if (b.hasAttribute('data-volta-fila')) { F.recusando = F.assumindo = null; desenhaFila(); return; }
    if (a('data-analisar')) { x2 = acharCampo(a('data-analisar')); x2.c.s = 'analise'; x2.c.quem = eu(); x2.c.desde = '06/12'; desenhaFila(); avisa('Você está analisando ' + x2.c.n + ' de ' + x2.m.nome + '. O setor vê.'); return; }
    if (a('data-largar')) { x2 = acharCampo(a('data-largar')); x2.c.s = 'pendente'; x2.c.quem = null; desenhaFila(); avisa('Você largou a análise de ' + x2.c.n + '. Ele volta a aguardar.'); return; }
    if (a('data-assumir')) {
      x2 = acharCampo(a('data-assumir'));
      if (F.trava === 'B') { F.assumindo = x2.c.id; F.recusando = null; desenhaFila(); return; }
      var antes = x2.c.quem; x2.c.quem = eu(); x2.c.desde = '06/12'; desenhaFila(); avisa('Você assumiu a análise de ' + x2.c.n + '. ' + antes + ' vê que você assumiu.'); return;
    }
    if (a('data-assumir-ok')) { x2 = acharCampo(a('data-assumir-ok')); var ant = x2.c.quem; x2.c.quem = eu(); x2.c.desde = '06/12'; F.assumindo = null; desenhaFila(); avisa('Você assumiu a análise de ' + x2.c.n + '. ' + ant + ' vê que você assumiu.'); return; }
    if (a('data-analisar-todos')) { var mm = FILA.filter(function (m) { return m.id === a('data-analisar-todos'); })[0]; var nn = 0; todosCampos(mm).forEach(function (c) { if (c.s === 'pendente') { c.s = 'analise'; c.quem = eu(); c.desde = '06/12'; nn++; } }); desenhaFila(); avisa('Você está analisando ' + frase(nn, 'campo', 'campos') + ' de ' + mm.nome + '.'); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (ed.revisao) { ed.revisao = null; desenha(); return; }
    var aberto = document.querySelector('.mf-det:not([hidden])');
    if (aberto) { aberto.hidden = true; aberto.previousElementSibling.setAttribute('aria-expanded', 'false'); aberto.previousElementSibling.focus(); return; }
    var menu = document.querySelector('.mf-menu:not([hidden])');
    if (menu) { menu.hidden = true; menu.previousElementSibling.focus(); }
  });

  desenha();
  desenhaFila();
  window.MinhaFicha = { E: E, F: F, desenha: desenha, desenhaFila: desenhaFila };
})();
