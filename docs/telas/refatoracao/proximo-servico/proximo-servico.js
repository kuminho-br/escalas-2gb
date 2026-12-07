// O detalhe do próximo serviço (item 150): a placa de "Seus próximos serviços" abre o serviço, com onde vai ser, a sua função e quem compõe a guarnição.
// A: a janela por cima da tela (no celular, a folha que sobe ou a janela no meio). B: o painel que desce sob as placas.
// Os dados seguem o MeuServico (pacotes/contratos/src/visualizacao.ts). A viatura existe no banco, mas não vem nesta resposta.
// Versão 2 (06/12): sem a linha "Você" e sem o local; a escala acima da guarnição, numa coluna só; "Guarnição" no lugar de "Quem compõe".
// Nomes e escalas são de exemplo; o dia é terça, 1º/12/2026, às 21h14. As cores dos serviços vêm do cadastro.
(function () {
  'use strict';
  var COR = { pronto: '#2F8F5B', jes: '#6E56A8', bioma: '#C08A1E' };
  var SERV = [
    { sem: 'ter', semL: 'terça-feira', d: 1, serv: 'Pronto', cor: COR.pronto, ini: '19h', fim: '7h', turno: 'B', escala: 'Escala ordinária', uni: '1ª SB', estado: 'Publicada', agora: true, pct: 18.6,
      guar: 'ABT', viat: 'ABT-009', funcao: 'Motorista', comp: [['2º SGT', 'VIEIRA', 'Chefe'], ['CB', 'ALMEIDA', 'Motorista', true], ['SD', 'DUARTE', 'Auxiliar']] },
    { sem: 'qui', semL: 'quinta-feira', d: 3, serv: 'Pronto', cor: COR.pronto, ini: '7h', fim: '19h', turno: 'A', escala: 'Escala ordinária', uni: '1ª SB', estado: 'Publicada', retif: true,
      guar: 'ABT', viat: 'ABT-009', funcao: 'Motorista', comp: [['1º SGT', 'FALCÃO', 'Chefe'], ['CB', 'ALMEIDA', 'Motorista', true], ['SD', 'MOURA', 'Auxiliar'], ['SD', 'PEIXOTO', 'Auxiliar']] },
    { sem: 'sáb', semL: 'sábado', d: 5, serv: 'Pronto', cor: COR.pronto, ini: '19h', fim: '7h', turno: 'B', escala: 'Escala ordinária', uni: '1ª SB', estado: 'Publicada',
      guar: 'ABT', viat: 'ABT-009', funcao: 'Motorista', comp: [['2º SGT', 'VIEIRA', 'Chefe'], ['CB', 'ALMEIDA', 'Motorista', true], ['SD', 'DUARTE', 'Auxiliar']] },
    { sem: 'dom', semL: 'domingo', d: 6, serv: 'JES', cor: COR.jes, ini: '8h', fim: '20h', turno: 'A', escala: 'JES de dezembro', uni: '1ª SB', estado: 'Prévia', previa: true,
      guar: 'APH', viat: 'UR-03', funcao: 'Socorrista', comp: [['CB', 'SANTANA', 'Motorista'], ['CB', 'ALMEIDA', 'Socorrista', true], ['SD', 'LIMA', 'Socorrista']] },
    { sem: 'ter', semL: 'terça-feira', d: 8, serv: 'Bioma', cor: COR.bioma, ini: '8h', fim: '16h', turno: 'A', escala: 'Operação Bioma', uni: '1ª SB', estado: 'Publicada', guar: null, comp: [] }
  ];
  // aprovada em 06/12/2026: a forma B (o painel sob as placas), sem a viatura, com o som desligado de início
  var REC = { forma: 'B', cel: 'folha', viatura: 'sem' };
  var E = { forma: 'B', cel: 'folha', viatura: 'sem' };
  var ICO = {
    e: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>',
    d: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    at: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5 2.5 20h19zM12 10v4.5M12 17.5v.01"/></svg>'
  };
  var seq = 0;
  function calmo() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function dm(s) { return s.d === 1 ? '1º' : String(s.d); }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function rotulo(s) { return s.semL.replace('-feira', '') + ', ' + dm(s) + ', ' + s.serv + ', das ' + s.ini + ' às ' + s.fim + (s.agora ? ', em serviço agora' : '') + (s.previa ? ', em prévia, pode mudar' : ''); }

  // ---------------- o som (desligado de início, como na tela inicial)
  var SOM = { ligado: false, ctx: null };
  function tocar(tipo) {
    if (!SOM.ligado) return;
    try { if (navigator.vibrate) navigator.vibrate(tipo === 'encaixe' ? 14 : 8); } catch (x) {}
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      var c = SOM.ctx || (SOM.ctx = new AC()); if (c.state === 'suspended') c.resume();
      var t = c.currentTime;
      var nota = function (forma, f0, f1, dur, vol, apos) {
        var o = c.createOscillator(), g = c.createGain(), i = t + (apos || 0);
        o.type = forma; o.frequency.setValueAtTime(f0, i); o.frequency.exponentialRampToValueAtTime(f1, i + dur);
        g.gain.setValueAtTime(vol, i); g.gain.exponentialRampToValueAtTime(.0001, i + dur);
        o.connect(g); g.connect(c.destination); o.start(i); o.stop(i + dur + .02);
      };
      if (tipo === 'clique') nota('square', 240, 120, .04, .04);
      else if (tipo === 'encaixe') { nota('triangle', 540, 530, .035, .12); nota('triangle', 900, 890, .06, .14, .05); }
      else if (tipo === 'entrar') nota('sine', 160, 420, .32, .07);
      else if (tipo === 'voltar') nota('sine', 420, 160, .26, .07);
    } catch (x) {}
  }

  // ---------------- a cena: o pedaço da tela inicial em volta das placas
  function placa(s, i) {
    return '<li><button type="button" class="ps-placa' + (s.agora ? ' acesa' : '') + '" style="--cor:' + s.cor + '" data-abre="' + i + '" aria-label="' + rotulo(s) + '. Abrir o serviço">' +
      '<span class="l1"><b>' + dm(s) + '</b><small>' + s.sem + '</small></span><span class="s">' + s.serv + '</span><span class="h">' + s.ini + ' às ' + s.fim + '</span>' +
      (s.previa ? '<span class="prev">Em prévia</span>' : '') + (s.agora ? '<span class="ag"><span class="lampada"></span>Em serviço agora</span>' : '') + '</button></li>';
  }
  function cena() {
    return '<div class="ps-topo"><img src="../img/brasao-2gb.png" alt=""><span class="nome">Sistema de Gestão - 2º GB</span><span class="quem"><i aria-hidden="true">A</i>CB ALMEIDA</span></div>' +
      '<div class="ps-alto"><div><h2>Boa noite, CB ALMEIDA</h2><p>Terça-feira, 1º de dezembro de 2026</p></div></div>' +
      '<section class="ps-servicos" aria-label="Seus próximos serviços"><header class="ps-cab"><h2>Seus próximos serviços</h2><span class="fio" aria-hidden="true"></span><a href="#tela">Ver a minha escala</a></header>' +
        '<ol class="ps-trilho">' + SERV.map(placa).join('') + '</ol>' +
        (E.forma === 'B' ? '<div class="ps-painel" data-painel><div><div class="bico" aria-hidden="true"><i></i></div><div class="ps-casca" data-casca role="region"></div></div></div>' : '') + '</section>' +
      '<div class="ps-resto" aria-hidden="true"><h2>Links úteis</h2><div class="ps-links"><span></span><span></span><span></span><span></span><span></span><span></span></div>' +
        '<h2>Módulos</h2><div class="ps-mods"><span></span><span></span><span></span><span></span><span></span></div></div>';
  }

  // ---------------- o serviço aberto, em partes (a janela e o painel usam as mesmas)
  function partes(s, i, o) {
    var id = 'ps-t' + (++seq), vi = E.viatura === 'com' && s.viat ? '<span class="ps-viat">' + s.viat + '</span><span class="ps-novo">dado novo</span>' : '';
    var acoes = (o.nav ? '<button type="button" class="ps-bt" data-passo="-1" aria-label="Serviço anterior"' + (i === 0 ? ' disabled' : '') + '>' + ICO.e + '</button><span class="pos">' + (i + 1) + ' de ' + SERV.length + '</span>' +
      '<button type="button" class="ps-bt" data-passo="1" aria-label="Próximo serviço"' + (i === SERV.length - 1 ? ' disabled' : '') + '>' + ICO.d + '</button>' : '') +
      '<button type="button" class="ps-bt" data-fecha aria-label="Fechar">' + ICO.x + '</button>';
    var p = { id: id };
    p.alto = '<header class="ps-alto-j"><span class="fio" aria-hidden="true"></span><div class="dia" aria-hidden="true"><b>' + dm(s) + '</b><small>' + s.sem + '</small></div>' +
      '<div><h3 id="' + id + '">' + s.serv + ', das ' + s.ini + ' às ' + s.fim + '</h3><p class="qd">' + cap(s.semL) + ', ' + dm(s) + ' de dezembro, turno ' + s.turno + '</p>' +
        '<div class="etqs"><span class="ps-etq">' + s.estado + '</span>' + (s.retif ? '<span class="ps-etq falta">Escala em retificação</span>' : '') + '</div></div>' +
      '<div class="ps-acoes">' + acoes + '</div></header>';
    p.agora = s.agora ? '<div class="ps-agora"><span class="t"><span class="lampada" aria-hidden="true"></span>Em serviço agora</span>' +
      '<div class="ps-turno" style="--pct:' + s.pct + '%" role="img" aria-label="O turno começou às ' + s.ini + ' e termina às ' + s.fim + '"><span class="feito"></span><span class="pt"></span></div>' +
      '<div class="ps-turno-r" aria-hidden="true"><span>' + s.ini + '</span><span>' + s.fim + '</span></div></div>' : '';
    p.aviso = (s.previa ? '<p class="ps-aviso">' + ICO.at + '<span><b>Em prévia.</b> Pode mudar até o dia do serviço.</span></p>' : '') +
      (s.retif ? '<p class="ps-aviso">' + ICO.at + '<span><b>Escala em retificação.</b> O escalante está corrigindo a escala. Confira de novo perto do dia.</span></p>' : '');
    p.dl = '<dl class="ps-dl"><div><dt>Escala</dt><dd>' + s.escala + ' · ' + s.uni + '</dd></div></dl>';
    p.guar = s.guar
      ? '<section class="ps-guar" aria-labelledby="' + id + 'g"><h4 id="' + id + 'g">Guarnição <span class="nome">' + s.guar + '</span>' + vi + '</h4><ol class="ps-banco">' + s.comp.map(function (c, k) {
          return '<li class="ps-lugar' + (c[3] ? ' eu' : '') + '" style="--i:' + k + '"><span class="fn">' + c[2] + '</span><span class="pat">' + c[0] + '</span><b>' + (c[3] ? 'Você' : c[1]) + '</b>' + (c[3] ? '<span class="ps-losango" aria-hidden="true"></span>' : '<span></span>') + '</li>'; }).join('') + '</ol></section>'
      : '<section class="ps-guar ps-vazia" aria-labelledby="' + id + 'g"><h4 id="' + id + 'g">Guarnição <span class="nome">A definir</span></h4><p>O escalante ainda não pôs você numa guarnição. Quando puser, a sua função e quem vai com você aparecem aqui.</p>' +
          '<ol class="ps-banco" aria-hidden="true">' + [0, 1, 2].map(function (k) { return '<li class="ps-lugar fantasma" style="--i:' + k + '"><span class="fn">Função</span><span class="pat"></span><b>A definir</b><span></span></li>'; }).join('') + '</ol></section>';
    p.pe = '<footer class="ps-pe">' + (o.nav ? '<span class="dica"><kbd>←</kbd> <kbd>→</kbd> outros serviços. <kbd>Esc</kbd> fecha.</span>' : '<span class="dica"><kbd>Esc</kbd> fecha.</span>') + '<a class="ps-ir" href="#tela">Ver a minha escala</a></footer>';
    return p;
  }
  function corpoDaJanela(s, i) {
    var p = partes(s, i, { nav: true });
    return { id: p.id, html: '<div class="ps-rolar">' + p.alto + p.agora + p.aviso + '<div class="ps-miolo">' + p.dl + p.guar + '</div></div>' + p.pe };
  }

  // ---------------- A: a janela por cima (e a folha do celular)
  function janelaDoQuadro(fr) { return fr.modo === 'cel' && E.cel === 'folha' ? 'folha' : 'janela'; }
  function placaDe(fr, i) { return fr.quadro.querySelector('[data-abre="' + i + '"]'); }
  function mostrarPlaca(pl) {   // rola o trilho até a placa ficar à vista, sem mexer na página
    var tr = pl.closest('.ps-trilho'), a = pl.offsetLeft - tr.offsetLeft - 8, b = a + pl.offsetWidth + 16;
    if (a < tr.scrollLeft) tr.scrollLeft = a; else if (b > tr.scrollLeft + tr.clientWidth) tr.scrollLeft = b - tr.clientWidth;
  }
  function posicionar(fr, j) {
    var q = fr.quadro, casca = j.querySelector('.ps-casca');
    if (j.classList.contains('folha')) { casca.style.maxHeight = Math.round(q.clientHeight * .88) + 'px'; return; }
    casca.style.maxHeight = (q.clientHeight - 32) + 'px';
    j.style.left = Math.round((q.clientWidth - j.offsetWidth) / 2) + 'px';
    j.style.top = Math.max(16, Math.round((q.clientHeight - j.offsetHeight) / 2)) + 'px';
  }
  function abrirA(fr, i) {
    if (fr.aberto) fecharA(fr, true);
    var s = SERV[i], q = fr.quadro, pl = placaDe(fr, i), folha = janelaDoQuadro(fr) === 'folha', c = corpoDaJanela(s, i);
    var veu = document.createElement('div'); veu.className = 'ps-veu'; veu.setAttribute('data-veu', ''); q.appendChild(veu);
    var j = document.createElement('article');
    j.className = 'ps-janela nasce embarca' + (folha ? ' folha' : ''); j.style.setProperty('--cor', s.cor);
    j.setAttribute('role', 'dialog'); j.setAttribute('aria-modal', 'true'); j.setAttribute('aria-labelledby', c.id); j.tabIndex = -1;
    j.innerHTML = '<div class="ps-casca">' + (folha ? '<div class="ps-alca" data-alca aria-hidden="true"><i></i></div>' : '') + c.html + '</div>';
    q.appendChild(j); posicionar(fr, j);
    fr.aberto = { i: i, j: j, veu: veu };
    pl.classList.add('aberta');
    if (!folha && !calmo() && j.animate) {
      var a = pl.getBoundingClientRect(), b = j.getBoundingClientRect();
      j.animate([{ transformOrigin: '0 0', transform: 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px) scale(' + (a.width / b.width) + ',' + (a.height / b.height) + ')', opacity: .5 },
        { transformOrigin: '0 0', transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.2,.9,.25,1)' });
    }
    setTimeout(function () { j.classList.remove('nasce'); }, 480);
    j.focus({ preventScroll: true });
    tocar('entrar'); if (s.guar) setTimeout(function () { tocar('encaixe'); }, 300);
  }
  function fecharA(fr, ja) {
    var a = fr.aberto; if (!a) return; fr.aberto = null;
    var j = a.j, veu = a.veu, pl = placaDe(fr, a.i), folha = j.classList.contains('folha');
    pl.classList.remove('aberta'); mostrarPlaca(pl);
    var tira = function () { j.remove(); };
    if (ja || calmo() || !j.animate) { tira(); veu.remove(); }
    else {
      veu.classList.add('sai'); setTimeout(function () { veu.remove(); }, 210);
      if (folha) {
        var de = getComputedStyle(j).transform; j.style.transform = '';
        j.animate([{ transform: de === 'none' ? 'none' : de }, { transform: 'translateY(100%)' }], { duration: 220, easing: 'cubic-bezier(.4,0,1,1)' }).onfinish = tira;
      } else {
        var r = pl.getBoundingClientRect(), b = j.getBoundingClientRect();
        j.animate([{ transformOrigin: '0 0', transform: 'none', opacity: 1 }, { transformOrigin: '0 0', transform: 'translate(' + (r.left - b.left) + 'px,' + (r.top - b.top) + 'px) scale(' + (r.width / b.width) + ',' + (r.height / b.height) + ')', opacity: 0 }],
          { duration: 240, easing: 'cubic-bezier(.5,0,.75,.4)' }).onfinish = tira;
      }
      if (pl.animate) pl.animate([{ transform: 'none' }, { transform: 'scale(.94)', offset: .45 }, { transform: 'scale(1.03)', offset: .75 }, { transform: 'none' }], { duration: 320, delay: 150 });
      tocar('voltar');
    }
    if (!ja) pl.focus({ preventScroll: true });
  }
  function passoA(fr, dir) {
    var a = fr.aberto, n = a.i + dir; if (n < 0 || n >= SERV.length) return;
    var s = SERV[n], j = a.j, c = corpoDaJanela(s, n);
    placaDe(fr, a.i).classList.remove('aberta'); placaDe(fr, n).classList.add('aberta'); mostrarPlaca(placaDe(fr, n));
    a.i = n; j.style.setProperty('--cor', s.cor); j.setAttribute('aria-labelledby', c.id);
    var casca = j.querySelector('.ps-casca'), alca = casca.querySelector('.ps-alca');
    casca.innerHTML = (alca ? alca.outerHTML : '') + c.html;
    j.classList.remove('vai-d', 'vai-e', 'embarca'); void j.offsetWidth; j.classList.add(dir > 0 ? 'vai-d' : 'vai-e', 'embarca');
    posicionar(fr, j);
    var foco = j.querySelector('[data-passo="' + dir + '"]:not([disabled])') || j.querySelector('[data-fecha]'); foco.focus({ preventScroll: true });
    tocar('clique'); if (s.guar) setTimeout(function () { tocar('encaixe'); }, 260);
  }
  function arrastar(fr, ev) {   // a folha desce quando arrastada para baixo
    var a = fr.aberto; if (!a || !a.j.classList.contains('folha')) return;
    if (ev.target.closest('button,a')) return;
    var j = a.j, y0 = ev.clientY, dy = 0, id = ev.pointerId;
    j.setPointerCapture && j.setPointerCapture(id);
    function move(e) { dy = Math.max(0, e.clientY - y0); j.style.transform = 'translateY(' + dy + 'px)'; }
    function solta() {
      j.removeEventListener('pointermove', move); j.removeEventListener('pointerup', solta); j.removeEventListener('pointercancel', solta);
      if (dy > 90) fecharA(fr);
      else if (dy > 0) { var de = j.style.transform; j.style.transform = ''; if (j.animate && !calmo()) j.animate([{ transform: de }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }
    }
    j.addEventListener('pointermove', move); j.addEventListener('pointerup', solta); j.addEventListener('pointercancel', solta);
  }

  // ---------------- B: o painel que desce sob as placas
  function bico(fr) {
    if (fr.abertoB == null) return;
    var pn = fr.quadro.querySelector('[data-painel]'), pl = placaDe(fr, fr.abertoB), a = pl.getBoundingClientRect(), b = pn.getBoundingClientRect();
    pn.querySelector('.bico i').style.setProperty('--x', Math.max(14, Math.min(b.width - 14, a.left + a.width / 2 - b.left)) + 'px');
  }
  function abrirB(fr, i) {
    var pn = fr.quadro.querySelector('[data-painel]'), casca = pn.querySelector('[data-casca]'), s = SERV[i], antes = fr.abertoB;
    if (antes === i) { fecharB(fr); return; }
    fr.abertoB = i;
    fr.quadro.querySelectorAll('[data-abre]').forEach(function (b) { var sim = Number(b.dataset.abre) === i; b.classList.toggle('aberta', sim); b.setAttribute('aria-expanded', String(sim)); });
    var p = partes(s, i, { nav: false });
    pn.style.setProperty('--cor', s.cor); casca.setAttribute('aria-labelledby', p.id);
    casca.innerHTML = '<div class="ps-rolar">' + p.alto + p.agora + p.aviso + '<div class="ps-miolo">' + p.dl + p.guar + '</div></div>' + p.pe;
    pn.classList.toggle('estreito', fr.modo === 'cel');
    casca.classList.remove('embarca', 'vai-d', 'vai-e'); void casca.offsetWidth; casca.classList.add('embarca');
    if (antes != null && !calmo() && casca.animate) casca.animate([{ opacity: .2, transform: 'translateX(' + (i > antes ? 26 : -26) + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    mostrarPlaca(placaDe(fr, i)); pn.classList.add('aberto'); bico(fr);
    if (antes == null) setTimeout(function () { var r = fr.rola, a = pn.getBoundingClientRect(), b = r.getBoundingClientRect(), topo = a.top - b.top + r.scrollTop - 150; if (topo > r.scrollTop) r.scrollTo({ top: topo, behavior: calmo() ? 'auto' : 'smooth' }); }, 340);
    tocar(antes == null ? 'entrar' : 'clique'); if (s.guar) setTimeout(function () { tocar('encaixe'); }, 280);
  }
  function fecharB(fr) {
    var i = fr.abertoB; if (i == null) return; fr.abertoB = null;
    var pn = fr.quadro.querySelector('[data-painel]'), pl = placaDe(fr, i);
    pn.classList.remove('aberto');
    fr.quadro.querySelectorAll('[data-abre]').forEach(function (b) { b.classList.remove('aberta'); b.setAttribute('aria-expanded', 'false'); });
    pl.focus({ preventScroll: true }); tocar('voltar');
  }

  // ---------------- os quadros
  var QUADROS = [];
  function montarQuadros() {
    QUADROS.forEach(function (fr) {
      fr.aberto = null; fr.abertoB = null;
      fr.quadro.querySelectorAll('[data-veu],.ps-janela').forEach(function (x) { x.remove(); });
      fr.rola.innerHTML = cena();
      fr.quadro.querySelectorAll('[data-abre]').forEach(function (b) { if (E.forma === 'A') b.setAttribute('aria-haspopup', 'dialog'); else b.setAttribute('aria-expanded', 'false'); });
      var tr = fr.quadro.querySelector('.ps-trilho'); tr.addEventListener('scroll', function () { bico(fr); });
    });
  }
  function ligar(fr) {
    var q = fr.quadro;
    q.addEventListener('click', function (e) {
      var ab = e.target.closest('[data-abre]'), ps = e.target.closest('[data-passo]'), fe = e.target.closest('[data-fecha]');
      if (ab) { var i = Number(ab.dataset.abre); if (E.forma === 'A') abrirA(fr, i); else abrirB(fr, i); return; }
      if (ps && fr.aberto) { passoA(fr, Number(ps.dataset.passo)); return; }
      if (fe) { if (fr.aberto) fecharA(fr); else fecharB(fr); return; }
      if (e.target.closest('[data-veu]')) fecharA(fr);
      if (e.target.closest('a[href="#tela"]')) e.preventDefault();
    });
    q.addEventListener('keydown', function (e) {
      if (fr.aberto) {
        if (e.key === 'Escape') { e.preventDefault(); fecharA(fr); }
        else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); passoA(fr, e.key === 'ArrowRight' ? 1 : -1); }
        else if (e.key === 'Tab') {   // na janela, o Tab circula dentro dela
          var f = [].slice.call(fr.aberto.j.querySelectorAll('button:not([disabled]),a[href]')); if (!f.length) return;
          var k = f.indexOf(document.activeElement);
          if (e.shiftKey && k <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && k === f.length - 1) { e.preventDefault(); f[0].focus(); }
        }
      } else if (fr.abertoB != null && e.target.closest('[data-painel]')) {
        if (e.key === 'Escape') { e.preventDefault(); fecharB(fr); }
      } else if (fr.abertoB != null && e.target.closest('[data-abre]') && e.key === 'Escape') { e.preventDefault(); fecharB(fr); }
    });
    q.addEventListener('pointerdown', function (e) { if (e.target.closest('.ps-janela.folha')) arrastar(fr, e); });
  }

  // ---------------- os estados, lado a lado (sem tocar)
  function estados(raiz) {
    var casos = [[3, 'Em prévia', 'A escala ainda pode mudar até o dia. A placa já diz "Em prévia"; a janela explica.'],
      [1, 'Em retificação', 'O escalante está corrigindo a escala depois de publicada.'],
      [0, 'Em serviço agora', 'O alto fica em brasa, com a lâmpada da placa e a linha do turno. Sem contagem regressiva.'],
      [4, 'Sem guarnição', 'O serviço ainda não tem guarnição: sem função e sem composição.']];
    raiz.innerHTML = casos.map(function (k) {
      var s = SERV[k[0]], p = partes(s, k[0], { nav: false });   // como no painel (B), a forma aprovada
      return '<figure><figcaption>' + k[1] + '<small>' + k[2] + '</small></figcaption><div inert><article class="ps-janela" style="--cor:' + s.cor + '" aria-labelledby="' + p.id + '"><div class="ps-casca"><div class="ps-rolar">' + p.alto + p.agora + p.aviso + '<div class="ps-miolo">' + p.dl + p.guar + '</div></div>' + p.pe + '</div></article></div></figure>';
    }).join('');
  }

  // ---------------- as escolhas
  function grupo(ch, rot, ops) {
    return '<div class="mf-grupo" role="radiogroup" aria-label="' + rot + '"><span class="rot">' + rot + '</span>' + ops.map(function (o) {
      return '<button type="button" role="radio" aria-checked="' + (E[ch] === o[0]) + '" data-esc="' + ch + ':' + o[0] + '"' + (REC[ch] === o[0] ? ' class="rec"' : '') + '>' + o[1] + '</button>'; }).join('') + '</div>';
  }
  function escolhas(raiz) {
    raiz.innerHTML = grupo('forma', 'Forma', [['A', 'A · Janela por cima'], ['B', 'B · Painel sob as placas']]) +
      grupo('cel', 'No celular (com A)', [['folha', 'Folha que sobe de baixo'], ['janela', 'Janela no meio']]) +
      grupo('viatura', 'Viatura', [['sem', 'Sem a viatura'], ['com', 'Com a viatura (pede dado novo)']]) +
      '<div class="mf-grupo" role="radiogroup" aria-label="Som e vibração"><span class="rot">Som e vibração</span><button type="button" role="radio" aria-checked="' + !SOM.ligado + '" data-som="0">Desligado</button><button type="button" role="radio" aria-checked="' + SOM.ligado + '" data-som="1">Ligado</button></div>' +
      '<div class="mf-atalhos"><button type="button" class="botao secundario pequeno" data-rec>A versão aprovada</button></div>';
  }

  window.ProximoServico = {
    iniciar: function () {
      var esc = document.querySelector('[data-escolhas]');
      document.querySelectorAll('[data-quadro]').forEach(function (q) { var fr = { modo: q.dataset.quadro, quadro: q, rola: q.querySelector('.ps-rola') }; QUADROS.push(fr); ligar(fr); });
      function tudo() { escolhas(esc); montarQuadros(); estados(document.querySelector('[data-estados]')); }
      esc.addEventListener('click', function (e) {
        var b = e.target.closest('[data-esc]'), so = e.target.closest('[data-som]');
        if (b) { var p = b.dataset.esc.split(':'); E[p[0]] = p[1]; tudo(); }
        else if (so) { SOM.ligado = so.dataset.som === '1'; escolhas(esc); tocar('encaixe'); }
        else if (e.target.closest('[data-rec]')) { E.forma = REC.forma; E.cel = REC.cel; E.viatura = REC.viatura; tudo(); }
      });
      window.addEventListener('resize', function () { QUADROS.forEach(function (fr) { if (fr.aberto) posicionar(fr, fr.aberto.j); bico(fr); }); });
      tudo();
    }
  };
})();
