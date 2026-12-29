// O roteiro do vídeo "Grade geral, 1 de 3: ler a Grade", passo a passo. Parte do roteiro da UNIVERSIDADE (28/12/2026) e das decisões do usuário do mesmo dia; a lista está em roteiro.md.
// Cenário (api/semente-grade-geral.ts): 1ª SB, janeiro de 2027, com o relógio em 12/01/2027. Cada marca da Grade tem o seu militar:
// o SD DANTAS (férias de 10 a 19), o SD LOPES (o choque dos dias 8 e 9), o SD BRITO e o CB FARIAS (a permuta), o CB VIEIRA e o SD PAIVA (motoristas), o SD GOMES (externo),
// o 3º SGT TELES (serviço na 2ª SB, dia 14), o CB LACERDA (8 saldos de 6), o SD ITALO (PJES riscado) e o 2º SGT ROCHA (a nota). Só o escalante (CB MOURA) aparece.
window.montaRoteiro = function (R) {
  var cl = function (x) { return Math.max(0, Math.min(1, x)); };
  var suav = function (x) { x = cl(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var q = function (s) { return function () { return R.q(s); }; };
  var varios = function () { var fs = arguments; return function () { return Array.prototype.map.call(fs, function (f) { return f(); }); }; };

  // a Grade geral
  var cartao = q('[data-grade]'), caixa = q('[data-rolagem="grade"]');
  /** A célula de um militar num dia. */
  var cel = function (quem, n) { return function () { return R.q('[aria-label^="' + quem + ', dia ' + n + ':"]'); }; };
  /** O quadradinho de um serviço (a letra do turno) dentro do dia de um militar. */
  var quad = function (quem, n, letra) { return function () { var c = cel(quem, n)(); return c ? Array.from(c.querySelectorAll('[data-bloco]')).filter(function (e) { return e.firstChild && String(e.firstChild.nodeValue || '').trim() === letra; })[0] || null : null; }; };
  var linha = function (quem) { return function () { var c = cel(quem, 1)(); return c ? c.closest('tr') : null; }; };
  var nome = function (quem) { return function () { var l = linha(quem)(); return l ? l.querySelector('th') : null; }; };
  var noNome = function (quem, sel) { return function () { var t = nome(quem)(); return t ? t.querySelector(sel) : null; }; };
  var faixaDaEquipe = function (quem) { return function () { var l = linha(quem)(); for (l = l && l.previousElementSibling; l && !l.hasAttribute('data-grupo'); l = l.previousElementSibling); return l; }; };
  var daLegenda = function (txt) { return function () { return Array.from(R.qq('ul[data-legenda] li')).filter(function (li) { return li.textContent.trim().indexOf(txt) === 0; })[0] || null; }; };
  var diaNoAlto = function (n) { return function () { var c = caixa(); return c ? c.querySelector('thead th:nth-child(' + (n + 1) + ')') : null; }; };
  var doFim = function (quem, k) { return function () { var l = linha(quem)(); return l ? l.children[l.children.length - 2 + k] : null; }; };   // 0: PJES; 1: Diárias
  var cabecaDoFim = function (k) { return function () { var c = caixa(), hs = c ? c.querySelectorAll('thead th') : []; return hs.length ? hs[hs.length - 2 + k] : null; }; };

  /** A página sobe até o cartão da Grade encostar no cabeçalho do site: sobram mais linhas à vista acima da legenda. */
  /** A página sobe só o que falta para `alvo` sair de trás da faixa da legenda. */
  var mostra = function (alvo) { return function () { var e = alvo(); if (!e) return null; var falta = e.getBoundingClientRect().bottom - 622; return falta > 0 ? Math.round(R.W().scrollY + falta) : null; }; };
  var sobe = function () {
    var g = cartao(); if (!g) return null;
    var cab = R.qq('header').filter(function (h) { return /sticky|fixed/.test(R.W().getComputedStyle(h).position); })[0], topo = cab ? cab.getBoundingClientRect().bottom : 0;
    return Math.max(0, Math.round(R.W().scrollY + g.getBoundingClientRect().top - topo - 6));
  };
  /** A Grade rola por dentro até a linha de `quem` ficar `folga` linhas abaixo do cabeçalho dos dias. Devolve o `cada` do passo. */
  var desce = function (quem, folga) {
    var de = null;
    return function (dt) {
      var c = caixa(), th = nome(quem)(); if (!c || !th) return;
      var para = Math.max(0, c.scrollTop + th.getBoundingClientRect().top - c.querySelector('thead th').getBoundingClientRect().bottom - (folga || 0) * th.getBoundingClientRect().height);
      if (de === null) de = c.scrollTop;
      c.scrollTop = de + (para - de) * suav(dt / .8);
    };
  };
  /** A Grade rola para o lado até o dia `n` ser o primeiro à vista. */
  var praOLado = function (n) { return function () { var c = caixa(); if (!c) return null; var a = c.querySelector('thead th:nth-child(2)'), b = c.querySelector('thead th:nth-child(3)'); return [c, (n - 1) * (b.getBoundingClientRect().left - a.getBoundingClientRect().left)]; }; };
  /** O canto de cima do cabeçalho dos dias (só o lugar): com ele, a câmera de perto mostra os dias. Vai na frente da lista: o cena.js corta os lugares pela caixa de rolagem do primeiro. */
  var cantoDosDias = function () { var c = caixa(), h = c ? c.querySelector('thead th') : null; if (!h) return null; var b = h.getBoundingClientRect(); return { getBoundingClientRect: function () { return { left: b.left, right: b.left + 8, top: b.top, bottom: b.top + 8 }; } }; };
  /** A câmera chega perto: dos nomes até o dia `ate`, da linha `de` à linha `para`. */
  var perto = function (o, de, para, ate, quanto) { o = o || {}; o.perto = quanto || 1.35; o.camera = varios(cantoDosDias, nome(de), cel(para, ate)); return o; };
  /** O mouse de verdade para sobre o nome (a espiada das notas só abre com ele): o `cada` do passo. */
  var espia = function (quem) {
    var feito = 0;
    return function (dt) {
      var b = noNome(quem, 'button')(); if (!b) return;
      var r = b.getBoundingClientRect(), ev = function (tipo) { b.dispatchEvent(new (R.W().MouseEvent)(tipo, { bubbles: true, cancelable: true, view: R.W(), clientX: r.left + 60, clientY: r.top + r.height / 2 })); };
      if (dt >= 1.05 && feito < 1) { feito = 1; ev('mouseover'); ev('mouseenter'); ev('mousemove'); }
      if (dt >= 1.3 && feito < 2) { feito = 2; ev('mousemove'); }
    };
  };
  var largaOMouse = function (quem) { return function () { var b = noNome(quem, 'button')(), c = caixa(); if (b) b.dispatchEvent(new (R.W().MouseEvent)('mouseout', { bubbles: true, view: R.W() })); if (c) c.dispatchEvent(new (R.W().MouseEvent)('mouseleave', { bubbles: false, view: R.W() })); }; };
  var espiada = function () { return R.com('Clique no nome para abrir a ficha', 'footer'); };

  // ---------- 1 ----------
  R.cap('O desenho da Grade');
  R.diz('A Grade geral mostra o mês inteiro numa tela só. Primeiro, vamos aprender a ler cada cor e cada marca.');
  R.diz('Cada linha é um militar, e cada coluna é um dia.', { rola: sobe, foco: varios(diaNoAlto(5), cel('SD BRITO', 21)) });
  R.diz('O nome fica preso à esquerda enquanto você rola para os lados.', { foco: varios(nome('2º SGT ROCHA'), nome('SD BRITO')), rolaX: praOLado(11) });
  R.diz('As faixas separam as equipes.', { curto: true, foco: faixaDaEquipe('2º SGT ROCHA'), rolaX: praOLado(3) });
  R.diz('E no fim de cada linha vêm os PJES e as diárias do mês.', { foco: varios(cabecaDoFim(0), doFim('SD BRITO', 1)) });

  // ---------- 2 ----------
  R.cap('Cor e letra');
  R.diz('Cada cor é um serviço, e a letra é o turno.', perto({ foco: varios(quad('2º SGT ROCHA', 5, 'A'), quad('2º SGT ROCHA', 5, 'B')), margem: 8 }, '2º SGT ROCHA', 'SD BRITO', 14, 1.5));
  R.diz('A legenda, logo acima, diz qual cor é qual. Só entra nela o que aparece no mês.', { foco: varios(daLegenda('Bioma'), daLegenda('Saldo')), margem: 7 });

  // ---------- 3 ----------
  R.cap('O afastado');
  R.diz('O traço marca quem está afastado: de férias, de licença ou num curso.', perto({ foco: varios(cel('SD DANTAS', 10), cel('SD DANTAS', 19)), margem: 4 }, '2º SGT ROCHA', 'SD BRITO', 20, 1.3));
  R.passa(cel('SD DANTAS', 14), perto({ texto: 'Pare o mouse no traço: a dica diz o tipo e o período.', dur: 6 }, '2º SGT ROCHA', 'SD BRITO', 20, 1.3));
  R.diz('A faixa da equipe conta quantos estão afastados hoje.', { foco: function () { var f = faixaDaEquipe('2º SGT ROCHA')(); return f ? f.querySelector('[data-afastados-hoje]') : null; }, margem: 8, perto: 1.5, camera: varios(cantoDosDias, nome('2º SGT ROCHA'), cel('3º SGT URBANO', 12)) });

  // ---------- 4 ----------
  R.cap('O choque');
  R.diz('O contorno vermelho é choque: dois serviços que se cruzam, ou pouco descanso depois de um PJES.', perto({ foco: varios(cel('SD LOPES', 8), cel('SD LOPES', 9)), margem: 8 }, 'SD PAIVA', 'SD BRITO', 14, 1.6));
  R.diz('Quando o choque é entre dias vizinhos, o contorno liga as duas células.', perto({ foco: varios(cel('SD LOPES', 8), cel('SD LOPES', 9)), margem: 8 }, 'SD PAIVA', 'SD BRITO', 14, 1.6));
  R.diz('A legenda lembra o que o contorno quer dizer.', { curto: true, foco: daLegenda('Choque de horário'), margem: 7 });

  // ---------- 5 ----------
  R.cap('A permuta');
  R.diz('As duas setas no canto marcam um serviço que entrou numa permuta.', { rolaX: praOLado(9), foco: quad('SD BRITO', 15, 'A'), margem: 9, perto: 1.9, camera: varios(nome('SD LOPES'), cel('ST CORDEIRO', 16)) });
  R.diz('Como registrar uma permuta está no vídeo "Permutas pela Grade geral".', { foco: quad('SD BRITO', 15, 'A'), margem: 9, perto: 1.9, camera: varios(nome('SD LOPES'), cel('ST CORDEIRO', 16)) });

  // ---------- 6 ----------
  R.cap('O motorista');
  R.passa(noNome('CB VIEIRA', '[data-marca-de-motorista]'), { texto: 'A marca de motorista mostra a CNH mais alta. O carro de bombeiros é a C, a D ou a E.', dur: 7.5, perto: 1.9, camera: varios(nome('3º SGT TELES'), cel('SD DANTAS', 9)) });
  R.passa(noNome('SD PAIVA', '[data-marca-de-motorista]'), { texto: 'O carro de passeio é a B. A dica diz o que cada CNH habilita.', dur: 6.5, perto: 1.9, camera: varios(nome('3º SGT TELES'), cel('SD DANTAS', 9)) });

  // ---------- 7 ----------
  R.cap('Externo e outra unidade');
  R.passa(function () { var c = cel('3º SGT TELES', 14)(); return c ? c.querySelector('[data-de-outra-unidade]') : null; }, perto({ texto: 'O serviço hachurado é de outra unidade. Ele aparece na Grade, mas só quem escala lá pode mudá-lo.', dur: 8.5, cada: desce('2º SGT ROCHA') }, '2º SGT ROCHA', 'CB VIEIRA', 17, 1.5));
  R.diz('O ponto no canto avisa que a escala de lá ainda está em rascunho.', perto({ foco: cel('3º SGT TELES', 14), margem: 8 }, '2º SGT ROCHA', 'CB VIEIRA', 17, 1.5));
  R.diz('Externo é quem veio de outra unidade para a sua escala.', { curto: true, rola: sobe, cada: desce('SD GOMES', 5) });
  R.diz('Os externos ficam no fim da Grade, com a marca Externo depois do nome.', { rola: mostra(nome('SD GOMES')), foco: noNome('SD GOMES', '[data-externo]'), margem: 7 });
  R.diz('Embaixo do nome fica a unidade de onde ele veio.', { curto: true, foco: nome('SD GOMES'), margem: 4, perto: 1.7, camera: varios(nome('SD GOMES'), cel('SD GOMES', 16)) });

  // ---------- 8 ----------
  R.cap('Saldo, PJES e diárias');
  R.passa(noNome('CB LACERDA', '[data-cota-de-saldo]'), { texto: 'No Adm, a barra mostra quantos saldos o militar já tirou da cota do mês.', dur: 7, rola: sobe, cada: desce('3º SGT IVO'), perto: 1.9, camera: varios(nome('3º SGT JATOBA'), cel('CB MOURA', 9)) });
  R.diz('Passar da cota não trava nada: os saldos a mais ficam em âmbar.', { foco: noNome('CB LACERDA', '[data-cota-de-saldo]'), margem: 8, perto: 1.9, camera: varios(nome('3º SGT JATOBA'), cel('CB MOURA', 9)) });
  R.diz('Nas colunas do fim, as barras comparam quem tirou mais PJES e mais diárias no mês.', { cada: desce('2º SGT ROCHA'), foco: varios(cabecaDoFim(0), doFim('SD BRITO', 1)) });
  R.passa(function () { var td = doFim('SD ITALO', 0)(); return td ? td.querySelector('[title]') : null; }, { texto: 'A barra riscada quer dizer que o militar deixou de ser voluntário PJES.', dur: 7.5, cada: desce('SD BRITO'), foco: varios(nome('SD ITALO'), doFim('SD ITALO', 0)), margem: 3 });

  // ---------- 9 ----------
  R.cap('Feriado e notas');
  R.passa(diaNoAlto(1), { texto: 'O ponto embaixo do dia marca o feriado. Pare o mouse nele para ver o nome.', dur: 7, cada: desce('2º SGT ROCHA'), rolaX: praOLado(1), perto: 1.6, camera: varios(cantoDosDias, nome('2º SGT ROCHA'), cel('3º SGT TELES', 8)) });
  R.diz('A faixa vinho no nome avisa que o militar tem nota.', { foco: nome('2º SGT ROCHA'), margem: 4, perto: 1.6, camera: varios(cantoDosDias, nome('2º SGT ROCHA'), cel('CB VIEIRA', 8)) });
  R.passa(noNome('2º SGT ROCHA', '[data-nome-do-militar]'), { texto: 'Pare o mouse no nome para espiar a nota. Um clique abre a ficha, com as notas no alto.', dur: 9, dica: function () { return ''; }, _semDica: 1, cada: espia('2º SGT ROCHA'), perto: 1.6, camera: varios(cantoDosDias, nome('2º SGT ROCHA'), cel('CB VIEIRA', 8)) });

  // ---------- 10 ----------
  R.cap('Resumindo');
  R.diz('Resumindo: a cor é o serviço e a letra é o turno. O traço é afastamento, o contorno é choque, as setas são permuta e o carro é motorista.', { antes: largaOMouse('2º SGT ROCHA'), rolaX: praOLado(3), dur: 10 });
  R.diz('As barras contam os saldos, os PJES e as diárias, e a faixa no nome é nota. No próximo vídeo: achar e consultar.', { dur: 9 });
  void espiada;
};
