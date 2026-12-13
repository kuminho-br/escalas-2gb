// O afastado que manteve o serviço (item 190, 13/12/2026): a função em "(vago)" e, embaixo, a seta vermelha e "saiu NOME (Motivo)",
// no PDF do Efetivo do dia, na tela do Efetivo do dia e nas Instruções. Cada peça troca entre "Como está hoje" (6.175.1) e "Proposta".
// Nomes e matrículas são inventados.
(function () {
  'use strict';
  var DESCE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v15"/><path d="m6 13 6 6 6-6"/></svg>';
  var TROCA = '<svg class="troca" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 20 4-4-4-4"/><path d="M21 16H7"/></svg>';
  var E = { pdf: 'proposta', tela: 'proposta', instrucoes: 'proposta' };
  var saiuAf = function (nome, motivo) { return '<span>saiu <span class="vz-af-risco">' + nome + '</span> <span class="vz-af-motivo">(' + motivo + ')</span></span>'; };

  // os dados do turno A: o Chefe do Resgate afastado por Curso; o Resgatista entrou por permuta; o Chefe do Salvamento, vaga comum
  var L = function (fn, pat, nm, mt, sv, extra) { var l = { fn: fn, pat: pat, nm: nm, mt: mt, sv: sv }; for (var k in extra || {}) l[k] = extra[k]; return l; };
  var V = function (fn) { return { fn: fn, vaga: true }; };
  var GUAR = [
    { nome: 'Incêndio', sigla: 'ABT', lug: [L('Chefe', '2º Sgt', 'BARRETO', '102300-0', 'Pronto'), L('Motorista', 'Cb', 'MORAES', '102411-1', 'Pronto'), L('Auxiliar de Linha', 'Sd', 'PINTO', '102485-5', 'Pronto'), L('Chefe de Linha', 'Sd', 'ANA BEATRIZ', '102559-3', 'Pronto')] },
    { nome: 'Resgate', sigla: 'AR', lug: [L('Chefe', '3º Sgt', 'MEDEIROS', '102633-7', 'Pronto', { afast: 'Curso' }), L('Motorista', 'Sd', 'TAVARES', '102596-6', 'JES'), L('Resgatista', 'Sd', 'FONSECA', '102744-8', 'Pronto', { permuta: ['Sd', 'BRANDÃO', '102781-1'] })] },
    { nome: 'Salvamento', sigla: 'ABSA', lug: [L('Motorista', 'Cb', 'LUIZ FERNANDO', '102670-0', 'Saldo'), V('Chefe'), L('Salva-vidas', 'Sd', 'GALVÃO', '102818-2', 'Pronto')] },
    { nome: 'Apoio Aquartelado', sigla: null, lug: [L('Adjunto', '1º Sgt', 'NOGUEIRA', '102707-4', 'Saldo'), L('Despachante', 'Sd', 'MACEDO', '102855-9', 'Pronto')] }
  ];

  // ---------- o PDF ----------
  function linhasDoPdf(l, prop) {
    var tr = function (cls, a, b, c, d, e) { return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td class="fn">' + a + '</td><td class="pat">' + b + '</td><td class="' + (cls === 'saiu-af' || cls === 'saiu' ? 'oque' : 'nm') + '">' + c + '</td><td class="mt">' + d + '</td><td class="sv">' + e + '</td></tr>'; };
    if (l.vaga) return [tr('vaga', l.fn, '', 'vaga', '', '')];
    if (l.afast && prop) return [tr('vago', l.fn, '', '(vago)', '', ''), tr('saiu-af', '', l.pat, DESCE + saiuAf(l.nm, l.afast), l.mt, '')];
    if (l.afast) return [tr('', l.fn, l.pat, l.nm + ' <span class="vz-af-hoje-tipo">(' + l.afast + ')</span>', l.mt, l.sv)];
    if (l.permuta) return [tr('entrou', l.fn, l.pat, l.nm, l.mt, l.sv), tr('saiu', '', l.permuta[0], TROCA.replace(' class="troca"', '') + '<span>saiu <s>' + l.permuta[1] + '</s></span>', l.permuta[2], '')];
    return [tr('', l.fn, l.pat, l.nm, l.mt, l.sv)];
  }
  function pdf() {
    var prop = E.pdf === 'proposta';
    var corpo = GUAR.map(function (g) {
      var linhas = [];
      g.lug.forEach(function (l) { linhas = linhas.concat(linhasDoPdf(l, prop)); });
      var cab = '<td class="g" rowspan="' + linhas.length + '"><b>' + g.nome + '</b>' + (g.sigla ? '<i class="vz-ef-placa">' + g.sigla + '</i>' : '') + '</td>';
      linhas[0] = linhas[0].replace(/^<tr([^>]*)>/, '<tr$1>' + cab);
      return '<tbody>' + linhas.join('') + '</tbody>';
    }).join('');
    var turno = '<section class="vz-ef-turno"><h3>Turno A<span>8h às 20h</span></h3><table class="vz-ef-tab"><colgroup><col class="g"><col class="fn"><col class="pat"><col class="nm"><col class="mt"><col class="sv"></colgroup>' +
      '<thead><tr><th>Guarnição</th><th>Função</th><th>Grad.</th><th>Nome</th><th>Matrícula</th><th>Serviço</th></tr></thead>' + corpo + '</table></section>';
    var cab = '<header class="vz-folha-cab"><img src="../img/brasao-cbmpe.png" alt=""><div class="inst"><span>Estado de Pernambuco</span><span>Secretaria de Defesa Social</span><b>Corpo de Bombeiros Militar de Pernambuco</b><span class="uni">1ª SB / 2º GB · Caruaru · DInter/1</span></div><div class="quando"><b>Publicada</b><span>em 12/12/2026</span></div></header>';
    document.querySelector('[data-af-pdf]').innerHTML = '<div class="vz-af-fila"><div class="vz-folha-wrap"><div class="vz-folha">' + cab +
      '<div class="vz-folha-tit"><h2>Efetivo do dia · 1ª SB</h2><p>Domingo, 13 de dezembro de 2026</p></div><div class="vz-ef-corpo">' + turno + '</div>' +
      '<footer class="vz-folha-pe"><span>Gerado pelo Sistema de Escalas em <b>13/12/2026 às 07:40</b>, por 2º Sgt BARRETO</span><span class="pg">Página 1 de 2</span></footer></div></div></div>';
    ajustar();
  }
  function ajustar() {
    var w = document.querySelector('[data-af-pdf] .vz-folha-wrap'); if (!w) return;
    var f = w.querySelector('.vz-folha'), larg = w.parentNode.clientWidth, s = Math.min(1, larg / 794);
    w.style.width = Math.floor(794 * s) + 'px'; f.style.transform = 'scale(' + s + ')'; w.style.height = Math.ceil(f.offsetHeight * s) + 'px';
  }

  // ---------- a tela do Efetivo do dia ----------
  function lugDaTela(l, prop) {
    var lin = function (cls, fn, pat, nome, mat) { return '<div class="vz-lug' + (cls ? ' ' + cls : '') + '"><span class="fn">' + fn + '</span><span class="pat">' + pat + '</span><b>' + nome + '</b><span class="mat">' + mat + '</span></div>'; };
    if (l.vaga) return lin('vaga', l.fn, '', 'vaga', '');
    if (l.afast && prop) return lin('vago', l.fn, '', '(vago)', '') +
      '<div class="vz-lug-saiu"><span></span><span class="pat">' + l.pat + '</span><span class="oque">' + DESCE + '<span>saiu <b class="vz-af-risco">' + l.nm + '</b> <span class="vz-af-motivo">(' + l.afast + ')</span></span></span><span class="mat">' + l.mt + '</span></div>';
    if (l.afast) return lin('', l.fn, l.pat, l.nm + ' (' + l.afast + ')', l.mt);
    if (l.permuta) return lin('', l.fn, l.pat, l.nm + '<span class="ent">entrou por permuta</span>', l.mt) +
      '<div class="vz-lug-saiu"><span></span><span class="pat">' + l.permuta[0] + '</span><span class="oque">' + TROCA + '<span>saiu <s>' + l.permuta[1] + '</s></span></span><span class="mat">' + l.permuta[2] + '</span></div>';
    return lin('', l.fn, l.pat, l.nm, l.mt);
  }
  function tela() {
    var prop = E.tela === 'proposta', mil = 0, vagas = 0;
    GUAR.forEach(function (g) { g.lug.forEach(function (l) { if (l.vaga || (l.afast && prop)) vagas++; else mil++; }); });
    var res = '<div class="vz-resumo"><span><b>4</b>guarnições</span><span><b>' + mil + '</b>militares de serviço</span><span class="falta"><b>' + vagas + '</b>' + (vagas === 1 ? 'vaga aberta' : 'vagas abertas') + '</span></div>';
    var g = GUAR[1];
    var card = '<article class="vz-card" style="--i:0"><div class="cab"><b>' + g.nome + '</b><small>Auto Resgate · AR</small></div><div>' + g.lug.map(function (l) { return lugDaTela(l, prop); }).join('') + '</div></article>';
    var topo = '<div class="vz-af-dia"><b>Turno A</b><span>8h às 20h · domingo, 13 de dezembro</span></div>';
    document.querySelectorAll('[data-af-tela]').forEach(function (el) { el.innerHTML = topo + res + '<div class="vz-cards">' + card + '</div>'; });
  }

  // ---------- as Instruções ----------
  var DE_SERVICO = [['2º Sgt', 'BARRETO', 'Incêndio · Chefe'], ['Cb', 'MORAES', 'Incêndio · Motorista'], ['Sd', 'PINTO', 'Incêndio · Auxiliar de Linha'], ['3º Sgt', 'MEDEIROS', 'Resgate · Chefe', 'Curso'], ['Sd', 'TAVARES', 'Resgate · Motorista'], ['Sd', 'FONSECA', 'Resgate · Resgatista'], ['1º Sgt', 'NOGUEIRA', 'Apoio Aquartelado · Adjunto']];
  function instrucoes() {
    var prop = E.instrucoes === 'proposta';
    var lista = DE_SERVICO.filter(function (x) { return !(prop && x[3]); });
    var saiu = prop ? DE_SERVICO.filter(function (x) { return x[3]; }) : [];
    var adj = lista.filter(function (x) { return x[0] !== 'Sd'; }).map(function (x) { return '<option>' + x[0] + ' ' + x[1] + (x[3] ? ' (' + x[3] + ')' : '') + '</option>'; }).join('');
    var itens = lista.map(function (x) {
      return '<li><label class="in-check"><input type="checkbox" checked><span class="quem"><b>' + x[0] + ' ' + x[1] + (x[3] ? ' (' + x[3] + ')' : '') + '</b><small>' + x[2] + '</small></span></label></li>';
    }).join('') + saiu.map(function (x) {
      var f = x[2].split(' · ');
      return '<li class="vz-af-saiu" aria-label="' + f[1] + ' do ' + f[0] + ' vago: saiu ' + x[0] + ' ' + x[1] + ', ' + x[3] + '"><span class="vago"><i>(vago)</i><span>' + f[0] + ' · ' + f[1] + '</span></span><span class="linha">' + DESCE + '<span>saiu ' + x[0] + ' <b class="vz-af-risco">' + x[1] + '</b> <span class="vz-af-motivo">(' + x[3] + ')</span></span></span></li>';
    }).join('');
    document.querySelector('[data-af-instrucoes]').innerHTML = '<header class="in-cab"><h3>Instruções</h3><span class="onde">1ª SB · domingo, 13 de dezembro</span></header>' +
      '<nav class="in-abas" aria-label="Instruções"><a href="#instrucoes">Esta semana</a><a href="#instrucoes" aria-current="page">Registrar a instrução de hoje</a></nav>' +
      '<section class="in-bloco in-hoje"><div class="in-soleira"><span class="etiqueta">Instrução da semana</span><span>7 a 13 de dezembro</span></div><h4 class="in-titulo">Uso do desencarcerador hidráulico</h4>' +
      '<div class="in-dados"><label class="campo"><span>Horário da instrução</span><input type="time" value="15:00"></label><label class="campo"><span>Adjunto de dia</span><select>' + adj + '</select></label></div></section>' +
      '<section class="in-pres"><div class="in-resumo"><h4>De serviço às 15:00 <small>' + lista.length + ' militares, pela escala do dia</small></h4><span class="conta"><b>' + lista.length + '</b> presentes · <b>0</b> ausentes</span></div>' +
      '<p class="in-dica">Todos começam marcados. Desmarque quem não participou.</p><ul class="in-checks">' + itens + '</ul></section>';
  }

  function escolhas() {
    document.querySelectorAll('[data-af-escolhas]').forEach(function (el) {
      var k = el.dataset.afEscolhas;
      el.innerHTML = '<div class="mf-grupo" role="radiogroup" aria-label="Versão"><span class="rot">Versão</span>' + [['hoje', 'Como está hoje'], ['proposta', 'Proposta']].map(function (o) {
        return '<button type="button" role="radio" aria-checked="' + (E[k] === o[0]) + '" data-af="' + k + ':' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>';
    });
  }
  function tudo() { escolhas(); pdf(); tela(); instrucoes(); }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-af]'); if (!t) return;
    var p = t.dataset.af.split(':'); E[p[0]] = p[1]; tudo();
  });
  tudo();
  addEventListener('resize', ajustar);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajustar);
})();
