// Área "Escala do mês: permuta, indicadores, removidos e divisória" do Manual (item 140 do pool da VALIDAÇÃO).
// Uma réplica da tela de hoje (DiaDaEscala, CardDaGuarnicao, Placa) e as alternativas de cada problema. Nomes e matrículas fictícios.
(function () {
  'use strict';

  // ---------------- os serviços, com as cores do cadastro do exemplo (a DESIGN não redesenha as cores: vêm de Configurações)
  var SV = {
    pronto: { n: 'Pronto', c: '#2F6B1E' },
    saldo: { n: 'Saldo', c: '#8DC67B' },
    jes: { n: 'JES', c: '#D21F1F' },
    pes: { n: 'PE Seguro', c: '#1FCFDB' }
  };

  // ---------------- os dados (fictícios)
  function p(posto, nome, mat, s, extra) { var o = { posto: posto, nome: nome, mat: mat, s: s }; for (var k in extra || {}) o[k] = extra[k]; return o; }
  function fn(f, oc, min, max, cnh) { return { f: f, oc: oc || [], min: min === undefined ? 1 : min, max: max === undefined ? Math.max(1, (oc || []).length) : max, cnh: cnh || null }; }

  function ordinario() {
    return {
      escala: 'Ordinário', dia: 1, semana: 'terça',
      faixas: [
        { h: '08h-20h', l: 'A', sv: ['pronto', 'saldo', 'jes'],
          removidos: ['ALVES', 'CAMPOS', 'LEITE', 'PRADO'],
          gs: [
            { n: 'Incêndio', v: 'ABT', fs: [
              fn('Chefe', [p('3º Sgt', 'RIBEIRO', '000201-1', 'saldo', { cota: '1/6' })]),
              fn('Motorista', [p('3º Sgt', 'QUEIROZ', '000202-2', 'pronto')], 1, 1, 'C'),
              fn('Auxiliar de linha', [p('Sd', 'NOGUEIRA', '000203-3', 'pronto')]),
              fn('Chefe de linha', [p('3º Sgt', 'MACEDO', '000204-4', 'pronto')]),
              fn('Combatente', [p('St', 'TEIXEIRA', '000205-5', 'pronto', { acu: 'Adjunto Apoio Aquartelado' })], 0, 1) ] },
            { n: 'Apoio Aquartelado', v: null, fs: [
              fn('Adjunto', [p('St', 'TEIXEIRA', '000205-5', 'pronto', { acu: 'Combatente Incêndio' })]),
              fn('Motorista da ACO', [p('3º Sgt', 'VASCONCELOS', '000206-6', 'saldo', { cota: '1/6' })], 1, 1, 'B'),
              fn('Despachante', [p('Sd', 'MOURA', '000207-7', 'pronto', { permuta: { de: 'Sd LIMA', num: '12/2026' } }), p('3º Sgt', 'FRANÇA', '000208-8', 'jes')], 1, 2) ] },
            { n: 'Resgate', v: 'AR', fs: [
              fn('Chefe', [], 1, 1),
              fn('Motorista', [p('2º Sgt', 'BATISTA', '000209-9', 'saldo', { cota: '1/6' })], 1, 1, 'C'),
              fn('Resgatista', [p('3º Sgt', 'CORREIA', '000210-0', 'saldo', { cota: '2/6', acu: 'Salva-vidas Salvamento' })], 1, 2) ] },
            { n: 'Salvamento', v: 'ABSA', fs: [
              fn('Motorista', [p('3º Sgt', 'PAIVA', '000211-1', 'pronto')], 1, 1, 'B'),
              fn('Chefe', [], 1, 1),
              fn('Salva-vidas', [p('3º Sgt', 'CORREIA', '000210-0', 'saldo', { cota: '2/6', acu: 'Resgatista Resgate' })], 1, 2) ] }
          ] },
        { h: '20h-08h', l: 'B', sv: ['pronto', 'saldo', 'jes'],
          removidos: ['ALVES', 'CAMPOS', 'LEITE', 'SOUTO'],
          gs: [
            { n: 'Incêndio', v: 'ABT', fs: [
              fn('Chefe', [p('3º Sgt', 'AMORIM', '000212-2', 'jes')]),
              fn('Motorista', [p('Cb', 'DANTAS', '000213-3', 'pronto')], 1, 1, 'C'),
              fn('Auxiliar de linha', [p('Sd', 'FONSECA', '000214-4', 'pronto')]),
              fn('Chefe de linha', [p('3º Sgt', 'GUSMÃO', '000215-5', 'jes')]),
              fn('Combatente', [], 0, 1) ] },
            { n: 'Apoio Aquartelado', v: null, fs: [
              fn('Adjunto', [p('St', 'LACERDA', '000216-6', 'pronto')]),
              fn('Motorista da ACO', [p('3º Sgt', 'XAVIER', '000217-7', 'jes')], 1, 1, 'B'),
              fn('Despachante', [p('Sd', 'PIMENTA', '000218-8', 'saldo', { cota: '3/6', permuta: { de: 'Cb ARRUDA', num: '13/2026' } })], 1, 2) ] },
            { n: 'Resgate', v: 'AR', fs: [
              fn('Chefe', [], 1, 1),
              fn('Motorista', [p('2º Sgt', 'BEZERRA', '000219-9', 'jes')], 1, 1, 'C'),
              fn('Resgatista', [p('3º Sgt', 'SALES', '000220-0', 'pronto')], 1, 2) ] },
            { n: 'Salvamento', v: 'ABSA', fs: [
              fn('Motorista', [p('3º Sgt', 'TORRES', '000221-1', 'pronto')], 1, 1, 'B'),
              fn('Chefe', [], 1, 1),
              fn('Salva-vidas', [], 1, 2) ] }
          ] }
      ]
    };
  }

  function peSeguro() {
    function g(mot, chefe, soc) {
      return [{ n: 'PE-Seguro', v: 'AR', fs: [
        fn('Motorista', mot ? [mot] : [], 0, 1, 'C'),
        fn('Chefe', chefe ? [chefe] : [], 0, 1),
        fn('Socorrista', soc || [], 0, 2) ] }];
    }
    return {
      escala: 'PE Seguro', dia: 1, semana: 'terça',
      faixas: [
        { h: '00h-08h', l: 'A', sv: ['pes'], removidos: ['BARRETO', 'ARAGÃO'], gs: g(null, null) },
        { h: '08h-16h', l: 'B', sv: ['pes'], removidos: [], gs: g(p('Sd', 'ARAGÃO', '000301-1', 'pes'), p('Sd', 'LINS', '000302-2', 'pes')) },
        { h: '16h-00h', l: 'C', sv: ['pes'], removidos: [], gs: g(p('Cb', 'MATOS', '000303-3', 'pes'), p('St', 'BARRETO', '000304-4', 'pes', { permuta: { de: '2º Sgt REGO', num: '14/2026' } })) }
      ]
    };
  }

  // ---------------- ícones (os do site: lucide)
  var IC = {
    troca: '<svg class="em-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/></svg>',
    acu: '<svg class="em-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
    mais: '<svg class="em-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>',
    visto: '<svg class="em-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    seta: '<svg class="em-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
    baixo: '<svg class="em-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    fora: '<svg class="em-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M8 12h8"/></svg>',
    fechar: '<svg class="em-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    somar: '<svg class="em-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>'
  };

  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }

  // ---------------- a placa
  function selo(o) {
    var s = SV[o.s];
    return '<span class="em-selo"><i style="background:' + s.c + '"></i>' + s.n + (o.cota ? ' <b>' + o.cota + '</b>' : '') + '</span>';
  }
  function seloAcu(o) { return '<span class="em-selo acu">' + IC.acu + '<span><span class="em-so-leitor">acumula com </span>' + esc(o.acu) + '</span></span>'; }

  function placa(o, op) {
    var s = SV[o.s], p1 = op.p1, p2 = op.p2;
    var top = '', bot = '', linha = '';
    if (p2 === 'hoje') {
      // hoje: o "acumula com" toma o lugar do serviço; o Pronto nunca aparece (é o serviço de todo dia)
      if (o.acu) top = 'acumula com ' + esc(o.acu);
      else if (o.s !== 'pronto') top = s.n + (o.cota ? ' <b>' + o.cota + '</b>' : '');
    } else if (p2 === 'A') {
      top = s.n + (o.cota ? ' <b>' + o.cota + '</b>' : '');
      if (o.acu) bot = IC.acu + '<span>acumula com ' + esc(o.acu) + '</span>';
    } else if (p2 === 'B') {
      top = selo(o);
      if (o.acu) bot = seloAcu(o);
    } else {
      linha = '<span class="em-selos">' + selo(o) + (o.acu ? seloAcu(o) : '') + '</span>';
    }
    var r1 = '<span class="em-r1"><span class="em-pat">' + o.posto + '</span>' + (top ? '<span class="em-ind' + (p2 === 'B' ? ' sl' : '') + '">' + top + '</span>' : '') + '</span>';
    var nome = '<span class="em-nome">' + esc(o.nome) + '</span>';
    var mat = '<span class="em-r3"><span class="em-mat">' + o.mat + '</span>' + (bot ? '<span class="em-ind bx' + (p2 === 'B' ? ' sl' : '') + '">' + bot + '</span>' : '') + '</span>';
    var pm = o.permuta, antes = '', meio = '', pe = '', fora = '', cls = '';
    if (pm) {
      if (p1 === 'hoje') meio = '<span class="em-perm" title="Permuta nº ' + pm.num + '">' + IC.troca + '<s>' + pm.de + '</s></span>';
      else if (p1 === 'A') { antes = '<span class="em-saiu" title="Permuta nº ' + pm.num + '"><span class="rot">' + IC.troca + 'Saiu</span><s>' + pm.de + '</s></span><span class="em-sep" aria-hidden="true"></span>'; cls = ' com-saiu'; }
      else if (p1 === 'B') { pe = '<span class="em-pe" title="Permuta nº ' + pm.num + '">' + IC.troca + '<span>No lugar de <b>' + pm.de + '</b></span></span>'; cls = ' com-pe'; }
      else fora = '<div class="em-fantasma" title="Permuta nº ' + pm.num + '"><s>' + pm.de + '</s><span>saiu por permuta</span>' + IC.troca + '</div>';
    }
    var dica = o.posto + ' ' + o.nome + ', ' + o.mat + ', ' + s.n + (o.acu ? ', acumula com ' + o.acu : '') + (pm ? ', no lugar de ' + pm.de + ' (permuta nº ' + pm.num + ')' : '');
    var corpo = '<div class="em-placa' + cls + (p2 === 'C' ? ' c-linha' : '') + '" style="--s:' + s.c + '" title="' + esc(dica) + '">' +
      '<span class="em-linhas">' + antes + r1 + meio + nome + mat + linha + pe + '</span>' +
      '<button type="button" class="em-mais" aria-label="Ações de ' + esc(o.nome) + '">' + IC.mais + '</button></div>';
    return fora ? '<div class="em-par">' + fora + corpo + '</div>' : corpo;
  }

  function encaixe(obr) {
    return '<button type="button" class="em-enc' + (obr ? ' obr' : '') + '">' + IC.somar + (obr ? 'Escolher militar' : 'Vaga opcional') + '</button>';
  }

  function cartao(g, op) {
    var faltam = g.fs.reduce(function (n, f) { return n + Math.max(0, f.min - f.oc.length); }, 0);
    var estado = faltam ? '<span class="em-falta">' + (faltam === 1 ? 'Falta 1' : 'Faltam ' + faltam) + '</span>' : '<span class="em-completa" role="img" aria-label="Completa" title="Completa">' + IC.visto + '</span>';
    return '<div class="em-cartao"><header><div><h4>' + g.n + '</h4>' + (g.v ? '<p>' + g.v + '</p>' : '') + '</div>' + estado + '</header>' +
      g.fs.map(function (f) {
        var lug = f.oc.map(function (o) { return placa(o, op); }).join('');
        for (var i = f.oc.length; i < f.max; i++) lug += encaixe(i < f.min);
        return '<div class="em-funcao"><p><span>' + f.f + '</span>' + (f.cnh ? '<span class="cnh">CNH ' + f.cnh + '</span>' : '') + '</p><div class="em-lugares">' + lug + '</div></div>';
      }).join('') + '</div>';
  }

  function etiqueta(k) { return '<span class="em-etq"><i style="background:' + SV[k].c + '"></i>' + SV[k].n + '</span>'; }

  function linhaRemovido(nome, horario, fx, idx) {
    return '<li>' + (horario ? '<span class="h">' + horario + '</span>' : '') + '<span class="n">' + nome + '</span>' +
      '<button type="button" class="em-permitir" data-permitir="' + fx + '|' + idx + '" aria-label="Permitir de novo ' + nome + ' neste turno" title="Tira a marca de remoção: a pré-escala poderá escalar este militar neste turno de novo. Ele não volta para a vaga agora.">Permitir de novo</button></li>';
  }

  function faixa(f, fi, op, larga) {
    var rem = '';
    if (op.p3 === 'B' && f.removidos.length) {
      rem = '<span class="em-rem-b"><button type="button" class="em-etq neutra" aria-expanded="false" data-abre-rem>' + IC.fora + f.removidos.length + (f.removidos.length === 1 ? ' removido' : ' removidos') + IC.baixo + '</button>' +
        '<div class="em-pop" role="dialog" aria-label="Removidos das ' + f.h + '" hidden><p class="t">Removidos das ' + f.h + '</p><ul>' +
        f.removidos.map(function (n, i) { return linhaRemovido(n, '', fi, i); }).join('') +
        '</ul><p class="ajuda">Quem foi tirado deste turno não volta quando a pré-escala é gerada de novo.</p></div></span>';
    }
    return '<div class="em-faixa' + (larga ? ' larga' : '') + '" data-faixa>' +
      '<div class="em-fx-cab"><span>' + f.h + '</span><span class="l">' + f.l + '</span>' + f.sv.map(etiqueta).join('') + rem + '</div>' +
      '<div class="em-cards">' + f.gs.map(function (g) { return cartao(g, op); }).join('') + '</div></div>';
  }

  function removidosDoDia(d) {
    var out = [];
    d.faixas.forEach(function (f, fi) { f.removidos.forEach(function (n, i) { out.push({ n: n, h: f.h, fi: fi, i: i }); }); });
    return out;
  }

  function painelRemovidos(d, op) {
    var todos = removidosDoDia(d);
    if (!todos.length || op.p3 === 'B' || op.p3 === 'C') return '';
    if (op.p3 === 'hoje') {
      return '<section class="em-rem" aria-label="Removidos"><h4>Removidos</h4><ul>' + todos.map(function (r) { return linhaRemovido(r.n, r.h, r.fi, r.i); }).join('') + '</ul></section>';
    }
    // A: recolhida; aberta, um grupo por turno
    return '<details class="em-rem-a"><summary>' + IC.seta + '<span>Removidos do dia</span><span class="em-conta">' + todos.length + '</span><span class="dica">quem não volta na pré-escala</span></summary>' +
      '<div class="grupos">' + d.faixas.filter(function (f) { return f.removidos.length; }).map(function (f) {
        var fi = d.faixas.indexOf(f);
        return '<div class="grupo"><p class="h">' + f.h + '</p><ul>' + f.removidos.map(function (n, i) { return linhaRemovido(n, '', fi, i); }).join('') + '</ul></div>';
      }).join('') + '</div></details>';
  }

  function dia(d, op, chave) {
    var todos = removidosDoDia(d);
    var colC = op.p3 === 'C' && todos.length ? '<button type="button" class="em-rem-c" data-gaveta="' + chave + '">' + todos.length + (todos.length === 1 ? ' removido' : ' removidos') + '</button>' : '';
    // o turno com mais de uma guarnição ocupa a linha inteira; o de uma só fica lado a lado com os outros (como hoje)
    return '<section class="em-dia" data-chave="' + chave + '" aria-label="Dia ' + d.dia + '">' +
      '<div class="em-num"><span class="n">' + d.dia + '</span><span class="s">' + d.semana + '</span>' + colC + '</div>' +
      '<div class="em-barra" aria-hidden="true"></div>' +
      '<div class="em-faixas p4-' + op.p4 + '">' + d.faixas.map(function (f, i) { return faixa(f, i, op, f.gs.length > 1); }).join('') + painelRemovidos(d, op) + '</div></section>';
  }

  // ---------------- a divisória entre os turnos
  // hoje (DiaDaEscala.divisorDa): todo turno depois do primeiro ganha a linha em cima; só com dois turnos de uma guarnição a linha vai entre as colunas (tela ≥ 1280 px).
  // A: a linha só no turno que começa uma linha nova da grade (medido depois de desenhar). B: lado a lado, a linha vai entre as colunas. C: nenhuma linha; o cabeçalho do turno vira uma faixa.
  function divisores(raiz, p4) {
    raiz.querySelectorAll('.em-faixas').forEach(function (g) {
      var fx = [].slice.call(g.querySelectorAll(':scope > [data-faixa]'));
      fx.forEach(function (f) { f.classList.remove('dv-linha', 'dv-coluna'); });
      if (fx.length < 2 || p4 === 'C') return;
      if (p4 === 'hoje') {
        var coluna = fx.length === 2 && !fx.some(function (f) { return f.classList.contains('larga'); }) && window.innerWidth >= 1280;
        fx.forEach(function (f, i) { if (i) f.classList.add(coluna ? 'dv-coluna' : 'dv-linha'); });
        return;
      }
      var tops = fx.map(function (f) { return f.offsetTop; });
      fx.forEach(function (f, i) {
        if (!i) return;
        var novaLinha = tops[i] > tops[i - 1] + 2;
        if (novaLinha) f.classList.add('dv-linha');
        else if (p4 === 'B') f.classList.add('dv-coluna');
      });
    });
  }

  // ---------------- a tela inteira
  var DADOS = { ord: ordinario(), pes: peSeguro() };
  var RECOMENDADA = { p1: 'A', p2: 'B', p3: 'B', p4: 'A' };
  var op = window.EM_APROVADA || { p1: 'A', p2: 'B', p3: 'B', p4: 'A' };
  var largura = 'larga';

  function desenhaTela() {
    // a prancha da versão aprovada: cada [data-cena] é uma tela só, larga ou de celular
    document.querySelectorAll('[data-cena]').forEach(function (el) {
      var k = el.getAttribute('data-cena');
      el.innerHTML = '<div class="em-tela' + (el.getAttribute('data-larg') === 'celular' ? ' celular' : '') + '">' + dia(DADOS[k], op, k) + '</div>';
    });
    desenhaPecas();
    var raiz = document.querySelector('[data-tela]');
    if (!raiz) { divisores(document, op.p4); return; }
    raiz.innerHTML = ['ord', 'pes'].map(function (k) {
      return '<figure class="em-cena"><figcaption><b>Escala ' + DADOS[k].escala + '</b>' + (k === 'ord' ? ' (dois turnos empilhados: cada um com quatro guarnições, ocupa a linha inteira)' : ' (três turnos de uma guarnição só, lado a lado: o acúmulo de turnos)') + '</figcaption>' +
        '<div class="em-tela' + (largura === 'celular' ? ' celular' : '') + '">' + dia(DADOS[k], op, k) + '</div></figure>';
    }).join('');
    divisores(document, op.p4);
    desenhaPerto();
  }

  // ---------------- as peças de perto da versão aprovada
  function desenhaPecas() {
    var a = document.querySelector('[data-peca="permuta"]');
    if (a) {
      var desp = DADOS.ord.faixas[0].gs[1].fs[2], desp2 = DADOS.ord.faixas[1].gs[1].fs[2], pe = DADOS.pes.faixas[2].gs[0].fs[1];
      a.innerHTML = '<div class="em-perto"><p class="t">No cartão largo</p>' + cartao({ n: 'Apoio Aquartelado', v: null, fs: [desp, { f: 'Despachante, à noite', cnh: null, min: 0, max: 1, oc: desp2.oc }] }, op) + '</div>' +
        '<div class="em-perto"><p class="t">No cartão estreito</p><div class="estreito">' + cartao({ n: 'PE-Seguro', v: 'AR', fs: [pe] }, op) + '</div></div>';
    }
    var b = document.querySelector('[data-peca="selos"]');
    if (b) {
      var casos = [
        ['Saldo, com a cota', fn('Chefe', [p('3º Sgt', 'RIBEIRO', '000201-1', 'saldo', { cota: '1/6' })])],
        ['Pronto: agora aparece', fn('Motorista', [p('3º Sgt', 'QUEIROZ', '000202-2', 'pronto')], 1, 1, 'C')],
        ['JES', fn('Despachante', [p('3º Sgt', 'FRANÇA', '000208-8', 'jes')])],
        ['Pronto e acúmulo', fn('Adjunto', [p('St', 'TEIXEIRA', '000205-5', 'pronto', { acu: 'Combatente Incêndio' })])],
        ['Saldo, cota e acúmulo', fn('Resgatista', [p('3º Sgt', 'CORREIA', '000210-0', 'saldo', { cota: '2/6', acu: 'Salva-vidas Salvamento' })])]
      ];
      b.innerHTML = casos.map(function (c) { return '<div class="em-perto"><p class="t">' + c[0] + '</p>' + cartao({ n: 'Resgate', v: 'AR', fs: [c[1]] }, op) + '</div>'; }).join('');
    }
    var fx = document.querySelector('[data-peca="faixa"]');
    if (fx) {
      // dois turnos empilhados da Ordinário, só com o Apoio Aquartelado, para ver a faixa marcar o começo de cada um
      fx.innerHTML = '<div class="em-tela"><div class="em-faixas p4-' + op.p4 + '" data-chave="ord">' + DADOS.ord.faixas.map(function (f, i) {
        return faixa({ h: f.h, l: f.l, sv: f.sv, removidos: f.removidos, gs: [f.gs[1]] }, i, op, true);
      }).join('') + '</div></div>';
    }
    var c = document.querySelector('[data-peca="removidos"]');
    if (c) {
      var f = DADOS.ord.faixas[0];
      c.innerHTML = '<div class="em-tela"><div class="em-faixas em-fixo p4-' + op.p4 + '" data-chave="ord">' + faixa({ h: f.h, l: f.l, sv: f.sv, removidos: f.removidos, gs: [] }, 0, op, true) + '</div></div>';
      var r = c.querySelector('.em-rem-b');
      if (r) { r.querySelector('.em-pop').hidden = false; r.querySelector('[data-abre-rem]').setAttribute('aria-expanded', 'true'); }
    }
  }

  // ---------------- os de perto (seções 1 e 2)
  function desenhaPerto() {
    var p1 = document.querySelector('[data-perto="p1"]');
    if (p1) {
      var desp = DADOS.ord.faixas[0].gs[1].fs[2], desp2 = DADOS.ord.faixas[1].gs[1].fs[2], pe = DADOS.pes.faixas[2].gs[0].fs[1];
      p1.innerHTML = ['hoje', 'A', 'B', 'C'].map(function (k) {
        var o = { p1: k, p2: k === 'hoje' ? 'hoje' : op.p2 };
        var g = { n: 'Apoio Aquartelado', v: null, fs: [desp, { f: 'Despachante, à noite', cnh: null, min: 0, max: 1, oc: desp2.oc }] };
        var g2 = { n: 'PE-Seguro', v: 'AR', fs: [pe] };
        return '<div class="em-perto' + (op.p1 === k ? ' na-tela' : '') + '"><p class="t">' + NOMES.p1[k] + '</p>' + cartao(g, o) + '<div class="estreito">' + cartao(g2, o) + '</div>' +
          '<button type="button" class="botao discreto" data-ver="p1:' + k + '">' + (op.p1 === k ? 'Na tela, no alto' : 'Ver na tela') + '</button></div>';
      }).join('');
    }
    var p2 = document.querySelector('[data-perto="p2"]');
    if (p2) {
      var fs = [
        fn('Chefe', [p('3º Sgt', 'RIBEIRO', '000201-1', 'saldo', { cota: '1/6' })]),
        fn('Motorista', [p('3º Sgt', 'QUEIROZ', '000202-2', 'pronto')], 1, 1, 'C'),
        fn('Adjunto', [p('St', 'TEIXEIRA', '000205-5', 'pronto', { acu: 'Combatente Incêndio' })]),
        fn('Resgatista', [p('3º Sgt', 'CORREIA', '000210-0', 'saldo', { cota: '2/6', acu: 'Salva-vidas Salvamento' })]),
        fn('Despachante', [p('3º Sgt', 'FRANÇA', '000208-8', 'jes')])
      ];
      p2.innerHTML = ['hoje', 'A', 'B', 'C'].map(function (k) {
        return '<div class="em-perto' + (op.p2 === k ? ' na-tela' : '') + '"><p class="t">' + NOMES.p2[k] + '</p>' + cartao({ n: 'Exemplos', v: 'os cinco casos', fs: fs }, { p1: 'A', p2: k }) +
          '<button type="button" class="botao discreto" data-ver="p2:' + k + '">' + (op.p2 === k ? 'Na tela, no alto' : 'Ver na tela') + '</button></div>';
      }).join('');
    }
    document.querySelectorAll('[data-ver]').forEach(function (b) {
      var pr = b.getAttribute('data-ver').split(':');
      if (b.closest('.em-perto')) return;
      var ativo = op[pr[0]] === pr[1];
      b.textContent = ativo ? 'Na tela, no alto' : 'Ver na tela';
      b.closest('.em-alt').classList.toggle('na-tela', ativo);
    });
  }

  var NOMES = {
    p1: { hoje: 'Hoje', A: 'A. Quem saiu, em cima', B: 'B. "No lugar de", no pé', C: 'C. Duas placas' },
    p2: { hoje: 'Hoje', A: 'A. Serviço em cima, acúmulo embaixo', B: 'B. Selos nos dois cantos', C: 'C. Uma linha de selos' },
    p3: { hoje: 'Hoje', A: 'A. Recolhida no fim do dia', B: 'B. No cabeçalho do turno', C: 'C. Na coluna do dia' },
    p4: { hoje: 'Hoje', A: 'A. Só entre linhas', B: 'B. Vertical entre colunas', C: 'C. Sem linha: cabeçalho em faixa' }
  };

  function desenhaEscolhas() {
    var raiz = document.querySelector('[data-escolhas]');
    if (!raiz) return;
    var rot = { p1: '1. Permuta', p2: '2. Indicadores', p3: '3. Removidos', p4: '4. Divisória' };
    raiz.innerHTML = ['p1', 'p2', 'p3', 'p4'].map(function (k) {
      return '<div class="em-grupo" role="radiogroup" aria-label="' + rot[k] + '"><span class="rot">' + rot[k] + '</span>' +
        ['hoje', 'A', 'B', 'C'].map(function (v) {
          return '<button type="button" role="radio" aria-checked="' + (op[k] === v) + '" data-op="' + k + ':' + v + '"' + (RECOMENDADA[k] === v ? ' class="rec" title="Minha recomendação"' : '') + '>' + NOMES[k][v] + '</button>';
        }).join('') + '</div>';
    }).join('') +
      '<div class="em-grupo" role="radiogroup" aria-label="Largura"><span class="rot">Largura</span>' +
      '<button type="button" role="radio" aria-checked="' + (largura === 'larga') + '" data-larg="larga">Tela larga</button>' +
      '<button type="button" role="radio" aria-checked="' + (largura === 'celular') + '" data-larg="celular">Celular (400 px)</button></div>' +
      '<div class="em-atalhos"><button type="button" class="botao secundario" data-tudo="rec">Minha recomendação</button><button type="button" class="botao discreto" data-tudo="hoje">Tudo como hoje</button></div>';
  }

  function aplica() { desenhaEscolhas(); desenhaTela(); }

  // ---------------- a gaveta dos removidos (3C)
  function abreGaveta(chave, origem) {
    var d = DADOS[chave], g = document.querySelector('[data-gaveta-painel]');
    g.querySelector('.cab h3').textContent = 'Removidos do dia ' + d.dia + ', escala ' + d.escala;
    g.querySelector('.corpo').innerHTML = d.faixas.filter(function (f) { return f.removidos.length; }).map(function (f) {
      var fi = d.faixas.indexOf(f);
      return '<div class="grupo" data-chave="' + chave + '"><p class="h">' + f.h + ' ' + f.l + '</p><ul>' + f.removidos.map(function (n, i) { return linhaRemovido(n, '', fi, i); }).join('') + '</ul></div>';
    }).join('') + '<p class="ajuda">"Permitir de novo" tira a marca de remoção: a pré-escala poderá escalar o militar neste turno de novo. Ele não volta para a vaga agora.</p>';
    g.setAttribute('data-chave', chave);
    g.hidden = false;
    g._origem = origem;
    g.querySelector('.fecha').focus();
  }
  function fechaGaveta() {
    var g = document.querySelector('[data-gaveta-painel]');
    if (g.hidden) return;
    g.hidden = true;
    if (g._origem && document.body.contains(g._origem)) g._origem.focus();
  }

  function fechaPops(exceto) {
    document.querySelectorAll('.em-rem-b').forEach(function (r) {
      if (r === exceto || r.closest('.em-fixo')) return;
      r.querySelector('.em-pop').hidden = true;
      r.querySelector('[data-abre-rem]').setAttribute('aria-expanded', 'false');
    });
  }

  function aviso(t) {
    var a = document.querySelector('[data-aviso]');
    a.textContent = t; a.hidden = false;
    clearTimeout(aviso._t); aviso._t = setTimeout(function () { a.hidden = true; }, 3200);
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!e.target.closest('.em-rem-b')) fechaPops();
    if (!b) return;
    if (b.hasAttribute('data-op')) { var x = b.getAttribute('data-op').split(':'); op[x[0]] = x[1]; aplica(); return; }
    if (b.hasAttribute('data-larg')) { largura = b.getAttribute('data-larg'); aplica(); return; }
    if (b.hasAttribute('data-tudo')) { var t = b.getAttribute('data-tudo'); ['p1', 'p2', 'p3', 'p4'].forEach(function (k) { op[k] = t === 'rec' ? RECOMENDADA[k] : 'hoje'; }); aplica(); return; }
    if (b.hasAttribute('data-ver')) {
      var y = b.getAttribute('data-ver').split(':'); op[y[0]] = y[1]; aplica();
      document.getElementById('tela').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    if (b.hasAttribute('data-abre-rem')) {
      var r = b.closest('.em-rem-b'), pop = r.querySelector('.em-pop'), abrir = pop.hidden;
      fechaPops(r); pop.hidden = !abrir; b.setAttribute('aria-expanded', String(abrir));
      return;
    }
    if (b.hasAttribute('data-gaveta')) { abreGaveta(b.getAttribute('data-gaveta'), b); return; }
    if (b.classList.contains('fecha')) { fechaGaveta(); return; }
    if (b.hasAttribute('data-permitir')) {
      var chave = b.closest('[data-chave]').getAttribute('data-chave'), z = b.getAttribute('data-permitir').split('|');
      var f = DADOS[chave].faixas[+z[0]], nome = f.removidos[+z[1]];
      f.removidos.splice(+z[1], 1);
      var naGaveta = !!b.closest('[data-gaveta-painel]');
      aplica();
      if (naGaveta) abreGaveta(chave, document.querySelector('[data-gaveta="' + chave + '"]'));
      aviso(nome + ' poderá ser escalado de novo nas ' + f.h + ' pela pré-escala. Ele não volta para a vaga agora.');
      return;
    }
    if (b.hasAttribute('data-exemplo')) { DADOS = { ord: ordinario(), pes: peSeguro() }; aplica(); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var aberto = document.querySelector('.em-rem-b .em-pop:not([hidden])');
    if (aberto) { var bt = aberto.parentNode.querySelector('[data-abre-rem]'); fechaPops(); bt.focus(); return; }
    fechaGaveta();
  });

  // a divisória medida depende da largura: refaz quando a largura muda
  var ultima = 0;
  window.addEventListener('resize', function () {
    if (window.innerWidth === ultima) return;
    ultima = window.innerWidth;
    requestAnimationFrame(function () { divisores(document, op.p4); });
  });

  aplica();
  window.EscalaDoMes = { op: op, aplica: aplica, divisores: divisores };
})();
