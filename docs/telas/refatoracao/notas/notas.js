// As notas de escalas (item 223, 17/12/2026): a marca na Grade e nas listas, e o quadro "Notas". Nomes e matrículas são inventados; hoje é 17/12/2026.
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var ic = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; };
  var I = {
    nota: ic('<path d="M15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9z"/><path d="M15 3v6h6"/>'),
    carro: ic('<path d="M3 16V11l2-5h14l2 5v5"/><path d="M3 16h18"/><circle cx="7" cy="17" r="1.8"/><circle cx="17" cy="17" r="1.8"/><path d="M5 11h14"/>'),
    abt: ic('<path d="M2 16V8h11v8"/><path d="M13 10h5l3 3v3H13"/><circle cx="6" cy="17" r="1.8"/><circle cx="17" cy="17" r="1.8"/><path d="M4 6h7"/>'),
    mais: ic('<path d="M12 5v14M5 12h14"/>'),
    check: ic('<path d="m5 12 5 5L20 7"/>'),
    seta: ic('<path d="m6 9 6 6 6-6"/>'),
    pessoa: ic('<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>'),
    unidade: ic('<path d="M4 21V7l8-4 8 4v14"/><path d="M9 21v-5h6v5"/>'),
    info: ic('<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.5h.01"/>'),
    sino: ic('<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 8 2.5 8h-17S6 15 6 9"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/>'),
    x: ic('<path d="M6 6l12 12M18 6 6 18"/>')
  };
  var E = { marca: 'faixa', espiada: 'tav', largura: 'pc', quadro: 'quadrados', por: '3', info: {}, placa: 'nova', aberta: {}, encerrando: null, encerradas: {}, mostrando: null, aviso: null };

  // ---------- os militares do pedaço da Grade ----------
  var PR = 'var(--pronto)', JE = 'var(--jes)';
  var GRADE = [
    { equipe: 'Alfa · 8 militares' },
    { id: 'nog', posto: 'Sd', nome: 'NOGUEIRA', mat: '104512-3', nota: { n: 1, primeira: 'Não escalar de 10 a 20: curso de mergulho.', prazo: null }, dias: 'A.B...A' },
    { id: 'tav', posto: '3º Sgt', nome: 'TAVARES', mat: '102231-7', moto: ['abt', 'D'], nota: { n: 3, primeira: 'Entregar a cópia da CNH renovada.', prazo: '2026-12-15' }, dias: '.A.B.A.' },
    { id: 'lac', posto: 'Sd', nome: 'LACERDA BRANDÃO', mat: '105078-2', ext: true, nota: { n: 1, primeira: 'Só escalar no ABT 21: pediu para ficar perto de casa.', prazo: '2026-12-31' }, dias: 'B...A.B' },
    { posto: 'Cb', nome: 'GALVÃO', mat: '103390-4', moto: ['carro', 'B'], dias: '..A.B..', peculio: true },
    { posto: 'Sd', nome: 'MACEDO', mat: '104876-0', dias: 'A.B..A.' },
    { posto: '2º Sgt', nome: 'CARDOSO', mat: '101945-5', moto: ['abt', 'E'], dias: '.B..A.B' },
    { posto: 'Sd', nome: 'PAIVA', mat: '105311-9', dias: 'B..A..A' },
    { posto: 'Cb', nome: 'QUEIROZ', mat: '103702-1', moto: ['carro', 'B'], dias: '.A..B..' }
  ];
  var DIAS = [[14, 'seg'], [15, 'ter'], [16, 'qua'], [17, 'qui'], [18, 'sex'], [19, 'sáb'], [20, 'dom']];
  var ddmm = function (d) { return d.slice(8, 10) + '/' + d.slice(5, 7); };
  function dica(m) {
    var venc = m.prazo && m.prazo < '2026-12-17' ? ' (prazo vencido em ' + ddmm(m.prazo) + ')' : '';
    var mais = m.n > 1 ? ' · +' + (m.n - 1) + (m.n === 2 ? ' nota' : ' notas') : '';
    return m.primeira + venc + mais;
  }
  var comEtq = function () { return E.marca !== 'faixa'; }, comFaixa = function () { return E.marca !== 'etiqueta'; };
  function etiqueta(m, pequena, id) {
    return '<button type="button" class="nt-etq' + (pequena ? ' pequena' : '') + '" data-dica="' + dica(m).replace(/"/g, '&quot;') + '"' + (id ? ' data-mostra="' + id + '"' : '') + ' aria-label="' + m.n + (m.n === 1 ? ' nota' : ' notas') + ' das Escalas: ' + dica(m).replace(/"/g, '&quot;') + '">' + I.nota + m.n + '</button>';
  }
  function placa(l, cel) {
    var m = l.nota, hoje = E.marca;
    var canto = '';
    if (hoje === 'hoje') canto = '';
    else if (m && comEtq()) canto += etiqueta(m, cel);
    if (l.moto) canto += '<span class="nt-moto">' + I[l.moto[0]] + '<b>' + l.moto[1] + '</b></span>';
    var bolinha = hoje === 'hoje' && m ? '<span class="bolinha" title="' + dica(m) + '"></span>' : '';
    return '<div' + (m && !cel && hoje !== 'hoje' ? ' data-espia="' + l.id + '"' : '') + ' class="nt-placa' + (m && hoje !== 'hoje' && comFaixa() ? ' faixa' : '') + '">' +
      '<span class="nt-l1">' + bolinha + '<small>' + l.posto + '</small><strong>' + l.nome + '</strong>' + (l.ext ? '<span class="nt-ext">Externo</span>' : '') + '</span>' +
      '<span class="nt-mat">' + l.mat + (l.ext ? ' · 2ª SB' : '') + '</span>' +
      (canto ? '<span class="nt-canto">' + canto + '</span>' : '') + '</div>';
  }
  function grade() {
    var cel = E.largura === 'cel';
    var cab = '<thead><tr><th class="mil">Militar</th>' + DIAS.map(function (d) { return '<th' + (d[0] > 18 ? ' class="fds"' : '') + '><b>' + d[0] + '</b>' + d[1] + '</th>'; }).join('') + (cel ? '' : '<th class="resto"></th>') + '</tr></thead>';
    var corpo = GRADE.map(function (l) {
      if (l.equipe) return '<tr class="equipe"><th>' + l.equipe + '</th><td colspan="' + (DIAS.length + (cel ? 0 : 1)) + '"></td></tr>';
      return '<tr><th class="mil">' + placa(l, cel) + '</th>' + l.dias.split('').map(function (c, i) {
        var s = c === 'A' ? '<span class="nt-serv" style="--cor:' + PR + '">A</span>' : c === 'B' ? '<span class="nt-serv" style="--cor:' + JE + '">J</span>' : '';
        return '<td' + (DIAS[i][0] > 18 ? ' class="fds"' : '') + '>' + s + '</td>';
      }).join('') + (cel ? '' : '<td class="resto"></td>') + '</tr>';
    }).join('');
    var el = $('[data-grade]');
    el.className = 'nt-moldura' + (cel ? ' nt-grade-cel' : ' nt-grade-pc');
    el.style.maxWidth = cel ? '390px' : '';
    el.innerHTML = '<table class="nt-t">' + cab + '<tbody>' + corpo + '</tbody></table>' + espiada();
    $('[data-leg-grade]').textContent = E.marca === 'hoje'
      ? 'Como está hoje: a bolinha antes da patente, de 8 px. Tem também a nota do Pecúlio do Cb GALVÃO, que hoje conta.'
      : cel ? (E.marca === 'faixa' ? 'Celular em tela cheia: a coluna do militar tem 112 px, e a faixa fica inteira. Sem mouse, não há espiada: tocar no nome abre a ficha, com as notas no alto, como hoje.' : 'Celular em tela cheia: a coluna do militar tem 112 px. A etiqueta fica no canto, em cima da marca de motorista, e é o nome que corta.')
        : E.marca === 'faixa' ? 'Computador: pare o mouse no nome de quem tem a faixa. Depois de meio segundo abre a espiada, ao lado da coluna, com as notas abertas; ela fecha quando o mouse sai. A do 3º Sgt TAVARES está aberta para você ver.' : 'Computador: a coluna do militar tem 208 px, como hoje. A etiqueta fica no canto direito, antes da marca de motorista.';
    if (E.marca === 'hoje') $$('[data-grade] .nt-placa').forEach(function (p, i) { var l = GRADE.filter(function (x) { return !x.equipe; })[i]; if (l.peculio) p.querySelector('.nt-l1').insertAdjacentHTML('afterbegin', '<span class="bolinha" title="Atualizar o telefone de contato."></span>'); });
  }

  // a espiada: as notas abertas das Escalas de quem tem a faixa (até três; o resto, "e mais N"). Os textos chegam numa consulta só desse militar, ao abrir: a Grade segue só com a contagem e a primeira.
  var ESPIA = {
    nog: [{ t: 'Não escalar de 10 a 20: curso de mergulho.', de: '3º Sgt TAVARES, 16/12', prazo: 'sem prazo' }],
    tav: [{ t: 'Entregar a cópia da CNH renovada.', de: 'você, 09/12', venc: 'prazo venceu em 15/12' }, { t: 'Conferir o turno trocado do dia 22.', de: 'Cb PAIVA, 14/12', prazo: 'prazo 22/12' }, { t: 'Não escalar no ABT 21 à noite.', de: '1º Ten SAMPAIO, 11/12', prazo: 'sem prazo' }],
    lac: [{ t: 'Só escalar no ABT 21: pediu para ficar perto de casa.', de: '2º Sgt CARDOSO, 12/12', prazo: 'prazo 31/12' }]
  };
  function espiada() {
    if (E.marca !== 'faixa' || E.largura !== 'pc' || !E.espiada) return '';
    var n = ESPIA[E.espiada], l = GRADE.filter(function (x) { return x.id === E.espiada; })[0];
    return '<div class="nt-espiada" data-espiada="' + E.espiada + '" role="tooltip"><header><i></i>' + n.length + (n.length === 1 ? ' nota' : ' notas') + ' das Escalas<small>' + l.posto + ' ' + l.nome + '</small></header><ul>' +
      n.map(function (x) { return '<li><p>' + x.t + '</p><small>' + x.de + ' · ' + (x.venc ? '<span class="venc">' + x.venc + '</span>' : x.prazo) + '</small></li>'; }).join('') +
      '</ul><footer>Clique no nome para abrir a ficha, com as notas no alto.</footer></div>';
  }
  function posicionaEspiada() {
    var c = $('[data-espiada]'); if (!c) return;
    var p = $('[data-espia="' + c.dataset.espiada + '"]'), g = $('[data-grade]'); if (!p) return;
    var rp = p.getBoundingClientRect(), rg = g.getBoundingClientRect();
    c.style.left = rp.right - rg.left + 12 + 'px'; c.style.top = rp.top - rg.top - 4 + 'px';
  }

  // ---------- a lista "Escolher militar" ----------
  var LISTA = [
    { posto: 'Sd', nome: 'NOGUEIRA', info: 'Folga · 28 h desde o último serviço', nota: GRADE[1].nota, id: 'nog' },
    { posto: 'Sd', nome: 'MACEDO', info: 'Folga · 52 h desde o último serviço' },
    { posto: '3º Sgt', nome: 'TAVARES', info: 'Folga · voluntário nesse horário', nota: GRADE[2].nota, id: 'tav' },
    { posto: 'Cb', nome: 'GALVÃO', info: 'Folga · 76 h desde o último serviço' }
  ];
  function lista() {
    var faixa = E.marca !== 'etiqueta' && E.marca !== 'hoje', etq = E.marca !== 'faixa' && E.marca !== 'hoje';
    $('[data-lista]').innerHTML = '<div class="nt-lista-cab"><b>Escolher militar</b><small>Pronto, quinta 17/12, 08h–08h · ABT 21, motorista</small></div>' +
      LISTA.map(function (l) {
        var m = l.nota, aberto = m && E.mostrando === l.id;
        var linhaNota = m && E.marca === 'faixa' ? '<span class="linha-da-nota">' + I.nota + '<span>' + m.primeira + '</span>' + (m.prazo && m.prazo < '2026-12-17' ? '<b class="venc">prazo venceu em ' + ddmm(m.prazo) + '</b>' : '') + (m.n > 1 ? '<b>+' + (m.n - 1) + '</b>' : '') + '</span>' : '';
        return '<div class="nt-item' + (m && faixa ? ' faixa' : '') + '"><span class="nome"><small>' + l.posto + '</small><span>' + l.nome + '</span>' +
          (m && etq ? etiqueta(m, false, l.id) : '') + (m && E.marca === 'hoje' ? '<span class="bolinha" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--tinta)"></span>' : '') + '</span>' +
          '<button type="button" class="botao secundario escolher" style="min-height:32px;padding:0 12px;font-size:var(--t13)">Escolher</button>' +
          '<span class="info">' + l.info + '</span>' + linhaNota +
          (aberto && E.marca !== 'faixa' ? '<p class="texto-da-nota">' + I.nota + '<span>' + dica(m) + '</span></p>' : '') + '</div>';
      }).join('');
  }

  // ---------- o quadro "Notas" ----------
  var NOTAS = [
    { id: 'a', texto: 'Não escalar de 10 a 20: curso de mergulho.', autor: '3º Sgt TAVARES', em: '16/12', prazo: null, pode: true,
      lembra: [{ u: 'Escalante da 1ª SB', pessoas: 2, cumpriram: 0 }, { p: '2º Sgt CARDOSO', ok: false }, { p: 'Cb PAIVA', ok: false }, { p: 'Você', ok: false }, { p: '1º Ten SAMPAIO', ok: false }] },
    { id: 'b', texto: 'Entregar a cópia da CNH renovada.', autor: 'você', em: '09/12', prazo: '2026-12-15', pode: true, lembra: [{ p: 'Sd NOGUEIRA', ok: true, quando: '12/12' }] },
    { id: 'c', texto: 'Atualizar o telefone de contato na ficha.', autor: 'Cb MORAES', em: '02/12', prazo: '2026-12-20', pode: false, modulo: 'Pecúlio', lembra: [] }
  ];
  var ENCERRADAS = [{ texto: 'Trocar o turno do dia 05 com o Sd MACEDO.', por: 'você', em: '04/12', como: 'trocado na Grade' }, { texto: 'Conferir o afastamento de novembro.', por: '2º Sgt CARDOSO', em: '28/11', como: null }];
  function contagem(n) {
    var tot = 0, ok = 0;
    n.lembra.forEach(function (l) { if (l.u) { tot += l.pessoas; ok += l.cumpriram; } else { tot += 1; ok += l.ok ? 1 : 0; } });
    return { tot: tot, ok: ok };
  }
  function prazo(n) {
    if (!n.prazo) return '<span>sem prazo</span>';
    if (n.prazo < '2026-12-17') return '<span class="vencido">prazo venceu em ' + ddmm(n.prazo) + '</span>';
    var d = Math.round((Date.parse(n.prazo) - Date.parse('2026-12-17')) / 864e5);
    return '<span>prazo ' + ddmm(n.prazo) + (d === 0 ? ', hoje' : d === 1 ? ', amanhã' : ', faltam ' + d + ' dias') + '</span>';
  }
  function nota(n, onde) {
    if (E.encerradas[n.id]) return '';
    var c = contagem(n), aberta = E.aberta[onde + n.id], todos = c.tot && c.ok === c.tot;
    var lembrete = c.tot ? '<span><button type="button" class="nt-lembra' + (todos ? ' todos' : '') + '" data-lembra="' + onde + n.id + '" aria-expanded="' + !!aberta + '">Lembrete: ' + c.ok + ' de ' + c.tot + (c.ok === 1 ? ' cumpriu' : ' cumpriram') + I.seta + '</button></span>' : '';
    var acao = !n.pode ? '' : E.encerrando === onde + n.id ? '' : '<button type="button" class="nt-pequeno discreto acao" data-encerra="' + onde + n.id + '">' + I.check + 'Encerrar</button>';
    var pessoas = aberta ? '<ul class="nt-pessoas">' + n.lembra.map(function (l) {
      if (l.u) return '<li class="' + (l.cumpriram >= l.pessoas ? 'feito' : '') + '">' + I.unidade + '<span><b>' + l.u + '</b></span><em>' + l.pessoas + ' pessoas, ' + (l.cumpriram ? l.cumpriram + ' cumpriram' : 'nenhuma cumpriu') + '</em></li>';
      return '<li class="' + (l.ok ? 'feito' : '') + '">' + (l.ok ? I.check : I.pessoa) + '<span><b>' + l.p + '</b></span><em>' + (l.ok ? 'cumpriu em ' + l.quando : 'não cumpriu') + '</em></li>';
    }).join('') + '</ul>' : '';
    var encerrar = E.encerrando === onde + n.id ? '<div class="nt-encerrar" role="group" aria-label="Encerrar a nota"><label for="como-' + onde + n.id + '">O que foi feito <small>(opcional)</small></label><textarea id="como-' + onde + n.id + '" maxlength="200"></textarea><div class="acoes"><button type="button" class="botao principal" data-sim="' + n.id + '">Encerrar nota</button><button type="button" class="botao discreto" data-volta>Voltar</button></div></div>' : '';
    var semPoder = n.pode ? '' : '<span>só quem cuida do Pecúlio encerra</span>';
    return '<article class="nt-nota" aria-label="Nota: ' + n.texto + '"><p class="txt">' + n.texto + '</p>' + acao +
      '<p class="meta"><span>' + (n.modulo ? '<span class="origem">' + n.modulo + '</span> ' : '') + n.autor + ', ' + n.em + '</span>' + prazo(n) + lembrete + semPoder + '</p>' + pessoas + encerrar + '</article>';
  }
  function quadroDuas(alvo) {
    var abertas = NOTAS.filter(function (n) { return !E.encerradas[n.id]; });
    var enc = ENCERRADAS.concat(NOTAS.filter(function (n) { return E.encerradas[n.id]; }).map(function (n) { return { texto: n.texto, por: 'você', em: '17/12', como: E.encerradas[n.id] === true ? null : E.encerradas[n.id] }; }));
    $('[data-quadro="' + alvo + '"]').innerHTML = '<div class="nt-ficha"><section class="nt-notas" aria-label="Notas"><header><h4>' + I.nota + 'Notas' + (abertas.length ? '<span class="n">' + abertas.length + '</span>' : '') + '</h4><button type="button" class="nt-pequeno">' + I.mais + 'Escrever nota</button></header>' +
      NOTAS.map(function (n) { return nota(n, alvo); }).join('') +
      '<details class="nt-pe"><summary>Notas encerradas (' + enc.length + ')</summary>' + enc.map(function (x) { return '<article class="nt-nota"><p class="txt">' + x.texto + '</p><p class="feita">Encerrada por ' + x.por + ' em ' + x.em + (x.como ? ': ' + x.como : '.') + '</p></article>'; }).join('') + '</details></section>' +
      '<div class="nt-resto"><b>Sd NOGUEIRA<small>104512-3</small></b><p>1ª SB / 2º GB, Pronto (Alfa) desde 26/11/2026</p><i></i><i></i><i></i></div>' +
      (E.aviso ? '<p class="nt-aviso" role="status">' + E.aviso + '</p>' : '') + '</div>';
  }

  // ---------- o quadro em quadrados (item 228) ----------
  function quadrado(n, onde) {
    if (E.encerradas[n.id]) return '';
    var k = onde + n.id, c = contagem(n), info = E.info[k], lista = E.aberta[k], enc = E.encerrando === k, todos = c.tot && c.ok === c.tot;
    var venc = n.prazo && n.prazo < '2026-12-17';
    var avisos = (venc ? '<span class="nt-aviso-q venc">venceu ' + ddmm(n.prazo) + '</span>' : '') +
      (c.tot ? '<button type="button" class="nt-aviso-q sino' + (todos ? ' todos' : '') + '" data-lembra="' + k + '" aria-expanded="' + !!lista + '" aria-label="Lembrete: ' + c.ok + ' de ' + c.tot + (c.ok === 1 ? ' cumpriu' : ' cumpriram') + '">' + I.sino + c.ok + ' de ' + c.tot + '</button>' : '');
    var pessoas = lista ? '<ul class="nt-pessoas q">' + n.lembra.map(function (l) {
      if (l.u) return '<li class="' + (l.cumpriram >= l.pessoas ? 'feito' : '') + '">' + I.unidade + '<span><b>' + l.u + '</b><em>' + l.pessoas + ' pessoas, ' + (l.cumpriram ? l.cumpriram + ' cumpriram' : 'nenhuma cumpriu') + '</em></span></li>';
      return '<li class="' + (l.ok ? 'feito' : '') + '">' + (l.ok ? I.check : I.pessoa) + '<span><b>' + l.p + '</b><em>' + (l.ok ? 'cumpriu em ' + l.quando : 'não cumpriu') + '</em></span></li>';
    }).join('') + '</ul>' : '';
    var detalhe = info ? '<dl class="nt-det"><div><dt>Escrita por</dt><dd>' + n.autor + ', ' + n.em + '</dd></div><div><dt>Prazo</dt><dd>' + prazo(n) + '</dd></div>' +
      (n.modulo ? '<div><dt>Encerrar</dt><dd>só quem cuida do Pecúlio</dd></div>' : '') + '</dl>' : '';
    var encerrar = enc ? '<div class="nt-encerrar" role="group" aria-label="Encerrar a nota"><label for="como-' + k + '">O que foi feito <small>(opcional)</small></label><textarea id="como-' + k + '" maxlength="200"></textarea><div class="acoes"><button type="button" class="botao principal" data-sim="' + n.id + '">Encerrar nota</button><button type="button" class="botao discreto" data-volta>Voltar</button></div></div>' : '';
    var pe = enc ? '' : '<footer>' + avisos + (n.pode ? '<button type="button" class="nt-encq" data-encerra="' + k + '">' + I.check + 'Encerrar</button>' : '') + '</footer>';
    return '<article class="nt-q' + (info ? ' com-info' : '') + (enc ? ' encerrando' : '') + (lista ? ' com-lista' : '') + '" aria-label="Nota: ' + n.texto + '">' +
      (n.modulo ? '<span class="nt-selo">' + n.modulo + '</span>' : '') +
      '<button type="button" class="nt-i" data-info="' + k + '" aria-expanded="' + !!info + '" aria-label="' + (info ? 'Esconder os detalhes' : 'Quem escreveu, quando e o prazo') + '">' + (info ? I.x : I.info) + '</button>' +
      '<p class="txt">' + n.texto + '</p>' + detalhe + pessoas + encerrar + pe + '</article>';
  }
  function quadroQuadrados(alvo) {
    var abertas = NOTAS.filter(function (n) { return !E.encerradas[n.id]; });
    var enc = ENCERRADAS.concat(NOTAS.filter(function (n) { return E.encerradas[n.id]; }).map(function (n) { return { texto: n.texto, por: 'você', em: '17/12', como: E.encerradas[n.id] === true ? null : E.encerradas[n.id] }; }));
    var por = alvo === 'cel' ? 2 : +E.por;
    $('[data-quadro="' + alvo + '"]').innerHTML = '<div class="nt-ficha"><section class="nt-notas q" aria-label="Notas"><header><h4>' + I.nota + 'Notas' + (abertas.length ? '<span class="n">' + abertas.length + '</span>' : '') + '</h4></header>' +
      '<div class="nt-qs" style="--por:' + por + '">' + NOTAS.map(function (n) { return quadrado(n, alvo); }).join('') +
      '<button type="button" class="nt-q nova">' + I.mais + '<span>Escrever nota</span>' + (abertas.length ? '' : '<small>Nenhuma nota aberta.</small>') + '</button></div>' +
      '<details class="nt-pe"><summary>Notas encerradas (' + enc.length + ')</summary>' + enc.map(function (x) { return '<article class="nt-nota"><p class="txt">' + x.texto + '</p><p class="feita">Encerrada por ' + x.por + ' em ' + x.em + (x.como ? ': ' + x.como : '.') + '</p></article>'; }).join('') + '</details></section>' +
      '<div class="nt-resto"><b>Sd NOGUEIRA<small>104512-3</small></b><p>1ª SB / 2º GB, Pronto (Alfa) desde 26/11/2026</p><i></i><i></i><i></i></div>' +
      (E.aviso ? '<p class="nt-aviso" role="status">' + E.aviso + '</p>' : '') + '</div>';
  }
  function quadro(alvo) { if (E.quadro === 'duas') quadroDuas(alvo); else quadroQuadrados(alvo); }

  // ---------- a placa da lista Escolher militar (Alocações e Escala do mês) ----------
  var ESC = [
    { posto: '1º Sgt', nome: 'BARRETO', uni: 'SP', cota: [4, 6], mat: '107433-2', eq: 'ADM', acao: 'Escolher', mesmo: true, serv: 'Saldo', nota: { primeira: 'Não escalar de 8 a 10, nem aos domingos', prazo: null, n: 1 } },
    { posto: '2º Sgt', nome: 'FONSECA', uni: 'SP', cota: [2, 6], mat: '106120-8', eq: 'ADM', acao: 'Escolher', serv: 'Saldo', nota: { primeira: 'Entregar a cópia da CNH renovada antes do próximo saldo', prazo: '2026-12-15', n: 3 } },
    { posto: 'Cb', nome: 'MORAES', uni: 'SP', cota: [6, 6], mat: '108201-5', eq: 'ADM', acao: 'Escolher', serv: 'Saldo' }
  ];
  function cota(c) { var h = ''; for (var i = 0; i < c[1]; i++) h += '<i' + (i < c[0] ? ' class="ch"' : '') + '></i>'; return '<span class="nt-cota" role="img" aria-label="' + c[0] + ' de ' + c[1] + ' saldos no mês">' + h + '</span>'; }
  function placaLista(alvo) {
    var nova = E.placa === 'nova';
    $('[data-placa="' + alvo + '"]').innerHTML = '<div class="nt-esc-cab"><b>Escolher militar</b><small>Dia 22 de dezembro, 08h–18h: Saldo</small></div><ul class="nt-esc-l' + (nova ? ' nova' : ' hoje') + '">' + ESC.map(function (c) {
      var m = c.nota;
      var linha = m ? '<span class="nt-nl">' + I.nota + '<span>' + m.primeira + '</span>' + (m.prazo && m.prazo < '2026-12-17' ? '<b class="venc">prazo venceu em ' + ddmm(m.prazo) + '</b>' : '') + (m.n > 1 ? '<b>+' + (m.n - 1) + '</b>' : '') + '</span>' : '';
      var info = '<span class="l1"><small>' + c.posto + '</small><strong>' + c.nome + '</strong><small class="u">' + c.uni + '</small><small class="m">' + cota(c.cota) + c.mat + '</small><small>' + c.eq + '</small><em>' + c.acao + '</em></span>';
      var cartao = '<button type="button" class="nt-cartao' + (m && nova ? ' com-nota' : '') + '"' + (c.mesmo ? ' aria-label="Escalar mesmo assim: ' + c.posto + ' ' + c.nome + '"' : '') + '>' + info + (nova ? linha : '') + '</button>';
      return '<li class="' + (m && !nova ? 'faixa' : '') + '">' + cartao + '<span class="nt-serv-sel">' + c.serv + '</span>' + (nova ? '' : linha) + '</li>';
    }).join('') + '</ul>';
  }

  // ---------- as escolhas ----------
  var GRUPOS = {
    quadro: [['quadro', 'Arrumação', [['quadrados', 'Quadrados (a sua escolha)'], ['duas', 'Duas linhas (6.249, hoje)']]], ['por', 'Na janela', [['3', 'Três por linha (a sua escolha)'], ['2', 'Dois por linha']]]],
    placa: [['placa', 'Placa', [['nova', 'A nota dentro do cartão (a sua escolha)'], ['hoje', 'Como está hoje']]]],
    grade: [['marca', 'Marca', [['faixa', 'Só a faixa (a sua escolha)'], ['duas', 'Etiqueta e faixa'], ['etiqueta', 'Só a etiqueta'], ['hoje', 'Como está hoje']]], ['largura', 'Largura', [['pc', 'Computador'], ['cel', 'Celular em tela cheia']]]]
  };
  function escolhas() {
    $$('[data-escolhas]').forEach(function (el) {
      var g = GRUPOS[el.dataset.escolhas]; if (!g) { el.remove(); return; }
      el.innerHTML = g.map(function (gr) { return '<div class="mf-grupo" role="radiogroup" aria-label="' + gr[1] + '"><span class="rot">' + gr[1] + '</span>' + gr[2].map(function (o) { return '<button type="button" role="radio" aria-checked="' + (E[gr[0]] === o[0]) + '" data-e="' + gr[0] + ':' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'; }).join('');
    });
  }
  function tudo() { escolhas(); grade(); posicionaEspiada(); lista(); quadro('pc'); quadro('cel'); placaLista('pc'); placaLista('cel'); }

  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-e]');
    if (t) { var p = t.dataset.e.split(':'); E[p[0]] = p[1]; tudo(); return; }
    t = ev.target.closest('[data-mostra]');
    if (t) { E.mostrando = E.mostrando === t.dataset.mostra ? null : t.dataset.mostra; lista(); return; }
    t = ev.target.closest('[data-info]');
    if (t) { E.info[t.dataset.info] = !E.info[t.dataset.info]; quadro('pc'); quadro('cel'); var b = $('[data-info="' + t.dataset.info + '"]'); if (b) b.focus(); return; }
    t = ev.target.closest('[data-lembra]');
    if (t) { E.aberta[t.dataset.lembra] = !E.aberta[t.dataset.lembra]; quadro('pc'); quadro('cel'); return; }
    t = ev.target.closest('[data-encerra]');
    if (t) { E.encerrando = t.dataset.encerra; E.aviso = null; quadro('pc'); quadro('cel'); var a = $('#como-' + E.encerrando); if (a) a.focus(); return; }
    t = ev.target.closest('[data-sim]');
    if (t) {
      var como = (t.closest('.nt-encerrar').querySelector('textarea').value || '').trim(), n = NOTAS.filter(function (x) { return x.id === t.dataset.sim; })[0];
      E.encerradas[n.id] = como || true; E.encerrando = null; E.aviso = n.lembra.length ? 'Nota encerrada. A Missão saiu de todos os lembrados.' : 'Nota encerrada.';
      quadro('pc'); quadro('cel'); return;
    }
    if (ev.target.closest('[data-volta]')) { E.encerrando = null; quadro('pc'); quadro('cel'); }
  });
  var espera = null;
  document.addEventListener('mouseover', function (ev) {
    if (E.marca !== 'faixa' || E.largura !== 'pc') return;
    var t = ev.target.closest('[data-espia]');
    if (ev.target.closest('[data-espiada]')) return;
    clearTimeout(espera);
    if (t && t.dataset.espia !== E.espiada) espera = setTimeout(function () { E.espiada = t.dataset.espia; grade(); posicionaEspiada(); }, 500);
    else if (!t && E.espiada && ev.target.closest('[data-grade]')) espera = setTimeout(function () { E.espiada = null; grade(); }, 250);
  });
  // a dica, como o title do site, desenhada para dar para ver na prancha
  var bal = null;
  document.addEventListener('mouseover', function (ev) {
    var t = ev.target.closest('[data-dica]');
    if (!t) { if (bal) { bal.remove(); bal = null; } return; }
    if (!bal) { bal = document.createElement('div'); bal.className = 'nt-dica'; document.body.appendChild(bal); }
    bal.textContent = t.dataset.dica;
    var r = t.getBoundingClientRect();
    bal.style.left = Math.max(8, Math.min(window.scrollX + r.left - 120, window.scrollX + document.documentElement.clientWidth - 296)) + 'px';
    bal.style.top = window.scrollY + r.bottom + 8 + 'px';
  });
  tudo();
})();
