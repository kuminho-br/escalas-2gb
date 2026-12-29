// O roteiro do vídeo "Permuta pedida pelo próprio militar", passo a passo. As legendas seguem a tela de hoje (a Minha escala no celular); a lista está em roteiro.md.
// Cenário (apps/api/.dados/semente-permuta-pelo-militar.ts): a 1ª SB, janeiro de 2027 em prévia, visto na segunda-feira 04/01/2027. Sete combatentes do Incêndio, cada um com a própria conta.
// Quatro contas aparecem: o Sd BRITO (pede), o Cb FARIAS (aceita e recusa), o Sd LOPES (publica no mural e escolhe) e o Sd NERY (responde). O Sd TAVARES responde à oferta nos bastidores.
window.montaRoteiro = function (R) {
  // ---- a Minha escala ----
  var principal = function () { return R.q('main'); };
  var aba = function (qual) { return function () { return R.q('#me-aba-' + qual); }; };
  var permutaDoDia = function (n) { return function () { return R.q('button[aria-label^="Permuta do serviço do dia ' + n + ',"]'); }; };
  var linhaDoDia = function (comeco) { return function () { return R.qq('main button[aria-expanded]').filter(function (b) { return b.textContent.trim().indexOf(comeco) === 0; })[0] || null; }; };
  var cartao = function (rotulo) { return function () { return R.q('article[aria-label="' + rotulo + '"]'); }; };
  var noCartao = function (rotulo, txt) { return function () { return R.texto(txt, 'button', cartao(rotulo)()); }; };
  var comTexto = function (txt, sel, dentro) { return function () { return R.com(txt, sel, dentro ? dentro() : undefined); }; };
  var temTexto = function (txt) { return R.D().body.textContent.indexOf(txt) >= 0; };
  var ver = function () { return R.texto('Ver', 'button, a', principal()); };

  // ---- a janela "Permuta" e a "Oferecer um serviço" ----
  var janela = function () { return R.q('[role="dialog"]'); };
  var caminho = function (txt) { return function () { return R.com(txt, 'button', janela()); }; };
  var servicoDe = function (quem) { return function () { return R.qq('[role="dialog"] button[aria-pressed]').filter(function (b) { return b.textContent.indexOf(quem) >= 0; })[0] || null; }; };
  var motivo = function () { return R.q('#me-motivo'); };
  var daJanela = function (txt) { return function () { return R.qq('[role="dialog"] button').filter(function (b) { return b.textContent.trim() === txt && b.getAttribute('data-slot') !== 'dialog-close'; })[0] || null; }; };
  var corpoDaJanela = function () { var j = janela(), p = j ? j.querySelector('p') : null; return p || j; };

  // ---------- 1. Onde fica ----------
  R.cap('Onde fica');
  R.diz('Precisa trocar um serviço? Você mesmo pede, pelo celular.');
  R.diz('O colega aceita, e o gestor autoriza.');
  R.diz('Na Minha escala, aba Serviços, cada serviço de hoje em diante tem o botão Permuta.', { foco: permutaDoDia(13) });
  R.toca(permutaDoDia(13), { espera: function () { return !!caminho('Já combinei com um militar')(); } });
  R.diz('Dois jeitos de trocar: com quem você já combinou, ou procurando quem pode.', { foco: function () { return [caminho('Já combinei com um militar')(), caminho('Buscar quem pode trocar')()]; } });

  // ---------- 2. Já combinei com um militar ----------
  R.cap('Já combinei com um militar');
  R.toca(caminho('Já combinei com um militar'), { texto: 'Toque em “Já combinei com um militar”.', espera: function () { return !!R.q('#me-militar'); } });
  R.escolhe(function () { return R.q('#me-militar'); }, 'Cb FARIAS', { texto: 'Escolha o militar. Só aparece quem tem um serviço que pode trocar com o seu.', espera: function () { return !!servicoDe('Cb FARIAS')(); } });
  var doDele = 'O sistema mostra o serviço dele que troca com o seu. Toque nele.';
  R.diz(doDele, { foco: servicoDe('Cb FARIAS'), curto: true });
  R.toca(servicoDe('Cb FARIAS'), { espera: function () { return !!motivo(); } });
  R.digita(motivo, 'Consulta médica.', { texto: 'Escreva o motivo: ele é sempre obrigatório.' });
  R.toca(caminho('Enviar pedido a Cb FARIAS'), { texto: 'Toque em “Enviar pedido”.', espera: function () { return temTexto('Pedido enviado a Cb FARIAS'); } });
  R.diz('O pedido vai ao Cb FARIAS. Ele aceita ou recusa; aceito, o pedido vai ao gestor da unidade.', { foco: corpoDaJanela });
  R.toca(daJanela('Fechar'), { espera: function () { return !janela(); } });
  R.diz('No lugar do botão, a etiqueta mostra que o serviço está em permuta.', { foco: comTexto('Em permuta, nº', 'span', principal) });

  // ---------- 3. O colega aceita ----------
  R.cap('O colega aceita');
  R.conta('farias@exemplo.test', { texto: 'Agora, o outro lado: o Cb FARIAS, que recebe o pedido.', quem: ['Agora, o colega', 'Cb FARIAS', 'recebe o pedido'], abre: '/', pronto: function () { return temTexto('permutas esperam o seu aceite'); } });
  var doAviso = 'Quem recebe um pedido vê o aviso logo na tela inicial.';
  R.diz(doAviso, { foco: function () { var a = R.com('permutas esperam o seu aceite', 'p, span, div, b'); return a ? a.parentElement : null; } });
  // o "Ver" do aviso leva direto à aba Permutas da Minha escala
  R.toca(function () { return R.texto('Ver', 'a, button'); }, { espera: function () { return !!cartao('Pedido de Sd BRITO')(); } });
  R.diz('Em “Esperando você”, cada pedido mostra o serviço que você deixa, o que você assume e o motivo.', { foco: cartao('Pedido de Sd BRITO') });
  var deAceitar = 'Para aceitar, toque em Aceitar.';
  R.diz(deAceitar, { foco: noCartao('Pedido de Sd BRITO', 'Aceitar'), curto: true });
  R.toca(noCartao('Pedido de Sd BRITO', 'Aceitar'), { espera: function () { return !!noCartao('Pedido de Sd BRITO', 'Confirmar o aceite')(); } });
  R.diz('O sistema pede a confirmação: aceito, o pedido vai ao gestor, e só ele desfaz.', { foco: function () { var b = noCartao('Pedido de Sd BRITO', 'Confirmar o aceite')(); return b ? b.parentElement.parentElement : null; } });
  R.toca(noCartao('Pedido de Sd BRITO', 'Confirmar o aceite'), { espera: function () { return temTexto('Você aceitou. O pedido foi ao gestor da unidade.'); } });
  R.diz('Aceito. O pedido foi ao gestor da unidade.', { foco: cartao('Pedido de Sd BRITO') });

  // ---------- 4. O colega recusa ----------
  R.cap('O colega recusa');
  var deRecusar = 'Não quer trocar? Toque em Recusar.';
  R.diz(deRecusar, { foco: noCartao('Pedido de Sd DIAS', 'Recusar'), curto: true });
  R.toca(noCartao('Pedido de Sd DIAS', 'Recusar'), { espera: function () { return temTexto('Você recusou. Sd DIAS foi avisado.'); } });
  R.diz('O pedido é recusado na hora, e quem pediu é avisado.', { foco: cartao('Pedido de Sd DIAS') });

  // ---------- 5. Acompanhar o pedido ----------
  R.cap('Acompanhar o pedido');
  R.conta('brito@exemplo.test', { texto: 'De volta a quem pediu: o Sd BRITO.', quem: ['De volta a quem pediu', 'Sd BRITO', 'acompanha o pedido'], abre: '/minha-escala', pronto: function () { return !!R.q('#me-aba-permutas') && temTexto('Em permuta, nº'); } });
  R.toca(aba('permutas'), { texto: 'A aba Permutas mostra em que pé está cada pedido.', espera: function () { return !!cartao('Permuta 2/2027')(); } });
  R.diz('O Cb FARIAS aceitou: agora o pedido aguarda o gestor.', { foco: cartao('Permuta 2/2027') });

  // ---------- 6. Ver a lista e cancelar ----------
  R.cap('Ver a lista e cancelar');
  R.toca(aba('servicos'), { texto: 'Sem ninguém combinado? Abra o serviço e toque em Permuta.', espera: function () { return !!linhaDoDia('19')(); } });
  R.toca(linhaDoDia('19'), { espera: function () { return !!permutaDoDia(19)(); } });
  R.toca(permutaDoDia(19), { espera: function () { return !!caminho('Buscar quem pode trocar')(); } });
  R.toca(caminho('Buscar quem pode trocar'), { texto: 'Toque em “Buscar quem pode trocar” e, depois, em “Ver a lista”.', espera: function () { return !!caminho('Ver a lista')(); } });
  R.toca(caminho('Ver a lista'), { espera: function () { return !!servicoDe('Sd GOMES')(); } });
  R.diz('A lista mostra todos os serviços que podem trocar com o seu, com o militar de cada um.', { foco: function () { var b = servicoDe('Sd GOMES')(); return b ? b.closest('ul') : null; } });
  R.toca(servicoDe('Sd GOMES'), { texto: 'Escolha um, escreva o motivo e envie o pedido.', espera: function () { return !!motivo(); } });
  R.digita(motivo, 'Curso.', {});
  R.toca(caminho('Enviar pedido a Sd GOMES'), { espera: function () { return temTexto('Pedido enviado a Sd GOMES'); } });
  R.toca(daJanela('Fechar'), { espera: function () { return !janela(); } });
  R.toca(aba('permutas'), { texto: 'Mudou de ideia? Enquanto o gestor não autoriza, você cancela o pedido.', espera: function () { return !!cartao('Permuta 3/2027')(); } });
  R.toca(noCartao('Permuta 3/2027', 'Cancelar pedido'), { espera: function () { return temTexto('Cancelada por você'); } });
  R.diz('O pedido fica como cancelado por você, e o serviço volta a ficar livre.', { foco: cartao('Permuta 3/2027') });

  // ---------- 7. Publicar no mural ----------
  R.cap('Publicar no mural');
  R.conta('lopes@exemplo.test', { texto: 'Outro jeito de pedir: o mural. Quem publica é o Sd LOPES.', quem: ['Outro jeito: o mural', 'Sd LOPES', 'publica uma oferta'], abre: '/minha-escala', pronto: function () { return !!permutaDoDia(18)(); } });
  R.toca(permutaDoDia(18), { texto: 'No serviço, toque em Permuta, em “Buscar quem pode trocar” e em “Publicar no mural”.', espera: function () { return !!caminho('Buscar quem pode trocar')(); } });
  R.toca(caminho('Buscar quem pode trocar'), { espera: function () { return !!caminho('Publicar no mural')(); } });
  R.toca(caminho('Publicar no mural'), { espera: function () { return temTexto('A oferta chega a') && !!motivo(); } });
  R.diz('A oferta chega a todos que podem trocar com este serviço: aqui, a 6 militares.', { foco: comTexto('A oferta chega a', 'p', janela) });
  R.digita(motivo, 'Aniversário do meu filho.', { texto: 'Escreva o motivo e toque em Publicar.' });
  R.toca(daJanela('Publicar'), { espera: function () { return temTexto('Oferta publicada'); } });
  R.diz('Quem topar responde com um serviço dele, e você escolhe entre as respostas.', { foco: corpoDaJanela });
  R.toca(daJanela('Fechar'), { espera: function () { return !janela(); } });

  // ---------- 8. Responder à oferta ----------
  R.cap('Responder à oferta');
  R.conta('nery@exemplo.test', { texto: 'Um dos militares que podem trocar: o Sd NERY.', quem: ['Quem pode trocar', 'Sd NERY', 'vê a oferta no mural'], abre: '/minha-escala', pronto: function () { return temTexto('1 oferta no mural'); } });
  var daOferta = 'Quem pode trocar vê o aviso da oferta na Minha escala.';
  R.diz(daOferta, { foco: function () { var b = ver(); return b ? b.parentElement : null; }, curto: true });
  R.toca(ver, { espera: function () { return !!cartao('Oferta de Sd LOPES')(); } });
  R.diz('No Mural aparecem o serviço oferecido e o motivo de quem publicou.', { foco: cartao('Oferta de Sd LOPES') });
  R.toca(noCartao('Oferta de Sd LOPES', 'Oferecer um serviço meu'), { texto: 'Para responder, toque em “Oferecer um serviço meu”.', espera: function () { return !!servicoDe('Você')(); } });
  R.toca(servicoDe('Você'), { texto: 'Escolha o serviço que você deixa no lugar. Não precisa de motivo: vale o de quem publicou.', espera: function () { var b = daJanela('Oferecer')(); return !!b && !b.disabled; } });
  R.diz('Escolha o serviço que você deixa no lugar. Não precisa de motivo: vale o de quem publicou.', { foco: comTexto('O motivo é o de Sd LOPES', 'p', janela) });
  R.toca(daJanela('Oferecer'), { espera: function () { return temTexto('Oferta enviada a Sd LOPES'); } });
  R.diz('Se o Sd LOPES escolher a sua resposta, o pedido vai direto ao gestor.', { foco: corpoDaJanela });
  R.toca(daJanela('Fechar'), { espera: function () { return !janela(); } });

  // ---------- 9. Escolher a resposta ----------
  R.cap('Escolher a resposta');
  R.conta('lopes@exemplo.test', {
    texto: 'De volta a quem publicou: o Sd LOPES.', quem: ['De volta a quem publicou', 'Sd LOPES', 'escolhe uma resposta'], abre: '/minha-escala', pronto: function () { return !!R.q('#me-aba-permutas') && !!linhaDoDia('23')(); },
    // enquanto isso, o Sd TAVARES também responde à oferta, com o serviço dele do dia 22
    bastidores: async function (entra, chama) {
      if (!(await entra('tavares@exemplo.test'))) throw new Error('o Sd TAVARES não entrou');
      var mural = await chama('GET', '/api/minhas-permutas/mural'), oferta = mural.ofertas[0];
      await chama('POST', '/api/minhas-permutas/mural/' + oferta.id + '/responder', { alocacaoId: oferta.meus[0].alocacaoId });
    }
  });
  R.toca(aba('permutas'), { texto: 'Na aba Permutas, a oferta mostra quem respondeu.', espera: function () { return !!cartao('Sua oferta de seg 18')() && temTexto('2 militares responderam'); } });
  R.diz('Dois militares responderam. Você escolhe um.', { foco: function () { var a = R.com('2 militares responderam', 'span', cartao('Sua oferta de seg 18')()); return a ? a.parentElement : null; } });
  R.toca(function () { return R.q('button[aria-label="Escolher Sd NERY"]'); }, { espera: function () { return temTexto('Fechar a oferta com Sd NERY?'); } });
  R.diz('O seu aceite e o dele já estão dados: confirmada a escolha, o pedido vai direto ao gestor.', { foco: function () { var b = noCartao('Sua oferta de seg 18', 'Confirmar')(); return b ? b.parentElement.parentElement : null; } });
  // depois do toque, as outras respostas saem e a escolhida voa até "Você assume": isso acontece no tempo do vídeo, durante a legenda seguinte
  R.toca(noCartao('Sua oferta de seg 18', 'Confirmar'), { espera: function () { return !noCartao('Sua oferta de seg 18', 'Confirmar')() || temTexto('Você escolheu Sd NERY'); } });
  R.diz('A oferta fecha com o Sd NERY, e os outros são avisados de que ela foi fechada.', { foco: cartao('Sua oferta de seg 18') });

  // ---------- 10. Ninguém pode trocar ----------
  R.cap('Ninguém pode trocar');
  R.toca(aba('servicos'), { texto: 'E quando ninguém tem um serviço que troque com o seu?', espera: function () { return !!linhaDoDia('23')(); } });
  R.toca(linhaDoDia('23'), { espera: function () { return !!permutaDoDia(23)(); } });
  R.toca(permutaDoDia(23), { espera: function () { return temTexto('Ninguém pode trocar com este serviço agora.'); } });
  R.diz('A janela diz o que entra: serviços iguais, de mesma duração e na mesma função.', { foco: comTexto('Só entram serviços iguais', 'p', janela) });
  R.toca(caminho('Publicar no mural'), { texto: 'Mesmo assim, dá para publicar no mural: se alguém passar a poder trocar, a oferta chega a ele.', espera: function () { return !!motivo(); } });
  R.digita(motivo, 'Compromisso de família.', {});
  R.toca(daJanela('Publicar'), { espera: function () { return temTexto('Oferta publicada'); } });
  R.toca(daJanela('Fechar'), { espera: function () { return !janela(); } });
  R.toca(aba('permutas'), { texto: 'Não precisa mais? Na aba Permutas, toque em “Retirar oferta”.', espera: function () { return !!cartao('Sua oferta de sáb 23')(); } });
  R.toca(noCartao('Sua oferta de sáb 23', 'Retirar oferta'), { espera: function () { return temTexto('Retirada'); } });
  R.diz('A oferta sai do mural.', { foco: cartao('Sua oferta de sáb 23') });

  // ---------- 11. Resumindo ----------
  R.cap('Resumindo');
  // uma legenda só; o destaque passa pelas duas abas e pára no pedido que aguarda o gestor
  var resumo = 'Resumindo: na Minha escala, toque em Permuta no serviço. Peça a quem você combinou, pela lista ou pelo mural. O colega aceita, e o gestor autoriza.';
  R.diz(resumo, { foco: aba('servicos'), dur: 4 });
  R.diz(resumo, { foco: aba('permutas'), dur: 3.6 });
  R.diz(resumo, { foco: cartao('Permuta 4/2027'), dur: 4.4 });
};
