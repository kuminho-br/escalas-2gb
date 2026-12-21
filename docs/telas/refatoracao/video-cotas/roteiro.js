// O roteiro do vídeo 2.6 (Cotas), cena por cena. As legendas são a fala do roteiro da UNIVERSIDADE (21/12/2026); os toques acontecem no site de verdade.
window.montaRoteiro = function (r) {
  'use strict';
  var q = r.q, qq = r.qq, cap = r.cap, diz = r.diz, toca = r.toca, digita = r.digita, escolhe = r.escolhe, pausa = r.pausa;
  var vis = r.visivel;
  // ---------- os lugares ----------
  var dlg = function () { return qq('[role="dialog"],[role="alertdialog"]').filter(vis).pop() || null; };
  var onde = function () { return dlg() || r.D(); };
  /** O botão ou link à vista com este texto (dentro da janela aberta, se houver). */
  var bt = function (texto, sel) { return function () { return Array.from(onde().querySelectorAll(sel || 'button,a')).filter(function (e) { return e.textContent.trim() === texto && vis(e); })[0] || null; }; };
  var btC = function (comeco, sel) { return function () { return Array.from(onde().querySelectorAll(sel || 'button,a,label')).filter(function (e) { return e.textContent.trim().indexOf(comeco) === 0 && vis(e); })[0] || null; }; };
  var rot = function (l) { return function () { return qq('[aria-label="' + l + '"]').filter(vis)[0] || null; }; };
  var rotC = function (l) { return function () { return qq('[aria-label^="' + l + '"]').filter(vis)[0] || null; }; };
  var id = function (i) { return function () { return q('#' + i); }; };
  var carta = function (n) { return function () { return q('[data-carta="' + n + '"] a') || q('[data-carta="' + n + '"]'); }; };
  var tabela = function () { return q('main .overflow-x-auto'); };
  var linha = function (servico) { return function () { return qq('main tbody tr').filter(function (l) { return l.textContent.indexOf(servico) >= 0; })[0] || null; }; };
  var celula = function (servico, n) { return function () { var l = linha(servico)(); return l ? l.children[n] : null; }; };
  var coluna = function (n) { return function () { return qq('main table').slice(0, 1).map(function (t) { return Array.from(t.querySelectorAll('tr')).map(function (l) { return l.children[n]; }); })[0] || []; }; };
  var temDlg = function () { return !!dlg(); }, semDlg = function () { return !dlg(); };
  var noCaminho = function (c) { return function () { return r.W().location.pathname === c; }; };
  /** O menor elemento à vista que contém o texto. */
  var comTexto = function (txt, sel) { return function () { return Array.from(onde().querySelectorAll(sel || 'p,span,div,h2,h3,label,li')).filter(function (e) { return vis(e) && e.textContent.indexOf(txt) >= 0; }).sort(function (a, b) { return a.textContent.length - b.textContent.length; })[0] || null; }; };
  var noMes = function (nome) { return function () { var m = q('main'); return !!m && m.textContent.indexOf(nome + ' de 202') >= 0; }; };
  var paraOLado = function (x) { return function () { return [tabela(), x === 'fim' ? 9999 : x]; }; };
  /** Ir a uma tela pelo menu do celular. */
  function menu(nome, caminho) {
    toca(rot('Abrir menu'), { espera: function () { return !!bt(nome, 'a')(); }, texto: '' });
    toca(bt(nome, 'a'), { espera: noCaminho(caminho), texto: '' });
    pausa(.9, { texto: '' });
  }

  // ===== 1. Abertura =====
  cap('Abertura');
  diz('Neste vídeo você vai ver como cadastrar e acompanhar as cotas da unidade,');
  diz('distribuir uma cota pelos dias do mês, levar as cotas de um mês para o outro', { foco: carta('escalas') });
  diz('e exportar a planilha que serve ao pagamento do PJES e das diárias.', { foco: carta('escalas') });

  // ===== 2. O que é uma cota =====
  cap('O que é uma cota');
  toca(carta('escalas'), { espera: function () { return r.W().location.pathname !== '/'; }, texto: 'As cotas ficam na Confecção de escalas, no menu, em Cotas.' });
  pausa(.8);
  toca(rot('Abrir menu'), { espera: function () { return !!bt('Cotas', 'a')(); } });
  toca(bt('Cotas', 'a'), { espera: function () { return !!linha('PE Seguro')(); } });
  pausa(.8);
  diz('A cota é a quantidade de serviços de PJES ou de diária que a unidade recebe no mês, para cada serviço.', { foco: tabela });
  diz('A prioridade diz qual cota é preenchida primeiro: a de prioridade 1 vem antes da 2, e assim por diante.', { foco: coluna(0) });

  // ===== 3. Ler a tela =====
  cap('Ler a tela');
  diz('No alto, você escolhe o mês. A tela abre no último mês que você viu.', { foco: function () { var c = q('#cotas-mes'); return c ? (c.closest('.grid') || c) : null; } });
  diz('O destino é a unidade que recebe as cotas.', { foco: comTexto('Destino:') });
  diz('Cada linha é uma cota. Em Distribuídas, a barra mostra quantos serviços já foram escalados.', { rolaX: paraOLado(205), foco: coluna(2) });
  diz('Na Defensoria, por exemplo, foram 26 de 26.', { foco: celula('Defensoria', 2) });
  diz('No PE Seguro, 165 de 166: falta um.', { foco: celula('PE Seguro', 2) });
  diz('Na coluna Dias, aparece “Só o total” quando a cota não tem dias definidos.', { rolaX: paraOLado('fim'), foco: celula('JES', 3) });
  diz('Quando tem, aparece quantos dias têm meta: a Defensoria tem 13.', { foco: celula('Defensoria', 3) });

  // ===== 4. Adicionar, editar e remover =====
  cap('Adicionar, editar e remover');
  diz('Para cadastrar, use Adicionar cota.', { curto: true, rolaX: paraOLado(0), foco: bt('Adicionar cota') });
  toca(bt('Adicionar cota'), { espera: temDlg });
  diz('Escolha o serviço, informe a quantidade e a prioridade.', { curto: true });
  escolhe(id('ct-servico'), 'Operação Verão');
  digita(id('ct-quantidade'), '40');
  diz('O sistema já sugere a próxima prioridade livre.', { foco: id('ct-prioridade') });
  diz('Esta opção vamos ver daqui a pouco, quando falarmos da passagem de um mês para o outro.', { foco: function () { var c = q('[aria-describedby="ct-acumula-apoio"]'); return c ? [c.closest('label'), q('#ct-acumula-apoio')] : null; } });
  diz('Só aparecem na lista os serviços do tipo PJES ou diária.', { foco: id('ct-servico') });
  diz('Se o serviço não estiver lá, ele precisa ser cadastrado primeiro, na tela de Turnos.', { foco: id('ct-servico') });
  toca(bt('Salvar'), { espera: function () { return !dlg() && !!linha('Operação Verão')(); }, texto: '' });
  pausa(1.0, { texto: '' });
  diz('Para mudar uma cota, use o lápis.', { curto: true, rolaX: paraOLado('fim'), foco: rot('Editar cota de Operação Verão') });
  toca(rot('Editar cota de Operação Verão'), { espera: temDlg });
  digita(id('ct-quantidade'), '45');
  toca(bt('Salvar'), { espera: semDlg });
  pausa(.8);
  diz('Para apagar, a lixeira: o sistema pede confirmação antes de remover.', { curto: true, foco: rot('Remover cota de Operação Verão') });
  toca(rot('Remover cota de Operação Verão'), { espera: temDlg });
  pausa(1.6, { foco: dlg });
  toca(bt('Remover'), { espera: function () { return !dlg() && !linha('Operação Verão')(); } });
  pausa(1.2);

  // ===== 5. Os dias da cota =====
  cap('Os dias da cota');
  diz('Com os dias da cota, você diz quantos militares quer em cada dia: é a meta do dia.', { curto: true, foco: rot('Dias da cota de Defensoria') });
  toca(rot('Dias da cota de Defensoria'), { espera: temDlg });
  pausa(1.6);
  diz('O calendário já marca os fins de semana e os feriados da unidade.', { foco: function () { return [rotC('Dia 5,')(), rotC('Dia 27,')()]; } });
  diz('Clique num dia e ajuste a meta com o menos e o mais.', { curto: true });
  toca(rotC('Dia 30,'), { espera: function () { return !!rot('Diminuir meta do dia 30')(); } });
  toca(rot('Diminuir meta do dia 30'));
  toca(rot('Aumentar meta do dia 30'));
  diz('O máximo é opcional.', { foco: function () { var m = rot('Máximo do dia 30')(); return m ? (m.parentElement || m) : null; } });
  diz('Para tirar a meta de um dia, desça até zero.', { curto: true });
  toca(rot('Diminuir meta do dia 30'));
  toca(rot('Diminuir meta do dia 30'));
  pausa(1.0);
  diz('Se o mês passado teve uma distribuição parecida, copie os dias de lá.', { curto: true, foco: bt('Copiar do mês anterior') });
  toca(bt('Copiar do mês anterior'), { espera: function () { return !!rotC('Dia 29, terça-feira, meta')(); } });
  diz('Os dias que já têm meta neste mês ficam como estão.', { foco: comTexto('dia copiado') });
  diz('Aqui você acompanha a soma das metas.', { foco: comTexto('Metas:') });
  toca(rotC('Dia 29,'), { espera: function () { return !!rot('Aumentar meta do dia 29')(); }, texto: 'O mais para de funcionar quando a soma chega ao tamanho da cota.' });
  pausa(4.0, { foco: rot('Aumentar meta do dia 29') });
  diz('Nada é gravado até você clicar em Salvar.', { curto: true, foco: bt('Salvar') });
  toca(bt('Salvar'), { espera: semDlg });
  diz('Se fechar sem salvar, o sistema pergunta se você quer descartar as mudanças.');

  // ===== 6. A passagem pelos meses =====
  cap('A passagem pelos meses');
  diz('Na virada do mês, você não precisa cadastrar tudo de novo.', { curto: true, rolaX: paraOLado(0), foco: rot('Próximo mês') });
  toca(rot('Próximo mês'), { espera: function () { return !linha('JES')(); } });
  pausa(.8);
  diz('Copiar do mês anterior traz as cotas do mês passado, e o aviso diz quantas vieram.', { curto: true, foco: bt('Copiar do mês anterior') });
  toca(bt('Copiar do mês anterior'), { espera: function () { return !!linha('PE Seguro')(); } });
  pausa(2.6, { foco: comTexto('cotas copiadas') });
  diz('A cota de um serviço desativado fica de fora. Para copiá-la, reative o serviço na tela de Turnos.');
  diz('Com Acumula para o mês seguinte marcado, o que faltou escalar num mês passa para o seguinte.', { curto: true, rolaX: paraOLado('fim') });
  toca(rot('Editar cota de Bioma'), { espera: temDlg });
  pausa(3.2, { foco: function () { var c = q('[aria-describedby="ct-acumula-apoio"]'); return c ? [c.closest('label'), q('#ct-acumula-apoio')] : null; } });
  toca(rot('Fechar'), { espera: semDlg, alvo: function () { return Array.from(onde().querySelectorAll('button')).filter(function (b) { return b.textContent.trim() === 'Fechar'; })[0]; } });
  diz('Embaixo da barra, a tela mostra a conta, por exemplo “150 do mês + 1 de dezembro”.', { rolaX: paraOLado(205), foco: celula('Bioma', 2) });
  diz('A sobra também entra no limite das metas dos Dias da cota.', { foco: celula('Bioma', 2) });

  // de volta a dezembro, para as próximas cenas
  toca(rot('Mês anterior'), { espera: function () { var l = linha('JES')(); return !!l && l.textContent.indexOf('190 de 190') >= 0; }, texto: '' });
  pausa(.8, { texto: '' });

  // ===== 7. Importar e as unidades de baixo =====
  cap('Importar e as unidades de baixo');
  diz('As cotas também podem entrar por planilha, pelo botão Importar.', { foco: bt('Importar') });
  diz('Abaixo da tabela aparecem as cotas das unidades subordinadas, só para consulta.');
  diz('Para alterá-las, é preciso entrar na unidade.');
  diz('Se uma unidade de cima travar as cotas, a tela fica só para consulta, e um aviso no alto explica por quê.');

  // ===== 8. Onde as cotas aparecem =====
  cap('Onde as cotas aparecem');
  menu('Escala do mês', '/escala-do-mes');
  escolhe(id('em-escala'), 'CPRH', { espera: function () { return !!comTexto('CPRH: restam')(); }, texto: '' });
  diz('Na Escala do mês, a etiqueta colorida mostra quanto ainda resta da cota.', { foco: comTexto('CPRH: restam') });
  diz('Se passar do limite, ela avisa quantos serviços ficaram acima da cota.', { foco: comTexto('CPRH: restam') });
  escolhe(id('em-escala'), 'Defensoria', { espera: function () { return !!comTexto('Defensoria: restam')(); }, texto: '' });
  diz('Quando as metas já usam toda a cota, os dias sem meta ficam sem vaga, e a tela avisa quantos são.', { foco: function () { return [comTexto('Defensoria: restam')(), comTexto('dias sem meta')()]; } });
  menu('Efetivo do dia', '/efetivo-por-dia');
  diz('No Efetivo do dia, as mesmas etiquetas aparecem: você vê na hora quanto resta de cada cota.', { foco: function () { var e = comTexto('JES: restam')(); return e ? e.parentElement : null; } });
  menu('Painel do mês', '/painel-do-mes');
  toca(bt('Cotas', 'main button'), { espera: function () { return !!bt('Horas', 'main button')(); }, texto: 'No Painel do mês, o modo Cotas mostra o ritmo do mês, dia a dia.' });
  pausa(4.2);
  toca(rotC('Segunda-feira 21,'), { espera: function () { return !!bt('Cotas do mês')(); }, texto: 'O botão Cotas do mês traz você de volta a esta tela, já no mesmo mês.' });
  pausa(1.6, { foco: bt('Cotas do mês') });
  toca(bt('Cotas do mês'), { espera: function () { return !!linha('PE Seguro')(); } });
  pausa(1.6);

  // ===== 9. Exportar =====
  cap('Exportar');
  diz('A exportação gera uma planilha com os serviços prestados nas cotas do mês.', { curto: true, foco: bt('Exportar') });
  toca(bt('Exportar'), { espera: temDlg });
  diz('Ela é usada para montar os relatórios de pagamento do PJES e das diárias.');
  diz('Escolha como a planilha é organizada: uma linha por serviço prestado, uma linha por militar em cada cota ou uma linha por militar em cada dia.', { foco: function () { return [btC('Uma linha por serviço prestado', 'label')(), btC('Uma linha por militar em cada dia', 'label')()]; } });
  toca(btC('Uma linha por militar em cada cota', 'label'));
  diz('Marque as cotas que vão na planilha', { curto: true, foco: function () { return [btC('JES', 'label')(), btC('PE Seguro', 'label')()]; } });
  toca(btC('CPRH', 'label'));
  toca(btC('CPRH', 'label'));
  diz('e os campos que você quer, organizados em grupos: Militar, Serviço, Turno, Dia e Soma.', { foco: function () { return [btC('Militar (', 'button')(), btC('Soma (', 'button')()]; } });
  toca(btC('Militar (', 'button'), { espera: function () { return !!btC('LOTAÇÃO', 'label')(); } });
  toca(btC('LOTAÇÃO', 'label'));
  pausa(1.2);
  diz('O total de cotas e o número de serviços só saem na linha por militar em cada cota.', { foco: comTexto('O total de cotas') });
  diz('Os campos que você não vê na ficha do militar saem vazios. Quem só consulta também pode exportar.', { foco: comTexto('O total de cotas') });
  toca(bt('Baixar planilha'), { espera: semDlg, texto: '' });
  pausa(1.6, { texto: '' });

  // ===== 10. Fechamento =====
  cap('Resumo');
  diz('Resumindo: cadastre as cotas com a prioridade, distribua pelos dias quando precisar,');
  diz('copie de um mês para o outro e acompanhe o que resta na Escala do mês e no Efetivo do dia.');
  diz('No fim do mês, exporte a planilha do pagamento.');
};
