// O roteiro do vídeo "Habilitações e CNH", passo a passo. Parte do roteiro da UNIVERSIDADE (29/12/2026), com as falas que ela ajustou à tela de verdade; a lista dos desvios está em roteiro.md.
// Cenário (api/semente-habilitacoes-e-cnh.ts): 1ª SB, escala Ordinário, janeiro de 2027 em prévia e fevereiro em rascunho, relógio em 12/01/2027.
// O Sd PAIVA (Alfa) tem CNH B e a função padrão de Motorista do Resgate, que pede C: está no turno sem função, e a vaga está vazia na quarta, 13. A seção (o gestor, 2º Sgt FONSECA) atualiza a ficha dele para C.
// O Sd CUNHA não tem CNH e pede a B pela Minha ficha (entra a conta dele; o pedido fica aguardando).
window.montaRoteiro = function (R) {
  var q = function (s) { return function () { return R.q(s); }; };
  var varios = function () { var fs = arguments; return function () { return Array.prototype.map.call(fs, function (f) { return f(); }); }; };
  var botao = function (txt, dentro) { return function () { var base = dentro ? dentro() : R.D(); if (!base) return null; return Array.from(base.querySelectorAll('button')).filter(function (b) { return b.textContent.trim() === txt && b.getClientRects().length; })[0] || null; }; };
  var aperta = function (e) { e.dispatchEvent(new (R.W().MouseEvent)('mousedown', { bubbles: true, cancelable: true, button: 0, view: R.W() })); e.focus(); e.click(); };
  var poe = function (alvo, y) { return function () { var e = alvo(); if (!e) return null; return Math.max(0, Math.round(R.W().scrollY + e.getBoundingClientRect().top - (y == null ? 72 : y))); }; };
  var topo = function () { return 0; };
  var menu = function (rota) { return function () { return R.q('nav a[href="' + rota + '"]') || R.q('nav a[href^="' + rota + '"]'); }; };
  var modulo = function (txt) { return function () { return R.qq('main a').filter(function (a) { return a.textContent.indexOf(txt) >= 0; })[0] || null; }; };

  // ---------- a Escala do mês ----------
  var doAlto = function (txt) { return function () { return R.qq('main button').filter(function (b) { return b.textContent.trim() === txt && b.getClientRects().length; })[0] || null; }; };
  var dia = function (n, mes) { return q('#dia-2027-' + (mes || '01') + '-' + (n < 10 ? '0' : '') + n); };
  var faixa = function (n, k) { return function () { var d = dia(n)(); if (!d) return null; return Array.from(d.querySelectorAll('[data-faixa]')).filter(function (f) { var c = f.querySelector('[data-cabecalho-do-turno]'); return !!c && c.textContent.indexOf(k ? '20h às 8h' : '8h às 20h') >= 0; })[0] || null; }; };
  var cartao = function (n, k, nome) { return function () { var f = faixa(n, k)(); return f ? Array.from(f.querySelectorAll('[data-cartao]')).filter(function (c) { return c.querySelector('h4').textContent.trim() === nome; })[0] || null : null; }; };
  var encaixe = function (n, k, vaga) { return function () { var f = faixa(n, k)(); return f ? f.querySelector('button[data-encaixe][aria-label="Escolher militar para ' + vaga + '"]') : null; }; };
  var placa = function (n, k, quem) { return function () { var f = faixa(n, k)(); return f ? f.querySelector('[data-pegavel][aria-label^="' + quem + ',"]') : null; }; };
  var janela = function () { var l = R.qq('[role="dialog"],[role="alertdialog"]'); return l[l.length - 1] || null; };
  var naJanela = function (txt) { return botao(txt, janela); };
  var naJanelaP = function (txt, sel) { return function () { var j = janela(); return j ? R.com(txt, sel || 'p', j) : null; }; };
  var semJanela = function () { return !janela(); };
  var fechar = function () { var j = janela(); return j ? j.querySelector('button[data-slot$="close"]') || j.querySelector('button[aria-label="Fechar"]') || botao('Fechar', janela)() : null; };
  var lista = function () { var j = janela(); if (!j) return null; var l = j.querySelectorAll('[role="tabpanel"]:not([hidden])'); return l[l.length - 1] || null; };
  var militar = function (nome) { return function () { var l = lista(); return l ? Array.from(l.querySelectorAll('button')).filter(function (b) { return b.textContent.indexOf(nome) >= 0; })[0] || null : null; }; };
  var equipe = function (nome) { return function () { var j = janela(); return j ? Array.from(j.querySelectorAll('h4 button[aria-expanded]')).filter(function (b) { return b.textContent.trim().indexOf(nome) === 0; })[0] || null : null; }; };
  var abre = function (e) { if (e.getAttribute('aria-expanded') !== 'true') e.click(); };
  var funcaoDe = function (quem) { return q('select[aria-label="Função padrão de ' + quem + '"]'); };
  var linhaDoPadrao = function (quem) { return function () { var s = funcaoDe(quem)(); return s ? s.closest('tr') || s.closest('li') || s.parentElement.parentElement : null; }; };
  var motivos = q('[role="status"][aria-labelledby="pe-motivos"]');

  // ---------- a ficha do militar e a Minha ficha ----------
  var busca = q('#busca-militar');
  var daLista = function (nome) { return function () { return R.qq('main a[href^="/militares/"]').filter(function (a) { return a.textContent.indexOf(nome) >= 0 && a.getClientRects().length; })[0] || null; }; };
  var secao = q('#pf-sec-habilitacoes');
  var editar = function () { var s = secao(); return s ? s.querySelector('button[data-editar="habilitacoes"]') : null; };
  var categorias = function () { var s = secao(); return s ? s.querySelector('[aria-label="Categorias da CNH"]') : null; };
  var categoria = function (letra) { return function () { var g = categorias(); return g ? Array.from(g.querySelectorAll('button')).filter(function (b) { return b.textContent.trim().indexOf(letra) === 0; })[0] || null : null; }; };
  var naSecaoP = function (txt) { return function () { var s = secao(); return s ? R.com(txt, 'p,span,small', s) : null; }; };
  var aviso = function (txt) { return function () { return R.qq('[role="status"]').filter(function (e) { return e.textContent.indexOf(txt) >= 0 && e.getClientRects().length; })[0] || null; }; };
  var minha = q('section[aria-label="Habilitações"]');
  var editarMinha = function () { var s = minha(); return s ? s.querySelector('[data-editar="habilitacoes"]') : null; };
  var caixa = function (txt) { return function () { var s = minha(); if (!s) return null; var l = Array.from(s.querySelectorAll('label')).filter(function (x) { return x.textContent.trim() === txt && x.querySelector('input[type="checkbox"]'); })[0]; return l ? l.querySelector('input') : null; }; };
  var marcada = function (txt) { return function () { var c = caixa(txt)(); return !!c && c.checked; }; };

  // ---------- a Grade geral ----------
  var grade = q('[data-grade]');
  var cel = function (quem, n) { return function () { return R.q('[aria-label^="' + quem + ', dia ' + n + ':"]'); }; };
  var quad = function (quem, n, letra) { return function () { var c = cel(quem, n)(); return c ? Array.from(c.querySelectorAll('[data-bloco]')).filter(function (e) { return e.firstChild && String(e.firstChild.nodeValue || '').trim() === letra; })[0] || c : null; }; };
  var linha = function (quem) { return function () { var c = cel(quem, 1)(); return c ? c.closest('tr') : null; }; };
  var nome = function (quem) { return function () { var l = linha(quem)(); return l ? l.querySelector('th') : null; }; };
  var marca = function (quem) { return function () { var th = nome(quem)(); return th ? th.querySelector('[data-marca-de-motorista]') : null; }; };
  var dicaDaMarca = function (quem) { return function () { var m = marca(quem)(); return m ? m.getAttribute('title') || m.getAttribute('aria-label') || '' : ''; }; };
  var sobe = function () {
    var g = grade(); if (!g) return null;
    var cab = R.qq('header').filter(function (h) { return /sticky|fixed/.test(R.W().getComputedStyle(h).position); })[0], alto = cab ? cab.getBoundingClientRect().bottom : 0;
    return Math.max(0, Math.round(R.W().scrollY + g.getBoundingClientRect().top - alto - 6));
  };
  var doDia = q('button[data-dia-do-resumo="2027-01-13"]');
  var motoristas = q('ul[aria-label="Motoristas"]');
  var painel = q('aside[aria-label^="Dia de "]');
  var painelDe = function (quem) { return function () { var p = painel(); return !!p && p.getAttribute('aria-label').indexOf(quem) >= 0; }; };
  var noPainelP = function (txt) { return function () { var p = painel(); return p ? R.com(txt, 'p,div,span', p) : null; }; };
  var fecharOPainel = function () { var p = painel(); return p ? p.querySelector('button[aria-label^="Fechar"]') : null; };

  // ---------- a Visualização e o Pecúlio ----------
  var doEfetivo = q('section[data-testid="motoristas-do-dia"]');
  var linhaDoMotorista = function (quem) { return function () { var s = doEfetivo(); return s ? Array.from(s.querySelectorAll('tbody tr')).filter(function (tr) { return tr.textContent.indexOf(quem) >= 0; })[0] || null : null; }; };
  var criterios = function () { return R.qq('main button').filter(function (b) { return b.textContent.indexOf('Critérios de pesquisa') >= 0; })[0] || null; };
  var abaDosFiltros = function () { return R.qq('[role="tab"]').filter(function (t) { return t.textContent.trim().indexOf('Outros filtros') === 0; })[0] || null; };
  var filtroDaCnh = q('[data-filtro="cnh"]'), cnhC = q('input[aria-label="CNH C"]'), doQuadro = q('#f-motorista');
  var achados = q('ul[aria-label="Militares encontrados"]');
  var achado = function (quem) { return function () { var u = achados(); return u ? Array.from(u.querySelectorAll('li')).filter(function (li) { return li.textContent.indexOf(quem) >= 0; })[0] || null : null; }; };
  var emUso = function () { return R.com('Em uso:', 'p,div,span'); };

  // ---------- 1 ----------
  R.cap('O que é');
  R.diz('A CNH decide quem pode dirigir cada viatura da escala. Veja o que ela é, onde se atualiza e onde ela pesa.', { rola: poe(dia(13), 70) });
  R.diz('A CNH é do militar, de A a E, e segue a hierarquia do Código de Trânsito: quem tem D também dirige C e B. A moto, A, é separada.', { quadro: true, semMouse: true, dur: 10 });
  R.diz('Mas, para a escala, ela só vale com o militar no quadro de motoristas.', { quadro: true, semMouse: true, dur: 6 });

  // ---------- 2 ----------
  R.cap('A vaga que ele não cobre');
  var daVaga = 'A vaga diz a CNH que pede. Quem não tem fica de fora, e o rodapé conta quantos e por quê.';
  R.diz(daVaga, { curto: true, foco: encaixe(13, 0, 'Motorista de Resgate'), margem: 6 });
  R.toca(encaixe(13, 0, 'Motorista de Resgate'), { espera: function () { return !!naJanelaP('Ficaram de fora')(); } });
  R.diz(daVaga, { dur: 4, foco: naJanelaP('Motorista (CNH C)'), margem: 8, perto: 1.25, camera: janela });
  R.diz(daVaga, { dur: 4.4, foco: naJanelaP('Ficaram de fora'), margem: 8, perto: 1.25, camera: janela });
  R.toca(fechar, { perto: 1.25, camera: janela, espera: semJanela });
  var doAviso = 'Nas funções padrão, o aviso de CNH mostra quem está numa função que não pode cobrir.';
  R.toca(doAlto('Funções padrão'), { texto: doAviso, rola: topo, espera: function () { return !!equipe('Alfa')(); } });
  R.toca(equipe('Alfa'), { faz: abre, espera: function () { return !!funcaoDe('Sd PAIVA')(); } });
  R.diz(doAviso, { dur: 5.2, foco: naJanelaP('no cadastro ele tem B', 'p,span,small'), margem: 8 });
  R.diz('Na tela, só dá para escolher a função cuja CNH o militar tem.', { dur: 4.4, foco: funcaoDe('Sd PAIVA'), margem: 8 });
  R.toca(fechar, { espera: semJanela });
  var daPre = 'E a pré-escala avisa antes de gravar: quem não tem a CNH da função padrão entra sem função, e a reserva sem a CNH não cobre a vaga.';
  R.toca(q('button[aria-label="Próximo mês"]'), { texto: daPre, espera: function () { return !!dia(1, '02')(); } });
  R.toca(doAlto('Gerar pré-escala'), { espera: function () { return !!motivos() && !!naJanelaP('a reserva Sd DANTAS')(); } });
  R.diz(daPre, { dur: 5.6, foco: motivos, margem: 6, perto: 1.25, camera: janela });
  R.diz(daPre, { dur: 5, foco: naJanelaP('a reserva Sd DANTAS'), margem: 8, perto: 1.25, camera: janela });
  R.toca(naJanela('Cancelar'), { perto: 1.25, camera: janela, espera: semJanela });
  R.toca(q('button[aria-label="Mês anterior"]'), { dur: 1.6, espera: function () { return !!dia(13)(); } });

  // ---------- 3 ----------
  R.cap('A seção atualiza a ficha');
  var daFicha = 'A seção do militar atualiza as habilitações na ficha. Marque a categoria nova, e as que ela habilita acendem sozinhas.';
  R.toca(menu('/militares'), { texto: daFicha, espera: function () { return !!busca(); } });
  R.digita(busca, 'PAIVA', { espera: function () { return !!daLista('PAIVA')() && R.qq('main a[href^="/militares/"]').length <= 3; } });
  R.toca(daLista('PAIVA'), { espera: function () { return !!editar(); } });
  R.toca(editar, { rola: poe(secao, 110), espera: function () { return !!categoria('C')(); } });
  R.diz(daFicha, { dur: 4.2, foco: categorias, margem: 8 });
  R.toca(categoria('C'), { espera: function () { var b = categoria('B')(); return !!b && b.dataset.origem === 'hierarquia'; } });
  R.passa(categoria('B'), { texto: daFicha, dur: 4.4 });
  R.diz('A CNH só vale para a escala com o militar no quadro de motoristas.', { foco: naSecaoP('A CNH só vale para a escala'), margem: 7 });
  R.toca(botao('Salvar habilitações', secao), { texto: 'Salvou, já vale: “Habilitações: salvo. Já vale na ficha.”', dur: 4.6, espera: function () { return !!aviso('Habilitações: salvo')(); } });

  // ---------- 4 ----------
  R.cap('O militar pede pela Minha ficha');
  var doPedido = 'O próprio militar também pode pedir, na Minha ficha. Quem cuida do Pecúlio aprova, e vale na hora. Há um vídeo só sobre isso.';
  R.conta('cunha@exemplo.test', { texto: 'Outro jeito: o próprio militar pede.', quem: ['Agora entra o militar', 'Sd CUNHA', 'pede a atualização na Minha ficha'], abre: '/minha-ficha', pronto: function () { return !!editarMinha(); } });
  R.toca(editarMinha, { texto: doPedido, rola: poe(minha, 110), espera: function () { return !!caixa('B')(); } });
  R.toca(caixa('No quadro de motoristas'), { espera: marcada('No quadro de motoristas') });
  R.toca(caixa('B'), { espera: marcada('B') });
  R.toca(botao('Pedir atualização', minha), { espera: function () { var s = minha(); return !!s && s.textContent.indexOf('Aguardando') >= 0; } });
  R.diz(doPedido, { dur: 5.4, foco: minha, margem: 5 });
  R.conta('fonseca@exemplo.test', { texto: 'De volta à seção: o que muda com a CNH C do Sd PAIVA.', quem: ['De volta à seção', '2º Sgt FONSECA', 'gestor da 1ª SB'], abre: '/escala-do-mes?mes=2027-01&dia=2027-01-13', pronto: function () { return !!encaixe(13, 0, 'Motorista de Resgate')(); } });

  // ---------- 5 ----------
  R.cap('Reflexo: escalar');
  var jaAparece = 'Com a CNH nova, ele já aparece para a vaga.';
  R.toca(encaixe(13, 0, 'Motorista de Resgate'), { texto: jaAparece, rola: poe(dia(13), 70), espera: function () { return !!militar('PAIVA')(); } });
  R.diz(jaAparece, { dur: 3.8, foco: militar('PAIVA'), margem: 6, perto: 1.25, camera: janela });
  R.toca(militar('PAIVA'), { perto: 1.25, camera: janela, espera: function () { var p = placa(13, 0, 'Sd PAIVA')(); return semJanela() && !!p && p.getAttribute('aria-label').indexOf('Motorista') >= 0; } });
  R.diz('No acúmulo e na troca, a CNH da vaga é conferida de novo.', { dur: 4.6, foco: placa(13, 0, 'Sd PAIVA'), margem: 6 });

  // ---------- 6 ----------
  R.cap('Reflexo: funções padrão e pré-escala');
  var some = 'Com a CNH C na ficha, o aviso some sozinho nas funções padrão.';
  R.toca(doAlto('Funções padrão'), { texto: some, rola: topo, espera: function () { return !!equipe('Alfa')(); } });
  R.toca(equipe('Alfa'), { faz: abre, espera: function () { return !!funcaoDe('Sd PAIVA')(); } });
  R.diz(some, { dur: 4.4, foco: linhaDoPadrao('Sd PAIVA'), margem: 5 });
  R.toca(fechar, { espera: semJanela });
  var jaPoe = 'E a pré-escala já o põe como Motorista do Resgate.';
  R.toca(q('button[aria-label="Próximo mês"]'), { texto: jaPoe, dur: 1.6, espera: function () { return !!dia(1, '02')(); } });
  R.toca(doAlto('Gerar pré-escala'), { espera: function () { return !!naJanelaP('Na função padrão:')() && !!naJanelaP('a reserva Sd DANTAS')(); } });
  R.diz(jaPoe, { dur: 4, foco: naJanelaP('Na função padrão:'), margem: 8, perto: 1.25, camera: janela });
  R.diz('O aviso da reserva continua: o Sd DANTAS segue sem a D.', { dur: 4.2, foco: naJanelaP('a reserva Sd DANTAS'), margem: 8, perto: 1.25, camera: janela });
  R.toca(naJanela('Cancelar'), { perto: 1.25, camera: janela, espera: semJanela });
  R.toca(q('button[aria-label="Mês anterior"]'), { dur: 1.6, espera: function () { return !!dia(13)(); } });

  // ---------- 7 ----------
  R.cap('Reflexo: a Grade');
  var daMarca = 'Na Grade, a marca mostra a CNH mais alta: o carro de passeio é a B; o carro de bombeiros, a C, D ou E.';
  R.toca(menu('/grade'), { texto: daMarca, espera: function () { return !!marca('Sd PAIVA')(); } });
  R.passa(marca('Sd PAIVA'), { texto: daMarca, dur: 6, rola: sobe, dica: dicaDaMarca('Sd PAIVA'), perto: 1.6, camera: nome('Sd PAIVA') });
  var doResumo = 'No resumo do dia, a lista dos motoristas. No painel do dia, a CNH do militar.';
  R.toca(doDia, { texto: doResumo, espera: function () { return !!motoristas(); } });
  R.diz(doResumo, { dur: 4.4, foco: motoristas, margem: 6 });
  R.toca(doDia, { dur: 1.5, espera: function () { return !motoristas(); } });
  R.toca(quad('Sd PAIVA', 13, 'A'), { espera: painelDe('PAIVA') });
  R.diz(doResumo, { dur: 4, foco: noPainelP('CNH C'), margem: 7 });
  R.toca(fecharOPainel, { espera: function () { return !painel(); } });

  // ---------- 8 ----------
  R.cap('Reflexo: Motoristas do dia');
  var dosMotoristas = 'No Efetivo do dia, a lista Motoristas do dia mostra, de relance, quem pode dirigir e onde está. Ela também sai no PDF.';
  R.toca(menu('/'), { texto: 'Na Visualização de escalas, abra o Efetivo do dia.', rola: topo, espera: function () { return !!modulo('Visualização de escalas')(); } });
  R.toca(modulo('Visualização de escalas'), { espera: function () { return !!menu('/efetivo-da-corporacao')(); } });
  R.toca(menu('/efetivo-da-corporacao'), { espera: function () { return !!R.q('main button[aria-label="Dia seguinte"]'); } });
  R.toca(q('main button[aria-label="Dia seguinte"]'), { texto: dosMotoristas, espera: function () { return R.W().location.search.indexOf('2027-01-13') >= 0 && !!linhaDoMotorista('PAIVA')(); } });
  R.diz(dosMotoristas, { dur: 6.4, rola: poe(doEfetivo, 110), foco: doEfetivo, margem: 5 });
  R.diz(dosMotoristas, { dur: 3.6, foco: linhaDoMotorista('PAIVA'), margem: 4 });

  // ---------- 9 ----------
  R.cap('Reflexo: procurar no Pecúlio');
  var daPesquisa = 'Para achar motoristas, pesquise pela categoria. Quem tem uma categoria que habilita a escolhida também entra: D e E habilitam C.';
  R.toca(menu('/'), { texto: 'No Pecúlio Digital, abra o Pecúlio Geral.', rola: topo, espera: function () { return !!modulo('Pecúlio Digital')(); } });
  R.toca(modulo('Pecúlio Digital'), { espera: function () { return !!menu('/peculio/pesquisar')(); } });
  R.toca(menu('/peculio/pesquisar'), { espera: function () { return !!criterios(); } });
  R.toca(criterios, { texto: daPesquisa, espera: function () { return !!abaDosFiltros(); } });
  R.toca(abaDosFiltros, { faz: aperta, espera: function () { return !!cnhC(); } });
  R.toca(cnhC, { espera: function () { var c = cnhC(); return !!c && c.checked; } });
  R.escolhe(doQuadro, 'Sim', { espera: function () { var s = doQuadro(); return !!s && s.options[s.selectedIndex].textContent === 'Sim'; } });
  R.diz(daPesquisa, { dur: 5, foco: filtroDaCnh, margem: 7 });
  R.toca(botao('Buscar'), { espera: function () { return !!achado('PAIVA')() && !!achado('VIEIRA')(); } });
  R.diz(daPesquisa, { dur: 5.6, foco: varios(achado('PAIVA'), achado('VIEIRA')), margem: 4 });

  // ---------- 10 ----------
  R.cap('Resumindo');
  R.diz('Resumindo: a CNH vai de A a E, pela hierarquia do Código de Trânsito (a A é separada), e só vale para a escala no quadro de motoristas.', { dur: 9 });
  R.diz('A seção atualiza na ficha, em Habilitações, e o militar pede na Minha ficha. A vaga diz a CNH que pede, e o Escolher militar só mostra quem pode.', { dur: 9.5 });
  R.diz('O aviso de CNH aparece nas funções padrão e na pré-escala. A Grade traz a marca e a lista dos motoristas; a Visualização, os Motoristas do dia; o Pecúlio, a pesquisa por categoria.', { dur: 11 });
};
