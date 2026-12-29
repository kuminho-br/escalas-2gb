// O roteiro do vídeo "Grade geral, 2 de 3: achar e consultar", passo a passo. Parte do roteiro da UNIVERSIDADE (28/12/2026); a lista dos desvios está em roteiro.md.
// Cenário (api/semente-grade-geral.ts, com COM_UNIDADE_DE_BAIXO=1): o mesmo do vídeo 1, mais o PB Agreste abaixo da 1ª SB, com três militares. Só o escalante (CB MOURA) aparece.
window.montaRoteiro = function (R) {
  var cl = function (x) { return Math.max(0, Math.min(1, x)); };
  var suav = function (x) { x = cl(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var q = function (s) { return function () { return R.q(s); }; };
  var varios = function () { var fs = arguments; return function () { return Array.prototype.map.call(fs, function (f) { return f(); }); }; };
  /** O botão cujo texto é `txt`, sem olhar maiúsculas (os filtros de equipe saem em maiúsculas só no desenho). */
  var botao = function (txt, dentro) { return function () { var base = dentro ? dentro() : R.D(); if (!base) return null; return Array.from(base.querySelectorAll('button')).filter(function (b) { return b.textContent.trim().toLowerCase() === txt.toLowerCase() && b.getClientRects().length; })[0] || null; }; };
  var ligado = function (f) { return function () { var b = f(); return !!b && b.getAttribute('aria-pressed') === 'true'; }; };

  // a Grade geral
  var cartao = q('[data-grade]'), caixa = q('[data-rolagem="grade"]');
  var cel = function (quem, n) { return function () { return R.q('[aria-label^="' + quem + ', dia ' + n + ':"]'); }; };
  var quad = function (quem, n, letra) { return function () { var c = cel(quem, n)(); return c ? Array.from(c.querySelectorAll('[data-bloco]')).filter(function (e) { return e.firstChild && String(e.firstChild.nodeValue || '').trim() === letra; })[0] || null : null; }; };
  var linha = function (quem) { return function () { var c = cel(quem, 1)(); return c ? c.closest('tr') : null; }; };
  var nome = function (quem) { return function () { var l = linha(quem)(); return l ? l.querySelector('th') : null; }; };
  var linhas = function () { return R.qq('[data-rolagem="grade"] tbody tr th[scope="row"]').length; };
  var daLegenda = function (txt) { return function () { return Array.from(R.qq('ul[data-legenda] li')).filter(function (li) { return li.textContent.trim().indexOf(txt) === 0; })[0] || null; }; };
  var itemDaLegenda = function (txt) { return function () { var li = daLegenda(txt)(); return li ? li.querySelector('button') : null; }; };
  var numeroDoDia = function (n) { return q('[data-dia-do-resumo="2027-01-' + (n < 10 ? '0' : '') + n + '"]'); };
  var grupos = function () { return R.qq('tr[data-grupo]').map(function (t) { return t.textContent; }).join(' '); };
  var sobe = function () {
    var g = cartao(); if (!g) return null;
    var cab = R.qq('header').filter(function (h) { return /sticky|fixed/.test(R.W().getComputedStyle(h).position); })[0], topo = cab ? cab.getBoundingClientRect().bottom : 0;
    return Math.max(0, Math.round(R.W().scrollY + g.getBoundingClientRect().top - topo - 6));
  };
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

  // os filtros de cima
  var proximoMes = q('button[aria-label="Próximo mês"]'), mesAnterior = q('button[aria-label="Mês anterior"]'), campoDoMes = q('#gg-mes');
  var noMes = function (m) { return function () { var c = campoDoMes(); return !!c && c.value === m && linhas() > 0; }; };
  var expandir = botao('Expandir grade'), recolher = botao('Recolher grade');
  var equipe = function (n) { return botao(n); };
  var grupoDasEquipes = function () { var b = equipe('Todas')(); return b ? b.parentElement : null; };
  var subordinadas = function () { return R.com('Unidades subordinadas', 'button'); };
  var busca = q('#gg-busca'), busca2 = q('#gg-busca2');
  // o resumo do dia, a ficha e o painel do dia
  var resumo = q('[role="dialog"][aria-label*=" de janeiro"]');
  var noResumo = function (txt, sel) { return function () { return R.com(txt, sel || 'h3,h4,p,dt,span,div', resumo()); }; };
  var ficha = function () { return R.qq('[role="dialog"]').filter(function (d) { return d.textContent.indexOf('Ficha do militar') >= 0; })[0] || null; };
  var painel = q('aside[aria-label^="Dia de "]');
  var noPainel = function (txt, sel) { return function () { return R.com(txt, sel || 'p,span,div,li', painel()); }; };
  var esc = function () { var d = R.D(); (d.activeElement || d.body).dispatchEvent(new (R.W().KeyboardEvent)('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true })); };

  // ---------- 1 ----------
  R.cap('O mês e a tela inteira');
  R.diz('Agora, como achar quem você procura e tirar informação da Grade.');
  R.diz('As setas, ao lado do mês, passam para o mês seguinte e voltam.', { curto: true, foco: varios(mesAnterior, proximoMes), margem: 6 });
  R.toca(proximoMes, { espera: noMes('2027-02') });
  R.toca(mesAnterior, { espera: noMes('2027-01') });
  R.diz('Expandir grade dá a tela inteira à Grade.', { curto: true, foco: expandir });
  R.toca(expandir, { espera: function () { return !!recolher(); } });
  R.diz('Recolher grade volta ao tamanho de antes.', { curto: true, foco: recolher });
  R.toca(recolher, { espera: function () { return !!expandir(); } });
  R.diz('Para rolar para os lados, segure Shift e gire a roda do mouse.', { rola: sobe, foco: daLegenda('Para rolar'), margem: 6, rolaX: praOLado(13) });

  // ---------- 2 ----------
  R.cap('Agrupar e filtrar');
  R.diz('Em Equipe, escolha quais equipes aparecem.', { curto: true, rolaX: praOLado(3), foco: grupoDasEquipes, margem: 6 });
  R.toca(equipe('Alfa'), { espera: function () { return !cel('ST CORDEIRO', 1)() && !!cel('2º SGT ROCHA', 1)(); } });
  R.diz('Dá para juntar mais de uma: a Alfa e a Bravo, por exemplo.', { curto: true, foco: grupoDasEquipes, margem: 6 });
  R.toca(equipe('Bravo'), { espera: function () { return !!cel('ST CORDEIRO', 1)(); } });
  R.toca(equipe('Todas'), { texto: 'Todas volta a mostrar a Grade inteira.', espera: function () { return !!cel('CB LACERDA', 1)(); } });
  R.diz('Se a sua unidade tem unidades abaixo dela, Unidades subordinadas traz os militares de lá.', { curto: true, foco: subordinadas, margem: 6 });
  R.toca(subordinadas, { espera: function () { return grupos().indexOf('PB Agreste') >= 0; } });
  R.diz('Com ele ligado, a Grade pode ser agrupada por unidade ou por equipe.', { foco: function () { var b = botao('Por unidade')(); return b ? b.parentElement : null; }, margem: 6 });
  R.toca(botao('Por equipe'), { espera: function () { return grupos().indexOf('Alfa') >= 0; } });
  R.toca(subordinadas, { texto: 'Desligado, a Grade volta a mostrar só a sua unidade.', espera: function () { return !botao('Por unidade')(); } });

  // ---------- 3 ----------
  R.cap('Buscar militar');
  R.diz('Buscar militar acha pelo nome de guerra ou pela matrícula.', { curto: true, foco: busca });
  R.digita(busca, 'brito', { espera: function () { return linhas() === 1 && !!cel('SD BRITO', 1)(); } });
  R.diz('Buscar outro militar põe um segundo na tela, para ver os dois juntos.', { curto: true, foco: busca2 });
  R.digita(busca2, 'farias', { espera: function () { return linhas() === 2; } });
  R.diz('A Grade fica só com as duas linhas, uma perto da outra.', { foco: caixa });
  R.digita(busca2, '', { texto: 'Apague a busca, e a Grade volta inteira.', espera: function () { return linhas() === 1; } });
  R.digita(busca, '', { espera: function () { return linhas() > 10; } });

  // ---------- 4 ----------
  R.cap('A legenda filtra');
  R.diz('A legenda também é filtro. Clique num serviço: só ele fica aceso.', { curto: true, foco: itemDaLegenda('JES'), margem: 6 });
  R.toca(itemDaLegenda('JES'), { espera: ligado(itemDaLegenda('JES')) });
  R.toca(itemDaLegenda('Afastado'), { texto: 'Clique em Afastado para ver só os afastamentos.', dur: 4.5, espera: ligado(itemDaLegenda('Afastado')) });
  R.toca(itemDaLegenda('Permuta'), { texto: 'E em Permuta, para ver só os serviços permutados.', dur: 4.5, espera: ligado(itemDaLegenda('Permuta')) });
  R.toca(itemDaLegenda('Permuta'), { texto: 'É um filtro por vez. Clique de novo no mesmo item, e tudo volta.', dur: 5, espera: function () { return !ligado(itemDaLegenda('Permuta'))(); } });

  // ---------- 5 ----------
  R.cap('O resumo do dia');
  // a página sobe antes: o resumo abre embaixo do número do dia e precisa caber acima da faixa da legenda
  R.diz('Clique no número do dia para abrir o resumo do dia.', { curto: true, rola: sobe, foco: numeroDoDia(16), margem: 6 });
  R.toca(numeroDoDia(16), { espera: function () { return !!resumo(); } });
  R.diz('O resumo conta quantos estão escalados no dia, por tipo e por serviço.', { foco: resumo });
  R.diz('Mostra quem dirige, com a CNH de cada um, e quantos estão afastados.', { foco: function () { var m = noResumo('Motoristas')(); return m ? m.parentElement : null; } });
  R.diz('As setas, no alto do resumo, passam de um dia a outro.', { foco: function () { return [R.q('button[aria-label="Dia anterior"]'), R.q('button[aria-label="Próximo dia"]')]; }, margem: 6 });
  R.pausa(1.4, { antes: esc, esperaAntes: function () { return !resumo(); } });

  // ---------- 6 ----------
  R.cap('A ficha do militar');
  R.diz('Clique no nome para abrir a ficha do militar, sem sair da Grade.', { curto: true, foco: nome('2º SGT ROCHA'), margem: 4 });
  R.toca(function () { var t = nome('2º SGT ROCHA')(); return t ? t.querySelector('[data-nome-do-militar]') : null; }, { faz: function (e) { e.closest('button').click(); }, espera: function () { return !!ficha(); } });
  R.diz('As notas ficam no alto, e os blocos da ficha vêm embaixo.', { foco: function () { return R.com('Entregar o atestado', 'section,div', ficha()); } });
  R.diz('Esc fecha a janela, e a Grade continua onde estava.', { curto: true });
  R.pausa(1.4, { antes: esc, esperaAntes: function () { return !ficha(); } });

  // ---------- 7 ----------
  R.cap('O painel do dia');
  R.diz('Clique num serviço para ver o dia do militar.', { curto: true, foco: quad('SD BRITO', 15, 'A'), margem: 7, cada: desce('SD PAIVA') });
  R.toca(quad('SD BRITO', 15, 'A'), { espera: function () { return !!painel(); } });
  R.diz('O painel do dia mostra os serviços com o horário, o voluntariado e os choques do dia.', { foco: painel });
  R.diz('Na permuta autorizada, ele diz quem saiu e quem assumiu.', { foco: function () { var s = noPainel('Saiu:')(); return s ? s.closest('li') : null; } });
  R.diz('É por este painel que se mexe na escala: é o assunto do próximo vídeo.');

  // ---------- 8 ----------
  R.cap('Resumindo');
  R.diz('Resumindo: as setas trocam o mês. Equipe e Buscar militar acham quem você procura, e a legenda filtra a Grade.', { dur: 9 });
  R.diz('O número do dia abre o resumo do dia, o nome abre a ficha e o serviço abre o painel do dia. No próximo vídeo: mexer na Grade.', { dur: 9.5 });
};
