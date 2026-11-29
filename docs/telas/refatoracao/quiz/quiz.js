// A simulação do quiz ao vivo (Manual): três telas que andam juntas. Quem conduz libera e avança; o militar (CB ALMEIDA) responde no celular;
// a tela projetada mostra a pergunta, as respostas e o placar. Os outros jogadores respondem sozinhos. Perguntas e nomes são de exemplo.
(function () {
  'use strict';
  var FORMAS = {
    A: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2 19 18H1z"/></svg>',
    B: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1 19 10 10 19 1 10z"/></svg>',
    C: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9"/></svg>',
    D: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="16" height="16" rx="2"/></svg>'
  };
  var COR = { A: '#8E1B1B', B: '#1F5F7A', C: '#9A6712', D: '#3B4757' };
  var PERGUNTAS = [
    { t: 'Ao avistar uma vítima de afogamento, qual é o primeiro passo?', alts: { A: 'Entrar na água na hora', B: 'Avaliar a cena e acionar o socorro', C: 'Tirar o fardamento', D: 'Gritar para a vítima nadar' }, certa: 'B', tempo: 20 },
    { t: 'Verdadeiro ou falso: a vítima em pânico deve ser abordada de frente.', alts: { A: 'Verdadeiro', B: 'Falso' }, certa: 'B', tempo: 15 },
    { t: 'O que levar na aproximação, sempre que possível?', alts: { A: 'Nada, para nadar mais rápido', B: 'O rádio', C: 'Um flutuador', D: 'A prancha longa' }, certa: 'C', tempo: 20 }
  ];
  var EQUIPES = [ { id: 'abt', nome: 'ABT', gente: ['2º SGT RAMALHO', 'CB ALMEIDA', 'SD CORREIA', 'CB TAVARES'] },
                  { id: 'aph', nome: 'APH', gente: ['3º SGT NUNES', 'SD BRAGA', 'CB SANTANA', 'SD DUARTE'] },
                  { id: 'apo', nome: 'Apoio', gente: ['1º SGT FALCÃO', 'CB LIMA', 'SD PEIXOTO', 'SD MACEDO'] } ];
  var EU = 'CB ALMEIDA';
  var TODOS = []; EQUIPES.forEach(function (e) { e.gente.forEach(function (n) { TODOS.push({ n: n, eq: e.id }); }); });
  function eqDe(n) { return TODOS.filter(function (x) { return x.n === n; })[0].eq; }
  function nomeEq(id) { return EQUIPES.filter(function (e) { return e.id === id; })[0].nome; }
  // as respostas dos outros: de exemplo, sempre as mesmas (quem, alternativa, segundos)
  function semente(i) { var x = Math.sin(i * 9301 + 49297) * 233280; return x - Math.floor(x); }

  function montar(alvos) {
    var st;
    function zerar() { st = { fase: 'espera', q: -1, t: 0, resp: {}, pontos: {}, seq: {}, acertos: {}, relogio: null, ultimo: {} }; TODOS.forEach(function (x) { st.pontos[x.n] = 0; st.seq[x.n] = 0; st.acertos[x.n] = 0; }); }
    zerar();
    var P = function () { return PERGUNTAS[st.q]; };
    var restante = function () { return Math.max(0, P().tempo - st.t); };
    function respondeu() { return Object.keys(st.resp).length; }

    function liberar(i) {
      st.fase = 'pergunta'; st.q = i; st.t = 0; st.resp = {}; st.ultimo = {};
      // os outros respondem em tempos de exemplo
      TODOS.forEach(function (x, k) {
        if (x.n === EU) return;
        var r = semente(k + i * 17), quando = 2 + r * (P().tempo - 5), letras = Object.keys(P().alts);
        var alt = r < .72 ? P().certa : letras[Math.floor(semente(k * 3 + i) * letras.length)];
        x.quando = quando; x.alt = alt;
      });
      clearInterval(st.relogio);
      st.relogio = setInterval(function () {
        st.t += .25;
        TODOS.forEach(function (x) { if (x.n !== EU && !st.resp[x.n] && st.t >= x.quando) st.resp[x.n] = { alt: x.alt, t: x.quando }; });
        if (restante() <= 0 || respondeu() === TODOS.length) mostrar(); else desenhar();
      }, 250);
      desenhar();
    }
    function mostrar() {
      clearInterval(st.relogio); st.fase = 'respostas';
      // pontos: acertar vale até 1000, mais para quem responde rápido; 3 seguidas dão +200 (linha pressurizada)
      TODOS.forEach(function (x) {
        var r = st.resp[x.n], ok = r && r.alt === P().certa, g = 0;
        if (ok) { g = Math.round(1000 - 500 * (r.t / P().tempo)); st.seq[x.n]++; st.acertos[x.n]++; if (st.seq[x.n] >= 3) g += 200; } else st.seq[x.n] = 0;
        st.pontos[x.n] += g; st.ultimo[x.n] = { ok: ok, g: g, deu: !!r };
      });
      desenhar();
    }
    function pressao(eq) {   // a pressão da linha: a média de pontos da equipe, em escala de 0 a 100
      var g = TODOS.filter(function (x) { return x.eq === eq; }), soma = g.reduce(function (s, x) { return s + st.pontos[x.n]; }, 0);
      return Math.round(soma / g.length / (PERGUNTAS.length * 1100) * 100);
    }
    function ranking() { return TODOS.slice().sort(function (a, b) { return st.pontos[b.n] - st.pontos[a.n]; }); }

    /* ---- o celular de quem conduz ---- */
    function conducao() {
      var f = st.fase, n = st.q + 1, total = PERGUNTAS.length, acao = '', info = '';
      if (f === 'espera') { info = '<li>Quem está de serviço às 14h entra sozinho, pelo sistema.</li>'; acao = '<button type="button" class="botao principal" data-c="liberar">Liberar o questionário</button>'; }
      else if (f === 'pergunta') acao = '<button type="button" class="botao principal" data-c="mostrar">Mostrar as respostas agora</button>';
      else if (f === 'respostas') acao = '<button type="button" class="botao principal" data-c="placar">Mostrar o placar</button>';
      else if (f === 'placar') acao = n < total ? '<button type="button" class="botao principal" data-c="proxima">Próxima pergunta</button>' : '<button type="button" class="botao principal" data-c="fim">Mostrar o pódio</button>';
      else acao = '<button type="button" class="botao secundario" data-c="zerar">Recomeçar a simulação</button>';
      var fases = { espera: 'Na sala, esperando', pergunta: 'Pergunta ' + n + ' de ' + total + ' no ar', respostas: 'Respostas da pergunta ' + n, placar: 'Placar depois da pergunta ' + n, fim: 'Encerrado' };
      return '<div class="qz-topo"><b>Conduzir o quiz</b><span class="eq">1º SGT FALCÃO</span></div><div class="qz-meio" style="justify-content:flex-start">' +
        '<div><p class="qz-sub">Salvamento aquático · 3 perguntas</p><p class="qz-grande" style="margin-top:4px">' + fases[st.fase] + '</p></div>' +
        '<div class="qz-estado"><div class="linha"><span>Na sala</span><b>' + TODOS.length + ' de ' + TODOS.length + '</b></div>' +
          (f === 'pergunta' ? '<div class="linha"><span>Responderam</span><b>' + respondeu() + ' de ' + TODOS.length + '</b></div><div class="linha"><span>Tempo</span><b>' + Math.ceil(restante()) + ' s</b></div>' : '') +
          (f === 'espera' ? '<ul class="qz-sala">' + TODOS.map(function (x) { return '<li>' + x.n.split(' ').pop() + '</li>'; }).join('') + '</ul>' : '') + '</div>' +
        (info ? '<ul class="qz-sub" style="font-size:var(--t13)">' + info + '</ul>' : '') +
        '<div class="qz-acao">' + acao + (f !== 'fim' && f !== 'espera' ? '<button type="button" class="botao discreto" data-c="encerrar">Encerrar agora</button>' : '') + '</div></div>';
    }
    /* ---- o celular do militar ---- */
    function militar() {
      var f = st.fase, topo = '<div class="qz-topo"><b>Quiz da instrução</b><span class="eq"><span class="qz-eq" style="--eq:#C23B2F"><i></i>Equipe ' + nomeEq(eqDe(EU)) + '</span></span></div>';
      var corpo = '';
      if (f === 'espera') corpo = '<p class="qz-grande">Você está na sala.</p><p class="qz-sub">Salvamento aquático. O instrutor libera as perguntas quando todos estiverem prontos.</p><p class="qz-sub">Sua equipe é a da sua guarnição de hoje.</p>';
      else if (f === 'pergunta') {
        var minha = st.resp[EU], p = P(), frac = restante() / p.tempo;
        corpo = '<div class="qz-tempo' + (restante() <= 5 ? ' pouco' : '') + '" role="timer" aria-label="' + Math.ceil(restante()) + ' segundos"><i style="width:' + (frac * 100) + '%"></i></div>' +
          '<p style="font:600 var(--t17)/22px var(--cond)">' + p.t + '</p><div class="qz-alts">' + Object.keys(p.alts).map(function (l) {
            return '<button type="button" class="qz-alt' + (minha && minha.alt === l ? ' minha' : '') + '" style="--alt:' + COR[l] + '" data-alt="' + l + '"' + (minha ? ' disabled' : '') + '><span class="forma">' + FORMAS[l] + '</span>' + p.alts[l] + '</button>'; }).join('') + '</div>' +
          (minha ? '<p class="qz-sub" style="text-align:center">Resposta enviada. Espere o tempo acabar.</p>' : '');
      } else if (f === 'respostas') {
        var u = st.ultimo[EU], p2 = P();
        corpo = '<div class="qz-resultado">' + (u.ok ? '<span class="qz-selo certo"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17 19 7"/></svg></span><p class="qz-pontos">+' + u.g + '</p><p class="qz-sub">Certo!</p>' + (st.seq[EU] >= 2 ? '<span class="qz-seq">' + st.seq[EU] + ' seguidas' + (st.seq[EU] >= 3 ? ': linha pressurizada, +200' : '') + '</span>' : '')
          : '<span class="qz-selo errado"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></span><p class="qz-grande">' + (u.deu ? 'Não foi desta vez' : 'O tempo acabou') + '</p><p class="qz-sub">A certa era: <b>' + p2.alts[p2.certa] + '</b></p>') + '</div>';
      } else if (f === 'placar') {
        var pos = ranking().map(function (x) { return x.n; }).indexOf(EU) + 1;
        corpo = '<div class="qz-resultado"><p class="qz-sub">Você está em</p><p class="qz-pontos">' + pos + 'º</p><p class="qz-sub">' + st.pontos[EU] + ' pontos. Olhe a tela: a pressão da sua equipe está lá.</p></div>';
      } else {
        corpo = '<div class="qz-resultado"><p class="qz-sub">Fim do quiz</p><p class="qz-pontos">' + (ranking().map(function (x) { return x.n; }).indexOf(EU) + 1) + 'º lugar</p><p class="qz-sub">Você acertou ' + st.acertos[EU] + ' de ' + PERGUNTAS.length + '. O que você errou volta na revisão da semana.</p></div>';
      }
      return topo + '<div class="qz-meio">' + corpo + '</div>';
    }
    /* ---- a tela projetada ---- */
    function projetor() {
      var f = st.fase, cab = '<div class="qz-pcab"><b>Quiz · Salvamento aquático</b><span>' + (f === 'fim' ? 'Resultado final' : st.q >= 0 ? 'Pergunta ' + (st.q + 1) + ' de ' + PERGUNTAS.length : 'Sala aberta') + '</span><span class="dir">1ª SB · quinta, 3/12</span></div>';
      if (f === 'espera') return cab + '<p class="qz-pq">Todos na sala. Em instantes, a primeira pergunta.</p><div class="qz-espera-lista">' + EQUIPES.map(function (e) { return '<div><h4>' + e.nome + '</h4><ul>' + e.gente.map(function (n) { return '<li>' + n + '</li>'; }).join('') + '</ul></div>'; }).join('') + '</div>';
      if (f === 'pergunta') {
        var p = P(), r = restante(), circ = 2 * Math.PI * 44;
        return cab + '<p class="qz-pq">' + p.t + '</p><div class="qz-relogio' + (r <= 5 ? ' pouco' : '') + '"><svg viewBox="0 0 100 100"><circle class="fundo" cx="50" cy="50" r="44"/><circle class="arco" cx="50" cy="50" r="44" stroke-dasharray="' + circ + '" stroke-dashoffset="' + (circ * (1 - r / p.tempo)) + '"/></svg><b>' + Math.ceil(r) + '</b></div>' +
          '<p class="qz-contador"><b>' + respondeu() + '</b> de ' + TODOS.length + ' responderam</p>' +
          '<div class="qz-palts">' + Object.keys(p.alts).map(function (l) { return '<div class="qz-palt" style="--alt:' + COR[l] + '">' + FORMAS[l] + p.alts[l] + '</div>'; }).join('') + '</div>';
      }
      if (f === 'respostas') {
        var p2 = P(), cont = {}; Object.keys(p2.alts).forEach(function (l) { cont[l] = 0; }); Object.keys(st.resp).forEach(function (n) { cont[st.resp[n].alt]++; });
        var acertos = cont[p2.certa], maior = Math.max.apply(null, Object.keys(cont).map(function (l) { return cont[l]; })) || 1;
        return cab + '<p class="qz-pq">' + p2.t + '</p><p class="qz-contador"><b>' + acertos + '</b> de ' + TODOS.length + ' acertaram</p>' +
          '<div class="qz-palts">' + Object.keys(p2.alts).map(function (l) { return '<div class="qz-palt' + (l === p2.certa ? '' : ' apaga') + '" style="--alt:' + COR[l] + '">' + FORMAS[l] + '<span style="flex:none;max-width:45%">' + p2.alts[l] + '</span><span class="barra"><i style="width:' + (cont[l] / maior * 100) + '%"></i></span><span class="n">' + cont[l] + '</span></div>'; }).join('') + '</div>';
      }
      if (f === 'placar') {
        return cab + '<p class="qz-pq" style="font-size:2.6cqw">A pressão de cada guarnição</p><div class="qz-equipes">' + EQUIPES.map(function (e) { var ps = pressao(e.id); return '<div class="qz-linha"><span><b>' + e.nome + '</b><small>' + e.gente.length + ' na linha</small></span><span class="qz-mang"><i style="width:calc(' + ps + '% - .9cqw)"></i><span class="marcas"></span></span><span class="psi">' + ps + '<small>de pressão</small></span></div>'; }).join('') + '</div>' +
          '<ol class="qz-top">' + ranking().slice(0, 5).map(function (x, i) { return '<li><span class="pos">' + (i + 1) + 'º</span><b>' + x.n.split(' ').pop() + '</b>' + st.pontos[x.n] + (st.seq[x.n] >= 3 ? ' · em linha' : '') + '</li>'; }).join('') + '</ol>';
      }
      var r3 = ranking(), venc = EQUIPES.slice().sort(function (a, b) { return pressao(b.id) - pressao(a.id); })[0];
      var degrau = function (x, pos, h) { return '<div class="qz-degrau"><b>' + x.n.split(' ').pop() + '</b><small>' + st.pontos[x.n] + ' pontos</small><span class="bloco" style="height:' + h + 'cqw">' + pos + '</span></div>'; };
      return cab + '<p class="qz-pq">Linha mais pressurizada: ' + venc.nome + '.</p><div class="qz-podio">' + degrau(r3[1], 2, 9) + degrau(r3[0], 1, 13) + degrau(r3[2], 3, 6) + '</div>';
    }

    function desenhar() {
      alvos.conducao.innerHTML = conducao(); alvos.militar.innerHTML = militar(); alvos.projetor.innerHTML = '<div>' + projetor() + '</div>';
    }
    alvos.conducao.addEventListener('click', function (e) {
      var b = e.target.closest('[data-c]'); if (!b) return; var c = b.dataset.c;
      if (c === 'liberar') liberar(0); else if (c === 'mostrar') mostrar(); else if (c === 'placar') { st.fase = 'placar'; desenhar(); }
      else if (c === 'proxima') liberar(st.q + 1); else if (c === 'fim' || c === 'encerrar') { clearInterval(st.relogio); if (st.fase === 'pergunta') mostrar(); st.fase = 'fim'; desenhar(); }
      else if (c === 'zerar') { zerar(); desenhar(); }
    });
    alvos.militar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-alt]'); if (!b || st.fase !== 'pergunta' || st.resp[EU]) return;
      st.resp[EU] = { alt: b.dataset.alt, t: st.t }; desenhar();
    });
    desenhar();
    return { ir: function (fase) {   // para as fotos do Manual
      zerar(); if (fase === 'espera') return desenhar();
      liberar(0); clearInterval(st.relogio); st.t = 8; TODOS.forEach(function (x) { if (x.n !== EU && x.quando <= 8) st.resp[x.n] = { alt: x.alt, t: x.quando }; }); st.resp[EU] = { alt: 'B', t: 4 };
      if (fase === 'pergunta') return desenhar();
      mostrar(); if (fase === 'respostas') return;
      st.fase = 'placar'; if (fase === 'placar') return desenhar();
      st.fase = 'fim'; desenhar();
    } };
  }
  window.Quiz = { montar: montar };
})();
