// O roteiro do vídeo "Permutas pela Grade geral (escalante e gestor)", passo a passo. Parte do roteiro da UNIVERSIDADE (28/12/2026) e das decisões do usuário do mesmo dia; a lista está em roteiro.md.
// Cenário (api/semente-permutas.ts): 1ª SB, janeiro de 2027, escala Ordinário publicada. O SD BRITO e o SD LOPES são da equipe Alfa (Pronto nos dias 13 e 17); o CB FARIAS e o SD NERY, da Bravo (dias 15 e 19).
// Os quatro são combatentes do Incêndio. O CB HONORIO tem uma diária do Bioma de 8 h no dia 14: é o serviço hachurado com "Duração diferente.".
// Quem grava: o CB MOURA (auxiliar administrativo, escalante) até a cena 3; o 1º TEN ARRUDA (gestor da 1ª SB) da cena 4 em diante.
window.montaRoteiro = function (R) {
  var cl = function (x) { return Math.max(0, Math.min(1, x)); };
  var suav = function (x) { x = cl(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var q = function (s) { return function () { return R.q(s); }; };
  var bt = function (txt) { return function () { return R.texto(txt, 'button'); }; };

  // a Grade geral
  var cartao = q('[data-grade]'), caixa = q('[data-rolagem="grade"]');
  var permutas = q('[data-botao-permutas]'), registrar = q('[data-registrar-permuta]');
  var faixa = q('section[aria-label="Escolha na grade"]');
  var naFaixa = function (txt) { return function () { var f = faixa(); return !!f && f.textContent.indexOf(txt) >= 0; }; };
  /** A célula de um militar num dia (em qualquer modo da Grade). */
  var cel = function (quem, n) { return function () { return R.q('[aria-label^="' + quem + ', dia ' + n + ':"]'); }; };
  /** O quadradinho de um serviço, na escolha da permuta (cada serviço vira um botão). */
  var servico = function (s, quem, n) { return function () { return R.q('button[aria-label^="' + s + ', ' + quem + ', dia ' + n + ':"]'); }; };
  /** O quadradinho de um serviço (a letra do turno) dentro do dia de um militar, fora da escolha da permuta: o clique e o destaque vão no serviço, e não no dia inteiro (revisão do usuário, 28/12). */
  var quad = function (quem, n, letra) { return function () { var c = cel(quem, n)(); return c ? Array.from(c.querySelectorAll('[data-bloco]')).filter(function (e) { return e.firstChild && String(e.firstChild.nodeValue || '').trim() === letra; })[0] || null : null; }; };
  var nome = function (quem) { return function () { var c = cel(quem, 1)(); return c ? c.closest('tr').querySelector('th') : null; }; };
  var varios = function () { var fs = arguments; return function () { return Array.prototype.map.call(fs, function (f) { return f(); }); }; };
  /** A página sobe até o cartão da Grade ficar no alto: sobram mais linhas à vista acima da legenda. */
  var sobe = function () {
    var g = cartao(); if (!g) return null;
    var cab = R.qq('header').filter(function (h) { return /sticky|fixed/.test(R.W().getComputedStyle(h).position); })[0], topo = cab ? cab.getBoundingClientRect().bottom : 0;
    return Math.max(0, Math.round(R.W().scrollY + g.getBoundingClientRect().top - topo - 6));
  };
  /** A página sobe só o que falta para `alvo` sair de trás da faixa da legenda (os botões do pé de um painel alto). */
  var mostra = function (alvo) { return function () { var e = alvo(); if (!e) return null; var falta = e.getBoundingClientRect().bottom - 622; return falta > 0 ? Math.round(R.W().scrollY + falta) : null; }; };
  /** A câmera chega perto das quatro linhas da história (com os nomes e os dias 1 a 16). */
  var deperto = function (o, ate, quanto) { o = o || {}; o.perto = quanto || 1.35; o.camera = varios(cantoDosDias, nome('SD LOPES'), cel('CB FARIAS', ate || 16)); return o; };
  /** O canto de cima do cabeçalho dos dias (só o lugar): com ele, a câmera de perto mostra os dias e a faixa da Grade logo acima. Vai na frente da lista: o cena.js corta os lugares pela caixa de rolagem do primeiro. */
  var cantoDosDias = function () { var c = caixa(), h = c ? c.querySelector('thead th') : null; if (!h) return null; var b = h.getBoundingClientRect(); return { getBoundingClientRect: function () { return { left: b.left, right: b.left + 8, top: b.top, bottom: b.top + 8 }; } }; };
  /** A Grade rola por dentro até a linha de `quem` ficar `folga` linhas abaixo do cabeçalho dos dias. Devolve o `cada` do passo. */
  var desce = function (quem, folga) {
    var de = null;
    return function (dt) {
      var c = caixa(), th = nome(quem)(); if (!c || !th) return;
      // o lugar da linha é medido a cada quadro: se a Grade se mexer sozinha no meio do passo (o foco que volta a um botão), o fim continua certo
      // o cabeçalho dos dias gruda pelas células (o thead rola junto com as linhas): a medida é pela célula
      var para = Math.max(0, c.scrollTop + th.getBoundingClientRect().top - c.querySelector('thead th').getBoundingClientRect().bottom - (folga || 0) * th.getBoundingClientRect().height);
      if (de === null) de = c.scrollTop;
      c.scrollTop = de + (para - de) * suav(dt / .8);
    };
  };
  /** A Grade rola para o lado até o dia `n` ser o primeiro à vista. */
  var praOLado = function (n) { return function () { var c = caixa(); if (!c) return null; var a = c.querySelector('thead th:nth-child(2)'), b = c.querySelector('thead th:nth-child(3)'); return [c, (n - 1) * (b.getBoundingClientRect().left - a.getBoundingClientRect().left)]; }; };

  // a janela "Registrar permuta"
  var janela = q('[role="dialog"]');
  var naJanela = function (sel) { return function () { var j = janela(); return j ? j.querySelector(sel) : null; }; };
  var botaoDaJanela = function (txt) { return function () { return R.texto(txt, 'button', janela()); }; };
  var enviar = botaoDaJanela('Registrar e enviar ao gestor');
  // o painel do dia e o painel da permuta
  var doDia = function (s) { return R.q('li[aria-label^="' + s + ',"]'); };
  var permutar = function (s) { return function () { var li = doDia(s); return li ? R.texto('Permutar', 'button', li) : null; }; };
  var painel = q('aside[aria-label^="Permuta "]');
  var noPainel = function (txt) { return function () { return R.texto(txt, 'button', painel()); }; };
  var diz = function () { var ts = arguments; return function () { var p = painel(); return !!p && Array.prototype.every.call(ts, function (t) { return p.textContent.indexOf(t) >= 0; }); }; };
  var conta = function () { var e = R.com('MOURA', 'button') || R.com('ARRUDA', 'button'); return e; };

  // ---------- 1 ----------
  R.cap('O que é a permuta');
  R.diz('Permuta é a troca de dois serviços entre dois militares, no mesmo mês.');
  R.diz('Quem escala registra a permuta, e o gestor da unidade autoriza. Aqui, quem escala é o CB MOURA, da 1ª SB.', { foco: conta });

  // ---------- 2 ----------
  R.cap('Registrar pela Grade geral');
  R.diz('Na Grade geral, clique em Permutas.', { curto: true, foco: permutas });
  R.toca(permutas, { espera: function () { return !!registrar(); } });
  R.diz('No modo Permutas, só os serviços que estão numa permuta ficam acesos. Ainda não há nenhuma.', { foco: caixa, semRolar: true });
  R.diz('Clique em Registrar permuta.', { curto: true, foco: registrar });
  R.toca(registrar, { espera: naFaixa('Clique no serviço que sai.') });
  R.diz('A faixa pede o serviço que sai.', { rola: sobe, cada: desce('SD LOPES'), foco: faixa });
  R.diz('É o Pronto A do SD BRITO, na quarta-feira, dia 13.', { curto: true, foco: servico('Pronto A', 'SD BRITO', 13), margem: 7 });
  R.toca(servico('Pronto A', 'SD BRITO', 13), { espera: naFaixa('Agora o serviço do colega.') });
  R.diz('Agora a faixa pede o serviço do colega. Os que podem trocar continuam acesos.', { foco: faixa });
  R.passa(servico('Bioma B', 'CB HONORIO', 14), deperto({ texto: 'O que não pode trocar fica hachurado. Pare o mouse nele e a dica diz por quê: aqui, a duração é diferente.', dur: 9 }));
  R.diz('A troca é sempre entre serviços de mesma duração. Serviço ou função diferente, só se a unidade permitir.', deperto());
  R.diz('O colega é o CB FARIAS, com o Pronto A da sexta-feira, dia 15.', deperto({ curto: true, foco: servico('Pronto A', 'CB FARIAS', 15), margem: 7 }));
  R.toca(servico('Pronto A', 'CB FARIAS', 15), deperto({ espera: function () { return !!naJanela('#motivo-da-permuta')(); } }));
  R.diz('A janela abre com os dois serviços: o BRITO deixa a quarta e assume a sexta, e o FARIAS faz o contrário.', { foco: naJanela('ul[aria-label="Os dois serviços"]') });
  R.diz('Trocar volta à Grade, para escolher outro serviço.', { foco: botaoDaJanela('Trocar') });
  R.diz('O sistema confere as regras a cada escolha: mesmo mês, mesmo serviço e mesma duração.', { foco: naJanela('ul[aria-label="Conferência"]') });
  R.diz('Escreva o motivo: ele é obrigatório.', { curto: true, foco: naJanela('#motivo-da-permuta') });
  R.digita(naJanela('#motivo-da-permuta'), 'Consulta médica.');
  R.diz('O número SEI do documento é opcional e pode ser informado depois.', { foco: naJanela('#sei-da-permuta') });
  R.diz('Clique em Registrar e enviar ao gestor.', { curto: true, foco: enviar });
  R.toca(enviar, { espera: function () { return !janela(); } });
  R.diz('A permuta está registrada e espera o gestor.', { rola: sobe, cada: desce('SD LOPES') });
  R.diz('Os dois serviços ficam tracejados: a Grade só muda quando o gestor autorizar.', deperto({ foco: varios(quad('SD BRITO', 13, 'A'), quad('CB FARIAS', 15, 'A')), margem: 9 }));

  // ---------- 3 ----------
  R.cap('O caminho mais rápido');
  R.diz('Quando você já sabe quem são os dois militares, há um caminho mais rápido. Primeiro, saia do modo Permutas.', { curto: true, foco: permutas });
  R.toca(permutas, { espera: function () { return !registrar(); } });
  R.diz('Em Buscar militar, digite o nome de quem deixa o serviço.', { curto: true, foco: q('#gg-busca') });
  R.digita(q('#gg-busca'), 'lopes', { espera: function () { return R.qq('[aria-label*=", dia 17:"]').length === 1; } });
  R.diz('Em Buscar outro militar, digite o nome do colega.', { curto: true, foco: q('#gg-busca2') });
  R.digita(q('#gg-busca2'), 'nery', { espera: function () { return R.qq('[aria-label*=", dia 17:"]').length === 2; } });
  R.diz('A Grade fica só com os dois, um embaixo do outro.', { foco: caixa });
  R.diz('Clique no serviço que sai: o Pronto B do SD LOPES, no domingo, dia 17.', { curto: true, foco: quad('SD LOPES', 17, 'B'), margem: 7 });
  R.toca(quad('SD LOPES', 17, 'B'), { espera: function () { return !!permutar('Pronto B')(); } });
  R.diz('O painel do dia abre ao lado. No Pronto B, clique em Permutar.', { curto: true, rola: mostra(function () { return doDia('Pronto B'); }), foco: function () { return doDia('Pronto B'); } });
  R.toca(permutar('Pronto B'), { espera: naFaixa('Agora o serviço do colega.') });
  R.diz('A Grade já pede o serviço do colega: o Pronto B do SD NERY, na terça-feira, dia 19.', { curto: true, foco: servico('Pronto B', 'SD NERY', 19), margem: 7 });
  R.toca(servico('Pronto B', 'SD NERY', 19), { espera: function () { return !!naJanela('#motivo-da-permuta')(); } });
  R.diz('A janela é a mesma. Escreva o motivo e clique em Registrar e enviar ao gestor.', { curto: true, foco: naJanela('ul[aria-label="Os dois serviços"]') });
  R.digita(naJanela('#motivo-da-permuta'), 'Curso.');
  R.toca(enviar, { espera: function () { return !janela(); } });
  R.diz('Pronto: a segunda permuta também espera o gestor.');

  // ---------- 4 ----------
  R.cap('O gestor autoriza');
  R.conta('arruda@exemplo.test', {
    texto: 'Agora, o gestor da unidade: o 1º TEN ARRUDA.', quem: ['Agora entra', 'O gestor', '1º TEN ARRUDA, gestor da 1ª SB'], abre: '/grade?mes=2027-01',
    pronto: function () { return !!cel('SD BRITO', 13)() && !!permutas() && /2/.test(permutas().textContent); },
  });
  R.diz('No botão Permutas, o número mostra quantas esperam a decisão do gestor: são duas.', { foco: permutas, perto: 1.5 });
  R.toca(permutas, { espera: function () { return !!registrar(); } });
  R.diz('Os serviços tracejados são os das permutas que esperam.', { rola: sobe, cada: desce('SD LOPES'), foco: varios(cel('SD LOPES', 13), cel('SD NERY', 19)) });
  R.diz('Clique num serviço tracejado para abrir a permuta.', { curto: true, foco: quad('SD BRITO', 13, 'A'), margem: 7 });
  R.toca(quad('SD BRITO', 13, 'A'), { espera: function () { return !!painel(); } });
  R.diz('O painel mostra quem deixa e quem assume cada serviço, o motivo e quem registrou.', { rolaX: praOLado(9), foco: painel });
  R.diz('Clique em Autorizar.', { curto: true, foco: noPainel('Autorizar') });
  R.toca(noPainel('Autorizar'), { espera: diz('Autorizou') });
  R.diz('A situação passa a Autorizada, com o nome de quem autorizou.', { curto: true, foco: function () { var p = painel(); return p ? [p.querySelector('header'), R.com('Autorizou', 'dt', p)] : null; } });
  R.diz('Autorizada, a Grade troca os dois serviços: o BRITO passa para a sexta, dia 15, e o FARIAS, para a quarta, dia 13.', deperto({ foco: varios(cel('SD BRITO', 13), cel('CB FARIAS', 15)), margem: 8 }, 17, 1.5));
  R.diz('A marca no canto mostra que o serviço veio de uma permuta.', { foco: quad('SD BRITO', 15, 'A'), margem: 9, perto: 1.9, camera: varios(nome('SD BRITO'), cel('CB FARIAS', 16)) });

  // ---------- 5 ----------
  R.cap('O gestor recusa');
  R.diz('Abra a outra permuta: clique no serviço tracejado do SD LOPES.', { curto: true, foco: quad('SD LOPES', 17, 'B'), margem: 7 });
  R.toca(quad('SD LOPES', 17, 'B'), { espera: diz('LOPES', 'Aguardando') });
  R.diz('Para recusar, clique em Recusar.', { curto: true, foco: noPainel('Recusar') });
  R.toca(noPainel('Recusar'), { espera: function () { return !!R.q('#motivo-da-recusa'); } });
  R.diz('O motivo da recusa também é obrigatório.', { curto: true, rola: mostra(noPainel('Recusar')), foco: q('#motivo-da-recusa') });
  R.digita(q('#motivo-da-recusa'), 'Efetivo reduzido no dia 19.');
  R.toca(noPainel('Recusar'), { espera: diz('Recusou') });
  R.diz('Recusada, nada muda na Grade: cada um continua com o seu serviço.', { rola: sobe, foco: varios(cel('SD LOPES', 17), cel('SD NERY', 19)), margem: 8 });

  // ---------- 6 ----------
  R.cap('O gestor desfaz');
  R.diz('Se a troca não for mais acontecer, o gestor desfaz. Clique num serviço da permuta autorizada.', { curto: true, foco: quad('SD BRITO', 15, 'A'), margem: 7 });
  R.toca(quad('SD BRITO', 15, 'A'), { espera: diz('BRITO', 'Autorizou') });
  R.diz('Clique em Desfazer.', { curto: true, foco: noPainel('Desfazer') });
  R.toca(noPainel('Desfazer'), { espera: function () { return !!noPainel('Desfazer a permuta')(); } });
  R.diz('O sistema confere se dá para voltar atrás. Cada militar volta ao serviço e à função de antes.', { rola: mostra(noPainel('Desfazer a permuta')), foco: function () { return R.com('Cada militar volta', 'p', painel()); } });
  R.toca(noPainel('Desfazer a permuta'), { espera: diz('Desfez') });
  R.diz('Desfeita, a Grade volta a ser como era antes da permuta.', { rola: sobe, foco: varios(cel('SD BRITO', 13), cel('CB FARIAS', 15)), margem: 8 });

  // ---------- 7 ----------
  R.cap('Resumindo');
  R.diz('Resumindo: quem escala registra a permuta, pelo botão Permutas ou pelo Permutar do painel do dia. O gestor autoriza, recusa ou desfaz, e também pode registrar e autorizar de uma vez.', { dur: 12, rola: function () { return 0; }, foco: permutas });
};
