// Área "Ficha do Pecúlio e notas do militar" do Manual (item 48 do pool da VALIDAÇÃO).
// A ficha do Pecúlio no estilo da Minha ficha (item 146), com os pedidos do militar no campo, as notas com prazo e o lembrete nas Missões. Nomes e matrículas fictícios.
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
    seta: svg('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
    voltar: svg('<path d="m15 18-6-6 6-6"/>'),
    assumir: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>'),
    largar: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 11h-6"/>'),
    nota: svg('<path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5Z"/><path d="M15 3v6h6"/><path d="M7 13h6"/><path d="M7 17h9"/>'),
    pessoa: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>'),
    unidade: svg('<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 21v-4h6v4"/><path d="M8 7h.01M12 7h.01M16 7h.01M8 11h.01M12 11h.01M16 11h.01"/>'),
    mais: svg('<path d="M5 12h14"/><path d="M12 5v14"/>'),
    fechar: svg('<path d="m6 9 6 6 6-6"/>'),
    historico: svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>')
  };

  var HOJE = '2026-12-06';
  var DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  var MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  function data(iso) { return new Date(iso + 'T12:00:00Z'); }
  function ddmm(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }
  // o prazo como as Missões dizem: no mês corrente, o dia da semana e o dia ("sexta, 11"); fora dele, "11/1"
  function prazoPorExtenso(iso) {
    var d = Number(iso.slice(8, 10));
    return iso.slice(0, 7) === HOJE.slice(0, 7) ? DIAS[data(iso).getUTCDay()] + ', ' + d : d + '/' + Number(iso.slice(5, 7));
  }
  function diasAte(iso) { return Math.round((data(iso) - data(HOJE)) / 864e5); }
  function atrasada(n) { return !!n.prazo && n.prazo < HOJE; }

  // ---------------- quem usa a ficha
  var EUS = {
    QUIRINO: { nome: '2º Sgt QUIRINO', peculio: true, escala: false, unidades: ['u-1sb'] },
    SOUZA: { nome: 'Cb SOUZA', peculio: false, escala: true, unidades: ['e-1sb'] }
  };
  function eu() { return EUS[E.eu]; }

  // ---------------- as escolhas
  var REC = { org: 'B', lugar: 'A', escrever: 'B' };   // a versão aprovada pelo usuário em 06/12
  var E = { org: 'B', lugar: 'A', escrever: 'B', aberta: 'peculio', eu: 'QUIRINO', larg: 'larga' };
  var NOMES = {
    org: { A: 'A. Duas colunas', B: 'B. Uma coluna com sumário' },
    lugar: { A: 'A. Faixa no alto', B: 'B. Seção da coluna' },
    escrever: { A: 'A. No lugar', B: 'B. Numa janela' },
    aberta: { peculio: 'Pelo Pecúlio', escalas: 'Pelas Escalas' },
    eu: { QUIRINO: '2º Sgt QUIRINO, cuida do Pecúlio', SOUZA: 'Cb SOUZA, Auxiliar administrativo' }
  };
  var ROT = { org: '1. Organização', lugar: '2. Lugar da nota', escrever: '3. Escrever a nota', aberta: 'Ficha aberta', eu: 'Você é' };

  // ---------------- a ficha do exemplo
  function secoesBase() {
    return [
      { id: 'identificacao', n: 'Identificação', dono: 'peculio', col: 'dados', campos: [
        { id: 'nomeCompleto', n: 'Nome completo', v: 'Rafael Alencar Moreira', largo: true },
        { id: 'nomeGuerra', n: 'Nome de guerra', v: 'ALENCAR' },
        { id: 'sexo', n: 'Sexo', v: 'Masculino', tipo: 'sexo' },
        { id: 'posto', n: 'Posto-graduação', v: '3º Sargento' },
        { id: 'funcao', n: 'Função', v: 'Chefe de guarnição' },
        { id: 'antiguidade', n: 'Antiguidade', v: '214' } ] },
      { id: 'contato', n: 'Contato', dono: 'peculio', col: 'dados', campos: [
        { id: 'telefone', n: 'Telefone', v: '(81) 9 8765-4321' },
        { id: 'email', n: 'E-mail institucional', v: 'r.alencar@exemplo.pe.gov.br' },
        { id: 'emailPessoal', n: 'E-mail pessoal', v: null } ] },
      { id: 'dados_pessoais', n: 'Dados pessoais', dono: 'peculio', col: 'dados', soPeculio: true, campos: [
        { id: 'nascimento', n: 'Nascimento', v: '14/03/1991' },
        { id: 'cpf', n: 'CPF', v: '111.444.777-35' },
        { id: 'rg', n: 'RG funcional', v: '12345' },
        { id: 'endereco', n: 'Endereço', v: 'Rua das Acácias, 120, ap. 302, Casa Amarela, Recife / PE, 52070-000', largo: true } ] },
      { id: 'habilitacoes', n: 'Habilitações', dono: 'escala', col: 'dados', campos: [
        { id: 'motorista', n: 'No quadro de motoristas', v: 'Sim', tipo: 'simnao' },
        { id: 'cnh', n: 'CNH', v: 'B', tipo: 'cnh' } ] },
      { id: 'voluntariado', n: 'Voluntariado', dono: 'peculio', col: 'dados', campos: [
        { id: 'pjes', n: 'Voluntário PJES', v: 'Sim', tipo: 'simnao' },
        { id: 'processo', n: 'Número do processo', v: '2026.0418' },
        { id: 'conferido', n: 'Conferido', v: 'Por 2º Sgt QUIRINO em 02/12', fixo: true } ] },
      { id: 'comportamento', n: 'Comportamento', dono: 'peculio', col: 'situacao', soPeculio: true, campos: [
        { id: 'comport', n: 'Comportamento', v: 'Ótimo', tipo: 'comport' },
        { id: 'boletim', n: 'Boletim', v: '212/2026' } ] }
    ];
  }
  var SECOES, CAMPOS;
  function indexa() { CAMPOS = {}; SECOES.forEach(function (s) { s.campos.forEach(function (c) { c.secao = s; CAMPOS[c.id] = c; }); }); }

  // o pedido do militar, de 03/12
  function pedidosBase() {
    return {
      nomeCompleto: { pedido: 'Rafael Alencar Moreira Filho', s: 'analise', quem: '2º Sgt QUIRINO', desde: '04/12' },
      telefone: { pedido: '(81) 9 9123-4567', s: 'pendente' },
      emailPessoal: { pedido: 'rafa.alencar@exemplo.com', s: 'pendente' }
    };
  }

  // as notas
  var SUGESTOES = [
    { chave: 'SOUZA', t: 'Cb SOUZA', tipo: 'pessoa', sub: 'Auxiliar administrativo, 1ª SB' },
    { chave: 'QUIRINO', t: '2º Sgt QUIRINO', tipo: 'pessoa', sub: 'Pecúlio, 1ª SB' },
    { chave: 'MACEDO', t: '1º Sgt MACEDO', tipo: 'pessoa', sub: 'Pecúlio, 2º GB' },
    { chave: 'FALCAO', t: 'Cb FALCÃO', tipo: 'pessoa', sub: 'Auxiliar administrativo, 2ª SB' },
    { chave: 'u-1sb', t: 'Pecúlio da 1ª SB', tipo: 'unidade', sub: 'Quem cuida do Pecúlio na 1ª SB', pessoas: 2 },
    { chave: 'u-2sb', t: 'Pecúlio da 2ª SB', tipo: 'unidade', sub: 'Quem cuida do Pecúlio na 2ª SB', pessoas: 1 },
    { chave: 'u-2gb', t: 'Pecúlio do 2º GB', tipo: 'unidade', sub: 'Quem cuida do Pecúlio no 2º GB', pessoas: 2 },
    { chave: 'e-1sb', t: 'Escalante da 1ª SB', tipo: 'unidade', sub: 'Quem escala na 1ª SB', pessoas: 2 },
    { chave: 'e-2sb', t: 'Escalante da 2ª SB', tipo: 'unidade', sub: 'Quem escala na 2ª SB', pessoas: 1 }
  ];
  function sug(chave) { return SUGESTOES.filter(function (s) { return s.chave === chave; })[0]; }
  function lembrado(chave, feito) { var s = sug(chave); return { chave: chave, t: s.t, tipo: s.tipo, pessoas: s.pessoas || 1, feitos: feito ? 1 : 0, feito: feito || null }; }
  function notasBase() {
    return {
      abertas: [
        { id: 'n1', texto: 'Pedir a cópia da certidão de casamento para trocar o nome completo. Sem ela, o pedido do militar não pode ser aprovado.', autor: 'QUIRINO', em: '03/12', prazo: '2026-12-11', modulo: 'peculio',
          lembra: [lembrado('SOUZA'), (function () { var l = lembrado('u-2gb'); l.feitos = 1; return l; })()] },
        { id: 'n2', texto: 'Conferir o processo do PJES antes de fechar a escala de dezembro.', autor: 'SOUZA', em: '01/12', prazo: '2026-12-04', modulo: 'peculio',
          lembra: [lembrado('QUIRINO')] },
        { id: 'n3', texto: 'Conferir com o Pecúlio o atestado médico: ele não pode ser escalado à noite até o dia 15.', autor: 'SOUZA', em: '05/12', prazo: '2026-12-10', modulo: 'escalas',
          lembra: [lembrado('u-1sb')] }
      ],
      encerradas: [
        { id: 'n0', texto: 'Atualizar o endereço depois da mudança de casa.', autor: 'QUIRINO', em: '10/11', prazo: '2026-11-20', modulo: 'peculio', por: '2º Sgt QUIRINO', quando: '18/11', como: 'Endereço novo registrado.', lembra: [lembrado('SOUZA', '12/11')] }
      ]
    };
  }

  // o estado da demonstração
  var PEDIDOS, NOTAS, seq;
  var ed, form, encerrando, recusando, motivos, erroMotivo, historicoAberto, feitoCampo, notaNova;
  function recomeca() {
    SECOES = secoesBase(); indexa(); PEDIDOS = pedidosBase(); NOTAS = notasBase(); seq = 4;
    ed = { secao: null }; form = null; encerrando = null; recusando = null; motivos = {}; erroMotivo = {}; historicoAberto = false; feitoCampo = null; notaNova = null;
  }
  recomeca();

  function frase(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  function v(x, cls) { return '<span class="mf-v' + (cls ? ' ' + cls : '') + '">' + (x ? esc(x) : '<span class="nada">Sem registro</span>') + '</span>'; }
  function peculio() { return E.aberta === 'peculio'; }
  function podeMudar(s) { return s.dono === 'escala' ? eu().escala : eu().peculio; }
  function nomeDe(chave) { return EUS[chave] ? EUS[chave].nome : chave; }

  // ---------------- a edição de uma seção (grava direto)
  var CADEIA = { E: ['D', 'C', 'B'], D: ['C', 'B'], C: ['B'], B: [], A: [] };
  function cnhLetras(t) { return t ? t.split(' (')[0].split(', ') : []; }
  function cnhTexto(l) {
    if (!l.length) return null;
    var por = [];
    l.forEach(function (x) { CADEIA[x].forEach(function (y) { if (l.indexOf(y) < 0 && por.indexOf(y) < 0) por.push(y); }); });
    return l.join(', ') + (por.length ? ' (e ' + por.join(' e ') + ' pela hierarquia)' : '');
  }
  function opcoes(lista, val) { return lista.map(function (o) { return '<option value="' + o[0] + '"' + ((val || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join(''); }
  function entrada(c) {
    var val = c.v, a = ' id="in-' + c.id + '" data-campo="' + c.id + '" data-orig="' + esc(val || '') + '"';
    if (c.tipo === 'sexo') return '<select class="mf-sel"' + a + '>' + opcoes([['', 'Sem informação'], ['Masculino', 'Masculino'], ['Feminino', 'Feminino']], val) + '</select>';
    if (c.tipo === 'simnao') return '<select class="mf-sel"' + a + '>' + opcoes([['Sim', 'Sim'], ['Não', 'Não']], val) + '</select>';
    if (c.tipo === 'comport') return '<select class="mf-sel"' + a + '>' + opcoes([['', 'Sem informação'], ['Excepcional', 'Excepcional'], ['Ótimo', 'Ótimo'], ['Bom', 'Bom'], ['Insuficiente', 'Insuficiente'], ['Mau', 'Mau']], val) + '</select>';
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
    if (!raiz) return out;
    raiz.querySelectorAll('[data-campo][data-orig]').forEach(function (el) {
      var val = ler(el), orig = el.getAttribute('data-orig');
      if (el.classList.contains('mf-cnh')) orig = cnhTexto(cnhLetras(orig)) || '';
      if (val !== orig) out.push({ id: el.getAttribute('data-campo'), val: val });
    });
    return out;
  }

  // ---------------- o pedido do militar, no campo
  function estadoDoPedido(p) {
    if (p.s === 'pendente') return '<span class="mf-est aguarda">' + IC.relogio + '<span>Aguardando</span></span>';
    return '<span class="mf-est analise">' + IC.lupa + '<span>Em análise por ' + (p.quem === eu().nome ? 'você' : p.quem) + ' desde ' + p.desde + '</span></span>';
  }
  function pedidoNoCampo(c) {
    var p = PEDIDOS[c.id];
    if (!p || !peculio()) return '';
    var acoes;
    if (!eu().peculio) acoes = '<p class="pf-quem">Quem cuida do Pecúlio decide.</p>';
    else if (recusando === c.id) {
      var mot = motivos[c.id] || '';
      acoes = '<div class="fl-recusa"><label for="mot-' + c.id + '">Motivo da recusa de ' + c.n + '</label><textarea id="mot-' + c.id + '" maxlength="300" data-motivo="' + c.id + '" rows="2">' + esc(mot) + '</textarea>' +
        '<span class="fl-cont"><span data-conta-motivo="' + c.id + '">' + mot.length + '</span> de 300</span>' + (erroMotivo[c.id] ? '<p class="fl-erro" role="alert">' + erroMotivo[c.id] + '</p>' : '') +
        '<span class="fl-botoes"><button type="button" class="botao perigoso pequeno" data-recusa-ok="' + c.id + '">Confirmar recusa</button><button type="button" class="botao discreto pequeno" data-volta-pedido>Voltar</button></span></div>';
    } else {
      var meu = p.s === 'analise' && p.quem === eu().nome;
      acoes = '<span class="fl-botoes"><button type="button" class="botao principal pequeno" data-aprovar="' + c.id + '" aria-label="Aprovar o ' + c.n + ' pedido">' + IC.visto + 'Aprovar</button>' +
        '<button type="button" class="botao secundario pequeno" data-recusar="' + c.id + '" aria-label="Recusar o ' + c.n + ' pedido">' + IC.x + 'Recusar</button>' +
        (p.s === 'pendente' ? '<button type="button" class="botao discreto pequeno" data-analisar="' + c.id + '">' + IC.lupa + 'Analisar</button>'
          : meu ? '<button type="button" class="botao discreto pequeno" data-largar="' + c.id + '">' + IC.largar + 'Largar a análise</button>'
            : '<button type="button" class="botao discreto pequeno" data-assumir="' + c.id + '">' + IC.assumir + 'Assumir a análise</button>') + '</span>';
    }
    return '<div class="pf-pedido s-' + p.s + '"><p class="pf-pediu"><small>O militar pediu</small>' + v(p.pedido, 'forte') + '</p>' + estadoDoPedido(p) + acoes + '</div>';
  }
  function avisoDoPedido() {
    if (!peculio()) return '';
    var ids = Object.keys(PEDIDOS);
    if (!ids.length) return '';
    var n = { pendente: 0, analise: 0 };
    ids.forEach(function (id) { n[PEDIDOS[id].s]++; });
    var partes = [];
    if (n.pendente) partes.push(frase(n.pendente, 'aguardando', 'aguardando'));
    if (n.analise) partes.push(frase(n.analise, 'em análise', 'em análise'));
    var txt = partes.join(' e ') + '. ' + (eu().peculio ? 'Aprove ou recuse em cada campo, ou na fila "Atualizações pedidas".' : 'Quem cuida do Pecúlio decide cada campo.');
    return '<section class="mf-aviso ' + (n.analise ? 'analise' : 'aguarda') + '" aria-label="Pedido do militar"><div><h3>O militar pediu atualização de ' + frase(ids.length, 'campo', 'campos') + ', em 03/12</h3><p>' + txt + '</p></div><ul>' + ids.map(function (id) {
      var p = PEDIDOS[id];
      return '<li><button type="button" class="mf-ir" data-ir="' + id + '"><span>' + CAMPOS[id].n + '</span><i class="pt ' + (p.s === 'pendente' ? 'aguarda' : 'analise') + '" aria-hidden="true"></i><span class="so-leitor">' + (p.s === 'pendente' ? 'aguardando' : 'em análise') + '</span></button></li>';
    }).join('') + '</ul></section>';
  }

  // ---------------- as seções
  function dado(c) {
    return '<div class="mf-dado' + (c.largo ? ' largo' : '') + (feitoCampo === c.id ? ' acabou' : '') + '" id="pf-' + c.id + '"><dt><span>' + c.n + '</span></dt><dd>' + v(c.v) + pedidoNoCampo(c) + '</dd></div>';
  }
  function cabecaDaSecao(s, extra) {
    var editando = ed.secao === s.id, acao;
    if (editando) acao = '<span class="mf-editando">' + IC.lapis + 'Editando</span>';
    else if (podeMudar(s)) acao = '<button type="button" class="botao secundario pequeno" data-editar="' + s.id + '"' + (ed.secao ? ' disabled title="Termine a seção que está editando"' : '') + '>' + IC.lapis + 'Editar</button>';
    else acao = '<span class="mf-so">' + IC.cadeado + (s.dono === 'escala' ? 'Quem muda: as Escalas' : 'Quem muda: o Pecúlio') + '</span>';
    return '<header><h3>' + s.n + '</h3>' + (extra || '') + acao + '</header>';
  }
  function secao(s) {
    var editando = ed.secao === s.id, corpo;
    if (editando) {
      corpo = '<div class="mf-form">' + s.campos.map(function (c) {
        if (c.fixo) return '<div class="campo"><span class="rot">' + c.n + '</span><span class="pf-fixo">' + esc(c.v) + '</span><span class="ajuda">Mudar a caixa ou o processo desmarca o "Conferido".</span></div>';
        var p = PEDIDOS[c.id] && peculio() ? '<span class="ajuda">O militar pediu ' + esc(PEDIDOS[c.id].pedido) + '. Salvar aqui não decide o pedido.</span>' : '';
        return '<div class="campo' + (c.largo ? ' largo' : '') + '"><label for="in-' + c.id + '">' + c.n + '</label>' + entrada(c) + p + '</div>';
      }).join('') + '</div><div class="mf-acoes"><button type="button" class="botao principal" data-salvar disabled>Salvar</button><button type="button" class="botao discreto" data-cancelar>Cancelar</button><span class="mf-conta" aria-live="polite">Nada mudou ainda</span></div>';
    } else corpo = '<dl class="mf-dados">' + s.campos.map(dado).join('') + '</dl>';
    return '<section class="mf-secao' + (editando ? ' editando' : '') + '" id="pf-sec-' + s.id + '" data-secao="' + s.id + '" aria-label="' + s.n + '">' + cabecaDaSecao(s) + corpo + '</section>';
  }
  function situacao() {
    var dados = [['Lotação', '1ª SB / 2º GB'], ['Equipe', 'Alfa'], ['Jornada', 'Pronto'], ['Quadro', 'QBMG'], ['Situação', 'Ativo']];
    if (peculio()) dados.push(['Abono de permanência', 'Não']);
    var acao = eu().peculio ? '<button type="button" class="botao secundario pequeno" data-hoje="Alterar situação">' + IC.lapis + 'Alterar situação</button>' : '<span class="mf-so">' + IC.cadeado + 'Quem muda: o Pecúlio</span>';
    var hist = [['01/03/2025', 'Hoje', '1ª SB / 2º GB, Alfa, Pronto', 'Cb SOUZA'], ['10/01/2023', '28/02/2025', '2ª SB / 2º GB, Bravo, Pronto', '2º Sgt QUIRINO'], ['02/05/2019', '09/01/2023', '2ª SB / 2º GB, Adm', 'Primeiro registro']];
    return '<section class="mf-secao" id="pf-sec-situacao" aria-label="Situação de hoje"><header><h3>Situação de hoje</h3>' + acao + '</header>' +
      '<dl class="mf-dados pf-curtos">' + dados.map(function (d) { return '<div class="mf-dado"><dt><span>' + d[0] + '</span></dt><dd>' + v(d[1]) + '</dd></div>'; }).join('') + '</dl>' +
      '<button type="button" class="pf-abre" aria-expanded="' + historicoAberto + '" data-historico>' + IC.historico + '<span>Histórico de rastreio</span>' + IC.fechar + '</button>' +
      (historicoAberto ? '<ol class="pf-hist">' + hist.map(function (h) { return '<li><b>' + h[0] + ' a ' + h[1] + '</b><span>' + h[2] + '</span><small>' + (h[3] === 'Primeiro registro' ? h[3] : 'Por ' + h[3]) + '</small></li>'; }).join('') + '</ol>' : '') + '</section>';
  }
  function afastamentos() {
    var acao = eu().peculio ? '<button type="button" class="botao secundario pequeno" data-hoje="Incluir afastamento">' + IC.mais + 'Incluir</button>' : '<span class="mf-so">' + IC.cadeado + 'Quem muda: o Pecúlio</span>';
    return '<section class="mf-secao" id="pf-sec-afastamentos" aria-label="Afastamentos"><header><h3>Afastamentos</h3>' + acao + '</header>' +
      '<ul class="pf-lista"><li><b>Férias</b><span>05/01/2027 a 03/02/2027</span>' + (peculio() ? '<small>Boletim 230/2026</small>' : '') + '</li><li><b>Dispensa médica</b><span>12/08/2026 a 14/08/2026</span>' + (peculio() ? '<small>Boletim 150/2026</small>' : '') + '</li></ul></section>';
  }
  function acesso() {
    var acao = eu().peculio ? '<span class="pf-botoes"><button type="button" class="botao secundario pequeno" data-hoje="Gerar senha provisória">Senha provisória</button></span>' : '<span class="mf-so">' + IC.cadeado + 'Quem muda: o Pecúlio</span>';
    return '<section class="mf-secao" id="pf-sec-acesso" aria-label="Acesso ao sistema"><header><h3>Acesso ao sistema</h3>' + acao + '</header>' +
      '<dl class="mf-dados pf-curtos"><div class="mf-dado"><dt><span>Conta</span></dt><dd>' + v('Ativa') + '</dd></div><div class="mf-dado"><dt><span>Níveis de acesso</span></dt><dd>' + v('Só o de militar') + '</dd></div></dl></section>';
  }

  // ---------------- as notas
  function folha(n) {
    if (!n.prazo) return '<span class="nt-folha sem" aria-hidden="true"><b>&ndash;</b><span>sem prazo</span></span>';
    return '<span class="nt-folha" aria-hidden="true"><b>' + Number(n.prazo.slice(8, 10)) + '</b><span>' + MESES[Number(n.prazo.slice(5, 7)) - 1] + '</span></span>';
  }
  function linhaDoPrazo(n) {
    if (!n.prazo) return 'Sem prazo.';
    if (n.encerrada) return 'Prazo: ' + ddmm(n.prazo) + '.';
    var d = diasAte(n.prazo);
    if (d < 0) return 'O prazo era ' + prazoPorExtenso(n.prazo) + '.';
    return 'Prazo: ' + prazoPorExtenso(n.prazo) + (d === 0 ? ', hoje.' : ', ' + (d === 1 ? 'falta 1 dia.' : 'faltam ' + d + ' dias.'));
  }
  function lembra(n, est) {
    if (!n.lembra.length) return '<p class="nt-so">Só na ficha: não lembra ninguém.</p>';
    return '<ul class="nt-lembra" aria-label="Lembra">' + n.lembra.map(function (l) {
      var voce = !est && l.tipo === 'pessoa' && l.chave === E.eu;
      var nome = voce ? 'Você' : l.t;
      var estado, feito;
      if (l.tipo === 'pessoa') { feito = !!l.feito; estado = feito ? 'cumpriu ' + (l.feito === '06/12' ? 'hoje' : 'em ' + l.feito) : 'ainda não cumpriu'; }
      else { feito = l.feitos >= l.pessoas; estado = frase(l.pessoas, 'pessoa', 'pessoas') + ', ' + (l.feitos ? frase(l.feitos, 'cumpriu', 'cumpriram') : 'nenhuma cumpriu'); }
      return '<li class="' + (feito ? 'feito' : '') + '">' + (feito ? IC.visto : l.tipo === 'pessoa' ? IC.pessoa : IC.unidade) + '<span><b>' + esc(nome) + '</b> <small>' + estado + '</small></span></li>';
    }).join('') + '</ul>';
  }
  // cada nota é encerrada por quem tem poder sobre o módulo em que foi escrita (decisão do usuário, 06/12)
  function podeEncerrar(n) { return n.modulo === 'escalas' ? eu().escala : eu().peculio; }
  function nota(n, est) {
    var at = atrasada(n) && !n.encerrada;
    var meta = 'Escrita por ' + (n.autor === E.eu && !est ? 'você' : nomeDe(n.autor)) + (n.modulo === 'escalas' ? ' nas Escalas' : ' no Pecúlio') + ' em ' + n.em + '. ' + linhaDoPrazo(n);
    var acoes = '';
    if (!est && !n.encerrada) {
      if (encerrando === n.id) {
        acoes = '<div class="nt-encerra" role="group" aria-label="Encerrar a nota"><p>Encerrar esta nota? Ela vai para as encerradas, e a Missão sai de todos os lembrados.</p>' +
          '<label for="como-' + n.id + '">O que foi feito <span class="opc">(opcional)</span></label><textarea id="como-' + n.id + '" maxlength="200" rows="2" data-como></textarea>' +
          '<span class="fl-botoes"><button type="button" class="botao principal pequeno" data-encerra-ok="' + n.id + '">Encerrar nota</button><button type="button" class="botao discreto pequeno" data-volta-nota>Voltar</button></span></div>';
      } else {
        var b = [];
        if (podeEncerrar(n)) b.push('<button type="button" class="botao secundario pequeno" data-encerrar="' + n.id + '">' + IC.visto + 'Encerrar</button>');
        if (n.autor === E.eu) b.push('<button type="button" class="botao discreto pequeno" data-mudar-nota="' + n.id + '">' + IC.lapis + 'Mudar</button>');
        if (b.length) acoes = '<span class="fl-botoes">' + b.join('') + '</span>';
        if (!podeEncerrar(n)) acoes += '<p class="pf-quem">' + (n.modulo === 'escalas' ? 'Quem escala o militar' : 'Quem cuida do Pecúlio') + ' encerra esta nota.</p>';
      }
    }
    var fim = n.encerrada ? '<p class="nt-fim">' + IC.visto + '<span>Encerrada por ' + n.por + ' em ' + n.quando + (n.como ? ': ' + esc(n.como) : '.') + '</span></p>' : '';
    var chip = at ? '<span class="mf-est aguarda">' + IC.relogio + '<span>Atrasada</span></span>' : '';
    return '<article class="nt-nota' + (at ? ' atrasada' : '') + (n.encerrada ? ' encerrada' : '') + (notaNova === n.id ? ' chegou' : '') + '" id="nt-' + (est ? 'g-' : '') + n.id + '" aria-label="Nota de ' + nomeDe(n.autor) + '">' + folha(n) +
      '<div class="nt-corpo"><p class="nt-texto">' + esc(n.texto) + '</p><p class="nt-meta">' + meta + ' ' + chip + '</p>' + lembra(n, est) + fim + acoes + '</div></article>';
  }
  function velhas() {
    if (!NOTAS.encerradas.length) return '';
    return '<details class="nt-velhas"><summary>Notas encerradas (' + NOTAS.encerradas.length + ')</summary><div class="nt-lista">' + NOTAS.encerradas.map(function (n) { var x = Object.assign({}, n, { encerrada: true }); return nota(x); }).join('') + '</div></details>';
  }
  function quadroDeNotas(faixa) {
    var n = NOTAS.abertas.length;
    var escrevendoAqui = form && E.escrever === 'A';
    var cab = '<header><h3>' + IC.nota + 'Notas' + (n ? '<span class="nt-n">' + n + '</span>' : '') + '</h3>' +
      (escrevendoAqui ? '' : '<button type="button" class="botao secundario pequeno" data-escrever>' + IC.mais + 'Escrever nota</button>') + '</header>';
    var corpo = escrevendoAqui ? formulario() : '';
    corpo += n ? '<div class="nt-lista">' + NOTAS.abertas.map(function (x) { return nota(x); }).join('') + '</div>'
      : '<p class="nt-vazio">Nenhuma nota aberta. Escreva uma quando houver algo a cobrar ou a lembrar sobre este militar.</p>';
    return '<section class="nt-bloco' + (faixa ? ' faixa' : '') + (n ? '' : ' vazio') + '" id="pf-sec-notas" aria-label="Notas">' + cab + corpo + velhas() + '</section>';
  }

  // o formulário da nota (no lugar ou na janela)
  function formulario() {
    var f = form, t = f.texto || '';
    var escolhidos = f.lembra.map(function (k) {
      var s = sug(k);
      return '<li>' + (s.tipo === 'pessoa' ? IC.pessoa : IC.unidade) + '<span>' + s.t + (s.tipo === 'unidade' ? ' <small>' + frase(s.pessoas, 'pessoa', 'pessoas') + '</small>' : '') + '</span><button type="button" data-tira="' + k + '" aria-label="Tirar ' + s.t + '">' + IC.x + '</button></li>';
    }).join('');
    var busca = (f.busca || '').toLowerCase();
    var lista = SUGESTOES.filter(function (s) { return f.lembra.indexOf(s.chave) < 0 && (!busca || (s.t + ' ' + s.sub).toLowerCase().indexOf(busca) >= 0); });
    var sugs = busca.length >= 2 || f.verTodos
      ? (lista.length ? '<ul class="nt-sugs" aria-label="Sugestões">' + lista.map(function (s) {
        return '<li><button type="button" data-poe="' + s.chave + '">' + (s.tipo === 'pessoa' ? IC.pessoa : IC.unidade) + '<span><b>' + s.t + '</b><small>' + s.sub + (s.tipo === 'unidade' ? ', ' + frase(s.pessoas, 'pessoa', 'pessoas') : '') + '</small></span>' + IC.mais + '</button></li>';
      }).join('') + '</ul>' : '<p class="nt-nada">Ninguém com esse nome.</p>')
      : '';
    var titulo = f.id ? 'Mudar a nota' : 'Escrever nota sobre 3º Sgt ALENCAR';
    var corpo = '<div class="nt-form" data-nt-form>' + (E.escrever === 'A' ? '<p class="nt-form-t">' + titulo + '</p>' : '') +
      '<div class="campo"><label for="nt-texto">Nota</label><textarea id="nt-texto" maxlength="200" rows="3" data-nt-texto>' + esc(t) + '</textarea><span class="fl-cont"><span data-nt-conta>' + t.length + '</span> de 200</span>' + (f.erro ? '<p class="fl-erro" role="alert">' + f.erro + '</p>' : '') + '</div>' +
      '<div class="campo nt-prazo"><label for="nt-prazo">Prazo <span class="opc">(opcional)</span></label><input type="date" id="nt-prazo" min="' + HOJE + '" value="' + (f.prazo || '') + '" data-nt-prazo></div>' +
      '<div class="campo nt-quem"><label for="nt-busca">Lembrar <span class="opc">(opcional)</span></label>' + (escolhidos ? '<ul class="nt-escolhidos" aria-label="Quem a nota lembra">' + escolhidos + '</ul>' : '') +
      '<input type="search" id="nt-busca" class="mf-in" placeholder="Nome de guerra ou unidade" autocomplete="off" value="' + esc(f.busca || '') + '" data-nt-busca>' +
      (busca.length >= 2 || f.verTodos ? '' : '<button type="button" class="nt-ver" data-ver-todos>Ver as sugestões</button>') + sugs +
      '<span class="ajuda">Cada um recebe a nota nas Missões da tela inicial. Numa unidade, recebe quem cuida do Pecúlio dela ou quem escala nela, conforme a opção. Sem ninguém, a nota fica só na ficha.</span></div>' +
      '<div class="mf-acoes"><button type="button" class="botao principal" data-salva-nota>' + (f.id ? 'Salvar a nota' : 'Salvar nota') + '</button><button type="button" class="botao discreto" data-cancela-nota>Cancelar</button></div></div>';
    if (E.escrever === 'A') return corpo;
    return '<div class="mf-veu"><div class="dialogo nt-janela" role="dialog" aria-modal="true" aria-labelledby="nt-jt"><h4 id="nt-jt">' + titulo + '</h4>' + corpo + '</div></div>';
  }

  // ---------------- a tela
  function cabecalho() {
    var volta = peculio() ? 'Pecúlio da 1ª SB' : 'Militares';
    var notas = NOTAS.abertas.length;
    var fatos = '<li>Matrícula <b>000412-3</b></li><li>1ª SB / 2º GB</li><li>Pronto, equipe Alfa</li><li>Ativo</li>' + (peculio() ? '<li>Comportamento ótimo</li>' : '');
    var atalho = E.lugar === 'B' && notas ? '<button type="button" class="pf-atalho" data-ir-notas>' + IC.nota + frase(notas, 'nota aberta', 'notas abertas') + '</button>' : '';
    // a ficha abre dentro do módulo de onde a pessoa veio, sem trocar de módulo (decisão do usuário, 06/12)
    return '<nav class="pf-volta" aria-label="Onde você está"><span class="pf-mod">' + (peculio() ? 'Pecúlio' : 'Escalas') + '</span><a href="#tela" data-voltar>' + IC.voltar + volta + '</a></nav>' +
      '<div class="mf-titulo"><h2>Ficha do militar</h2><div class="mf-titulo-acoes"><button type="button" class="botao secundario" data-pdf>' + IC.baixar + 'Exportar PDF</button></div></div>' +
      '<header class="mf-quem"><p class="mf-nome"><span class="posto">3º Sgt</span> ALENCAR</p><p class="mf-completo">' + esc(CAMPOS.nomeCompleto.v) + '</p>' +
      '<ul class="mf-fatos" aria-label="Resumo">' + fatos + '</ul>' + atalho + '</header>';
  }
  function visiveis(col) { return SECOES.filter(function (s) { return s.col === col && (peculio() || !s.soPeculio); }); }
  function ficha() {
    var notasAqui = true;   // as notas são uma lista só, nas duas fichas (decisão do usuário, 06/12)
    var faixa = notasAqui && E.lugar === 'A' ? quadroDeNotas(true) : '';
    var secaoNotas = notasAqui && E.lugar === 'B' ? quadroDeNotas(false) : '';
    var dados = visiveis('dados').map(secao).join('');
    var sit = situacao() + visiveis('situacao').map(secao).join('') + afastamentos() + acesso();
    var corpo;
    if (E.org === 'A') {
      corpo = '<div class="pf-colunas"><div class="pf-col"><p class="mf-col">Dados do militar</p>' + dados + '</div><div class="pf-col"><p class="mf-col">Situação e acesso</p>' + secaoNotas + sit + '</div></div>';
    } else {
      var itens = (secaoNotas ? [['notas', 'Notas', NOTAS.abertas.length]] : []).concat(visiveis('dados').map(function (s) { return [s.id, s.n]; }))
        .concat([['situacao', 'Situação de hoje']]).concat(visiveis('situacao').map(function (s) { return [s.id, s.n]; })).concat([['afastamentos', 'Afastamentos'], ['acesso', 'Acesso ao sistema']]);
      corpo = '<div class="pf-sumario-cena"><nav class="pf-sumario" aria-label="Seções da ficha"><p class="mf-col">Nesta ficha</p><ul>' + itens.map(function (i) {
        return '<li><a href="#pf-sec-' + i[0] + '" data-ir-secao="' + i[0] + '">' + i[1] + (i[2] ? ' <span class="nt-n">' + i[2] + '</span>' : '') + '</a></li>';
      }).join('') + '</ul></nav><div class="pf-col">' + secaoNotas + dados + sit + '</div></div>';
    }
    var janela = form && E.escrever === 'B' ? formulario() : '';
    return '<div class="mf-tela pf' + (E.larg === 'celular' ? ' celular' : '') + '">' + cabecalho() + '<div class="mf-ficha pf-ficha">' + faixa + avisoDoPedido() + corpo + '</div>' + janela + '</div>';
  }

  // ---------------- as escolhas no alto
  function grupo(k, chaves, rec) {
    return '<div class="mf-grupo" role="radiogroup" aria-label="' + ROT[k] + '"><span class="rot">' + ROT[k] + '</span>' + chaves.map(function (x) {
      return '<button type="button" role="radio" aria-checked="' + (E[k] === x) + '" data-op="' + k + ':' + x + '"' + (rec === x ? ' class="rec" title="Aprovada por você"' : '') + '>' + NOMES[k][x] + '</button>';
    }).join('') + '</div>';
  }
  function escolhas() {
    return grupo('org', ['A', 'B'], REC.org) + grupo('lugar', ['A', 'B'], REC.lugar) + grupo('escrever', ['A', 'B'], REC.escrever) +
      grupo('eu', ['QUIRINO', 'SOUZA']) + grupo('aberta', ['peculio', 'escalas']) +
      '<div class="mf-grupo" role="radiogroup" aria-label="Largura"><span class="rot">Largura</span><button type="button" role="radio" aria-checked="' + (E.larg === 'larga') + '" data-larg="larga">Tela larga</button><button type="button" role="radio" aria-checked="' + (E.larg === 'celular') + '" data-larg="celular">Celular (390 px)</button></div>' +
      '<div class="mf-atalhos"><button type="button" class="botao secundario pequeno" data-rec>A versão aprovada</button><button type="button" class="botao discreto pequeno" data-recomeca>Recomeçar o exemplo</button></div>';
  }

  // ---------------- a nota de perto (seção 2)
  function galeria() {
    var casos = [
      ['Com prazo', { id: 'g1', texto: 'Pedir a cópia da certidão de casamento para trocar o nome completo.', autor: 'QUIRINO', em: '03/12', prazo: '2026-12-11', modulo: 'peculio', lembra: [lembrado('SOUZA'), lembrado('u-2gb')] }],
      ['Sem prazo, só na ficha', { id: 'g2', texto: 'Ele prefere ser chamado pelo telefone pessoal, não pelo da 1ª SB.', autor: 'SOUZA', em: '28/11', prazo: null, modulo: 'escalas', lembra: [] }],
      ['Atrasada, um já cumpriu', { id: 'g3', texto: 'Conferir o processo do PJES antes de fechar a escala de dezembro.', autor: 'SOUZA', em: '01/12', prazo: '2026-12-04', modulo: 'peculio', lembra: [lembrado('QUIRINO'), lembrado('MACEDO', '03/12')] }],
      ['Encerrada', { id: 'g4', texto: 'Atualizar o endereço depois da mudança de casa.', autor: 'QUIRINO', em: '10/11', prazo: '2026-11-20', modulo: 'peculio', encerrada: true, por: '2º Sgt QUIRINO', quando: '18/11', como: 'Endereço novo registrado.', lembra: [lembrado('SOUZA', '12/11')] }]
    ];
    return casos.map(function (k) { return '<div class="mf-perto"><p class="t">' + k[0] + '</p>' + nota(k[1], true) + '</div>'; }).join('');
  }

  // ---------------- o painel de Missões (seção 4)
  function minhas() {
    var abertas = [], cumpridas = [];
    NOTAS.abertas.forEach(function (n) {
      n.lembra.forEach(function (l) {
        var meu = (l.tipo === 'pessoa' && l.chave === E.eu) || (l.tipo === 'unidade' && eu().unidades.indexOf(l.chave) >= 0);
        if (!meu) return;
        if ((l.tipo === 'pessoa' && l.feito) || (l.por || []).indexOf(E.eu) >= 0) cumpridas.push(n); else abertas.push(n);
      });
    });
    return { abertas: abertas, cumpridas: cumpridas };
  }
  function painel() {
    var m = minhas();
    var auto = E.eu === 'SOUZA' ? '<li class="pm-auto"><a href="#missoes">Preencher as vagas vazias de dezembro</a><span class="pm-barra"><i style="width:72%"></i></span><b class="pm-num">18/25</b></li>'
      : '<li class="pm-auto"><a href="#missoes">Aprovar a permuta nº 31</a></li>';
    var total = m.abertas.length + 1;
    var itens = m.abertas.map(function (n) {
      var origem = 'Escrita por ' + nomeDe(n.autor) + ', ' + (n.prazo ? 'até ' + prazoPorExtenso(n.prazo) : 'sem prazo');
      return '<li class="pm-item"><p class="pm-texto">' + esc(n.texto) + '</p>' +
        '<p class="pm-de"><a href="#tela" data-abre-nota="' + n.id + '">' + IC.nota + 'Nota na ficha de 3º Sgt ALENCAR</a></p>' +
        '<p class="pm-origem"><span>' + origem + '</span>' + (atrasada(n) ? '<span class="pm-atrasada">Atrasada</span>' : '') + '</p>' +
        '<button type="button" class="pm-cumprir" data-cumprir="' + n.id + '">Marcar como cumprida</button></li>';
    }).join('');
    var cumpridas = m.cumpridas.length ? '<div class="pm-cumpridas"><h4>Cumpridas nesta semana</h4><ul>' + m.cumpridas.map(function (n) {
      return '<li><span class="pm-carimbo" aria-hidden="true"></span><span>' + esc(n.texto) + '</span><button type="button" data-desmarcar="' + n.id + '">Desmarcar</button></li>';
    }).join('') + '</ul></div>' : '';
    return '<section class="pm" aria-labelledby="pm-t"><header><h3 id="pm-t">Missões pendentes</h3><span class="pm-losango" aria-label="' + total + ' pendentes"><b>' + total + '</b></span></header><ul class="pm-lista">' + auto + itens + '</ul>' + cumpridas +
      '<p class="pm-quem">Tela inicial de ' + eu().nome + '</p></section>';
  }

  // ---------------- desenhar
  function q(s) { return document.querySelector(s); }
  function desenha() {
    q('[data-escolhas]').innerHTML = escolhas();
    q('[data-ficha]').innerHTML = ficha();
    q('[data-galeria]').innerHTML = galeria();
    q('[data-painel]').innerHTML = painel();
    document.querySelectorAll('[data-ver]').forEach(function (b) {
      var x = b.getAttribute('data-ver').split(':'), ativo = E[x[0]] === x[1];
      b.textContent = ativo ? 'Na tela, no alto' : 'Ver na tela';
      var alt = b.closest('.mf-alt'); if (alt) alt.classList.toggle('na-tela', ativo);
    });
    atualizaConta();
    feitoCampo = null; notaNova = null;
  }
  function atualizaConta() {
    var raiz = q('[data-ficha] .mf-secao.editando');
    if (!raiz) return;
    var n = mudancasEm(raiz).length;
    raiz.querySelector('.mf-conta').textContent = n ? frase(n, 'mudança', 'mudanças') + ' para salvar' : 'Nada mudou ainda';
    raiz.querySelector('[data-salvar]').disabled = !n;
  }
  function avisa(t) {
    var a = q('[data-aviso]');
    a.textContent = t; a.hidden = false;
    clearTimeout(avisa._t); avisa._t = setTimeout(function () { a.hidden = true; }, 4200);
  }
  function calmo() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function rola(el) { if (el) el.scrollIntoView({ block: 'center', behavior: calmo() ? 'auto' : 'smooth' }); }
  function brilha(el) { if (!el) return; el.classList.remove('acabou'); void el.offsetWidth; el.classList.add('acabou'); }
  function focaForm() { var t = q('[data-nt-texto]'); if (t) t.focus(); }
  function acharNota(id) { return NOTAS.abertas.filter(function (n) { return n.id === id; })[0]; }
  function lembradosPorExtenso(l) {
    var nomes = l.map(function (k) { var s = sug(k); return s.tipo === 'unidade' ? 'quem cuida do ' + s.t : s.t; });
    return nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : nomes[0];
  }

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.closest('[data-ficha] .mf-secao.editando')) atualizaConta();
    if (t.hasAttribute('data-nt-texto')) { form.texto = t.value; var c = q('[data-nt-conta]'); if (c) c.textContent = t.value.length; }
    if (t.hasAttribute('data-nt-prazo')) form.prazo = t.value;
    if (t.hasAttribute('data-nt-busca')) {
      form.busca = t.value; var pos = t.selectionStart; desenha();
      var b = q('[data-nt-busca]'); b.focus(); try { b.setSelectionRange(pos, pos); } catch (x) { /* o campo de busca às vezes não aceita */ }
    }
    var mot = t.getAttribute('data-motivo');
    if (mot) { motivos[mot] = t.value; var cm = q('[data-conta-motivo="' + mot + '"]'); if (cm) cm.textContent = t.value.length; }
  });
  document.addEventListener('change', function (e) { if (e.target.closest('[data-ficha] .mf-secao.editando')) atualizaConta(); });

  document.addEventListener('click', function (e) {
    var b = e.target.closest('button, a[data-voltar], a[data-ir-secao], a[data-abre-nota]');
    if (!b) return;
    var a = function (n) { return b.getAttribute(n); };
    // as escolhas
    if (a('data-op')) { var x = a('data-op').split(':'); E[x[0]] = x[1]; ed.secao = null; form = null; encerrando = null; recusando = null; desenha(); return; }
    if (a('data-larg')) { E.larg = a('data-larg'); desenha(); return; }
    if (b.hasAttribute('data-rec')) { for (var k in REC) E[k] = REC[k]; E.aberta = 'peculio'; desenha(); return; }
    if (b.hasAttribute('data-recomeca')) { recomeca(); desenha(); avisa('O exemplo voltou ao começo.'); return; }
    if (a('data-ver')) { var y = a('data-ver').split(':'); E[y[0]] = y[1]; if (y[0] === 'escrever') { form = { texto: '', prazo: '', lembra: [], busca: '' }; E.aberta = 'peculio'; } desenha(); q('#tela').scrollIntoView({ behavior: calmo() ? 'auto' : 'smooth' }); if (form) setTimeout(focaForm, calmo() ? 0 : 400); return; }
    if (b.hasAttribute('data-voltar')) { e.preventDefault(); avisa('Volta para a lista do ' + (peculio() ? 'Pecúlio' : 'cadastro de militares') + ', no mesmo lugar.'); return; }
    if (b.hasAttribute('data-pdf')) { avisa('Ficha gerada: Ficha-ALENCAR-000412-3.pdf. É o PDF da Minha ficha, sem as notas, emitido por ' + eu().nome + '.'); return; }
    if (a('data-hoje')) { avisa('"' + a('data-hoje') + '" abre o formulário de hoje, dentro da seção.'); return; }
    if (b.hasAttribute('data-historico')) { historicoAberto = !historicoAberto; desenha(); var h = q('[data-historico]'); if (h) h.focus(); return; }
    if (a('data-ir-secao')) { e.preventDefault(); rola(document.getElementById('pf-sec-' + a('data-ir-secao'))); return; }
    if (b.hasAttribute('data-ir-notas')) { var bl = document.getElementById('pf-sec-notas'); rola(bl); brilha(bl); return; }
    if (a('data-ir')) { var alvo = document.getElementById('pf-' + a('data-ir')); rola(alvo); brilha(alvo); return; }
    // a edição de uma seção
    if (a('data-editar')) { ed.secao = a('data-editar'); desenha(); var f = q('[data-secao="' + ed.secao + '"] [data-campo]'); if (f) (f.querySelector('input') || f).focus(); return; }
    if (b.hasAttribute('data-cancelar')) { var volta = ed.secao; ed.secao = null; desenha(); var bt = q('[data-editar="' + volta + '"]'); if (bt) bt.focus(); return; }
    if (b.hasAttribute('data-salvar')) {
      var s = SECOES.filter(function (z) { return z.id === ed.secao; })[0], muds = mudancasEm(b.closest('.mf-secao'));
      muds.forEach(function (m) { CAMPOS[m.id].v = m.val || null; if (m.id === 'pjes' || m.id === 'processo') CAMPOS.conferido.v = 'Não conferido'; });
      ed.secao = null; desenha();
      muds.forEach(function (m) { brilha(document.getElementById('pf-' + m.id)); });
      avisa(s.n + ' salvo. Já vale na ficha.'); return;
    }
    // o pedido do militar
    if (a('data-aprovar')) { var id = a('data-aprovar'), c = CAMPOS[id]; c.v = PEDIDOS[id].pedido; delete PEDIDOS[id]; feitoCampo = id; desenha(); avisa(c.n + ' aprovado. Já vale na ficha, e o militar vê na Minha ficha.'); return; }
    if (a('data-recusar')) { recusando = a('data-recusar'); desenha(); var tx = q('#mot-' + recusando); if (tx) tx.focus(); return; }
    if (b.hasAttribute('data-volta-pedido')) { var r = recusando; recusando = null; desenha(); var rb = q('[data-recusar="' + r + '"]'); if (rb) rb.focus(); return; }
    if (a('data-recusa-ok')) {
      var rid = a('data-recusa-ok'), mot = (motivos[rid] || '').trim();
      if (!mot) { erroMotivo[rid] = 'Diga o motivo da recusa.'; desenha(); q('#mot-' + rid).focus(); return; }
      delete PEDIDOS[rid]; delete erroMotivo[rid]; recusando = null; desenha(); avisa(CAMPOS[rid].n + ' recusado. O militar vê o motivo na Minha ficha.'); return;
    }
    if (a('data-analisar')) { PEDIDOS[a('data-analisar')].s = 'analise'; PEDIDOS[a('data-analisar')].quem = eu().nome; PEDIDOS[a('data-analisar')].desde = '06/12'; desenha(); avisa('Você está analisando ' + CAMPOS[a('data-analisar')].n + '. O setor vê.'); return; }
    if (a('data-largar')) { PEDIDOS[a('data-largar')].s = 'pendente'; desenha(); avisa('Você largou a análise de ' + CAMPOS[a('data-largar')].n + '. Ele volta a aguardar.'); return; }
    if (a('data-assumir')) { var p = PEDIDOS[a('data-assumir')], antes = p.quem; p.quem = eu().nome; p.desde = '06/12'; desenha(); avisa('Você assumiu a análise de ' + CAMPOS[a('data-assumir')].n + '. ' + antes + ' vê que você assumiu.'); return; }
    // as notas
    if (b.hasAttribute('data-escrever')) { form = { texto: '', prazo: '', lembra: [], busca: '' }; encerrando = null; desenha(); focaForm(); return; }
    if (a('data-mudar-nota')) { var n0 = acharNota(a('data-mudar-nota')); form = { id: n0.id, texto: n0.texto, prazo: n0.prazo || '', lembra: n0.lembra.map(function (l) { return l.chave; }), busca: '' }; encerrando = null; desenha(); focaForm(); return; }
    if (b.hasAttribute('data-cancela-nota')) { form = null; desenha(); var eb = q('[data-escrever]'); if (eb) eb.focus(); return; }
    if (b.hasAttribute('data-ver-todos')) { form.verTodos = true; desenha(); var pb = q('[data-poe]'); if (pb) pb.focus(); return; }
    if (a('data-poe')) { form.lembra.push(a('data-poe')); form.busca = ''; form.verTodos = false; desenha(); var bb = q('[data-nt-busca]'); if (bb) bb.focus(); return; }
    if (a('data-tira')) { form.lembra = form.lembra.filter(function (z) { return z !== a('data-tira'); }); desenha(); var bb2 = q('[data-nt-busca]'); if (bb2) bb2.focus(); return; }
    if (b.hasAttribute('data-salva-nota')) {
      var texto = (form.texto || '').trim();
      if (!texto) { form.erro = 'Escreva a nota.'; desenha(); focaForm(); return; }
      var lem = form.lembra.slice(), nova;
      if (form.id) {
        nova = acharNota(form.id);
        var velhos = {}; nova.lembra.forEach(function (l) { velhos[l.chave] = l; });
        nova.texto = texto; nova.prazo = form.prazo || null; nova.lembra = lem.map(function (k) { return velhos[k] || lembrado(k); });
        form = null; notaNova = nova.id; desenha(); rola(document.getElementById('nt-' + nova.id));
        avisa('Nota mudada. Quem ela lembra vê o texto e o prazo novos.'); return;
      }
      nova = { id: 'n' + (seq++), texto: texto, autor: E.eu, em: '06/12', prazo: form.prazo || null, modulo: peculio() ? 'peculio' : 'escalas', lembra: lem.map(function (k) { return lembrado(k); }) };
      NOTAS.abertas.unshift(nova); form = null; notaNova = nova.id; desenha(); rola(document.getElementById('nt-' + nova.id));
      avisa(lem.length ? 'Nota salva. Ela chega às Missões de ' + lembradosPorExtenso(lem) + '.' : 'Nota salva. Ela fica só na ficha.'); return;
    }
    if (a('data-encerrar')) { encerrando = a('data-encerrar'); form = null; desenha(); var ct = q('#como-' + encerrando); if (ct) ct.focus(); return; }
    if (b.hasAttribute('data-volta-nota')) { var en = encerrando; encerrando = null; desenha(); var vb = q('[data-encerrar="' + en + '"]'); if (vb) vb.focus(); return; }
    if (a('data-encerra-ok')) {
      var nid = a('data-encerra-ok'), nn = acharNota(nid), como = (q('[data-como]') || {}).value || '';
      var art = document.getElementById('nt-' + nid);
      var fecha = function () {
        NOTAS.abertas = NOTAS.abertas.filter(function (z) { return z.id !== nid; });
        NOTAS.encerradas.unshift(Object.assign({}, nn, { por: eu().nome, quando: '06/12', como: como.trim() }));
        encerrando = null; desenha();
        var eb2 = q('[data-escrever]'); if (eb2) eb2.focus();
        avisa('Nota encerrada. A Missão saiu de ' + (nn.lembra.length ? 'todos os lembrados' : 'ninguém, porque ela não lembrava ninguém') + '.');
      };
      if (art && !calmo()) { art.classList.add('saindo'); setTimeout(fecha, 260); } else fecha();
      return;
    }
    // o painel de Missões
    if (a('data-cumprir')) {
      var nc = acharNota(a('data-cumprir'));
      nc.lembra.forEach(function (l) { if (l.tipo === 'pessoa' && l.chave === E.eu) { l.feito = '06/12'; l.feitos = 1; } else if (l.tipo === 'unidade' && eu().unidades.indexOf(l.chave) >= 0 && (l.por || []).indexOf(E.eu) < 0) { l.por = (l.por || []).concat(E.eu); l.feitos = Math.min(l.pessoas, l.feitos + 1); } });
      desenha(); avisa('Missão cumprida. A nota continua aberta na ficha até quem cuida do Pecúlio encerrar.'); var pc = q('[data-cumprir]'); if (pc) pc.focus(); return;
    }
    if (a('data-desmarcar')) {
      var nd = acharNota(a('data-desmarcar'));
      nd.lembra.forEach(function (l) { if (l.tipo === 'pessoa' && l.chave === E.eu) { l.feito = null; l.feitos = 0; } else if ((l.por || []).indexOf(E.eu) >= 0) { l.por = l.por.filter(function (z) { return z !== E.eu; }); l.feitos = Math.max(0, l.feitos - 1); } });
      desenha(); avisa('Missão desmarcada. Ela volta às pendentes.'); return;
    }
    if (a('data-abre-nota')) {
      e.preventDefault();
      E.aberta = eu().peculio ? 'peculio' : 'escalas'; desenha();
      var alvoN = document.getElementById('nt-' + a('data-abre-nota'));
      if (alvoN) { rola(alvoN); brilha(alvoN); }
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (form && E.escrever === 'B') { form = null; desenha(); var eb = q('[data-escrever]'); if (eb) eb.focus(); return; }
    if (encerrando) { var en = encerrando; encerrando = null; desenha(); var vb = q('[data-encerrar="' + en + '"]'); if (vb) vb.focus(); }
  });

  desenha();
  window.FichaDoPeculio = { E: E, desenha: desenha };
})();
