// O efetivo do dia em PDF, versão 2: dois turnos (A, 8h às 20h; B, 20h às 8h), a guarnição na coluna da esquerda, nada cortado,
// a permuta com quem entrou e quem saiu. A folha se pagina sozinha: um turno inteiro vai para a folha seguinte quando não cabe.
// Nomes e matrículas são inventados.
(function () {
  'use strict';
  var TROCA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 20 4-4-4-4"/><path d="M21 16H7"/></svg>';
  var L = function (fn, pat, nm, mt, sv, saiu) { return { fn: fn, pat: pat, nm: nm, mt: mt, sv: sv, saiu: saiu }; };
  var V = function (fn) { return { fn: fn, vaga: true }; };
  var INCENDIO = { nome: 'Incêndio', sigla: 'ABT', lug: [L('Chefe', '2º Sgt', 'BARRETO', '102300-0', 'Pronto'), L('Motorista', 'Cb', 'MORAES', '102411-1', 'Pronto', ['3º Sgt', 'VIEIRA', '102448-8']), L('Auxiliar de Linha', 'Sd', 'PINTO', '102485-5', 'Pronto'), L('Chefe de Linha', 'Sd', 'ANA BEATRIZ', '102559-3', 'Pronto'), L('Combatente', 'Sd', 'GALVÃO', '102781-1', 'Pronto')] };
  var RESGATE = { nome: 'Resgate', sigla: 'AR', lug: [L('Chefe', '3º Sgt', 'MEDEIROS', '102633-7', 'Pronto'), L('Motorista', 'Sd', 'TAVARES', '102596-6', 'Pronto'), V('Resgatista')] };
  var salvamento = function (sv) { return { nome: 'Salvamento', sigla: 'ABSA', lug: [L('Motorista', 'Cb', 'LUIZ FERNANDO', '102670-0', sv), V('Chefe'), V('Salva-vidas')] }; };
  var apoio = function (sv) { return { nome: 'Apoio Aquartelado', sigla: null, lug: [L('Adjunto', '1º Sgt', 'NOGUEIRA', '102707-4', sv), L('Motorista de Apoio', '3º Sgt', 'RIBEIRO', '102744-8', 'Saldo'), L('Despachante', 'Sd', 'MACEDO', '102818-2', 'Pronto', ['Sd', 'QUEIROZ', '102855-9']), L('Despachante', 'Sd', 'CAIO MONTEIRO', '102892-5', 'Pronto')] }; };
  var peSeguro = function (hora) { return hora === '8h às 16h'
    ? { nome: 'PE-Seguro', sigla: 'AR', hora: hora, lug: [L('Socorrista', 'Sd', 'XAVIER', '103040-0', 'PE Seguro'), L('Socorrista', 'Sd', 'ANA LUÍSA', '103077-7', 'PE Seguro')] }
    : { nome: 'PE-Seguro', sigla: 'AR', hora: hora, lug: [L('Motorista', 'Cb', 'PRADO', '103114-3', 'PE Seguro'), L('Chefe', '2º Sgt', 'CARDOSO', '103151-0', 'PE Seguro')] }; };
  var TURNOS = [
    { letra: 'A', hora: '8h às 20h', guar: [INCENDIO, RESGATE, salvamento('Saldo'), apoio('Saldo'), { nome: 'Incêndio Florestal', sigla: 'ABSL', lug: [L('Motorista', 'Sd', 'AMARAL', '102929-1', 'CPRH'), L('Chefe', 'Sd', 'CUNHA', '102966-8', 'CPRH'), L('Combatente', 'Sd', 'TEIXEIRA', '103003-4', 'CPRH')] }, peSeguro('8h às 16h'), peSeguro('16h às 0h')] },
    { letra: 'B', hora: '20h às 8h', guar: [INCENDIO, RESGATE, salvamento('JES'), apoio('JES'), peSeguro('0h às 8h')] }
  ];
  var E = { estado: 'previa' };

  function guarnicao(g) {
    var linhas = [];
    g.lug.forEach(function (l) {
      if (l.vaga) { linhas.push('<tr class="vaga"><td class="fn">' + l.fn + '</td><td class="pat"></td><td class="nm">vaga</td><td class="mt"></td><td class="sv"></td></tr>'); return; }
      linhas.push('<tr' + (l.saiu ? ' class="entrou"' : '') + '><td class="fn">' + l.fn + '</td><td class="pat">' + l.pat + '</td><td class="nm">' + l.nm + '</td><td class="mt">' + l.mt + '</td><td class="sv">' + l.sv + '</td></tr>');
      if (l.saiu) linhas.push('<tr class="saiu"><td></td><td class="pat">' + l.saiu[0] + '</td><td class="oque">' + TROCA + '<span>saiu <s>' + l.saiu[1] + '</s></span></td><td class="mt">' + l.saiu[2] + '</td><td></td></tr>');
    });
    var cab = '<td class="g" rowspan="' + linhas.length + '"><b>' + g.nome + '</b>' + (g.sigla ? '<small>' + g.sigla + '</small>' : '') + (g.hora ? '<small class="hora">' + g.hora + '</small>' : '') + '</td>';
    linhas[0] = linhas[0].replace(/^<tr([^>]*)>/, '<tr$1>' + cab);
    return '<tbody>' + linhas.join('') + '</tbody>';
  }
  function turno(t) {
    return '<section class="vz-ef-turno"><h3>Turno ' + t.letra + '<span>' + t.hora + '</span></h3><table class="vz-ef-tab"><colgroup><col class="g"><col class="fn"><col class="pat"><col class="nm"><col class="mt"><col class="sv"></colgroup>' +
      '<thead><tr><th>Guarnição</th><th>Função</th><th>Grad.</th><th>Nome</th><th>Matrícula</th><th>Serviço</th></tr></thead>' + t.guar.map(guarnicao).join('') + '</table></section>';
  }
  function cabecalho() {
    return '<header class="vz-folha-cab"><img src="../img/brasao-cbmpe.png" alt=""><div class="inst"><span>Estado de Pernambuco</span><span>Secretaria de Defesa Social</span><b>Corpo de Bombeiros Militar de Pernambuco</b><span class="uni">1ª SB / 2º GB · Caruaru · DInter/1</span></div>' +
      '<div class="quando">' + (E.estado === 'previa' ? '<span class="carimbo">Prévia</span>' : '<b>Publicada</b><span>em 09/12/2026</span>') + '</div></header>';
  }
  function folha(cont) {
    return '<div class="vz-folha-wrap"><div class="vz-folha">' + (E.estado === 'previa' ? '<div class="vz-marca" aria-hidden="true">PRÉVIA</div>' : '') + cabecalho() +
      '<div class="vz-folha-tit"><h2>Efetivo do dia · 1ª SB</h2><p>Sexta-feira, 11 de dezembro de 2026' + (cont ? ' <span>· continuação</span>' : '') + '</p></div><div class="vz-ef-corpo"></div>' +
      '<footer class="vz-folha-pe"><span>Gerado pelo Sistema de Escalas em <b>10/12/2026 às 21:48</b>, por 2º Sgt BARRETO</span><span class="pg"></span></footer></div></div>';
  }
  var FIM = function () {
    return '<p class="vz-ef-pe">Escalas do dia: Ordinário (' + (E.estado === 'previa' ? 'prévia' : 'publicada em 09/12') + '), PE Seguro (' + (E.estado === 'previa' ? 'prévia' : 'publicada em 09/12') + ') e CPRH (publicada em 09/12).</p>' +
      '<div class="vz-folha-ass"><div class="linha"></div><span>Comandante da 1ª SB</span></div>';
  };

  // a paginação: cada bloco (um turno, e o fim com as escalas e a assinatura) entra inteiro; se não cabe, abre uma folha nova
  function montar() {
    var alvo = document.querySelector('[data-ef-folhas]');
    alvo.innerHTML = '<div class="vz-ef-fila"></div>';
    var fila = alvo.firstChild;
    var blocos = TURNOS.map(turno).concat([FIM()]);
    var atual = null;
    var nova = function () { fila.insertAdjacentHTML('beforeend', folha(!!atual)); atual = fila.lastChild.querySelector('.vz-folha'); };
    var cabe = function () { var c = atual.querySelector('.vz-ef-corpo'), pe = atual.querySelector('.vz-folha-pe'); return c.getBoundingClientRect().bottom <= pe.getBoundingClientRect().top - 12; };
    nova();
    blocos.forEach(function (b) {
      var corpo = atual.querySelector('.vz-ef-corpo');
      corpo.insertAdjacentHTML('beforeend', b);
      if (!cabe() && corpo.children.length > 1) { var el = corpo.lastChild; corpo.removeChild(el); nova(); atual.querySelector('.vz-ef-corpo').appendChild(el); }
    });
    var folhas = fila.querySelectorAll('.vz-folha');
    folhas.forEach(function (f, i) { f.querySelector('.pg').textContent = 'Página ' + (i + 1) + ' de ' + folhas.length; });
    ajustar();
  }
  function ajustar() {
    var fila = document.querySelector('.vz-ef-fila'); if (!fila) return;
    var larg = fila.clientWidth, duas = larg >= 794 * 2 + 24;
    fila.querySelectorAll('.vz-folha-wrap').forEach(function (w) {
      var f = w.querySelector('.vz-folha'), alvo = duas ? (larg - 24) / 2 : Math.min(larg, 794), s = alvo / 794;
      w.style.width = Math.floor(alvo) + 'px'; f.style.transform = 'scale(' + s + ')'; w.style.height = Math.ceil(f.offsetHeight * s) + 'px';
    });
  }
  function escolhas() {
    document.querySelector('[data-ef-escolhas]').innerHTML = '<div class="mf-grupo" role="radiogroup" aria-label="Estado"><span class="rot">Estado das escalas</span>' +
      [['previa', 'Alguma em prévia'], ['publicada', 'Todas publicadas']].map(function (o) { return '<button type="button" role="radio" aria-checked="' + (E.estado === o[0]) + '" data-ef-estado="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>';
  }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-ef-estado]'); if (!t) return;
    E.estado = t.dataset.efEstado; escolhas(); montar();
  });
  // a paginação mede a folha: mede-se em tamanho real (a escala só entra depois) e de novo quando as fontes chegam
  escolhas(); montar();
  addEventListener('resize', ajustar);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { montar(); });
})();
