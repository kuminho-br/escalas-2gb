// O roteiro do vídeo "Grade geral, 3 de 3: mexer na Grade", passo a passo. Parte do roteiro da UNIVERSIDADE (28/12/2026); a lista dos desvios está em roteiro.md.
// Cenário (api/semente-grade-geral.ts): o mesmo dos vídeos 1 e 2, com a escala em rascunho e o relógio em 12/01/2027; todas as mudanças são em dias que ainda não começaram.
// O SD NERY (Delta, voluntário PJES) está livre na sexta, 15. No sábado, 16, o CB FARIAS tem o Pronto A e o SD LOPES o Pronto B, na mesma vaga de combatente, e o Guarda-vidas do dia está livre.
// De 18 a 22 o JES do dia não está lançado: é o que o lote escala. Só o escalante (CB MOURA) aparece.
window.montaRoteiro = function (R) {
  var cl = function (x) { return Math.max(0, Math.min(1, x)); };
  var suav = function (x) { x = cl(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var q = function (s) { return function () { return R.q(s); }; };
  var varios = function () { var fs = arguments; return function () { return Array.prototype.map.call(fs, function (f) { return f(); }); }; };
  var botao = function (txt, dentro) { return function () { var base = dentro ? dentro() : R.D(); if (!base) return null; return Array.from(base.querySelectorAll('button')).filter(function (b) { return b.textContent.trim().toLowerCase() === txt.toLowerCase() && b.getClientRects().length; })[0] || null; }; };
  /** As abas da janela de trocar ligam no apertar do mouse, e não no clique. */
  var aperta = function (e) { e.dispatchEvent(new (R.W().MouseEvent)('mousedown', { bubbles: true, cancelable: true, button: 0, view: R.W() })); e.focus(); e.click(); };

  // a Grade geral
  var cartao = q('[data-grade]'), caixa = q('[data-rolagem="grade"]');
  var cel = function (quem, n) { return function () { return R.q('[aria-label^="' + quem + ', dia ' + n + ':"]'); }; };
  var quad = function (quem, n, letra) { return function () { var c = cel(quem, n)(); return c ? Array.from(c.querySelectorAll('[data-bloco]')).filter(function (e) { return e.firstChild && String(e.firstChild.nodeValue || '').trim() === letra; })[0] || null : null; }; };
  var tem = function (quem, n, txt) { return function () { var c = cel(quem, n)(); return !!c && c.getAttribute('aria-label').indexOf(txt) >= 0; }; };
  var linha = function (quem) { return function () { var c = cel(quem, 1)(); return c ? c.closest('tr') : null; }; };
  var nome = function (quem) { return function () { var l = linha(quem)(); return l ? l.querySelector('th') : null; }; };
  var sobe = function () {
    var g = cartao(); if (!g) return null;
    var cab = R.qq('header').filter(function (h) { return /sticky|fixed/.test(R.W().getComputedStyle(h).position); })[0], topo = cab ? cab.getBoundingClientRect().bottom : 0;
    return Math.max(0, Math.round(R.W().scrollY + g.getBoundingClientRect().top - topo - 6));
  };
  var mostra = function (alvo) { return function () { var e = alvo(); if (!e) return null; var falta = e.getBoundingClientRect().bottom - 622; return falta > 0 ? Math.round(R.W().scrollY + falta) : null; }; };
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

  // o painel do dia
  var painel = q('aside[aria-label^="Dia de "]');
  var painelDe = function (quem) { return function () { var p = painel(); return !!p && p.getAttribute('aria-label').indexOf(quem) >= 0; }; };
  var noPainel = function (txt) { return botao(txt, painel); };
  var doServico = function (s, txt) { return function () { var p = painel(), li = p ? p.querySelector('li[aria-label^="' + s + ',"]') : null; return li ? botao(txt, function () { return li; })() : null; }; };
  var itemDoServico = function (s) { return function () { var p = painel(); return p ? p.querySelector('li[aria-label^="' + s + ',"]') : null; }; };
  var turnoDoJes = function () { var p = painel(); return p ? p.querySelector('select[aria-label="Turno de JES"]') : null; };
  var escalar = function () { var p = painel(); return p ? Array.from(p.querySelectorAll('button')).filter(function (b) { return b.textContent.trim() === 'Escalar'; })[0] || null : null; };
  var fecharOPainel = function () { var p = painel(); return p ? p.querySelector('button[aria-label^="Fechar"]') : null; };
  // a janela de trocar
  var janela = q('[role="dialog"]');
  var naJanela = function (txt, sel) { return function () { return R.com(txt, sel || 'button,[role="tab"],li,p', janela()); }; };
  var aba = function (txt) { return function () { var j = janela(); return j ? Array.from(j.querySelectorAll('[role="tab"]')).filter(function (b) { return b.textContent.trim().indexOf(txt) === 0; })[0] || null : null; }; };
  var abaLigada = function (txt) { return function () { var a = aba(txt)(); return !!a && a.getAttribute('aria-selected') === 'true'; }; };
  var grupoDasAbas = function () { var a = aba('Da unidade')(); return a ? a.parentElement : null; };
  // o lote
  var emLote = botao('Em lote');
  var faixa = q('section[aria-label="Lote"]');
  var doLote = function (txt) { return botao(txt, faixa); };
  var campoDoLote = function (rotulo) { return function () { var f = faixa(); return f ? f.querySelector('select[aria-label="' + rotulo + '"]') : null; }; };
  var mapaPronto = function () { var f = faixa(); return !!f && f.textContent.indexOf('Buscando o mapa') < 0 && !!botao('Atualizar o mapa', faixa)(); };
  var contador = function () { return R.com('Feitos neste lote', 'p,span,div', faixa()); };
  var feitos = function (n) { return function () { var c = contador(); return !!c && c.textContent.indexOf('Feitos neste lote: ' + n) >= 0; }; };
  var historico = function () { var h = R.com('Feito neste lote', 'h2,h3,p,strong'); return h ? h.closest('aside,section,div[role="region"]') || h.parentElement.parentElement : null; };
  var ignorar = function () { var f = faixa(), l = f ? Array.from(f.querySelectorAll('label')).filter(function (x) { return x.textContent.indexOf('Ignorar voluntariado') >= 0; })[0] : null; return l ? (l.querySelector('input') || l) : null; };

  // ---------- 1 ----------
  R.cap('Adicionar um serviço');
  // Na largura do vídeo, o contador da faixa do lote ("Feitos neste lote: 3. Resta da cota: 24.") às vezes se espreme numa coluna de uma palavra por linha, conforme o tamanho dos campos ao lado:
  // é um defeito do site nessa largura. O vídeo o deixa sempre na linha de cima, como o site mesmo faz quando a faixa quebra em duas linhas.
  var contadorInteiro = function () { var e = R.D().createElement('style'); e.textContent = 'section[aria-label="Lote"] > :first-child{flex-basis:100%}'; R.D().head.appendChild(e); };
  R.diz('Pela Grade dá para escalar, remover e trocar, um a um ou vários de uma vez.', { antes: contadorInteiro });
  R.diz('Clique no dia vazio de um militar: o SD NERY, na sexta-feira, dia 15.', { curto: true, rola: sobe, cada: desce('SD NERY', 3), foco: cel('SD NERY', 15), margem: 4 });
  R.toca(cel('SD NERY', 15), { espera: painelDe('NERY') });
  R.diz('O painel do dia abre ao lado. Clique em Adicionar serviço neste dia.', { curto: true, foco: noPainel('Adicionar serviço neste dia') });
  R.toca(noPainel('Adicionar serviço neste dia'), { espera: function () { return !!turnoDoJes(); } });
  R.diz('A lista mostra só os serviços em que ele pode entrar naquele dia. Aqui, o JES.', { rola: mostra(escalar), foco: function () { var t = turnoDoJes(); return t ? t.closest('li') || t.parentElement.parentElement : null; } });
  R.escolhe(turnoDoJes, '8h às 20h', { texto: 'Escolha o turno e, se houver vaga, a função.', espera: function () { var t = turnoDoJes(); return !!t && t.options[t.selectedIndex].textContent === '8h às 20h'; } });
  R.diz('Ele não marcou o voluntariado neste turno: por isso a palavra voluntário aparece riscada. Dá para escalar mesmo assim.', { foco: function () { var s = R.com('ão marcou o voluntariado', 'span', painel()); return s ? s.parentElement : null; }, margem: 7, perto: 1.6, camera: painel });
  R.diz('Clique em Escalar: o serviço aparece na Grade.', { curto: true, foco: escalar });
  R.toca(escalar, { espera: function () { return tem('SD NERY', 15, 'JES A')() && !!doServico('JES A', 'Remover')(); } });
  R.diz('O serviço entrou no dia 15 do SD NERY.', { curto: true, foco: quad('SD NERY', 15, 'A'), margem: 8 });

  // ---------- 2 ----------
  R.cap('Remover');
  R.diz('No mesmo painel, Remover tira o militar do serviço.', { curto: true, foco: doServico('JES A', 'Remover') });
  R.toca(doServico('JES A', 'Remover'), { espera: tem('SD NERY', 15, 'sem serviço') });

  // ---------- 3 ----------
  R.cap('Trocar por outro militar');
  R.diz('Para pôr outro militar no lugar, clique no serviço: o Pronto A do CB FARIAS, no sábado, dia 16.', { curto: true, cada: desce('SD BRITO'), foco: quad('CB FARIAS', 16, 'A'), margem: 7 });
  R.toca(quad('CB FARIAS', 16, 'A'), { espera: painelDe('FARIAS') });
  R.diz('No painel, clique em Trocar.', { curto: true, foco: doServico('Pronto A', 'Trocar') });
  R.toca(doServico('Pronto A', 'Trocar'), { espera: function () { return !!aba('Da unidade')(); } });
  R.diz('As abas separam quem está livre na unidade, os externos, quem pode acumular, quem está em choque e quem já está escalado no dia.', { foco: grupoDasAbas, margem: 6 });
  R.toca(aba('Já escalados neste dia'), { faz: aperta, espera: abaLigada('Já escalados neste dia') });
  R.diz('O SD LOPES já está escalado no dia, no Pronto da noite. Clique nele.', { curto: true, foco: naJanela('LOPES', 'button,li') });
  R.toca(naJanela('LOPES', 'button,li'), { faz: function (e) { (e.tagName === 'BUTTON' ? e : e.querySelector('button') || e).click(); }, espera: function () { return !!botao('Trocar os serviços', janela)(); } });
  R.diz('Com quem já está escalado no dia, os dois trocam de lugar.', { curto: true, foco: botao('Trocar os serviços', janela) });
  R.toca(botao('Trocar os serviços', janela), { espera: function () { return !janela() && tem('CB FARIAS', 16, 'Pronto B')() && !!doServico('Pronto B', 'Trocar')(); } });
  R.diz('Isso não é permuta: é o escalante ajustando a escala.', { foco: varios(cel('SD LOPES', 16), cel('CB FARIAS', 16)), margem: 6 });

  // ---------- 4 ----------
  R.cap('Trocar por outra função');
  R.toca(doServico('Pronto B', 'Trocar'), { texto: 'Trocar também muda o militar de vaga. Clique em Trocar de novo.', espera: function () { return !!aba('Da unidade')(); } });
  R.toca(aba('Por outra função'), { faz: aperta, texto: 'Na aba Por outra função aparecem as outras vagas livres do mesmo turno.', dur: 5, espera: function () { return !!naJanela('Guarda-vidas', 'button,li')(); } });
  R.toca(naJanela('Guarda-vidas', 'button,li'), { faz: function (e) { (e.tagName === 'BUTTON' ? e : e.querySelector('button') || e).click(); }, espera: function () { return !!botao('Mudar de função', janela)(); } });
  R.diz('Escolha a vaga e clique em Mudar de função.', { curto: true, foco: botao('Mudar de função', janela) });
  R.toca(botao('Mudar de função', janela), { espera: function () { var li = itemDoServico('Pronto B')(); return !janela() && !!li && li.textContent.indexOf('Guarda-vidas') >= 0 && !!doServico('Pronto B', 'Permutar')(); } });
  R.diz('O militar continua no mesmo turno, agora na outra vaga.', { curto: true, foco: itemDoServico('Pronto B') });

  // ---------- 5 ----------
  R.cap('O atalho da permuta');
  R.passa(doServico('Pronto B', 'Permutar'), { texto: 'Permutar leva este serviço para o registro de permuta. Isso está no vídeo "Permutas pela Grade geral".', dur: 7.5, dica: function () { return ''; }, _semDica: 1 });
  R.toca(fecharOPainel, { espera: function () { return !painel(); } });

  // ---------- 6 ----------
  R.cap('Em lote: escalar vários');
  R.diz('Para escalar vários de uma vez, clique em Em lote.', { curto: true, foco: emLote });
  R.toca(emLote, { espera: function () { return !!faixa(); } });
  R.diz('Na faixa do lote, você escolhe uma vez o que fazer.', { curto: true, rola: sobe, foco: faixa });
  R.escolhe(campoDoLote('Serviço'), 'Serviço: JES', { texto: 'Escolha o serviço, o turno e a vaga.', espera: function () { var c = campoDoLote('Serviço')(); return !!c && c.options[c.selectedIndex].textContent === 'Serviço: JES' && mapaPronto(); } });
  R.toca(ignorar, { texto: 'Ignorar voluntariado deixa escalar quem não marcou o dia.', dur: 4.5, espera: mapaPronto });
  R.diz('Agora é só clicar nas células: cada clique escala um militar.', { curto: true, cada: desce('2º SGT ROCHA'), rolaX: praOLado(12) });
  R.toca(cel('3º SGT SAMPAIO', 18), { espera: feitos(1) });
  R.toca(cel('3º SGT URBANO', 19), { espera: feitos(2) });
  R.toca(cel('CB VIEIRA', 20), { espera: feitos(3) });
  R.toca(cel('SD PAIVA', 22), { espera: feitos(4) });
  R.diz('A faixa conta o que já foi feito e o que resta da cota do serviço.', { foco: contador, margem: 6 });

  // ---------- 7 ----------
  R.cap('Em lote: desfazer');
  R.diz('Errou? Clique em Desfazer.', { curto: true, foco: doLote('Desfazer') });
  R.toca(doLote('Desfazer'), { espera: function () { return !!historico(); } });
  R.diz('O histórico mostra cada clique, o mais novo em cima, cada um com o seu Desfazer.', { foco: historico });
  R.toca(function () { var h = historico(); return h ? botao('Desfazer', function () { return h; })() : null; }, { texto: 'Dá para desfazer um por um, ou tudo de uma vez.', dur: 5, espera: feitos(3) });

  // ---------- 8 ----------
  R.cap('Em lote: remover e concluir');
  R.toca(doLote('Remover'), { texto: 'No Remover, cada clique tira um serviço.', dur: 4.5, espera: function () { var b = doLote('Remover')(); return !!b && b.getAttribute('aria-pressed') === 'true'; } });
  R.toca(cel('3º SGT SAMPAIO', 18), { espera: tem('3º SGT SAMPAIO', 18, 'sem serviço') });
  R.diz('Concluir fecha o lote.', { curto: true, foco: doLote('Concluir') });
  R.toca(doLote('Concluir'), { espera: function () { return !faixa(); } });

  // ---------- 9 ----------
  R.cap('Resumindo');
  R.diz('Resumindo: o painel do dia adiciona, remove e troca um serviço, por outro militar ou por outra função.', { dur: 8 });
  R.diz('O Em lote escala e remove vários com um clique em cada célula, e tem Desfazer. Turno que já começou, só o gestor altera.', { dur: 9.5 });
};
