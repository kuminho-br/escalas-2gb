// As telas de escalar do Manual (entrega 6.76): o Efetivo por dia e a Escala do mês, com o "dar função arrastando" e o "Escolher militar" em abas.
// window.Escalar.montar(raiz, tela, op): tela = 'efetivo' ou 'mes'; op.janela = true abre o "Escolher militar" já de saída (para a área das abas).
// Nomes e datas fictícios; o dia é quinta, 3/12/2026. Cada moldura tem o seu estado.
(function () {
  'use strict';
  function ic(n) { return '<svg class="i" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var TURNOS = { A: { rot: '7h às 19h', curto: '7h–19h' }, B: { rot: '19h às 7h', curto: '19h–7h' } };
  var NIVEL = { B: 1, C: 2, D: 3, E: 4 };   // a cadeia do CTB (a categoria A, isolada, não aparece aqui)
  var PESSOAS = {
    ramalho: { p: '2º SGT', n: 'RAMALHO', cnh: 'C', t: 'A' }, almeida: { p: 'CB', n: 'ALMEIDA', cnh: 'C', t: 'A' },
    nunes: { p: '3º SGT', n: 'NUNES', cnh: 'B', t: 'A' }, braga: { p: 'SD', n: 'BRAGA', t: 'A' },
    falcao: { p: '1º SGT', n: 'FALCÃO', cnh: 'B', t: 'A' }, lima: { p: 'CB', n: 'LIMA', cnh: 'B', t: 'A' },
    correia: { p: 'SD', n: 'CORREIA', t: 'A' }, tavares: { p: 'CB', n: 'TAVARES', cnh: 'B', t: 'A' },
    peixoto: { p: 'SD', n: 'PEIXOTO', t: 'A' }, macedo: { p: 'SD', n: 'MACEDO', cnh: 'C', t: 'A', s: 'saldo' },
    vieira: { p: '2º SGT', n: 'VIEIRA', cnh: 'C', t: 'B' }, rocha: { p: 'CB', n: 'ROCHA', cnh: 'C', t: 'B' },
    santana: { p: 'CB', n: 'SANTANA', cnh: 'B', t: 'B' }, duarte: { p: 'SD', n: 'DUARTE', t: 'B' }, moura: { p: 'SD', n: 'MOURA', t: 'B' }
  };
  var GUARNICOES = [
    { id: 'abt', nome: 'ABT', vtr: 'ABT-009', turnos: ['A', 'B'], fn: [{ id: 'ch', nome: 'Chefe', min: 1, max: 1 }, { id: 'mo', nome: 'Motorista', cnh: 'C', min: 1, max: 1 }, { id: 'au', nome: 'Auxiliar', min: 1, max: 2 }] },
    { id: 'aph', nome: 'APH', vtr: 'UR-03', turnos: ['A', 'B'], fn: [{ id: 'ch', nome: 'Chefe', min: 1, max: 1 }, { id: 'mo', nome: 'Motorista', cnh: 'B', min: 1, max: 1 }, { id: 'so', nome: 'Socorrista', min: 1, max: 1 }] },
    { id: 'aco', nome: 'Apoio Operacional', vtr: 'Aquartelado, sem viatura', turnos: ['A'], fn: [{ id: 'ad', nome: 'Adjunto', min: 1, max: 1 }, { id: 'mo', nome: 'Motorista', cnh: 'B', min: 1, max: 1 }, { id: 'de', nome: 'Despachante', min: 1, max: 2 }] }
  ];
  // onde cada um está: a vaga (guarnição|função|turno|lugar) ou null (no turno, sem função)
  var INICIO = {
    ramalho: 'abt|ch|A|0', almeida: 'abt|mo|A|0', nunes: 'aph|ch|A|0', braga: 'aph|so|A|0', falcao: 'aco|ad|A|0', lima: 'aco|mo|A|0',
    correia: null, tavares: null, peixoto: null, macedo: null,
    vieira: 'abt|ch|B|0', rocha: 'abt|mo|B|0', santana: 'aph|mo|B|0', duarte: 'aph|so|B|0', moura: null
  };
  // quem não está no turno, para as abas do "Escolher militar" (exemplos fixos)
  var DE_FORA = {
    podem: [{ p: 'CB', n: 'SANTOS', cnh: 'C', info: 'ADM · Saldo 1 de 4' }, { p: 'SD', n: 'FARIAS', info: 'ADM · Saldo 0 de 4' }],
    semVol: [{ p: 'SD', n: 'GOMES', cnh: 'B', info: 'Charlie · não marcou o voluntariado de dezembro' }],
    choque: [{ p: '3º SGT', n: 'PAIVA', cnh: 'C', info: 'JES, 3/12 das 8h às 20h (Escala JES)' }, { p: 'CB', n: 'REIS', info: 'Expediente em 3/12' }],
    foraTexto: '<b>Ficaram de fora 5:</b> 2 afastados (férias), 2 de folga neste turno e 1 sem a CNH exigida.'
  };

  function nomeDe(id) { var x = PESSOAS[id]; return x.p + ' ' + x.n; }
  function partes(k) { var a = k.split('|'); return { g: a[0], f: a[1], t: a[2], i: +a[3] }; }
  function guarnicao(id) { return GUARNICOES.filter(function (g) { return g.id === id; })[0]; }
  function funcao(g, f) { return guarnicao(g).fn.filter(function (x) { return x.id === f; })[0]; }
  function lugarTexto(k) { if (!k) return 'sem função'; var s = partes(k); return funcao(s.g, s.f).nome + ' da ' + guarnicao(s.g).nome; }
  function cnhServe(quem, exigida) { if (!exigida) return true; var c = PESSOAS[quem].cnh; return !!c && NIVEL[c] >= NIVEL[exigida]; }
  /** Se o militar cabe na vaga: o turno dele e a CNH. Devolve '' ou o motivo. */
  function motivo(quem, k) { var s = partes(k); if (PESSOAS[quem].t !== s.t) return 'Outro turno'; var fx = funcao(s.g, s.f); return cnhServe(quem, fx.cnh) ? '' : 'Precisa de CNH ' + fx.cnh; }

  function montar(raiz, tela, op) {
    op = op || {};
    var pos = {}; Object.keys(INICIO).forEach(function (k) { pos[k] = INICIO[k]; });
    var est = { pego: null, arrastando: false, aviso: null, janela: null, abaJ: 'podem', busca: '', troca: null };
    var celular = !!raiz.closest('.celular');
    function ocupante(k) { for (var id in pos) if (pos[id] === k) return id; return null; }
    function semFuncao(t) { return Object.keys(pos).filter(function (id) { return pos[id] === null && PESSOAS[id].t === t; }); }
    function lugaresDa(g, fx, t) {   // os lugares da função no turno; no Efetivo por dia só até o mínimo (mais os ocupados), como hoje
      var n = fx.max; if (tela === 'efetivo') { n = fx.min; for (var i = fx.min; i < fx.max; i++) if (ocupante(g.id + '|' + fx.id + '|' + t + '|' + i)) n = i + 1; }
      var r = []; for (var j = 0; j < n; j++) r.push(g.id + '|' + fx.id + '|' + t + '|' + j); return r;
    }

    /* ---------- as peças ---------- */
    function placa(id, k) {
      var x = PESSOAS[id], cor = x.s === 'saldo' ? 'var(--saldo)' : 'var(--pronto)';
      // na faixa e na lista a placa diz a CNH (é o que decide onde ele cabe); na vaga, só o nome, para caber na linha do dia
      var extra = k ? '' : (x.s === 'saldo' ? '<span class="serv">Saldo</span>' : (x.cnh ? '<span class="cnh">CNH ' + x.cnh + '</span>' : ''));
      return '<button type="button" class="placa' + (est.pego === id ? ' pego' : '') + '" style="--servico:' + cor + '" data-mil="' + id + '" aria-pressed="' + (est.pego === id) + '"' +
        ' aria-label="' + nomeDe(id) + (k ? ', ' + lugarTexto(k) : ', sem função') + ', ' + TURNOS[x.t].rot + '. Pegar para dar função">' +
        '<span class="quem"><span class="posto">' + x.p + '</span><span class="nome">' + x.n + '</span></span>' + extra + '</button>';
    }
    function classeDoLugar(k) {
      if (!est.pego) return '';
      if (pos[est.pego] === k) return ' origem';
      var m = motivo(est.pego, k); if (m) return ' nao';
      return ocupante(k) ? ' troca' : ' cabe';
    }
    function lugar(k, obrig) {
      var quem = ocupante(k), c = classeDoLugar(k), s = partes(k), fx = funcao(s.g, s.f), m = est.pego ? motivo(est.pego, k) : '';
      var dica = m ? ' title="' + m + '"' : '';
      if (quem) return '<li data-slot="' + k + '" class="' + c.trim() + '"' + dica + '>' + placa(quem, k) + '</li>';
      var texto = c === ' cabe' ? 'Soltar aqui' : (tela === 'efetivo' ? 'vaga' : 'Escolher militar');
      return '<li data-slot="' + k + '" class="' + c.trim() + '"' + dica + '><button type="button" class="encaixe ' + (obrig ? 'obrigatoria' : 'opcional') + '" data-vaga="' + k + '" aria-label="' + (est.pego ? 'Pôr ' + nomeDe(est.pego) + ' em ' : 'Escolher militar para ') + fx.nome + ' da ' + guarnicao(s.g).nome + ', ' + TURNOS[s.t].rot + (m ? ' (' + m + ')' : '') + '">' + ic('mais') + texto + '</button></li>';
    }
    function faltamNa(g, t) { var n = 0; g.fn.forEach(function (fx) { for (var i = 0; i < fx.min; i++) if (!ocupante(g.id + '|' + fx.id + '|' + t + '|' + i)) n++; }); return n; }
    function estado(n) { return n ? '<span class="estado etiqueta falta">' + (n === 1 ? 'Falta 1' : 'Faltam ' + n) + '</span>' : '<span class="feita-v" role="img" aria-label="Completa" title="Completa">' + ic('ok') + '</span>'; }

    /* ---------- o Efetivo por dia ---------- */
    function faixaSemFuncao() {
      var total = semFuncao('A').length + semFuncao('B').length;
      var pegoComFuncao = est.pego && pos[est.pego] !== null;
      if (!total && !pegoComFuncao) return '';
      var turnos = ['A', 'B'].filter(function (t) { return semFuncao(t).length || (pegoComFuncao && PESSOAS[est.pego].t === t); });
      return '<section class="es-sem" aria-labelledby="sf-' + raiz.dataset.n + '"><header><h4 id="sf-' + raiz.dataset.n + '">Alocados no dia, sem função</h4>' + (total ? '<span class="conta">' + total + '</span>' : '') +
        '<p>' + (celular ? 'Toque no militar e depois na vaga.' : 'Arraste para uma vaga, ou clique no militar e depois na vaga.') + '</p></header>' +
        '<div class="es-sem-turnos">' + turnos.map(function (t) {
          var gente = semFuncao(t), ativa = pegoComFuncao && PESSOAS[est.pego].t === t;
          return '<div class="es-sem-turno' + (ativa ? ' volta-ativa' : '') + '" data-volta="' + t + '"><span>' + TURNOS[t].rot + ' <small>Pronto ' + t + '</small></span>' +
            (gente.length ? '<div class="es-placas">' + gente.map(function (id) { return placa(id, null); }).join('') + (ativa ? '<span class="es-solte" style="align-self:center">ou solte aqui para tirar a função</span>' : '') + '</div>'
              : '<p class="es-vazio-turno es-solte">Solte aqui para tirar a função. Ele continua no turno.</p>') + '</div>'; }).join('') + '</div></section>';
    }
    function cardEfetivo(g, i) {
      var falta = g.turnos.reduce(function (n, t) { return n + faltamNa(g, t); }, 0);
      var linhas = g.fn.map(function (fx) {
        var porTurno = { A: g.turnos.indexOf('A') >= 0 ? lugaresDa(g, fx, 'A') : [], B: g.turnos.indexOf('B') >= 0 ? lugaresDa(g, fx, 'B') : [] };
        var n = Math.max(porTurno.A.length, porTurno.B.length, 1), html = '';
        for (var j = 0; j < n; j++) {
          html += '<div class="es-linha"><p class="rotulo">' + (j === 0 ? '<b>' + fx.nome + '</b>' + (fx.cnh ? 'CNH ' + fx.cnh : '') : '') + '</p><ul class="es-dia">' +
            ['A', 'B'].map(function (t) { var k = porTurno[t][j]; return k ? lugar(k, j < fx.min) : '<li class="fora-do-horario" aria-hidden="true"></li>'; }).join('') + '</ul></div>';
        }
        return html; }).join('');
      return '<section class="guarnicao" aria-label="' + (i + 1) + 'º ' + g.nome + '"><header><div><h6>' + (i + 1) + 'º ' + g.nome + '</h6><p>' + g.vtr + '</p></div>' +
        '<span class="etiqueta">ativada</span>' + estado(falta) + '</header>' +
        '<div class="es-regua" aria-hidden="true"><span></span><div><span>7h</span><span>19h</span></div></div>' + linhas + '</section>';
    }
    function efetivo() {
      return '<header class="es-cab"><h3>Efetivo por dia</h3></header>' +
        '<div class="es-barra"><span class="es-dia-nav"><button type="button" class="botao secundario so-icone" aria-label="Dia anterior">' + ic('esq') + '</button><b>quinta, 3/12/2026</b><button type="button" class="botao secundario so-icone" aria-label="Dia seguinte">' + ic('dir') + '</button></span></div>' +
        '<p class="es-meta">Meta do dia: 3 guarnições, 3 ativadas</p>' +
        faixaSemFuncao() +
        '<div class="es-cards">' + GUARNICOES.map(cardEfetivo).join('') + '</div>';
    }

    /* ---------- a Escala do mês ---------- */
    function cardMes(g, t) {
      var fns = g.fn.map(function (fx) {
        return '<div class="funcao"><p class="rotulo"><b>' + fx.nome + '</b>' + (fx.cnh ? 'CNH ' + fx.cnh : '') + '</p><ul class="lugares">' +
          lugaresDa(g, fx, t).map(function (k, j) { return lugar(k, j < fx.min); }).join('') + '</ul></div>'; }).join('');
      return '<section class="guarnicao" aria-label="' + g.nome + ', ' + TURNOS[t].rot + '"><header><div><h6>' + g.nome + '</h6><p>' + g.vtr + '</p></div>' + estado(faltamNa(g, t)) + '</header>' + fns + '</section>';
    }
    function semGuarnicao(t) {
      var gente = semFuncao(t), ativa = est.pego && pos[est.pego] !== null && PESSOAS[est.pego].t === t;
      if (!gente.length && !ativa) return '';
      return '<div class="es-semg' + (ativa ? ' volta-ativa' : '') + '" data-volta="' + t + '"><p>Sem guarnição' + (gente.length ? ' (' + gente.length + ')' : '') + '</p>' +
        (gente.length ? '<div class="es-placas">' + gente.map(function (id) { return placa(id, null); }).join('') + '</div>' : '') +
        (ativa ? '<p class="es-solte">Solte aqui para tirar a função. Ele continua no turno.</p>' : '') + '</div>';
    }
    function mes() {
      var vazias = 0; GUARNICOES.forEach(function (g) { g.turnos.forEach(function (t) { vazias += faltamNa(g, t); }); });
      var faixas = ['A', 'B'].map(function (t) {
        return '<div class="es-faixa"><p>' + TURNOS[t].rot + ' <small>' + t + '</small> <span class="etiqueta"><span class="cor" style="--servico:var(--pronto)"></span>Pronto</span></p>' +
          '<div class="es-cards">' + GUARNICOES.filter(function (g) { return g.turnos.indexOf(t) >= 0; }).map(function (g) { return cardMes(g, t); }).join('') + '</div>' + semGuarnicao(t) + '</div>'; }).join('');
      return '<header class="es-cab"><h3>Escala do mês</h3></header>' +
        '<div class="es-barra"><label class="campo"><span>Escala</span><select class="es-escolha"><option>Ordinário</option></select></label>' +
        '<label class="campo"><span>Mês</span><select class="es-escolha"><option>dezembro de 2026</option></select></label>' +
        '<p class="es-resumo">' + (44 - vazias) + ' de 44 vagas obrigatórias preenchidas, <span class="vazias">' + vazias + ' vazias</span></p>' +
        '<span class="direita"><button type="button" class="botao principal">Gerar pré-escala</button><button type="button" class="botao secundario">Ocultar guarnições completas</button></span></div>' +
        '<section class="es-mes-dia" aria-label="Dia 3"><div class="num"><b>3</b><small>quinta</small></div><div class="barra" aria-hidden="true"></div><div class="es-faixas">' + faixas + '</div></section>';
    }

    /* ---------- o rodapé e as janelas ---------- */
    function rodape() {
      var h = '';
      if (est.pego && !est.arrastando) {
        var t = PESSOAS[est.pego].t;
        h = '<div class="es-tocar" role="status"><p>Escolha a vaga para <b>' + nomeDe(est.pego) + '</b> (' + TURNOS[t].rot + '). As vagas onde ele cabe estão acesas.</p><button type="button" class="botao secundario" data-cancelar>Cancelar</button></div>';
      } else if (est.aviso) {
        h = '<div class="es-aviso' + (est.aviso.erro ? ' erro' : '') + '" role="status"><p>' + est.aviso.texto + '</p>' + (est.aviso.antes ? '<button type="button" class="botao secundario" data-desfazer>Desfazer</button>' : '') + '</div>';
      }
      return '<div class="es-rodape">' + h + '</div>';
    }
    function candidatos() {
      var k = est.janela, s = partes(k), fx = funcao(s.g, s.f), b = est.busca.trim().toLowerCase();
      function combina(c) { return !b || c.n.toLowerCase().indexOf(b) >= 0; }
      var noTurno = semFuncao(s.t).filter(function (id) { return cnhServe(id, fx.cnh); }).map(function (id) { var x = PESSOAS[id]; return { id: id, p: x.p, n: x.n, info: (x.s === 'saldo' ? 'Saldo' : 'Pronto ' + x.t) + (x.cnh ? ' · CNH ' + x.cnh : ''), tag: 'No turno, sem função' }; });
      var podem = noTurno.concat(DE_FORA.podem.filter(function (c) { return cnhServe2(c, fx.cnh); }));
      var acumular = Object.keys(pos).filter(function (id) { return pos[id] && partes(pos[id]).t === s.t && partes(pos[id]).g !== s.g && cnhServe(id, fx.cnh); }).slice(0, 3)
        .map(function (id) { var x = PESSOAS[id]; return { id: id, p: x.p, n: x.n, info: 'Está em ' + lugarTexto(pos[id]) + ', no mesmo turno', acu: true }; });
      return { podem: podem.filter(combina), semVol: DE_FORA.semVol.filter(function (c) { return cnhServe2(c, fx.cnh); }).filter(combina), acumular: acumular.filter(combina), choque: DE_FORA.choque.filter(function (c) { return cnhServe2(c, fx.cnh); }).filter(combina) };
    }
    function cnhServe2(c, exigida) { return !exigida || (!!c.cnh && NIVEL[c.cnh] >= NIVEL[exigida]); }
    function janelaEscolher() {
      var k = est.janela, s = partes(k), fx = funcao(s.g, s.f), cs = candidatos();
      var ABAS = [['podem', 'Podem ocupar'], ['semVol', 'Sem voluntariado'], ['acumular', 'Acumular'], ['choque', 'Em choque']];
      var lista = cs[est.abaJ];
      var linhas = lista.length ? lista.map(function (c, i) {
        var acao = est.abaJ === 'choque' ? 'Tirar de lá e escalar aqui' : est.abaJ === 'acumular' ? 'Acumular' : est.abaJ === 'semVol' ? 'Escalar mesmo assim' : 'Escolher';
        return '<button type="button" class="es-cand' + (est.abaJ === 'choque' ? ' choque' : '') + '" data-cand="' + i + '"><span class="posto">' + c.p + '</span><b>' + c.n + '</b><small>' + esc(c.info) + '</small>' + (c.tag ? '<span class="tag">' + c.tag + '</span>' : '') + '<span class="acao">' + acao + '</span></button>'; }).join('')
        : '<p class="es-sem-ninguem">' + (est.busca ? 'Ninguém com esse nome nesta aba.' : 'Ninguém nesta aba.') + '</p>';
      return '<div class="es-veu" data-fundo><div class="es-janela" role="dialog" aria-modal="true" aria-labelledby="ej-' + raiz.dataset.n + '">' +
        '<header><div><h4 id="ej-' + raiz.dataset.n + '">Escolher militar</h4><p>Quinta, 3 de dezembro, ' + TURNOS[s.t].rot + ': ' + fx.nome + (fx.cnh ? ' (CNH ' + fx.cnh + ')' : '') + ' na ' + guarnicao(s.g).nome + '.</p></div><button type="button" class="botao discreto so-icone" data-fechar aria-label="Fechar">' + ic('x') + '</button></header>' +
        '<label class="campo"><span class="so-leitor">Buscar por nome ou matrícula</span><input type="search" data-busca placeholder="Buscar por nome ou matrícula" value="' + esc(est.busca) + '"></label>' +
        '<div class="abas" role="tablist" aria-label="Quem pode ocupar">' + ABAS.map(function (a) { return '<button type="button" role="tab" data-abaj="' + a[0] + '" aria-selected="' + (est.abaJ === a[0]) + '">' + a[1] + '<span class="n">' + cs[a[0]].length + '</span></button>'; }).join('') + '</div>' +
        '<div class="es-cands" role="tabpanel">' + linhas + '</div>' +
        '<p class="es-fora">' + DE_FORA.foraTexto + '</p></div></div>';
    }
    function janelaTroca() {
      var tr = est.troca, quem = tr.quem, outro = ocupante(tr.k), origem = pos[quem];
      var volta = origem && !motivo(outro, origem) ? origem : null;
      tr.destinoDoOutro = volta;
      return '<div class="es-veu" data-fundo><div class="es-janela curta" role="dialog" aria-modal="true" aria-labelledby="et-' + raiz.dataset.n + '">' +
        '<header><div><h4 id="et-' + raiz.dataset.n + '">Trocar os dois?</h4></div></header>' +
        '<p class="texto"><b>' + nomeDe(quem) + '</b> vai para ' + lugarTexto(tr.k) + '.<br><b>' + nomeDe(outro) + '</b> ' + (volta ? 'vai para ' + lugarTexto(volta) + '.' : 'fica sem função, no mesmo turno.' + (origem ? ' Ele não pode ocupar ' + lugarTexto(origem) + ' (' + motivo(outro, origem).toLowerCase() + ').' : '')) + '</p>' +
        '<div class="pe"><button type="button" class="botao discreto" data-fechar>Cancelar</button><button type="button" class="botao principal" data-trocar>Trocar</button></div></div></div>';
    }

    /* ---------- desenhar ---------- */
    function desenhar() {
      var rola = raiz.scrollTop;
      raiz.classList.toggle('pegando', !!est.pego);
      raiz.classList.toggle('arrastando', est.arrastando);
      raiz.classList.toggle('com-janela', !!(est.janela || est.troca));
      raiz.innerHTML = (tela === 'efetivo' ? efetivo() : mes()) + rodape() + (est.janela ? janelaEscolher() : est.troca ? janelaTroca() : '');
      raiz.scrollTop = (est.janela || est.troca) ? 0 : rola;
      if (est.janela && !celular) { var b = raiz.querySelector('[data-busca]'); if (b && document.activeElement !== b && est.focarBusca) { b.focus(); est.focarBusca = false; } }
    }

    /* ---------- as ações ---------- */
    function avisar(texto, antes, erro) { est.aviso = { texto: texto, antes: antes, erro: erro }; clearTimeout(est.relogio); est.relogio = setTimeout(function () { est.aviso = null; if (!est.pego) desenhar(); }, 9000); }
    function copia() { var c = {}; for (var k in pos) c[k] = pos[k]; return c; }
    function soltar(quem, k) {
      var m = motivo(quem, k);
      if (m) { est.pego = null; avisar(nomeDe(quem) + ' não cabe nesta vaga: ' + m.toLowerCase() + '.', null, true); return desenhar(); }
      if (pos[quem] === k) { est.pego = null; return desenhar(); }
      var outro = ocupante(k);
      if (outro) { est.troca = { quem: quem, k: k }; est.pego = null; return desenhar(); }
      var antes = copia(); pos[quem] = k; est.pego = null;
      avisar(nomeDe(quem) + ' foi para ' + lugarTexto(k) + ', ' + TURNOS[partes(k).t].rot + '.', antes); desenhar();
    }
    function devolver(quem, t) {
      if (pos[quem] === null || PESSOAS[quem].t !== t) { est.pego = null; return desenhar(); }
      var antes = copia(), de = pos[quem]; pos[quem] = null; est.pego = null;
      avisar(nomeDe(quem) + ' saiu de ' + lugarTexto(de) + ' e continua no turno, sem função.', antes); desenhar();
    }
    function trocar() {
      var tr = est.troca, antes = copia(), outro = ocupante(tr.k), origem = pos[tr.quem];
      pos[tr.quem] = tr.k; pos[outro] = tr.destinoDoOutro || null; est.troca = null;
      avisar(nomeDe(tr.quem) + ' e ' + nomeDe(outro) + ' trocaram de lugar' + (tr.destinoDoOutro || !origem ? '.' : '; ' + nomeDe(outro) + ' ficou sem função.'), antes); desenhar();
    }

    /* ---------- o arrastar (mouse, caneta e dedo) ---------- */
    var gesto = null;
    function alvoEm(x, y) {
      var el = document.elementFromPoint(x, y); if (!el || !raiz.contains(el)) return null;
      return el.closest('[data-slot]') || el.closest('[data-volta]');
    }
    raiz.addEventListener('pointerdown', function (e) {
      if (est.janela || est.troca || e.button > 0) return;
      var p = e.target.closest('[data-mil]'); if (!p) return;
      gesto = { id: p.dataset.mil, x: e.clientX, y: e.clientY, tipo: e.pointerType, longo: null, fantasma: null, sob: null };
      // no toque, arrastar só depois de segurar (o deslizar curto rola a tela); no mouse, ao mover 5 px
      if (e.pointerType === 'touch') gesto.longo = setTimeout(function () { if (gesto) comecar(e.clientX, e.clientY); }, 380);
    });
    function comecar(x, y) {
      gesto.ativo = true; est.pego = gesto.id; est.arrastando = true; est.aviso = null; desenhar();
      var f = document.createElement('div'); f.className = 'es-fantasma'; f.innerHTML = placa(gesto.id, pos[gesto.id]).replace('class="placa pego"', 'class="placa"');
      document.body.appendChild(f); gesto.fantasma = f; mover(x, y);
    }
    function mover(x, y) {
      gesto.fantasma.style.left = x + 'px'; gesto.fantasma.style.top = y + 'px';
      var a = alvoEm(x, y);
      if (a !== gesto.sob) { if (gesto.sob) gesto.sob.classList.remove('sob'); if (a) a.classList.add('sob'); gesto.sob = a; }
    }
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
      if (!gesto) return;
      clearTimeout(gesto.longo);
      var g = gesto; gesto = null;
      if (!g.ativo) return;   // foi um toque/clique: quem cuida é o "click"
      g.fantasma.remove(); est.arrastando = false; ignorarClique = true; setTimeout(function () { ignorarClique = false; }, 0);
      var a = alvoEm(e.clientX, e.clientY);
      if (a && a.dataset.slot) soltar(g.id, a.dataset.slot);
      else if (a && a.dataset.volta) devolver(g.id, a.dataset.volta);
      else { est.pego = null; desenhar(); }
    });
    document.addEventListener('pointercancel', function () { if (!gesto) return; clearTimeout(gesto.longo); if (gesto.fantasma) gesto.fantasma.remove(); gesto = null; est.pego = null; est.arrastando = false; desenhar(); });
    var ignorarClique = false;

    /* ---------- tocar no militar e depois na vaga (celular e teclado), e os botões ---------- */
    raiz.addEventListener('click', function (e) {
      if (ignorarClique) return;
      var t = e.target;
      if (est.troca) { if (t.closest('[data-trocar]')) return trocar(); if (t.closest('[data-fechar]') || t.matches('[data-fundo]')) { est.troca = null; return desenhar(); } return; }
      if (est.janela) {
        if (t.closest('[data-fechar]') || t.matches('[data-fundo]')) { est.janela = null; est.busca = ''; est.abaJ = 'podem'; return desenhar(); }
        var aba = t.closest('[data-abaj]'); if (aba) { est.abaJ = aba.dataset.abaj; return desenhar(); }
        var c = t.closest('[data-cand]');
        if (c) {
          var lista = candidatos()[est.abaJ], cand = lista[+c.dataset.cand], k = est.janela;
          est.janela = null; est.busca = '';
          if (cand.id && est.abaJ === 'podem') { var antes = copia(); pos[cand.id] = k; avisar(nomeDe(cand.id) + ' foi para ' + lugarTexto(k) + '.', antes); }
          else avisar('Exemplo do mockup: ' + cand.p + ' ' + cand.n + ' ' + (est.abaJ === 'acumular' ? 'acumularia esta vaga.' : est.abaJ === 'choque' ? 'sairia do outro serviço e viria para cá.' : 'seria escalado aqui.'));
          est.abaJ = 'podem'; return desenhar();
        }
        return;
      }
      if (t.closest('[data-cancelar]')) { est.pego = null; return desenhar(); }
      if (t.closest('[data-desfazer]') && est.aviso && est.aviso.antes) { pos = est.aviso.antes; est.aviso = null; return desenhar(); }
      var p = t.closest('[data-mil]');
      if (p) {
        var id = p.dataset.mil;
        if (est.pego === id) { est.pego = null; return desenhar(); }
        if (est.pego) { var li = p.closest('[data-slot]'); if (li) return soltar(est.pego, li.dataset.slot); var v = p.closest('[data-volta]'); if (v && pos[est.pego] !== null) return devolver(est.pego, v.dataset.volta); }
        est.pego = id; est.aviso = null; desenhar();
        var f = raiz.querySelector('[data-mil="' + id + '"]'); if (f) f.focus();
        return;
      }
      var vaga = t.closest('[data-vaga]');
      if (vaga) { if (est.pego) return soltar(est.pego, vaga.dataset.vaga); est.janela = vaga.dataset.vaga; est.abaJ = 'podem'; est.focarBusca = true; return desenhar(); }
      var volta = t.closest('[data-volta]');
      if (volta && est.pego && pos[est.pego] !== null) return devolver(est.pego, volta.dataset.volta);
    });
    raiz.addEventListener('input', function (e) {
      if (e.target.hasAttribute('data-busca')) { est.busca = e.target.value; var p = e.target.selectionStart; desenhar(); var b = raiz.querySelector('[data-busca]'); b.focus(); b.setSelectionRange(p, p); }
    });
    raiz.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (est.janela) { est.janela = null; est.busca = ''; } else if (est.troca) est.troca = null; else if (est.pego) est.pego = null; else return;
      e.preventDefault(); desenhar();
    });

    if (op.janela) { est.janela = op.janela; }
    if (op.pego) { est.pego = op.pego; }
    desenhar();
    return { desenhar: desenhar };
  }

  var conta = 0;
  window.Escalar = { montar: function (raiz, tela, op) { raiz.dataset.n = String(++conta); return montar(raiz, tela, op); } };
})();
