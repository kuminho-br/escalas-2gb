// A marca de motorista na Grade geral (item 162): a placa da linha em sete casos, no computador, no tablet e no celular em tela cheia.
(function () {
  'use strict';
  var SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var wd = function (d) { return new Date(2026, 11, d).getDay(); };
  var fds = function (d) { var w = wd(d); return w === 0 || w === 6; };
  var COR = { Pronto: '#2F8F5B', Saldo: '#2B7BB9' };

  // os dois ícones, no traço do conjunto do site (Lucide): 24 × 24, traço 2, pontas redondas
  var CARRO = '<path d="M2 15.5v-2.4a1.6 1.6 0 0 1 1.3-1.6L6.2 11l2.3-3.3A2 2 0 0 1 10.1 7h3.8a2 2 0 0 1 1.6.8L17.8 11l2.9.5A1.6 1.6 0 0 1 22 13.1v2.4"/><path d="M6.2 11h11.6"/><path d="M2 15.5h2.3M8.8 16h6.4M19.7 15.5H22"/><circle cx="6.5" cy="16" r="2.2"/><circle cx="17.5" cy="16" r="2.2"/>';
  var BOMBEIRO = '<path d="M2 16V9.5h12V6.8a1 1 0 0 1 1-1h3.3L22 9.5V16"/><path d="M14 9.5h8"/><path d="M3 6.5h10"/><path d="M5 4.3v2.2M8 4.3v2.2M11 4.3v2.2"/><path d="M16.8 5.8V3.8"/><path d="M2 16h2.3M8.8 17h6.4M19.7 16H22"/><circle cx="6.5" cy="17" r="2.2"/><circle cx="17.5" cy="17" r="2.2"/>';
  var FICHA = '<svg class="mo-ficha" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M5 17a4 4 0 0 1 8 0M15 9h4M15 13h4"/></svg>';
  var svg = function (d, dica, cat) { return '<span class="mo-marca' + (dica.indexOf('não informada') >= 0 || dica.indexOf('não dirige') >= 0 ? ' apagada' : '') + '" title="' + dica + '" role="img" aria-label="' + dica + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>' + (cat ? '<b>' + cat + '</b>' : '') + '</span>'; };
  var HABILITA = { B: 'habilita B', C: 'habilita C e B', D: 'habilita D, C e B', E: 'habilita E, D, C e B' };

  // a marca de cada militar: a categoria mais alta decide; A e sem CNH são o ponto aberto
  function marca(m, aberto) {
    if (!m.motorista) return '';
    var alta = ['E', 'D', 'C', 'B', 'A'].filter(function (c) { return m.cnh.indexOf(c) >= 0; })[0];
    if (alta === 'B') return svg(CARRO, 'Motorista · CNH B (' + HABILITA.B + ')', 'B');
    if (alta === 'C' || alta === 'D' || alta === 'E') return svg(BOMBEIRO, 'Motorista · CNH ' + m.cnh.join(' e ') + ' (' + HABILITA[alta] + ')', alta);
    // só A, ou sem CNH informada
    // decisão de 09/12: sem ícone (saída A); a saída B fica só para registro
    if (aberto === 'b') return svg(CARRO, alta === 'A' ? 'Motorista · CNH A, não dirige viatura' : 'Motorista · CNH não informada', alta || '?');
    return '';
  }
  function cota(s) {
    if (!s) return '';
    var seg = [];
    for (var i = 0; i < s.total; i++) seg.push('<i class="' + (i < s.feitos ? 'cheio' : '') + '"></i>');
    for (var j = 0; j < Math.min(4, s.feitos - s.total); j++) seg.push('<i class="acima"></i>');
    var frase = s.feitos + ' de ' + s.total + ' saldos no mês' + (s.feitos > s.total ? ' (' + (s.feitos - s.total) + ' acima da cota)' : '');
    return '<span class="mo-cota" role="img" aria-label="' + frase + '" title="' + frase + '">' + seg.join('') + '</span>';
  }
  var MIL = [
    { n: 1, posto: '2º Sgt', nome: 'BARRETO', mat: '102300-0', jornada: 'adm', motorista: true, cnh: ['B'], saldo: { feitos: 2, total: 6 } },
    { n: 2, posto: 'CB', nome: 'MORAES', mat: '102411-1', jornada: 'adm', motorista: true, cnh: ['D'], saldo: { feitos: 4, total: 6 } },
    { n: 3, posto: '3º Sgt', nome: 'VIEIRA', mat: '102448-8', jornada: 'adm', motorista: true, cnh: ['A', 'C'], saldo: { feitos: 7, total: 6 } },
    { n: 4, posto: 'SD', nome: 'PINTO', mat: '102485-5', jornada: 'pronto', motorista: true, cnh: ['E'], saldo: null },
    { n: 5, posto: 'CB', nome: 'ALMEIDA', mat: '102337-7', jornada: 'adm', motorista: false, cnh: null, saldo: { feitos: 1, total: 6 } },
    { n: 6, posto: 'SD', nome: 'FARIAS', mat: '102374-4', jornada: 'pronto', motorista: true, cnh: ['A'], saldo: null },
    { n: 7, posto: 'CB', nome: 'LIMA', mat: '102522-2', jornada: 'adm', motorista: true, cnh: [], saldo: { feitos: 3, total: 6 } }
  ];
  var E = { aberto: 'a' };

  function tabela(dias, cel) {
    var ds = []; for (var d = 1; d <= dias; d++) ds.push(d);
    var thead = '<thead><tr><th class="mil">Militar</th>' + ds.map(function (d) { return '<th class="' + (fds(d) ? 'fds' : '') + '">' + SEM[wd(d)] + '<b>' + d + '</b></th>'; }).join('') + (cel ? '' : '<th class="resto"></th>') + '</tr></thead>';
    var grupos = [['Adm', MIL.filter(function (m) { return m.jornada === 'adm'; })], ['Equipe Alfa', MIL.filter(function (m) { return m.jornada === 'pronto'; })]];
    var corpo = grupos.map(function (g) {
      return '<tr class="equipe"><th>' + g[0] + '</th><td colspan="' + (dias + (cel ? 0 : 1)) + '"></td></tr>' + g[1].map(function (m) {
        return '<tr data-caso="' + m.n + '"><th class="mil"><button type="button" class="mo-placa" aria-label="Abrir a ficha de ' + m.posto + ' ' + m.nome + '"><span class="l1"><small>' + m.posto + '</small><strong>' + m.nome + '</strong></span><span class="mat">' + m.mat + '</span><span class="mo-canto">' + FICHA + marca(m, E.aberto) + '</span><span class="barra">' + cota(m.saldo) + '</span></button></th>' +
          ds.map(function (d) {
            var c = '';
            if (m.jornada === 'pronto' && (d + m.n) % 4 === 0) c = '<span class="mo-serv" style="--cor:' + COR.Pronto + '">' + ((d + m.n) % 8 === 0 ? 'B' : 'A') + '</span>';
            if (m.jornada === 'adm' && (d * 3 + m.n) % 7 === 0 && !fds(d)) c = '<span class="mo-serv" style="--cor:' + COR.Saldo + '">A</span>';
            return '<td class="' + (fds(d) ? 'fds' : '') + '">' + c + '</td>';
          }).join('') + (cel ? '' : '<td class="resto">…</td>') + '</tr>';
      }).join('');
    }).join('');
    return '<table class="mo-t">' + thead + '<tbody>' + corpo + '</tbody></table>';
  }

  function montar() {
    document.querySelector('[data-escolhas]').innerHTML = '<div class="mf-grupo" role="radiogroup" aria-label="Ponto aberto"><span class="rot">CNH só A, ou sem CNH</span>' +
      [['a', 'Sem ícone (escolhida por você em 09/12)', true], ['b', 'Carro apagado, com a dica (descartada)']].map(function (o) { return '<button type="button" role="radio" aria-checked="' + (E.aberto === o[0]) + '" data-aberto="' + o[0] + '"' + (o[2] ? ' class="rec"' : '') + '>' + o[1] + '</button>'; }).join('') + '</div>';
    document.querySelector('[data-tela="pc"]').innerHTML = tabela(24, false);
    document.querySelector('[data-tela="tab"]').innerHTML = tabela(11, false);
    document.querySelector('[data-tela="cel"]').innerHTML = tabela(6, true);
    ajustar();
  }
  function ajustar() {
    document.querySelectorAll('[data-escala]').forEach(function (w) {
      var pc = w.querySelector('.mo-pc'); if (!pc) return;
      var s = Math.min(1, w.clientWidth / 1440); pc.style.transform = 'scale(' + s + ')'; w.style.height = Math.ceil(pc.offsetHeight * s) + 'px';
    });
  }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-aberto]'); if (!t) return;
    E.aberto = t.dataset.aberto; montar();
  });
  // os ícones grandes e os tamanhos
  document.querySelectorAll('[data-icone]').forEach(function (el) {
    var d = el.dataset.icone === 'carro' ? CARRO : BOMBEIRO;
    el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
  });
  document.querySelectorAll('[data-tamanhos]').forEach(function (el) {
    var d = el.dataset.tamanhos === 'carro' ? CARRO : BOMBEIRO;
    el.innerHTML = [32, 24, 18, 14].map(function (t) { return '<span title="' + t + ' px"><svg viewBox="0 0 24 24" width="' + t + '" height="' + t + '" aria-hidden="true">' + d + '</svg></span>'; }).join('');
  });
  montar();
  addEventListener('resize', ajustar);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajustar);
})();
