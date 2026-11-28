// A Grade com as permutas (Manual). window.Permutas.montar(raiz, op): op.nivel 'gestor' ou 'escalante'; op.modo liga o modo Permutas;
// op.abre = '12' ou '13' abre o painel daquela permuta; op.registrar abre a janela de registrar. Nomes e datas fictícios; dezembro de 2026.
(function () {
  'use strict';
  function ic(n) { return '<svg class="i" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  var COR = { pronto: 'var(--pronto)', jes: 'var(--jes)' };
  var SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var DIAS = []; for (var d = 1; d <= 14; d++) DIAS.push({ n: d, s: SEMANA[(d + 1) % 7] });   // 1/12/2026 é terça
  var GENTE = [
    { id: 'ramalho', p: '2º SGT', n: 'RAMALHO' }, { id: 'almeida', p: 'CB', n: 'ALMEIDA' }, { id: 'correia', p: 'SD', n: 'CORREIA' }, { id: 'tavares', p: 'CB', n: 'TAVARES' },
    { id: 'nunes', p: '3º SGT', n: 'NUNES' }, { id: 'braga', p: 'SD', n: 'BRAGA' }, { id: 'lima', p: 'CB', n: 'LIMA' }, { id: 'peixoto', p: 'SD', n: 'PEIXOTO' } ];
  var ALFA = ['ramalho', 'almeida', 'correia', 'tavares'], BRAVO = ['nunes', 'braga', 'lima', 'peixoto'];
  var AFASTADO = { peixoto: [10, 14] };

  function inicial() {
    var c = {};
    function pos(id, d, s, l) { (c[id + '|' + d] = c[id + '|' + d] || []).push({ s: s, l: l }); }
    ALFA.forEach(function (id) { [1, 5, 9, 13].forEach(function (d) { pos(id, d, 'pronto', 'A'); }); });
    BRAVO.forEach(function (id) { [3, 7, 11].forEach(function (d) { if (!(id === 'peixoto' && d === 11)) pos(id, d, 'pronto', 'B'); }); });
    pos('tavares', 12, 'jes', 'A');
    // a permuta 12/2026, já autorizada: SD CORREIA e SD BRAGA trocaram o dia 5 (A) e o dia 7 (B)
    c['correia|5'] = []; c['braga|7'] = [];
    c['correia|7'] = [{ s: 'pronto', l: 'B', perm: '12' }]; c['braga|5'] = [{ s: 'pronto', l: 'A', perm: '12' }];
    // a 13/2026, pendente: a Grade não muda; só o modo Permutas mostra
    c['tavares|9'][0].pend = '13'; c['lima|11'][0].pend = '13';
    return c;
  }
  var PERMUTAS = {
    '12': { sit: 'autorizada', a: ['correia', 5], b: ['braga', 7],
      linhas: [['SD CORREIA', 'sáb 5, 7h às 19h, Auxiliar da ABT', 'seg 7, 19h às 7h, Socorrista da APH'], ['SD BRAGA', 'seg 7, 19h às 7h, Socorrista da APH', 'sáb 5, 7h às 19h, Auxiliar da ABT']],
      motivo: 'Curso de capacitação no dia 7 (SD BRAGA).', registrou: 'CB ALMEIDA, 27/11 às 10h12', autorizou: '2º TEN MARQUES, 27/11 às 15h40',
      avisos: ['Funções diferentes: os dois trocam de função. Permitido em Regras do processo.'] },
    '13': { sit: 'pendente', a: ['tavares', 9], b: ['lima', 11],
      linhas: [['CB TAVARES', 'qua 9, 7h às 19h, Motorista da ABT', 'sex 11, 19h às 7h, Motorista da APH'], ['CB LIMA', 'sex 11, 19h às 7h, Motorista da APH', 'qua 9, 7h às 19h, Motorista da ABT']],
      motivo: 'Consulta médica marcada para o dia 9 (CB TAVARES).', registrou: 'CB ALMEIDA, 28/11 às 9h05', autorizou: '',
      avisos: ['CB TAVARES fica 48 horas seguidas de serviço, de sex 11 às 19h a dom 13 às 19h. Só aviso: não impede.', 'CB LIMA não tem a CNH C que a vaga de Motorista da ABT pede. Se você autorizar, ele entra no turno sem função.'] }
  };
  var SIT = { pendente: ['Aguardando o gestor', 'pend-e'], autorizada: ['Autorizada', 'aut-e'], recusada: ['Recusada', 'rec-e'], desfeita: ['Desfeita', 'rec-e'] };

  function montar(raiz, op) {
    op = op || {};
    var cel = inicial(), sit = { '12': 'autorizada', '13': 'pendente' };
    var est = { modo: !!op.modo, abre: op.abre || null, registrar: !!op.registrar, aviso: null };
    var gestor = op.nivel !== 'escalante';

    function quad(x, id, d) {
      var marca = x.perm && sit[x.perm] === 'autorizada' ? ' perm' : (x.pend && sit[x.pend] === 'pendente' ? ' pend' : '');
      var qual = x.perm || x.pend, par = qual && est.abre === qual && marca ? ' par' : '';
      var rot = x.l + (marca === ' perm' ? ', permuta ' + qual + '/2026' : marca === ' pend' ? ', permuta pendente ' + qual + '/2026' : '');
      if (est.modo && marca) return '<button type="button" class="pm-q' + marca + par + '" style="background:' + COR[x.s] + '" data-p="' + qual + '" aria-label="' + rot + ', abrir a permuta">' + x.l + '</button>';
      return '<span class="pm-q' + marca + par + '" style="background:' + COR[x.s] + '" title="' + rot + '">' + x.l + '</span>';
    }
    function tabela() {
      var h = '<table><thead><tr><th class="nome" scope="col">Militar</th>' + DIAS.map(function (d) { return '<th scope="col" class="' + (d.s === 'sáb' || d.s === 'dom' ? 'fds' : '') + '">' + d.n + '<small>' + d.s + '</small></th>'; }).join('') + '</tr></thead><tbody>';
      GENTE.forEach(function (g) {
        h += '<tr><th class="nome" scope="row"><small>' + g.p + '</small>' + g.n + '</th>';
        DIAS.forEach(function (d) {
          var a = AFASTADO[g.id], afast = a && d.n >= a[0] && d.n <= a[1];
          var xs = cel[g.id + '|' + d.n] || [];
          h += '<td class="' + (d.s === 'sáb' || d.s === 'dom' ? 'fds' : '') + '"><div class="pm-cel">' + (afast ? '<span class="afast" title="Férias: 10 a 14/12"></span>' : '') + xs.map(function (x) { return quad(x, g.id, d.n); }).join('') + '</div></td>';
        });
        h += '</tr>';
      });
      return h + '</tbody></table>';
    }
    function painel() {
      var p = PERMUTAS[est.abre], s = sit[est.abre], e = SIT[s];
      var acoes = '';
      if (s === 'pendente') acoes = gestor ? '<button type="button" class="botao principal" data-acao="autorizar">' + ic('ok') + 'Autorizar</button><button type="button" class="botao perigoso" data-acao="recusar">Recusar</button>' : '<p class="pm-dica-modo">O gestor da unidade autoriza ou recusa. Até lá, a Grade não muda.</p>';
      else if (s === 'autorizada') acoes = (gestor ? '<button type="button" class="botao secundario" data-acao="desfazer">Desfazer</button>' : '') + '<button type="button" class="botao secundario" data-acao="docx">' + ic('enviar') + 'Exportar .docx</button>' + (gestor ? '' : '<p class="pm-dica-modo" style="flex-basis:100%">Só o gestor desfaz uma permuta autorizada.</p>');
      else acoes = '<button type="button" class="botao secundario" data-acao="docx">' + ic('enviar') + 'Exportar .docx</button>';
      return '<aside class="pm-painel" aria-label="Permuta ' + est.abre + '/2026"><header><div><h4>Permuta nº ' + est.abre + '/2026</h4><p>Dezembro de 2026 · Pronto</p></div><span class="etiqueta ' + e[1] + '">' + e[0] + '</span><button type="button" class="botao discreto so-icone pm-fechar" data-fechar aria-label="Fechar o painel">' + ic('x') + '</button></header>' +
        '<ul class="pm-troca">' + p.linhas.map(function (l) { return '<li><b>' + l[0] + '</b><span>Deixa <em>' + l[1] + '</em></span><span>Assume <em>' + l[2] + '</em></span></li>'; }).join('') + '</ul>' +
        '<dl class="pm-fatos"><dt>Motivo</dt><dd>' + p.motivo + '</dd><dt>Registrou</dt><dd>' + p.registrou + '</dd>' + (s === 'autorizada' ? '<dt>Autorizou</dt><dd>' + p.autorizou + '</dd>' : '') + (s === 'desfeita' ? '<dt>Desfez</dt><dd>2º TEN MARQUES, agora</dd>' : '') + (s === 'recusada' ? '<dt>Recusou</dt><dd>2º TEN MARQUES, agora</dd>' : '') + '</dl>' +
        (p.avisos.length && s !== 'recusada' && s !== 'desfeita' ? '<ul class="pm-avisos">' + p.avisos.map(function (a) { return '<li>' + ic('alerta') + '<span>' + a + '</span></li>'; }).join('') + '</ul>' : '') +
        '<div class="pm-acoes">' + acoes + '</div></aside>';
    }
    function janela() {
      return '<div class="pm-veu" data-fundo><div class="pm-janela" role="dialog" aria-modal="true" aria-label="Registrar permuta">' +
        '<header><div><h4>Registrar permuta</h4><p>Dezembro de 2026. Os dois serviços trocam de dono.</p></div><button type="button" class="botao discreto so-icone" data-fechar aria-label="Fechar">' + ic('x') + '</button></header>' +
        '<div class="pm-lados">' +
          '<div class="pm-lado"><span>Primeiro militar</span><select class="pm-escolha" aria-label="Primeiro militar"><option>SD PEIXOTO</option></select><select class="pm-escolha" aria-label="Serviço que ele deixa"><option>Deixa: qui 3, 19h às 7h · Pronto B · Auxiliar da ABT</option></select></div>' +
          '<div class="pm-lado"><span>Segundo militar</span><select class="pm-escolha" aria-label="Segundo militar"><option>2º SGT RAMALHO</option></select><select class="pm-escolha" aria-label="Serviço que ele deixa"><option>Deixa: ter 1, 7h às 19h · Pronto A · Chefe da ABT</option></select></div></div>' +
        '<p class="pm-resumo">SD PEIXOTO assume <b>ter 1, 7h às 19h</b> (Chefe da ABT). 2º SGT RAMALHO assume <b>qui 3, 19h às 7h</b> (Auxiliar da ABT).</p>' +
        '<ul class="pm-confere" aria-label="Conferência"><li class="ok">' + ic('ok') + 'Mesmo mês, mesmo serviço (Pronto) e mesma duração (12 h).</li><li class="av">' + ic('alerta') + 'Funções diferentes (Chefe e Auxiliar). Permitido em Regras do processo; o gestor é avisado.</li><li class="ok">' + ic('ok') + 'Sem choque, sem afastamento, ninguém passa de 48 horas seguidas.</li></ul>' +
        '<label class="campo"><span>Motivo (obrigatório)</span><textarea placeholder="Ex.: consulta médica, curso, compromisso de família.">Compromisso de família no dia 3 (SD PEIXOTO).</textarea></label>' +
        '<div class="pe"><button type="button" class="botao discreto" data-fechar>Cancelar</button>' + (gestor ? '<button type="button" class="botao secundario" data-acao="registrar">Só registrar</button><button type="button" class="botao principal" data-acao="registrar-autorizar">' + ic('ok') + 'Registrar e autorizar</button>' : '<button type="button" class="botao principal" data-acao="registrar">Registrar e enviar ao gestor</button>') + '</div>' +
        '</div></div>';
    }
    function pendentes() { return Object.keys(sit).filter(function (k) { return sit[k] === 'pendente'; }).length; }
    function desenhar() {
      raiz.classList.toggle('modo', est.modo); raiz.classList.toggle('com-janela', est.registrar);
      raiz.innerHTML = '<header class="pm-cab"><h3>Grade geral</h3>' + (est.modo ? '<button type="button" class="botao principal" data-registrar>' + ic('mais') + 'Registrar permuta</button>' : '') + '</header>' +
        '<div class="pm-barra"><ul class="pm-leg" aria-label="Legenda"><li><span class="pm-q" style="background:var(--pronto)">A</span>Pronto</li><li><span class="pm-q" style="background:var(--jes)">A</span>JES</li><li><span class="pm-tr"></span>Afastado</li><li><span class="' + (raiz.dataset.marca === 'setas' ? 'set' : 'tri') + '"></span>Permuta</li>' + (est.modo ? '<li><span class="pend"></span>Permuta pendente</li>' : '') + '</ul>' +
        '<button type="button" class="botao secundario pm-modo" data-modo aria-pressed="' + est.modo + '">Permutas' + (pendentes() ? '<span class="n" aria-label="' + pendentes() + ' pendente">' + pendentes() + '</span>' : '') + '</button></div>' +
        (est.modo && !est.abre ? '<p class="pm-dica-modo" style="margin-top:8px">Modo Permutas: só as permutas ficam acesas; as pendentes, tracejadas. Clique numa para ver o par.</p>' : '') +
        '<div class="pm-corpo' + (est.abre ? ' com-painel' : '') + '"><div class="pm-tab" tabindex="0" role="region" aria-label="Grade geral, dezembro de 2026">' + tabela() + '</div>' + (est.abre ? painel() : '') + '</div>' +
        (est.aviso ? '<div class="pm-aviso" role="status"><p>' + est.aviso + '</p></div>' : '') +
        (est.registrar ? janela() : '');
    }
    function trocarPar(k) {   // autorizar: os dois serviços trocam de dono e ganham a marca
      var p = PERMUTAS[k], ka = p.a[0] + '|' + p.a[1], kb = p.b[0] + '|' + p.b[1], xa = cel[ka][0], xb = cel[kb][0];
      cel[ka] = []; cel[kb] = [];
      cel[p.a[0] + '|' + p.b[1]] = [{ s: xb.s, l: xb.l, perm: k }]; cel[p.b[0] + '|' + p.a[1]] = [{ s: xa.s, l: xa.l, perm: k }];
    }
    function voltarPar(k) {   // desfazer: cada serviço volta ao dono original
      var p = PERMUTAS[k], na = p.a[0] + '|' + p.b[1], nb = p.b[0] + '|' + p.a[1], xa = cel[nb][0], xb = cel[na][0];
      cel[na] = []; cel[nb] = [];
      cel[p.a[0] + '|' + p.a[1]] = [{ s: xa.s, l: xa.l }]; cel[p.b[0] + '|' + p.b[1]] = [{ s: xb.s, l: xb.l }];
    }
    raiz.addEventListener('click', function (e) {
      var t = e.target;
      if (est.registrar) {
        if (t.closest('[data-fechar]') || t.matches('[data-fundo]')) { est.registrar = false; return desenhar(); }
        var r = t.closest('[data-acao]');
        if (r) { est.registrar = false; est.aviso = r.dataset.acao === 'registrar-autorizar' ? 'Permuta nº 14/2026 registrada e autorizada. A Grade mudou nos dias 1 e 3 (exemplo do mockup).' : 'Permuta nº 14/2026 registrada. Aguarda o gestor; até lá, a Grade não muda.'; return desenhar(); }
        return;
      }
      if (t.closest('[data-modo]')) { est.modo = !est.modo; est.abre = null; est.aviso = null; return desenhar(); }
      if (t.closest('[data-registrar]')) { est.registrar = true; return desenhar(); }
      if (t.closest('[data-fechar]')) { est.abre = null; return desenhar(); }
      var q = t.closest('[data-p]'); if (q) { est.abre = q.dataset.p; est.aviso = null; return desenhar(); }
      var a = t.closest('[data-acao]'); if (!a || !est.abre) return;
      var k = est.abre, x = a.dataset.acao;
      if (x === 'autorizar') { trocarPar(k); sit[k] = 'autorizada'; PERMUTAS[k].autorizou = '2º TEN MARQUES, agora'; est.aviso = 'Permuta nº ' + k + '/2026 autorizada. Os dois serviços trocaram de dono na Grade.'; }
      else if (x === 'recusar') { sit[k] = 'recusada'; delete cel[PERMUTAS[k].a.join('|')][0].pend; delete cel[PERMUTAS[k].b.join('|')][0].pend; est.aviso = 'Permuta nº ' + k + '/2026 recusada. A Grade continua como estava.'; }
      else if (x === 'desfazer') { voltarPar(k); sit[k] = 'desfeita'; est.aviso = 'Permuta nº ' + k + '/2026 desfeita. Os dois serviços voltaram aos donos; o registro e o documento ficam guardados.'; }
      else if (x === 'docx') est.aviso = 'Baixado: permuta-' + k + '-2026.docx (exemplo do mockup).';
      desenhar();
    });
    raiz.addEventListener('keydown', function (e) { if (e.key === 'Escape' && (est.registrar || est.abre)) { est.registrar = false; est.abre = null; desenhar(); } });
    desenhar();
    return { desenhar: desenhar };
  }
  window.Permutas = { montar: montar };
})();
