// O resumo por militar no PDF da escala do mês (item 173): o campo do cadastro, as três formas lado a lado e o documento inteiro,
// paginado (tabela, resumo, assinatura). Uma escala inventada da 1ª SB: a Escala JES de dezembro, com dois turnos. Nomes e matrículas são inventados.
(function () {
  'use strict';
  var SEM_L = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var wd = function (d) { return new Date(2026, 11, d).getDay(); };
  var dd = function (d) { return (d < 10 ? '0' : '') + d; };
  var BAIXO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

  // os militares da escala, na ordem de antiguidade
  var M = [['ST', 'DUARTE', '101870-2'], ['1º Sgt', 'NOGUEIRA', '102707-4'], ['2º Sgt', 'BARRETO', '102300-0'], ['2º Sgt', 'CARDOSO', '103151-0'], ['3º Sgt', 'VIEIRA', '102448-8'], ['3º Sgt', 'MEDEIROS', '102633-7'],
    ['Cb', 'MORAES', '102411-1'], ['Cb', 'LIMA', '102522-2'], ['Cb', 'PRADO', '103114-3'], ['Cb', 'LUIZ FERNANDO', '102670-0'], ['Sd', 'PINTO', '102485-5'], ['Sd', 'TAVARES', '102596-6'], ['Sd', 'ANA BEATRIZ', '102559-3'], ['Sd', 'GALVÃO', '102781-1'], ['Sd', 'FARIAS', '102374-4']]
    .map(function (x, i) { return { i: i, posto: x[0], nome: x[1], mat: x[2] }; });
  var por = function (nome) { return M.filter(function (m) { return m.nome === nome; })[0]; };
  var CHEFES = ['DUARTE', 'NOGUEIRA', 'BARRETO', 'CARDOSO', 'VIEIRA', 'MEDEIROS'], MOTOR = ['MORAES', 'LIMA', 'PRADO', 'LUIZ FERNANDO'], SOCOR = ['TAVARES', 'ANA BEATRIZ', 'GALVÃO', 'FARIAS'];
  var DIAS = []; for (var x = 1; x <= 31; x++) if (x !== 25) DIAS.push(x);
  var FER = { 25: 'Natal' };
  // os dias: o 2º turno sempre; o 1º turno nos fins de semana e em alguns dias úteis. O Sd PINTO é o socorrista de quase todos os 2º turnos (o caso das muitas linhas)
  var ESCALA = DIAS.map(function (d, k) {
    var turnos = [];
    var w = wd(d), fds = w === 0 || w === 6;
    if (fds || k % 3 === 0) turnos.push({ t: 1, hora: '8h às 20h', lug: [['Chefe', CHEFES[(k + 2) % 6]], ['Motorista', MOTOR[(k + 1) % 4]], ['Socorrista', SOCOR[(k + 1) % 4]]] });
    var mot = MOTOR[k % 4], pm = null;
    if (d === 16) { mot = 'LIMA'; pm = 'MORAES'; } // permuta: entrou o Cb LIMA no lugar do Cb MORAES; o serviço conta para quem entrou
    turnos.push({ t: 2, hora: '20h às 8h', lug: [['Chefe', CHEFES[k % 6]], ['Motorista', mot, pm], ['Socorrista', k % 5 === 4 ? SOCOR[k % 4] : 'PINTO']] });
    return { d: d, fds: fds, turnos: turnos };
  });

  // os serviços de cada militar: dia, turno e função
  function servicos() {
    var s = {};
    ESCALA.forEach(function (dia) { dia.turnos.forEach(function (t) { t.lug.forEach(function (l) { (s[l[1]] = s[l[1]] || []).push({ d: dia.d, t: t.t, fn: l[0] }); }); }); });
    return M.filter(function (m) { return s[m.nome]; }).map(function (m) { return { m: m, s: s[m.nome] }; });
  }
  // um serviço em cada forma: A, só o dia; B, o dia e o turno; C, o dia, o turno e a função
  var ITEM = {
    A: function (x) { return '<b>' + dd(x.d) + '</b>'; },
    B: function (x) { return '<b>' + dd(x.d) + '</b> <i>' + x.t + 'º turno</i>'; },
    C: function (x) { return '<b>' + dd(x.d) + '</b> <i>' + x.t + 'º turno, ' + x.fn + '</i>'; }
  };
  // os separadores entre os serviços: 1, barra fina com respiro; 2, cada serviço numa etiqueta; 3, colunas alinhadas, como uma grade
  function servicosEm(s, forma, sep) {
    var itens = s.map(ITEM[forma]);
    if (sep === 'barra') return '<div class="rm-sv barra">' + itens.map(function (i) { return '<span class="it">' + i + '</span>'; }).join('<span class="sep" aria-hidden="true"></span>') + '</div>';
    if (sep === 'pilula') return '<div class="rm-sv pilula">' + itens.map(function (i) { return '<span class="it">' + i + '</span>'; }).join('') + '</div>';
    return '<div class="rm-sv grade ' + forma + '">' + itens.map(function (i) { return '<span class="it">' + i + '</span>'; }).join('') + '</div>';
  }
  // as colunas (pedido de 11/12): posto e nome alinhados à direita, a matrícula, o total de serviços e os serviços
  var linhaDoResumo = function (x, forma, sep) { return '<div class="rm-lin"><div class="quem"><span>' + x.m.posto.toUpperCase() + '</span> <b>' + x.m.nome + '</b></div><div class="mat">' + x.m.mat + '</div><div class="qt">' + x.s.length + '</div>' + servicosEm(x.s, forma, sep) + '</div>'; };
  var cabecaDoResumo = function (n, cont) { return '<h3>Resumo por militar' + (cont ? ' <span>continuação</span>' : ' <span>' + n + ' militares, por antiguidade</span>') + '</h3><div class="rm-lin rm-cab"><div class="quem">Militar</div><div class="mat">Matrícula</div><div class="qt">Total</div><div>Dias e turnos</div></div>'; };

  var E = { forma: 'B', sep: 'pilula', estado: 'publicada', resumo: true, formaDosSep: 'B' }; // o campo começa em Sim (decisão de 11/12)

  // ---------- a folha ----------
  function cabecalho() {
    return '<header class="vz-folha-cab"><img src="../img/brasao-cbmpe.png" alt=""><div class="inst"><span>Estado de Pernambuco</span><span>Secretaria de Defesa Social</span><b>Corpo de Bombeiros Militar de Pernambuco</b><span class="uni">1ª SB / 2º GB · Caruaru · DInter/1</span></div>' +
      '<div class="quando">' + (E.estado === 'previa' ? '<span class="carimbo">Prévia</span><span>pode mudar até o dia do serviço</span>' : '<b>Publicada</b><span>em 28/11/2026</span>') + '</div></header>';
  }
  function folha(primeira) {
    return '<div class="vz-folha-wrap"><div class="vz-folha">' + (E.estado === 'previa' ? '<div class="vz-marca" aria-hidden="true">PRÉVIA</div>' : '') + cabecalho() +
      '<div class="vz-folha-tit"><h2>Escala JES · 1ª SB</h2><p>Dezembro de 2026 <span>· ' + (primeira ? DIAS.length + ' dias com escalados' : 'continuação') + '</span></p></div>' +
      (primeira && E.estado === 'previa' ? '<div class="vz-folha-nota"><b>Prévia.</b><span>Esta escala ainda pode mudar até o dia do serviço. Só quem é da 1ª SB ou das unidades de baixo recebe esta versão.</span></div>' : '') +
      '<div class="rm-corpo"></div><footer class="vz-folha-pe"><span>Gerado pelo Sistema de Escalas em <b>11/12/2026 às 09:15</b>, por 2º Sgt BARRETO</span><span class="pg"></span></footer></div></div>';
  }
  var TAB = '<table class="rm-tab"><colgroup><col class="d"><col class="t"><col class="f"><col class="p"><col><col class="m"></colgroup><thead><tr><th>Dia</th><th>Turno</th><th>Função</th><th>Grad.</th><th>Nome</th><th>Matrícula</th></tr></thead></table>';
  function diaNaTabela(dia) {
    var n = dia.turnos.reduce(function (a, t) { return a + t.lug.length; }, 0), linhas = [];
    dia.turnos.forEach(function (t, ti) {
      t.lug.forEach(function (l, li) {
        var m = por(l[1]);
        linhas.push('<tr' + (ti > 0 && li === 0 ? ' class="t2"' : '') + '>' + (ti === 0 && li === 0 ? '<td class="dd" rowspan="' + n + '"><b>' + dia.d + '</b><small>' + SEM_L[wd(dia.d)].replace('-feira', '') + '</small></td>' : '') +
          (li === 0 ? '<td class="tt" rowspan="' + t.lug.length + '">' + t.t + 'º turno · ' + t.hora + '</td>' : '') + '<td class="ff">' + l[0] + '</td><td class="pp">' + m.posto + '</td><td class="nn">' + m.nome + '</td><td class="mm">' + m.mat + '</td></tr>');
      });
    });
    return '<tbody' + (dia.fds ? ' class="cinza"' : '') + '>' + linhas.join('') + '</tbody>';
  }

  // a paginação: os dias e as linhas do resumo nunca se partem; o resumo que passa de folha leva "continuação"; a assinatura vem por último
  function montarDoc() {
    var alvo = document.querySelector('[data-rm-folhas]');
    alvo.innerHTML = '<div class="vz-ef-fila"></div>';
    var fila = alvo.firstChild, atual, corpo;
    var nova = function (primeira) { fila.insertAdjacentHTML('beforeend', folha(primeira)); atual = fila.lastChild.querySelector('.vz-folha'); corpo = atual.querySelector('.rm-corpo'); };
    var cabe = function () { return corpo.getBoundingClientRect().bottom <= atual.querySelector('.vz-folha-pe').getBoundingClientRect().top - 12; };
    nova(true);
    corpo.insertAdjacentHTML('beforeend', TAB);
    var tab = corpo.lastChild;
    ESCALA.forEach(function (dia) {
      tab.insertAdjacentHTML('beforeend', diaNaTabela(dia));
      if (!cabe()) { var el = tab.lastChild; tab.removeChild(el); nova(false); corpo.insertAdjacentHTML('beforeend', TAB); tab = corpo.lastChild; tab.appendChild(el); }
    });
    if (E.resumo) {
      var lista = servicos(), sec;
      var abrir = function (cont) { corpo.insertAdjacentHTML('beforeend', '<section class="rm-resumo">' + cabecaDoResumo(lista.length, cont) + '</section>'); sec = corpo.lastChild; };
      abrir(false);
      lista.forEach(function (x, i) {
        sec.insertAdjacentHTML('beforeend', linhaDoResumo(x, E.forma, E.sep));
        if (!cabe()) {
          var el = sec.lastChild; sec.removeChild(el);
          if (i === 0) corpo.removeChild(sec);
          nova(false); abrir(i > 0); sec.appendChild(el);
        }
      });
    }
    corpo.insertAdjacentHTML('beforeend', '<div class="vz-folha-ass"><div class="linha"></div><b>TEIXEIRA · Cap QOBM</b><span>Comandante da 1ª SB</span></div>');
    if (!cabe()) { var a = corpo.lastChild; corpo.removeChild(a); nova(false); corpo.appendChild(a); }
    var folhas = fila.querySelectorAll('.vz-folha');
    folhas.forEach(function (f, i) { f.querySelector('.pg').textContent = 'Página ' + (i + 1) + ' de ' + folhas.length; });
    ajustar();
  }

  // ---------- as três formas lado a lado: o mesmo trecho do resumo, seis militares, o Sd PINTO entre eles ----------
  var TRECHO = ['BARRETO', 'VIEIRA', 'LIMA', 'PRADO', 'PINTO', 'TAVARES'];
  var trecho = function (forma, sep) { var l = servicos(), so = l.filter(function (x) { return TRECHO.indexOf(x.m.nome) >= 0; }); return '<div class="rm-trecho-wrap"><div class="rm-trecho"><section class="rm-resumo">' + cabecaDoResumo(l.length, false) + so.map(function (x) { return linhaDoResumo(x, forma, sep); }).join('') + '</section></div></div>'; };
  var TXT = { A: ['A. Só os dias', 'Só o dia de cada serviço.'], B: ['B. Dia e turno', 'Cada serviço com o turno.'], C: ['C. Dia, turno e função', 'Cada serviço com o turno e a função.'] };
  var SEP = { barra: ['1. Barra com respiro', 'Uma barra fina entre os serviços, com espaço dos dois lados; o dia em negrito.'], pilula: ['2. Etiquetas', 'Cada serviço numa etiqueta com contorno claro; o espaço entre as etiquetas separa.'], grade: ['3. Colunas alinhadas', 'Os serviços em colunas de largura fixa: os dias ficam um embaixo do outro, de militar para militar.'] };
  function montarLado() {
    document.querySelector('[data-rm-escolhas-lado]').innerHTML = grupo('Separador nas três formas', 'sep-lado', [['barra', '1. Barra'], ['pilula', '2. Etiquetas'], ['grade', '3. Colunas']], E.sep);
    document.querySelector('[data-rm-lado]').innerHTML = ['A', 'B', 'C'].map(function (f) { return '<div class="rm-forma"><h3>' + TXT[f][0] + '</h3><p>' + TXT[f][1] + '</p>' + trecho(f, E.sep) + '</div>'; }).join('');
    document.querySelector('[data-rm-escolhas-sep]').innerHTML = grupo('Forma nos três separadores', 'forma-sep', [['A', 'A. Só os dias'], ['B', 'B. Dia e turno'], ['C', 'C. Dia, turno e função']], E.formaDosSep);
    document.querySelector('[data-rm-seps]').innerHTML = ['barra', 'pilula', 'grade'].map(function (k) { return '<div class="rm-forma"><h3>' + SEP[k][0] + '</h3><p>' + SEP[k][1] + '</p>' + trecho(E.formaDosSep, k) + '</div>'; }).join('');
    ajustar();
  }

  // ---------- o campo no cadastro ----------
  function montarForm() {
    var sel = function (rot, val) { return '<div class="campo"><label>' + rot + '</label><div class="ctl"><span>' + val + '</span>' + BAIXO + '</div></div>'; };
    document.querySelector('[data-rm-form]').innerHTML = '<div class="rm-form"><h3>Identificação e publicação</h3><div class="grade">' +
      sel('Nome', 'Escala JES') + sel('Título no documento', 'Escala JES · 1ª SB') + sel('Militares no documento', 'Só os escalados') + sel('Dias no documento', 'Só os dias com escalados') +
      '<div class="campo novo"><label>Resumo por militar no documento</label><div class="sim-nao" role="group" aria-label="Resumo por militar no documento"><button type="button" aria-pressed="' + E.resumo + '" data-rm-resumo="1">Sim</button><button type="button" aria-pressed="' + !E.resumo + '" data-rm-resumo="0">Não</button></div>' +
      '<p class="ajuda">Depois da tabela, uma linha por militar escalado, com os serviços dele no mês.</p></div></div></div>';
  }

  function grupo(rot, nome, ops, at) { return '<div class="mf-grupo" role="radiogroup" aria-label="' + rot + '"><span class="rot">' + rot + '</span>' + ops.map(function (o) { return '<button type="button" role="radio" aria-checked="' + (at === o[0]) + '" data-rm-' + nome + '="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
  function escolhas() {
    document.querySelector('[data-rm-escolhas]').innerHTML = grupo('Forma dos serviços', 'forma', [['A', 'A. Só os dias'], ['B', 'B. Dia e turno'], ['C', 'C. Dia, turno e função']], E.forma) +
      grupo('Separador', 'sep', [['barra', '1. Barra'], ['pilula', '2. Etiquetas'], ['grade', '3. Colunas']], E.sep) +
      grupo('Estado da escala', 'estado', [['publicada', 'Publicada'], ['previa', 'Prévia']], E.estado) +
      grupo('Resumo por militar (cadastro)', 'resumo', [['1', 'Sim'], ['0', 'Não']], E.resumo ? '1' : '0');
  }
  function ajustar() {
    var fila = document.querySelector('[data-rm-folhas] .vz-ef-fila');
    if (fila) {
      var larg = fila.clientWidth, duas = larg >= 794 * 2 + 24;
      fila.querySelectorAll('.vz-folha-wrap').forEach(function (w) { var f = w.querySelector('.vz-folha'), alvo = duas ? (larg - 24) / 2 : Math.min(larg, 794), s = alvo / 794; w.style.width = Math.floor(alvo) + 'px'; f.style.transform = 'scale(' + s + ')'; w.style.height = Math.ceil(1123 * s) + 'px'; });
    }
    document.querySelectorAll('.rm-trecho-wrap').forEach(function (w) { var t = w.firstChild, s = w.clientWidth / 794; t.style.transform = 'scale(' + s + ')'; w.style.height = Math.ceil(t.offsetHeight * s) + 'px'; });
  }
  // a coluna do militar mede o nome mais longo da escala ("2º SGT LUIZ FERNANDO"): todas as linhas usam essa largura, e nenhuma sobra
  function medir() {
    var casa = document.createElement('div'); casa.className = 'rm-lin'; casa.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;display:block';
    casa.innerHTML = servicos().map(function (x) { return '<div class="quem" style="display:inline-block">' + '<span>' + x.m.posto.toUpperCase() + '</span> <b>' + x.m.nome + '</b></div><br>'; }).join('');
    document.querySelector('.rm').appendChild(casa);
    var max = 0; casa.querySelectorAll('.quem').forEach(function (q) { max = Math.max(max, q.getBoundingClientRect().width); });
    casa.remove();
    document.documentElement.style.setProperty('--rm-q', Math.ceil(max) + 'px');
  }
  function tudo() { medir(); montarForm(); escolhas(); montarDoc(); }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-rm-forma],[data-rm-sep],[data-rm-sep-lado],[data-rm-forma-sep],[data-rm-estado],[data-rm-resumo]'); if (!t) return;
    if (t.dataset.rmSepLado) { E.sep = t.dataset.rmSepLado; montarLado(); tudo(); return; }
    if (t.dataset.rmFormaSep) { E.formaDosSep = t.dataset.rmFormaSep; montarLado(); return; }
    if (t.dataset.rmSep) { E.sep = t.dataset.rmSep; montarLado(); }
    if (t.dataset.rmForma) E.forma = t.dataset.rmForma;
    if (t.dataset.rmEstado) E.estado = t.dataset.rmEstado;
    if (t.dataset.rmResumo) E.resumo = t.dataset.rmResumo === '1';
    tudo();
  });
  tudo(); montarLado();
  addEventListener('resize', ajustar);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { tudo(); montarLado(); });
})();
