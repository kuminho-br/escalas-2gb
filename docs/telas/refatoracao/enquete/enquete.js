// A enquete dos destaques do 2º GB: a votação em duas missões, o cartão pegando fogo na tela inicial (v4) e o acompanhamento dos oficiais.
// window.Enquete.votar(raiz, sexo) · window.Enquete.cartao(raiz, perfil) · window.Enquete.oficiais(raiz)
// Os 312 militares, os votos e as contas são de exemplo, gerados aqui com uma semente fixa. "Você" é o CB ALMEIDA, da 1ª SB.
(function () {
  'use strict';
  function calmo() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function semAcento(s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function nomeHTML(m) { return '<i>' + m.grad + '</i> ' + m.nome; }
  var LUPA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';

  /* ====================================================================== os dados de exemplo */
  function semente(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  var SOBRENOMES = ('NUNES FALCÃO BARROS TEIXEIRA MOURA PRADO VIDAL LEAL CASTRO REZENDE AMORIM QUEIROZ BRAGA FARIAS GALVÃO MACEDO PEIXOTO SALES TAVARES VIANA XAVIER ARAGÃO BEZERRA CORDEIRO DUARTE ESTEVES FREIRE GOUVEIA LACERDA MENEZES NOVAES PACHECO RANGEL SIQUEIRA TORRES VALENÇA ' +
    'ARRUDA BATISTA CAVALCANTI DANTAS EVANGELISTA FIGUEIRA GUERRA HOLANDA INÁCIO JORDÃO LINS MARINHO NÓBREGA PIMENTEL QUINTELA ROCHA SARAIVA TENÓRIO UCHOA VASCONCELOS WANDERLEY ALENCAR BRANDÃO COUTINHO DINIZ FALCONE GUSMÃO LEITÃO MAGALHÃES PESSOA ' +
    'RIBAS SOBRAL TRIGUEIRO VELOSO ALBUQUERQUE BARRETO CALDAS DÓRIA FEITOSA GODOY LOBATO MEIRA PAIVA REGO SERRANO TELES VILELA ASSIS BORBA CAMPELO FONTES LEMOS MOTA PORTELA RAMALHO SOARES').split(' ');
  var GRADS = [['SD', 34], ['CB', 30], ['3º SGT', 18], ['2º SGT', 9], ['1º SGT', 6], ['ST', 3]];
  var UNIDADES = [
    { n: '1ª SB', grupo: 'sb1', jornada: 'pronto', q: 84 }, { n: '2ª SB', grupo: 'sb2', jornada: 'pronto', q: 74 }, { n: '3ª SB', grupo: 'sb3', jornada: 'pronto', q: 70 },
    { n: 'Seção de Pessoal', grupo: 'sec', jornada: 'adm', q: 16 }, { n: 'SICT', grupo: 'sec', jornada: 'adm', q: 14 }, { n: 'Tesouraria', grupo: 'sec', jornada: 'adm', q: 10 },
    { n: 'Almoxarifado', grupo: 'sec', jornada: 'adm', q: 13 }, { n: 'Seção de Transporte', grupo: 'sec', jornada: 'adm', q: 15 }, { n: 'Secretaria', grupo: 'sec', jornada: 'adm', q: 16 } ];
  var GRUPOS = [['sb1', '1ª SB'], ['sb2', '2ª SB'], ['sb3', '3ª SB'], ['sec', 'Seções administrativas']];
  function quando(min) {   // minutos desde 3/12, 8h
    var t = 8 * 60 + min, d = 3 + Math.floor(t / 1440), h = Math.floor(t % 1440 / 60), m = t % 60;
    return d + '/12, ' + (h < 10 ? '0' : '') + h + 'h' + (m < 10 ? '0' : '') + m;
  }
  var AGORA = 2 * 1440 + 13 * 60 + 14;   // 5/12, 21h14

  function criarDados() {
    var rnd = semente(20261205), mil = [], id = 0;
    var grad = function () { var r = rnd() * 100, s = 0; for (var i = 0; i < GRADS.length; i++) { s += GRADS[i][1]; if (r < s) return GRADS[i][0]; } return 'SD'; };
    UNIDADES.forEach(function (u) {
      var usados = {};
      for (var i = 0; i < u.q; i++) {
        var g, n, chave;
        do { g = grad(); n = SOBRENOMES[Math.floor(rnd() * SOBRENOMES.length)]; chave = g + n; } while (usados[chave] || n === 'ALMEIDA');
        usados[chave] = 1;
        var c = rnd();
        mil.push({ id: 'm' + (id++), grad: g, nome: n, uni: u.n, grupo: u.grupo, jornada: u.jornada, conta: c < .07 ? 'sem' : c < .16 ? 'nao' : 'ativa', voto: null });
      }
    });
    // você: o CB ALMEIDA, da 1ª SB, no lugar do primeiro da lista
    var voce = mil[0]; voce.grad = 'CB'; voce.nome = 'ALMEIDA'; voce.conta = 'ativa';
    var porNome = function (a, b) { return a.nome.localeCompare(b.nome, 'pt') || a.uni.localeCompare(b.uni, 'pt'); };
    var pronto = mil.filter(function (m) { return m.jornada === 'pronto'; }).sort(porNome), adm = mil.filter(function (m) { return m.jornada === 'adm'; }).sort(porNome);
    // os mais lembrados de cada categoria: poucos concentram os votos
    var peso = function (lista) {
      var ordem = lista.slice(); for (var i = ordem.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = ordem[i]; ordem[i] = ordem[j]; ordem[j] = t; }
      var soma = 0, ac = ordem.map(function (m, k) { soma += 1 / Math.pow(k + 1, 1.08); return soma; });
      return function (menos) { for (var v = 0; v < 20; v++) { var r = rnd() * soma, k = 0; while (ac[k] < r) k++; if (ordem[k] !== menos) return ordem[k]; } return ordem[0] === menos ? ordem[1] : ordem[0]; };
    };
    var escolheOp = peso(pronto), escolheAdm = peso(adm), ouvintes = [];
    var D = {
      militares: mil, voce: voce, pronto: pronto, adm: adm, total: mil.length, relogio: AGORA,
      porId: function (i) { return mil.filter(function (m) { return m.id === i; })[0]; },
      votaram: function () { return mil.filter(function (m) { return m.voto; }).length; },
      ouvir: function (f) { ouvintes.push(f); },
      avisar: function (oque) { ouvintes.forEach(function (f) { f(oque); }); },
      registrar: function (m, op, ad, calado) { m.voto = { op: op, adm: ad, min: D.relogio }; D.relogio += 1 + Math.floor(rnd() * 3); if (!calado) D.avisar(m === voce ? 'voce' : 'voto'); },
      simular: function (n) {
        var livres = mil.filter(function (m) { return !m.voto && m.conta === 'ativa' && m !== voce; });
        for (var i = 0; i < n && livres.length; i++) { var m = livres.splice(Math.floor(rnd() * livres.length), 1)[0]; D.registrar(m, escolheOp(m).id, escolheAdm(m).id, true); }
      },
      desfazerVoce: function () { if (!voce.voto) return; voce.voto = null; D.avisar('desfez'); }
    };
    // os 214 votos que já existem, espalhados pelos três dias
    var ativos = mil.filter(function (m) { return m.conta === 'ativa' && m !== voce; });
    for (var k = 0; k < 214 && ativos.length; k++) {
      var m = ativos.splice(Math.floor(rnd() * ativos.length), 1)[0];
      m.voto = { op: escolheOp(m).id, adm: escolheAdm(m).id, min: Math.floor(rnd() * (AGORA - 20)) };
    }
    return D;
  }
  var D = criarDados();
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }

  /* ====================================================================== 1. a votação */
  var LADOS = {
    op: { nome: 'Destaque operacional', frase: 'Quem mais se destacou no serviço do Pronto.', lista: function () { return D.pronto; }, de: 'do Pronto', fase: 'm1', n: 1 },
    adm: { nome: 'Destaque administrativo', frase: 'Quem mais se destacou no trabalho do Adm.', lista: function () { return D.adm; }, de: 'do Adm', fase: 'm2', n: 2 } };

  function votar(raiz, sexo) {
    raiz.className = 'ti enq';
    raiz.dataset.sexo = sexo === 'f' ? 'f' : 'm';
    var est = raiz._enq || (raiz._enq = { op: null, adm: null, travado: false });
    function fase(f, vivo) { raiz.dataset.fase = f; raiz.classList.toggle('vivo', !!vivo); }
    function voz(t) { var v = raiz.querySelector('.enq-voz'); if (v) v.textContent = t; }
    function tropa() {
      var n = D.votaram(), el = raiz.querySelector('.enq-tropa');
      el.innerHTML = '<span><b>' + n + '</b> de ' + D.total + ' militares já votaram</span><span class="enq-barra"><i style="width:' + (n / D.total * 100) + '%"></i></span>';
    }
    function lado(k) { return raiz.querySelector('.enq-lado.' + k); }
    function limpar(sel) { raiz.querySelectorAll(sel).forEach(function (x) { x.remove(); }); }

    function cravo(k, bate) {   // o carimbo com o nome escolhido, em cada lado
      var el = lado(k), m = D.porId(est[k]); limpar('.enq-lado.' + k + ' .enq-cravo'); if (!m) return;
      var c = document.createElement('div'); c.className = 'enq-cravo' + (bate ? ' bate' : '');
      c.innerHTML = '<span class="enq-selo"><small>' + LADOS[k].nome + '</small><b>' + nomeHTML(m) + '</b><em>' + m.uni + '</em></span><button type="button" class="enq-trocar" data-trocar="' + k + '">Trocar</button>';
      el.appendChild(c);
      if (bate) { el.classList.remove('treme'); void el.offsetWidth; el.classList.add('treme'); }
    }
    function gaveta(k) {   // a lista, na frente do lado da vez
      limpar('.enq-gaveta');
      var L = LADOS[k], todos = L.lista(), lista = todos.filter(function (m) { return m !== D.voce; }), fora = todos.length !== lista.length;
      var g = document.createElement('div'); g.className = 'enq-gaveta';
      g.innerHTML = '<label class="enq-busca">' + LUPA + '<input type="search" placeholder="Buscar pelo nome de guerra" aria-label="Buscar pelo nome de guerra" autocomplete="off"></label>' +
        '<p class="conta"></p><ul aria-label="' + L.nome + '"></ul>';
      var ul = g.querySelector('ul'), conta = g.querySelector('.conta'), campo = g.querySelector('input');
      function listar() {
        var q = semAcento(campo.value.trim()), achados = q ? lista.filter(function (m) { return semAcento(m.nome).indexOf(q) >= 0; }) : lista;
        conta.textContent = q ? achados.length + (achados.length === 1 ? ' militar' : ' militares') + ' com esse nome' : lista.length + ' militares ' + L.de + (fora ? '. Você não aparece na lista.' : '.');
        ul.innerHTML = achados.length ? achados.map(function (m) { return '<li><button type="button" data-cand="' + m.id + '"><b>' + nomeHTML(m) + '</b><small>' + m.uni + '</small></button></li>'; }).join('')
          : '<li class="vazio">Ninguém com esse nome ' + L.de.replace('do ', 'no ') + '. Confira como se escreve o nome de guerra.</li>';
        ul.scrollTop = 0;
      }
      campo.addEventListener('input', listar);
      ul.addEventListener('keydown', function (e) {   // as setas andam pela lista
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        var bs = [].slice.call(ul.querySelectorAll('button')), i = bs.indexOf(document.activeElement); if (i < 0) return;
        var p = bs[i + (e.key === 'ArrowDown' ? 1 : -1)]; if (p) { e.preventDefault(); p.focus(); }
      });
      listar(); lado(k).appendChild(g);
    }
    function centro(html) { limpar('.enq-centro'); if (!html) return; var c = document.createElement('div'); c.className = 'enq-centro'; c.innerHTML = html; raiz.querySelector('.enq-painel').appendChild(c); }
    function missao(k) {
      est.travado = false; limpar('.enq-final'); centro(''); fase(LADOS[k].fase);
      limpar('.enq-lado.' + k + ' .enq-cravo'); cravo(k === 'op' ? 'adm' : 'op');
      gaveta(k); voz(LADOS[k].nome + ', escolha ' + LADOS[k].n + ' de 2.');
    }
    function revisao() {
      est.travado = false; limpar('.enq-gaveta'); limpar('.enq-final'); fase('revisao'); cravo('op'); cravo('adm');
      centro('<button type="button" class="enq-botao" data-confirmar>Confirmar o voto</button><small>Depois de confirmar, o voto não muda.</small>');
      voz('Confira os dois nomes e confirme o voto.');
    }
    function abertura() {
      est.op = est.adm = null; est.travado = false; limpar('.enq-gaveta, .enq-cravo, .enq-final'); fase('abertura');
      var faltam = D.total - D.votaram();
      centro('<h3>Escolha os destaques do 2º GB</h3><p>Um militar do Pronto e um do Adm. Você vota uma vez só.</p><button type="button" class="enq-botao" data-comecar>Começar a votação</button>' +
        '<small>Faltam ' + faltam + ' votos, e um deles é o seu.</small>');
    }
    function fim(vivo) {   // o grande final (logo depois de confirmar) e o cartão do voto (nas outras vezes)
      var v = D.voce.voto; est.op = v.op; est.adm = v.adm; est.travado = true;
      limpar('.enq-gaveta, .enq-final'); centro(''); fase('final', vivo && !calmo()); cravo('op'); cravo('adm'); tropa();
      var n = D.votaram(), f = document.createElement('div'); f.className = 'enq-final';
      f.innerHTML = '<h3>' + (vivo ? 'Você ajudou a escolher os destaques do 2º GB' : 'Você escolheu os destaques do 2º GB') + '</h3>' +
        '<div class="tropa"><span>Você é um dos <b data-n>' + (vivo ? n - 1 : n) + '</b> militares do 2º GB que já votaram</span><span class="enq-barra"><i style="width:' + ((vivo ? n - 1 : n) / D.total * 100) + '%"></i></span></div>' +
        '<p class="reg">Voto registrado em ' + quando(v.min).replace('/12,', '/12/2026, às') + '</p><a class="sair" href="#votacao">Voltar à tela inicial</a>';
      raiz.querySelector('.enq-painel').appendChild(f);
      voz('Voto registrado.');
      if (vivo) setTimeout(function () {   // o seu voto entra por último na barra da tropa
        var b = f.querySelector('[data-n]'), i = f.querySelector('.enq-barra i'); if (!b.isConnected) return;
        b.textContent = n; b.classList.add('enq-brilha'); i.style.width = (n / D.total * 100) + '%';
      }, calmo() ? 0 : 1900);
    }
    function escolher(k, id) {
      if (est.travado) return; est.travado = true; est[k] = id; limpar('.enq-gaveta'); cravo(k, true);
      var m = D.porId(id); voz('Escolhido: ' + m.grad + ' ' + m.nome + ', ' + m.uni + '.');
      setTimeout(function () { if (raiz.dataset.fase !== LADOS[k].fase) return; if (est.op && est.adm) revisao(); else missao(k === 'op' ? 'adm' : 'op'); }, calmo() ? 0 : 1050);
    }

    if (!raiz.dataset.pronto) {
      raiz.dataset.pronto = '1';
      raiz.innerHTML = '<header class="enq-topo"><a class="enq-volta" href="#votacao">Tela inicial</a><h2>Destaques do 2º GB</h2><div class="enq-tropa"></div></header>' +
        '<div class="enq-painel">' + ['op', 'adm'].map(function (k) {
          return '<section class="enq-lado ' + k + '" aria-label="' + LADOS[k].nome + '"><div class="foto"></div><div class="enq-rotulo"><small>Missão ' + LADOS[k].n + ' de 2</small><h3>' + LADOS[k].nome + '</h3><p>' + LADOS[k].frase + '</p></div></section>';
        }).join('<div class="enq-meio"><span class="faixa"></span><img class="brasao" src="../img/brasao-2gb.png" alt=""></div>') + '</div><p class="enq-voz" role="status"></p>';
      raiz.addEventListener('click', function (e) {
        var t = e.target;
        if (t.closest('a[href="#votacao"]')) { e.preventDefault(); return; }
        if (t.closest('[data-comecar]')) { missao('op'); return; }
        var c = t.closest('[data-cand]'); if (c) { escolher(raiz.dataset.fase === 'm1' ? 'op' : 'adm', c.dataset.cand); return; }
        var tr = t.closest('[data-trocar]'); if (tr && raiz.dataset.fase !== 'final') { missao(tr.dataset.trocar); return; }
        if (t.closest('[data-confirmar]') && !est.travado) { est.travado = true; D.registrar(D.voce, est.op, est.adm); }
      });
      D.ouvir(function (oque) {
        if (oque === 'desfez') { raiz._recomecar(); return; }
        if (oque === 'voce') { fim(raiz.dataset.fase === 'revisao'); return; }
        tropa();
      });
    }
    raiz._recomecar = function () { tropa(); abertura(); };
    tropa(); if (D.voce.voto) fim(false); else abertura();
  }

  /* ====================================================================== 2. o cartão na tela inicial */
  // as três "tintas" da chama e a do vapor, desenhadas uma vez
  var TINTAS = null;
  function tintas() {
    if (TINTAS) return TINTAS;
    var faz = function (pontos) {
      var c = document.createElement('canvas'); c.width = c.height = 64; var g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      pontos.forEach(function (p) { gr.addColorStop(p[0], p[1]); }); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c;
    };
    TINTAS = {
      q: faz([[0, 'rgba(255,246,205,1)'], [.4, 'rgba(255,196,70,.7)'], [1, 'rgba(255,150,30,0)']]),
      l: faz([[0, 'rgba(255,168,48,1)'], [.45, 'rgba(255,96,22,.6)'], [1, 'rgba(230,60,10,0)']]),
      v: faz([[0, 'rgba(226,58,24,.9)'], [.5, 'rgba(140,26,10,.45)'], [1, 'rgba(90,10,5,0)']]),
      s: faz([[0, 'rgba(225,232,238,.5)'], [.6, 'rgba(190,200,210,.22)'], [1, 'rgba(170,180,190,0)']]) };
    return TINTAS;
  }
  function fogo(raiz) {   // as chamas sobem pela base e pelos lados do cartão; as brasas sobem mais; ao apagar, vem o jato d'água e o vapor
    var st = raiz._fogo || (raiz._fogo = { p: [], modo: 'aceso', t: 0, raf: 0, ult: 0, aoApagar: null });
    if (st.raf || calmo()) return;
    var T = tintas(), M = 44, r = Math.random;
    function passo(agora) {
      var tile = raiz.querySelector('.enq-tile.pendente');
      if (!tile) { st.raf = 0; return; }
      st.raf = requestAnimationFrame(passo);
      var dt = Math.min(.05, (agora - st.ult) / 1000 || .016); st.ult = agora;
      var b = tile.getBoundingClientRect(); if (b.bottom < -80 || b.top > window.innerHeight + 80) return;
      var w = tile.clientWidth, h = tile.clientHeight, k = Math.max(.62, Math.min(1.2, w / 300));
      var fora = tile.querySelector('.fogo-fora'), dentro = tile.querySelector('.fogo-dentro');
      if (fora.width !== w + 2 * M || fora.height !== h + 2 * M) { fora.width = w + 2 * M; fora.height = h + 2 * M; fora.style.cssText = 'left:' + (-M) + 'px;top:' + (-M) + 'px;width:' + (w + 2 * M) + 'px;height:' + (h + 2 * M) + 'px'; }
      if (dentro.width !== w || dentro.height !== h) { dentro.width = w; dentro.height = h; }
      var forca = 1;
      if (st.modo === 'apagando') { st.t += dt; forca = Math.max(0, 1 - st.t / .75); }
      // nascem: as línguas de fogo mudam de altura ao longo da base e com o tempo
      var n = 300 * k * forca * dt, i;
      for (i = Math.floor(n + r()); i > 0; i--) {
        if (r() < .16) { var esq = r() < .5; st.p.push({ tp: 'c', x: esq ? -5 + r() * 9 : w - 4 + r() * 9, y: h * (.45 + r() * .55), vx: (esq ? -1 : 1) * r() * 8, vy: -(60 + r() * 90) * k, r: (9 + r() * 10) * k, vida: .4 + r() * .35, i: 0, f: r() * 6 }); continue; }
        var x = -12 + r() * (w + 24), lingua = .5 + .5 * Math.sin(x * .045 + agora / 380) * Math.sin(x * .017 - agora / 610 + 1.3);
        st.p.push({ tp: 'c', x: x, y: h - 2 + r() * 16, vx: -10 + r() * 20, vy: -(70 + 200 * lingua * (.7 + r() * .5)) * k, r: (15 + r() * 15) * k, vida: .45 + .5 * lingua + r() * .2, i: 0, f: r() * 6 });
      }
      if (r() < 11 * forca * dt) st.p.push({ tp: 'b', x: r() * w, y: h - r() * h * .3, vx: -20 + r() * 40, vy: -(110 + r() * 150) * k, r: 1.4 + r() * 1.8, vida: 1 + r() * 1.3, i: 0, f: r() * 6 });
      if (st.modo === 'apagando') {
        if (st.t < .9) for (i = Math.floor(240 * dt + r()); i > 0; i--) st.p.push({ tp: 'a', x: -M + r() * 12, y: h * (.42 + r() * .55), vx: (760 + r() * 420) * k, vy: -70 + r() * 110, r: 1.6 + r() * 1.6, vida: .45 + r() * .35, i: 0, f: 0 });
        if (st.t > .22 && st.t < 1.5) for (i = Math.floor(38 * dt + r()); i > 0; i--) st.p.push({ tp: 'v', x: r() * w, y: h * (.55 + r() * .45), vx: -8 + r() * 30, vy: -(26 + r() * 40), r: (18 + r() * 18) * k, vida: 1.2 + r() * .9, i: 0, f: r() * 6 });
      }
      // andam
      st.p = st.p.filter(function (q) {
        q.i += dt; if (q.i >= q.vida) return false;
        if (q.tp === 'a') { q.vy += 320 * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
        else { q.x += (q.vx + Math.sin(q.i * 7 + q.f) * (q.tp === 'b' ? 26 : 15)) * dt; q.y += q.vy * dt; q.vy *= 1 - .55 * dt; }
        return true;
      });
      // pintam: a mesma cena nos dois quadros, um atrás do cartão e outro dentro dele, atrás do texto
      [[fora.getContext('2d'), M, fora], [dentro.getContext('2d'), 0, dentro]].forEach(function (par) {
        var g = par[0], o = par[1];
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, par[2].width, par[2].height); g.setTransform(1, 0, 0, 1, o, o);
        g.globalCompositeOperation = 'lighter';
        if (forca > 0 && o === 0) {   // o braseiro da base, que tremula (só dentro do cartão)
          var cl = g.createLinearGradient(0, h, 0, h * .38); cl.addColorStop(0, 'rgba(255,150,40,' + (.5 + .1 * Math.sin(agora / 90)) * forca + ')'); cl.addColorStop(.45, 'rgba(255,90,20,' + .2 * forca + ')'); cl.addColorStop(1, 'rgba(255,90,20,0)');
          g.fillStyle = cl; g.fillRect(0, h * .38, w, h * .62);
        }
        st.p.forEach(function (q) {
          var f = q.i / q.vida;
          if (q.tp === 'c') { var rr = q.r * (1 - f * .7); g.globalAlpha = Math.pow(1 - f, 1.15) * .34; g.drawImage(f < .2 ? T.q : f < .52 ? T.l : T.v, q.x - rr * .9, q.y - rr * 1.9, rr * 1.8, rr * 3.8); }
          else if (q.tp === 'b') { g.globalAlpha = 1 - f; g.drawImage(T.q, q.x - q.r * 2, q.y - q.r * 2, q.r * 4, q.r * 4); }
          else if (q.tp === 'a') { g.globalAlpha = (1 - f) * .85; g.strokeStyle = 'rgb(196,232,255)'; g.lineWidth = q.r; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - q.vx * .028, q.y - q.vy * .028); g.stroke(); }
        });
        g.globalCompositeOperation = 'source-over';
        st.p.forEach(function (q) { if (q.tp !== 'v') return; var f = q.i / q.vida, rr = q.r * (1 + f * 1.5); g.globalAlpha = (1 - f) * .55; g.drawImage(T.s, q.x - rr, q.y - rr, rr * 2, rr * 2); });
        g.globalAlpha = 1;
      });
      if (st.modo === 'apagando' && st.t > 2.1) { st.modo = 'aceso'; st.t = 0; st.p = []; var f2 = st.aoApagar; st.aoApagar = null; if (f2) f2(); }
    }
    st.ult = performance.now(); st.raf = requestAnimationFrame(passo);
  }

  function deslizar(raiz, mudar) {   // as cartas vão do lugar antigo para o novo
    var antes = {}; raiz.querySelectorAll('.e-mosaico [data-mod]').forEach(function (el) { antes[el.dataset.mod] = el.getBoundingClientRect(); });
    mudar(); if (calmo()) return;
    raiz.querySelectorAll('.e-mosaico [data-mod]').forEach(function (el) {
      var a = antes[el.dataset.mod], d = el.getBoundingClientRect();
      if (a && el.animate && (a.left !== d.left || a.top !== d.top || a.width !== d.width || a.height !== d.height))
        el.animate([{ transformOrigin: '0 0', transform: 'translate(' + (a.left - d.left) + 'px,' + (a.top - d.top) + 'px) scale(' + (a.width / d.width) + ',' + (a.height / d.height) + ')' }, { transformOrigin: '0 0', transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
  }
  function porCartao(raiz) {   // roda depois de cada desenho da tela inicial: põe o cartão da enquete no mosaico
    var mos = raiz.querySelector('.e-mosaico'), estado = raiz._enqEstado || 'pendente'; if (!mos) return;
    var velho = mos.querySelector('.enq-tile'); if (velho) velho.remove();
    if (estado === 'encerrada') return;
    var n = D.votaram(), a = document.createElement('a'); a.href = '#tela'; a.dataset.mod = 'enquete';
    if (estado === 'pendente') {
      var grande = mos.querySelector('.d-tile.a2'); if (grande) grande.classList.remove('a2');   // o cartão em fogo passa à frente do módulo mais usado
      a.className = 'd-tile enq-tile g2 a2 pendente sem-foto' + (calmo() ? ' calmo' : '');
      a.innerHTML = '<canvas class="fogo-fora" aria-hidden="true"></canvas><span class="arte"><canvas class="fogo-dentro" aria-hidden="true"></canvas><svg class="ic" aria-hidden="true"><use href="#t-enquete"/></svg>' +
        '<span class="tag">Voto obrigatório</span><b>Destaques do 2º GB</b><small>Escolha os seus. Faltam ' + (D.total - n) + ' votos.</small></span><span class="n" aria-label="Voto pendente">!</span>';
    } else if (estado === 'oficial') {
      a.className = 'd-tile enq-tile g2 oficial sem-foto';
      a.innerHTML = '<span class="arte"><svg class="ic" aria-hidden="true"><use href="#t-enquete"/></svg><b>Destaques do 2º GB</b><small>Acompanhe a votação: ' + n + ' de ' + D.total + ' votaram.</small><span class="enq-barra"><i style="width:' + (n / D.total * 100) + '%"></i></span></span>';
    } else {
      a.className = 'd-tile enq-tile votado sem-foto' + (raiz._enqRecem ? ' recem' : '');
      a.innerHTML = '<span class="arte"><img class="br" src="../img/brasao-2gb.png" alt=""><b>Destaques do 2º GB</b><small>Voto registrado. ' + n + ' de ' + D.total + ' votaram.</small><span class="enq-barra"><i style="width:' + (n / D.total * 100) + '%"></i></span></span>';
    }
    mos.insertBefore(a, mos.firstChild);
    if (estado === 'pendente') fogo(raiz);
  }
  function cartao(raiz, perfil) {
    raiz._depois = porCartao; raiz._enqEstado = raiz._enqEstado || 'pendente';
    window.InicioV4.montar(raiz, 'f', perfil || 'escalante');
  }
  function estadoDoCartao(raiz, estado) { raiz._enqEstado = estado; raiz._enqRecem = false; if (raiz._fogo) { raiz._fogo.modo = 'aceso'; raiz._fogo.t = 0; raiz._fogo.aoApagar = null; } deslizar(raiz, raiz._redesenhar); }
  function apagar(raiz, depois) {   // o fogo apaga com o jato d'água; o cartão encolhe e ganha o brasão aceso
    if (raiz._enqEstado !== 'pendente') return;
    var fim = function () { raiz._enqEstado = 'votado'; raiz._enqRecem = true; deslizar(raiz, raiz._redesenhar); raiz._enqRecem = false; if (depois) depois(); };
    if (calmo() || !raiz._fogo || !raiz.querySelector('.enq-tile.pendente')) { fim(); return; }
    if (raiz._fogo.modo === 'apagando') return;
    raiz._fogo.modo = 'apagando'; raiz._fogo.t = 0; raiz._fogo.aoApagar = fim;
  }

  /* ====================================================================== 3. o acompanhamento dos oficiais */
  function foto() {   // a fotografia da apuração: o que o oficial viu por último
    var op = {}, ad = {}, quem = {}, grupos = {}, n = 0;
    GRUPOS.forEach(function (g) { grupos[g[0]] = [0, 0]; });
    D.militares.forEach(function (m) { grupos[m.grupo][1]++; if (!m.voto) return; n++; grupos[m.grupo][0]++; quem[m.id] = 1; op[m.voto.op] = (op[m.voto.op] || 0) + 1; ad[m.voto.adm] = (ad[m.voto.adm] || 0) + 1; });
    return { op: op, adm: ad, quem: quem, grupos: grupos, n: n };
  }
  function ordem(cont) { return Object.keys(cont).sort(function (a, b) { return cont[b] - cont[a] || D.porId(a).nome.localeCompare(D.porId(b).nome, 'pt'); }); }

  function oficiais(raiz) {
    raiz.className = 'ti';
    var v = raiz._of || (raiz._of = { visto: foto(), todos: { op: false, adm: false }, grupo: 'todas', busca: '', fora: false });
    function linhaRank(cat, id, pos, agora, antes, posAntes) {
      var m = D.porId(id), max = agora[ordem(agora)[0]] || 1, sub = posAntes && posAntes > pos ? posAntes - pos : 0;
      return '<li data-id="' + cat + id + '"' + (sub ? ' title="Subiu ' + sub + (sub === 1 ? ' posição' : ' posições') + '"' : '') + '><span class="pos">' + pos + '</span><span class="quem"><b class="enq-nome">' + nomeHTML(m) + '</b><small>' + m.uni + '</small></span>' +
        '<span class="sobe">' + (sub ? sub : '') + '</span><b class="v' + (antes[id] !== agora[id] && antes !== agora ? ' enq-brilha' : '') + '">' + agora[id] + '</b>' +
        '<span class="enq-barra"><i style="width:' + ((antes[id] || 0) / max * 100) + '%" data-w="' + (agora[id] / max * 100) + '"></i></span></li>';
    }
    function rank(cat, agora, antes) {
      var ids = ordem(agora), velha = ordem(antes), mostra = v.todos[cat] ? ids : ids.slice(0, 10);
      return mostra.map(function (id, i) { var pa = velha.indexOf(id); return linhaRank(cat, id, i + 1, agora, antes, antes === agora || pa < 0 ? 0 : pa + 1); }).join('');
    }
    function faltam() {
      var l = D.militares.filter(function (m) { return !m.voto && (v.grupo === 'todas' || m.grupo === v.grupo); });
      l.sort(function (a, b) { return a.uni.localeCompare(b.uni, 'pt') || a.nome.localeCompare(b.nome, 'pt'); });
      return l;
    }
    function listaFaltam() {
      return faltam().map(function (m) {
        return '<li><b class="enq-nome">' + nomeHTML(m) + '</b><small>' + m.uni + '</small>' + (m.conta === 'sem' ? '<span class="of-marca sem">Sem conta</span>' : m.conta === 'nao' ? '<span class="of-marca nao">Conta não ativada</span>' : '') + '</li>';
      }).join('') || '<li><small>Ninguém falta votar aqui.</small></li>';
    }
    function tabela(antes) {
      var q = semAcento(v.busca.trim());
      var l = D.militares.filter(function (m) { return m.voto; }).sort(function (a, b) { return b.voto.min - a.voto.min; });
      if (q) l = l.filter(function (m) { return semAcento(m.nome + ' ' + D.porId(m.voto.op).nome + ' ' + D.porId(m.voto.adm).nome).indexOf(q) >= 0; });
      var cel = function (id, r) { var m = D.porId(id); return '<td data-r="' + r + '"><b class="enq-nome">' + nomeHTML(m) + '</b><small>' + m.uni + '</small></td>'; };
      return l.map(function (m) {
        return '<tr' + (antes && !antes.quem[m.id] ? ' class="nova"' : '') + '><td><b class="enq-nome">' + nomeHTML(m) + '</b><small>' + m.uni + '</small></td>' + cel(m.voto.op, 'Operacional') + cel(m.voto.adm, 'Administrativo') + '<td class="q">' + quando(m.voto.min) + '</td></tr>';
      }).join('') || '<tr><td colspan="4">Nenhum voto com esse nome.</td></tr>';
    }
    function desenhar(agora, antes, grande) {
      antes = antes || agora;
      var novos = agora.n - antes.n;
      raiz.innerHTML = '<div class="enq-of"><header class="enq-topo"><a class="enq-volta" href="#oficiais">Tela inicial</a><h2>Destaques do 2º GB</h2><span class="prazo">Votação aberta até 12/12, às 18h</span></header>' +
        (grande && novos > 0 ? '<p class="of-desde" role="status">Desde a sua última visita: <b>+' + novos + '</b> ' + (novos === 1 ? 'voto' : 'votos') + '</p>' : '') +
        '<section class="of-painel of-part" aria-label="Participação"><div class="grande"><b' + (novos ? ' class="enq-brilha"' : '') + '>' + agora.n + '</b><span>de ' + D.total + ' votaram</span><em>' + pct(agora.n, D.total) + '%</em></div>' +
          '<span class="enq-barra geral"><i style="width:' + (antes.n / D.total * 100) + '%" data-w="' + (agora.n / D.total * 100) + '"></i></span>' +
          '<ul class="of-grupos">' + GRUPOS.map(function (g) { var a = agora.grupos[g[0]], b = antes.grupos[g[0]]; return '<li><span>' + g[1] + '</span><span class="enq-barra"><i style="width:' + (b[0] / b[1] * 100) + '%" data-w="' + (a[0] / a[1] * 100) + '"></i></span><b' + (a[0] !== b[0] ? ' class="enq-brilha"' : '') + '>' + a[0] + ' de ' + a[1] + '</b></li>'; }).join('') + '</ul></section>' +
        '<div class="of-rank">' + [['op', 'Destaque operacional'], ['adm', 'Destaque administrativo']].map(function (c) {
          return '<section class="of-painel" data-cat="' + c[0] + '"><header><h3>' + c[1] + '</h3><small>Apuração parcial</small></header><ol' + (v.todos[c[0]] ? ' class="todos"' : '') + '>' + rank(c[0], agora[c[0]], antes[c[0]]) + '</ol>' +
            '<button type="button" class="of-ver" data-ver="' + c[0] + '">' + (v.todos[c[0]] ? 'Ver só os 10 primeiros' : 'Ver todos') + '</button></section>'; }).join('') + '</div>' +
        '<div class="of-baixo"><section class="of-painel of-faltam"><header><h3>Ainda não votaram <span class="n">' + (D.total - agora.n) + '</span></h3><button type="button" class="of-copiar" data-copiar>Copiar a lista</button>' +
            '<div class="of-filtro" role="group" aria-label="Unidade">' + [['todas', 'Todas']].concat(GRUPOS).map(function (g) { return '<button type="button" data-grupo="' + g[0] + '" aria-pressed="' + (v.grupo === g[0]) + '">' + g[1] + '</button>'; }).join('') + '</div><span class="of-copiou" role="status"></span></header>' +
            '<div class="of-rol"><ul>' + listaFaltam() + '</ul></div></section>' +
          '<section class="of-painel of-votos"><header><h3>Votos</h3><label class="enq-busca">' + LUPA + '<input type="search" placeholder="Buscar por um nome" aria-label="Buscar por um nome" value="' + v.busca.replace(/"/g, '') + '"></label></header>' +
            '<div class="of-rol"><table><thead><tr><th scope="col">Quem votou</th><th scope="col">Operacional</th><th scope="col">Administrativo</th><th scope="col">Quando</th></tr></thead><tbody>' + tabela(antes === agora ? null : antes) + '</tbody></table></div></section></div></div>';
    }
    function andar(grande) {   // da fotografia antiga até o estado de agora: as barras crescem e os militares trocam de posição
      var antes = v.visto, agora = foto(), lugares = {};
      raiz.querySelectorAll('.of-rank li').forEach(function (li) { lugares[li.dataset.id] = li.getBoundingClientRect(); });
      desenhar(agora, antes, grande); v.visto = agora;
      var dur = grande ? 1100 : 600;
      if (!calmo()) raiz.querySelectorAll('.of-rank li').forEach(function (li) {
        var a = lugares[li.dataset.id], d = li.getBoundingClientRect();
        if (!a) { li.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur }); return; }
        if (a.top !== d.top || a.left !== d.left) li.animate([{ transform: 'translate(' + (a.left - d.left) + 'px,' + (a.top - d.top) + 'px)', zIndex: 2, background: '#26303A' }, { transform: 'none', zIndex: 2, background: '#161C22' }], { duration: dur, easing: 'cubic-bezier(.2,.8,.2,1)' });
      });
      requestAnimationFrame(function () { requestAnimationFrame(function () { raiz.querySelectorAll('.enq-barra i[data-w]').forEach(function (i) { i.style.width = i.dataset.w + '%'; }); }); });
    }
    if (!raiz.dataset.pronto) {
      raiz.dataset.pronto = '1';
      raiz.addEventListener('click', function (e) {
        var t = e.target;
        if (t.closest('a[href="#oficiais"]')) { e.preventDefault(); return; }
        var ver = t.closest('[data-ver]'); if (ver) { v.todos[ver.dataset.ver] = !v.todos[ver.dataset.ver]; desenhar(v.visto); return; }
        var g = t.closest('[data-grupo]');
        if (g) { v.grupo = g.dataset.grupo; raiz.querySelector('.of-faltam ul').innerHTML = listaFaltam(); raiz.querySelectorAll('[data-grupo]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === g)); }); return; }
        if (t.closest('[data-copiar]')) {
          var l = faltam(), aviso = raiz.querySelector('.of-copiou');
          var texto = 'Ainda não votaram nos destaques do 2º GB:\n' + l.map(function (m) { return m.grad + ' ' + m.nome + ' (' + m.uni + ')' + (m.conta === 'sem' ? ', sem conta' : m.conta === 'nao' ? ', conta não ativada' : ''); }).join('\n');
          var ok = function () { aviso.textContent = 'Lista copiada: ' + l.length + (l.length === 1 ? ' nome.' : ' nomes.'); }, nao = function () { aviso.textContent = 'Não deu para copiar por aqui. Selecione os nomes na lista.'; };
          try { navigator.clipboard.writeText(texto).then(ok, nao); } catch (x) { nao(); }
        }
      });
      raiz.addEventListener('input', function (e) {
        if (!e.target.closest('.of-votos')) return;
        v.busca = e.target.value; raiz.querySelector('.of-votos tbody').innerHTML = tabela(null);
      });
      D.ouvir(function () { if (!v.fora) andar(false); });
    }
    raiz._sairEVoltar = function (novos) {   // simula a saída: a fotografia fica guardada; na volta, a tela anda até o estado de agora
      if (v.fora) return; v.fora = true;
      var veu = document.createElement('div'); veu.className = 'of-fora'; veu.textContent = 'Você saiu desta tela. Enquanto isso, chegaram votos novos.';
      raiz.style.position = 'relative'; raiz.appendChild(veu);
      setTimeout(function () { veu.remove(); v.fora = false; setTimeout(function () { andar(true); }, calmo() ? 0 : 650); }, 1500);
    };
    desenhar(v.visto);
    requestAnimationFrame(function () { raiz.querySelectorAll('.enq-barra i[data-w]').forEach(function (i) { i.style.width = i.dataset.w + '%'; }); });
  }

  window.Enquete = { votar: votar, cartao: cartao, estadoDoCartao: estadoDoCartao, apagar: apagar, oficiais: oficiais, dados: D };
})();
