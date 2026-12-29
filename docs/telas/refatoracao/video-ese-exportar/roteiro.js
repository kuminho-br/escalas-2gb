// O roteiro do vídeo "Exportar para o ESE", passo a passo. As legendas seguem a tela de hoje; a lista está em roteiro.md.
// Cenário (../video-ese-configurar/api/semente-ese.ts, PARTE=exportar): a 1ª SB, escala Ordinário de janeiro de 2027 no rascunho, com tudo marcado para o ESE menos o Turno (ESE) do turno B do Pronto.
// O vídeo lança a prévia, marca o turno B, gera a exportação completa, mostra o ESE (a tela refeita do ese.js, ilustração), troca um militar no dia 1º e gera só a diferença, de 01/01 a 07/01.
window.montaRoteiro = function (R) {
  var W = R.W;
  // o que abre no apertar, e não no soltar: o menu de três pontos e as abas
  var aperta = function (e) { var o = { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse' }; e.dispatchEvent(new (W().PointerEvent)('pointerdown', o)); e.dispatchEvent(new (W().MouseEvent)('mousedown', o)); };
  var janela = function () { return R.q('[role="dialog"], [role="alertdialog"]'); };
  var naJanelaO = function (txt, sel) { return function () { return R.texto(txt, sel || 'button', janela()); }; };
  var doAlto = function (txt) { return function () { return R.qq('main button').filter(function (b) { return b.textContent.trim() === txt && !b.closest('[role="dialog"]'); })[0] || null; }; };
  var doMenu = function (nome) { return function () { return R.qq('nav a, aside a').filter(function (a) { return a.textContent.trim() === nome && a.getClientRects().length; })[0] || null; }; };
  var estado = function () { return R.q('section[aria-label="Estado da escala"]'); };
  var motivo = function () { return R.q('#motivo-do-ese'); };
  var exportar = doAlto('Exportar para o ESE');
  var conferencia = function () { return R.q('[role="dialog"] section[aria-label="Conferência"]'); };
  var naConferencia = function (txt) { var c = conferencia(); return !!c && c.textContent.indexOf(txt) >= 0; };
  var fieldset = function (n) { return function () { var j = janela(); return j ? j.querySelectorAll('fieldset')[n] || null : null; }; };
  var opcao = function (nome) { return function () { var l = R.qq('[role="dialog"] label').filter(function (x) { return x.textContent.trim().indexOf(nome) === 0; })[0]; return l ? l.querySelector('input') : null; }; };
  var rotuloDa = function (nome) { return function () { var i = opcao(nome)(); return i ? i.closest('label') : null; }; };
  var faltaMarcar = function () { var a = R.q('[role="dialog"] a[aria-label^="Marcar "]'); return a ? a.parentElement : null; };
  var marcar = function () { return R.q('[role="dialog"] a[aria-label^="Marcar "]'); };
  var turno = function (n) { return function () { return R.qq('select[id^="ese-turno-"]')[n] || null; }; };
  var marcado = function (sel, texto) { var e = sel(); return !!e && !!e.options[e.selectedIndex] && e.options[e.selectedIndex].textContent === texto && !e.disabled; };
  var noAlto = function (alvo, y) { return function () { var e = alvo(); if (!e) return null; var max = R.D().documentElement.scrollHeight - 810; return Math.max(0, Math.min(max, W().scrollY + e.getBoundingClientRect().top - (y || 230))); }; };
  var doTopo = function () { return 0; };
  // a janela de exportar é alta: a câmera a põe inteira acima da faixa da legenda
  var naJanela = function (o) { o = o || {}; if (!o.perto) o.perto = 1.08; if (!o.camera) o.camera = janela; return o; };
  var dePerto = function (alvo, o) { o = o || {}; o.perto = 1.35; o.camera = alvo; return o; };
  var ese = function (estagio, o) { o = o || {}; o.ese = estagio; o.semMouse = true; return o; };

  // a troca de militar na Escala do mês
  var placa = function (nome) { return function () { return R.q('#dia-2027-01-01 button[aria-label="Ações de ' + nome + ' em Auxiliar de Linha Incêndio"]'); }; };
  var cartao = function (nome) { return function () { var b = placa(nome)(); while (b && b.getBoundingClientRect().height < 50) b = b.parentElement; return b; }; };
  var doMenuDaPlaca = function (nome) { return function () { return R.texto(nome, '[role="menuitem"]'); }; };
  var candidato = function (nome) { return function () { return R.qq('[role="dialog"] button').filter(function (b) { return b.textContent.indexOf(nome) >= 0; })[0] || null; }; };

  // o script gerado e o histórico
  var passos = function () { var j = janela(); return j ? j.querySelector('ol') : null; };
  var gravada = function () { var o = passos(); return o ? o.previousElementSibling : null; };
  var tirar = function () { return R.q('[role="dialog"] section[aria-label="Tirar à mão no ESE"]'); };
  var aba = function (nome) { return function () { return R.qq('[role="dialog"] [role="tab"]').filter(function (t) { return t.textContent.trim().indexOf(nome) === 0; })[0] || null; }; };
  var doHistorico = function () { return R.qq('[role="dialog"] [role="tabpanel"] table tbody tr'); };
  var copiarDeNovo = function () { return R.texto('Copiar o script de novo', 'button', janela()); };

  // ---------- 1. Sair do rascunho ----------
  R.cap('Sair do rascunho');
  R.diz('A escala de janeiro está montada. Para ir ao ESE, ela precisa sair do rascunho.', { foco: estado });
  R.diz('No rascunho, o botão Exportar para o ESE fica apagado, com o motivo embaixo.', { foco: function () { return [exportar(), motivo()]; } });
  var daPrevia = 'Clique em Lançar prévia e confirme. Você continua podendo alterar a escala.';
  R.diz(daPrevia, { foco: doAlto('Lançar prévia'), curto: true });
  R.toca(doAlto('Lançar prévia'), { espera: function () { return !!janela(); } });
  R.diz(daPrevia, { foco: janela, dur: 2.6 });
  R.toca(naJanelaO('Lançar prévia'), { espera: function () { return !janela() && !!estado() && estado().textContent.indexOf('Prévia') === 0 && !exportar().disabled; } });
  R.diz('Com a prévia lançada, o botão acende.', { foco: exportar });

  // ---------- 2. Conferir ----------
  R.cap('Conferir');
  var deAbrir = 'Clique em Exportar para o ESE.';
  R.toca(exportar, { texto: deAbrir, espera: function () { return naConferencia('Vão ao ESE'); } });
  R.diz('Na primeira vez, vai a escala Completa, o mês inteiro.', naJanela({ foco: function () { return [rotuloDa('Completa')(), fieldset(1)()]; } }));
  R.diz('A conferência diz quanto vai ao ESE, o que fica de fora e por quê.', dePerto(conferencia, { foco: conferencia }));
  var doMarcar = 'Aqui, 248 ficam de fora: falta o Turno (ESE) do turno B do Pronto. Clique em Marcar.';
  R.diz(doMarcar, dePerto(conferencia, { foco: faltaMarcar }));
  R.toca(marcar, dePerto(conferencia, { espera: function () { return R.qq('select[id^="ese-turno-"]').length === 2 && turno(1)().options.length > 1; } }));
  var doCadastro = 'O Marcar leva direto ao cadastro. Escolha o Turno (ESE).';
  // os turnos ficam no pé da página, que não rola mais: a câmera chega perto deles, e a lista de opções abre para baixo, à vista, acima da faixa da legenda
  var doisTurnos = function () { return [turno(0)() && turno(0)().parentElement, turno(1)() && turno(1)().parentElement]; };
  R.escolhe(turno(1), '2º TURNO - 20:00 às 08:00', { texto: doCadastro, perto: 1.25, camera: doisTurnos, rola: noAlto(turno(1), 330), espera: function () { return marcado(turno(1), '2º TURNO - 20:00 às 08:00'); } });
  var deVoltar = 'Volte à Escala do mês e abra a janela de novo.';
  R.toca(doMenu('Escala do mês'), { texto: deVoltar, rola: doTopo, espera: function () { return !!R.q('#dia-2027-01-01') && !!exportar() && !exportar().disabled; } });
  R.toca(exportar, { espera: function () { return naConferencia('558 militares'); } });
  R.diz('Agora nada fica de fora: vão os 558 militares, em 186 blocos.', dePerto(conferencia, { foco: conferencia }));

  // ---------- 3. Gerar e copiar ----------
  R.cap('Gerar e copiar');
  var deGerar = 'Clique em Gerar o script.';
  R.diz(deGerar, naJanela({ foco: naJanelaO('Gerar o script'), curto: true }));
  R.toca(naJanelaO('Gerar o script'), naJanela({ espera: function () { return !!R.q('#ese-script') && !!passos(); } }));
  R.diz('A exportação fica gravada, e a janela lembra os quatro passos no ESE.', naJanela({ foco: function () { return [gravada(), passos()]; } }));
  var deCopiar = 'Clique em Copiar o script.';
  R.diz(deCopiar, naJanela({ foco: naJanelaO('Copiar o script'), curto: true }));
  R.toca(naJanelaO('Copiar o script'), naJanela({ espera: function () { return !!window.COPIADO; } }));

  // ---------- 4. No ESE (a tela refeita, ilustração) ----------
  R.cap('No ESE');
  R.diz('No ESE, entre com a sua conta e abra a grade de escalas.', ese('grade', { dur: 5 }));
  R.diz('Aperte F12 para abrir o Console do navegador.', ese('f12', { dur: 4.6 }));
  R.diz('Na primeira vez, o navegador pede uma confirmação: digite allow pasting no Firefox, ou permitir colar no Chrome.', ese('aviso', { dur: 8.6 }));
  R.diz('Cole o script com Ctrl+V e aperte Enter.', ese('cola', { dur: 5.6 }));
  R.diz('O script abre a inclusão, preenche o bloco e busca cada militar pela matrícula.', ese('preenche', { dur: 8.8 }));
  R.diz('Antes de confirmar, ele confere a tela do ESE com o bloco. Se não bater, para e avisa.', ese('confere', { dur: 7.2 }));
  R.diz('Assim ele segue, bloco a bloco. O script só inclui: nunca exclui nada.', ese('segue', { dur: 6.4 }));
  var doFim = 'No fim, o Console avisa: Pronto. Se parar no meio, ele diz em que bloco.';
  R.diz(doFim, ese('pronto', { dur: 6.6 }));
  R.pausa(.5, ese('sai'));

  // ---------- 5. Só a diferença ----------
  R.cap('Só a diferença');
  var daTroca = 'Depois da primeira vez, vai só a diferença. Veja com uma troca: no dia 1º, sai o 3º Sgt URBANO.';
  R.toca(naJanelaO('Fechar'), naJanela({ texto: daTroca, dur: 2.2, espera: function () { return !janela(); } }));
  R.diz(daTroca, { foco: cartao('URBANO'), dur: 3.2 });
  R.toca(placa('URBANO'), { faz: aperta, espera: function () { return !!doMenuDaPlaca('Trocar militar')(); } });
  var doNovo = 'Trocar militar, e entra o Sd BEZERRA.';
  R.toca(doMenuDaPlaca('Trocar militar'), { texto: doNovo, espera: function () { return !!janela() && !!candidato('BEZERRA')(); } });
  R.diz(doNovo, { foco: candidato('BEZERRA'), dur: 2.4 });
  R.toca(candidato('BEZERRA'), { espera: function () { return !janela() && !!placa('BEZERRA')(); } });
  var daDiferenca = 'Abra Exportar para o ESE de novo. Só a diferença já vem marcada.';
  R.toca(exportar, { texto: daDiferenca, rola: doTopo, espera: function () { return naConferencia('Incluir: 1'); } });
  R.diz(daDiferenca, naJanela({ foco: rotuloDa('Só a diferença'), dur: 3 }));
  R.diz('A conferência mostra o que mudou desde a última exportação: 1 a incluir e 1 a tirar à mão.', dePerto(conferencia, { foco: conferencia }));
  var deAlgunsDias = 'Para lançar só um trecho do mês, escolha Alguns dias e o intervalo.';
  R.toca(opcao('Alguns dias'), naJanela({ texto: deAlgunsDias, espera: function () { return !!R.q('[aria-label="Último dia a lançar"]'); } }));
  R.digita(function () { return R.q('[aria-label="Último dia a lançar"]'); }, '2027-01-07', naJanela({ deUmaVez: true, espera: function () { return naConferencia('de 01/01 a 07/01'); } }));
  R.diz(deAlgunsDias, dePerto(conferencia, { foco: conferencia, dur: 3 }));
  var deTirar = 'Gere o script. Ele nunca exclui: o que saiu da escala aparece em Tirar à mão no ESE.';
  R.toca(naJanelaO('Gerar o script'), naJanela({ texto: deTirar, espera: function () { return !!tirar(); } }));
  R.diz(deTirar, dePerto(tirar, { foco: tirar }));
  R.diz('Tire essas linhas no ESE. A próxima diferença já conta que elas saíram.', dePerto(tirar, { foco: tirar }));

  // ---------- 6. O histórico ----------
  R.cap('O histórico');
  var doHist = 'A aba Histórico guarda cada exportação: quando, quem, o tipo e quantos militares.';
  R.toca(aba('Histórico'), naJanela({ texto: doHist, faz: function (e) { aperta(e); e.click(); }, rola: function () { return null; }, espera: function () { return doHistorico().length === 2; } }));
  R.diz(doHist, dePerto(janela, { foco: function () { return doHistorico(); }, dur: 4.4 }));
  R.diz('Se um script parou no meio, use Copiar o script de novo. Gerar outro não lança o que faltou.', dePerto(janela, { foco: copiarDeNovo }));

  // ---------- 7. Resumindo ----------
  R.cap('Resumindo');
  R.diz('Resumindo: lance a prévia, confira o que vai, gere e copie o script e cole no Console do ESE. Depois, mande só a diferença e tire à mão o que saiu.', dePerto(janela, { dur: 11 }));
};
