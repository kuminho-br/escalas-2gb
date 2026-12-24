// O roteiro do vídeo "O afastamento e a escala", passo a passo. As falas são as da UNIVERSIDADE (24/12/2026), ajustadas ao que a tela mostra; a lista dos ajustes está em roteiro.md.
// Cenário (apps/api/.dados/semente-afastamento.ts): 1ª SB, janeiro de 2027, escala Ordinário em rascunho. O 3º SGT SAMPAIO e o 3º SGT TELES, da mesma equipe, têm Pronto nos dias 5, 9 e 13.
window.montaRoteiro = function (R) {
  var INICIO = '2027-01-04', FIM = '2027-01-15', DIA = '2027-01-05';
  var bt = function (txt) { return function () { return R.texto(txt, 'button'); }; };
  var link = function (href) { return function () { return R.q('a[href="' + href + '"]'); }; };
  var modulo = function () { return R.q('[data-carta="escalas"] a'); };
  var busca = function () { return R.q('input[placeholder^="Buscar por nome"]'); };
  var naLista = function (nome) { return function () { return R.qq('a').filter(function (a) { return a.textContent.indexOf(nome) >= 0 && a.textContent.indexOf('1000') >= 0; }).pop() || null; }; };
  var secao = function () { var h = R.texto('Afastamentos', 'h3'); return h ? h.closest('section') || h.parentElement.parentElement : null; };
  var forma = function () { var e = R.q('#af-tipo'); return e ? e.closest('form') : null; };
  var caixa = function () {
    var e = R.com('Serviços no período', 'p,div,span', forma());
    for (; e && e !== forma(); e = e.parentElement) if (R.W().getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)') return e;
    return null;
  };
  var manter = bt('Lançar e manter serviços'), remover = bt('Lançar e remover serviços');
  var aviso = function () { return R.com('Afastamento lançado', 'div'); };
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
  var cel = function (nome, n) { return R.q('[aria-label^="3º SGT ' + nome + ', dia ' + n + ':"]'); };
  var linha = function (nome) { return function () { var c = cel(nome, 4); return c ? [c.closest('tr').querySelector('th'), cel(nome, 15)] : null; }; };
  var periodo = function (a, b) { return function () { return [cel(a, 4), cel(b, 15)]; }; };
  var afastado = function () { return R.texto('Afastado', 'button'); };
  var botaoDoDia = function () { return R.q('[data-dia-do-resumo="' + DIA + '"]'); };
  var contagem = function () { return R.com(/afastados? no dia/, 'p'); };
  var resumo = function () { var p = contagem(); return p ? p.closest('[role="dialog"]') || p.parentElement : null; };

  /** Da tela em que estiver até o formulário do afastamento do militar, já com o tipo e o período. */
  function lancar(nome, tipo, falas) {
    R.toca(modulo, { espera: function () { return !!link('/militares')(); }, texto: falas[0] });
    R.toca(link('/militares'), { espera: function () { return !!busca(); } });
    R.digita(busca, nome, { texto: falas[1], espera: function () { return !!naLista(nome)(); } });
    R.toca(naLista(nome), { espera: function () { return !!bt('Incluir afastamento')(); } });
    R.diz(falas[2], { foco: secao, curto: true });
    R.toca(bt('Incluir afastamento'), { espera: function () { return !!R.q('#af-tipo'); } });
    R.escolhe(function () { return R.q('#af-tipo'); }, tipo, { texto: falas[3], perto: 1.3, camera: forma });
    R.digita(function () { return R.q('#af-inicio'); }, INICIO, { deUmaVez: true, perto: 1.3, camera: forma });
    R.digita(function () { return R.q('#af-fim'); }, FIM, { deUmaVez: true, perto: 1.3, camera: forma });
  }

  // ---------- 1. Abertura ----------
  R.cap('Abertura');
  R.diz('Quando um militar sai de férias ou de licença, a escala precisa saber disso.');
  R.diz('Neste vídeo: como lançar o afastamento, o que fazer com os serviços que o militar já tinha e como cada escolha aparece na Grade geral.');

  // ---------- 2. Lançar o afastamento ----------
  R.cap('Lançar o afastamento');
  R.diz('O afastamento é lançado na ficha do militar.', { curto: true });
  lancar('SAMPAIO', 'Férias', [
    'Entre em Confecção de escalas e abra Militares.',
    'Procure o militar pelo nome ou pela matrícula e abra a ficha.',
    'Na ficha, vá ao bloco Afastamentos e clique em Incluir afastamento.',
    'Escolha o tipo de afastamento, o início e o fim.',
  ]);
  R.diz('O motivo e o boletim são opcionais. No motivo, nunca escreva diagnóstico.', { foco: function () { return [R.q('#af-motivo').parentElement, R.q('#af-boletim').parentElement]; }, perto: 1.3, camera: forma });

  // ---------- 3. A escolha ----------
  R.cap('A escolha: manter ou remover');
  R.diz('Antes de gravar, o sistema confere a escala e mostra, dia a dia, os serviços que o militar já tem no período.', { foco: caixa, perto: 1.3, camera: forma });
  R.diz('Agora você decide o que fazer com eles.', { foco: function () { return [manter(), remover()]; }, perto: 1.3, camera: forma });
  R.diz('Lançar e remover serviços tira o militar de todos esses serviços, em qualquer escala e em qualquer unidade. As vagas ficam abertas para outro militar.', { foco: remover, perto: 1.3, camera: forma });
  R.diz('Lançar e manter serviços registra o afastamento, mas deixa os serviços como estão.', { foco: manter, perto: 1.3, camera: forma });
  R.diz('Use quando o militar vai mesmo trabalhar nesses dias, por exemplo num curso que não impede o serviço.', { foco: manter, perto: 1.3, camera: forma });
  R.diz('Nos dois casos, o que já começou fica como está, inclusive o turno de hoje que já está em andamento.', { foco: caixa, perto: 1.3, camera: forma });

  // ---------- 4. Remover ----------
  R.cap('Remover: o que acontece na escala');
  R.diz('Primeiro caso: as férias do 3º SGT SAMPAIO, com Lançar e remover serviços.', { foco: remover, perto: 1.3, camera: forma, curto: true });
  R.toca(remover, { dur: 1.5, perto: 1.3, camera: forma, espera: function () { return !!aviso(); } });
  R.diz('O sistema avisa quantos serviços saíram.', { foco: aviso, perto: 1.5, dur: 3.2, semRolar: true });
  R.diz('O afastamento fica registrado na ficha, com o período.', { foco: secao });
  R.toca(link('/escala-do-mes'), { espera: function () { return !!dia(); }, texto: 'Na Escala do mês, a vaga fica livre.' });
  R.diz('Na Escala do mês, a vaga fica livre.', { foco: vaga, perto: 1.25, dur: 4 });
  R.toca(marcador, { espera: function () { return !!removidos(); }, texto: 'E o turno mostra quantos militares foram removidos, e quem.', perto: 1.25 });
  R.diz('E o turno mostra quantos militares foram removidos, e quem.', { foco: function () { return [marcador(), removidos()]; }, perto: 1.5, semRolar: true });
  var daMissao = 'O sistema também cria uma missão para os auxiliares administrativos da unidade (sem nenhum, para os gestores), com os dias que ficaram com vaga aberta.';
  R.toca(link('/'), { espera: function () { return !!modulo() && !!R.com('Vaga aberta', 'p,span,div,li,a'); }, texto: daMissao });
  R.diz(daMissao, { foco: missoes, perto: 1.3 });
  R.diz('Assim ninguém esquece de cobrir.', { foco: missoes, perto: 1.3 });

  // ---------- 5. Manter ----------
  R.cap('Manter: o que acontece na escala');
  R.diz('Agora o outro caso: o curso do 3º SGT TELES, no mesmo período.', { curto: true });
  lancar('TELES', 'Curso', [
    'Agora o outro caso: o curso do 3º SGT TELES, no mesmo período.',
    'A ficha dele, o bloco Afastamentos e Incluir afastamento.',
    'A ficha dele, o bloco Afastamentos e Incluir afastamento.',
    'O tipo é Curso; o início e o fim, os mesmos.',
  ]);
  R.diz('Com Lançar e manter serviços, a escala continua igual.', { foco: manter, perto: 1.3, camera: forma });
  R.toca(manter, { dur: 1.5, perto: 1.3, camera: forma, espera: function () { return !!aviso(); } });
  R.diz('O aviso confirma: os serviços foram mantidos.', { foco: aviso, perto: 1.5, dur: 3.2, semRolar: true });
  var doSelo = 'Na placa do militar aparece um selo com o tipo do afastamento, como “Curso”.';
  R.toca(link('/escala-do-mes'), { espera: function () { return !!dia(); }, texto: doSelo });
  R.diz(doSelo, { foco: placaDe('TELES', 'Curso'), perto: 1.6 });
  R.diz('Quem olha a escala sabe que ele está afastado, mas escalado.', { foco: placaDe('TELES', 'Curso'), perto: 1.6 });
  R.diz('Uma exceção: o expediente do ADM sai sempre. O expediente nunca cai em dia de afastamento.');

  // ---------- 6. A Grade geral ----------
  R.cap('A Grade geral, lado a lado');
  var doTraco = 'Na Grade geral, o afastamento aparece como um traço tracejado âmbar no meio das células dos dias afastados.';
  R.toca(link('/grade'), { espera: function () { return !!cel('SAMPAIO', 5); }, texto: doTraco });
  R.diz(doTraco, { foco: periodo('SAMPAIO', 'TELES'), perto: 1.2 });
  R.diz('No primeiro dia, o tipo vem escrito.', { foco: function () { return [cel('SAMPAIO', 4), cel('TELES', 4)]; }, perto: 1.7, camera: function () { return linha('SAMPAIO')().slice(0, 1).concat(cel('TELES', 10)); } });
  R.passa(function () { return cel('SAMPAIO', 7); }, { texto: 'Parando o mouse sobre a célula, você vê o período inteiro.', perto: 1.6, camera: function () { return linha('SAMPAIO')().slice(0, 1).concat(cel('TELES', 12)); } });
  R.diz('Este militar teve os serviços removidos: nos dias do afastamento, a célula mostra só o traço, sem nenhum serviço.', { foco: linha('SAMPAIO'), perto: 1.2, camera: periodo('SAMPAIO', 'TELES') });
  R.diz('Este teve os serviços mantidos: os quadrados coloridos dos serviços continuam, por cima do traço do afastamento.', { foco: linha('TELES'), perto: 1.2, camera: periodo('SAMPAIO', 'TELES') });
  R.diz('É assim que você reconhece um militar afastado e escalado ao mesmo tempo.', { foco: linha('TELES'), perto: 1.2, camera: periodo('SAMPAIO', 'TELES') });
  var daLegenda = 'Na legenda, o item Afastado destaca só os afastamentos e apaga o resto.';
  R.toca(afastado, { espera: function () { return afastado().getAttribute('aria-pressed') === 'true'; }, texto: daLegenda });
  R.diz(daLegenda);
  R.toca(afastado, { espera: function () { return afastado().getAttribute('aria-pressed') !== 'true'; }, texto: 'Clicando de novo, a Grade volta ao normal.', dur: 3.2 });
  var doResumo = 'Clicando no número de um dia, abre o resumo dele: o sistema conta quantos militares estão afastados naquele dia.';
  R.toca(botaoDoDia, { espera: function () { return !!contagem(); }, texto: doResumo });
  R.diz(doResumo, { foco: contagem, perto: 1.5, camera: resumo });

  // ---------- 7. Resumindo ----------
  R.cap('Resumindo');
  R.diz('Resumindo: lance o afastamento na ficha e decida.', { antes: function () { var b = botaoDoDia(); if (b && b.getAttribute('aria-pressed') === 'true') b.click(); }, esperaAntes: function () { return !contagem(); } });
  R.diz('Remover abre as vagas e avisa quem escala.', { foco: linha('SAMPAIO'), perto: 1.2, camera: periodo('SAMPAIO', 'TELES') });
  R.diz('Manter deixa os serviços, com o selo na placa.', { foco: linha('TELES'), perto: 1.2, camera: periodo('SAMPAIO', 'TELES') });
  R.diz('Na Grade geral, o traço âmbar mostra o afastamento nos dois casos, e os quadrados dizem se o militar continua escalado.', { foco: function () { return linha('SAMPAIO')().concat(linha('TELES')()); }, perto: 1.2, camera: periodo('SAMPAIO', 'TELES') });
};
