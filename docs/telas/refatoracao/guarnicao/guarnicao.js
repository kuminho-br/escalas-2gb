// Itens 138 e 139 do pool da VALIDAÇÃO (06/12/2026), numa prancha só.
// 138: a guarnição sem limite de militares (o cadastro, a Escala do mês e o Efetivo por dia).
// 139: a faixa das 00h às 08h no Efetivo por dia: quem continua o serviço de ontem e quem começa no próprio dia.
// A réplica parte do código de hoje: Composicao.tsx, CardDaGuarnicao.tsx, LinhaDoTempoDaGuarnicao.tsx (6.106: "vem do dia N"). Nomes e matrículas são fictícios.
(function () {
  'use strict';
  // aprovada em 06/12/2026: 138, "sem limite" em cada função e a vaga a mais no fim; 139, a B (apagados), mais apagada
  var REC = { cad: 'funcao', esc: 'vaga', mad: 'B' };
  var E = { cad: 'funcao', esc: 'vaga', semLimite: true, aux: 5, mad: 'B', zero: true, chave: false, aberta: {} , nova: -1 };
  var COR = { exp: '#8A94A1', pronto: '#2F8F5B', pe: '#2BA6C4', jes: '#6E56A8' };
  var AUX = [['Cb', 'BARRETO', '104211-3'], ['Sd', 'MACEDO', '105377-0'], ['Sd', 'TEIXEIRA', '105902-6'], ['Cb', 'CAMPOS', '103118-4'], ['Sd', 'QUIRINO', '106045-2'],
    ['Sd', 'SOUZA', '106233-1'], ['Cb', 'LIMA', '103876-9'], ['Sd', 'DUARTE', '106510-7'], ['3º Sgt', 'PEIXOTO', '102764-5'], ['Sd', 'SANTANA', '106688-0']];

  function grupo(ch, rot, ops) {
    return '<div class="mf-grupo" role="radiogroup" aria-label="' + rot + '"><span class="rot">' + rot + '</span>' + ops.map(function (o) {
      return '<button type="button" role="radio" aria-checked="' + (E[ch] === o[0]) + '" data-esc="' + ch + ':' + o[0] + '"' + (REC[ch] === o[0] ? ' class="rec"' : '') + '>' + o[1] + '</button>'; }).join('') + '</div>';
  }
  function placa(p, cor, srv, extra, cls) {
    return '<div class="gu-placa' + (cls ? ' ' + cls : '') + '" style="--cor:' + cor + '"><span class="pat">' + p[0] + '</span><b>' + p[1] + '</b><span class="mat">' + p[2] + '</span>' + (srv ? '<span class="srv">' + srv + '</span>' : '') + (extra || '') + '</div>';
  }

  // ================= 138 =================
  function cadastro() {
    var sem = E.semLimite, porFuncao = E.cad === 'funcao';
    var resumo = sem ? '1 militar ou mais' : 'de 1 a 7 militares';
    var lista = '<div class="gu-lista" aria-label="Modelos de guarnição"><div><b>Apoio Aquartelado</b><small>de 1 a 4 militares</small></div><div class="on"><b>Expediente Administrativo</b><small>' + resumo + '</small></div><div><b>Incêndio</b><small>ABT, de 4 a 5 militares</small></div></div>';
    var contador = function (v) { return '<span class="gu-cont" aria-hidden="true"><button type="button" tabindex="-1">−</button><b>' + v + '</b><button type="button" tabindex="-1">+</button></span>'; };
    var modo = porFuncao ? '' : '<div class="gu-modo" role="radiogroup" aria-label="Quantos militares"><span class="rot">Quantos militares</span>' +
      '<label class="marcar"><input type="radio" name="gu-modo-' + seq + '" data-sem="0"' + (sem ? '' : ' checked') + '><span>Com um máximo em cada função</span></label>' +
      '<label class="marcar"><input type="radio" name="gu-modo-' + seq + '" data-sem="1"' + (sem ? ' checked' : '') + '><span>Sem limite<small>O escalante acrescenta quantos precisar. Cada função tem só o mínimo.</small></span></label></div>';
    var chefe = '<div class="gu-linha"><span class="gu-sel">Chefe do expediente</span><span class="txt">de</span>' + contador(1) + (porFuncao || !sem ? '<span class="txt">a</span>' + contador(1) : '<span class="txt">em diante</span>') + '<span class="txt">militares</span><span class="fim">Remover</span></div>';
    var aux = '<div class="gu-linha"><span class="gu-sel">Auxiliar administrativo</span><span class="txt">de</span>' + contador(0) +
      (porFuncao ? '<span class="txt">a</span>' + (sem ? '<span class="gu-sem">sem limite</span>' : contador(6)) + '<span class="txt">militares</span><label class="marcar"><input type="checkbox" data-sem="toggle"' + (sem ? ' checked' : '') + '><span>Sem limite</span></label>'
        : (sem ? '<span class="txt">em diante</span>' : '<span class="txt">a</span>' + contador(6)) + '<span class="txt">militares</span>') + '<span class="fim">Remover</span></div>';
    var frase = porFuncao ? (sem ? 'Chefe do expediente: 1 militar. Auxiliar administrativo: quantos o escalante puser.' : 'Chefe do expediente: 1 militar. Auxiliar administrativo: de 0 a 6.')
      : (sem ? 'Sem limite: as duas funções aceitam quantos o escalante puser, a partir do mínimo.' : 'Chefe do expediente: 1 militar. Auxiliar administrativo: de 0 a 6.');
    return '<div class="gu-tela"><h3 class="gu-titulo">Modelos de guarnição</h3>' + lista +
      '<div class="gu-cad"><h4>Expediente Administrativo</h4>' + modo + '<span class="rot">Composição</span>' + chefe + aux + '<p class="gu-frase">' + frase + '</p></div></div>';
  }
  function escalaDoMes() {
    var sem = E.semLimite, n = E.aux, max = 6;
    var auxPl = AUX.slice(0, n).map(function (p, i) { return placa(p, COR.exp, 'Expediente', '', i === E.nova ? 'nova' : ''); }).join('');
    var vagas = '';
    if (sem && E.esc === 'vaga') vagas = '<button type="button" class="gu-vaga mais" data-mais aria-label="Acrescentar um militar em Auxiliar administrativo">+ Acrescentar</button>';
    if (!sem) for (var k = n; k < max; k++) vagas += '<button type="button" class="gu-vaga" data-mais>vaga</button>';
    var conta = sem ? '<span class="conta"><i>' + n + (n === 1 ? ' militar' : ' militares') + '</i></span>' + (E.esc === 'botao' ? '<button type="button" class="gu-mais-bt" data-mais>+ Acrescentar</button>' : '') : '';
    return '<div class="gu-tela"><h3 class="gu-titulo">Escala do mês</h3><p class="sub">Segunda, 7 de dezembro, expediente das 8h às 17h</p>' +
      '<section class="gu-cartao" aria-label="Expediente Administrativo"><header><div><h4>Expediente Administrativo</h4><small>Sem viatura</small></div><span class="gu-ok" role="img" aria-label="Completa" title="Completa">✓</span></header>' +
        '<div class="gu-fn"><div class="nome"><b>Chefe do expediente</b></div><div class="gu-placas">' + placa(['1º Sgt', 'FALCÃO', '101530-8'], COR.exp, 'Expediente') + '</div></div>' +
        '<div class="gu-fn"><div class="nome"><b>Auxiliar administrativo</b>' + conta + '</div><div class="gu-placas">' + auxPl + vagas + '</div></div></section></div>';
  }
  function efetivo138() {
    var sem = E.semLimite, n = E.aux, w0 = 6, w1 = 20, cols = w1 - w0;
    var trecho = function (p) { return '<div class="gu-tl" style="--n:' + cols + '"><div class="t" style="grid-column:' + (8 - w0 + 1) + ' / ' + (17 - w0 + 1) + '">' + placa(p, COR.exp, 'Expediente') + '</div></div>'; };
    var regua = '<div class="gu-regua"><span></span><div class="h">' + [6, 8, 12, 17, 20].map(function (h) { return '<span style="left:' + ((h - w0) / cols * 100) + '%">' + (h < 10 ? '0' : '') + h + 'h</span>'; }).join('') + '</div></div>';
    var linhas = AUX.slice(0, n).map(trecho).join('') +
      (sem ? '<div class="gu-tl" style="--n:' + cols + ';min-height:30px"><div class="t" style="grid-column:' + (8 - w0 + 1) + ' / ' + (17 - w0 + 1) + '"><div class="gu-vaga mais" style="min-height:26px">+ solte aqui para pôr mais um</div></div></div>' : '');
    return '<div class="gu-tela"><h3 class="gu-titulo">Efetivo por dia</h3><div class="gu-rolar"><section class="gu-ef" aria-label="Expediente Administrativo"><header><span class="num">3</span><div><h4>Expediente Administrativo</h4><small>Sem viatura</small></div><span class="etq">ativada</span></header>' + regua +
      '<div class="gu-rows"><div class="gu-row"><span class="fn">Chefe do expediente</span>' + trecho(['1º Sgt', 'FALCÃO', '101530-8']) + '</div>' +
      '<div class="gu-row"><span class="fn">Auxiliar administrativo' + (sem ? '<br>' + n + ' militares' : '') + '</span><div class="gu-rows">' + linhas + '</div></div></div></section></div></div>';
  }

  // ================= 139 =================
  var ONTEM = { Chefe: ['2º Sgt', 'VIEIRA', '102330-1'], 'Auxiliar de linha': ['3º Sgt', 'DUARTE', '102871-4'], 'Chefe de linha': ['3º Sgt', 'PEIXOTO', '102764-5'], Combatente: ['Cb', 'LIMA', '103876-9'] };
  var HOJE = { Chefe: ['2º Sgt', 'TEIXEIRA', '102145-9'], Motorista: ['Cb', 'BARRETO', '104211-3'], 'Auxiliar de linha': ['Sd', 'MACEDO', '105377-0'], 'Chefe de linha': ['3º Sgt', 'QUIRINO', '102998-2'] };
  var FUNCOES = ['Chefe', 'Motorista', 'Auxiliar de linha', 'Chefe de linha', 'Combatente'];
  function mostraOntem() { return E.mad === 'hoje' || E.mad === 'B' || (E.mad === 'D' && E.chave); }
  function janela() { return { w0: mostraOntem() || E.zero ? 0 : 8, w1: 32 }; }
  function hh(h) { h = h % 24; return (h < 10 ? '0' : '') + h + 'h'; }
  function regua(j, rotOntem) {
    var n = j.w1 - j.w0, hs = [];
    for (var h = j.w0; h <= j.w1; h += 4) hs.push(h);
    if (hs.indexOf(8) < 0 && j.w0 < 8) hs.push(8);
    hs.sort(function (a, b) { return a - b; });
    return '<div class="gu-regua"><span></span><div class="h">' + hs.map(function (h) { return '<span style="left:' + ((h - j.w0) / n * 100) + '%">' + hh(h) + '</span>'; }).join('') + '</div></div>' +
      (rotOntem ? '<div class="gu-regua"><span></span><div class="h"><span class="ontem-rot" style="left:0">do dia 6, até 08h</span><span style="left:' + ((8 - j.w0) / n * 100) + '%;transform:none;padding-left:6px;color:var(--tinta)">o serviço de hoje</span></div></div>' : '');
  }
  function tl(j, trechos) {
    var n = j.w1 - j.w0;
    var sep = j.w0 < 8 && mostraOntem() ? '<span class="gu-sep" style="left:calc(2px + ' + ((8 - j.w0) / n * 100) + '% - 1px)"></span>' : '';
    return '<div class="gu-tl" style="--n:' + n + '">' + sep + trechos.map(function (t) {
      var col = 'grid-column:' + (t.ini - j.w0 + 1) + ' / ' + (t.fim - j.w0 + 1);
      return '<div class="t" style="' + col + '">' + t.html + '</div>'; }).join('') + '</div>';
  }
  function cardABT(j, frame) {
    var linhas = FUNCOES.map(function (f) {
      var ts = [];
      if (mostraOntem()) {
        var o = ONTEM[f];
        if (E.mad === 'hoje') ts.push({ ini: 0, fim: 8, html: o ? placa(o, COR.pronto, '', '<span class="nota">até 08h</span><span class="nota">vem do dia 6</span>') : '<div class="vg">vaga <span>00h–08h</span></div>' });
        else ts.push({ ini: 0, fim: 8, html: o ? '<div class="ontem" title="' + o[0] + ' ' + o[1] + ', vem do dia 6, até 08h"><small>' + o[0] + '</small>' + o[1] + '</div>' : '<div class="ontem vazio" title="Ninguém veio do dia 6 nesta função"></div>' });
      }
      var h = HOJE[f];
      ts.push({ ini: 8, fim: 32, html: h ? placa(h, COR.pronto, 'Pronto') : '<div class="vg">vaga <span>08h–08h</span></div>' });
      return '<div class="gu-row"><span class="fn">' + f + '</span>' + tl(j, ts) + '</div>';
    }).join('');
    var dobra = '';
    if (E.mad === 'C') {
      var aberta = E.aberta[frame];
      dobra = '<div class="gu-dobra-w"><button type="button" class="gu-dobra" data-dobra="' + frame + '" aria-expanded="' + !!aberta + '" aria-label="4 militares vêm do dia 6 até as 08h. Ver quem"><b>4</b><span>do dia 6, até 08h</span></button>' +
        (aberta ? '<div class="gu-pop" role="dialog" aria-label="Quem vem do dia 6"><h5>Vêm do dia 6, até as 08h</h5><ul>' + FUNCOES.map(function (f) {
          var o = ONTEM[f]; return '<li' + (o ? '' : ' class="vazia"') + '><span>' + f + '</span><b>' + (o ? o[0] + ' ' + o[1] : 'ninguém') + '</b></li>'; }).join('') + '</ul><a href="#madrugada" data-ir>Ver o dia 6</a></div>' : '') + '</div>';
    }
    return '<section class="gu-ef" aria-label="Incêndio"><header><span class="num">1</span><div><h4>Incêndio</h4><small>ABT</small></div><span class="etq">ativada</span></header>' +
      '<div class="gu-corpo" style="--dobra:' + (E.mad === 'C' ? '40px' : '0px') + '">' + (E.mad === 'C' ? dobra : '<span></span>') + '<div class="gu-rows">' + regua(j, mostraOntem() && E.mad !== 'hoje') + linhas + '</div></div></section>';
  }
  function cardPE(j) {
    var row = function (f, p) { return '<div class="gu-row"><span class="fn">' + f + '</span>' + tl(j, [{ ini: 0, fim: 8, html: placa(p, COR.pe, 'PE Seguro') }]) + '</div>'; };
    return '<section class="gu-ef" aria-label="PE-Seguro"><header><span class="num">5</span><div><h4>PE-Seguro</h4><small>AR</small></div></header>' +
      '<div class="gu-corpo" style="--dobra:' + (E.mad === 'C' ? '40px' : '0px') + '"><span></span><div class="gu-rows">' + regua(j, false) + row('Motorista', ['Sd', 'SOUZA', '106233-1']) + row('Chefe', ['Cb', 'SANTANA', '106688-0']) + '</div></div></section>';
  }
  function madrugada(frame) {
    var j = janela();
    var chave = E.mad === 'D' ? '<label class="marcar gu-chave"><input type="checkbox" data-chave' + (E.chave ? ' checked' : '') + '><span>Mostrar quem vem do dia 6</span></label>' : '';
    return '<div class="gu-tela"><div class="gu-dia"><h3 class="gu-titulo">Efetivo por dia</h3><span class="data">Segunda, 7 de dezembro</span>' + chave + '</div>' +
      '<div class="gu-rolar"><div style="display:grid;gap:12px;min-width:640px">' + cardABT(j, frame) + (E.zero ? cardPE(j) : '') + '</div></div></div>';
  }

  // ================= montar =================
  var seq = 0;
  var TXT = {
    hoje: 'Como está hoje (6.106): o dia começa às 00h, e quem vem do dia 6 aparece inteiro, com "até 08h" e "vem do dia 6". A vaga que ficou ontem aparece como vaga de hoje.',
    A: 'Só o dia: quem vem do dia 6 não aparece. A régua começa às 08h, no começo do serviço de hoje (ou às 00h, se alguém começa às 00h hoje).',
    B: 'Apagados: a faixa das 00h às 08h continua, mas quem vem do dia 6 fica numa linha fina, sem matrícula, em hachura. A vaga que ficou ontem não aparece como vaga de hoje.',
    C: 'A dobra: a régua começa no serviço de hoje, e quem vem do dia 6 cabe numa faixa estreita à esquerda, com o número. Tocar nela mostra quem é e leva ao dia 6.',
    D: 'Só o dia, com a chave: como a A, e uma chave no alto da tela, desligada de início, mostra quem vem do dia 6, apagado como na B.'
  };
  function render() {
    seq++;
    document.querySelector('[data-escolhas="138"]').innerHTML = grupo('cad', 'Onde marcar "sem limite"', [['funcao', 'Em cada função'], ['guarnicao', 'Na guarnição inteira']]) +
      grupo('esc', 'Na Escala do mês', [['vaga', 'Uma vaga a mais no fim'], ['botao', 'Um botão na função']]) +
      '<div class="mf-atalhos"><button type="button" class="botao secundario pequeno" data-rec="138">A versão aprovada</button><button type="button" class="botao discreto pequeno" data-recomeca>Recomeçar o exemplo</button></div>';
    document.querySelector('[data-escolhas="139"]').innerHTML = grupo('mad', 'A faixa das 00h às 08h', [['hoje', 'Como está hoje'], ['A', 'A · Só o dia'], ['B', 'B · Apagados'], ['C', 'C · A dobra'], ['D', 'D · Só o dia, com a chave']]) +
      '<div class="mf-grupo" role="radiogroup" aria-label="Exemplo"><span class="rot">Exemplo</span><button type="button" role="radio" aria-checked="' + !E.zero + '" data-zero="0">Ninguém começa às 00h hoje</button><button type="button" role="radio" aria-checked="' + E.zero + '" data-zero="1">O PE-Seguro começa às 00h hoje</button></div>' +
      '<div class="mf-atalhos"><button type="button" class="botao secundario pequeno" data-rec="139">A versão aprovada</button></div>';
    document.querySelector('[data-texto-mad]').textContent = TXT[E.mad];
    ['pc', 'cel'].forEach(function (f) {
      document.querySelector('[data-q138="' + f + '"]').innerHTML = cadastro() + escalaDoMes() + efetivo138();
      document.querySelector('[data-q139="' + f + '"]').innerHTML = madrugada(f);
    });
    E.nova = -1;
  }
  document.addEventListener('click', function (e) {
    var t = e.target, b;
    if ((b = t.closest('[data-esc]'))) { var p = b.dataset.esc.split(':'); E[p[0]] = p[1]; E.aberta = {}; render(); return; }
    if ((b = t.closest('[data-zero]'))) { E.zero = b.dataset.zero === '1'; render(); return; }
    if ((b = t.closest('[data-rec]'))) { if (b.dataset.rec === '138') { E.cad = REC.cad; E.esc = REC.esc; E.semLimite = true; } else { E.mad = REC.mad; } render(); return; }
    if (t.closest('[data-recomeca]')) { E.aux = 5; E.semLimite = true; render(); return; }
    if ((b = t.closest('[data-mais]'))) { if (E.aux < AUX.length && (E.semLimite || E.aux < 6)) { E.nova = E.aux; E.aux++; render(); } return; }
    if (t.closest('[data-ir]')) { e.preventDefault(); return; }
    if ((b = t.closest('[data-dobra]'))) { E.aberta[b.dataset.dobra] = !E.aberta[b.dataset.dobra]; render(); var nb = document.querySelector('[data-dobra="' + b.dataset.dobra + '"]'); if (nb) nb.focus(); return; }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.matches('[data-sem="toggle"]')) { E.semLimite = t.checked; if (!E.semLimite && E.aux > 6) E.aux = 6; render(); }
    else if (t.matches('[data-sem="0"],[data-sem="1"]')) { E.semLimite = t.dataset.sem === '1'; if (!E.semLimite && E.aux > 6) E.aux = 6; render(); }
    else if (t.matches('[data-chave]')) { E.chave = t.checked; render(); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && Object.keys(E.aberta).some(function (k) { return E.aberta[k]; })) { var k = Object.keys(E.aberta).filter(function (x) { return E.aberta[x]; })[0]; E.aberta = {}; render(); var nb = document.querySelector('[data-dobra="' + k + '"]'); if (nb) nb.focus(); }
  });
  render();
})();
