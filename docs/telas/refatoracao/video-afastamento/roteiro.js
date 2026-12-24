// O roteiro do vídeo "Afastamentos do militar", passo a passo. As falas partem das da UNIVERSIDADE (24/12/2026), com as correções do usuário nas revisões das versões 1 e 2; a lista está em roteiro.md.
// Cenário (apps/api/.dados/semente-afastamento.ts): 1ª SB, janeiro de 2027, escala Ordinário publicada em 20/12. O 3º SGT SAMPAIO e o 3º SGT TELES, da mesma equipe, têm Pronto nos dias 1, 5, 9 e 13.
window.montaRoteiro = function (R) {
  var cl = function (x) { return Math.max(0, Math.min(1, x)); };
  var bt = function (txt) { return function () { return R.texto(txt, 'button'); }; };
  var link = function (href) { return function () { return R.q('a[href="' + href + '"]'); }; };
  var modulo = function () { return R.q('[data-carta="escalas"] a'); };

  // a Grade geral
  var cel = function (nome, n) { return R.q('[aria-label*=" ' + nome + ', dia ' + n + ':"]'); };
  var linhaDe = function (nome) { var c = cel(nome, 4); return c ? c.closest('tr') : null; };
  var nomeNaGrade = function (nome) { return function () { var t = linhaDe(nome); return t ? t.querySelector('[data-abrir-ficha]') : null; }; };
  var linha = function (nome) { return function () { var t = linhaDe(nome); return t ? [t.querySelector('th'), cel(nome, 15)] : null; }; };
  var dias = function (nome, de) { return function () { return [cel(nome, de), cel(nome, 15)]; }; };
  var ate = function (nome, n) { return function () { var t = linhaDe(nome); return t ? [t.querySelector('th'), cel(nome, n)] : null; }; };
  var tres = function () { var t = linhaDe('RAMALHO'); return t ? [t.querySelector('th'), cel('TELES', 15)] : null; };   // as três linhas vizinhas: quem não se afastou serve de comparação
  var comTraco = function (nome) { var c = cel(nome, 7); return !!c && !!c.getAttribute('title'); };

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

  // o Efetivo do dia e o PDF dele
  var gerar = bt('Gerar PDF'), baixar = bt('Baixar o PDF');
  var gerado = function () { return R.q('[aria-label="PDF gerado agora"]'); };
  // A folha: a primeira página do PDF que o sistema gerou neste cenário (efetivo-do-dia.png), aberta por cima do site como num leitor de PDF. As marcas dizem onde ficam, na página, as linhas de que o vídeo fala.
  var folha = function () { return R.q('#folha-do-pdf'); };
  var marca = function (nome) { return function () { return R.q('#folha-do-pdf [data-marca="' + nome + '"]'); }; };
  var folhaPronta = function () { var i = R.q('#folha-do-pdf img'); return !!i && i.complete && i.naturalWidth > 0; };
  function abreFolha() {
    var f = R.D().createElement('div'); f.id = 'folha-do-pdf';
    f.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#2E3136;opacity:0;overflow:hidden';
    var m = function (nome, l, t, w, h) { return '<i data-marca="' + nome + '" style="position:absolute;left:' + l + '%;top:' + t + '%;width:' + w + '%;height:' + h + '%"></i>'; };
    f.innerHTML =
      '<div style="position:absolute;left:0;right:0;top:0;height:44px;display:flex;align-items:center;padding:0 22px;background:#1F2125;color:#E8EAED;font-size:14px;font-weight:500">' +
        '<span>efetivo-1a-sb-2027-01-05.pdf</span><span style="margin-left:auto;color:#A9AEB6">Página 1 de 2</span></div>' +
      '<div style="position:absolute;left:270px;top:64px;width:900px;background:#fff;box-shadow:0 10px 40px rgba(0,0,0,.45)">' +
        '<img src="/video/efetivo-do-dia.png" alt="" style="display:block;width:100%;max-width:none">' +
        m('cabeca', 5.6, 11.6, 88.8, 5.6) + m('guarnicao', 6.2, 22.7, 87.6, 9.5) + m('vago', 20.6, 24.75, 73.2, 1.68) + m('saiu', 20.6, 26.52, 73.2, 1.6) + m('linhas', 20.6, 24.75, 73.2, 3.4) +
      '</div>';
    R.D().body.appendChild(f);
  }
  var aparece = function (dt) { var f = folha(); if (f) f.style.opacity = cl((dt - 1.05) / .35); };
  var some = function (dt) { var f = folha(); if (!f) return; f.style.opacity = 1 - cl(dt / .4); if (dt >= .45) f.remove(); };
  /** Com a folha ainda na frente: fecha o painel do PDF e volta para a Grade geral. */
  function voltaParaAGrade() {
    var x = R.q('[role="dialog"] button[aria-label="Fechar"]'); if (x) x.click();
    link('/grade')().click();
  }

  /** Com a ficha aberta: o tipo e o período do afastamento. */
  function preenche(tipo, inicio, fim, fala) {
    R.escolhe(function () { return R.q('#af-tipo'); }, tipo, { texto: fala, perto: 1.3, camera: forma });
    R.digita(function () { return R.q('#af-inicio'); }, inicio, { deUmaVez: true, perto: 1.3, camera: forma });
    R.digita(function () { return R.q('#af-fim'); }, fim, { deUmaVez: true, perto: 1.3, camera: forma });
  }
  /** Fecha a ficha; a Grade busca de novo e mostra o traço do militar. */
  function fecha(nome, fala) {
    R.toca(fechar, { texto: fala, espera: function () { return !janela() && comTraco(nome); } });
  }

  // ---------- 1. Abertura ----------
  R.cap('Abertura');
  R.diz('Quando um militar entra em curso, de licença ou de férias, a escala precisa saber disso.');
  R.diz('Neste vídeo: como lançar o afastamento, o que fazer com os serviços que o militar já tinha e como cada escolha aparece na Grade geral e no Efetivo do dia.');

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
  preenche('Curso', '2027-01-04', '2027-01-15', 'Escolha o tipo de afastamento, o início e o fim.');
  R.diz('O motivo e o boletim são opcionais.', { foco: function () { return [R.q('#af-motivo').parentElement, R.q('#af-boletim').parentElement]; }, perto: 1.3, camera: forma });

  // ---------- 3. A escolha ----------
  R.cap('A escolha: manter ou remover');
  R.diz('Antes de gravar, o sistema confere a escala e mostra, dia a dia, os serviços que o militar já tem no período.', { foco: caixa, perto: 1.3, camera: forma });
  R.diz('Afastado, o militar não comparece a esses serviços. O que você decide é como isso fica na escala.', { foco: function () { return [manter(), remover()]; }, perto: 1.3, camera: forma });
  R.diz('Lançar e remover serviços altera a própria escala: o militar sai desses serviços, em qualquer escala e em qualquer unidade, e as vagas ficam abertas para outro militar.', { foco: remover, perto: 1.3, camera: forma });
  R.diz('Lançar e manter serviços não mexe na escala: as alocações continuam onde estão, e o afastamento justifica a ausência do militar.', { foco: manter, perto: 1.3, camera: forma });
  R.diz('Nos dois casos, o afastamento só alcança os serviços que ainda não começaram. O serviço que já passou e o turno que está em andamento não mudam.', { foco: caixa, perto: 1.3, camera: forma });

  // ---------- 4. Manter ----------
  R.cap('Manter: a escala fica como está');
  R.diz('Primeiro caso: o curso do 3º SGT SAMPAIO, com Lançar e manter serviços.', { foco: manter, perto: 1.3, camera: forma, curto: true });
  R.toca(manter, { dur: 1.5, perto: 1.3, camera: forma, espera: function () { return !!aviso(); } });
  R.diz('O sistema confirma quantos serviços foram mantidos.', { foco: aviso, perto: 1.5, dur: 3.2, semRolar: true });
  R.diz('O afastamento fica registrado na ficha, com o período.', { foco: secao });
  var daProva = 'Feche a ficha: a Grade geral já mostra o afastamento.';
  fecha('SAMPAIO', daProva);
  R.diz(daProva, { dur: 2.4 });
  R.diz('Ele aparece como um traço tracejado âmbar no meio das células dos dias afastados.', { foco: dias('SAMPAIO', 4), perto: 1.2, camera: tres });
  R.diz('No primeiro dia, o tipo vem escrito.', { foco: function () { return cel('SAMPAIO', 4); }, perto: 1.7, camera: ate('SAMPAIO', 10) });
  R.passa(function () { return cel('SAMPAIO', 7); }, { texto: 'Parando o mouse sobre a célula, você vê o período inteiro.', perto: 1.6, camera: ate('SAMPAIO', 12) });
  R.diz('Os quadrados dos serviços dos dias 5, 9 e 13 continuam no lugar: a alocação fica na escala, e o afastamento justifica a ausência.', { foco: dias('SAMPAIO', 4), perto: 1.2, camera: tres });

  // ---------- 5. O PDF do Efetivo do dia ----------
  R.cap('No PDF do Efetivo do dia');
  var doPdf = 'E no dia do serviço? Abra o Efetivo do dia e clique em Gerar PDF.';
  R.diz(doPdf, { foco: link('/efetivo-por-dia'), curto: true });
  R.toca(link('/efetivo-por-dia'), { espera: function () { return !!gerar() && !gerar().disabled && !!R.com('05/01/2027', 'button') && !!R.com('SAMPAIO', 'span,b,p,div'); } });
  R.toca(gerar, { espera: function () { return !!baixar(); } });
  var doArquivo = 'O sistema gera o documento do dia 5 de janeiro.';
  R.diz(doArquivo, { foco: gerado, curto: true });
  R.toca(baixar, { faz: abreFolha, espera: folhaPronta, cada: aparece, dur: 1.9 });
  R.diz(doArquivo, { dur: 1.6, semMouse: true });
  R.diz('No papel, a função do militar afastado fica como “(vago)”.', { foco: marca('vago'), margem: 2, perto: 1.7, camera: marca('guarnicao'), semMouse: true });
  R.diz('Logo abaixo vem quem saiu: o nome riscado e, entre parênteses, o tipo do afastamento.', { foco: marca('saiu'), margem: 2, perto: 1.7, camera: marca('guarnicao'), semMouse: true });
  R.diz('Quem lê o efetivo do dia vê que a função está sem o militar, e por quê.', { foco: marca('linhas'), margem: 2, perto: 1.7, camera: marca('guarnicao'), semMouse: true });

  // ---------- 6. Remover ----------
  R.cap('Remover: a escala muda');
  var doOutro = 'Agora o outro caso: as férias do 3º SGT TELES, de 1º a 15 de janeiro.';
  R.pausa(.8, { texto: doOutro, antes: voltaParaAGrade, esperaAntes: function () { return !!nomeNaGrade('TELES')() && comTraco('SAMPAIO'); }, cada: some, semMouse: true, perto: 1.7, camera: marca('guarnicao') });   // a câmera fica onde estava enquanto a folha some
  R.diz(doOutro, { foco: nomeNaGrade('TELES'), perto: 1.3, camera: ate('TELES', 6), curto: true });
  R.toca(nomeNaGrade('TELES'), { espera: function () { return !!incluir(); } });
  R.diz('Na ficha dele, Incluir afastamento.', { foco: incluir, curto: true });
  R.toca(incluir, { espera: function () { return !!R.q('#af-tipo'); } });
  preenche('Férias', '2027-01-01', '2027-01-15', 'O tipo é Férias; o período, de 1º a 15 de janeiro.');
  R.diz('Com Lançar e remover serviços, o militar sai da escala nesses dias.', { foco: remover, perto: 1.3, camera: forma });
  R.toca(remover, { dur: 1.5, perto: 1.3, camera: forma, espera: function () { return !!aviso(); } });
  R.diz('O sistema avisa quantos serviços saíram.', { foco: aviso, perto: 1.5, dur: 3.2, semRolar: true });
  var doRemovido = 'Na Grade, os serviços dos dias 1, 5, 9 e 13 saíram da escala: a célula mostra só o traço.';
  fecha('TELES', doRemovido);
  R.diz(doRemovido, { foco: dias('TELES', 1), perto: 1.2, camera: tres });

  // ---------- 7. Resumindo ----------
  R.cap('Resumindo');
  R.diz('Resumindo: lance o afastamento na ficha do militar, pela Grade geral, e decida.', { perto: 1.2, camera: tres });
  R.diz('Manter deixa as alocações na escala: os quadrados continuam por cima do traço, e o PDF do Efetivo do dia mostra quem saiu e por quê.', { foco: linha('SAMPAIO'), perto: 1.2, camera: tres });
  R.diz('Remover altera a escala: o militar sai dos serviços, e as vagas ficam abertas para outro militar.', { foco: linha('TELES'), perto: 1.2, camera: tres });
  R.diz('Na Grade geral, o traço âmbar mostra o afastamento nos dois casos, e os quadrados dizem se o militar continua na escala.', { foco: function () { return linha('SAMPAIO')().concat(linha('TELES')()); }, perto: 1.2, camera: tres });
};
