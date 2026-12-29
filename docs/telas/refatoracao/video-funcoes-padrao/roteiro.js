// O roteiro do vídeo "Funções padrão", passo a passo. As legendas seguem a tela de hoje (a janela "Funções padrão" e a "Gerar pré-escala" da Escala do mês); a lista está em roteiro.md.
// Cenário (apps/api/.dados/semente-funcoes-padrao.ts): a 1ª SB, escala Ordinário. Dezembro de 2026 é o primeiro mês com funções padrão; em janeiro de 2027 a janela vem copiada e a pré-escala é gerada.
// A Equipe Alfa tem seis militares para sete vagas (o Sd DANTAS acumula a de socorrista), e o Cb VIEIRA, motorista do Incêndio, tem férias de 10 a 19/01 (a reserva, o Sd MOURA, assume).
window.montaRoteiro = function (R) {
  // ---- a Escala do mês ----
  var doAlto = function (txt) { return function () { return R.qq('button').filter(function (b) { return b.textContent.trim() === txt && !b.closest('[role="dialog"]') && b.getClientRects().length; })[0] || null; }; };
  var seta = function (nome) { return function () { return R.q('button[aria-label="' + nome + '"]'); }; };
  var turno = function (data, n) { return function () { var d = R.q('#dia-' + data); return d ? d.querySelectorAll('[data-faixa]')[n] || null : null; }; };
  var cartoes = function (data, n) { return function () { var f = turno(data, n)(); return f ? f.querySelector('[data-cards-do-turno]') : null; }; };
  /** A função de uma guarnição num turno do dia (o rótulo e os lugares); com `nome`, a placa do militar nela; com `rotulo`, o botão com esse texto. */
  var naFuncao = function (data, n, guarnicao, funcao, nome, rotulo) {
    return function () {
      var f = turno(data, n)(); if (!f) return null;
      var cartao = Array.from(f.querySelectorAll('[data-cartao]')).filter(function (c) { return c.querySelector('h4').textContent.trim() === guarnicao; })[0]; if (!cartao) return null;
      var fun = Array.from(cartao.querySelectorAll('[data-funcao-do-cartao]')).filter(function (x) { return x.querySelector('[data-cabecalho-funcao] span').textContent.trim() === funcao; })[0]; if (!fun) return null;
      if (rotulo) return R.com(rotulo, 'button', fun);
      if (!nome) return fun;
      return Array.from(fun.querySelectorAll('[data-placa]')).filter(function (p) { return p.textContent.indexOf(nome) >= 0; })[0] || null;
    };
  };

  // ---- a janela (a "Funções padrão" e a "Gerar pré-escala") ----
  var janela = function () { return R.q('[role="dialog"]'); };
  var naJanela = function (txt) { return function () { return R.texto(txt, 'button', janela()); }; };
  var cabecalho = function () { var j = janela(), t = j ? j.querySelector('h2') : null; return t ? t.parentElement : null; };
  var nota = function () { var j = janela(); return j ? Array.from(j.querySelectorAll('p[role="status"]')).filter(function (p) { return /Primeiro mês|Copiado de/.test(p.textContent); })[0] || null : null; };
  var pe = function () { var j = janela(), b = j ? R.texto('Salvar padrões', 'button', j) : null; return b ? b.parentElement.parentElement : null; };
  var contagem = function () { var p = pe(); return p ? p.querySelector('[role="status"]') : null; };
  var fecharJanela = function () { var j = janela(); return j ? j.querySelector('[data-slot="dialog-close"]') : null; };
  var cabecasDeEquipe = function () { var j = janela(); return j ? Array.from(j.querySelectorAll('h4 > button')) : []; };
  var cabecaDaEquipe = function (equipe) { return function () { return cabecasDeEquipe().filter(function (b) { return b.querySelector('b').textContent.trim() === equipe; })[0] || null; }; };
  var painel = function (equipe) { return function () { var c = cabecaDaEquipe(equipe)(); return c ? c.closest('section') : null; }; };
  var faltam = function () { return R.q('[role="group"][aria-label="Vagas descobertas da Alfa"]'); };
  var vaga = function (txt) { return function () { return R.texto(txt, 'button', faltam()); }; };
  var podem = function () { var g = faltam(), h = g ? g.querySelector('h5') : null; return h ? h.parentElement : null; };
  var lista = function (rotulo) { return function () { return R.q('select[aria-label="' + rotulo + '"]'); }; };
  var guarnicao = function (quem) { return lista('Guarnição padrão de ' + quem); };
  var funcao = function (quem) { return lista('Função padrão de ' + quem); };
  var reserva = function (quem) { return lista('Reserva de ' + quem); };
  var linha = function (quem) { return function () { var s = guarnicao(quem)(); return s ? s.closest('.grid.gap-1\\.5') : null; }; };
  var botaoMais = function (quem) { return function () { return R.q('button[aria-label="Acumular outra função para ' + quem + '"]'); }; };
  var avisoDaReserva = function () { return R.com('Sem a CNH D', 'span', janela()); };
  var aviso = function () { return R.qq('[role="status"]').filter(function (a) { return a.textContent.indexOf('salvos.') >= 0; })[0] || null; };

  // a câmera da janela: os 500 pontos de baixo dela (o alto da equipe, as seis linhas e o pé), que não cabem inteiros acima da faixa da legenda com a tela toda à vista
  var QUADRO = { getBoundingClientRect: function () { var j = janela(), b = j ? j.getBoundingClientRect() : { left: 0, right: 1440, bottom: 810 }; return { left: b.left, right: b.right, top: b.bottom - 500, bottom: b.bottom }; } };
  var J = function (o) { o = o || {}; if (!o.perto) { o.perto = 1.12; o.camera = function () { return QUADRO; }; } if (o.semRolar === undefined) o.semRolar = true; return o; };
  // a câmera da janela pequena da pré-escala
  var P = function (o) { o = o || {}; o.perto = 1.4; o.camera = janela; return o; };

  // ---------- 1. Onde fica ----------
  R.cap('Onde fica');
  R.diz('A função padrão diz em que guarnição e em que função cada militar do Pronto trabalha.', { foco: cartoes('2026-12-01', 0) });
  R.diz('Com ela, a pré-escala já põe cada um na sua vaga, nos turnos A e B.', { foco: cartoes('2026-12-01', 0) });
  var abrir = 'Na Escala do mês, clique em Funções padrão.';
  R.diz(abrir, { foco: doAlto('Funções padrão'), curto: true });
  R.toca(doAlto('Funções padrão'), { espera: function () { return !!guarnicao('Sd CUNHA')(); } });
  R.diz('A janela vale para a escala e o mês que estão abertos: Ordinário, dezembro de 2026.', { foco: cabecalho });
  R.diz('No primeiro mês, todos começam sem padrão.', { foco: nota });
  R.diz('Cada equipe fica num painel, do militar mais antigo ao mais moderno.', J({ foco: painel('Alfa') }));

  // ---------- 2. As vagas que faltam ----------
  R.cap('As vagas que faltam');
  R.diz('No alto da equipe, “Faltam” mostra as vagas do mínimo que ainda não têm ninguém.', J({ foco: faltam }));
  var verQuem = 'Clique numa vaga para ver quem da equipe pode cobri-la.';
  R.diz(verQuem, J({ foco: vaga('Motorista (Incêndio)'), curto: true }));
  R.toca(vaga('Motorista (Incêndio)'), J({ espera: function () { return !!podem(); } }));
  R.diz('O motorista do Incêndio pede CNH D. Na Alfa, só o Cb VIEIRA e o Sd MOURA podem cobrir.', J({ foco: podem }));
  R.toca(vaga('Motorista (Incêndio)'), J({ espera: function () { return !podem(); } }));

  // ---------- 3. Preencher ----------
  R.cap('Preencher');
  R.escolhe(guarnicao('2º Sgt ROCHA'), 'Incêndio (ABT)', J({ texto: 'Em cada linha, escolha a guarnição e depois a função.' }));
  R.escolhe(funcao('2º Sgt ROCHA'), 'Chefe de Guarnição', J());
  R.diz('A linha fica marcada, e a vaga sai da lista de “Faltam”.', J({ foco: function () { return [faltam(), linha('2º Sgt ROCHA')()]; } }));
  R.escolhe(guarnicao('Cb VIEIRA'), 'Incêndio (ABT)', J({ texto: 'O Cb VIEIRA é o motorista do Incêndio.' }));
  R.escolhe(funcao('Cb VIEIRA'), 'Motorista', J());
  R.escolhe(guarnicao('Sd DANTAS'), 'Incêndio (ABT)', J({ texto: 'O Sd DANTAS e o Sd MOURA são os combatentes.', dur: 3 }));
  R.escolhe(funcao('Sd DANTAS'), 'Combatente', J({ dur: 3 }));
  R.escolhe(guarnicao('Sd MOURA'), 'Incêndio (ABT)', J({ dur: 3 }));
  R.escolhe(funcao('Sd MOURA'), 'Combatente', J({ dur: 3 }));
  R.escolhe(guarnicao('Sd PAIVA'), 'Incêndio (ABT)', J({ texto: 'O Sd PAIVA tem CNH C. Veja a lista de funções do Incêndio para ele.' }));
  R.olha(funcao('Sd PAIVA'), J({ texto: 'A função que o militar não pode ocupar fica apagada, com o motivo: está cheia, ou pede uma CNH que ele não tem.', dur: 8.6 }));
  R.escolhe(guarnicao('Sd PAIVA'), 'Resgate (AR)', J({ texto: 'Ele fica como motorista do Resgate, que pede CNH C.' }));
  R.escolhe(funcao('Sd PAIVA'), 'Motorista', J());
  R.escolhe(guarnicao('Sd CUNHA'), 'Resgate (AR)', J({ texto: 'O Sd CUNHA é socorrista do Resgate.', dur: 3 }));
  R.escolhe(funcao('Sd CUNHA'), 'Socorrista', J({ dur: 3 }));

  // ---------- 4. O acúmulo ----------
  R.cap('O acúmulo');
  R.diz('A Alfa tem seis militares para sete vagas: ainda falta um socorrista.', J({ foco: faltam }));
  var doMais = 'O mais, no fim da linha, acrescenta uma função que o militar acumula.';
  R.diz(doMais, J({ foco: botaoMais('Sd DANTAS'), curto: true }));
  R.toca(botaoMais('Sd DANTAS'), J({ espera: function () { return !!lista('Guarnição do acúmulo 1 de Sd DANTAS')(); } }));
  R.escolhe(lista('Guarnição do acúmulo 1 de Sd DANTAS'), 'Resgate (AR)', J({ texto: 'O Sd DANTAS, combatente do Incêndio, acumula a vaga de socorrista do Resgate.' }));
  R.escolhe(lista('Função do acúmulo 1 de Sd DANTAS'), 'Socorrista', J());
  R.diz('Agora todas as vagas do mínimo têm alguém.', J({ foco: faltam }));

  // ---------- 5. A reserva ----------
  R.cap('A reserva');
  R.diz('A reserva é quem da equipe assume a vaga nos dias em que o titular está afastado.', J({ foco: reserva('Cb VIEIRA') }));
  R.escolhe(reserva('Cb VIEIRA'), 'Sd DANTAS', J({ texto: 'Na linha do motorista do Incêndio, escolha a reserva.' }));
  R.diz('A janela avisa: sem a CNH D, o Sd DANTAS não cobre esta vaga.', { foco: avisoDaReserva, perto: 1.35, camera: linha('Cb VIEIRA'), semRolar: true });
  R.escolhe(reserva('Cb VIEIRA'), 'Sd MOURA', J({ texto: 'Troque para o Sd MOURA, que tem CNH D.' }));
  R.diz('Quando assume, a reserva deixa a própria vaga: o Sd MOURA sai de combatente para dirigir.', J({ foco: linha('Sd MOURA') }));

  // ---------- 6. Salvar ----------
  R.cap('Salvar');
  // as outras três equipes, em ritmo acelerado: sete militares cada, um em cada vaga
  var VAGAS = [['Incêndio (ABT)', 'Chefe de Guarnição'], ['Incêndio (ABT)', 'Motorista'], ['Incêndio (ABT)', 'Combatente'], ['Incêndio (ABT)', 'Combatente'], ['Resgate (AR)', 'Motorista'], ['Resgate (AR)', 'Socorrista'], ['Resgate (AR)', 'Socorrista']];
  var OUTRAS = [];
  [['3º Sgt BARROS', 'Cb LINS', 'Sd FARIAS', 'Sd GOMES', 'Sd TORRES', 'Sd NEVES', 'Sd REIS'], ['2º Sgt CAMPOS', 'Cb MELO', 'Sd PINTO', 'Sd SOUTO', 'Sd LEAL', 'Sd RAMOS', 'Sd VIANA'], ['3º Sgt FREIRE', 'Cb AGUIAR', 'Sd BRITO', 'Sd COSTA', 'Sd MAIA', 'Sd NOVAES', 'Sd SERRA']].forEach(function (equipe) {
    equipe.forEach(function (quem, i) { OUTRAS.push({ sel: guarnicao(quem), opcao: VAGAS[i][0] }, { sel: funcao(quem), opcao: VAGAS[i][1] }); });
  });
  R.acelera(OUTRAS, J({ texto: 'As outras equipes se preenchem do mesmo jeito.' }));
  R.diz('O pé da janela conta as mudanças. Nada foi gravado ainda.', J({ foco: contagem }));
  var deSalvar = 'Clique em Salvar padrões. Descartar desfaz o que não foi salvo.';
  R.diz(deSalvar, J({ foco: function () { return [naJanela('Descartar')(), naJanela('Salvar padrões')()]; }, curto: true }));
  R.toca(naJanela('Salvar padrões'), J({ espera: function () { return !janela() && !!aviso(); } }));
  // o aviso fica 4 s na tela, no pé dela: de perto, para não ficar atrás da faixa da legenda
  R.diz('O sistema confirma: Padrões de dezembro salvos.', { foco: aviso, perto: 1.3, camera: aviso, dur: 3 });

  // ---------- 7. O mês seguinte ----------
  R.cap('O mês seguinte');
  var irAJaneiro = 'No mês seguinte, não é preciso preencher de novo. Vá a janeiro.';
  R.diz(irAJaneiro, { foco: seta('Próximo mês'), curto: true });
  R.toca(seta('Próximo mês'), { espera: function () { return !!R.q('#dia-2027-01-31') && !R.q('#dia-2026-12-01'); } });
  R.toca(doAlto('Funções padrão'), { texto: 'Abra Funções padrão.', espera: function () { return !!nota() && cabecasDeEquipe().length === 4; } });
  R.diz('A janela já vem copiada de dezembro. O que você mudar aqui vale só para janeiro.', { foco: nota });
  var abrirEquipe = 'Abra uma equipe para conferir.';
  R.diz(abrirEquipe, { foco: cabecaDaEquipe('Alfa'), curto: true });
  R.toca(cabecaDaEquipe('Alfa'), { espera: function () { return !!guarnicao('Cb VIEIRA')(); } });
  R.diz('A linha do Cb VIEIRA mostra as férias dele: de 10 a 19 de janeiro. A reserva é o Sd MOURA.', { foco: linha('Cb VIEIRA'), perto: 1.35, camera: linha('Cb VIEIRA'), semRolar: true });
  var fechar = 'Sem mudança, não há o que salvar: feche a janela.';
  R.diz(fechar, { foco: fecharJanela, curto: true });
  R.toca(fecharJanela, { espera: function () { return !janela(); } });

  // ---------- 8. A pré-escala ----------
  R.cap('A pré-escala');
  var gerar = 'Agora clique em Gerar pré-escala.';
  R.diz(gerar, { foco: doAlto('Gerar pré-escala'), curto: true });
  R.toca(doAlto('Gerar pré-escala'), { espera: function () { return !!R.q('#pe-equipe') && !!R.com('Na função padrão:', 'p', janela()); } });
  R.diz('A equipe do dia 1 já vem escolhida, pelo mês anterior.', P({ foco: function () { var c = R.q('#pe-equipe'); return c ? c.parentElement : null; } }));
  R.diz('Todos os serviços entram na função padrão, e os acúmulos entram junto.', P({ foco: function () { return [R.com('Na função padrão:', 'p', janela()), R.com('acúmulos das funções padrão', 'p', janela())]; } }));
  R.diz('A prévia avisa: nos dias 10, 14 e 18, o Sd MOURA cobre o motorista, que está de férias.', P({ foco: function () { return R.com('cobriu Motorista', 'p', janela()); } }));
  var gravar = 'Clique em Gravar pré-escala.';
  R.diz(gravar, P({ foco: naJanela('Gravar pré-escala'), curto: true }));
  R.toca(naJanela('Gravar pré-escala'), P({ espera: function () { return !janela() && !!R.com('Pré-escala gravada', 'p'); } }));
  R.diz('A escala de janeiro está montada, com cada militar na sua vaga.', { foco: cartoes('2027-01-01', 0) });
  // o dia 10 é da Alfa, e o Cb VIEIRA está de férias
  var D10 = { perto: 1.2, camera: cartoes('2027-01-10', 0) };
  var noDia10 = function (o) { o.perto = D10.perto; o.camera = D10.camera; return o; };
  R.diz('No dia 10, o Cb VIEIRA está de férias: quem dirige o Incêndio é o Sd MOURA, a reserva.', noDia10({ foco: naFuncao('2027-01-10', 0, 'Incêndio', 'Motorista') }));
  var nasDuas = 'O Sd DANTAS aparece nas duas vagas: combatente do Incêndio e socorrista do Resgate.';
  R.diz(nasDuas, noDia10({ foco: naFuncao('2027-01-10', 0, 'Incêndio', 'Combatente', 'DANTAS'), dur: 3.4 }));
  R.diz(nasDuas, noDia10({ foco: naFuncao('2027-01-10', 0, 'Resgate', 'Socorrista', 'DANTAS'), dur: 3.4 }));
  R.diz('A vaga de combatente que o Sd MOURA deixou fica aberta: escolha alguém à mão.', noDia10({ foco: naFuncao('2027-01-10', 0, 'Incêndio', 'Combatente', null, 'Escolher militar') }));

  // ---------- 9. Resumindo ----------
  R.cap('Resumindo');
  // uma legenda só; o destaque passa pelos lugares de que ela fala
  var resumo = 'Resumindo: diga a guarnição e a função de cada um, cubra o que falta com o acúmulo, escolha a reserva e salve. A pré-escala põe cada militar na sua vaga.';
  R.diz(resumo, { foco: doAlto('Funções padrão'), dur: 5 });
  R.diz(resumo, { foco: doAlto('Gerar pré-escala'), dur: 3.2 });
  R.diz(resumo, { foco: cartoes('2027-01-01', 0), dur: 3.4 });
};
