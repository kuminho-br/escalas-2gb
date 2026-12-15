/* Registro de ocorrências, prancha 2: depois do serviço (14/12/2026). A tabela e o histórico, o Espelho do Mapa, o relatório de incêndios florestais,
   quem despacha e os cadastros. Tudo inventado: nomes, viaturas, cidades atendidas e números. O Espelho é desenhado pela descrição da modelagem
   (natureza por SB por turno), sem o modelo da planilha da DInter/1 à mão. */
(function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); };
  var ic = function (d) { return '<svg class="oi" viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; };
  var I = { sino: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>', anda: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', feito: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 9.5"/>',
    baixa: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>', sai: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', mais: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', seta: '<path d="m9 6 6 6-6 6"/>', sobe: '<path d="M12 20V9M7 13l5-5 5 5M5 4h14"/>' };
  var SBS = [['1', '1ª SB', 'Caruaru'], ['2', '2ª SB', 'Bezerros'], ['3', '3ª SB', 'Belo Jardim'], ['4', '4ª SB', 'Bonito'], ['5', '5ª SB', 'Santa Cruz'], ['6', '6ª SB', 'Toritama'], ['7', '7ª SB', 'Mergulho']];
  var sb = function (id) { return SBS.filter(function (x) { return x[0] === id; })[0]; };
  var EST = { acionada: ['Acionada', 'sino'], andamento: ['Em andamento', 'anda'], finalizada: ['Finalizada', 'feito'], anulada: ['Anulada', 'baixa'] };
  var selo = function (e) { return '<span class="oc-est peq ' + e + '">' + ic(I[EST[e][1]]) + EST[e][0] + '</span>'; };

  // as ocorrências: dia de serviço, hora, SB, natureza, grupo, subgrupo, cidade, estado, motivo, despachante, guarnições, área, tempo de atuação
  var NATS = ['Incêndio', 'Atendimento pré-hospitalar', 'Salvamento', 'Prevenção', 'Atividade comunitária'];
  var LINHAS = ['Sem atuação', 'Cancelada', 'Trote', 'Destaque'];
  var O = [
    ['14', '18h48', '1', 'Incêndio', 'Incêndio em vegetação', '', 'Caruaru', 'acionada', '', 'Sd LEMOS', ''],
    ['14', '18h41', '3', 'Atendimento pré-hospitalar', 'Acidente de trânsito', 'Colisão entre carro e moto', 'Belo Jardim', 'acionada', '', 'Sd LEMOS', 'AR 302'],
    ['14', '18h02', '2', 'Atendimento pré-hospitalar', 'Caso clínico', 'Mal súbito', 'Bezerros', 'andamento', '', 'Sd LEMOS', 'AR 202'],
    ['14', '17h32', '1', 'Incêndio', 'Incêndio em edificação', 'Incêndio em residência', 'Caruaru', 'andamento', '', 'Sd LEMOS', 'ABT 101, AR 102'],
    ['14', '15h27', '5', 'Incêndio', 'Incêndio em vegetação', 'Incêndio em terreno baldio', 'Santa Cruz do Capibaribe', 'finalizada', 'Atendida', 'Sd AMORIM', 'ABT 501', '300 m²', '0h46'],
    ['14', '14h09', '1', 'Incêndio', '', '', 'Caruaru', 'finalizada', 'Trote', 'Sd AMORIM', ''],
    ['14', '12h53', '2', 'Atendimento pré-hospitalar', 'Acidente de trânsito', '', 'Bezerros', 'finalizada', 'Cancelada', 'Sd AMORIM', 'AR 202'],
    ['14', '11h46', '1', 'Incêndio', 'Vazamento de gás', 'Botijão com fogo', 'Caruaru', 'finalizada', 'Atendida', 'Sd AMORIM', 'ABT 101'],
    ['14', '08h48', '6', 'Salvamento', 'Busca e resgate', 'Afogamento', 'Brejo da Madre de Deus', 'andamento', '', 'Sd AMORIM', 'ABS 701, AR 601'],
    ['13', '04h30', '5', 'Incêndio', 'Vazamento de gás', 'Botijão sem fogo', 'Santa Cruz do Capibaribe', 'finalizada', 'Atendida', 'Sd DANTAS', 'ABT 501'],
    ['13', '02h15', '1', 'Atendimento pré-hospitalar', 'Caso clínico', 'Convulsão', 'Caruaru', 'finalizada', 'Atendida', 'Sd DANTAS', 'AR 102'],
    ['13', '23h55', '3', 'Salvamento', 'Busca e resgate', 'Pessoa perdida em mata', 'Belo Jardim', 'finalizada', 'Cancelada', 'Sd DANTAS', 'ABT 301'],
    ['13', '22h40', '2', 'Atendimento pré-hospitalar', 'Acidente de trânsito', 'Colisão entre carro e moto', 'Bezerros', 'finalizada', 'Atendida', 'Sd DANTAS', 'AR 202'],
    ['13', '20h25', '1', 'Incêndio', 'Incêndio em edificação', 'Incêndio em comércio', 'Caruaru', 'finalizada', 'Atendida', 'Sd DANTAS', 'ABT 101, AR 102'],
    ['13', '19h10', '1', 'Atendimento pré-hospitalar', 'Acidente de trânsito', 'Atropelamento', 'Caruaru', 'finalizada', 'Sem atuação', 'Cb SIQUEIRA', 'AR 102'],
    ['13', '17h30', '4', 'Incêndio', 'Incêndio em vegetação', 'Incêndio em canavial', 'Bonito', 'finalizada', 'Atendida', 'Cb SIQUEIRA', 'ABT 401', '3,5 ha', '2h10'],
    ['13', '16h45', '1', 'Prevenção', '', '', 'Caruaru', 'finalizada', 'Atendida', 'Cb SIQUEIRA', 'ABT 101'],
    ['13', '15h18', '6', 'Atendimento pré-hospitalar', 'Acidente de trânsito', 'Queda de moto', 'Toritama', 'finalizada', 'Atendida', 'Cb SIQUEIRA', 'AR 601'],
    ['13', '14h02', '1', 'Incêndio', '', '', 'Caruaru', 'finalizada', 'Trote', 'Cb SIQUEIRA', ''],
    ['13', '13h40', '2', 'Incêndio', 'Incêndio em vegetação', 'Incêndio em terreno baldio', 'Bezerros', 'finalizada', 'Atendida', 'Cb SIQUEIRA', 'ABT 201', '450 m²', '0h35'],
    ['13', '11h50', '7', 'Salvamento', 'Busca e resgate', 'Afogamento', 'Bonito', 'anulada', 'Anulada', 'Cb SIQUEIRA', ''],
    ['13', '11h12', '5', 'Atendimento pré-hospitalar', 'Caso clínico', 'Mal súbito', 'Santa Cruz do Capibaribe', 'finalizada', 'Atendida', 'Cb SIQUEIRA', 'AR 502'],
    ['13', '10h30', '1', 'Salvamento', 'Animais', 'Captura de animal', 'Caruaru', 'finalizada', 'Atendida', 'Cb SIQUEIRA', 'ABS 103'],
    ['13', '09h05', '3', 'Incêndio', 'Incêndio em vegetação', 'Incêndio em mata', 'Belo Jardim', 'finalizada', 'Atendida', 'Cb SIQUEIRA', 'ABT 301', '2 ha', '1h40'],
    ['13', '08h20', '1', 'Atendimento pré-hospitalar', 'Acidente de trânsito', 'Colisão entre carros', 'Caruaru', 'finalizada', 'Atendida', 'Cb SIQUEIRA', 'AR 102']
  ].map(function (a, i) { return { i: i, dia: a[0], h: a[1], sb: a[2], nat: a[3], gru: a[4], sub: a[5], cid: a[6], est: a[7], motivo: a[8], desp: a[9], g: a[10], area: a[11] || '', tempo: a[12] || '' }; });
  var titulo = function (o) { return o.sub || o.gru || o.nat; };
  var turno = function (o) { var h = +o.h.slice(0, 2); return h >= 8 && h < 20 ? 1 : 2; };
  var linhaDoMapa = function (o) { return o.est !== 'finalizada' ? null : o.motivo === 'Atendida' ? o.nat : LINHAS.indexOf(o.motivo) >= 0 ? o.motivo : null; };
  var DIAS = { '14': ['14/12/2026', 'das 08h de 14/12 às 08h de 15/12', true], '13': ['13/12/2026', 'das 08h de 13/12 às 08h de 14/12', false] };

  var E = { dia: '14', espDia: '13', est: 'todos', sb: 'todas', cel: null, relDia: '13', nat: 'Incêndio', gru: 'Incêndio em vegetação', aviso: '', quem: 'gestor',
    hab: [['3º Sgt FONSECA', '101302-9', '2º Ten MEDEIROS', '02/12/2026'], ['Cb GALVÃO', '100912-5', '2º Ten MEDEIROS', '02/12/2026'], ['Sd BRANDÃO', '101455-6', 'Cap MOURA', '10/12/2026']], novoHab: false,
    outros: [['Incêndio', 'Incêndio em vegetação', 'Fogo em lixão a céu aberto', 3], ['Salvamento', 'Animais', 'Enxame de abelhas', 5], ['Atendimento pré-hospitalar', 'Caso clínico', 'Engasgo', 1]] };

  // ---------- a tabela e o histórico ----------
  function seletorDeDia(k, v) { return '<div class="og-dia" role="group" aria-label="Dia de serviço">' + Object.keys(DIAS).sort().map(function (d) { return '<button type="button" aria-pressed="' + (v === d) + '" data-og="' + k + ':' + d + '">' + DIAS[d][0].slice(0, 5) + (DIAS[d][2] ? '<small>em andamento</small>' : '') + '</button>'; }).join('') + '</div>'; }
  function tabela() {
    var el = document.querySelector('[data-og-tabela]'); if (!el) return;
    var l = O.filter(function (o) { return o.dia === E.dia && (E.est === 'todos' || o.est === E.est) && (E.sb === 'todas' || o.sb === E.sb); });
    var conta = function (e) { return O.filter(function (o) { return o.dia === E.dia && (e === 'todos' || o.est === e); }).length; };
    var depois = !DIAS[E.dia][2];
    el.innerHTML = '<div class="oc-app"><div class="oc-palco so"><header class="oc-topo"><div><h3>' + (depois ? 'Histórico' : 'Tabela') + '</h3><p>Dia de serviço de ' + DIAS[E.dia][0] + ', ' + DIAS[E.dia][1] + '.</p></div>' + seletorDeDia('dia', E.dia) + '</header>' +
      '<div class="og-corpo"><div class="og-filtros"><div class="oc-sbs" role="group" aria-label="Estado">' + [['todos', 'Todas'], ['acionada', 'Acionadas'], ['andamento', 'Em andamento'], ['finalizada', 'Finalizadas'], ['anulada', 'Anuladas']].filter(function (x) { return x[0] === 'todos' || conta(x[0]); }).map(function (x) { return '<button type="button" aria-pressed="' + (E.est === x[0]) + '" data-og="est:' + x[0] + '">' + x[1] + '<span>' + conta(x[0]) + '</span></button>'; }).join('') + '</div>' +
        '<label class="og-sel">SB <select data-og-sel="sb"><option value="todas">Todas</option>' + SBS.map(function (s) { return '<option value="' + s[0] + '"' + (E.sb === s[0] ? ' selected' : '') + '>' + s[1] + ', ' + s[2] + '</option>'; }).join('') + '</select></label></div>' +
        (depois ? '<p class="og-aviso">Dia de serviço encerrado. Só quem tem nível de acesso na SB, ou a competência Ocorrências, corrige, reabre ou anula. Toda mudança fica na auditoria.</p>' : '') +
        '<div class="og-rola"><table class="og-t"><thead><tr><th scope="col">Acionada</th><th scope="col">Estado</th><th scope="col">Ocorrência</th><th scope="col">Cidade</th><th scope="col">Guarnições</th><th scope="col">Encerramento</th><th scope="col">Despachante</th></tr></thead><tbody>' +
        (l.length ? l.map(function (o) { return '<tr class="' + o.est + '"><td class="hora">' + o.h + '<small>' + (turno(o) === 1 ? '1º turno' : '2º turno') + '</small></td><td>' + selo(o.est) + '</td><td><b>' + esc(titulo(o)) + '</b><small>' + esc([o.nat, o.gru].filter(Boolean).join(' › ')) + '</small></td><td>' + esc(o.cid) + '<small>' + sb(o.sb)[1] + '</small></td><td>' + (o.g || '<span class="nada">Nenhuma</span>') + '</td><td>' + (o.motivo ? o.motivo + (o.area ? '<small>' + o.area + ' atingidos</small>' : '') : '<span class="nada">Aberta</span>') + '</td><td>' + o.desp + '</td></tr>'; }).join('') : '<tr><td colspan="7" class="vazio">Nenhuma ocorrência com esse filtro.</td></tr>') +
        '</tbody></table></div></div></div></div>';
  }

  // ---------- o Espelho do Mapa ----------
  function espelho() {
    var el = document.querySelector('[data-og-espelho]'); if (!el) return;
    var doDia = O.filter(function (o) { return o.dia === E.espDia && linhaDoMapa(o); });
    var n = function (lin, s, t) { return doDia.filter(function (o) { return linhaDoMapa(o) === lin && (!s || o.sb === s) && (!t || turno(o) === t); }); };
    var cel = function (lin, s, t, total) { var l = n(lin, s, t), k = [lin, s || '', t || ''].join('|'); return '<td class="' + (total ? 'tot ' : '') + (l.length ? '' : 'zero') + '">' + (l.length ? '<button type="button" aria-pressed="' + (E.cel === k) + '" data-og="cel:' + k + '">' + l.length + '</button>' : '0') + '</td>'; };
    var linha = function (lin, propria) { return '<tr' + (propria ? ' class="propria"' : '') + '><th scope="row">' + lin + '</th>' + SBS.map(function (s) { return cel(lin, s[0], 1) + cel(lin, s[0], 2); }).join('') + cel(lin, '', 0, true) + '</tr>'; };
    var totalCol = function (s, t) { var q = doDia.filter(function (o) { return (!s || o.sb === s) && (!t || turno(o) === t); }).length; return '<td class="tot' + (q ? '' : ' zero') + '">' + q + '</td>'; };
    var aberto = '';
    if (E.cel) { var p = E.cel.split('|'), l = n(p[0], p[1], +p[2]); aberto = '<div class="og-origem"><header><h4>' + l.length + (l.length === 1 ? ' ocorrência' : ' ocorrências') + ' em ' + p[0] + (p[1] ? ', ' + sb(p[1])[1] + ', ' + p[2] + 'º turno' : ', no dia todo') + '</h4><button type="button" class="botao discreto so-icone" data-og="cel:" aria-label="Fechar">' + ic(I.x) + '</button></header><ul>' + l.map(function (o) { return '<li><b>' + o.h + '</b><span>' + esc(titulo(o)) + ', ' + esc(o.cid) + '</span><small>' + o.motivo + (o.g ? ', ' + o.g : '') + '</small></li>'; }).join('') + '</ul></div>'; }
    var naoConta = O.filter(function (o) { return o.dia === E.espDia && !linhaDoMapa(o); });
    var abertas = naoConta.filter(function (o) { return o.est !== 'anulada'; }).length, anuladas = naoConta.length - abertas;
    el.innerHTML = '<div class="oc-app"><div class="oc-palco so"><header class="oc-topo"><div><h3>Espelho do Mapa</h3><p>Dia de serviço de ' + DIAS[E.espDia][0] + '. As finalizadas, por natureza, SB e turno, como no Mapa de Ocorrências da DInter/1.</p></div>' + seletorDeDia('espDia', E.espDia) + '<button type="button" class="botao secundario" data-og="exporta:">' + ic(I.sai) + 'Exportar planilha</button></header>' +
      '<div class="og-corpo">' + (DIAS[E.espDia][2] ? '<p class="og-aviso forte">Serviço em andamento: os números ainda mudam. ' + abertas + ' ocorrências abertas não entram até serem finalizadas.</p>' : '<p class="og-aviso">' + doDia.length + ' ocorrências contam neste dia.' + (anuladas ? ' ' + anuladas + ' anulada não conta.' : '') + '</p>') +
      '<div class="og-rola"><table class="og-esp"><thead><tr><th scope="col" rowspan="2" class="canto">Natureza</th>' + SBS.map(function (s) { return '<th scope="colgroup" colspan="2">' + s[1] + '<small>' + s[2] + '</small></th>'; }).join('') + '<th scope="col" rowspan="2" class="tot">Total</th></tr><tr>' + SBS.map(function () { return '<th scope="col" class="t">1º</th><th scope="col" class="t">2º</th>'; }).join('') + '</tr></thead>' +
        '<tbody>' + NATS.map(function (x) { return linha(x); }).join('') + LINHAS.map(function (x) { return linha(x, true); }).join('') + '</tbody>' +
        '<tfoot><tr><th scope="row">Total</th>' + SBS.map(function (s) { return totalCol(s[0], 1) + totalCol(s[0], 2); }).join('') + totalCol('', 0) + '</tr></tfoot></table></div>' +
      '<p class="og-leg">1º turno: das 08h às 20h. 2º turno: das 20h às 08h. A ocorrência conta no turno do acionamento. "Atendida" conta na linha da natureza; os outros motivos têm linha própria; "Anulada" não conta.</p>' + aberto +
      '<div class="og-paralelo"><b>Em paralelo com o AppSheet</b><span>3 de 7 dias de serviço seguidos sem diferença. Última diferença: 10/12, Incêndio, 3ª SB, 1º turno (aqui 2, no AppSheet 1).</span><button type="button" class="botao secundario peq" data-og="confere:">Conferir este dia</button></div>' +
      '</div></div></div>';
  }

  // ---------- o relatório de incêndios florestais ----------
  function relatorio() {
    var el = document.querySelector('[data-og-relatorio]'); if (!el) return;
    var l = O.filter(function (o) { return o.dia === E.relDia && o.area; });
    el.innerHTML = '<div class="oc-app"><div class="oc-palco so"><header class="oc-topo"><div><h3>Incêndios florestais</h3><p>Dia de serviço de ' + DIAS[E.relDia][0] + '. Os incêndios em vegetação finalizados como "Atendida", com a área e o tempo de atuação.</p></div>' + seletorDeDia('relDia', E.relDia) + '<button type="button" class="botao secundario" data-og="exporta:">' + ic(I.sai) + 'Exportar planilha</button></header>' +
      '<div class="og-corpo"><div class="og-rola"><table class="og-t"><thead><tr><th scope="col">Acionada</th><th scope="col">Onde</th><th scope="col">O que queimou</th><th scope="col" class="num">Área atingida</th><th scope="col" class="num">Tempo de atuação</th><th scope="col">Guarnições</th></tr></thead><tbody>' +
        (l.length ? l.map(function (o) { return '<tr><td class="hora">' + o.h + '</td><td>' + esc(o.cid) + '<small>' + sb(o.sb)[1] + '</small></td><td><b>' + esc(o.sub) + '</b></td><td class="num">' + o.area + '</td><td class="num">' + o.tempo + '</td><td>' + o.g + '</td></tr>'; }).join('') : '<tr><td colspan="6" class="vazio">Nenhum incêndio em vegetação atendido neste dia.</td></tr>') + '</tbody></table></div>' +
        '<p class="og-leg">O tempo de atuação vai de "chegou ao local" até "saiu do local", somando as guarnições. A área é a informada ao finalizar, em m² ou hectare, como foi digitada.</p></div></div></div>';
  }

  // ---------- quem despacha ----------
  function despacho() {
    var el = document.querySelector('[data-og-despacho]'); if (!el) return;
    var gestor = E.quem === 'gestor';
    el.innerHTML = '<div class="oc-app"><div class="oc-palco so"><header class="oc-topo"><div><h3>Quem despacha</h3><p>Três caminhos, que se somam. Cada registro guarda quem o fez.</p></div></header><div class="og-corpo og-tres">' +
      '<section><h4>Pela escala, agora</h4><p class="og-sub">Quem está numa função com a marca "despacha ocorrências".</p><ul class="og-gente"><li><b>Sd LEMOS</b><span>Despachante 1, 1ª SB</span><small>das 08h às 20h</small></li><li><b>Sd AMORIM</b><span>Despachante 2, 1ª SB</span><small>das 08h às 20h</small></li></ul></section>' +
      '<section><h4>Assumiram neste serviço</h4><p class="og-sub">Militar de serviço que apertou "Assumir o despacho". Vale até as 08h.</p><ul class="og-gente"><li><b>2º Sgt TAVARES</b><span>Chefe da ABT 201, 2ª SB</span><small>assumiu às 14h20</small></li></ul></section>' +
      '<section><h4>Habilitados <span class="n">' + E.hab.length + '</span>' + (gestor ? '<button type="button" class="botao secundario peq" data-og="novoHab:1">' + ic(I.mais) + 'Habilitar militar</button>' : '') + '</h4><p class="og-sub">Despacham a qualquer hora, mesmo fora da escala. ' + (gestor ? 'A lista é sua.' : 'Só o gestor altera.') + '</p>' +
        (E.novoHab ? '<div class="og-novo"><label class="campo"><span class="rot">Militar</span><input type="text" value="Sd NOG" aria-label="Buscar militar"></label><ul class="oc-sug"><li><button type="button" data-og="habilita:">Sd <b>NOGUEIRA</b>, 101288-3, 1ª SB</button></li></ul><button type="button" class="botao discreto peq" data-og="novoHab:">Cancelar</button></div>' : '') +
        '<ul class="og-gente">' + E.hab.map(function (h, i) { return '<li><b>' + h[0] + '</b><span>' + h[1] + '</span><small>incluído por ' + h[2] + ' em ' + h[3] + '</small>' + (gestor ? '<button type="button" class="botao discreto peq" data-og="tira:' + i + '">Tirar</button>' : '') + '</li>'; }).join('') + '</ul></section>' +
      '</div></div></div>';
  }

  // ---------- os cadastros ----------
  var TAX = { 'Incêndio': { 'Incêndio em vegetação': [['Incêndio em terreno baldio', 1], ['Incêndio em mata', 1], ['Incêndio em canavial', 1]], 'Incêndio em edificação': [['Incêndio em residência', 0], ['Incêndio em comércio', 0], ['Incêndio em indústria', 0]], 'Vazamento de gás': [['Botijão com fogo', 0], ['Botijão sem fogo', 0]] },
    'Atendimento pré-hospitalar': { 'Acidente de trânsito': [['Colisão entre carro e moto', 0], ['Colisão entre carros', 0], ['Atropelamento', 0], ['Queda de moto', 0]], 'Caso clínico': [['Mal súbito', 0], ['Convulsão', 0]] },
    'Salvamento': { 'Busca e resgate': [['Afogamento', 0], ['Pessoa perdida em mata', 0]], 'Animais': [['Captura de animal', 0]] }, 'Prevenção': {}, 'Atividade comunitária': {} };
  function taxonomia() {
    var el = document.querySelector('[data-og-tax]'); if (!el) return;
    var grupos = Object.keys(TAX[E.nat]), subs = TAX[E.nat][E.gru] || [];
    var col = function (tit, itens, sel, k, extra) { return '<section><h4>' + tit + '<button type="button" class="botao discreto peq">' + ic(I.mais) + 'Novo</button></h4><ul>' + (itens.length ? itens.map(function (x) { var nome = x.pop ? x[0] : x; return '<li>' + (k ? '<button type="button" aria-pressed="' + (nome === sel) + '" data-og="' + k + ':' + esc(nome) + '">' + esc(nome) + ic(I.seta) + '</button>' : '<span>' + esc(nome) + '</span><label class="marcar"><input type="checkbox"' + (x[1] ? ' checked' : '') + '><span>Pede área atingida</span></label>') + '</li>'; }).join('') : '<li class="vazio">' + extra + '</li>') + '</ul></section>'; };
    el.innerHTML = '<div class="oc-app"><div class="oc-palco so"><header class="oc-topo"><div><h3>Classificação das ocorrências</h3><p>A taxonomia institucional, em três níveis. Só o administrador altera; vale para todas as unidades.</p></div><button type="button" class="botao secundario" data-og="importa:">' + ic(I.sobe) + 'Carregar planilha</button></header>' +
      '<div class="og-corpo"><div class="og-niveis">' + col('Natureza', Object.keys(TAX), E.nat, 'nat') + col('Grupo', grupos, E.gru, 'gru', 'Esta natureza não tem grupos.') + col('Subgrupo', subs.map(function (x) { return x.slice(); }), '', '', grupos.length ? 'Escolha um grupo.' : 'Sem subgrupos.') + '</div>' +
      '<section class="og-outros"><h4>Escritos como "Outro" <span class="n">' + E.outros.length + '</span></h4><p class="og-sub">O que os despachantes escreveram por não achar na lista. Se aparece muito, vale virar item.</p><ul>' + (E.outros.length ? E.outros.map(function (x, i) { return '<li><b>' + esc(x[2]) + '</b><span>' + x[0] + ' › ' + x[1] + '</span><small>' + x[3] + (x[3] === 1 ? ' vez' : ' vezes') + '</small><button type="button" class="botao secundario peq" data-og="vira:' + i + '">Virar item da lista</button></li>'; }).join('') : '<li class="vazio">Nada para revisar.</li>') + '</ul></section>' +
      '</div></div></div>';
  }
  var MOT = [['Atendida', 'Pela natureza', '', true], ['Sem atuação', 'Linha própria', 'Sem atuação', false], ['Cancelada', 'Linha própria', 'Cancelada', false], ['Trote', 'Linha própria', 'Trote', false], ['Destaque', 'Linha própria', 'Destaque', false], ['Anulada', 'Não conta', '', false]];
  function motivos() {
    var el = document.querySelector('[data-og-motivos]'); if (!el) return;
    el.innerHTML = '<div class="oc-app"><div class="oc-palco so"><header class="oc-topo"><div><h3>Motivos de finalização</h3><p>Cada motivo diz como a ocorrência conta no Mapa. Só o administrador altera.</p></div><button type="button" class="botao secundario">' + ic(I.mais) + 'Novo motivo</button></header><div class="og-corpo"><div class="og-rola"><table class="og-t"><thead><tr><th scope="col">Motivo</th><th scope="col">Como conta no Mapa</th><th scope="col">Nome da linha</th><th scope="col">Exige a classificação completa</th></tr></thead><tbody>' +
      MOT.map(function (m) { return '<tr><td><b>' + m[0] + '</b></td><td><select aria-label="Como conta, ' + m[0] + '">' + ['Pela natureza', 'Linha própria', 'Não conta'].map(function (x) { return '<option' + (x === m[1] ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></td><td>' + (m[1] === 'Linha própria' ? '<input type="text" value="' + m[2] + '" aria-label="Nome da linha, ' + m[0] + '">' : '<span class="nada">' + (m[1] === 'Não conta' ? 'Não aparece' : 'A da natureza') + '</span>') + '</td><td><label class="marcar"><input type="checkbox"' + (m[3] ? ' checked' : '') + '><span>Natureza, grupo e subgrupo</span></label></td></tr>'; }).join('') + '</tbody></table></div></div></div></div>';
  }
  var MUN = [['Caruaru', '1'], ['Riacho das Almas', '1'], ['Bezerros', '2'], ['Gravatá', '2'], ['Belo Jardim', '3'], ['Brejo da Madre de Deus', '6'], ['Bonito', '4'], ['Santa Cruz do Capibaribe', '5'], ['Toritama', '6'], ['Taquaritinga do Norte', '']];
  function area() {
    var el = document.querySelector('[data-og-area]'); if (!el) return;
    el.innerHTML = '<div class="oc-app"><div class="oc-palco so"><header class="oc-topo"><div><h3>Área de atendimento</h3><p>A SB que atende cada município. A cidade só sugere a SB na ocorrência; quem decide é o despachante.</p></div></header><div class="og-corpo og-duas">' +
      '<section><h4>Municípios</h4><p class="og-sub">Uma SB por município. Quem tem nível de acesso no 2º GB, ou a competência Ocorrências, altera.</p><ul class="og-mun">' + MUN.map(function (m) { return '<li' + (m[1] ? '' : ' class="falta"') + '><span>' + m[0] + '</span><select aria-label="SB que atende ' + m[0] + '"><option value="">Sem SB</option>' + SBS.slice(0, 6).map(function (s) { return '<option' + (s[0] === m[1] ? ' selected' : '') + '>' + s[1] + ', ' + s[2] + '</option>'; }).join('') + '</select></li>'; }).join('') + '</ul><p class="og-leg">Sem SB, a ocorrência nessa cidade abre com a SB do despachante.</p></section>' +
      '<section><h4>Atuam em qualquer lugar</h4><p class="og-sub">Aparecem em todas as cidades, junto com a SB do município.</p><ul class="og-mun">' + SBS.map(function (s) { return '<li><label class="marcar"><input type="checkbox"' + (s[0] === '7' ? ' checked' : '') + '><span>' + s[1] + ', ' + s[2] + '</span></label></li>'; }).join('') + '</ul></section></div></div></div>';
  }

  function tudo() { tabela(); espelho(); relatorio(); despacho(); taxonomia(); motivos(); area();
    var av = document.querySelector('[data-og-aviso]');
    if (av) { av.hidden = !E.aviso; av.innerHTML = E.aviso ? '<div class="aviso" role="status"><span class="dito">' + esc(E.aviso) + '</span><button type="button" class="fecha" data-og="aviso:" aria-label="Fechar">' + ic(I.x) + '</button></div>' : ''; }
    document.querySelectorAll('[data-og-escolhas]').forEach(function (el) { el.innerHTML = '<div class="mf-grupo" role="radiogroup" aria-label="Quem abre"><span class="rot">Quem abre</span>' + [['gestor', 'Gestor do 2º GB'], ['comum', 'Quem só consulta']].map(function (o) { return '<button type="button" role="radio" aria-checked="' + (E.quem === o[0]) + '" data-og="quem:' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'; });
  }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-og]'); if (!t) return;
    var i = t.dataset.og.indexOf(':'), k = t.dataset.og.slice(0, i), v = t.dataset.og.slice(i + 1);
    if (k === 'dia') { E.dia = v; E.est = 'todos'; }
    else if (k === 'espDia') { E.espDia = v; E.cel = null; }
    else if (k === 'est' || k === 'relDia' || k === 'quem') E[k] = v;
    else if (k === 'cel') E.cel = v || null;
    else if (k === 'nat') { E.nat = v; E.gru = Object.keys(TAX[v])[0] || ''; }
    else if (k === 'gru') E.gru = v;
    else if (k === 'novoHab') E.novoHab = !!v;
    else if (k === 'habilita') { E.hab.push(['Sd NOGUEIRA', '101288-3', '2º Ten MEDEIROS', '14/12/2026']); E.novoHab = false; }
    else if (k === 'tira') E.hab.splice(+v, 1);
    else if (k === 'vira') { var x = E.outros.splice(+v, 1)[0]; if (TAX[x[0]] && TAX[x[0]][x[1]]) TAX[x[0]][x[1]].push([x[2], 0]); E.nat = x[0]; E.gru = x[1]; E.aviso = '"' + x[2] + '" virou subgrupo de ' + x[1] + '. As ' + x[3] + ' ocorrências antigas passam a usar o item.'; }
    else if (k === 'exporta') E.aviso = 'Aqui baixa a planilha, no modelo do Mapa da DInter/1.';
    else if (k === 'importa') E.aviso = 'Aqui abre a carga por planilha, com a prévia e o erro linha a linha, como nas outras importações.';
    else if (k === 'confere') E.aviso = 'Aqui abre a conferência do dia: os números do AppSheet ao lado dos daqui, com as diferenças marcadas.';
    else if (k === 'aviso') E.aviso = '';
    if (k !== 'exporta' && k !== 'importa' && k !== 'confere' && k !== 'vira') E.aviso = '';
    tudo();
  });
  document.addEventListener('change', function (ev) { var t = ev.target.closest('[data-og-sel]'); if (!t) return; E[t.dataset.ogSel] = t.value; tudo(); });
  tudo();
  window.Gestao = { E: E };
})();
