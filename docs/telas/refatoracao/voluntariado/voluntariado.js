// Refatoração do voluntariado (item 197, 13/12/2026). Nomes e matrículas são inventados; "hoje" é 13/12/2026.
// Peças: o calendário (computador e celular), os horários de perto, "Ver o voluntariado de", as correções, o lembrete da tela inicial e o que sai das Configurações da escala.
(function () {
  'use strict';
  var ic = function (d, extra) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"' + (extra || '') + '>' + d + '</svg>'; };
  var I = {
    busca: ic('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
    relogio: ic('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    cadeado: ic('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    info: ic('<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>'),
    olho: ic('<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'),
    lapis: ic('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
    fecha: ic('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    esq: ic('<path d="m15 18-6-6 6-6"/>'), dir: ic('<path d="m9 18 6-6-6-6"/>')
  };
  var SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var BL = [['00h', '08h'], ['08h', '16h'], ['16h', '00h']];
  var HOJE = 13;                                   // os dias são contados a partir de 1º/12/2026 (dia 1)
  var FIM = 62;                                    // 31/01/2027: o fim do mês seguinte
  var MES = {
    nov: { nome: 'novembro de 2026', curto: 'novembro', base: -30, n: 30, ant: null, prox: 'dez' },
    dez: { nome: 'dezembro de 2026', curto: 'dezembro', base: 0, n: 31, ant: 'nov', prox: 'jan' },
    jan: { nome: 'janeiro de 2027', curto: 'janeiro', base: 31, n: 31, ant: 'dez', prox: 'fev' },
    fev: { nome: 'fevereiro de 2027', curto: 'fevereiro', base: 62, n: 28, ant: 'jan', prox: null }
  };
  var dow = function (a) { return (((a + 1) % 7) + 7) % 7; };   // 1º/12/2026 é uma terça

  // as pessoas: quem abre a tela é o 2º Sgt BARRETO, escalante da 1ª SB. "off": o dia do ciclo do Pronto (24 h, das 08h às 08h, a cada 4 dias)
  var PJES = 'var(--jes)', DIARIA = 'var(--bioma)';
  var P = {
    eu: { posto: '2º Sgt', nome: 'BARRETO', mat: '102300-0', lot: '1ª SB / 2º GB', pode: 'eu', off: 0,
      extras: [{ a: 18, k: 2, cor: PJES, txt: 'PJES 16h–00h' }, { a: 22, k: 1, cor: DIARIA, txt: 'Diária 08h–16h' }, { a: 30, k: 1, cor: PJES, txt: 'PJES 08h–16h' }],
      marcas: { '-23': [0, 1, 1], '-22': [1, 1, 1], '-9': [1, 1, 1], 5: [0, 1, 1], 6: [1, 1, 1], 10: [0, 1, 0], 13: [0, 0, 1], 14: [0, 1, 1], 18: [0, 1, 1], 19: [1, 1, 1], 22: [0, 1, 0], 26: [1, 1, 1], 27: [1, 1, 0], 33: [0, 1, 1], 34: [1, 1, 1], 41: [0, 1, 0], 47: [1, 1, 1], 54: [1, 1, 1], 55: [1, 1, 1] } },
    fonseca: { posto: 'Sd', nome: 'FONSECA', mat: '102744-8', lot: '1ª SB / 2º GB', pode: 'edita', porque: 'Você pode editar: o Sd FONSECA é da sua seção.', off: 1,
      extras: [{ a: 23, k: 2, cor: PJES, txt: 'PJES 16h–00h' }],
      marcas: { 3: [1, 1, 1], 7: [0, 1, 1], 15: [1, 1, 1], 19: [1, 1, 1], 20: [1, 1, 0], 23: [0, 0, 1], 27: [1, 1, 1], 36: [1, 1, 1], 43: [0, 1, 1] } },
    lemos: { posto: 'Sd', nome: 'LEMOS', mat: '102797-6', lot: '2ª SB / 2º GB', pode: 'edita', porque: 'Você pode editar: a 1ª SB escala o Sd LEMOS, que é de outra seção.', off: 2,
      extras: [{ a: 28, k: 1, cor: PJES, txt: 'PJES 08h–16h' }],
      marcas: { 4: [1, 1, 1], 16: [1, 1, 1], 20: [0, 1, 1], 24: [1, 1, 1], 28: [0, 1, 1], 37: [1, 1, 1] } },
    dantas: { posto: 'Cb', nome: 'DANTAS', mat: '102508-1', lot: '1ª SB / 3º GB', pode: 've', porque: 'Só para ver: quem edita é ele ou quem cuida das escalas dele.', off: 3,
      extras: [], marcas: { 5: [1, 1, 1], 17: [1, 1, 1], 21: [0, 1, 0], 25: [1, 1, 1], 38: [1, 1, 1] } }
  };
  var E = { mes: 'dez', quem: 'eu', texto: '', lista: null, recado: null, salvo: null, confirma: false };
  var pronto = function (p, a) { return (((a - p.off) % 4) + 4) % 4 === 0; };
  // o serviço que ocupa um bloco: o Pronto (não considera o voluntariado) ou um extra (PJES e diária, que consideram)
  function servico(p, a, k) {
    if ((pronto(p, a) && k >= 1) || (pronto(p, a - 1) && k === 0)) return { cor: 'var(--pronto)', txt: 'Pronto 08h–08h', vol: false };
    var x = p.extras.filter(function (e) { return e.a === a && e.k === k; })[0];
    return x ? { cor: x.cor, txt: x.txt, vol: true } : null;
  }
  // as marcas: as que caem num serviço que não considera o voluntariado são apagadas na origem
  var M = {}, INI = {};
  Object.keys(P).forEach(function (id) {
    var p = P[id], m = {};
    Object.keys(p.marcas).forEach(function (a) { m[a] = p.marcas[a].map(function (v, k) { var s = servico(p, +a, k); return s && !s.vol ? 0 : v; }); });
    M[id] = m; INI[id] = JSON.parse(JSON.stringify(m));
  });
  var marc = function (id, a, k) { return !!(M[id][a] && M[id][a][k]); };
  function estado(id, a, k) {
    var s = servico(P[id], a, k), m = marc(id, a, k);
    return s ? (s.vol && m ? 'trav' : 'ocup') : m ? 'marc' : 'livre';
  }
  var editavel = function (id, a) { return P[id].pode !== 've' && a >= HOJE && a <= FIM; };
  var noMes = function (mes) { var o = MES[mes], l = []; for (var d = 1; d <= o.n; d++) l.push(o.base + d); return l; };
  function mudados(id, mes) { return noMes(mes).filter(function (a) { return JSON.stringify(M[id][a] || [0, 0, 0]) !== JSON.stringify(INI[id][a] || [0, 0, 0]); }).length; }
  function por(id, a, k, v) { if (!M[id][a]) M[id][a] = [0, 0, 0]; M[id][a][k] = v ? 1 : 0; }

  // ---------- um dia ----------
  function descrever(id, a) {
    var p = P[id], servs = [];
    if (pronto(p, a - 1)) servs.push({ cor: 'var(--pronto)', txt: 'Pronto até 08h' });
    p.extras.filter(function (e) { return e.a === a; }).forEach(function (e) { servs.push(e); });
    if (pronto(p, a)) servs.push({ cor: 'var(--pronto)', txt: 'Pronto 08h–08h' });
    return { a: a, blocos: [0, 1, 2].map(function (k) { return { est: estado(id, a, k), serv: servico(p, a, k) }; }), servs: servs, passado: a < HOJE, hoje: a === HOJE, edita: editavel(id, a) };
  }
  function dia(d, n, ler) {
    var w = dow(d.a), algum = d.blocos.some(function (b) { return b.est === 'marc' || b.est === 'trav'; });
    var numero = n + '<small class="ds">' + SEM[w] + '</small>' + (d.hoje ? '<span class="vo-hoje">hoje</span>' : '');
    var cheio = d.blocos.every(function (b) { return b.est !== 'livre'; });
    var topo = d.edita && !ler
      ? '<button type="button" class="vo-tecla" data-vo-dia="' + d.a + '" title="' + (cheio ? 'Desmarcar' : 'Marcar') + ' o dia inteiro" aria-label="Dia ' + n + ': ' + (cheio ? 'desmarcar' : 'marcar') + ' o dia inteiro">' + numero + '</button><button type="button" class="vo-relogio" title="Outro horário" aria-label="Outro horário do dia ' + n + '">' + I.relogio + '</button>'
      : '<span class="vo-num">' + numero + '</span><span></span>';
    var barra = d.blocos.map(function (b, k) {
      var hora = BL[k][0] + ' às ' + BL[k][1], rot = 'Dia ' + n + ', ' + hora;
      if (b.est === 'ocup') return '<button type="button" class="vo-bl ocup" style="flex:1;--serv:' + b.serv.cor + '" data-vo-bl="' + d.a + ':' + k + '" aria-disabled="true" aria-label="' + rot + ': ocupado, ' + b.serv.txt + '" title="' + b.serv.txt + '"></button>';
      if (b.est === 'trav') return '<button type="button" class="vo-bl trav" style="flex:1;--serv:' + b.serv.cor + '" data-vo-bl="' + d.a + ':' + k + '" aria-disabled="true" aria-pressed="true" aria-label="' + rot + ': marcado e travado, ' + b.serv.txt + '" title="Escalado em ' + b.serv.txt + '">' + I.cadeado + '</button>';
      return '<button type="button" class="vo-bl' + (b.est === 'marc' ? ' marc' : '') + '" style="flex:1" data-vo-bl="' + d.a + ':' + k + '" aria-pressed="' + (b.est === 'marc') + '" aria-label="' + rot + '" title="' + hora + '"' + (d.edita && !ler ? '' : ' tabindex="-1"') + '></button>';
    }).join('');
    var servs = d.servs.length ? '<p class="vo-servs">' + d.servs.map(function (s) { return '<span style="--serv:' + s.cor + '"><i></i>' + s.txt + '</span>'; }).join('') + '</p>' : '';
    return '<div class="vo-dia' + ([0, 6].indexOf(w) >= 0 ? ' fds' : '') + (algum ? ' algum' : '') + (d.passado ? ' passado' : '') + (d.hoje ? ' hoje' : '') + '"><div class="topo">' + topo + '</div><div class="vo-barra">' + barra + '</div>' + servs + '</div>';
  }

  // ---------- a tela ----------
  var OUTROS = ['fonseca', 'lemos', 'dantas'];
  function achados(texto) {
    var t = texto.trim().toLowerCase();
    return OUTROS.filter(function (id) { return !t || P[id].nome.toLowerCase().indexOf(t) >= 0 || P[id].mat.indexOf(t) >= 0; }).map(function (id) {
      var p = P[id];
      return '<button type="button" class="vo-achado" role="option" aria-selected="false" data-vo-quem="' + id + '"><b><small>' + p.posto + '</small>' + p.nome + '</b><em' + (p.pode === 'edita' ? ' class="edita"' : '') + '>' + (p.pode === 'edita' ? 'Você pode editar' : 'Só para ver') + '</em><span>' + p.mat + ' · ' + p.lot + '</span></button>';
    }).join('') || '<span role="option" aria-disabled="true" style="color:var(--apagado)">Ninguém com esse nome ou matrícula.</span>';
  }
  function frase(id, mes) {
    var p = P[id], o = MES[mes];
    if (mes === 'nov') return 'Novembro já passou: fica só para ver.';
    if (mes === 'fev') return 'Fevereiro ainda não dá para marcar. Abre em 1º de janeiro.';
    if (p.pode === 've') return 'Você está vendo o voluntariado de ' + p.posto + ' ' + p.nome + ', em ' + o.curto + '.';
    return (p.pode === 'eu' ? 'Marque os dias e horários em que você aceita tirar serviço extra. ' : 'Você está no voluntariado de ' + p.posto + ' ' + p.nome + '. ') + 'Dá para mudar de hoje, 13/12, até 31 de janeiro. Dia que passou não muda.';
  }
  function tela(el) {
    var alvo = el.dataset.voTela, id = E.quem, p = P[id], o = MES[E.mes], dias = noMes(E.mes);
    var ler = p.pode === 've' || E.mes === 'nov' || E.mes === 'fev';
    var busca = id === 'eu'
      ? '<div class="vo-busca">' + I.busca + '<input type="search" id="vo-b-' + alvo + '" data-vo-busca="' + alvo + '" placeholder="Nome ou matrícula" autocomplete="off" value="' + E.texto + '" role="combobox" aria-expanded="' + (E.lista === alvo) + '" aria-controls="vo-l-' + alvo + '"><div id="vo-l-' + alvo + '" data-vo-lista="' + alvo + '">' + (E.lista === alvo ? '<div class="lista-aberta" role="listbox">' + achados(E.texto) + '</div>' : '') + '</div></div>'
      : '<span class="vo-de">' + p.posto + ' ' + p.nome + '<button type="button" data-vo-quem="eu" aria-label="Voltar ao meu voluntariado" title="Voltar ao meu voluntariado">' + I.fecha + '</button></span>';
    var horas = 0, comMarca = 0;
    dias.forEach(function (a) { var n = [0, 1, 2].filter(function (k) { return marc(id, a, k); }).length; horas += n * 8; if (n) comMarca++; });
    var n = mudados(id, E.mes);
    var corpo = dias.map(function (a) { return dia(descrever(id, a), a - o.base, ler); }).join('');
    var brancos = ''; for (var i = 0; i < dow(dias[0]); i++) brancos += '<span class="branco" aria-hidden="true"></span>';
    var atalhos = ler ? '' : '<div class="vo-atalhos"><button type="button" class="botao secundario" data-vo-at="fds">Todos os sábados e domingos</button><button type="button" class="botao secundario" data-vo-at="folga">' + (id === 'eu' ? 'Dias de folga da minha equipe' : 'Dias de folga da equipe dele') + '</button><button type="button" class="botao secundario" data-vo-at="copiar">Copiar de ' + MES[o.ant].curto + '</button></div>';
    var pe = '<div class="vo-pe"><p class="soma">' + (horas ? horas + ' horas em ' + comMarca + (comMarca === 1 ? ' dia.' : ' dias.') : 'Nenhum horário marcado.') + '</p>' +
      (ler ? '' : '<p class="teclas">Atalhos de teclado: setas movem, espaço marca, Enter salva.</p><div class="acoes"><button type="button" class="botao secundario" data-vo-at="limpar">Limpar</button><button type="button" class="botao principal" data-vo-at="salvar"' + (n ? '' : ' disabled') + '>Salvar</button>' + (n ? '<span class="pend" role="status">Alterações não salvas: ' + n + (n === 1 ? ' dia' : ' dias') + '</span>' : '') + '</div>') + '</div>';
    el.innerHTML = '<div class="vo-tela">' +
      '<h3 class="vo-titulo">Meu voluntariado</h3>' +
      '<div class="vo-alto"><div class="vo-campo"><span class="rot" id="vo-m-' + alvo + '">Mês</span><span class="mes" role="group" aria-labelledby="vo-m-' + alvo + '"><button type="button" data-vo-mes="' + (o.ant || '') + '"' + (o.ant ? '' : ' disabled') + ' aria-label="Mês anterior">' + I.esq + '</button><output>' + o.nome + '</output><button type="button" data-vo-mes="' + (o.prox || '') + '"' + (o.prox ? '' : ' disabled') + ' aria-label="Próximo mês">' + I.dir + '</button></span></div>' +
        '<div class="vo-campo"><label class="rot"' + (id === 'eu' ? ' for="vo-b-' + alvo + '"' : '') + '>Ver o voluntariado de</label>' + busca + '</div></div>' +
      '<p class="vo-frase">' + frase(id, E.mes) + '</p>' +
      '<section class="vo-cartao"><header class="vo-cab"><h4>' + p.posto + ' ' + p.nome + '</h4><p>' + p.lot + '.</p>' + (ler ? '' : '<button type="button" class="como">Como marcar</button>') + '</header>' +
        (p.porque ? '<p class="vo-pode' + (p.pode === 've' ? ' ve' : '') + '">' + (p.pode === 've' ? I.olho : I.lapis) + '<span>' + p.porque + '</span></p>' : '') +
        '<div class="vo-regua" aria-hidden="true"><span></span><div><span style="left:0">00h</span><span style="left:33.33%;transform:translateX(-50%)">08h</span><span style="left:66.67%;transform:translateX(-50%)">16h</span><span style="right:0">00h</span></div><span></span></div>' +
        '<div class="vo-grade' + (ler ? ' ler' : '') + '" role="group" aria-label="Calendário do voluntariado">' + SEM.map(function (s) { return '<span class="sem" aria-hidden="true">' + s + '</span>'; }).join('') + brancos + corpo + '</div>' +
        '<p class="vo-legenda"><span><span class="am marc"></span>Marcado</span><span><span class="am ocup"></span>Ocupado por um serviço</span><span><span class="am trav">' + I.cadeado + '</span>Marcado e travado pelo serviço</span></p>' +
        (E.recado ? '<p class="vo-recado" role="status">' + I.cadeado + '<span>' + E.recado + '</span></p>' : '') +
        atalhos + pe + '</section>' +
      (E.salvo ? '<p class="vo-salvo" role="status" style="margin-top:10px">' + E.salvo + '</p>' : '') +
      (E.confirma ? '<div class="veu"><div class="dialogo" role="alertdialog" aria-modal="true" aria-labelledby="vo-c-' + alvo + '"><h4 id="vo-c-' + alvo + '">Alterar o voluntariado de ' + p.posto + ' ' + p.nome + '?</h4><p>A sua alteração fica no registro, com o seu nome.</p><div class="acoes"><button type="button" class="botao secundario" data-vo-at="nao">Cancelar</button><button type="button" class="botao principal" data-vo-at="sim">Alterar</button></div></div></div>' : '') +
    '</div>';
    if (E.confirma) el.firstChild.scrollTop = 0;
  }

  // ---------- as ações ----------
  function gravar() {
    var id = E.quem, n = mudados(id, E.mes);
    noMes(E.mes).forEach(function (a) { if (M[id][a]) INI[id][a] = M[id][a].slice(); });
    E.salvo = 'Voluntariado de ' + MES[E.mes].curto + ' salvo: ' + n + (n === 1 ? ' dia mudado.' : ' dias mudados.');
    E.confirma = false;
  }
  function atalho(qual) {
    var id = E.quem, p = P[id], dias = noMes(E.mes).filter(function (a) { return editavel(id, a); });
    var livres = function (a) { return [0, 1, 2].filter(function (k) { return !servico(p, a, k); }); };
    E.recado = null; E.salvo = null;
    if (qual === 'fds') dias.filter(function (a) { return [0, 6].indexOf(dow(a)) >= 0; }).forEach(function (a) { livres(a).forEach(function (k) { por(id, a, k, 1); }); });
    else if (qual === 'folga') dias.filter(function (a) { return livres(a).length === 3 && !p.extras.some(function (e) { return e.a === a; }); }).forEach(function (a) { [0, 1, 2].forEach(function (k) { por(id, a, k, 1); }); });
    else if (qual === 'copiar') { var ant = MES[MES[E.mes].ant], o = MES[E.mes]; dias.forEach(function (a) { var de = ant.base + (a - o.base); livres(a).forEach(function (k) { por(id, a, k, a - o.base <= ant.n && marc(id, de, k)); }); }); }
    else if (qual === 'limpar') dias.forEach(function (a) { livres(a).forEach(function (k) { por(id, a, k, 0); }); });
    else if (qual === 'salvar') { if (id === 'eu') gravar(); else E.confirma = true; }
    else if (qual === 'sim') gravar();
    else if (qual === 'nao') E.confirma = false;
  }
  function telas() { document.querySelectorAll('[data-vo-tela]').forEach(tela); escolhas(); }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-vo-bl]');
    if (t && t.closest('[data-vo-tela]')) {
      var q = t.dataset.voBl.split(':'), a = +q[0], k = +q[1], id = E.quem, s = servico(P[id], a, k), est = estado(id, a, k);
      if (!editavel(id, a) || E.mes === 'nov' || E.mes === 'fev') return;
      E.salvo = null;
      if (est === 'trav') E.recado = id === 'eu' ? 'Você está escalado em ' + s.txt + ': a marca fica enquanto o serviço existir.' : 'Escalado em ' + s.txt + ': tire o serviço antes.';
      else if (est === 'ocup') E.recado = (id === 'eu' ? 'Você já está escalado: ' : 'Ele já está escalado: ') + s.txt + '. Este horário não se marca.';
      else { E.recado = null; por(id, a, k, est !== 'marc'); }
      var alvo = t.closest('[data-vo-tela]').dataset.voTela; telas();
      var de = document.querySelector('[data-vo-tela="' + alvo + '"] [data-vo-bl="' + a + ':' + k + '"]'); if (de) { de.focus({ preventScroll: true }); if (est === 'trav' || est === 'ocup') de.classList.add('pisca'); }
      return;
    }
    t = ev.target.closest('[data-vo-dia]');
    if (t) {
      var a2 = +t.dataset.voDia, id2 = E.quem, liv = [0, 1, 2].filter(function (k) { return !servico(P[id2], a2, k); }), todos = liv.every(function (k) { return marc(id2, a2, k); });
      liv.forEach(function (k) { por(id2, a2, k, !todos); }); E.recado = null; E.salvo = null; telas(); return;
    }
    t = ev.target.closest('[data-vo-at]'); if (t) { atalho(t.dataset.voAt); telas(); return; }
    t = ev.target.closest('[data-vo-mes]'); if (t && t.dataset.voMes) { E.mes = t.dataset.voMes; E.recado = null; E.salvo = null; telas(); return; }
    t = ev.target.closest('[data-vo-quem]'); if (t) { E.quem = t.dataset.voQuem; E.lista = null; E.texto = ''; E.recado = null; E.salvo = null; telas(); return; }
    t = ev.target.closest('[data-vo]'); if (t) { var p = t.dataset.vo.split(':'); E[p[0]] = p[1]; E.recado = null; E.salvo = null; E.lista = null; telas(); return; }
    if (E.lista && !ev.target.closest('.vo-busca')) { E.lista = null; telas(); }
  });
  function abrirLista(inp) {
    E.lista = inp.dataset.voBusca; E.texto = inp.value;
    var l = document.querySelector('[data-vo-lista="' + E.lista + '"]'); if (l) l.innerHTML = '<div class="lista-aberta" role="listbox">' + achados(E.texto) + '</div>';
    inp.setAttribute('aria-expanded', 'true');
  }
  document.addEventListener('focusin', function (ev) { if (ev.target.matches && ev.target.matches('[data-vo-busca]')) abrirLista(ev.target); });
  document.addEventListener('input', function (ev) { if (ev.target.matches && ev.target.matches('[data-vo-busca]')) abrirLista(ev.target); });

  // ---------- as escolhas ----------
  var GRUPOS = [['mes', 'Mês', [['nov', 'Novembro, que passou'], ['dez', 'Dezembro (hoje é dia 13)'], ['jan', 'Janeiro'], ['fev', 'Fevereiro, ainda fechado']]],
    ['quem', 'De quem', [['eu', 'O meu'], ['fonseca', 'Sd FONSECA, da minha seção'], ['lemos', 'Sd LEMOS, de fora, que eu escalo'], ['dantas', 'Cb DANTAS, só para ver']]]];
  function escolhas() {
    var el = document.querySelector('[data-vo-escolhas]'); if (!el) return;
    el.innerHTML = GRUPOS.map(function (gr) { return '<div class="mf-grupo" role="radiogroup" aria-label="' + gr[1] + '"><span class="rot">' + gr[1] + '</span>' + gr[2].map(function (o) { return '<button type="button" role="radio" aria-checked="' + (E[gr[0]] === o[0]) + '" data-vo="' + gr[0] + ':' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'; }).join('');
  }

  // ---------- os horários de perto ----------
  var b = function (est, serv) { return { est: est, serv: serv || null }; };
  var SP = { cor: 'var(--pronto)', txt: 'Pronto 08h–08h' }, SJ = { cor: PJES, txt: 'PJES 16h–00h' };
  var CASOS = [
    ['Livre e marcado', 'Como hoje: clicar no bloco marca só esse horário; no número, o dia inteiro.', { a: 19, blocos: [b('livre'), b('marc'), b('marc')], servs: [], edita: true }, 19],
    ['Ocupado por um serviço', 'O militar está no Pronto das 08h às 08h. Os horários ficam cinza, com um fio na cor do serviço e o nome dele embaixo. Não se marcam, e a marca que havia ali foi apagada.', { a: 16, blocos: [b('livre'), b('ocup', SP), b('ocup', SP)], servs: [SP], edita: true }, 16],
    ['O serviço que vira o dia', 'O Pronto do dia 16 vai até as 08h do dia 17: a madrugada do 17 também fica ocupada.', { a: 17, blocos: [b('ocup', SP), b('livre'), b('marc')], servs: [{ cor: SP.cor, txt: 'Pronto até 08h' }], edita: true }, 17],
    ['Marcado e travado', 'Ele marcou das 16h às 00h e foi escalado no PJES desse horário. A marca fica, com o cadeado, e ninguém a retira enquanto o serviço existir.', { a: 18, blocos: [b('livre'), b('marc'), b('trav', SJ)], servs: [SJ], edita: true }, 18],
    ['Escalado sem ter marcado', 'O escalante combinou direto e escalou no PJES. O horário fica ocupado, sem marca, e não se marca depois.', { a: 30, blocos: [b('livre'), b('ocup', { cor: PJES, txt: 'PJES 08h–16h' }), b('livre')], servs: [{ cor: PJES, txt: 'PJES 08h–16h' }], edita: true }, 30],
    ['Dia que passou', 'Fica apagado e nunca muda: sem a tecla do número e sem o "Outro horário".', { a: 10, blocos: [b('livre'), b('marc'), b('livre')], servs: [], passado: true, edita: false }, 10]
  ];
  function perto() {
    document.querySelector('[data-vo-perto]').innerHTML = CASOS.map(function (c) { return '<div class="caso"><div class="vo-chao">' + dia(c[2], c[3], true) + '</div><h3>' + c[0] + '</h3><p>' + c[1] + '</p></div>'; }).join('');
    // a mesma semana, como está hoje (sem os serviços: a marca do dia 16 fica sobre o Pronto) e na proposta
    var hoje = function (a) { var d = descrever('eu', a); d.servs = []; d.blocos = d.blocos.map(function (x, k) { return b(x.est === 'trav' || x.est === 'marc' || (a === 16 && k === 1) ? 'marc' : 'livre'); }); return d; };
    var sem = [16, 17, 18, 19];
    document.querySelector('[data-vo-antes]').innerHTML =
      '<figure class="vo-fig"><h3>Como está hoje</h3><div class="vo-chao"><div class="vo-grade ler">' + sem.map(function (a) { return dia(hoje(a), a, true); }).join('') + '</div></div><figcaption class="vo-leg-pg">O calendário não sabe dos serviços: no dia 16, a marca das 08h às 16h está em cima do Pronto.</figcaption></figure>' +
      '<figure class="vo-fig"><h3>Proposta</h3><div class="vo-chao"><div class="vo-grade ler">' + sem.map(function (a) { return dia(descrever('eu', a), a, true); }).join('') + '</div></div><figcaption class="vo-leg-pg">O Pronto ocupa o 16 e a madrugada do 17, e a marca dali saiu. No 18, a marca do PJES está travada.</figcaption></figure>';
  }

  // ---------- "Ver o voluntariado de", parado ----------
  function ver() {
    document.querySelector('[data-vo-ver]').innerHTML = '<div class="vo-tela"><div class="vo-campo" style="max-width:340px"><span class="rot">Ver o voluntariado de</span><div class="vo-busca parada">' + I.busca + '<input type="search" value="" placeholder="Nome ou matrícula" aria-label="Exemplo da busca" tabindex="-1" readonly><div class="lista-aberta" role="listbox">' + achados('') + '</div></div></div>' +
      '<div style="display:grid;gap:8px;margin-top:16px">' + OUTROS.map(function (id) { var p = P[id]; return '<p class="vo-pode' + (p.pode === 've' ? ' ve' : '') + '">' + (p.pode === 've' ? I.olho : I.lapis) + '<span>' + p.porque + '</span></p>'; }).join('') + '</div></div>';
  }

  // ---------- as correções ----------
  function correcoes() {
    var L = [['<b>Dia 21:</b> o Pronto 08h–08h ocupou o horário e apagou a marca das 08h às 16h.', 'ao ser escalado por 2º Sgt BARRETO · 11/12/2026 às 16:02'],
      ['<b>Dia 23:</b> marcou das 16h às 00h.', 'por 2º Sgt BARRETO · 10/12/2026 às 09:41'],
      ['<b>Dia 20:</b> tirou das 16h às 00h.', 'por 1º Sgt NOGUEIRA · 08/12/2026 às 14:20']];
    document.querySelector('[data-vo-correcoes]').innerHTML = '<div class="vo-tela"><section class="vo-corr" aria-label="Correções"><h4>Correções</h4><p>O que outra pessoa mudou no voluntariado do Sd FONSECA em dezembro, e o que um serviço apagou.</p><ul>' +
      L.map(function (l) { return '<li><span>' + l[0] + '</span><small>' + l[1] + '</small></li>'; }).join('') + '</ul></section></div>';
  }

  // ---------- a tela inicial e as Configurações da escala ----------
  var ARTE = '<svg viewBox="0 0 200 140" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="44" y="26" width="140" height="104" rx="8"/><path d="M44 52h140"/><circle cx="66" cy="74" r="11" fill="currentColor" fill-opacity=".4"/><path d="m61 74 4 4 7-8"/><circle cx="104" cy="74" r="11" fill="currentColor" fill-opacity=".4"/><path d="m99 74 4 4 7-8"/><circle cx="142" cy="74" r="11" fill="currentColor" fill-opacity=".4"/><path d="m137 74 4 4 7-8"/><circle cx="66" cy="104" r="11"/><circle cx="104" cy="104" r="11"/></svg>';
  var MAO = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11.5V5a1.5 1.5 0 0 1 3 0v5M12 10V3.5a1.5 1.5 0 0 1 3 0V10M15 10V5a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.9-2.5L3 13.5a1.6 1.6 0 0 1 2.4-2.1L9 14"/></svg>';
  function bloco(sit, lembrete) {
    return '<div class="v5"><a class="v5-carta" href="#inicial" style="--tom:#3FB37F"><span class="fundo" aria-hidden="true">' + ARTE + '</span><span class="txt"><span class="topo">' + MAO + (lembrete ? '<span class="vo-lembra"><i></i>Lembrete</span>' : '') + '</span><span><b>Meu voluntariado</b><small>' + sit + '</small></span></span><span class="anel" aria-hidden="true"></span><span class="luz" aria-hidden="true"></span></a></div>';
  }
  function inicial() {
    document.querySelector('[data-vo-inicial]').innerHTML =
      '<figure class="vo-fig"><h3>Como está hoje</h3>' + bloco('O voluntariado de janeiro está aberto', false) + '<figcaption class="vo-leg-pg">Aparece enquanto o gestor deixa a coleta aberta.</figcaption></figure>' +
      '<figure class="vo-fig"><h3>Proposta: no início do mês</h3>' + bloco('Você ainda não marcou nada para janeiro', true) + '<figcaption class="vo-leg-pg">De 1º a 10 de dezembro, só para quem não marcou nada em janeiro. Some quando ele marca.</figcaption></figure>' +
      '<figure class="vo-fig"><h3>Proposta: no resto do tempo</h3>' + bloco('Marque os dias em que pode trabalhar', false) + '<figcaption class="vo-leg-pg">A frase de sempre, como hoje sem coleta.</figcaption></figure>';
  }
  function cfg() {
    document.querySelector('[data-vo-cfg]').innerHTML =
      '<figure class="vo-fig"><h3>O que sai</h3><div class="vo-tela"><div class="vo-coleta sai"><p>Com a coleta aberta num mês, os militares desta seção marcam o próprio voluntariado na área pessoal deles. Feche quando acabar o prazo.</p><ul>' +
        [['dezembro de 2026', 'Fechada', false], ['janeiro de 2027', 'Aberta', true], ['fevereiro de 2027', 'Fechada', false]].map(function (m) { return '<li>' + m[0] + '<span><span class="marcar"><input type="checkbox"' + (m[2] ? ' checked' : '') + ' disabled aria-label="' + m[0] + '"></span>' + m[1] + '</span></li>'; }).join('') + '</ul></div></div><figcaption class="vo-leg-pg">Configurações da escala › Voluntariado: o abrir e fechar da coleta, do gestor.</figcaption></figure>' +
      '<figure class="vo-fig"><h3>O que fica</h3><div class="vo-tela"><p class="vo-fica"><b>Fica como está:</b> a flexibilidade em horas, as escalas que montam os blocos do dia e a opção "Considera o voluntariado" de cada serviço. A seção só perde o quadro da coleta.</p></div></figure>';
  }

  telas(); perto(); ver(); correcoes(); inicial(); cfg();
})();
