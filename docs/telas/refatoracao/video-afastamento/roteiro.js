// O roteiro do vídeo "Afastamentos do militar", passo a passo. As falas partem das da UNIVERSIDADE (24/12/2026), com as correções do usuário na revisão da versão 1; a lista está em roteiro.md.
// Cenário (apps/api/.dados/semente-afastamento.ts): 1ª SB, janeiro de 2027, escala Ordinário em rascunho. O 3º SGT SAMPAIO e o 3º SGT TELES, da mesma equipe, têm Pronto nos dias 5, 9 e 13.
window.montaRoteiro = function (R) {
  var INICIO = '2027-01-04', FIM = '2027-01-15', DIA = '2027-01-05';
  var bt = function (txt) { return function () { return R.texto(txt, 'button'); }; };
  var link = function (href) { return function () { return R.q('a[href="' + href + '"]'); }; };
  var modulo = function () { return R.q('[data-carta="escalas"] a'); };

  // a Grade geral
  var cel = function (nome, n) { return R.q('[aria-label*=" ' + nome + ', dia ' + n + ':"]'); };
  var linhaDe = function (nome) { var c = cel(nome, 4); return c ? c.closest('tr') : null; };
  var nomeNaGrade = function (nome) { return function () { var t = linhaDe(nome); return t ? t.querySelector('[data-abrir-ficha]') : null; }; };
  var linha = function (nome) { return function () { var t = linhaDe(nome); return t ? [t.querySelector('th'), cel(nome, 15)] : null; }; };
  var dias = function (nome) { return function () { return [cel(nome, 4), cel(nome, 15)]; }; };
  var ate = function (nome, n) { return function () { var t = linhaDe(nome); return t ? [t.querySelector('th'), cel(nome, n)] : null; }; };
  var tres = function () { var t = linhaDe('RAMALHO'); return t ? [t.querySelector('th'), cel('TELES', 15)] : null; };   // as três linhas vizinhas: quem não se afastou serve de comparação
  var comTraco = function (nome) { var c = cel(nome, 7); return !!c && !!c.getAttribute('title'); };
  var afastado = function () { return R.texto('Afastado', 'button'); };
  var botaoDoDia = function () { return R.q('[data-dia-do-resumo="' + DIA + '"]'); };
  var contagem = function () { return R.com(/afastados? no dia/, 'p'); };
  var resumo = function () { var p = contagem(); return p ? p.closest('[role="dialog"]') || p.parentElement : null; };

  // a ficha, na janela por cima da Grade
  var janela = function () { return R.q('[role="dialog"]'); };
  var blocoAf = function () { var j = janela(); return j ? Array.from(j.querySelectorAll('h3 button')).filter(function (b) { return b.textContent.trim().indexOf('Afastamentos') === 0; })[0] || null : null; };
  var tituloAf = function () { var b = blocoAf(); return b ? b.querySelector('span') : null; };
  var secao = function () { var b = blocoAf(); return b ? b.closest('section') : null; };
  var incluir = function () { return R.texto('Incluir afastamento', 'button', janela()); };
  var fechar = function () { var j = janela(); return j ? Array.from(j.querySelectorAll('button')).filter(function (b) { return b.textContent.trim() === 'Fechar'; }).pop() || null : null; };
  var forma = function () { var e = R.q('#af-tipo'); return e ? e.closest('form') : null; };
  var caixa = function () {
    var e = R.com('Serviços no período', 'p,div,span', forma());
    for (; e && e !== forma(); e = e.parentElement) if (R.W().getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)') return e;
    return null;
  };
  var manter = bt('Lançar e manter serviços'), remover = bt('Lançar e remover serviços');
  var aviso = function () { return R.com('Afastamento lançado', 'div'); };

  // a Escala do mês e a tela inicial
  var dia = function () { return R.q('#dia-' + DIA); };
  var vaga = function () { return R.com('Escolher militar', 'button', dia()); };
  var marcador = function () { return R.com(/removido/, 'button', dia()); };
  var removidos = function () { return R.q('[aria-label^="Removidos das"]'); };
  var placaDe = function (nome, selo) { return function () {
    var e = R.com(nome, '*', dia());
    for (; e && e !== dia(); e = e.parentElement) if (e.textContent.indexOf(selo) >= 0 && e.textContent.indexOf('1000') >= 0) return e;
    return null;
  }; };
  var missoes = function () { var h = R.texto('Missões', 'h2'); return h ? h.closest('section,aside') || h.parentElement.parentElement : null; };

  /** Com a ficha aberta: o tipo e o período do afastamento. */
  function preenche(tipo, fala) {
    R.escolhe(function () { return R.q('#af-tipo'); }, tipo, { texto: fala, perto: 1.3, camera: forma });
    R.digita(function () { return R.q('#af-inicio'); }, INICIO, { deUmaVez: true, perto: 1.3, camera: forma });
    R.digita(function () { return R.q('#af-fim'); }, FIM, { deUmaVez: true, perto: 1.3, camera: forma });
  }
  /** Fecha a ficha; a Grade busca de novo e mostra o traço do militar. */
  function fecha(nome, fala) {
    R.toca(fechar, { texto: fala, espera: function () { return !janela() && comTraco(nome); } });
  }

  // ---------- 1. Abertura ----------
  R.cap('Abertura');
  R.diz('Quando um militar entra em curso, de licença ou de férias, a escala precisa saber disso.');
  R.diz('Neste vídeo: como lançar o afastamento, o que fazer com os serviços que o militar já tinha e como cada escolha aparece na Grade geral.');

  // ---------- 2. Lançar o afastamento ----------
  R.cap('Lançar o afastamento');
  R.diz('O afastamento é lançado na ficha do militar. O caminho mais curto é pela Grade geral.', { curto: true });
  var doCaminho = 'Entre em Confecção de escalas e abra a Grade geral.';
  R.toca(modulo, { espera: function () { return !!link('/grade')(); }, texto: doCaminho });
  R.toca(link('/grade'), { espera: function () { return !!nomeNaGrade('SAMPAIO')(); } });
  R.diz(doCaminho, { dur: 1.2 });
  var doNome = 'Clique no nome do militar: a ficha dele abre por cima da Grade.';
  R.diz(doNome, { foco: nomeNaGrade('SAMPAIO'), perto: 1.3, camera: ate('SAMPAIO', 6), curto: true });
  R.toca(nomeNaGrade('SAMPAIO'), { espera: function () { return !!blocoAf(); } });
  R.diz(doNome, { dur: 2 });
  var doBloco = 'Na ficha, abra o bloco Afastamentos e clique em Incluir afastamento.';
  R.diz(doBloco, { foco: blocoAf, curto: true });
  R.toca(tituloAf, { espera: function () { return !!incluir(); } });
  R.toca(incluir, { espera: function () { return !!R.q('#af-tipo'); } });
  preenche('Curso', 'Escolha o tipo de afastamento, o início e o fim.');
  R.diz('O motivo e o boletim são opcionais.', { foco: function () { return [R.q('#af-motivo').parentElement, R.q('#af-boletim').parentElement]; }, perto: 1.3, camera: forma });

  // ---------- 3. A escolha ----------
  R.cap('A escolha: manter ou remover');
  R.diz('Antes de gravar, o sistema confere a escala e mostra, dia a dia, os serviços que o militar já tem no período.', { foco: caixa, perto: 1.3, camera: forma });
  R.diz('Afastado, o militar não comparece a esses serviços. O que você decide é como isso fica na escala.', { foco: function () { return [manter(), remover()]; }, perto: 1.3, camera: forma });
  R.diz('Lançar e remover serviços altera a própria escala: o militar sai desses serviços, em qualquer escala e em qualquer unidade, e as vagas ficam abertas para outro militar.', { foco: remover, perto: 1.3, camera: forma });
  R.diz('Lançar e manter serviços não mexe na escala: as alocações continuam onde estão, e o afastamento justifica a ausência do militar.', { foco: manter, perto: 1.3, camera: forma });
  R.diz('Nos dois casos, o afastamento só alcança os serviços que ainda não começaram. O serviço que já passou e o turno que está em andamento não mudam.', { foco: caixa, perto: 1.3, camera: forma });

  // ---------- 4. Remover ----------
  R.cap('Remover: a escala muda');
  R.diz('Primeiro caso: o curso do 3º SGT SAMPAIO, com Lançar e remover serviços.', { foco: remover, perto: 1.3, camera: forma, curto: true });
  R.toca(remover, { dur: 1.5, perto: 1.3, camera: forma, espera: function () { return !!aviso(); } });
  R.diz('O sistema avisa quantos serviços saíram.', { foco: aviso, perto: 1.5, dur: 3.2, semRolar: true });
  R.diz('O afastamento fica registrado na ficha, com o período.', { foco: secao });
  var daProva = 'Feche a ficha: a Grade geral já mostra o afastamento.';
  fecha('SAMPAIO', daProva);
  R.diz(daProva, { dur: 2.4 });
  R.diz('Ele aparece como um traço tracejado âmbar no meio das células dos dias afastados.', { foco: dias('SAMPAIO'), perto: 1.2, camera: tres });
  R.diz('No primeiro dia, o tipo vem escrito.', { foco: function () { return cel('SAMPAIO', 4); }, perto: 1.7, camera: ate('SAMPAIO', 10) });
  R.passa(function () { return cel('SAMPAIO', 7); }, { texto: 'Parando o mouse sobre a célula, você vê o período inteiro.', perto: 1.6, camera: ate('SAMPAIO', 12) });
  R.diz('Os serviços dos dias 5, 9 e 13 saíram da escala: a célula mostra só o traço. Os colegas de equipe continuam com os deles.', { foco: dias('SAMPAIO'), perto: 1.2, camera: tres });

  // ---------- 5. Manter ----------
  R.cap('Manter: a escala fica como está');
  var doOutro = 'Agora o outro caso: a LTS do 3º SGT TELES, no mesmo período.';
  R.diz(doOutro, { foco: nomeNaGrade('TELES'), perto: 1.3, camera: ate('TELES', 6), curto: true });
  R.toca(nomeNaGrade('TELES'), { espera: function () { return !!incluir(); } });
  R.diz('Na ficha dele, Incluir afastamento.', { foco: incluir, curto: true });
  R.toca(incluir, { espera: function () { return !!R.q('#af-tipo'); } });
  preenche('LTS', 'O tipo é LTS; o início e o fim, os mesmos.');
  R.diz('Com Lançar e manter serviços, a escala não muda.', { foco: manter, perto: 1.3, camera: forma });
  R.toca(manter, { dur: 1.5, perto: 1.3, camera: forma, espera: function () { return !!aviso(); } });
  R.diz('O aviso confirma: os serviços foram mantidos.', { foco: aviso, perto: 1.5, dur: 3.2, semRolar: true });
  var doMantido = 'Na Grade, o traço do afastamento aparece, e os quadrados dos serviços continuam no lugar.';
  fecha('TELES', doMantido);
  R.diz(doMantido, { foco: dias('TELES'), perto: 1.2, camera: tres });
  R.diz('A alocação fica na escala, e o afastamento justifica a ausência.', { foco: dias('TELES'), perto: 1.2, camera: tres });

  // ---------- 6. A Grade geral ----------
  R.cap('A Grade geral, lado a lado');
  R.diz('Lado a lado. Este militar teve os serviços removidos: nos dias do afastamento, a célula mostra só o traço.', { foco: linha('SAMPAIO'), perto: 1.2, camera: tres });
  R.diz('Este teve os serviços mantidos: os quadrados coloridos continuam, por cima do traço.', { foco: linha('TELES'), perto: 1.2, camera: tres });
  R.diz('É assim que você reconhece um militar afastado que continua na escala.', { foco: linha('TELES'), perto: 1.2, camera: tres });
  var daLegenda = 'Na legenda, o item Afastado destaca só os afastamentos e apaga o resto.';
  R.toca(afastado, { espera: function () { return afastado().getAttribute('aria-pressed') === 'true'; }, texto: daLegenda });
  R.diz(daLegenda);
  R.toca(afastado, { espera: function () { return afastado().getAttribute('aria-pressed') !== 'true'; }, texto: 'Clicando de novo, a Grade volta ao normal.', dur: 3.2 });
  var doResumo = 'Clicando no número de um dia, abre o resumo dele: o sistema conta quantos militares estão afastados naquele dia.';
  R.toca(botaoDoDia, { espera: function () { return !!contagem(); }, texto: doResumo });
  R.diz(doResumo, { foco: contagem, perto: 1.5, camera: resumo });

  // ---------- 7. A Escala do mês ----------
  R.cap('Na Escala do mês');
  var daVaga = 'Na Escala do mês, a vaga de quem foi removido fica livre.';
  R.toca(link('/escala-do-mes'), { espera: function () { return !!dia(); }, texto: daVaga });
  R.diz(daVaga, { foco: vaga, perto: 1.25, dur: 4 });
  R.toca(marcador, { espera: function () { return !!removidos(); }, texto: 'E o turno mostra quantos militares foram removidos, e quem.', perto: 1.25 });
  R.diz('E o turno mostra quantos militares foram removidos, e quem.', { foco: function () { return [marcador(), removidos()]; }, perto: 1.5, semRolar: true });
  var doSelo = 'Quem foi mantido continua na placa, com um selo com o tipo do afastamento, como “LTS”.';
  R.diz(doSelo, { foco: placaDe('TELES', 'LTS'), perto: 1.6, antes: function () { if (removidos()) marcador().click(); }, esperaAntes: function () { return !removidos(); } });
  R.diz('Quem olha a escala vê que ele está escalado e afastado: a ausência está justificada.', { foco: placaDe('TELES', 'LTS'), perto: 1.6 });
  R.diz('Uma exceção: o expediente do ADM sai sempre. O expediente nunca cai em dia de afastamento.');
  var daMissao = 'O sistema também cria uma missão para os auxiliares administrativos da unidade (sem nenhum, para os gestores), com os dias que ficaram com vaga aberta.';
  R.toca(link('/'), { espera: function () { return !!modulo() && !!R.com('Vaga aberta', 'p,span,div,li,a'); }, texto: daMissao });
  R.diz(daMissao, { foco: missoes, perto: 1.3 });
  R.diz('Assim ninguém esquece de cobrir.', { foco: missoes, perto: 1.3 });

  // ---------- 8. Resumindo ----------
  R.cap('Resumindo');
  var doResumoFinal = 'Resumindo: lance o afastamento na ficha do militar, pela Grade geral, e decida.';
  R.toca(modulo, { espera: function () { return !!link('/grade')(); }, texto: doResumoFinal });
  R.toca(link('/grade'), { espera: function () { return comTraco('SAMPAIO') && comTraco('TELES'); } });
  R.diz(doResumoFinal, { dur: 3 });
  R.diz('Remover altera a escala: abre as vagas e avisa quem escala.', { foco: linha('SAMPAIO'), perto: 1.2, camera: tres });
  R.diz('Manter deixa as alocações, e o afastamento justifica a ausência.', { foco: linha('TELES'), perto: 1.2, camera: tres });
  R.diz('Na Grade geral, o traço âmbar mostra o afastamento nos dois casos, e os quadrados dizem se o militar continua na escala.', { foco: function () { return linha('SAMPAIO')().concat(linha('TELES')()); }, perto: 1.2, camera: tres });
};
