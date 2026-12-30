// O roteiro do vídeo "Efetivo do dia" (Confecção de escalas), passo a passo. Parte do roteiro da UNIVERSIDADE (29/12/2026); a lista dos desvios está em roteiro.md.
// Cenário (api/semente-efetivo-do-dia.ts): 1ª SB, terça, 26/01/2027, com janeiro em prévia e o relógio em 20/01/2027 (o dia ainda não começou). Só o escalante (Cb DINIZ) aparece.
// O Incêndio está completo; no Resgate falta um socorrista das 8h às 20h (o Sd NERY está no JES do dia sem função); no Salvamento a chefia vem por acúmulo, falta o motorista de dia e o combatente as 24 h.
window.montaRoteiro = function (R) {
  var cl = function (x) { return Math.max(0, Math.min(1, x)); };
  var SEM_FOLHA = /semfolha/.test(location.search);   // a prova que baixa o PDF de verdade (para tirar dele a imagem da folha)
  var q = function (s) { return function () { return R.q(s); }; };
  var varios = function () { var fs = arguments; return function () { return Array.prototype.map.call(fs, function (f) { return f(); }); }; };
  var botao = function (txt, dentro) { return function () { var base = dentro ? dentro() : R.D(); if (!base) return null; return Array.from(base.querySelectorAll('button')).filter(function (b) { return b.textContent.trim() === txt && b.getClientRects().length; })[0] || null; }; };

  // o alto da tela
  var data = q('button[title="Abrir o calendário (Espaço)"]');
  var seta = function (rotulo) { return q('button[aria-label="' + rotulo + '"]'); };
  var eDia = function (txt) { return function () { var b = data(); return !!b && b.textContent.indexOf(txt) >= 0 && !!R.q('[data-cartao]'); }; };
  var meta = function () { return R.q('button[aria-label^="Meta do dia"]') || botao('Meta do dia')(); };
  var painelDaMeta = q('[role="dialog"][aria-label="Meta do dia"]');
  var gerar = function () { return R.qq('button').filter(function (b) { return /^Gerar PDF/.test(b.textContent.trim()); })[0] || null; };
  // os cartões
  var cart = function (n) { return q('[data-cartao][aria-label="' + n + '"]'); };
  var cabeca = function (n) { return function () { var c = cart(n)(); return c ? c.querySelector('header') : null; }; };
  var selo = function (n) { return function () { var c = cart(n)(); return c ? c.querySelector('[data-ordem]') : null; }; };
  var posicao = function (n, p) { return function () { var s = selo(n)(); return !!s && s.textContent.trim() === String(p); }; };
  var ativada = function (n) { return function () { var c = cabeca(n)(); return c ? R.com('ativada', 'span', c) : null; }; };
  var linhas = function (n) { return function () { var c = cart(n)(); return c ? Array.from(c.querySelectorAll('[data-linha-da-regua]')) : null; }; };
  var noCartao = function (n, txt) { return botao(txt, cart(n)); };
  var vaga = function (rotulo, n) { return function () { var c = n ? cart(n)() : R.D(); return c ? c.querySelector('button[aria-label="' + rotulo + '"]') : null; }; };
  var placa = function (quem) { return q('[data-pegavel][aria-label^="' + quem + ',"]'); };
  var naVaga = function (quem, onde) { return function () { var p = placa(quem)(); return !!p && p.getAttribute('aria-label').indexOf(onde) >= 0; }; };
  var horario = function (quem) { return function () { var p = placa(quem)(), e = p ? p.querySelector('[data-placa]') : null; return e ? e.getAttribute('title') : ''; }; };
  var deOntem = function (quem) { return q('button[data-ontem][aria-label*="' + quem + ',"]'); };
  var parado = function (n) { return function () { var c = cart(n)(); return c ? c.querySelector('[data-parada] button') : null; }; };
  var bloco = function (titulo) { return function () { var h = R.qq('h2').filter(function (x) { return x.textContent.trim().indexOf(titulo) === 0; })[0]; return h ? h.closest('section') : null; }; };
  var semFuncao = bloco('Alocados sem função'), semEscala = bloco('Sem escala');
  var desativadas = q('section[aria-label="Desativadas hoje"]');
  var aviso = function (txt) { return function () { return R.qq('[role="status"]').filter(function (e) { return e.textContent.indexOf(txt) >= 0 && e.getClientRects().length; })[0] || null; }; };
  // as janelas
  var janela = function () { var l = R.qq('[role="dialog"]:not([aria-label="Meta do dia"]),[role="alertdialog"]'); return l[l.length - 1] || null; };
  var janelaDe = function (titulo) { return function () { var j = janela(); return j && j.textContent.indexOf(titulo) >= 0 ? j : null; }; };
  var naJanela = function (txt) { return botao(txt, janela); };
  var fechar = function () { var j = janela(); return j ? j.querySelector('button[data-slot$="close"]') || j.querySelector('button[aria-label="Fechar"]') || botao('Fechar', janela)() : null; };
  var militar = function (nome) { return function () { var j = janela(); return j ? Array.from(j.querySelectorAll('li button')).filter(function (b) { return b.textContent.indexOf(nome) >= 0; })[0] || null : null; }; };
  var semJanela = function () { return !janela(); };
  // a rolagem: `alvo` fica a `y` pontos do alto da janela do site (o cabeçalho preso tem 56)
  var poe = function (alvo, y) { return function () { var e = alvo(); if (!e) return null; return Math.max(0, Math.round(R.W().scrollY + e.getBoundingClientRect().top - (y == null ? 72 : y))); }; };
  var topo = function () { return 0; };
  // a unidade de baixo
  var doPosto = q('section[data-bloco-da-unidade][aria-label="PB Agreste"]');
  var caixa = q('input[aria-label="PB Agreste entra no PDF"]');
  var baixar = function () { return naJanela('Baixar o PDF')(); };

  // A folha: a primeira página do PDF que o sistema gerou neste cenário (efetivo-do-dia.png), aberta por cima do site como num leitor de PDF.
  var folha = function () { return R.q('#folha-do-pdf'); };
  var folhaPronta = function () { var i = R.q('#folha-do-pdf img'); return !!i && i.complete && i.naturalWidth > 0; };
  function abreFolha() {
    var f = R.D().createElement('div'); f.id = 'folha-do-pdf';
    f.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#2E3136;opacity:0;overflow:hidden';
    f.innerHTML =
      '<div style="position:absolute;left:0;right:0;top:0;height:44px;display:flex;align-items:center;padding:0 22px;background:#1F2125;color:#E8EAED;font-size:14px;font-weight:500">' +
        '<span>efetivo-1a-sb-2027-01-26.pdf</span><span style="margin-left:auto;color:#A9AEB6">Página 1 de 3</span></div>' +
      '<div style="position:absolute;left:270px;top:64px;width:900px;background:#fff;box-shadow:0 10px 40px rgba(0,0,0,.45)">' +
        '<img src="/video/efetivo-do-dia.png" alt="" style="display:block;width:100%;max-width:none"></div>';
    R.D().body.appendChild(f);
  }
  var aparece = function (dt) { var f = folha(); if (f) f.style.opacity = cl((dt - 1.05) / .35); };
  var some = function (dt) { var f = folha(); if (!f) return; f.style.opacity = 1 - cl(dt / .4); if (dt >= .45) f.remove(); };
  var fechaOPainelDoPdf = function () { var x = fechar(); if (x) x.click(); };

  // ---------- 1 ----------
  R.cap('Escolher o dia');
  R.diz('O Efetivo do dia mostra, guarnição por guarnição, quem está de serviço em cada hora do dia. E dá para escalar ali mesmo.');
  var doDia = 'Escolha o dia no calendário, ou ande com as setas.';
  R.diz(doDia, { curto: true, foco: data, margem: 6 });
  R.calendario(data, '2027-01-26', { espera: eDia('26/01/2027') });
  R.toca(seta('Dia seguinte (→)'), { espera: eDia('27/01/2027') });
  R.toca(seta('Dia anterior (←)'), { espera: function () { return eDia('26/01/2027')() && !!placa('Sd NERY')(); } });
  R.diz('No teclado: Espaço abre o calendário, e as setas trocam o dia.', { foco: varios(seta('Dia anterior (←)'), data, seta('Dia seguinte (→)')), margem: 6 });

  // ---------- 2 ----------
  R.cap('Os cartões das guarnições');
  var daOrdem = 'Cada cartão é uma guarnição, na ordem em que deve sair.';
  R.diz(daOrdem, { curto: true, rola: poe(cart('Incêndio')), foco: cart('Incêndio'), margem: 6 });
  R.passa(selo('Incêndio'), { texto: daOrdem, dur: 3.6, perto: 1.5, camera: cabeca('Incêndio'), desloca: [9, 10] });   // o mouse para na beira do selo, sem cobrir o número
  var daLinha = 'Em cada função, a linha do tempo mostra quem cobre cada horário e onde ficou vaga.';
  R.diz(daLinha, { curto: true, foco: linhas('Incêndio'), margem: 5 });
  R.passa(placa('Cb VIEIRA'), { texto: daLinha, dur: 3.8, dica: horario('Cb VIEIRA') });
  R.diz(daLinha, { dur: 3.4, rola: poe(cart('Resgate'), 150), foco: vaga('Socorrista: vaga 8h às 20h'), margem: 6 });
  var daAtivada = 'A guarnição só conta como ativada quando todas as funções têm o mínimo em todo o horário.';
  R.diz(daAtivada, { dur: 4.2, rola: poe(cart('Incêndio')), foco: ativada('Incêndio'), margem: 7, perto: 1.45, camera: cabeca('Incêndio') });
  R.diz(daAtivada, { dur: 3.6, rola: poe(cart('Resgate'), 150), foco: cabeca('Resgate'), margem: 4 });

  // ---------- 3 ----------
  R.cap('Quem vem de ontem e quem é sem escala');
  var deOntemTxt = 'A placa apagada é de quem vem do turno de ontem.';
  R.diz(deOntemTxt, { curto: true, rola: poe(cart('Incêndio')), foco: deOntem('Sd LOPES'), margem: 5 });
  R.passa(deOntem('Sd LOPES'), { texto: deOntemTxt, dur: 4.2 });
  R.diz('O bloco Sem escala mostra quem está no dia fora das escalas, como o expediente.', { rola: poe(semEscala, 110), foco: semEscala, margem: 4 });
  R.diz('Aqui só se vê: quem lança é a Grade geral.', { foco: semEscala, margem: 4 });

  // ---------- 4 ----------
  R.cap('Escalar quem está sem função');
  R.diz('Quem está no turno sem função aparece em cima.', { rola: topo, foco: semFuncao, margem: 4 });
  var doArrastar = 'Arraste para a vaga, ou toque nele e depois na vaga.';
  R.diz(doArrastar, { curto: true, foco: placa('Sd NERY'), margem: 6 });
  R.arrasta(placa('Sd NERY'), vaga('Socorrista: vaga 8h às 20h'), { texto: doArrastar, leva: 2.1, dur: 4.4, rolaAte: poe(cart('Resgate'), 210), espera: function () { return naVaga('Sd NERY', 'Socorrista')() && !semFuncao(); } });
  R.diz('A vaga se encaixou, e o Resgate passou a contar como ativada.', { foco: cart('Resgate'), margem: 5 });

  // ---------- 5 ----------
  R.cap('Escolher militar');
  var doEscolher = 'Na vaga vazia, Escolher militar mostra só quem pode.';
  R.diz(doEscolher, { curto: true, rola: poe(cart('Salvamento'), 110), foco: vaga('Motorista: vaga 8h às 20h', 'Salvamento'), margem: 6 });
  R.toca(vaga('Motorista: vaga 8h às 20h', 'Salvamento'), { espera: function () { return !!militar('LINS')(); } });
  R.diz(doEscolher, { dur: 4.2, foco: janelaDe('Escolher militar'), margem: 2, perto: 1.35 });
  R.toca(militar('LINS'), { espera: function () { return semJanela() && naVaga('Cb LINS', 'Motorista')(); } });
  var doHorario = 'Quando a vaga cai em mais de um horário cadastrado, a tela pergunta qual.';
  R.diz(doHorario, { curto: true, foco: vaga('Combatente: vaga 8h às 8h', 'Salvamento'), margem: 6 });
  R.toca(vaga('Combatente: vaga 8h às 8h', 'Salvamento'), { espera: function () { return !!janelaDe('Qual horário?')(); } });
  R.diz(doHorario, { dur: 3.6, foco: janelaDe('Qual horário?'), margem: 2, perto: 1.35 });
  R.toca(naJanela('8h às 20h · Ordinário'), { espera: function () { return !!militar('FARIAS')(); } });
  R.toca(militar('FARIAS'), { texto: 'Escolhido o horário, é só escolher o militar.', dur: 3.8, espera: function () { return semJanela() && naVaga('Sd FARIAS', 'Combatente')(); } });

  // ---------- 6 ----------
  R.cap('Trocar, remover e tirar acúmulo');
  var daTroca = 'Soltou numa vaga ocupada? Os dois trocam de lugar.';
  R.diz(daTroca, { curto: true, rola: poe(placa('Sd DANTAS'), 200), foco: varios(placa('Sd DANTAS'), placa('Sd CUNHA')), margem: 5 });
  R.arrasta(placa('Sd DANTAS'), placa('Sd CUNHA'), { texto: daTroca, espera: function () { return !!janelaDe('Trocar os dois?')(); } });
  R.diz(daTroca, { dur: 3.4, foco: janelaDe('Trocar os dois?'), margem: 2, perto: 1.35 });
  R.toca(naJanela('Trocar'), { espera: function () { return semJanela() && naVaga('Sd DANTAS', 'Socorrista')() && naVaga('Sd CUNHA', 'Combatente')(); } });
  R.diz('O Sd DANTAS foi para o Resgate, e o Sd CUNHA, para o Incêndio.', { dur: 5.4, foco: varios(placa('Sd DANTAS'), placa('Sd CUNHA')), margem: 5 });   // o aviso da troca some antes do passo seguinte (a barra de baixo abre no mesmo lugar)
  var doTrecho = 'Para remover, clique no militar e em Ver alocações.';
  R.diz(doTrecho, { curto: true, foco: placa('Sd MOURA'), margem: 5 });
  R.toca(placa('Sd MOURA'), { espera: function () { return !!botao('Ver alocações')(); } });
  R.toca(botao('Ver alocações'), { espera: function () { return !!janelaDe('Remover')(); } });
  R.diz('Remover tira o militar do turno. Quem você remove não volta ao gerar a pré-escala de novo.', { foco: janelaDe('Remover'), margem: 2, perto: 1.35 });
  R.toca(fechar, { espera: semJanela });
  var doAcumulo = 'No trecho de quem acumula, o botão é Tirar acúmulo.';
  R.diz(doAcumulo, { curto: true, rola: poe(cart('Salvamento'), 110), foco: parado('Salvamento'), margem: 5 });
  R.toca(parado('Salvamento'), { espera: function () { return !!janelaDe('Tirar acúmulo')(); } });
  R.diz(doAcumulo, { dur: 3.8, foco: janelaDe('Tirar acúmulo'), margem: 2, perto: 1.35 });
  R.toca(fechar, { espera: semJanela });

  // ---------- 7 ----------
  R.cap('A meta do dia');
  var daMeta = 'A meta do dia diz quais guarnições devem sair neste dia, e em que ordem.';
  R.diz(daMeta, { curto: true, rola: topo, foco: meta, margem: 6 });
  R.toca(meta, { espera: function () { return !!painelDaMeta(); } });
  R.diz(daMeta, { dur: 4.2, foco: painelDaMeta, margem: 4, perto: 1.4, camera: varios(meta, painelDaMeta) });
  R.toca(meta, { espera: function () { return !painelDaMeta(); } });
  var dasSetas = 'Mude a ordem pelas setas do cartão.';
  R.diz(dasSetas, { curto: true, rola: poe(cart('Resgate'), 110), foco: seta('Mover Salvamento para antes'), margem: 6 });
  R.toca(seta('Mover Salvamento para antes'), { espera: posicao('Salvamento', 2) });
  R.diz(dasSetas, { dur: 3.2, rola: poe(cart('Salvamento'), 110), foco: selo('Salvamento'), margem: 6 });

  // ---------- 8 ----------
  R.cap('Desativar, reativar e adicionar');
  var doDesativar = 'Desativar tira a guarnição deste dia.';
  R.diz(doDesativar, { curto: true, foco: noCartao('Salvamento', 'Desativar guarnição'), margem: 5 });
  R.toca(noCartao('Salvamento', 'Desativar guarnição'), { espera: function () { return !!janelaDe('Desativar a Salvamento?')(); } });
  R.diz('Quem está escalado só nela neste dia sai da escala.', { foco: janelaDe('Desativar a Salvamento?'), margem: 2, perto: 1.35 });
  R.toca(naJanela('Desativar'), { espera: function () { return semJanela() && !cart('Salvamento')() && !!aviso('desativada')(); } });
  R.diz('Se errar, Desfazer devolve.', { dur: 3.4, rola: topo, foco: aviso('desativada'), margem: 6 });
  var dasDesativadas = 'Ela fica em Desativadas hoje, e Reativar a põe de volta.';
  R.diz(dasDesativadas, { curto: true, rola: poe(desativadas, 300), foco: desativadas, margem: 4 });
  R.toca(q('button[aria-label="Reativar Salvamento"]'), { espera: function () { return posicao('Salvamento', 3)(); } });
  R.diz('Ela volta no fim da meta, sem os militares: quem saiu não volta sozinho.', { rola: poe(cart('Salvamento'), 200), foco: cart('Salvamento'), margem: 5 });
  var doAdicionar = 'Adicionar guarnição põe outro modelo neste dia.';
  R.diz(doAdicionar, { curto: true, foco: botao('Adicionar guarnição'), margem: 5 });
  R.toca(botao('Adicionar guarnição'), { espera: function () { return !!janelaDe('A guarnição entra no fim da meta')(); } });
  R.diz(doAdicionar, { dur: 4, foco: janelaDe('A guarnição entra no fim da meta'), margem: 2, perto: 1.35 });
  R.toca(fechar, { espera: semJanela });
  var doPadrao = 'Mexeu demais? Voltar ao padrão devolve a meta de sempre, sem desescalar ninguém.';
  R.diz(doPadrao, { curto: true, rola: topo, foco: meta, margem: 6 });
  R.toca(meta, { espera: function () { return !!painelDaMeta(); } });
  R.toca(botao('Voltar ao padrão', painelDaMeta), { espera: function () { return !!janelaDe('Voltar este dia à meta padrão?')(); } });
  R.diz(doPadrao, { dur: 4.4, foco: janelaDe('Voltar este dia à meta padrão?'), margem: 2, perto: 1.35 });
  R.toca(naJanela('Voltar'), { espera: function () { return semJanela() && !R.q('[data-marca-da-meta]'); } });

  // ---------- 9 ----------
  R.cap('As unidades de baixo e o PDF');
  R.diz('As unidades de baixo aparecem no fim, com o efetivo delas.', { antes: function () { if (painelDaMeta()) meta().click(); }, rola: poe(doPosto, 90), foco: doPosto, margem: 4 });
  var daCaixa = 'A caixa ao lado do nome diz se a unidade entra no PDF.';
  R.diz(daCaixa, { curto: true, foco: caixa, margem: 8, perto: 1.4 });
  R.toca(caixa, { perto: 1.4, espera: function () { var c = caixa(); return !!c && !c.checked; } });
  R.toca(caixa, { perto: 1.4, espera: function () { var c = caixa(); return !!c && c.checked; } });
  var doPdf = 'Gerar PDF faz o documento do efetivo do dia, com as unidades que você marcou.';
  R.diz(doPdf, { curto: true, rola: topo, foco: gerar, margem: 6 });
  R.toca(gerar, { espera: function () { return !!baixar(); } });
  R.toca(baixar, { texto: doPdf, faz: SEM_FOLHA ? null : abreFolha, espera: SEM_FOLHA ? null : folhaPronta, cada: aparece, dur: 1.9 });
  R.diz(doPdf, { dur: 5.2, semMouse: true });

  // ---------- 10 ----------
  R.cap('Resumindo');
  R.pausa(.8, { texto: 'Resumindo: cada cartão é uma guarnição, na ordem da meta, e a linha do tempo mostra quem cobre cada hora.', antes: fechaOPainelDoPdf, esperaAntes: semJanela, cada: some, semMouse: true });
  R.diz('Resumindo: cada cartão é uma guarnição, na ordem da meta, e a linha do tempo mostra quem cobre cada hora.', { dur: 7.5 });
  R.diz('Arraste ou toque para escalar, troque os dois, remova e tire o acúmulo. Na meta do dia: ordem, desativar, reativar, adicionar e voltar ao padrão.', { dur: 10 });
};
