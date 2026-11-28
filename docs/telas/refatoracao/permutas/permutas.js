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
  var VOLUNT_JES = { ramalho: 1, almeida: 1, tavares: 1, nunes: 1, lima: 1 };   // quem tem o cadastro de voluntário JES (exemplo)
  var VAGAS_LIVRES = ['Auxiliar da ABT', 'Socorrista da APH', 'Despachante do Apoio'];   // as vagas livres do dia em que ele cabe (exemplo)
  var TURNO_TXT = { A: '7h às 19h', B: '19h às 7h' };
  var PJES_ANTES_DO_PRONTO = false;   // parâmetro novo em Regras do processo: "Permitir PJES antes do Pronto ou do Saldo?" (hoje: não)

  function inicial() {
    var c = {};
    function pos(id, d, s, l) { (c[id + '|' + d] = c[id + '|' + d] || []).push({ s: s, l: l }); }
    ALFA.forEach(function (id) { [1, 5, 9, 13].forEach(function (d) { pos(id, d, 'pronto', 'A'); }); });
    BRAVO.forEach(function (id) { [3, 7, 11].forEach(function (d) { if (!(id === 'peixoto' && d === 11)) pos(id, d, 'pronto', 'B'); }); });
    pos('tavares', 12, 'jes', 'A');
    pos('ramalho', 9, 'jes', 'B');   // acumula: Pronto A e JES B no mesmo dia (para o "Remover" perguntar)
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
      avisos: ['CB LIMA não tem a CNH C que a vaga de Motorista da ABT pede. Se você autorizar, ele entra no turno sem função.'] }
  };
  var SIT = { pendente: ['Aguardando aprovação', 'pend-e'], autorizada: ['Autorizada', 'aut-e'], recusada: ['Recusada', 'rec-e'], desfeita: ['Desfeita', 'rec-e'] };

  function montar(raiz, op) {
    op = op || {};
    var cel = inicial(), sit = { '12': 'autorizada', '13': 'pendente' };
    var est = { modo: !!op.modo, abre: op.abre || null, registrar: !!op.registrar, aviso: null };
    var gestor = op.nivel !== 'escalante';

    function quad(x, id, d) {
      var marca = x.perm && sit[x.perm] === 'autorizada' ? ' perm' : (x.pend && sit[x.pend] === 'pendente' ? ' pend' : '');
      var qual = x.perm || x.pend, par = qual && est.abre === qual && marca ? ' par' : '';
      var rot = (x.s === 'jes' ? 'JES ' : 'Pronto ') + x.l + (marca === ' perm' ? ', permuta ' + qual + '/2026' : marca === ' pend' ? ', permuta pendente ' + qual + '/2026' : '');
      var lote = x.lote ? ' lote' : '';
      if (est.modo && marca) return '<button type="button" class="pm-q' + marca + par + '" style="background:' + COR[x.s] + '" data-p="' + qual + '" aria-label="' + rot + ', abrir a permuta">' + x.l + '</button>';
      // no lote "Remover", acende o serviço e o turno escolhidos: clicar tira
      if (est.lote && est.lote.acao === 'remover' && (est.lote.qualquer || (x.s === est.lote.serv && x.l === est.lote.turno)))
        return '<button type="button" class="pm-q alvo' + marca + lote + '" style="background:' + COR[x.s] + '" data-r="' + id + '|' + d + '" aria-label="Remover ' + nomeDe(id) + ' de ' + rot + ' no dia ' + d + '">' + x.l + '</button>';
      return '<span class="pm-q' + marca + par + lote + '" style="background:' + COR[x.s] + '" title="' + rot + '">' + x.l + '</span>';
    }
    function nomeDe(id) { var g = GENTE.filter(function (x) { return x.id === id; })[0]; return g.p + ' ' + g.n; }
    /** No lote "Escalar": o motivo de a célula travar, ou '' se dá para escalar ali. */
    /** A regra em análise (parâmetro "Permitir PJES antes do Pronto ou do Saldo?", hoje Não): quem tira um serviço do tipo PJES (JES é uma espécie)
        não pode emendar com um Pronto ou Saldo. O inverso (Pronto e depois PJES) é permitido. Aqui: escalar um Pronto no turno A trava quando o PJES
        da noite anterior termina às 7h; no turno B, quando o PJES do mesmo dia termina às 19h. Devolve 'anterior', 'mesmo' ou ''. */
    function emenda(id, d) {
      if (est.lote.serv !== 'pronto' || PJES_ANTES_DO_PRONTO) return '';
      var temJes = function (dia, turno) { return (cel[id + '|' + dia] || []).some(function (x) { return x.s === 'jes' && x.l === turno; }); };
      if (est.lote.turno === 'A') return temJes(d - 1, 'B') ? 'anterior' : '';
      return temJes(d, 'A') ? 'mesmo' : '';
    }
    function trava(id, d) {
      var L = est.lote, a = AFASTADO[id], xs = cel[id + '|' + d] || [];
      if (a && d >= a[0] && d <= a[1]) return 'afastado (férias, 10 a 14/12)';
      if (xs.some(function (x) { return x.l === L.turno; })) return 'já está de serviço neste horário';
      var em = emenda(id, d);
      if (em === 'anterior') return 'emenda: sai às 7h do JES da noite do dia ' + (d - 1) + ' e entraria às 7h no Pronto. PJES antes do Pronto não é permitido em Regras do processo';
      if (em === 'mesmo') return 'emenda: sai às 19h do JES deste dia e entraria às 19h no Pronto. PJES antes do Pronto não é permitido em Regras do processo';
      if (L.serv === 'jes' && !VOLUNT_JES[id]) return 'não tem o cadastro de voluntário JES';
      if (L.serv === 'jes' && L.cota - feitos('escalou') <= 0) return 'a cota de JES de dezembro acabou';
      return '';
    }
    function tabela() {
      var h = '<table><thead><tr><th class="nome" scope="col">Militar</th>' + DIAS.map(function (d) { return '<th scope="col" class="' + (d.s === 'sáb' || d.s === 'dom' ? 'fds' : '') + '">' + d.n + '<small>' + d.s + '</small></th>'; }).join('') + '</tr></thead><tbody>';
      GENTE.forEach(function (g) {
        h += '<tr><th class="nome" scope="row"><small>' + g.p + '</small>' + g.n + '</th>';
        DIAS.forEach(function (d) {
          var a = AFASTADO[g.id], afast = a && d.n >= a[0] && d.n <= a[1];
          var xs = cel[g.id + '|' + d.n] || [], extra = '', cls = d.s === 'sáb' || d.s === 'dom' ? 'fds' : '', at = '';
          if (est.lote && est.lote.acao === 'escalar') {
            var m = trava(g.id, d.n);
            if (m) { var em2 = m.indexOf('emenda') === 0 ? emenda(g.id, d.n) : ''; cls += ' trav' + (em2 === 'anterior' ? ' em-fim' : em2 === 'mesmo' ? ' em-so' : ''); at = ' title="' + nomeDe(g.id) + ', dia ' + d.n + ': ' + m + '" data-mot="' + nomeDe(g.id) + ', dia ' + d.n + ': ' + m + '"'; }
            else extra = '<button type="button" class="pm-enc" data-l="' + g.id + '|' + d.n + '" aria-label="Escalar ' + nomeDe(g.id) + ' no dia ' + d.n + '">' + ic('mais') + '</button>';
            if (d.n < 14 && trava(g.id, d.n + 1).indexOf('emenda: sai às 7h') === 0) cls += ' em-ini';
          } else if (est.lote && !est.lote.qualquer) { if (!xs.some(function (x) { return x.s === est.lote.serv && x.l === est.lote.turno; })) cls += ' apaga'; }
          h += '<td class="' + cls.trim() + '"' + at + ' data-k="' + g.id + '|' + d.n + '"><div class="pm-cel">' + (afast ? '<span class="afast" title="Férias: 10 a 14/12"></span>' : '') + xs.map(function (x) { return quad(x, g.id, d.n); }).join('') + extra + '</div></td>';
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
        '<ul class="pm-confere" aria-label="Conferência"><li class="ok">' + ic('ok') + 'Mesmo mês, mesmo serviço (Pronto) e mesma duração (12 h).</li><li class="av">' + ic('alerta') + 'Funções diferentes (Chefe e Auxiliar). Permitido em Regras do processo; o gestor é avisado.</li><li class="ok">' + ic('ok') + 'Sem choque e sem afastamento.</li></ul>' +
        '<label class="campo"><span>Motivo (obrigatório)</span><textarea placeholder="Ex.: consulta médica, curso, compromisso de família.">Compromisso de família no dia 3 (SD PEIXOTO).</textarea></label>' +
        '<div class="pe"><button type="button" class="botao discreto" data-fechar>Cancelar</button>' + (gestor ? '<button type="button" class="botao secundario" data-acao="registrar">Só registrar</button><button type="button" class="botao principal" data-acao="registrar-autorizar">' + ic('ok') + 'Registrar e autorizar</button>' : '<button type="button" class="botao principal" data-acao="registrar">Registrar e enviar ao gestor</button>') + '</div>' +
        '</div></div>';
    }
    function pendentes() { return Object.keys(sit).filter(function (k) { return sit[k] === 'pendente'; }).length; }
    /* ---- o lote: a faixa no alto da Grade, entre a legenda e a tabela ----
       Sem rótulo em cima dos campos (pedido do usuário, 28/11): cada caixa diz o que é ("Serviço: JES"). */
    function feitos(tipo) { return est.lote.log.filter(function (e) { return !e.desfeito && (!tipo || e.tipo === tipo); }).length; }
    function faixaDoLote() {
      var L = est.lote, esc = L.acao === 'escalar', n = feitos(), resta = L.cota - feitos('escalou');
      var conta = n ? n + (esc ? (n === 1 ? ' escalado' : ' escalados') : (n === 1 ? ' removido' : ' removidos')) + ' neste lote' : (esc ? 'Clique nas células para escalar' : L.qualquer ? 'Clique em qualquer serviço para tirar' : 'Clique num serviço aceso para tirar');
      var cota = esc && L.serv === 'jes' ? (resta > 0 ? '. Cota de JES em dezembro: restam ' + resta : '. A cota de JES de dezembro acabou: as células travaram') : '';
      var sel = function (campo, ops, rot) { return '<select class="pm-escolha" data-campo="' + campo + '" aria-label="' + rot + '"' + (!esc && L.qualquer && campo !== 'vaga' ? ' disabled' : '') + '>' + ops.map(function (o) { return '<option value="' + o[0] + '"' + (L[campo] === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; };
      return '<section class="pm-lote" aria-label="Escalar e remover em lote">' +
        '<div class="linha"><span class="pm-seg" role="group" aria-label="O que fazer"><button type="button" data-acao-lote="escalar" aria-pressed="' + esc + '">Escalar</button><button type="button" data-acao-lote="remover" aria-pressed="' + !esc + '">Remover</button></span>' +
          sel('serv', [['jes', 'Serviço: JES'], ['pronto', 'Serviço: Pronto']], 'Serviço') + sel('turno', [['A', 'Turno A, 7h às 19h'], ['B', 'Turno B, 19h às 7h']], 'Turno') +
          (esc ? sel('vaga', [['sem', 'Vaga: sem função'], ['cada', 'Vaga: escolher a cada clique']], 'Vaga') : '<label class="marcar pm-qualquer"><input type="checkbox" data-qualquer' + (L.qualquer ? ' checked' : '') + '><span>Qualquer serviço</span></label>') +
          '<span class="fim"><button type="button" class="botao secundario" data-historico aria-pressed="' + !!L.verLog + '"' + (L.log.length ? '' : ' disabled') + '>Desfazer' + (n ? ' <span class="n">' + n + '</span>' : '') + '</button><button type="button" class="botao principal" data-concluir>Concluir</button></span></div>' +
        '<p class="estado" role="status">' + conta + cota + '.' + (L.motivo ? ' <b>' + L.motivo + '.</b>' : '') + '</p></section>';
    }
    /* o menu de plaquinhas: sem título nem "Cancelar" (clicar fora fecha); uma plaquinha por função, como num menu de jogo */
    function menuDoLote() {
      var M = est.lote.menu, id = M.k.split('|')[0], d = M.k.split('|')[1], NOME = { pronto: 'Pronto', jes: 'JES' };
      var placas = M.tipo === 'vaga'
        ? ['Sem função'].concat(VAGAS_LIVRES).map(function (v, i) { return '<button type="button" class="pm-plaquinha' + (i === 0 ? ' sem' : '') + '" data-vaga="' + v + '">' + v + '</button>'; })
        : (cel[M.k] || []).map(function (x, i) { return '<button type="button" class="pm-plaquinha" data-tira="' + i + '" style="--servico:' + COR[x.s] + '">' + NOME[x.s] + ' ' + x.l + '</button>'; }).concat(['<button type="button" class="pm-plaquinha dois" data-tira="todos">Os dois</button>']);
      var rot = M.tipo === 'vaga' ? 'Vaga de ' + nomeDe(id) + ' no dia ' + d : 'Qual serviço tirar de ' + nomeDe(id) + ' no dia ' + d;
      return '<div class="pm-menu" role="menu" aria-label="' + rot + '" data-menu>' + placas.join('') + '</div>';
    }
    function posicionarMenu() {
      var m = raiz.querySelector('[data-menu]'); if (!m) return;
      var td = raiz.querySelector('[data-k="' + est.lote.menu.k + '"]'), a = td.getBoundingClientRect(), b = raiz.getBoundingClientRect();
      var x = a.right - b.left + 4, y = a.top - b.top + a.height / 2 - m.offsetHeight / 2;
      if (x + m.offsetWidth > raiz.clientWidth - 8) { x = Math.max(8, a.left - b.left - m.offsetWidth - 4); m.classList.add('a-esquerda'); }
      y = Math.max(8, Math.min(y, raiz.clientHeight - m.offsetHeight - 8));
      m.style.left = x + 'px'; m.style.top = y + 'px';
      var primeiro = m.querySelector('button'); if (primeiro) primeiro.focus();
    }
    /* o histórico do lote, à direita: cada clique com o seu "Desfazer", e "Desfazer tudo" (pedido do usuário, 28/11) */
    function historico() {
      var L = est.lote, vivos = feitos();
      return '<aside class="pm-painel pm-log" aria-label="Feito neste lote"><header><div><h4>Feito neste lote</h4><p>' + (vivos ? vivos + (vivos === 1 ? ' ação' : ' ações') + '; a mais nova em cima' : 'Tudo desfeito') + '</p></div><button type="button" class="botao discreto so-icone pm-fechar" data-fecha-log aria-label="Fechar o histórico">' + ic('x') + '</button></header>' +
        '<ol class="pm-log-lista">' + L.log.slice().reverse().map(function (e) {
          return '<li class="' + (e.desfeito ? 'desfeito' : '') + '"><span><b>' + (e.tipo === 'escalou' ? 'Escalou' : 'Tirou') + '</b> ' + e.texto + '</span>' + (e.desfeito ? '<small>desfeito</small>' : '<button type="button" class="botao discreto" data-desfaz="' + e.id + '">Desfazer</button>') + '</li>'; }).join('') + '</ol>' +
        '<div class="pm-acoes"><button type="button" class="botao secundario" data-desfaz-tudo' + (vivos ? '' : ' disabled') + '>Desfazer tudo</button></div></aside>';
    }
    function janelaQualquer() {
      return '<div class="pm-veu" data-fundo-q><div class="pm-janela curta" role="alertdialog" aria-modal="true" aria-labelledby="q-' + (raiz.dataset.n || '') + '"><header><div><h4 id="q-' + (raiz.dataset.n || '') + '">Remover qualquer serviço?</h4></div></header>' +
        '<p class="texto">Neste modo, cada clique tira <b>o serviço que estiver na célula</b>, seja qual for: Pronto, JES, diária ou outro, de qualquer turno. Um clique errado tira alguém de um serviço que você não escolheu, e a escala muda na hora.</p>' +
        '<p class="texto">Dá para voltar cada clique em "Desfazer", enquanto o lote estiver aberto.</p>' +
        '<div class="pe"><button type="button" class="botao discreto" data-q="nao">Cancelar</button><button type="button" class="botao perigoso cheio" data-q="sim">Ligar mesmo assim</button></div></div></div>';
    }
    function desenhar() {
      raiz.classList.toggle('modo', est.modo); raiz.classList.toggle('com-janela', est.registrar || !!(est.lote && est.lote.perguntaQ)); raiz.classList.toggle('lote', !!est.lote);
      var logAberto = est.lote && est.lote.verLog;
      raiz.innerHTML = '<header class="pm-cab"><h3>Grade geral</h3>' + (est.modo ? '<button type="button" class="botao principal" data-registrar>' + ic('mais') + 'Registrar permuta</button>' : '') + '</header>' +
        '<div class="pm-barra"><ul class="pm-leg" aria-label="Legenda"><li><span class="pm-q" style="background:var(--pronto)">A</span>Pronto</li><li><span class="pm-q" style="background:var(--jes)">A</span>JES</li><li><span class="pm-tr"></span>Afastado</li><li><span class="' + (raiz.dataset.marca === 'triangulo' ? 'tri' : 'set') + '"></span>Permuta</li>' + (est.modo ? '<li><span class="pend"></span>Permuta pendente</li>' : '') + (est.lote ? '<li><span class="leg-lote"></span>Feito neste lote</li><li><span class="leg-trav"></span>Travada</li>' + (est.lote.acao === 'escalar' && est.lote.serv === 'pronto' ? '<li><span class="leg-emenda"></span>PJES antes do Pronto</li>' : '') : '') + '</ul>' +
        '<span class="pm-botoes"><button type="button" class="botao secundario pm-modo" data-liga-lote aria-pressed="' + !!est.lote + '">Em lote</button>' +
        '<button type="button" class="botao secundario pm-modo" data-modo aria-pressed="' + est.modo + '">Permutas' + (pendentes() ? '<span class="n" aria-label="' + pendentes() + ' pendente">' + pendentes() + '</span>' : '') + '</button></span></div>' +
        (est.lote ? faixaDoLote() : '') +
        (est.modo && !est.abre ? '<p class="pm-dica-modo" style="margin-top:8px">Modo Permutas: só as permutas ficam acesas; as pendentes, tracejadas. Clique numa para ver o par.</p>' : '') +
        '<div class="pm-corpo' + (est.abre || logAberto ? ' com-painel' : '') + '"><div class="pm-tab" tabindex="0" role="region" aria-label="Grade geral, dezembro de 2026">' + tabela() + '</div>' + (est.abre ? painel() : logAberto ? historico() : '') + '</div>' +
        (est.aviso ? '<div class="pm-aviso" role="status"><p>' + est.aviso + '</p></div>' : '') +
        (est.lote && est.lote.menu ? menuDoLote() : '') +
        (est.registrar ? janela() : '') + (est.lote && est.lote.perguntaQ ? janelaQualquer() : '');
      if (est.lote && est.lote.menu) posicionarMenu();
    }
    var seq = 0;
    function escalar(k, vaga) {
      var L = est.lote, item = { s: L.serv, l: L.turno, lote: true }, id = k.split('|')[0], d = k.split('|')[1];
      (cel[k] = cel[k] || []).push(item); L.menu = null; L.motivo = ''; est.aviso = null;
      L.log.push({ id: ++seq, tipo: 'escalou', k: k, itens: [item], texto: nomeDe(id) + ', dia ' + d + ', ' + (L.serv === 'jes' ? 'JES ' : 'Pronto ') + L.turno + (vaga && vaga !== 'Sem função' ? ', ' + vaga : ', sem função') });
    }
    function remover(k, quais) {   // quais: índices dos serviços da célula a tirar; sem ele, o serviço e o turno escolhidos
      var L = est.lote, xs = cel[k] || [], id = k.split('|')[0], d = k.split('|')[1], NOME = { pronto: 'Pronto', jes: 'JES' };
      var sai = quais ? xs.filter(function (x, i) { return quais.indexOf(i) >= 0; }) : xs.filter(function (x) { return x.s === L.serv && x.l === L.turno; });
      cel[k] = xs.filter(function (x) { return sai.indexOf(x) < 0; }); L.menu = null;
      L.log.push({ id: ++seq, tipo: 'removeu', k: k, itens: sai, texto: nomeDe(id) + ', dia ' + d + ', ' + sai.map(function (x) { return NOME[x.s] + ' ' + x.l; }).join(' e ') });
    }
    function desfazer(e) {
      if (e.desfeito) return;
      if (e.tipo === 'escalou') cel[e.k] = (cel[e.k] || []).filter(function (x) { return e.itens.indexOf(x) < 0; });
      else cel[e.k] = (cel[e.k] || []).concat(e.itens);
      e.desfeito = true;
    }
    raiz.addEventListener('click', function (e) {
      var t = e.target;
      if (est.registrar) {
        if (t.closest('[data-fechar]') || t.matches('[data-fundo]')) { est.registrar = false; return desenhar(); }
        var r = t.closest('[data-acao]');
        if (r) { est.registrar = false; est.aviso = r.dataset.acao === 'registrar-autorizar' ? 'Permuta nº 14/2026 registrada e autorizada. A Grade mudou nos dias 1 e 3 (exemplo do mockup).' : 'Permuta nº 14/2026 registrada. Aguarda o gestor; até lá, a Grade não muda.'; return desenhar(); }
        return;
      }
      // o lote e o modo Permutas desligam um ao outro (decisão do usuário, 28/11)
      if (t.closest('[data-liga-lote]')) { est.lote = est.lote ? null : novoLote(); est.modo = false; est.abre = null; est.aviso = null; return desenhar(); }
      if (t.closest('[data-modo]')) { est.modo = !est.modo; est.lote = null; est.abre = null; est.aviso = null; return desenhar(); }
      if (est.lote) {
        var L = est.lote;
        if (L.perguntaQ) { var q = t.closest('[data-q]'); if (q) { L.qualquer = q.dataset.q === 'sim'; L.perguntaQ = false; return desenhar(); } return; }
        if (L.menu) {
          var v = t.closest('[data-vaga]'); if (v) { escalar(L.menu.k, v.dataset.vaga); return desenhar(); }
          var tr = t.closest('[data-tira]');
          if (tr) { var xs = cel[L.menu.k] || []; remover(L.menu.k, tr.dataset.tira === 'todos' ? xs.map(function (x, i) { return i; }) : [+tr.dataset.tira]); return desenhar(); }
          if (!t.closest('[data-menu]')) { L.menu = null; return desenhar(); }   // clicar fora fecha
          return;
        }
        var al = t.closest('[data-acao-lote]'); if (al) { L.acao = al.dataset.acaoLote; L.motivo = ''; return desenhar(); }
        if (t.closest('[data-historico]')) { L.verLog = !L.verLog; return desenhar(); }
        if (t.closest('[data-fecha-log]')) { L.verLog = false; return desenhar(); }
        var df = t.closest('[data-desfaz]'); if (df) { desfazer(L.log.filter(function (e) { return e.id === +df.dataset.desfaz; })[0]); return desenhar(); }
        if (t.closest('[data-desfaz-tudo]')) { L.log.forEach(desfazer); return desenhar(); }
        if (t.closest('[data-concluir]')) {
          var n = feitos(), acao = L.acao; for (var c in cel) cel[c].forEach(function (x) { delete x.lote; });
          est.lote = null; est.aviso = 'Lote concluído: ' + n + (acao === 'escalar' ? (n === 1 ? ' escalado.' : ' escalados.') : (n === 1 ? ' removido.' : ' removidos.')); return desenhar();
        }
        var en = t.closest('[data-l]');
        if (en) { if (L.vaga === 'cada') { L.menu = { k: en.dataset.l, tipo: 'vaga' }; return desenhar(); } escalar(en.dataset.l, 'Sem função'); return desenhar(); }
        var rm = t.closest('[data-r]');
        if (rm) {
          var k2 = rm.dataset.r, todos = cel[k2] || [], alvo = L.qualquer ? todos : todos.filter(function (x) { return x.s === L.serv && x.l === L.turno; });
          if (todos.length > 1) { L.menu = { k: k2, tipo: 'acumula' }; return desenhar(); }   // com mais de um serviço no dia, pergunta qual
          remover(k2, alvo.map(function (x) { return todos.indexOf(x); })); return desenhar();
        }
        var tv = t.closest('td.trav'); if (tv) { L.motivo = 'Travada: ' + tv.dataset.mot; return desenhar(); }   // no toque, o motivo aparece na faixa
        return;
      }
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
    raiz.addEventListener('change', function (e) {
      if (e.target.hasAttribute('data-qualquer') && est.lote) { if (e.target.checked) { est.lote.perguntaQ = true; } else est.lote.qualquer = false; return desenhar(); }
      var c = e.target.dataset.campo; if (!c || !est.lote) return;
      est.lote[c] = e.target.value; est.lote.menu = null; est.lote.motivo = ''; desenhar();
    });
    raiz.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (est.lote && est.lote.menu) { est.lote.menu = null; return desenhar(); }
      if (est.lote && est.lote.perguntaQ) { est.lote.perguntaQ = false; return desenhar(); }
      if (est.registrar || est.abre) { est.registrar = false; est.abre = null; desenhar(); }
    });
    function novoLote() { return { acao: 'escalar', serv: 'jes', turno: 'A', vaga: 'sem', cota: 3, log: [], menu: null, motivo: '', qualquer: false, verLog: false, perguntaQ: false }; }
    if (op.lote) {
      est.lote = novoLote();
      if (op.lote === 'remover') { est.lote.acao = 'remover'; est.lote.serv = 'pronto'; }
      if (op.lote === 'cada') est.lote.vaga = 'cada';
      if (op.lote === 'feito' || op.lote === 'historico') { escalar('ramalho|3', 'Sem função'); escalar('almeida|7', 'Sem função'); }
      if (op.lote === 'historico') { escalar('tavares|2', 'Socorrista da APH'); est.lote.log[0].desfeito = false; est.lote.verLog = true; }
      if (op.lote === 'emenda') { est.lote.serv = 'pronto'; est.lote.turno = 'A'; }
      if (op.lote === 'qualquer') { est.lote.acao = 'remover'; est.lote.serv = 'pronto'; est.lote.perguntaQ = true; }
      if (op.lote === 'cada') est.lote.menu = { k: 'nunes|5', tipo: 'vaga' };
      if (op.lote === 'acumula') { est.lote.acao = 'remover'; est.lote.serv = 'pronto'; est.lote.menu = { k: 'ramalho|9', tipo: 'acumula' }; }
    }
    desenhar();
    return { desenhar: desenhar };
  }
  window.Permutas = { montar: montar };
})();
