// O roteiro do vídeo "Cotas" (2.6 do curso), versão de desktop, passo a passo. As legendas seguem a tela de hoje e o capítulo 4.9 do manual; a lista está em roteiro.md.
// Cenário (apps/api/.dados/semente-cotas.ts): a 1ª SB em dezembro de 2026, com cinco cotas. O vídeo cadastra e remove a "Operação Verão", reserva o dia 30 da Defensoria, tira o dia 31 da cota e copia as cotas para janeiro.
window.montaRoteiro = function (R) {
  // a tela de Cotas: o alto, a lista à esquerda e a cota aberta à direita
  var doMes = function () { var c = R.q('#cotas-mes'); return c ? c.parentElement : null; };
  var seta = function (nome) { return function () { return R.q('button[aria-label="' + nome + '"]'); }; };
  var doAlto = function (txt) { return function () { return R.qq('button').filter(function (b) { return b.textContent.trim().indexOf(txt) === 0 && !b.closest('[role="dialog"]') && !b.closest('section[aria-label]'); })[0] || null; }; };
  var lista = function () { return R.q('section[aria-label^="As cotas de "]'); };
  var itens = function () { return R.qq('section[aria-label^="As cotas de "] ul > li'); };
  var item = function (nome) { return function () { return R.qq('section[aria-label^="As cotas de "] ul > li > button').filter(function (b) { return (b.getAttribute('aria-label') || '').indexOf(nome + ',') === 0; })[0] || null; }; };
  var cota = function () { return R.q('section[aria-label^="A cota de "]'); };
  var aberta = function (nome) { return !!R.q('section[aria-label="A cota de ' + nome + '"]'); };
  var numeros = function () { var c = cota(); return c ? c.querySelector('dl') : null; };
  var rot = function (r) { return function () { return R.q('[aria-label="' + r + '"]'); }; };

  // os Dias da cota
  var calendario = function () { return R.q('section[aria-label^="Dias da cota de "]'); };
  var grade = function () { var d = dia(1)(); return d ? d.parentElement : null; };
  var dia = function (n) { return function () { return R.q('section[aria-label^="Dias da cota de "] button[aria-label^="Dia ' + n + ',"]'); }; };
  var painel = function (n) { return function () { return R.q('aside[aria-label="O dia ' + n + '"]'); }; };
  var noPainel = function (n, sel) { return function () { var p = painel(n)(); return p ? p.querySelector(sel) : null; }; };
  var semCota = function (n) { return function () { var p = painel(n)(); return p ? p.querySelector('label input[type="checkbox"]') : null; }; };
  var caixaSemCota = function (n) { return function () { var c = semCota(n)(); return c ? c.closest('label') : null; }; };
  var reservas = function () { return R.com('Reservas:', 'span', calendario()); };
  var copiarDias = function () { return R.com('Copiar dias de', 'button', calendario()); };
  var barra = function () { return R.q('[aria-label="Mudanças nos dias"]'); };
  var legendaDoCalendario = function () { return R.q('[data-legenda]'); };

  // as janelas
  var janela = function () { return R.q('[role="dialog"], [role="alertdialog"]'); };
  var naJanela = function (txt) { return function () { return R.texto(txt, 'button', janela()); }; };
  var id = function (i) { return function () { return R.q(i); }; };
  var doCampo = function (i) { return function () { var e = R.q(i); return e ? e.parentElement : null; }; };
  var acumula = function () { var a = R.q('#ct-acumula-apoio'); return a ? a.parentElement : null; };
  var perto = function (o) { o = o || {}; o.perto = 1.45; if (!o.camera) o.camera = janela; return o; };
  var nosDias = function (o) { o = o || {}; o.perto = 1.3; if (!o.camera) o.camera = calendario; return o; };
  var fieldset = function (n) { return function () { var j = janela(); return j ? j.querySelectorAll('fieldset')[n] || null : null; }; };
  var deExportarPerto = function (o) { o = o || {}; o.perto = 1.45; return o; };
  var grupo = function (nome) { return function () { return R.qq('[role="dialog"] button[aria-expanded]').filter(function (b) { return b.textContent.trim().indexOf(nome) === 0; })[0] || null; }; };
  var doMenu = function (nome) { return function () { return R.qq('nav a, aside a').filter(function (a) { return a.textContent.trim() === nome && a.getClientRects().length; })[0] || null; }; };
  var etiquetas = function () { return R.q('ul[aria-label="Cotas restantes"]'); };
  var etiqueta = function (nome) { return function () { return R.com(nome + ': ', 'li', etiquetas()); }; };

  // ---------- 1. Ler a tela ----------
  R.cap('Ler a tela');
  R.diz('A cota é quantas vezes a unidade pode escalar militares num serviço de PJES ou de diária no mês.', { foco: lista });
  R.diz('No alto, escolha o mês com as setas.', { foco: doMes });
  R.diz('À esquerda ficam as cotas do mês, pela prioridade: a 1 é preenchida antes da 2.', { foco: lista });
  R.diz('Cada cota tem uma régua. A parte cheia são os militares já escalados: no JES, 190 de 200.', { foco: item('JES'), perto: 1.5, camera: item('JES') });
  var deAbrir = 'Clique numa cota para abri-la à direita.';
  R.diz(deAbrir, { foco: item('Defensoria'), curto: true });
  R.toca(item('Defensoria'), { espera: function () { return aberta('Defensoria'); } });
  R.diz('Lá estão os números da cota: o total do mês, os escalados, as reservas e se ela acumula para o mês seguinte.', { foco: numeros });

  // ---------- 2. Adicionar, editar e remover ----------
  R.cap('Adicionar, editar e remover');
  var deAdicionar = 'Para cadastrar, clique em Adicionar cota.';
  R.diz(deAdicionar, { foco: doAlto('Adicionar cota'), curto: true });
  R.toca(doAlto('Adicionar cota'), { espera: function () { return !!R.q('#ct-servico') && R.q('#ct-servico').options.length > 1; } });
  var deEscolher = 'Escolha o serviço e informe a quantidade.';
  R.escolhe(id('#ct-servico'), 'Operação Verão', perto({ texto: deEscolher }));
  R.digita(id('#ct-quantidade'), '40', perto({ texto: deEscolher }));
  R.diz('A prioridade já vem com a próxima livre.', perto({ foco: doCampo('#ct-prioridade') }));
  R.diz('A lista só tem serviços de PJES ou de diária. Se faltar algum, cadastre-o antes na tela de Turnos.', perto({ foco: doCampo('#ct-servico') }));
  R.diz('Acumula para o mês seguinte já vem marcada: o que faltar escalar neste mês passa para o próximo.', perto({ foco: acumula }));
  var deSalvar = 'Clique em Salvar.';
  R.diz(deSalvar, perto({ foco: naJanela('Salvar'), curto: true }));
  R.toca(naJanela('Salvar'), perto({ espera: function () { return !janela() && itens().length === 6; } }));
  var deEditar = 'Para mudar uma cota, abra-a e use Editar.';
  // a cota nova é a sexta da lista, no pé da tela: de perto, para não ficar atrás da faixa da legenda
  R.diz(deEditar, { foco: item('Operação Verão'), curto: true, perto: 1.3, camera: item('Operação Verão') });
  R.toca(item('Operação Verão'), { perto: 1.3, camera: item('Operação Verão'), espera: function () { return aberta('Operação Verão'); } });
  R.toca(rot('Editar cota de Operação Verão'), { espera: function () { return !!R.q('#ct-quantidade') && R.q('#ct-quantidade').value === '40'; } });
  R.digita(id('#ct-quantidade'), '45', perto({ texto: deEditar }));
  R.toca(naJanela('Salvar'), perto({ espera: function () { return !janela() && !!R.com('45 escalados', 'span', lista()); } }));
  var deRemover = 'Para apagar, use Remover: o sistema pede confirmação antes.';
  R.diz(deRemover, { foco: rot('Remover cota de Operação Verão'), curto: true });
  R.toca(rot('Remover cota de Operação Verão'), { espera: function () { return !!janela(); } });
  R.diz(deRemover, { foco: janela, dur: 2.2 });
  R.toca(naJanela('Remover'), { espera: function () { return !janela() && itens().length === 5; } });

  // ---------- 3. Os dias da cota ----------
  R.cap('Os dias da cota');
  var deReserva = 'Abra a Defensoria. Embaixo fica o calendário dos Dias da cota.';
  R.diz(deReserva, { foco: item('Defensoria'), curto: true });
  R.toca(item('Defensoria'), { espera: function () { return aberta('Defensoria') && !!dia(30)(); } });
  R.diz(deReserva, nosDias({ foco: calendario, dur: 2.4 }));
  R.diz('A reserva do dia é o mínimo de militares que a cota guarda para aquele dia. Cada traço é um militar.', nosDias({ foco: grade }));
  var deSemCota = 'Clique num dia. Para o serviço não ter ninguém nele, marque Sem cota neste dia.';
  R.diz(deSemCota, nosDias({ foco: dia(31), curto: true }));
  R.toca(dia(31), nosDias({ espera: function () { return !!painel(31)(); } }));
  R.diz(deSemCota, nosDias({ foco: caixaSemCota(31), dur: 2 }));
  R.toca(semCota(31), nosDias({ espera: function () { return semCota(31)() && semCota(31)().checked; } }));
  R.diz('O dia fica listrado, e some da Escala do mês.', nosDias({ foco: dia(31) }));
  var deReservar = 'Para reservar, clique no dia e ajuste a Reserva do dia com o menos e o mais.';
  R.diz(deReservar, nosDias({ foco: dia(30), curto: true }));
  R.toca(dia(30), nosDias({ espera: function () { return !!painel(30)(); } }));
  R.toca(rot('Aumentar a reserva do dia 30'), nosDias({ dur: 1.4, espera: function () { return dia(30)().getAttribute('aria-label').indexOf('reserva de 1') > 0; } }));
  R.toca(rot('Aumentar a reserva do dia 30'), nosDias({ dur: 1.4, espera: function () { return dia(30)().getAttribute('aria-label').indexOf('reserva de 2') > 0; } }));
  R.diz('O Máximo do dia é opcional.', nosDias({ foco: function () { var m = R.q('#maximo-2026-12-30'); return m ? m.parentElement : null; } }));
  R.diz('A soma aparece em Reservas: 28 de 28.', nosDias({ foco: reservas }));
  R.diz('O mais para de funcionar quando a soma chega ao disponível do mês.', nosDias({ foco: function () { return [R.q('[aria-label="Reserva do dia 30"]'), R.com('As reservas já usam', 'p', painel(30)())]; } }));
  R.diz('Para repetir a distribuição do mês passado, use Copiar dias de novembro.', nosDias({ foco: copiarDias }));
  var deSalvarDias = 'A barra de baixo conta as mudanças. Clique em Salvar os dias; Descartar desfaz tudo.';
  R.diz(deSalvarDias, { foco: barra, perto: 1.3, camera: barra });
  R.toca(function () { return R.texto('Salvar os dias', 'button', barra()); }, { perto: 1.3, camera: barra, espera: function () { return !barra(); } });

  // ---------- 4. Onde as cotas aparecem ----------
  R.cap('Onde as cotas aparecem');
  var daEscala = 'Na Escala do mês, uma etiqueta na cor do serviço mostra quanto resta da cota.';
  R.diz(daEscala, { foco: doMenu('Escala do mês'), curto: true });
  R.toca(doMenu('Escala do mês'), { espera: function () { return !!etiquetas(); } });
  R.diz(daEscala, { foco: etiquetas, dur: 3 });
  var daDefensoria = 'Na escala da Defensoria, as reservas usam a cota toda: só os dias com reserva aparecem.';
  R.escolhe(id('#em-escala'), 'Defensoria', { texto: daDefensoria, espera: function () { return !!etiqueta('Defensoria')() && !!R.q('#dia-2026-12-30') && !R.q('#dia-2026-12-08'); } });
  R.diz(daDefensoria, { foco: function () { return [R.q('#dia-2026-12-01'), R.q('#dia-2026-12-03')]; }, dur: 3.4 });
  R.diz('O dia 30, reservado há pouco, já espera os dois militares. O dia 31 saiu da escala.', { foco: function () { return R.q('#dia-2026-12-30'); } });
  var doEfetivo = 'No Efetivo do dia, as mesmas etiquetas ficam no alto da tela.';
  R.diz(doEfetivo, { foco: doMenu('Efetivo do dia'), curto: true });
  R.toca(doMenu('Efetivo do dia'), { espera: function () { return !!etiquetas(); } });
  R.diz(doEfetivo, { foco: etiquetas, dur: 3.4 });
  R.diz('Quando a cota acaba, como a do CPRH, o sistema não deixa escalar mais naquele serviço.', { foco: etiqueta('CPRH'), perto: 1.5, camera: etiquetas });

  // ---------- 5. Exportar ----------
  R.cap('Exportar');
  var deExportar = 'No fim do mês, volte a Cotas e clique em Exportar.';
  R.diz(deExportar, { foco: doMenu('Cotas'), curto: true });
  R.toca(doMenu('Cotas'), { espera: function () { return itens().length === 5 && !!doAlto('Exportar')(); } });
  R.toca(doAlto('Exportar'), { espera: function () { return !!janela(); } });
  R.diz('A planilha traz os serviços prestados nas cotas do mês, para o pagamento do PJES e das diárias.', deExportarPerto({ foco: function () { var j = janela(); return j ? j.querySelector('p') : null; } }));
  var daForma = 'Em Forma da linha, escolha como a planilha se organiza.';
  R.diz(daForma, deExportarPerto({ foco: fieldset(0), curto: true }));
  R.toca(function () { var l = R.com('Uma linha por militar em cada cota', 'label', janela()); return l ? l.querySelector('input') : null; }, deExportarPerto({ espera: function () { return !!R.com('saem o total de cotas', 'p', janela()); } }));
  R.diz('Em Cotas do mês, marque as que entram na planilha.', deExportarPerto({ foco: fieldset(1) }));
  var dosCampos = 'Em Campos, abra cada grupo e marque os campos que você quer.';
  R.diz(dosCampos, deExportarPerto({ foco: fieldset(2), curto: true }));
  R.toca(grupo('Militar'), deExportarPerto({ espera: function () { return grupo('Militar')().getAttribute('aria-expanded') === 'true'; } }));
  R.diz(dosCampos, deExportarPerto({ foco: function () { var g = grupo('Militar')(); return g ? g.parentElement : null; }, dur: 2.6 }));
  var deBaixar = 'Clique em Baixar planilha.';
  R.diz(deBaixar, deExportarPerto({ foco: naJanela('Baixar planilha'), curto: true }));
  R.toca(naJanela('Baixar planilha'), deExportarPerto({ camera: naJanela('Baixar planilha'), espera: function () { return !janela(); } }));

  // ---------- 6. De um mês para o outro ----------
  R.cap('De um mês para o outro');
  var daVirada = 'Na virada do mês, não é preciso cadastrar tudo de novo. Vá ao mês seguinte.';
  R.diz(daVirada, { foco: seta('Próximo mês'), curto: true });
  R.toca(seta('Próximo mês'), { espera: function () { return !!R.q('section[aria-label="As cotas de janeiro de 2027"]') && itens().length === 4; } });
  R.diz('Janeiro ainda não tem cotas. Só aparece o que sobrou de dezembro, com o selo “só a sobra”.', { foco: lista });
  var deCopiar = 'Clique em Copiar cotas de dezembro.';
  R.diz(deCopiar, { foco: doAlto('Copiar cotas de dezembro'), curto: true });
  R.toca(doAlto('Copiar cotas de dezembro'), { espera: function () { return !!janela() && janela().querySelectorAll('li').length === 5; } });
  R.diz('A janela mostra cada cota antes de copiar. Você pode mudar a quantidade ou desmarcar a que não deve entrar.', perto({ foco: function () { var j = janela(); return j ? j.querySelector('ul') : null; } }));
  var deConfirmar = 'Clique em Copiar 5 cotas.';
  R.diz(deConfirmar, perto({ foco: naJanela('Copiar 5 cotas'), camera: naJanela('Copiar 5 cotas'), curto: true }));
  R.toca(naJanela('Copiar 5 cotas'), perto({ camera: naJanela('Copiar 5 cotas'), espera: function () { return !janela() && itens().length === 5; } }));
  R.diz('As cotas de janeiro estão prontas, com a mesma prioridade.', { foco: lista });
  R.diz('Na cota que acumula, o que faltou escalar em dezembro entra como sobra. A régua mostra a conta.', { foco: item('JES'), perto: 1.5, camera: item('JES') });
  R.diz('Na cota aberta, a sobra aparece ao lado do total do mês.', { foco: numeros });

  // ---------- 7. Resumindo ----------
  R.cap('Resumindo');
  // uma legenda só; o destaque passa pelos lugares de que ela fala
  var resumo = 'Resumindo: cadastre as cotas do mês, reserve os dias quando precisar, acompanhe o que resta, exporte a planilha e copie as cotas para o mês seguinte.';
  R.diz(resumo, { foco: doAlto('Adicionar cota'), dur: 2.6 });
  R.diz(resumo, { foco: calendario, dur: 2.8 });
  R.diz(resumo, { foco: lista, dur: 2.6 });
  R.diz(resumo, { foco: doAlto('Exportar'), dur: 2.4 });
  R.diz(resumo, { foco: doAlto('Copiar cotas de'), dur: 3 });
};
