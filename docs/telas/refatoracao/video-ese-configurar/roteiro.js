// O roteiro do vídeo "Preparar a exportação para o ESE", passo a passo. As legendas seguem a tela de hoje; a lista está em roteiro.md.
// Cenário (api/semente-ese.ts, PARTE=configurar): a 1ª SB com a escala Ordinário e três guarnições, sem nenhuma equivalência no ESE. O vídeo marca a OME no 2º GB, o Ponto-base na 1ª SB,
// a Categoria e os Turnos do Pronto e o bloco "No ESE" do modelo Incêndio. Quem grava é o administrador (só ele altera as Listas do ESE).
window.montaRoteiro = function (R) {
  var W = R.W;
  // o menu de três pontos (e todo botão que abre no apertar, não no soltar)
  var aperta = function (e) { e.dispatchEvent(new (W().PointerEvent)('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse' })); };
  var janela = function () { return R.q('[role="dialog"]'); };
  var id = function (i) { return function () { return R.q(i); }; };
  var doCampo = function (i) { return function () { var e = R.q(i); return e ? e.parentElement : null; }; };
  var rot = function (r) { return function () { return R.q('[aria-label="' + r + '"]'); }; };
  var secao = function (nome) { return function () { return R.q('section[aria-label="' + nome + '"]'); }; };
  var doMenu = function (nome) { return function () { return R.qq('nav a, aside a').filter(function (a) { return a.textContent.trim() === nome && a.getClientRects().length; })[0] || null; }; };
  var doInicio = function (href) { return function () { return R.qq('a[href="' + href + '"]').filter(function (a) { return a.getClientRects().length && !a.closest('header'); })[0] || null; }; };
  var logo = function () { return R.q('header a[href="/"]') || R.q('a[href="/"]'); };
  var naLista = function (nome) { return function () { return R.qq('main a, main button').filter(function (b) { return b.textContent.trim().indexOf(nome) === 0 && b.getClientRects().length; })[0] || null; }; };
  var marcado = function (sel, texto) { var e = typeof sel === 'string' ? R.q(sel) : sel(); return !!e && !!e.options[e.selectedIndex] && e.options[e.selectedIndex].textContent === texto && !e.disabled; };
  // a página rola até o alvo ficar a `y` pontos do alto: a lista de opções abre para baixo e não pode cair atrás da faixa da legenda
  var noAlto = function (alvo, y) { return function () { var e = alvo(); if (!e) return null; var max = R.D().documentElement.scrollHeight - 810; return Math.max(0, Math.min(max, W().scrollY + e.getBoundingClientRect().top - (y || 230))); }; };
  var naJanela = function (o) { o = o || {}; o.perto = 1.5; if (!o.camera) o.camera = janela; return o; };

  // as Listas do ESE
  var doLado = function () { return R.com('Listas do ESE', 'button, a'); };
  var grupos = secao('Grupos e lançamentos');
  var asFuncoes = function (aberto) { return rot((aberto ? 'Esconder' : 'Mostrar') + ' as funções de UNIDADE TÁTICA DE INCÊNDIO'); };
  var blocoDasFuncoes = function () { var b = asFuncoes(true)(); return b ? b.parentElement.parentElement : null; };

  // a Árvore hierárquica
  var acoes = function (sigla) { return rot('Ações de ' + sigla); };
  // a linha da unidade na árvore, de perto (as letras da árvore são pequenas no quadro inteiro)
  var linha = function (sigla) { return function () { var e = acoes(sigla)(); while (e && e.getBoundingClientRect().width < 500) e = e.parentElement; return e; }; };
  var naArvore = function (o) { o = o || {}; o.perto = 1.45; o.camera = linha('1ª SB'); return o; };
  // com o menu da linha aberto, a câmera enquadra a linha e o menu
  var noMenuDaLinha = function (o) { o = o || {}; o.perto = 1.45; o.camera = function () { return [linha('1ª SB')(), R.q('[role="menu"]')]; }; return o; };
  var doMenuDaLinha = function (nome) { return function () { return R.texto(nome, '[role="menuitem"]'); }; };
  var fechar = function () { return R.texto('Fechar', 'button', janela()) || R.texto('Close', 'button', janela()); };

  // o serviço e a guarnição
  var turno = function (n) { return function () { return R.qq('select[id^="ese-turno-"]')[n] || null; }; };
  var doTurno = function (n) { return function () { var e = turno(n)(); return e ? e.parentElement : null; }; };
  // os dois turnos ficam no pé da página, que não rola mais: a câmera chega perto deles, e a lista de opções abre para baixo, à vista, acima da faixa da legenda
  var nosTurnos = function (o) { o = o || {}; o.perto = 1.25; o.camera = function () { return [doTurno(0)(), doTurno(1)()]; }; return o; };
  var funcao = function (nome) { return rot('Função (ESE) de ' + nome + ' (normal)'); };
  var normal = function () { return R.q('[role="group"][aria-label="No ESE, normal"]'); };
  var acumulada = function () { var g = R.q('[role="group"][aria-label="No ESE, acumulada"]'); return g ? g.firstElementChild : null; };
  var tituloDoBloco = function () { return R.com('No ESE · 1ª SB', 'button, h2, h3'); };
  var asFuncoesDoBloco = function () { return ['Chefe de Guarnição', 'Motorista', 'Chefe de Linha', 'Auxiliar de Linha'].map(function (n) { var e = funcao(n)(); return e ? e.parentElement : null; }); };

  // ---------- 1. As listas do ESE ----------
  R.cap('As listas do ESE');
  R.diz('O sistema lança a escala no ESE por você. Antes, cada cadastro precisa dizer qual é o seu equivalente no ESE.');
  R.diz('Isso se faz uma vez. Comece em Configurações, nas Listas do ESE.', { foco: doLado });
  R.diz('Elas guardam as opções do ESE, escritas como aparecem lá: OME, Ponto-base, Categoria e Turno.', { foco: function () { return [secao('OME')(), secao('Ponto-base')()]; }, semRolar: true });
  var dosGrupos = 'Mais abaixo, os Grupos e lançamentos. Cada lançamento guarda as suas funções.';
  R.diz(dosGrupos, { rola: noAlto(grupos, 110), foco: grupos, dur: 4.2 });
  R.toca(asFuncoes(false), { espera: function () { return !!asFuncoes(true)(); } });
  R.diz(dosGrupos, { rola: noAlto(asFuncoes(true), 150), foco: blocoDasFuncoes, dur: 3 });
  R.diz('Só o administrador inclui, edita ou desativa uma opção destas listas.', { foco: function () { var b = asFuncoes(true)(); return b ? b.parentElement : null; } });

  // ---------- 2. A unidade ----------
  R.cap('A unidade');
  var daArvore = 'A unidade se marca na Árvore hierárquica, que abre pela tela inicial.';
  R.toca(logo, { texto: daArvore, rola: function () { return 0; }, espera: function () { return !!doInicio('/estrutura')(); } });
  R.toca(doInicio('/estrutura'), { texto: daArvore, dur: 2.4, espera: function () { return !!acoes('2º GB')() && !!acoes('1ª SB')(); } });
  var doGrupamento = 'No menu do grupamento, escolha Equivalência no ESE.';
  R.diz(doGrupamento, naArvore({ foco: acoes('2º GB'), curto: true }));
  R.toca(acoes('2º GB'), naArvore({ faz: aperta, espera: function () { return !!doMenuDaLinha('Equivalência no ESE')(); } }));
  R.toca(doMenuDaLinha('Equivalência no ESE'), noMenuDaLinha({ espera: function () { return !!janela() && !!R.q('#ese-ome') && R.q('#ese-ome').options.length > 1; } }));
  var daOme = 'Escolha a OME. As seções de baixo usam a OME do grupamento.';
  R.escolhe(id('#ese-ome'), '2º GB - 2º GRUPAMENTO DE BOMBEIROS', naJanela({ texto: daOme, espera: function () { return marcado('#ese-ome', '2º GB - 2º GRUPAMENTO DE BOMBEIROS'); } }));
  R.diz('A escolha grava na hora: não há botão de salvar.', naJanela({ foco: doCampo('#ese-ome') }));
  var daSecao = 'Na seção, o Ponto-base, que é de cada uma.';
  R.toca(fechar, naJanela({ texto: daSecao, dur: 1.5, espera: function () { return !janela(); } }));
  R.toca(acoes('1ª SB'), naArvore({ faz: aperta, dur: 1.6, espera: function () { return !!doMenuDaLinha('Equivalência no ESE')(); } }));
  R.toca(doMenuDaLinha('Equivalência no ESE'), noMenuDaLinha({ dur: 1.6, espera: function () { return !!janela() && !!R.q('#ese-ponto-base') && R.q('#ese-ponto-base').options.length > 1; } }));
  R.escolhe(id('#ese-ponto-base'), '1ªSB / CARUARU', naJanela({ espera: function () { return marcado('#ese-ponto-base', '1ªSB / CARUARU'); } }));
  R.diz('A OME da seção fica sem escolha: a escala usa a do grupamento.', naJanela({ foco: doCampo('#ese-ome') }));
  R.toca(fechar, naJanela({ dur: 1.4, espera: function () { return !janela(); } }));

  // ---------- 3. O serviço e os turnos ----------
  R.cap('O serviço e os turnos');
  var dosTurnos = 'O serviço e os turnos ficam em Turnos, na Confecção de escalas.';
  R.toca(logo, { texto: dosTurnos, dur: 1.6, espera: function () { return !!doInicio('/efetivo-por-dia')(); } });
  R.toca(doInicio('/efetivo-por-dia'), { dur: 2.2, espera: function () { return !!doMenu('Turnos')(); } });
  R.toca(doMenu('Turnos'), { dur: 1.6, espera: function () { return !!naLista('Pronto')(); } });
  var doServico = 'Abra o serviço e escolha a Categoria (ESE).';
  R.toca(naLista('Pronto'), { texto: doServico, espera: function () { return !!R.q('#sv-ese-categoria') && R.q('#sv-ese-categoria').options.length > 1 && R.qq('select[id^="ese-turno-"]').length === 2 && turno(1)().options.length > 1; } });
  R.escolhe(id('#sv-ese-categoria'), 'PRONTO', { espera: function () { return marcado('#sv-ese-categoria', 'PRONTO'); } });
  R.diz('Sem escolha, o serviço não vai ao ESE.', { foco: doCampo('#sv-ese-categoria') });
  var doTurnoEse = 'Em cada turno, escolha o Turno (ESE).';
  R.escolhe(turno(0), '1º TURNO - 08:00 às 20:00', nosTurnos({ texto: doTurnoEse, rola: noAlto(turno(0), 250), espera: function () { return marcado(turno(0), '1º TURNO - 08:00 às 20:00'); } }));
  R.escolhe(turno(1), '2º TURNO - 20:00 às 08:00', nosTurnos({ rola: noAlto(turno(1), 330), espera: function () { return marcado(turno(1), '2º TURNO - 20:00 às 08:00'); } }));
  R.diz('Faça o mesmo nos outros serviços da escala, como o JES.', { foco: naLista('JES') });

  // ---------- 4. A guarnição ----------
  R.cap('A guarnição');
  var dosModelos = 'Por fim, os Modelos de guarnição. Abra o modelo e vá ao bloco No ESE.';
  R.toca(doMenu('Modelos de guarnição'), { texto: dosModelos, rola: function () { return 0; }, espera: function () { return !!naLista('Incêndio')(); } });
  R.toca(naLista('Incêndio'), { espera: function () { return !!R.q('#ese-normal-lancamento') && R.q('#ese-normal-lancamento').options.length > 1; } });
  R.diz(dosModelos, { foco: tituloDoBloco, dur: 2.2 });
  var doLancamento = 'Escolha o Lançamento: o grupo e o lançamento do ESE.';
  R.escolhe(id('#ese-normal-lancamento'), 'INCÊNDIO › UNIDADE TÁTICA DE INCÊNDIO', { texto: doLancamento, rola: noAlto(id('#ese-normal-lancamento'), 210), espera: function () { return marcado('#ese-normal-lancamento', 'INCÊNDIO › UNIDADE TÁTICA DE INCÊNDIO') && !!funcao('Motorista')() && funcao('Motorista')().options.length > 2; } });
  var dasFuncoes = 'Depois, a função do ESE de cada função da guarnição.';
  var escolheFuncao = function (nome, noEse, o) { o = o || {}; o.rola = noAlto(funcao('Chefe de Guarnição'), 150); o.espera = function () { return marcado(funcao(nome), noEse); }; R.escolhe(funcao(nome), noEse, o); };
  escolheFuncao('Chefe de Guarnição', 'CHEFE DE GRUPO', { texto: dasFuncoes });
  escolheFuncao('Motorista', 'MOTORISTA', { dur: 3 });
  escolheFuncao('Chefe de Linha', 'COMBATENTE - CHEFE DE LINHA', { dur: 3 });
  escolheFuncao('Auxiliar de Linha', 'COMBATENTE - AUXILIAR DE LINHA', { dur: 3 });
  R.diz('Sem o lançamento e as funções, a guarnição fica fora da exportação.', { foco: asFuncoesDoBloco, semRolar: true });
  R.diz('O bloco Acumulada só se usa quando esta guarnição acumula outra guarnição inteira.', { rola: noAlto(acumulada, 300), foco: acumulada });
  R.diz('Repita nos outros modelos. O que a seção não marcar vem da unidade de cima.', { rola: function () { return 0; }, foco: function () { return [naLista('Resgate')(), naLista('Salvamento')()]; } });

  // ---------- 5. Resumindo ----------
  R.cap('Resumindo');
  var resumo = 'Resumindo: a OME e o Ponto-base na unidade, a Categoria no serviço, o Turno em cada turno, e o lançamento e as funções em cada guarnição. Feito uma vez, a escala já pode ir ao ESE.';
  R.diz(resumo, { dur: 12 });
};
