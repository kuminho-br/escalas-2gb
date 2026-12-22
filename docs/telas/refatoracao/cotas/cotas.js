// Cotas: a tela refeita (item 265, com os 260, 263 e 264; 22/12/2026). Nomes e matrículas inventados; as cores são as do cadastro do exemplo.
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var ic = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; };
  var I = {
    mais: ic('<path d="M12 5v14M5 12h14"/>'), menos: ic('<path d="M5 12h14"/>'), esq: ic('<path d="m15 18-6-6 6-6"/>'), dir: ic('<path d="m9 18 6-6-6-6"/>'),
    lapis: ic('<path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>'), lixo: ic('<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
    copia: ic('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16V5a2 2 0 0 1 2-2h11"/>'), sobe: ic('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>'),
    desce: ic('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>'), cal: ic('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
    x: ic('<path d="M18 6 6 18M6 6l12 12"/>'), ok: ic('<path d="M20 6 9 17l-5-5"/>'), trava: ic('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    alerta: ic('<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>'), planilha: ic('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7ZM14 2v4a2 2 0 0 0 2 2h4M8 13h2M14 13h2M8 17h2M14 17h2"/>')
  };
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  var nomeMes = function (m) { return MESES[+m.slice(5) - 1]; };
  var porExtenso = function (m) { return nomeMes(m) + ' de ' + m.slice(0, 4); };
  var anterior = function (m) { var a = +m.slice(0, 4), n = +m.slice(5) - 1; if (n === 0) { a--; n = 12; } return a + '-' + (n < 10 ? '0' : '') + n; };
  var seguinte = function (m) { var a = +m.slice(0, 4), n = +m.slice(5) + 1; if (n === 13) { a++; n = 1; } return a + '-' + (n < 10 ? '0' : '') + n; };
  var diasNoMes = function (m) { return new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(); };
  var semana = function (m, d) { return new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1, d)).getUTCDay(); };
  var FERIADOS = { '2026-12-25': 'Natal', '2027-01-01': 'Confraternização universal' };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); };

  // ---------- os dados do exemplo: a 1ª SB em dezembro de 2026 ----------
  var DEF_DIAS = [1, 2, 3, 4, 7, 9, 10, 11, 14, 15, 16, 17, 29], CPRH_DIAS = [2, 7, 10, 15, 18, 23, 30];
  var dias = function (lista, m) { var o = {}; lista.forEach(function (d) { o[d] = { m: m, max: null, sem: false }; }); return o; };
  var NOMES = ['3º Sgt BRITO', 'Sd XAVIER', 'Cb PRADO', 'Sd NOGUEIRA', '2º Sgt NOVAES', 'Sd MACEDO', 'Cb GALVÃO', 'Sd FONSECA', '3º Sgt PAIVA', 'Sd LIMA', 'Cb MORAES', 'Sd VIANA', 'Sd ROCHA'];
  var escalados = function (lista, n) { var o = {}; lista.forEach(function (d, i) { o[d] = [NOMES[(i * 2) % NOMES.length], NOMES[(i * 2 + 1) % NOMES.length]].slice(0, n); }); return o; };
  function dezembro() {
    return [
      { id: 'jes', servico: 'JES', cor: '#6E56A8', prioridade: 1, q: 190, dist: 190, sobra: null, acumula: false, dias: {}, gente: {} },
      { id: 'cprh', servico: 'CPRH', cor: '#178A80', prioridade: 2, q: 21, dist: 21, sobra: null, acumula: false, dias: dias(CPRH_DIAS, 3), gente: escalados(CPRH_DIAS, 2) },
      { id: 'def', servico: 'Defensoria', cor: '#8C4A7A', prioridade: 3, q: 26, dist: 26, sobra: null, acumula: false, dias: dias(DEF_DIAS, 2), gente: escalados(DEF_DIAS, 2) },
      { id: 'bioma', servico: 'Bioma', cor: '#C08A1E', prioridade: 4, q: 150, dist: 149, sobra: null, acumula: true, dias: {}, gente: {} },
      { id: 'pe', servico: 'PE Seguro', cor: '#3C5F9C', prioridade: 5, q: 166, dist: 165, sobra: null, acumula: false, dias: {}, gente: {} },
      { id: 'verao', servico: 'Operação Verão', cor: '#D9601A', prioridade: 6, q: 40, dist: 34, sobra: null, acumula: true, dias: {}, gente: {} }
    ];
  }
  // a cota de serviço desativado: aparece na cópia, apagada, e não entra
  var DESATIVADA = { servico: 'Diária do Carnaval', cor: '#9AA3AE', q: 12 };
  function base() { return { '2026-12': dezembro(), '2027-01': [] }; }

  // ---------- as contas de uma cota ----------
  function diasDe(S, c) { var r = (S.rasc[c.id] || {}), o = {}; Object.keys(c.dias).forEach(function (d) { o[d] = c.dias[d]; }); Object.keys(r).forEach(function (d) { o[d] = r[d]; }); return o; }
  function contas(S, c) {
    var ds = diasDe(S, c), soma = 0, comMeta = 0, semCota = 0;
    Object.keys(ds).forEach(function (d) { var x = ds[d]; if (x.sem) semCota++; else if (x.m > 0) { soma += x.m; comMeta++; } });
    var sobra = c.sobra ? c.sobra.q : 0;
    return { soma: soma, comMeta: comMeta, semCota: semCota, sobra: sobra, disp: c.q + sobra, ds: ds };
  }
  var mudancas = function (S) { var n = 0; Object.keys(S.rasc).forEach(function (k) { n += Object.keys(S.rasc[k]).length; }); return n; };

  // ---------- a régua ----------
  function regua(S, c, grande) {
    var k = contas(S, c), tot = k.disp, pct = function (v) { return tot ? Math.min(100, v / tot * 100) : 0; };
    if (!tot) return '<div class="ct-regua vazia' + (grande ? ' g' : '') + '"><span class="trilho"></span></div><p class="ct-r-txt"><b>0</b> do mês, sem sobra: a cota não aceita reservas</p>';
    var cheio = c.dist >= tot;
    var r = '<div class="ct-regua' + (grande ? ' g' : '') + '" style="--cor:' + c.cor + '" role="img" aria-label="' + esc(c.dist + ' de ' + tot + ' escalados' + (k.sobra ? ', com ' + k.sobra + ' de sobra de ' + c.sobra.de : '') + (k.comMeta ? ', reserva de ' + k.soma : '')) + '">' +
      '<span class="trilho"></span>' + (k.sobra ? '<span class="sobra" style="left:' + pct(c.q) + '%;width:' + pct(k.sobra) + '%"></span>' : '') +
      '<span class="cheio' + (cheio ? ' todo' : '') + '" style="width:' + pct(c.dist) + '%"></span>' +
      (k.comMeta ? '<span class="metas" style="width:' + pct(k.soma) + '%"></span>' : '') + '</div>';
    var txt = '<b>' + c.dist + '</b> de ' + tot + ' escalados' + (k.sobra ? '<span class="ct-sobra-txt">' + c.q + ' do mês + ' + k.sobra + ' de ' + c.sobra.de + '</span>' : '');
    var dias = k.comMeta || k.semCota ? 'reserva de ' + k.soma + ' em ' + k.comMeta + (k.comMeta === 1 ? ' dia' : ' dias') + (k.semCota ? ', ' + k.semCota + ' sem cota' : '') : 'só o total, qualquer dia';
    return r + '<p class="ct-r-txt">' + txt + '<span class="ct-dias-txt">' + dias + '</span></p>';
  }

  // ---------- a tela ----------
  function app(S) {
    var cotas = S.erro ? null : S.dados[S.mes], sel = cotas && cotas.filter(function (c) { return c.id === S.sel; })[0];
    if (cotas && cotas.length && !sel) { sel = cotas[0]; S.sel = sel.id; }
    var so = S.travada, ant = nomeMes(anterior(S.mes));
    var acoes = so ? '' : '<button type="button" class="ct-b sec" data-a="copiar">' + I.copia + '<span>Copiar cotas de ' + ant + '</span></button>' +
      '<span class="ct-planilhas"><button type="button" class="ct-b sec soicone" data-a="importar" title="Importar planilha">' + I.sobe + '<span>Importar</span></button></span>';
    var top = '<header class="ct-top"><div class="ct-tit"><h3>Cotas</h3><span class="ct-ajuda" aria-hidden="true">?</span><span class="ct-unid">1ª SB</span></div>' +
      '<div class="ct-mes"><button type="button" class="ct-seta" data-a="mes-ant" aria-label="Mês anterior">' + I.esq + '</button><b>' + porExtenso(S.mes) + '</b><button type="button" class="ct-seta" data-a="mes-seg" aria-label="Próximo mês">' + I.dir + '</button></div>' +
      '<div class="ct-acoes">' + acoes + '<button type="button" class="ct-b sec soicone" data-a="exportar" title="Exportar planilha">' + I.desce + '<span>Exportar</span></button>' +
      (so ? '' : '<button type="button" class="ct-b pri" data-a="adicionar">' + I.mais + '<span>Adicionar cota</span></button>') + '</div></header>' +
      (so ? '<p class="ct-aviso trava">' + I.trava + '<span>As cotas estão travadas pelo 2º GB. Aqui elas só se consultam; quem cuida delas é o 2º GB.</span></p>' : '');
    var corpo;
    if (S.erro) corpo = '<div class="ct-vazio erro">' + I.alerta + '<h4>Não deu para carregar as cotas de ' + porExtenso(S.mes) + '</h4><p>A conexão caiu ou o sistema não respondeu. As cotas continuam guardadas.</p><button type="button" class="ct-b sec" data-a="tentar">Tentar de novo</button></div>';
    else if (!cotas.length) corpo = '<div class="ct-vazio">' + I.cal + '<h4>Nenhuma cota em ' + porExtenso(S.mes) + '</h4><p>' + (so ? 'O 2º GB ainda não lançou as cotas deste mês.' : 'Traga as cotas de ' + ant + ' para conferir e ajustar, ou comece do zero.') + '</p>' +
      (so ? '' : '<div class="ct-vazio-acoes"><button type="button" class="ct-b pri" data-a="copiar">' + I.copia + '<span>Copiar cotas de ' + ant + '</span></button><button type="button" class="ct-b sec" data-a="adicionar">' + I.mais + '<span>Adicionar cota</span></button></div>') + '</div>';
    else corpo = '<div class="ct-corpo' + (S.vista === 'det' ? ' no-det' : '') + '">' + lista(S, cotas) + detalhe(S, sel) + '</div>';
    var n = mudancas(S);
    var barra = n ? '<div class="ct-barra" role="status"><span><b>' + n + (n === 1 ? ' mudança' : ' mudanças') + '</b> nos dias de ' + esc(sel ? sel.servico : '') + '</span><button type="button" class="ct-b disc" data-a="descartar">Descartar</button><button type="button" class="ct-b pri" data-a="salvar">Salvar os dias</button></div>' : '';
    return top + corpo + barra + (S.toast ? '<p class="ct-toast" role="status">' + I.ok + '<span>' + S.toast + '</span></p>' : '') + dialogo(S);
  }

  function lista(S, cotas) {
    var ant = nomeMes(anterior(S.mes));
    return '<section class="ct-lista" aria-label="As cotas de ' + porExtenso(S.mes) + '"><p class="ct-lista-cab"><span>' + cotas.length + (cotas.length === 1 ? ' cota' : ' cotas') + ', pela prioridade</span><span class="ct-dest">Destino: 1ª SB</span></p><ul>' +
      cotas.map(function (c) {
        return '<li><button type="button" class="ct-item' + (c.id === S.sel ? ' sel' : '') + '" style="--cor:' + c.cor + '" data-cota="' + c.id + '" aria-current="' + (c.id === S.sel) + '">' +
          '<span class="ct-prio">' + c.prioridade + '</span><span class="ct-nome"><i></i>' + esc(c.servico) + (c.q === 0 && c.sobra ? '<small class="ct-selo">só a sobra</small>' : '') + '</span>' + regua(S, c) + '</button></li>';
      }).join('') + '</ul>' +
      '<details class="ct-baixo"><summary>Cotas das unidades de baixo</summary><p>A 1ª SB não tem unidade abaixo. Quando tem, as cotas delas aparecem aqui, só para consulta; para mudar, entre na unidade.</p></details>' +
      '</section>';
  }

  function detalhe(S, c) {
    if (!c) return '';
    var k = contas(S, c), so = S.travada, ant = nomeMes(anterior(S.mes));
    var dl = '<dl class="ct-num"><div><dt>Do mês</dt><dd>' + c.q + '</dd></div>' + (c.sobra ? '<div><dt>Sobra de ' + c.sobra.de + '</dt><dd>' + c.sobra.q + '</dd></div>' : '') +
      '<div><dt>Escalados</dt><dd>' + c.dist + '<small> de ' + k.disp + '</small></dd></div><div><dt>Reservas</dt><dd>' + (k.comMeta ? k.soma + '<small> em ' + k.comMeta + ' dias</small>' : '<small>só o total</small>') + '</dd></div>' +
      '<div><dt>Para o mês seguinte</dt><dd><small>' + (c.acumula ? 'acumula' : 'não acumula') + '</small></dd></div></dl>';
    var volta = '<button type="button" class="ct-volta" data-a="voltar">' + I.esq + '<span>Cotas de ' + nomeMes(S.mes) + '</span></button>';
    var cab = '<header class="ct-det-cab" style="--cor:' + c.cor + '">' + volta + '<div class="ct-det-nome"><i></i><h4>' + esc(c.servico) + '</h4><span class="ct-prio-txt">prioridade ' + c.prioridade + '</span></div>' +
      (so ? '' : '<div class="ct-det-acoes"><button type="button" class="ct-b disc" data-a="editar" aria-label="Editar a cota de ' + esc(c.servico) + '">' + I.lapis + '<span>Editar</span></button><button type="button" class="ct-b disc perigo" data-a="remover" aria-label="Remover a cota de ' + esc(c.servico) + '">' + I.lixo + '<span>Remover</span></button></div>') + '</header>';
    var semMeta = k.disp === 0;
    var cal = '<section class="ct-cal-bloco" aria-label="Dias da cota de ' + esc(c.servico) + '"><header class="ct-cal-cab"><h5>Dias da cota</h5><span class="ct-metas' + (k.soma > k.disp ? ' passou' : k.soma === k.disp && k.soma ? ' fechou' : '') + '">Reservas: ' + k.soma + ' de ' + k.disp + (c.sobra ? ' (' + c.q + ' do mês + ' + c.sobra.q + ' de ' + c.sobra.de + ')' : '') + '</span>' +
      (so || semMeta ? '' : '<button type="button" class="ct-b sec peq" data-a="copiar-dias">' + I.copia + '<span>Copiar dias de ' + ant + '</span></button>') + '</header>' +
      (semMeta ? '<p class="ct-aviso">' + I.alerta + '<span>Esta cota tem 0 do mês e nenhuma sobra de ' + ant + ': não há o que reservar nos dias.</span></p>' :
        (k.comMeta || k.semCota ? '' : '<p class="ct-dica">Sem reservas, a cota vale para qualquer dia do mês. Toque num dia para reservar militares nele ou tirá-lo da cota.</p>') +
        '<div class="ct-cal-corpo' + (S.dia ? ' com-dia' : '') + '">' + calendario(S, c, k) + (S.dia ? painelDia(S, c, k) : '') + '</div>') +
      (S.situacao ? '<p class="ct-situacao" role="status">' + S.situacao + '</p>' : '') + '</section>';
    return '<section class="ct-det" aria-label="A cota de ' + esc(c.servico) + '">' + cab + '<div class="ct-det-resumo">' + regua(S, c, true) + dl + '</div>' + cal + '</section>';
  }

  function calendario(S, c, k) {
    var m = S.mes, n = diasNoMes(m), br = (semana(m, 1) + 6) % 7, cels = [], maior = 0;
    Object.keys(k.ds).forEach(function (d) { if (!k.ds[d].sem) maior = Math.max(maior, k.ds[d].m || 0); });
    for (var i = 0; i < br; i++) cels.push('<span class="ct-dia branco"></span>');
    for (var d = 1; d <= n; d++) {
      var x = k.ds[d], data = m + '-' + (d < 10 ? '0' : '') + d, f = FERIADOS[data], w = semana(m, d), fds = w === 0 || w === 6, mudou = S.rasc[c.id] && S.rasc[c.id][d];
      var meta = x && !x.sem && x.m > 0 ? x.m : 0, sem = x && x.sem;
      var rot = 'Dia ' + d + ', ' + SEM[w] + (f ? ', feriado: ' + f : '') + (sem ? ', sem cota' : meta ? ', reserva ' + meta : '');
      cels.push('<button type="button" class="ct-dia' + (fds ? ' fds' : '') + (f ? ' feriado' : '') + (meta ? ' meta' : '') + (sem ? ' sem' : '') + (S.dia === d ? ' esc' : '') + (mudou ? ' mudou' : '') + '" data-dia="' + d + '" aria-label="' + rot + '" aria-pressed="' + (S.dia === d) + '"' + (f ? ' title="' + f + '"' : '') + '>' +
        '<span class="n">' + d + '</span>' + (meta ? marcaDaMeta(meta, maior) : '') + '</button>');
    }
    var legenda = '<p class="ct-legenda" aria-hidden="true"><span>' + (MARCA === 'barra' ? '<span class="ct-marca barra"><i style="width:60%"></i></span>reserva do dia, do tamanho da maior do mês' : marcaDaMeta(3, 3) + (MARCA === 'pontos' ? 'reserva do dia, um ponto por militar' : 'reserva do dia, um traço por militar')) + '</span><span><i class="ct-leg-sem"></i>sem cota</span><span><i class="ct-leg-fds"></i>fim de semana</span><span><i class="ct-leg-fer"></i>feriado</span></p>';
    return '<div class="ct-cal" style="--cor:' + c.cor + '"><div class="ct-sem" aria-hidden="true"><span>seg</span><span>ter</span><span>qua</span><span>qui</span><span>sex</span><span>sáb</span><span>dom</span></div><div class="ct-grade">' + cels.join('') + '</div>' + legenda + '</div>';
  }

  function painelDia(S, c, k) {
    var d = S.dia, x = k.ds[d] || { m: 0, max: null, sem: false }, data = S.mes + '-' + (d < 10 ? '0' : '') + d, f = FERIADOS[data], so = S.travada;
    var falta = Math.max(0, k.disp - k.soma), gente = c.gente[d] || [];
    var tit = '<header><h6>' + SEM[semana(S.mes, d)].replace(/^./, function (l) { return l.toUpperCase(); }) + ', ' + d + ' de ' + nomeMes(S.mes) + '</h6><button type="button" class="ct-fecha" data-a="fecha-dia" aria-label="Fechar o dia">' + I.x + '</button></header>' +
      (f ? '<p class="ct-feriado">Feriado: ' + f + '</p>' : '') + (gente.length ? '<p class="ct-gente">Escalados neste dia: ' + gente.join(' e ') + '</p>' : '');
    if (so) return '<aside class="ct-painel" aria-label="O dia ' + d + '">' + tit + '<p class="ct-ler">' + (x.sem ? 'Sem cota neste dia.' : x.m ? 'Reserva ' + x.m + (x.max ? ', máximo ' + x.max : ', sem máximo') + '.' : 'Sem reserva: o dia aceita a cota.') + '</p></aside>';
    var dis = x.sem ? ' disabled' : '';
    return '<aside class="ct-painel' + (x.sem ? ' esta-sem' : '') + '" aria-label="O dia ' + d + '">' + tit +
      '<div class="ct-campo"><span class="ct-rot">Reserva do dia</span><div class="ct-passo"><button type="button" data-a="meta-" aria-label="Diminuir a reserva do dia ' + d + '"' + (dis || (x.m <= 0 ? ' disabled' : '')) + '>' + I.menos + '</button><output>' + (x.sem ? 0 : x.m) + '</output><button type="button" data-a="meta+" aria-label="Aumentar a reserva do dia ' + d + '"' + (dis || (falta <= 0 ? ' disabled' : '')) + '>' + I.mais + '</button></div></div>' +
      '<div class="ct-campo"><label class="ct-rot" for="ct-max-' + d + '">Máximo</label><input id="ct-max-' + d + '" type="number" min="1" placeholder="sem limite" value="' + (x.max || '') + '" data-a="max"' + (x.sem || !x.m ? ' disabled' : '') + '></div>' +
      (falta <= 0 && !x.sem ? '<p class="ct-nota-dia">As reservas já usam todo o disponível do mês.</p>' : '') +
      '<label class="ct-sem-cota"><input type="checkbox" data-a="sem"' + (x.sem ? ' checked' : '') + '><span><b>Sem cota neste dia</b><small>O dia some da Escala do mês e não recebe ninguém deste serviço.</small></span></label>' +
      (S.recusa === d ? '<p class="ct-recusa" role="alert">' + I.alerta + '<span>Estão escalados neste dia em ' + esc(c.servico) + ': ' + gente.join(' e ') + '. Tire-os antes de marcar sem cota.</span></p>' : '') + '</aside>';
  }

  // ---------- as janelas ----------
  function dialogo(S) {
    if (!S.dlg) return '';
    if (S.dlg.tipo === 'copiar') {
      var de = anterior(S.mes), linhas = S.dlg.linhas, sim = linhas.filter(function (l) { return l.vai && !l.fora; }).length;
      var corpo = !linhas.length ? '<p class="ct-dlg-vazio">' + porExtenso(de) + ' não tem cotas, ou todas já estão em ' + porExtenso(S.mes) + '.</p>' :
        '<ul class="ct-copia">' + linhas.map(function (l, i) {
          if (l.fora) return '<li class="fora"><span class="ct-ck"></span><span class="ct-c-nome"><i style="background:' + l.cor + '"></i>' + esc(l.servico) + '<small>Serviço desativado: reative em Turnos para copiar.</small></span><span class="ct-c-q">' + l.q + '</span></li>';
          return '<li' + (l.vai ? '' : ' class="tira"') + '><label class="ct-ck"><input type="checkbox" data-ck="' + i + '"' + (l.vai ? ' checked' : '') + ' aria-label="Copiar a cota de ' + esc(l.servico) + '"></label><span class="ct-c-nome"><i style="background:' + l.cor + '"></i>' + esc(l.servico) +
            (l.sobra ? '<small>+ ' + l.sobra + ' de sobra de ' + nomeMes(de) + '</small>' : '<small>prioridade ' + l.prioridade + '</small>') + '</span><input class="ct-c-q" type="number" min="0" value="' + l.q + '" data-q="' + i + '" aria-label="Quantidade de ' + esc(l.servico) + ' em ' + porExtenso(S.mes) + '"' + (l.vai ? '' : ' disabled') + '></li>';
        }).join('') + '</ul>';
      return '<div class="ct-veu"><div class="ct-dlg" role="dialog" aria-modal="true" aria-labelledby="ct-dlg-t"><header><h4 id="ct-dlg-t">Copiar cotas de ' + nomeMes(de) + ' para ' + nomeMes(S.mes) + '</h4><button type="button" class="ct-fecha" data-a="fecha-dlg" aria-label="Fechar">' + I.x + '</button></header>' +
        '<p class="ct-dlg-txt">Confira as quantidades de ' + nomeMes(S.mes) + '. Desmarque o que não deve entrar. Zero também vale: a cota fica só com a sobra.</p>' + corpo +
        '<footer><button type="button" class="ct-b disc" data-a="fecha-dlg">Cancelar</button><button type="button" class="ct-b pri" data-a="copiar-ok"' + (sim ? '' : ' disabled') + '>' + (sim ? 'Copiar ' + sim + (sim === 1 ? ' cota' : ' cotas') : 'Nada para copiar') + '</button></footer></div></div>';
    }
    if (S.dlg.tipo === 'trocar') return '<div class="ct-veu"><div class="ct-dlg peq" role="alertdialog" aria-modal="true" aria-labelledby="ct-dlg-t"><header><h4 id="ct-dlg-t">Descartar as mudanças?</h4></header><p class="ct-dlg-txt">Os dias de ' + esc(S.dlg.de) + ' têm mudanças que não foram salvas.</p><footer><button type="button" class="ct-b sec" data-a="fecha-dlg">Continuar editando</button><button type="button" class="ct-b perigo-cheio" data-a="trocar-ok">Descartar</button></footer></div></div>';
    if (S.dlg.tipo === 'aviso') return '<div class="ct-veu"><div class="ct-dlg peq" role="dialog" aria-modal="true" aria-labelledby="ct-dlg-t"><header><h4 id="ct-dlg-t">' + S.dlg.tit + '</h4><button type="button" class="ct-fecha" data-a="fecha-dlg" aria-label="Fechar">' + I.x + '</button></header><p class="ct-dlg-txt">' + S.dlg.txt + '</p><footer><button type="button" class="ct-b pri" data-a="fecha-dlg">Entendi</button></footer></div></div>';
    return '';
  }

  // ---------- as instâncias: a tela grande e as amostras ----------
  // a marca da meta na célula do dia (pedido do usuário, 22/12): o número do dia fica sempre no meio, e a meta vira uma marca embaixo dele, sem número
  var MARCA = 'tracos';
  function marcaDaMeta(meta, maior) {
    if (MARCA === 'barra') return '<span class="ct-marca barra" aria-hidden="true"><i style="width:' + Math.max(18, Math.round(meta / (maior || meta) * 100)) + '%"></i></span>';
    // até 8, um traço por militar; acima de 8, o número pequeno antes de quatro traços (pedido do usuário, 22/12)
    var tipo = MARCA === 'pontos' ? 'pontos' : 'tracos', muitos = meta > 8, n = muitos ? 4 : meta, html = muitos ? '<em>' + meta + '</em>' : '';
    for (var i = 0; i < n; i++) html += '<i></i>';
    return '<span class="ct-marca ' + tipo + (muitos ? ' muitos' : '') + '" aria-hidden="true">' + html + '</span>';
  }
  var INST = {};
  function novaInst(id, o) { var S = { id: id, dados: base(), mes: '2026-12', sel: 'def', dia: null, rasc: {}, vista: 'lista', dlg: null, toast: null, erro: false, travada: false, recusa: null, situacao: null, w: 1280 }; Object.keys(o || {}).forEach(function (k) { S[k] = o[k]; }); INST[id] = S; return S; }
  function desenha(S) {
    var el = $('[data-inst="' + S.id + '"]'); if (!el) return;
    el.className = 'ct-app' + (S.w < 760 ? ' estreita' : S.w < 1100 ? ' media' : '') + (S.semFolha ? ' sem-folha' : '');
    el.style.width = S.w + 'px';
    el.innerHTML = app(S);
    if (S.id === 'main') ajusta();
  }
  function ajusta() {
    var palco = $('[data-palco]'), m = $('[data-app]'), S = INST.main, e = Math.min(1, palco.clientWidth / S.w);
    m.style.transform = e < 1 ? 'scale(' + e + ')' : ''; palco.style.height = Math.ceil(m.offsetHeight * e) + 'px';
    $('[data-vp-saida]').textContent = S.w + ' px';
    $$('[data-vp-prontas] button').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.w === S.w)); });
    $('[data-leg]').textContent = (S.w < 760 ? 'Largura de celular: ' + (S.vista === 'det' ? 'a cota aberta, com "‹ Cotas" para voltar à lista.' : 'a lista; tocar numa cota abre a tela dela.') : S.w < 1100 ? 'Largura média: a lista estreita e a cota ao lado; o painel do dia desce para baixo do calendário.' : 'Largura de computador: a lista à esquerda e a cota à direita, com o painel do dia ao lado do calendário.') + (e < 1 ? ' Mostrada a ' + Math.round(e * 100) + '%.' : '');
  }

  // ---------- os toques ----------
  function inst(el) { var a = el.closest('[data-inst]'); return a && INST[a.dataset.inst]; }
  function rascunho(S, c) { return (S.rasc[c.id] = S.rasc[c.id] || {}); }
  function diaAtual(S, c) { var k = contas(S, c); var x = k.ds[S.dia] || { m: 0, max: null, sem: false }; return { m: x.m, max: x.max, sem: x.sem }; }
  function cotaSel(S) { return (S.dados[S.mes] || []).filter(function (c) { return c.id === S.sel; })[0]; }
  function poe(S, c, d, x) { var o = c.dias[d] || { m: 0, max: null, sem: false }; var r = rascunho(S, c); if (o.m === x.m && o.max === x.max && o.sem === x.sem) delete r[d]; else r[d] = x; }
  var temp = null;
  function avisa(S, t) { S.toast = t; clearTimeout(temp); temp = setTimeout(function () { S.toast = null; desenha(S); }, 2600); }
  function trocaPara(S, fazer) { if (mudancas(S)) { S.dlg = { tipo: 'trocar', de: cotaSel(S).servico, depois: fazer }; return; } fazer(); }

  document.addEventListener('click', function (ev) {
    var S = inst(ev.target); if (!S) return;
    var t = ev.target.closest('[data-cota],[data-dia],[data-a]'); if (!t) return;
    if (t.dataset.a === 'sem' || t.dataset.a === 'max') return;
    var c = cotaSel(S);
    if (t.dataset.cota) { var id = t.dataset.cota; trocaPara(S, function () { S.rasc = {}; S.sel = id; S.dia = null; S.vista = 'det'; S.recusa = null; S.situacao = null; }); return desenha(S); }
    if (t.dataset.dia) { var d = +t.dataset.dia; S.dia = S.dia === d ? null : d; S.recusa = null; return desenha(S); }
    var a = t.dataset.a, x;
    if (a === 'voltar') S.vista = 'lista';
    if (a === 'mes-ant' || a === 'mes-seg') { var para = a === 'mes-ant' ? anterior(S.mes) : seguinte(S.mes); trocaPara(S, function () { S.rasc = {}; S.mes = S.dados[para] ? para : S.mes; if (!S.dados[para]) avisa(S, 'Na prancha só há dezembro de 2026 e janeiro de 2027.'); S.dia = null; S.vista = 'lista'; S.sel = (S.dados[S.mes][0] || {}).id; S.situacao = null; }); }
    if (a === 'fecha-dia') { S.dia = null; S.recusa = null; }
    if (a === 'meta-' || a === 'meta+') { x = diaAtual(S, c); x.m = Math.max(0, x.m + (a === 'meta+' ? 1 : -1)); if (!x.m) x.max = null; poe(S, c, S.dia, x); }
    if (a === 'descartar') { S.rasc = {}; S.recusa = null; }
    if (a === 'salvar') { Object.keys(S.rasc).forEach(function (id) { var cc = S.dados[S.mes].filter(function (z) { return z.id === id; })[0]; Object.keys(S.rasc[id]).forEach(function (d) { var v = S.rasc[id][d]; if (!v.m && !v.sem) delete cc.dias[d]; else cc.dias[d] = v; }); }); S.rasc = {}; avisa(S, 'Dias de ' + c.servico + ' salvos.'); }
    if (a === 'copiar-dias') { S.situacao = 'Nenhum dia novo: os dias de ' + nomeMes(anterior(S.mes)) + ' já têm reserva aqui. Na tela de verdade, o botão copia as reservas e os dias sem cota de ' + nomeMes(anterior(S.mes)) + ', sem trocar os que já têm.'; }
    if (a === 'copiar') abreCopia(S);
    if (a === 'fecha-dlg') S.dlg = null;
    if (a === 'trocar-ok') { var f = S.dlg.depois; S.dlg = null; S.rasc = {}; f(); }
    if (a === 'copiar-ok') fazCopia(S);
    if (a === 'tentar') { S.erro = false; avisa(S, 'Cotas de ' + porExtenso(S.mes) + ' carregadas.'); }
    if (a === 'editar' || a === 'remover' || a === 'adicionar' || a === 'importar' || a === 'exportar') S.dlg = { tipo: 'aviso', tit: { editar: 'Editar a cota', remover: 'Remover a cota?', adicionar: 'Adicionar cota', importar: 'Importar planilha', exportar: 'Exportar as cotas' }[a], txt: 'Esta janela continua como a de hoje: ' + { editar: 'o serviço, a quantidade (agora a partir de 0), a prioridade e "Acumula para o mês seguinte".', remover: 'a confirmação antes de remover, com "Remover" em vermelho.', adicionar: 'o serviço, a quantidade (agora a partir de 0), a prioridade sugerida e "Acumula para o mês seguinte".', importar: 'a planilha das cotas, com a prévia antes de gravar.', exportar: 'a forma da linha, as cotas do mês e os campos, para a planilha do pagamento.' }[a] };
    desenha(S);
  });
  document.addEventListener('change', function (ev) {
    var S = inst(ev.target); if (!S) return; var t = ev.target, c = cotaSel(S), x;
    if (t.dataset.a === 'sem') {
      x = diaAtual(S, c);
      if (t.checked && (c.gente[S.dia] || []).length) { t.checked = false; S.recusa = S.dia; return desenha(S); }
      x.sem = t.checked; if (x.sem) { x.m = 0; x.max = null; } S.recusa = null; poe(S, c, S.dia, x); return desenha(S);
    }
    if (t.dataset.a === 'max') { x = diaAtual(S, c); x.max = t.value ? Math.max(x.m, +t.value) : null; poe(S, c, S.dia, x); return desenha(S); }
    if (t.dataset.ck) { S.dlg.linhas[+t.dataset.ck].vai = t.checked; return desenha(S); }
    if (t.dataset.q) { S.dlg.linhas[+t.dataset.q].q = Math.max(0, +t.value || 0); return desenha(S); }
  });
  function abreCopia(S) {
    var de = anterior(S.mes), ja = (S.dados[S.mes] || []).map(function (c) { return c.servico; });
    var origem = S.dados[de] || (de === '2026-11' ? dezembro().map(function (c) { var o = JSON.parse(JSON.stringify(c)); o.dist = o.q; return o; }) : []);
    var linhas = origem.filter(function (c) { return ja.indexOf(c.servico) < 0; }).map(function (c) { return { servico: c.servico, cor: c.cor, prioridade: c.prioridade, q: c.q, vai: true, sobra: c.acumula ? Math.max(0, c.q - c.dist) : 0, cop: c }; });
    if (linhas.length) linhas.push({ servico: DESATIVADA.servico, cor: DESATIVADA.cor, q: DESATIVADA.q, fora: true });
    S.dlg = { tipo: 'copiar', linhas: linhas };
  }
  function fazCopia(S) {
    var de = nomeMes(anterior(S.mes)), lst = S.dados[S.mes], n = 0;
    S.dlg.linhas.forEach(function (l) {
      if (!l.vai || l.fora) return; n++;
      lst.push({ id: l.cop.id + '-' + S.mes, servico: l.servico, cor: l.cor, prioridade: l.prioridade, q: l.q, dist: 0, sobra: l.sobra ? { q: l.sobra, de: de } : null, acumula: l.cop.acumula, dias: {}, gente: {} });
    });
    lst.sort(function (a, b) { return a.prioridade - b.prioridade; });
    S.dlg = null; S.sel = (lst[0] || {}).id; S.vista = 'lista'; avisa(S, n + (n === 1 ? ' cota copiada' : ' cotas copiadas') + ' de ' + de + '. 1 de serviço desativado ficou de fora.');
  }

  // ---------- a tela grande, com as escolhas e o deslizador ----------
  var M = novaInst('main');
  $('[data-app]').dataset.inst = 'main';
  function escolhas() {
    var g = [['mes', 'Mês', [['2026-12', 'Dezembro de 2026'], ['2027-01', 'Janeiro de 2027, vazio']]], ['sit', 'Situação', [['normal', 'Normal'], ['travada', 'Travada pelo 2º GB'], ['erro', 'Não carregou']]]];
    var sit = M.erro ? 'erro' : M.travada ? 'travada' : 'normal';
    $('[data-escolhas]').innerHTML = g.map(function (gr) { return '<div class="mf-grupo" role="radiogroup" aria-label="' + gr[1] + '"><span class="rot">' + gr[1] + '</span>' + gr[2].map(function (o) { var v = gr[0] === 'mes' ? M.mes : sit; return '<button type="button" role="radio" aria-checked="' + (v === o[0]) + '" data-e="' + gr[0] + ':' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'; }).join('') +
      '<div class="mf-grupo" role="radiogroup" aria-label="A marca da reserva"><span class="rot">A marca da reserva</span>' + [['tracos', 'Traços (a sua escolha)'], ['pontos', 'Pontos'], ['barra', 'Barra']].map(function (o) { return '<button type="button" role="radio" aria-checked="' + (MARCA === o[0]) + '" data-e="marca:' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div class="mf-grupo"><span class="rot">Os dados</span><button type="button" data-e="zera:1">Recomeçar do início</button></div>';
  }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-e]'); if (!t) return; var p = t.dataset.e.split(':');
    if (p[0] === 'mes') { M.mes = p[1]; M.rasc = {}; M.dia = null; M.vista = 'lista'; M.sel = (M.dados[M.mes][0] || {}).id; }
    if (p[0] === 'sit') { M.erro = p[1] === 'erro'; M.travada = p[1] === 'travada'; M.rasc = {}; }
    if (p[0] === 'marca') { MARCA = p[1]; Object.keys(INST).forEach(function (k) { if (k !== 'main') desenha(INST[k]); }); }
    if (p[0] === 'zera') { M.dados = base(); M.mes = '2026-12'; M.sel = 'def'; M.dia = null; M.rasc = {}; M.vista = 'lista'; M.erro = M.travada = false; }
    escolhas(); desenha(M);
  });
  $('[data-vp-prontas]').innerHTML = [[390, 'Celular'], [768, 'Tablet'], [1024, '1024'], [1280, '1280'], [1440, '1440']].map(function (x) { return '<button type="button" data-w="' + x[0] + '" aria-pressed="false">' + x[1] + '</button>'; }).join('');
  $('[data-vp]').addEventListener('input', function (e) { M.w = +e.target.value; desenha(M); });
  $('[data-vp-prontas]').addEventListener('click', function (e) { var b = e.target.closest('[data-w]'); if (!b) return; M.w = +b.dataset.w; $('[data-vp]').value = M.w; desenha(M); });
  window.addEventListener('resize', ajusta);

  // ---------- as amostras ----------
  function amostra(alvo, cap, o) {
    var id = 'a' + Object.keys(INST).length, S = novaInst(id, o);
    if (o && o.prepara) o.prepara(S);
    $(alvo).insertAdjacentHTML('beforeend', '<figure class="ct-amostra"><div class="ct-amostra-moldura"><div class="ct-app" data-inst="' + id + '"></div></div><figcaption>' + cap + '</figcaption></figure>');
    desenha(S);
  }
  // a régua: cinco casos, cada um numa linha da lista
  var R = function (c) { return { servico: c[0], cor: c[1], prioridade: c[2], q: c[3], dist: c[4], sobra: c[5] ? { q: c[5], de: 'novembro' } : null, acumula: false, dias: c[6] || {}, gente: {}, id: c[0] }; };
  var REGUAS = [
    [R(['JES', '#6E56A8', 1, 190, 190]), 'Só o total, toda escalada: o cheio vai até o fim, e a borda da régua fica na cor do serviço.'],
    [R(['Defensoria', '#8C4A7A', 3, 26, 18, 0, dias(DEF_DIAS, 2)]), 'Com dias: o fio de baixo são as reservas, 26 em 13 dias; o cheio, quem já foi escalado.'],
    [R(['Bioma', '#C08A1E', 4, 150, 62, 6]), 'Com sobra: o listrado do fim são os 6 de novembro, que entram no limite das reservas.'],
    [R(['Operação Verão', '#D9601A', 6, 0, 2, 6]), 'Quantidade 0 (item 260): a régua é só a sobra, e a lista mostra o selo "só a sobra".'],
    [R(['Diária da Praia', '#2B7BB9', 7, 0, 0, 0]), 'Quantidade 0 sem sobra: nada a reservar; a linha diz o motivo.']
  ];
  REGUAS.forEach(function (x) {
    $('[data-reguas]').insertAdjacentHTML('beforeend', '<figure class="ct-amostra regua"><div class="ct-amostra-moldura"><div class="ct-app pura"><ul class="ct-lista-solta"><li><div class="ct-item" style="--cor:' + x[0].cor + '"><span class="ct-prio">' + x[0].prioridade + '</span><span class="ct-nome"><i></i>' + x[0].servico + (x[0].q === 0 && x[0].sobra ? '<small class="ct-selo">só a sobra</small>' : '') + '</span>' + regua({ rasc: {} }, x[0]) + '</div></li></ul></div></div><figcaption>' + x[1] + '</figcaption></figure>');
  });
  // os dois "copiar"
  amostra('[data-copiar]', 'No alto da tela, em janeiro: "Copiar cotas de dezembro" abre a janela com o que vai entrar. A Operação Verão está com 0, e fica só com a sobra. A caixa tira a cota da cópia, e a de serviço desativado não entra.', { w: 620, mes: '2027-01', prepara: function (S) { abreCopia(S); S.dlg.linhas[5].q = 0; } });
  amostra('[data-copiar]', 'No calendário de uma cota: "Copiar dias de novembro" copia as reservas e os dias sem cota, na hora, sem trocar os dias que já têm reserva.', { w: 620, sel: 'cprh', vista: 'det', prepara: function (S) { S.w = 620; } });
  // o painel do dia: três estados
  amostra('[data-dias]', 'Um dia com reserva: o menos e o mais, o máximo e a caixa "Sem cota neste dia".', { w: 420, sel: 'def', vista: 'det', semFolha: true, dia: 18, prepara: function (S) { var c = cotaSel(S); poe(S, c, 18, { m: 0, max: null, sem: false }); S.rasc = {}; } });
  amostra('[data-dias]', 'Sem cota (item 263): a reserva e o máximo se desligam, e o dia aparece riscado no calendário.', { w: 420, sel: 'def', vista: 'det', semFolha: true, dia: 24, prepara: function (S) { poe(S, cotaSel(S), 24, { m: 0, max: null, sem: true }); } });
  amostra('[data-dias]', 'A recusa: com gente escalada no dia, a caixa não marca, e o painel diz quem está.', { w: 420, sel: 'def', vista: 'det', semFolha: true, dia: 3, recusa: 3 });
  // os outros estados
  amostra('[data-estados]', 'O mês sem cotas: as duas saídas, copiar do mês anterior ou começar do zero.', { w: 620, mes: '2027-01' });
  amostra('[data-estados]', 'A tela que não carregou: o que houve e "Tentar de novo". As cotas não se perdem.', { w: 620, erro: true });
  amostra('[data-estados]', 'Travada pelo 2º GB: tudo à vista, sem os botões de mudar; o painel do dia só mostra o que está gravado.', { w: 620, travada: true, sel: 'def', vista: 'det', dia: 9, semFolha: true });
  amostra('[data-estados]', 'A linha só da sobra: em janeiro, a Operação Verão com 0 do mês e os 6 de dezembro, depois da cópia.', { w: 620, mes: '2027-01', prepara: function (S) { abreCopia(S); S.dlg.linhas[5].q = 0; fazCopia(S); S.toast = null; S.sel = 'verao-2027-01'; S.vista = 'det'; } });

  escolhas(); desenha(M);
})();
