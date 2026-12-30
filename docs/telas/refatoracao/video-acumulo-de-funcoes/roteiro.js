// O roteiro do vídeo "O acúmulo de funções", passo a passo. Parte do roteiro da UNIVERSIDADE (29/12/2026), com as falas que ela ajustou à tela de verdade; a lista dos desvios está em roteiro.md.
// Cenário (api/semente-acumulo-de-funcoes.ts): 1ª SB, escala Ordinário, janeiro de 2027 em prévia e fevereiro em rascunho, relógio em 12/01/2027. Só o escalante (2º Sgt FONSECA) aparece.
// A Alfa tem seis militares para sete vagas e tira a quarta, 13/01: falta o segundo socorrista do Resgate. De noite o Sd DANTAS (combatente do Incêndio) já acumula a vaga; a do dia ele acumula no vídeo.
window.montaRoteiro = function (R) {
  var cl = function (x) { return Math.max(0, Math.min(1, x)); };
  var suav = function (x) { x = cl(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var q = function (s) { return function () { return R.q(s); }; };
  var varios = function () { var fs = arguments; return function () { return Array.prototype.map.call(fs, function (f) { return f(); }); }; };
  var botao = function (txt, dentro) { return function () { var base = dentro ? dentro() : R.D(); if (!base) return null; return Array.from(base.querySelectorAll('button')).filter(function (b) { return b.textContent.trim() === txt && b.getClientRects().length; })[0] || null; }; };
  var aperta = function (e) { e.dispatchEvent(new (R.W().MouseEvent)('mousedown', { bubbles: true, cancelable: true, button: 0, view: R.W() })); e.focus(); e.click(); };
  var semDica = { dica: function () { return ''; }, _semDica: 1 };
  var poe = function (alvo, y) { return function () { var e = alvo(); if (!e) return null; return Math.max(0, Math.round(R.W().scrollY + e.getBoundingClientRect().top - (y == null ? 72 : y))); }; };
  var topo = function () { return 0; };
  var menu = function (rota) { return function () { return R.q('nav a[href="' + rota + '"]') || R.q('nav a[href^="' + rota + '"]'); }; };

  // ---------- a Escala do mês ----------
  var doAlto = function (txt) { return function () { return R.qq('main button').filter(function (b) { return b.textContent.trim() === txt && b.getClientRects().length; })[0] || null; }; };
  var dia = function (n, mes) { return q('#dia-2027-' + (mes || '01') + '-' + (n < 10 ? '0' : '') + n); };
  var faixa = function (n, k) { return function () { var d = dia(n)(); if (!d) return null; return Array.from(d.querySelectorAll('[data-faixa]')).filter(function (f) { var c = f.querySelector('[data-cabecalho-do-turno]'); return !!c && c.textContent.indexOf(k ? '20h às 8h' : '8h às 20h') >= 0; })[0] || null; }; };
  var cartao = function (n, k, nome) { return function () { var f = faixa(n, k)(); return f ? Array.from(f.querySelectorAll('[data-cartao]')).filter(function (c) { return c.querySelector('h4').textContent.trim() === nome; })[0] || null : null; }; };
  var encaixe = function (n, k, vaga) { return function () { var f = faixa(n, k)(); return f ? f.querySelector('button[data-encaixe][aria-label="Escolher militar para ' + vaga + '"]') : null; }; };
  var selos = function (n, k) { return function () { var f = faixa(n, k)(); return f ? Array.from(f.querySelectorAll('[data-selo-acumulo]')) : []; }; };
  var comSelo = function (n, k) { return function () { var l = selos(n, k)(); return l.length ? l.map(function (e) { return e.closest('[data-alvo]') || e; }) : null; }; };
  var parada = function (n, k, nome) { return function () { var c = cartao(n, k, nome)(); return c ? c.querySelector('[data-parada]') : null; }; };
  var tituloDa = function (alvo) { return function () { var e = alvo(); if (!e) return ''; var t = e.getAttribute('title') ? e : e.querySelector('[title]') || e.closest('[title]'); return t ? t.getAttribute('title') : ''; }; };
  // as janelas
  var janela = function () { var l = R.qq('[role="dialog"],[role="alertdialog"]'); return l[l.length - 1] || null; };
  var janelaDe = function (titulo) { return function () { var j = janela(); return j && j.textContent.indexOf(titulo) >= 0 ? j : null; }; };
  var naJanela = function (txt) { return botao(txt, janela); };
  var naJanelaP = function (txt) { return function () { var j = janela(); return j ? R.com(txt, 'p', j) : null; }; };
  var semJanela = function () { return !janela(); };
  var fechar = function () { var j = janela(); return j ? j.querySelector('button[data-slot$="close"]') || j.querySelector('button[aria-label="Fechar"]') || botao('Fechar', janela)() : null; };
  var aba = function (txt) { return function () { var j = janela(); return j ? Array.from(j.querySelectorAll('[role="tab"]')).filter(function (b) { return b.textContent.trim().indexOf(txt) === 0; })[0] || null : null; }; };
  var abaLigada = function (txt) { return function () { var a = aba(txt)(); return !!a && a.getAttribute('aria-selected') === 'true'; }; };
  var lista = function () { var j = janela(); if (!j) return null; var l = j.querySelectorAll('[role="tabpanel"]:not([hidden])'); return l[l.length - 1] || null; };
  var militar = function (nome) { return function () { var l = lista(); return l ? Array.from(l.querySelectorAll('button')).filter(function (b) { return b.textContent.indexOf(nome) >= 0; })[0] || null : null; }; };
  // as funções padrão
  var campo = function (rotulo) { return function () { return R.q('select[aria-label="' + rotulo + '"]'); }; };
  var equipe = function (nome) { return function () { var j = janela(); return j ? Array.from(j.querySelectorAll('h4 button[aria-expanded]')).filter(function (b) { return b.textContent.trim().indexOf(nome) === 0; })[0] || null : null; }; };
  var botaoMais = q('button[aria-label="Acumular outra função para Sd DANTAS"]');

  // ---------- a Grade geral ----------
  var grade = q('[data-grade]'), caixa = q('[data-rolagem="grade"]');
  var cel = function (quem, n) { return function () { return R.q('[aria-label^="' + quem + ', dia ' + n + ':"]'); }; };
  var quad = function (quem, n, letra) { return function () { var c = cel(quem, n)(); return c ? Array.from(c.querySelectorAll('[data-bloco]')).filter(function (e) { return e.firstChild && String(e.firstChild.nodeValue || '').trim() === letra; })[0] || c : null; }; };
  var linha = function (quem) { return function () { var c = cel(quem, 1)(); return c ? c.closest('tr') : null; }; };
  var nome = function (quem) { return function () { var l = linha(quem)(); return l ? l.querySelector('th') : null; }; };
  var sobe = function () {
    var g = grade(); if (!g) return null;
    var cab = R.qq('header').filter(function (h) { return /sticky|fixed/.test(R.W().getComputedStyle(h).position); })[0], alto = cab ? cab.getBoundingClientRect().bottom : 0;
    return Math.max(0, Math.round(R.W().scrollY + g.getBoundingClientRect().top - alto - 6));
  };
  var praOLado = function (n) { return function () { var c = caixa(); if (!c) return null; var a = c.querySelector('thead th:nth-child(2)'), b = c.querySelector('thead th:nth-child(3)'); return [c, (n - 1) * (b.getBoundingClientRect().left - a.getBoundingClientRect().left)]; }; };
  var painel = q('aside[aria-label^="Dia de "]');
  var painelDe = function (quem) { return function () { var p = painel(); return !!p && p.getAttribute('aria-label').indexOf(quem) >= 0; }; };
  var noPainelP = function (txt) { return function () { var p = painel(); return p ? R.com(txt, 'p,div,span', p) : null; }; };
  var doServico = function (s, txt) { return function () { var p = painel(), li = p ? p.querySelector('li[aria-label^="' + s + ',"]') : null; return li ? botao(txt, function () { return li; })() : null; }; };
  var itemDoPainel = function (s) { return function () { var p = painel(); return p ? p.querySelector('li[aria-label^="' + s + ',"]') : null; }; };
  var fecharOPainel = function () { var p = painel(); return p ? p.querySelector('button[aria-label^="Fechar"]') : null; };
  var permutas = q('[data-botao-permutas]'), registrar = q('[data-registrar-permuta]');
  var escolha = q('section[aria-label="Escolha na grade"]');
  var naEscolha = function (txt) { return function () { var f = escolha(); return !!f && f.textContent.indexOf(txt) >= 0; }; };
  var servico = function (s, quem, n) { return function () { return R.q('button[aria-label^="' + s + ', ' + quem + ', dia ' + n + ':"]'); }; };

  // ---------- o Efetivo do dia ----------
  var data = q('button[title="Abrir o calendário (Espaço)"]');
  var eDia = function (txt) { return function () { var b = data(); return !!b && b.textContent.indexOf(txt) >= 0 && !!R.q('[data-cartao]'); }; };
  var seta = function (rotulo) { return q('button[aria-label="' + rotulo + '"]'); };
  var doEfetivo = function (n) { return q('[data-cartao][aria-label="' + n + '"]'); };
  var trecho = function (n, quem) { return function () { var c = doEfetivo(n)(); return c ? Array.from(c.querySelectorAll('[data-parada] button')).filter(function (b) { return (b.getAttribute('aria-label') || b.textContent).indexOf(quem) >= 0; })[0] || null : null; }; };
  var ativada = function (n) { return function () { var c = doEfetivo(n)(), h = c ? c.querySelector('header') : null; return h ? R.com('ativada', 'span', h) : null; }; };

  // ---------- o Painel do mês e os Modelos de guarnição ----------
  var coluna = function (d) { return function () { return R.qq('button.pm-col')[d - 1] || null; }; };
  var detalhe = q('.pm-painel');
  var daLista = function (txt) { return function () { return R.qq('main a[href^="/guarnicoes/"]').filter(function (a) { return a.textContent.indexOf(txt) >= 0; })[0] || null; }; };
  var noEse = function () { return R.qq('h3').filter(function (h) { return h.textContent.trim().indexOf('No ESE') === 0; })[0] || null; };
  var normal = q('[role="group"][aria-label="No ESE, normal"]');
  var maisCombinacao = function () { var g = normal(); return g ? Array.from(g.querySelectorAll('button')).filter(function (b) { return b.textContent.indexOf('Combinação') >= 0 && b.textContent.indexOf('Gravar') < 0; })[0] || null : null; };
  var principal = q('#ese-normal-nova-principal'), daEse = q('#ese-normal-nova-ese');
  var formulario = function () { var p = principal(); return p ? p.closest('fieldset') || p.parentElement.parentElement.parentElement : null; };
  var caixaDe = function (txt) { return function () { var f = formulario(); if (!f) return null; var l = Array.from(f.querySelectorAll('label')).filter(function (x) { return x.textContent.trim() === txt && x.querySelector('input[type="checkbox"]'); })[0]; return l ? l.querySelector('input') : null; }; };
  var combinacao = function () { return R.q('[aria-label^="Função (ESE) de Combatente + Socorrista"]'); };

  // ---------- 1 ----------
  R.cap('O que é');
  R.diz('Faltou gente para uma vaga? Um militar que já está no turno pode acumular a outra função.', { rola: poe(dia(13), 70), foco: encaixe(13, 0, 'Socorrista de Resgate'), margem: 6 });
  R.diz('Acumular é pôr numa vaga vazia um militar que já está escalado no mesmo turno da mesma escala, até em outra guarnição.', { quadro: true, semMouse: true, dur: 9.5 });
  R.diz('Os requisitos da vaga continuam valendo: a CNH é conferida de novo.', { quadro: true, semMouse: true });
  R.diz('O acúmulo é por turno: quem tira 24 h acumula a vaga do dia e a da noite, cada uma no seu turno.', { quadro: true, semMouse: true });

  // ---------- 2 ----------
  R.cap('Na Escala do mês');
  var daAba = 'Na Escala do mês, a aba Acumulando mostra quem já está no turno e pode ocupar esta vaga também.';
  R.diz(daAba, { curto: true, foco: encaixe(13, 0, 'Socorrista de Resgate'), margem: 6 });
  R.toca(encaixe(13, 0, 'Socorrista de Resgate'), { espera: function () { return !!aba('Acumulando')(); } });
  R.toca(aba('Acumulando'), { faz: aperta, perto: 1.2, camera: janela, espera: function () { return abaLigada('Acumulando')() && !!militar('DANTAS')(); } });
  R.diz(daAba, { dur: 4.6, foco: lista, margem: 4, perto: 1.2, camera: janela });
  R.toca(militar('DANTAS'), { perto: 1.2, camera: janela, espera: function () { return semJanela() && selos(13, 0)().length >= 2; } });
  R.diz('A placa ganha o selo cinza com a outra vaga dele, e a vaga conta como preenchida.', { foco: comSelo(13, 0), margem: 6 });
  R.passa(parada(13, 0, 'Resgate'), { texto: 'Quem acumula não é arrastado: a dica diz “Tire o acúmulo antes de mudar de função.”', dur: 6, dica: tituloDa(parada(13, 0, 'Resgate')) });

  // ---------- 3 ----------
  R.cap('Nas Funções padrão');
  var doPadrao = 'Para o acúmulo se repetir, ponha nas funções padrão: o “Acumular outra função”. São até 3 por militar, e as funções padrão são de cada mês.';
  R.toca(q('button[aria-label="Próximo mês"]'), { texto: doPadrao, rola: topo, espera: function () { return !!dia(1, '02')(); } });
  R.toca(doAlto('Funções padrão'), { espera: function () { return !!equipe('Alfa')(); } });
  R.toca(equipe('Alfa'), { faz: function (e) { if (e.getAttribute('aria-expanded') !== 'true') e.click(); }, espera: function () { return !!botaoMais(); } });
  R.toca(botaoMais, { espera: function () { return !!campo('Guarnição do acúmulo 1 de Sd DANTAS')(); } });
  R.escolhe(campo('Guarnição do acúmulo 1 de Sd DANTAS'), 'Resgate (AR)', { espera: function () { var c = campo('Função do acúmulo 1 de Sd DANTAS')(); return !!c && Array.from(c.options).some(function (o) { return o.textContent === 'Socorrista'; }); } });
  R.escolhe(campo('Função do acúmulo 1 de Sd DANTAS'), 'Socorrista', { espera: function () { return !!naJanelaP('mudança sem salvar')() || !!R.com('sem salvar', 'p,span', janela()); } });
  R.diz(doPadrao, { dur: 4.8, foco: function () { var c = campo('Função do acúmulo 1 de Sd DANTAS')(); return c ? [campo('Guarnição do acúmulo 1 de Sd DANTAS')(), c] : null; }, margem: 8 });
  R.diz('A tela lembra: com acúmulo, a permuta e a troca pedem que o acúmulo saia antes.', { foco: naJanelaP('Com acúmulo, a permuta e a troca'), margem: 6 });
  R.toca(naJanela('Salvar padrões'), { espera: semJanela });
  var daPre = 'A pré-escala aplica os acúmulos das funções padrão, um por turno em cada dia da equipe. O que não couber, ela diz por quê.';
  R.toca(doAlto('Gerar pré-escala'), { texto: daPre, espera: function () { return !!naJanelaP('acúmulos das funções padrão')(); } });
  R.diz(daPre, { dur: 6, foco: naJanelaP('acúmulos das funções padrão'), margem: 8, perto: 1.3, camera: janela });
  R.toca(naJanela('Gravar pré-escala'), { perto: 1.3, camera: janela, espera: function () { return semJanela() && !!R.com('Pré-escala gravada', 'p'); } });
  R.diz(daPre, { dur: 3.6, foco: function () { return R.com('Pré-escala gravada', 'p'); }, margem: 8 });
  R.toca(q('button[aria-label="Mês anterior"]'), { dur: 1.6, espera: function () { return !!dia(13)(); } });

  // ---------- 4 ----------
  R.cap('Na Grade: Trocar');
  var doTrocar = 'Na Grade, o Trocar também mostra quem pode acumular a vaga.';
  R.toca(menu('/grade'), { texto: doTrocar, espera: function () { return !!cel('Sd CUNHA', 13)(); } });
  R.toca(quad('Sd CUNHA', 13, 'A'), { rola: sobe, rolaX: praOLado(6), espera: painelDe('CUNHA') });
  R.toca(doServico('Pronto A', 'Trocar'), { espera: function () { return !!aba('Acumulando')(); } });
  R.toca(aba('Acumulando'), { faz: aperta, perto: 1.2, camera: janela, espera: function () { return abaLigada('Acumulando')() && !!militar('MOURA')(); } });
  R.toca(militar('MOURA'), { perto: 1.2, camera: janela, espera: function () { return !!naJanelaP('que acumula esta vaga com')(); } });
  R.diz(doTrocar, { dur: 5, foco: naJanelaP('que acumula esta vaga com'), margem: 8, perto: 1.2, camera: janela });
  R.toca(naJanela('Voltar'), { perto: 1.2, camera: janela, espera: function () { return !naJanelaP('que acumula esta vaga com')(); } });
  R.toca(fechar, { espera: semJanela });
  var doPainel = 'O painel do dia mostra o que ele acumula. E, para quem acumula, o Permutar nem aparece.';
  R.toca(quad('Sd DANTAS', 13, 'A'), { texto: doPainel, espera: painelDe('DANTAS') });
  R.diz(doPainel, { dur: 5.4, foco: itemDoPainel('Pronto A'), margem: 5 });

  // ---------- 5 ----------
  R.cap('Horas e serviço contam uma vez');
  var dasHoras = 'As horas e o serviço contam uma vez só: o militar continua num turno, ocupando duas funções.';
  R.toca(fecharOPainel, { texto: dasHoras, espera: function () { return !painel(); } });
  R.diz(dasHoras, { dur: 4.6, foco: cel('Sd DANTAS', 13), margem: 5, perto: 1.5, camera: linha('Sd DANTAS') });
  R.toca(menu('/painel-do-mes'), { espera: function () { return !!coluna(13)(); } });
  R.toca(coluna(13), { rola: function () { return 84; }, espera: function () { var p = detalhe(); return !!p && p.textContent.indexOf('13 de janeiro') >= 0; } });
  R.diz(dasHoras, { dur: 4.8, foco: detalhe, margem: 4, perto: 1.4, camera: detalhe });

  // ---------- 6 ----------
  R.cap('No Efetivo do dia');
  var doEfetivoTxt = 'No Efetivo do dia, o acúmulo aparece na linha do tempo.';
  R.toca(menu('/efetivo-por-dia'), { texto: doEfetivoTxt, espera: function () { return !!data() && !!R.q('[data-cartao]'); } });
  R.calendario(data, '2027-01-13', { espera: function () { return eDia('13/01/2027')() && !!trecho('Resgate', 'DANTAS')(); } });
  R.diz(doEfetivoTxt, { dur: 3.8, rola: poe(doEfetivo('Resgate'), 110), foco: trecho('Resgate', 'DANTAS'), margem: 6 });
  var doTirar = 'Tirar acúmulo libera só esta vaga: ele continua na dele.';
  R.toca(trecho('Resgate', 'DANTAS'), { texto: doTirar, espera: function () { return !!janelaDe('Tirar acúmulo')(); } });
  R.diz(doTirar, { dur: 4.4, foco: janelaDe('Tirar acúmulo'), margem: 2, perto: 1.35 });
  R.toca(fechar, { perto: 1.35, camera: janela, espera: semJanela });
  R.diz('E a vaga acumulada conta para a guarnição ficar ativada.', { foco: ativada('Resgate'), margem: 7 });

  // ---------- 7 ----------
  R.cap('Remover leva os acúmulos');
  var doRemover = 'Tirou o militar da vaga dele? Os acúmulos saem junto, e a tela diz quais: “Sai também de: …”.';
  R.toca(trecho('Incêndio', 'DANTAS'), { texto: doRemover, rola: poe(doEfetivo('Incêndio'), 110), espera: function () { return !!naJanelaP('Sai também de')(); } });
  R.diz(doRemover, { dur: 5.6, foco: naJanelaP('Sai também de'), margem: 7, perto: 1.35, camera: janela });
  R.toca(fechar, { perto: 1.35, camera: janela, espera: semJanela });
  R.diz('Desativar uma guarnição no Efetivo do dia: se ele acumulava em outra, o acúmulo vira a vaga dele.', { dur: 6.5 });

  // ---------- 8 ----------
  R.cap('Permuta e troca');
  var daPermuta = 'Quem está acumulando não entra em permuta nem em troca antes de o acúmulo sair.';
  R.toca(menu('/grade'), { texto: daPermuta, espera: function () { return !!cel('Sd CUNHA', 13)() && !!permutas(); } });
  R.toca(permutas, { rola: topo, espera: function () { return !!registrar(); } });
  R.toca(registrar, { espera: naEscolha('Clique no serviço que sai.') });
  R.toca(servico('Pronto A', 'Sd CUNHA', 13), { rola: sobe, rolaX: praOLado(6), espera: naEscolha('Agora o serviço do colega.') });
  R.passa(servico('Pronto A', 'Sd DANTAS', 13), { texto: daPermuta, dur: 5 });
  R.diz('A tela avisa de três jeitos: “Tem acúmulo.”, “Tire o acúmulo antes de mudar de função.” e “Com acúmulo, a permuta e a troca pedem que o acúmulo saia antes.”', { dur: 8.5 });
  // o primeiro Cancelar volta ao passo "Clique no serviço que sai."; o segundo fecha o registro
  R.toca(botao('Cancelar', escolha), { dur: 1.5, espera: naEscolha('Clique no serviço que sai.') });
  R.toca(botao('Cancelar', escolha), { dur: 1.5, espera: function () { return !escolha(); } });

  // ---------- 9 ----------
  R.cap('No ESE');
  var doEse = 'No ESE, quem acumula vai com a função da combinação. Ela fica na guarnição da função principal: em Quando acumula, cadastre a principal, as acumuladas e a função do ESE.';
  R.toca(menu('/guarnicoes'), { texto: doEse, espera: function () { return !!daLista('Incêndio')(); } });
  R.toca(daLista('Incêndio'), { espera: function () { return !!maisCombinacao(); } });
  R.toca(maisCombinacao, { rola: poe(noEse, 70), espera: function () { return !!principal(); } });
  R.escolhe(principal, 'Combatente', { rola: poe(principal, 150), espera: function () { var p = principal(); return !!p && p.options[p.selectedIndex].textContent === 'Combatente'; } });
  R.toca(caixaDe('Socorrista'), { espera: function () { var c = caixaDe('Socorrista')(); return !!c && c.checked; } });
  R.escolhe(daEse, 'COMBATENTE', { espera: function () { var p = daEse(); return !!p && p.options[p.selectedIndex].textContent === 'COMBATENTE'; } });
  R.diz(doEse, { dur: 4.4, foco: formulario, margem: 5 });
  R.toca(botao('Gravar combinação', formulario), { espera: function () { return !!combinacao(); } });
  R.diz('Se uma guarnição só tem militares que acumulam outra guarnição inteira, a exportação usa o bloco acumulado, e a guarnição absorvida não vai ao ESE.', { dur: 8.5, foco: function () { var c = combinacao(); return c ? c.closest('label') || c.parentElement : null; }, margem: 6 });

  // ---------- 10 ----------
  R.cap('Resumindo');
  R.diz('Resumindo: o acúmulo é por turno. Na Escala do mês, a aba Acumulando; nas Funções padrão, até 3 por militar, em cada mês; na Grade, o Trocar.', { dur: 9 });
  R.diz('A vaga conta como preenchida, e as horas contam uma vez. Remover o militar da vaga dele leva os acúmulos junto.', { dur: 7.5 });
  R.diz('Permuta e troca pedem tirar o acúmulo antes. No ESE, a combinação fica na guarnição da função principal.', { dur: 7.5 });
};
