// O roteiro do vídeo "Histórico funcional do militar", passo a passo. As falas partem das da UNIVERSIDADE (25/12/2026), com o que o usuário decidiu no mesmo dia; a lista está em roteiro.md.
// Cenário (apps/api/.dados/semente-historico.ts): a 1ª SB, vista por um gestor do 2º GB. O 3º SGT AMARAL tem três períodos no histórico; o vídeo grava a transferência dele para a 2ª SB, a partir de 04/01/2027.
window.montaRoteiro = function (R) {
  // a lista do Pecúlio da unidade
  var naLista = function () { return R.qq('a[href^="/peculio/militar/"]').filter(function (a) { return a.textContent.indexOf('AMARAL') >= 0; })[0] || null; };
  var cartao = function () { var a = naLista(); return a ? a.closest('li') : null; };

  // a ficha: o sumário, a seção, o quadro "Hoje" e a linha do tempo
  var noSumario = function () { return R.q('nav[aria-label="Seções da ficha"] a[href="#pf-sec-situacao"]'); };
  var secao = function () { return R.q('#pf-sec-situacao'); };
  var quadro = function () { return R.q('#pf-sec-situacao section[aria-label="Hoje"]'); };
  var desde = function () { var q = quadro(); return q ? q.querySelector('p') : null; };
  var campo = function (n) { return function () { var q = quadro(); return q ? q.querySelectorAll('dl > div')[n] || null : null; }; };
  var botaoDaLinha = function () { return R.qq('#pf-sec-situacao button[aria-expanded]').filter(function (b) { return b.textContent.trim() === 'Linha do tempo'; })[0] || null; };
  var lista = function () { return R.q('#pf-sec-situacao ol'); };
  var eventos = function () { return R.qq('#pf-sec-situacao ol > li[data-tipo]'); };
  var evento = function (n) { return function () { return eventos()[n] || null; }; };
  var doEvento = function (n, sel) { return function () { var e = eventos()[n]; return e ? e.querySelector(sel) : null; }; };
  var autor = function (n) { return function () { var e = eventos()[n]; return e ? Array.from(e.children).filter(function (p) { return p.tagName === 'P' && p.textContent.indexOf('por ') === 0; })[0] || null : null; }; };
  var marcada = function () { return R.q('#pf-sec-situacao ol > li[data-vale="marcada"]'); };
  var daMarcada = function (sel) { return function () { var e = marcada(); return e ? e.querySelector(sel) : null; }; };
  var alterar = function () { return R.texto('Alterar situação', 'button', secao()); };

  // a janela "Alterar situação" e a árvore da lotação, que abre numa caixa por cima dela
  var janela = function () { var e = R.q('#rs-desde'); return e ? e.closest('[role="dialog"]') : null; };
  var grade = function () { var e = R.q('#rs-desde'); return e ? e.closest('form').firstElementChild : null; };
  var id = function (i) { return function () { return R.q(i); }; };
  var doCampo = function (i) { return function () { var e = R.q(i); return e ? e.parentElement : null; }; };
  var noAlto = function () { return R.com('A situação atual termina', 'p', janela()); };
  var semEquipe = function () { return R.com('Sem equipe, o militar', 'p', janela()); };
  var arvore = function () { return R.q('[role="tree"]'); };
  var no = function (sigla) { return function () { var li = R.qq('[role="treeitem"]').filter(function (x) { return x.firstElementChild.textContent.trim() === sigla; })[0]; return li ? li.firstElementChild : null; }; };
  var salvar = function () { return R.texto('Salvar', 'button', janela()); };
  var perto = function (o) { o = o || {}; o.perto = 1.5; if (!o.camera) o.camera = janela; return o; };

  // ---------- 1. Onde fica ----------
  R.cap('Onde fica');
  var doCaminho = 'O histórico funcional fica na ficha do militar. No Pecúlio da unidade, clique no militar.';
  R.diz(doCaminho, { foco: cartao, curto: true });
  R.toca(naLista, { espera: function () { return !!noSumario() && !!quadro(); } });
  R.diz(doCaminho, { dur: 1.4 });
  var doSumario = 'Na ficha, vá à seção Histórico funcional.';
  R.diz(doSumario, { foco: noSumario, curto: true, semRolar: true, perto: 1.3, camera: noSumario });   // de perto: o item fica no pé da tela, atrás da faixa da legenda
  R.toca(noSumario, { faz: function () {}, semRolar: true, perto: 1.3, camera: noSumario });           // a tela desce no passo seguinte, no ritmo do vídeo
  R.diz('A seção mostra primeiro o que vale hoje, e desde quando.', { foco: secao });
  R.diz('Aqui, a situação que vale desde 10 de agosto de 2026.', { foco: desde, perto: 1.5, camera: quadro });

  // ---------- 2. Os cinco campos ----------
  R.cap('Os cinco campos');
  var c = function (n, fala) { R.diz(fala, { foco: campo(n), perto: 1.5, camera: quadro }); };
  c(0, 'Lotação: a unidade em que o militar está.');
  c(1, 'Equipe: a equipe dele na unidade.');
  c(2, 'Jornada: Pronto ou ADM.');
  c(3, 'Quadro: o do posto do militar, como o QBMG das praças.');
  c(4, 'Situação: Ativa, ou outra da lista, como Agregado e Reserva.');

  // ---------- 3. A linha do tempo ----------
  R.cap('A linha do tempo');
  var doAnterior = 'Quando um desses dados muda, o anterior não se perde. Clique em Linha do tempo.';
  R.diz(doAnterior, { foco: botaoDaLinha, curto: true });
  R.toca(botaoDaLinha, { espera: function () { return eventos().length === 3; } });
  R.diz('As mudanças aparecem da mais nova para a mais antiga.', { foco: lista, perto: 1.3, camera: lista });
  R.diz('Cada uma mostra só o que mudou, de onde para onde.', { foco: doEvento(0, 'dl'), perto: 1.5, camera: evento(0) });
  R.diz('E quem registrou a mudança, e quando.', { foco: autor(0), perto: 1.5, camera: evento(0) });
  R.diz('Na chegada à 1ª SB, mudaram três dados de uma vez: a lotação, a equipe e a jornada.', { foco: evento(1), perto: 1.3, camera: evento(1) });
  R.diz('No fim da lista fica o primeiro registro, com a situação inteira.', { foco: evento(2), perto: 1.3, camera: evento(2) });

  // ---------- 4. Registrar a transferência ----------
  R.cap('Registrar a transferência');
  var doBotao = 'Para registrar uma mudança, clique em Alterar situação.';
  R.diz(doBotao, { foco: alterar, curto: true });
  R.toca(alterar, { espera: function () { return !!janela() && !!R.q('#rs-equipe') && R.q('#rs-equipe').selectedOptions[0].textContent === 'Alfa'; } });
  R.diz('A janela já vem com a situação de hoje: troque só o que mudou.', perto({ foco: grade }));
  var daLotacao = 'O 3º SGT AMARAL vai para a 2ª SB. Em Lotação, a unidade é escolhida na árvore.';
  R.diz(daLotacao, perto({ foco: doCampo('#rs-lotacao'), curto: true }));
  R.toca(id('#rs-lotacao'), perto({ espera: function () { return !!no('2ª SB')(); } }));
  R.diz(daLotacao, { foco: no('2ª SB'), dur: 2.2, perto: 1.2, camera: janela });       // mais longe, para a janela caber inteira com a árvore aberta por cima
  R.toca(no('2ª SB'), { perto: 1.2, camera: janela, espera: function () { return !arvore() && R.q('#rs-lotacao').textContent.indexOf('2ª SB') >= 0 && !!semEquipe(); } });
  R.diz('Ao trocar a lotação, a equipe fica em branco.', perto({ foco: doCampo('#rs-equipe') }));
  R.diz('E a janela avisa: sem equipe, o militar não entra na pré-escala do Pronto.', perto({ foco: semEquipe }));
  R.escolhe(id('#rs-equipe'), 'Bravo', perto({ texto: 'Escolha a equipe do militar na unidade nova.', espera: function () { return !semEquipe(); } }));
  var daData = 'Em A partir de, ponha o dia em que a mudança começa a valer.';
  R.digita(id('#rs-desde'), '2027-01-04', perto({ texto: daData, deUmaVez: true, dur: 2.6 }));
  R.diz(daData, perto({ foco: doCampo('#rs-desde'), dur: 2.2 }));
  R.diz('A situação de hoje termina na véspera, como a janela diz no alto.', perto({ foco: noAlto }));

  // ---------- 5. Ainda não vale ----------
  R.cap('Ainda não vale');
  var doSalvar = 'Clique em Salvar.';
  R.diz(doSalvar, perto({ foco: salvar, curto: true }));
  R.toca(salvar, perto({ espera: function () { return !janela() && !!marcada(); } }));
  R.diz('A mudança entra no alto da Linha do tempo, marcada com Ainda não vale.', { foco: marcada, perto: 1.3, camera: marcada });
  R.diz('Ela mostra o que vai mudar no dia 4 de janeiro: a lotação e a equipe.', { foco: daMarcada('dl'), perto: 1.5, camera: marcada });
  R.diz('Até lá, o quadro Hoje continua igual: a situação de hoje ainda é a que vale.', { foco: quadro, perto: 1.3, camera: quadro });
  R.diz('E, enquanto não vale, a mudança pode ser editada ou cancelada.', { foco: function () { var e = marcada(); return e ? Array.from(e.querySelectorAll('button')) : null; }, perto: 1.5, camera: marcada });

  // ---------- 6. Resumindo ----------
  R.cap('Resumindo');
  // uma legenda só; o destaque passa pelos três lugares de que ela fala
  var resumo = 'Resumindo: o quadro Hoje mostra o que vale agora; Alterar situação registra a mudança, a partir de uma data; e a Linha do tempo guarda tudo o que mudou.';
  R.diz(resumo, { foco: quadro, dur: 3.6 });
  R.diz(resumo, { foco: alterar, dur: 4 });
  R.diz(resumo, { foco: lista, dur: 4.4 });
};
