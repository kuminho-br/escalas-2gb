// O roteiro do vídeo "As formas de escalar" (o mapa que aponta), passo a passo. Parte do roteiro da UNIVERSIDADE (29/12/2026), com as falas que ela ajustou à tela de verdade; a lista dos desvios está em roteiro.md.
// Cenário (api/semente-formas-de-escalar.ts): 1ª SB, escala Ordinário, fevereiro de 2027 em rascunho e ainda sem a pré-escala, relógio em 20/01/2027. Só o escalante (2º Sgt FONSECA) aparece.
// O vídeo passa pela Escala do mês, pelo Efetivo do dia e pela Grade geral, e cada capítulo traz o selo do vídeo que detalha a forma mostrada.
window.montaRoteiro = function (R) {
  var cl = function (x) { return Math.max(0, Math.min(1, x)); };
  var suav = function (x) { x = cl(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var q = function (s) { return function () { return R.q(s); }; };
  var varios = function () { var fs = arguments; return function () { return Array.prototype.map.call(fs, function (f) { return f(); }); }; };
  var botao = function (txt, dentro) { return function () { var base = dentro ? dentro() : R.D(); if (!base) return null; return Array.from(base.querySelectorAll('button')).filter(function (b) { return b.textContent.trim() === txt && b.getClientRects().length; })[0] || null; }; };
  var aperta = function (e) { e.dispatchEvent(new (R.W().MouseEvent)('mousedown', { bubbles: true, cancelable: true, button: 0, view: R.W() })); e.focus(); e.click(); };
  var semDica = { dica: function () { return ''; }, _semDica: 1 };
  // a rolagem: `alvo` fica a `y` pontos do alto da janela do site (o cabeçalho preso tem 56)
  var poe = function (alvo, y) { return function () { var e = alvo(); if (!e) return null; return Math.max(0, Math.round(R.W().scrollY + e.getBoundingClientRect().top - (y == null ? 72 : y))); }; };
  var topo = function () { return 0; };
  // o menu do lado
  var menu = function (rota) { return function () { return R.q('nav a[href*="' + rota + '"]'); }; };

  // ---------- a Escala do mês ----------
  var doAlto = function (txt) { return function () { return R.qq('main button').filter(function (b) { return b.textContent.trim() === txt && b.getClientRects().length; })[0] || null; }; };
  var dia = function (n) { return q('#dia-2027-02-' + (n < 10 ? '0' : '') + n); };
  // a faixa do dia (k = 0, das 8h às 20h) ou a da noite (k = 1): pelo horário do cabeçalho, porque com as completas ocultas a faixa que se completa some
  var faixa = function (n, k) { return function () { var d = dia(n)(); if (!d) return null; return Array.from(d.querySelectorAll('[data-faixa]')).filter(function (f) { var c = f.querySelector('[data-cabecalho-do-turno]'); return !!c && c.textContent.indexOf(k ? '20h às 8h' : '8h às 20h') >= 0; })[0] || null; }; };
  var cartao = function (n, k, nome) { return function () { var f = faixa(n, k)(); return f ? Array.from(f.querySelectorAll('[data-cartao]')).filter(function (c) { return c.querySelector('h4').textContent.trim() === nome; })[0] || null : null; }; };
  var encaixe = function (n, k, vaga) { return function () { var f = faixa(n, k)(); return f ? f.querySelector('button[data-encaixe][aria-label="Escolher militar para ' + vaga + '"]') : null; }; };
  var placa = function (n, k, quem) { return function () { var f = faixa(n, k)(); return f ? f.querySelector('[data-pegavel][aria-label^="' + quem + ',"]') : null; }; };
  var naVaga = function (n, k, quem, onde) { return function () { var p = placa(n, k, quem)(); return !!p && p.getAttribute('aria-label').indexOf(onde) >= 0; }; };
  var aCarregar = function () { return !!R.q('section[id^="dia-"]'); };
  // as janelas
  var janela = function () { var l = R.qq('[role="dialog"],[role="alertdialog"]'); return l[l.length - 1] || null; };
  var janelaDe = function (titulo) { return function () { var j = janela(); return j && j.textContent.indexOf(titulo) >= 0 ? j : null; }; };
  var naJanela = function (txt) { return botao(txt, janela); };
  var semJanela = function () { return !janela(); };
  var fechar = function () { var j = janela(); return j ? j.querySelector('button[data-slot$="close"]') || j.querySelector('button[aria-label="Fechar"]') || botao('Fechar', janela)() : null; };
  var aba = function (txt) { return function () { var j = janela(); return j ? Array.from(j.querySelectorAll('[role="tab"]')).filter(function (b) { return b.textContent.trim().indexOf(txt) === 0; })[0] || null : null; }; };
  var abaLigada = function (txt) { return function () { var a = aba(txt)(); return !!a && a.getAttribute('aria-selected') === 'true'; }; };
  var abas = function () { var j = janela(); return j ? j.querySelector('[role="tablist"]') : null; };
  var lista = function () { var j = janela(); return j ? j.querySelector('[role="tabpanel"]:not([hidden])') : null; };
  var militar = function (nome) { return function () { var l = lista(); return l ? Array.from(l.querySelectorAll('button')).filter(function (b) { return b.textContent.indexOf(nome) >= 0; })[0] || null : null; }; };
  var cartaoDe = function (nome) { return function () { var l = lista(); if (!l) return null; var e = R.com(nome, 'span,b,p', l); return e ? e.closest('li') || e.parentElement.parentElement : null; }; };
  var botaoDe = function (nome, txt) { return function () { var c = cartaoDe(nome)(); return c ? Array.from(c.querySelectorAll('button')).filter(function (b) { return b.textContent.trim().indexOf(txt) === 0; })[0] || null : null; }; };
  var chave = q('#em-so-voluntarios');
  var chaveLigada = function (sim) { return function () { var c = chave(); return !!c && c.checked === sim; }; };
  var naJanelaP = function (txt) { return function () { var j = janela(); return j ? R.com(txt, 'p', j) : null; }; };
  var recusa = function () { var j = janela(); return j ? j.querySelector('p[role="alert"]') : null; };

  // ---------- o Efetivo do dia ----------
  var data = q('button[title="Abrir o calendário (Espaço)"]');
  var eDia = function (txt) { return function () { var b = data(); return !!b && b.textContent.indexOf(txt) >= 0 && !!R.q('[data-cartao]'); }; };
  var doEfetivo = function (n) { return q('[data-cartao][aria-label="' + n + '"]'); };
  var daFaixa = function (quem) { return q('[data-pegavel][aria-label^="' + quem + ', sem função"]'); };
  var noDia = function (quem) { return q('[data-pegavel][aria-label^="' + quem + ',"]'); };
  var vagaDoDia = function (rotulo) { return q('button[aria-label="' + rotulo + '"]'); };
  var blocoSemFuncao = function () { var h = R.qq('h2').filter(function (x) { return x.textContent.trim().indexOf('Alocados sem função') === 0; })[0]; return h ? h.closest('section') : null; };

  // ---------- a Grade geral ----------
  var grade = q('[data-grade]'), caixa = q('[data-rolagem="grade"]');
  var cel = function (quem, n) { return function () { return R.q('[aria-label^="' + quem + ', dia ' + n + ':"]'); }; };
  var quad = function (quem, n, letra) { return function () { var c = cel(quem, n)(); return c ? Array.from(c.querySelectorAll('[data-bloco]')).filter(function (e) { return e.firstChild && String(e.firstChild.nodeValue || '').trim() === letra; })[0] || c : null; }; };
  var tem = function (quem, n, txt) { return function () { var c = cel(quem, n)(); return !!c && c.getAttribute('aria-label').indexOf(txt) >= 0; }; };
  var linha = function (quem) { return function () { var c = cel(quem, 1)(); return c ? c.closest('tr') : null; }; };
  var nome = function (quem) { return function () { var l = linha(quem)(); return l ? l.querySelector('th') : null; }; };
  var sobe = function () {
    var g = grade(); if (!g) return null;
    var cab = R.qq('header').filter(function (h) { return /sticky|fixed/.test(R.W().getComputedStyle(h).position); })[0], alto = cab ? cab.getBoundingClientRect().bottom : 0;
    return Math.max(0, Math.round(R.W().scrollY + g.getBoundingClientRect().top - alto - 6));
  };
  var desce = function (quem, folga) {
    var de = null;
    return function (dt) {
      var c = caixa(), th = nome(quem)(); if (!c || !th) return;
      var para = Math.max(0, c.scrollTop + th.getBoundingClientRect().top - c.querySelector('thead th').getBoundingClientRect().bottom - (folga || 0) * th.getBoundingClientRect().height);
      if (de === null) de = c.scrollTop;
      c.scrollTop = de + (para - de) * suav(dt / .8);
    };
  };
  var praOLado = function (n) { return function () { var c = caixa(); if (!c) return null; var a = c.querySelector('thead th:nth-child(2)'), b = c.querySelector('thead th:nth-child(3)'); return [c, (n - 1) * (b.getBoundingClientRect().left - a.getBoundingClientRect().left)]; }; };
  var mostra = function (alvo) { return function () { var e = alvo(); if (!e) return null; var falta = e.getBoundingClientRect().bottom - 622; return falta > 0 ? Math.round(R.W().scrollY + falta) : null; }; };
  var painel = q('aside[aria-label^="Dia de "]');
  var painelDe = function (quem) { return function () { var p = painel(); return !!p && p.getAttribute('aria-label').indexOf(quem) >= 0; }; };
  var noPainel = function (txt) { return botao(txt, painel); };
  var noPainelP = function (txt) { return function () { var p = painel(); return p ? R.com(txt, 'p,div,span', p) : null; }; };
  var itemDoPainel = function (s) { return function () { var p = painel(); return p ? p.querySelector('li[aria-label^="' + s + '"]') : null; }; };
  var fecharOPainel = function () { var p = painel(); return p ? p.querySelector('button[aria-label^="Fechar"]') : null; };
  var emLote = botao('Em lote');
  var lote = q('section[aria-label="Lote"]');
  var doLote = function (txt) { return botao(txt, lote); };
  var campoDoLote = function (rotulo) { return function () { var f = lote(); return f ? f.querySelector('select[aria-label="' + rotulo + '"]') : null; }; };
  var mapaPronto = function () { var f = lote(); return !!f && f.textContent.indexOf('Buscando o mapa') < 0 && !!botao('Atualizar o mapa', lote)(); };
  var contador = function () { return R.com('Feitos neste lote', 'p,span,div', lote()); };
  var feitos = function (n) { return function () { var c = contador(); return !!c && c.textContent.indexOf('Feitos neste lote: ' + n) >= 0; }; };

  // ---------- 1 ----------
  R.cap('“Vou montar o mês”');
  R.diz('Há várias formas de pôr um militar na escala. Cada uma serve para uma situação. Veja qual usar em cada caso.');
  var daPre = 'Para começar o mês, a pré-escala põe cada equipe nos dias dela e o Administrativo no expediente.';
  R.diz(daPre, { curto: true, foco: doAlto('Gerar pré-escala'), margem: 6 });
  R.selo(['Funções padrão', 'O ciclo de vida da escala']);
  R.toca(doAlto('Gerar pré-escala'), { espera: function () { return !!R.q('#pe-equipe'); } });
  R.escolhe(q('#pe-equipe'), 'Delta', { espera: function () { return !!naJanelaP('Na função padrão:')(); } });
  R.diz('Com as funções padrão, cada um já entra na sua guarnição e na sua função.', { foco: varios(naJanelaP('Entram '), naJanelaP('Na função padrão:')), margem: 8, perto: 1.3, camera: janela });
  R.toca(naJanela('Gravar pré-escala'), { perto: 1.3, camera: janela, espera: function () { return semJanela() && !!R.com('Pré-escala gravada', 'p') && !!placa(1, 0, '3º Sgt FREIRE')(); } });
  R.diz('O mês já nasce com cada equipe nos dias dela.', { dur: 4.2, rola: poe(dia(1), 70), foco: faixa(1, 0), margem: 4 });

  // ---------- 2 ----------
  R.cap('“Faltam vagas no mês”');
  var dasVagas = 'Para completar as vagas, vá à Escala do mês: oculte as completas e clique no encaixe vazio.';
  R.diz(dasVagas, { curto: true, rola: topo, foco: doAlto('Ocultar guarnições completas'), margem: 6 });
  R.selo(['A tela Escala do mês']);
  R.toca(doAlto('Ocultar guarnições completas'), { espera: function () { var d = dia(1)(); return !d || !d.getClientRects().length; } });
  R.diz(dasVagas, { dur: 3.2, rola: poe(dia(2), 70), foco: encaixe(2, 0, 'Socorrista de Resgate'), margem: 6 });
  R.toca(encaixe(2, 0, 'Socorrista de Resgate'), { espera: function () { return !!militar('FARIAS')(); } });
  R.diz('A janela mostra só quem pode ocupar a vaga.', { dur: 4.4, foco: janela, margem: 2, perto: 1.3 });
  R.toca(militar('FARIAS'), { perto: 1.3, camera: janela, espera: function () { return semJanela() && !encaixe(2, 0, 'Socorrista de Resgate')() ; } });   // com as completas ocultas, o cartão some quando a vaga é preenchida
  var doArraste = 'Para pôr numa vaga quem já está no turno, arraste a placa.';
  R.diz(doArraste, { curto: true, rola: poe(dia(3), 70), foco: placa(3, 0, 'Sd SALES'), margem: 6 });
  R.arrasta(placa(3, 0, 'Sd SALES'), encaixe(3, 0, 'Socorrista de Resgate'), { texto: doArraste, espera: function () { return !encaixe(3, 0, 'Socorrista de Resgate')() && !placa(3, 0, 'Sd SALES')(); } });

  // ---------- 3 ----------
  R.cap('“Quero ajustar um dia”');
  var doEfetivoTxt = 'Para acertar um dia, o Efetivo do dia mostra cada guarnição hora a hora.';
  R.toca(menu('efetivo-por-dia'), { texto: doEfetivoTxt, espera: eDia('01/02/2027') });
  R.selo(['A tela Efetivo do dia']);
  R.calendario(data, '2027-02-03', { espera: function () { return eDia('03/02/2027')() && !!daFaixa('Sd SALES')(); } });
  R.diz(doEfetivoTxt, { dur: 3.6, foco: blocoSemFuncao, margem: 4 });
  var doArrasteDoDia = 'Quem está sem função vai para a vaga com um arraste.';
  R.arrasta(daFaixa('Sd SALES'), vagaDoDia('Socorrista: vaga 20h às 8h'), { texto: doArrasteDoDia, leva: 2.1, dur: 4.4, rolaAte: poe(doEfetivo('Resgate'), 210), espera: function () { var p = noDia('Sd SALES')(); return !!p && p.getAttribute('aria-label').indexOf('Socorrista') >= 0 && !blocoSemFuncao(); } });
  var daTroca = 'Soltou numa vaga ocupada? A tela pergunta se os dois trocam de lugar.';
  R.arrasta(noDia('Sd NEVES'), noDia('Sd PRADO'), { texto: daTroca, rola: poe(noDia('Sd NEVES'), 200), espera: function () { return !!janelaDe('Trocar os dois?')(); } });
  R.diz(daTroca, { dur: 3.8, foco: janelaDe('Trocar os dois?'), margem: 2, perto: 1.35 });
  R.toca(naJanela('Cancelar'), { perto: 1.35, camera: janela, espera: semJanela });

  // ---------- 4 ----------
  R.cap('“Faltou um, e alguém já está no turno”');
  var doAcumulo = 'Se ninguém livre serve, quem já está no turno pode acumular a vaga.';
  R.toca(menu('escala-do-mes'), { texto: doAcumulo, espera: function () { return !!dia(18)() && !!encaixe(18, 0, 'Socorrista de Resgate')(); } });
  R.selo(['O acúmulo de funções']);   // o dia é a quinta, 18: ninguém livre marcou o voluntariado, e a janela abre na aba de quem pode acumular
  R.toca(encaixe(18, 0, 'Socorrista de Resgate'), { rola: poe(dia(18), 70), espera: function () { return !!aba('Acumulando')(); } });
  R.toca(aba('Acumulando'), { faz: aperta, perto: 1.2, camera: janela, espera: function () { return abaLigada('Acumulando')() && !!militar('MOURA')(); } });
  R.diz(doAcumulo, { dur: 3.4, foco: lista, margem: 4, perto: 1.2, camera: janela });
  R.toca(militar('MOURA'), { perto: 1.2, camera: janela, espera: function () { return semJanela() && !!faixa(18, 0)() && !!faixa(18, 0)().querySelector('[data-selo-acumulo]'); } });
  R.diz('A placa ganha um selo cinza com a outra vaga dele.', { foco: function () { var f = faixa(18, 0)(); return f ? Array.from(f.querySelectorAll('[data-selo-acumulo]')).map(function (e) { return e.closest('[data-alvo]') || e; }) : null; }, margem: 6 });

  // ---------- 5 ----------
  R.cap('“Quero mexer num militar”');
  var daGrade = 'Para mexer em um militar, a Grade mostra o mês dele numa linha.';
  R.toca(menu('/grade'), { texto: daGrade, espera: function () { return !!cel('3º Sgt CHAVES', 10)(); } });
  R.selo(['Grade geral 3 · Mexer na Grade']);
  R.diz(daGrade, { dur: 3.8, rola: sobe, cada: desce('3º Sgt CHAVES', 5), foco: linha('3º Sgt CHAVES'), margem: 3 });
  var doPainel = 'O painel do dia escala, troca ou remove.';
  R.toca(quad('3º Sgt CHAVES', 10, 'A'), { texto: doPainel, espera: painelDe('CHAVES') });
  R.diz(doPainel, { dur: 3.2, foco: painel, margem: 3 });
  R.diz('É pela Grade que se lança e se tira o serviço sem escala, como o Expediente.', { foco: itemDoPainel('Expediente'), margem: 6 });
  var doAfastado = 'Na Grade, até o afastado pode ser escalado: a tela avisa, e a decisão é sua.';
  R.toca(cel('Sd DANTAS', 11), { texto: doAfastado, cada: desce('2º Sgt ROCHA'), espera: painelDe('DANTAS') });
  R.toca(noPainel('Adicionar serviço neste dia'), { rola: mostra(noPainel('Adicionar serviço neste dia')), espera: function () { return !!noPainelP('Ele está de férias neste dia')(); } });
  R.diz(doAfastado, { dur: 5, rola: mostra(noPainelP('Ele está de férias neste dia')), foco: noPainelP('Ele está de férias neste dia'), margem: 7 });
  R.toca(fecharOPainel, { rola: sobe, espera: function () { return !painel(); } });

  // ---------- 6 ----------
  R.cap('“Vou lançar vários de uma vez”');
  // Na largura do vídeo, o contador da faixa do lote às vezes se espreme numa coluna de uma palavra por linha (defeito do site nessa largura): o vídeo o deixa sempre na linha de cima, como no vídeo "Grade geral 3".
  var contadorInteiro = function () { var e = R.D().createElement('style'); e.textContent = 'section[aria-label="Lote"] > :first-child{flex-basis:100%}'; R.D().head.appendChild(e); };
  var doLoteTxt = 'Para lançar muitos PJES, diárias ou JES, use o Em lote: escolha uma vez o serviço e só clique nas células.';
  R.diz(doLoteTxt, { curto: true, antes: contadorInteiro, foco: emLote, margem: 6 });
  R.selo(['Grade geral 3 · Mexer na Grade', 'Cotas']);
  R.toca(emLote, { espera: function () { return !!lote(); } });
  R.escolhe(campoDoLote('Serviço'), 'Serviço: JES', { rola: sobe, espera: function () { var c = campoDoLote('Serviço')(); return !!c && c.options[c.selectedIndex].textContent === 'Serviço: JES' && mapaPronto() && tem('Sd VIANA', 14, 'livre no lote')(); } });
  R.toca(cel('Sd VIANA', 14), { cada: desce('Cb FARIAS'), rolaX: praOLado(9), espera: feitos(1) });
  R.toca(cel('Sd COSTA', 19), { antes: function () {}, esperaAntes: function () { return mapaPronto() && tem('Sd COSTA', 19, 'livre no lote')(); }, dur: 1.5, espera: feitos(2) });
  R.toca(cel('Sd NOVAES', 23), { antes: function () {}, esperaAntes: function () { return mapaPronto() && tem('Sd NOVAES', 23, 'livre no lote')(); }, dur: 1.5, espera: feitos(3) });
  R.diz('A faixa conta o que resta da cota.', { dur: 4, foco: contador, margem: 6 });
  R.toca(doLote('Concluir'), { espera: function () { return !lote(); } });

  // ---------- 7 ----------
  R.cap('“Ninguém aparece para a vaga”');
  var emChoque = 'Nem todo mundo que falta está fora. Quem tem outro serviço no horário, ou expediente, está na aba Em choque.';
  R.toca(menu('escala-do-mes'), { texto: emChoque, espera: function () { return !!encaixe(10, 0, 'Combatente de Incêndio')(); } });
  R.selo(['Habilitações e CNH', 'Cotas', 'Afastamentos']);
  R.toca(encaixe(10, 0, 'Combatente de Incêndio'), { rola: poe(dia(10), 70), espera: function () { return !!aba('Em choque')() && !!militar('SOUTO')(); } });
  R.toca(aba('Em choque'), { faz: aperta, perto: 1.15, camera: janela, espera: function () { return abaLigada('Em choque')() && !!cartaoDe('LOPES')(); } });
  R.diz(emChoque, { dur: 4.6, foco: lista, margem: 4, perto: 1.15, camera: janela });
  var daChave = 'Quem não marcou o voluntariado aparece quando você desmarca a chave.';
  R.toca(aba('Da unidade'), { faz: aperta, texto: daChave, dur: 1.5, perto: 1.15, camera: janela, espera: abaLigada('Da unidade') });
  R.toca(chave, { perto: 1.15, camera: janela, espera: function () { return chaveLigada(false)() && !!militar('GOMES')(); } });
  R.diz(daChave, { dur: 3.6, foco: lista, margem: 4, perto: 1.15, camera: janela });
  R.toca(chave, { dur: 1.5, perto: 1.15, camera: janela, espera: function () { return chaveLigada(true)() && !!militar('SOUTO')(); } });
  R.diz('Os outros ficam de fora, e o rodapé conta quantos e por quê: afastado, sem ser voluntário PJES, já escalado neste horário…', { foco: naJanelaP('Ficaram de fora'), margem: 7, perto: 1.15, camera: janela });
  R.diz('O militar do Pronto só aparece nos dias da equipe dele.', { dur: 4.2, foco: abas, margem: 6, perto: 1.15, camera: janela });
  var daCota = 'E a cota também conta: quando acaba, a janela diz onde aumentar.';
  R.toca(militar('SOUTO'), { texto: daCota, perto: 1.15, camera: janela, espera: function () { return !!recusa(); } });
  R.diz(daCota, { dur: 4.6, foco: recusa, margem: 7, perto: 1.15, camera: janela });
  R.toca(fechar, { perto: 1.15, camera: janela, espera: semJanela });

  // ---------- 8 ----------
  R.cap('As saídas');
  var dasSaidas = 'Algumas regras têm saída: escalar quem não marcou o voluntariado, combinando com ele; tirar de outro serviço que choca; tirar do expediente; ou chamar um externo trazido de outra unidade.';
  R.toca(encaixe(10, 0, 'Combatente de Incêndio'), { texto: dasSaidas, espera: function () { return !!militar('SOUTO')(); } });
  R.toca(chave, { perto: 1.15, camera: janela, espera: function () { return chaveLigada(false)() && !!militar('GOMES')(); } });
  R.diz(dasSaidas, { dur: 4.4, foco: varios(naJanelaP('Quem não marcou o voluntariado'), militar('GOMES')), margem: 6, perto: 1.15, camera: janela });
  R.toca(chave, { dur: 1.4, perto: 1.15, camera: janela, espera: chaveLigada(true) });
  R.toca(aba('Em choque'), { faz: aperta, dur: 1.5, perto: 1.15, camera: janela, espera: function () { return abaLigada('Em choque')() && !!cartaoDe('LOPES')(); } });
  R.passa(botaoDe('LOPES', 'Tirar de'), { texto: dasSaidas, dur: 3.2, perto: 1.15, camera: janela, foco: cartaoDe('LOPES'), margem: 4, dica: semDica.dica, _semDica: 1 });
  R.passa(botaoDe('CHAVES', 'Tirar do expediente'), { texto: dasSaidas, dur: 3.2, perto: 1.15, camera: janela, foco: cartaoDe('CHAVES'), margem: 4, dica: semDica.dica, _semDica: 1 });
  R.toca(aba('Externos'), { faz: aperta, dur: 1.5, perto: 1.15, camera: janela, espera: function () { return abaLigada('Externos')() && !!militar('AMARAL')(); } });
  R.passa(militar('AMARAL'), { texto: dasSaidas, dur: 3.2, perto: 1.15, camera: janela, foco: militar('AMARAL'), margem: 4, dica: semDica.dica, _semDica: 1 });
  R.toca(fechar, { perto: 1.15, camera: janela, espera: semJanela });

  // ---------- 9 ----------
  R.cap('Resumindo');
  R.diz('O escalante nunca fica preso: o sistema avisa, mas a escala é sua.', { dur: 11, quadro: true, semMouse: true });
};
