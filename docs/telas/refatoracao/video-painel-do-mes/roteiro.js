// O roteiro do vídeo "Painel do mês" (Confecção de escalas), passo a passo. Parte do roteiro da UNIVERSIDADE (29/12/2026), com as falas que ela ajustou à tela de verdade; a lista dos desvios está em roteiro.md.
// Cenário (api/semente-painel-do-mes.ts): 1ª SB, janeiro de 2027 já montado, relógio em 20/01/2027. O Ordinário (Pronto) está publicado, o Reforço do JES em prévia e o Bioma em rascunho.
// O dia mais cheio é a sexta, 15 (252 h); o mais vazio, o domingo, 24 (144 h). O painel só lê: nada muda no banco. Só o escalante (Cb DINIZ) aparece.
window.montaRoteiro = function (R) {
  var q = function (s) { return function () { return R.q(s); }; };
  // os controles: tudo botão de ligar e desligar (aria-pressed)
  var doGrupo = function (grupo, txt) { return function () { return R.qq('[aria-label="' + grupo + '"] button').filter(function (b) { return b.textContent.trim().indexOf(txt) === 0; })[0] || null; }; };
  var grupo = function (nome) { return q('[aria-label="' + nome + '"]'); };
  var modo = function (txt) { return doGrupo('Modo', txt); };
  var estado = function (txt) { return doGrupo('Estado da escala', txt); };
  var item = function (txt) { return doGrupo('Itens no gráfico', txt); };
  var ligado = function (alvo, sim) { return function () { var b = alvo(); return !!b && b.getAttribute('aria-pressed') === (sim ? 'true' : 'false'); }; };
  var doItem = function (txt, tem) { return function () { var b = item(txt)(); return !!b && b.textContent.indexOf(tem) >= 0; }; };
  var subordinadas = q('button[title="Unidades subordinadas"]');
  var guarnicao = q('label.pm-guarnicao select');
  // a frase, o gráfico e o detalhe
  var frase = q('[data-leitura]');
  var naFrase = function (txt) { return function () { var f = frase(); return !!f && f.textContent.indexOf(txt) >= 0; }; };
  var diaDaFrase = function (txt) { return function () { var f = frase(); return f ? Array.from(f.querySelectorAll('button')).filter(function (b) { return b.textContent.trim() === txt; })[0] || null : null; }; };
  var grafico = q('.pm-graf'), media = q('.pm-media span'), pe = q('.pm-pe');
  var coluna = function (d) { return function () { return R.qq('button.pm-col')[d - 1] || null; }; };
  var dicaDaColuna = function () { var d = R.q('.pm-dica'); return !!d && d.getClientRects().length > 0; };
  var detalhe = q('.pm-painel');
  var noDetalhe = function (rotulo) { return function () { var p = detalhe(); return p ? p.querySelector('button[aria-label="' + rotulo + '"]') : null; }; };
  var detalheDe = function (txt) { return function () { var p = detalhe(); return !!p && p.textContent.indexOf(txt) >= 0; }; };
  var semDetalhe = function () { return !detalhe(); };
  var notaDoDetalhe = function () { var p = detalhe(); return p ? R.com('Conta o que a unidade lançou', 'p,small,div', p) : null; };
  // a rolagem: o título sai de cena e o gráfico cabe inteiro acima da legenda do vídeo
  var noGrafico = function () { return 84; }, topo = function () { return 0; };
  var semDica = { dica: function () { return ''; }, _semDica: 1 };
  var com = function (a, b) { var o = {}; [a, b].forEach(function (x) { Object.keys(x).forEach(function (k) { o[k] = x[k]; }); }); return o; };

  // ---------- 1 ----------
  R.cap('“Como está o meu mês?”');
  R.diz('O Painel do mês responde às perguntas de quem escala: onde está o peso do mês, e onde está faltando.');
  R.diz('A frase responde em palavras: o total do mês, a média por dia, o dia mais cheio e o mais vazio.', { foco: frase, margem: 8 });
  var doGrafico = 'O gráfico mostra cada dia de serviço, das 8h às 8h.';
  R.diz(doGrafico, { dur: 3.6, rola: noGrafico, foco: grafico, margem: 6 });
  R.passa(coluna(15), com(semDica, { texto: doGrafico, sobre: true, dur: 4.4, espera: dicaDaColuna }));
  var daMedia = 'A linha tracejada é a média do mês. As marcas apontam o dia mais cheio e o mais vazio.';
  R.diz(daMedia, { dur: 3.4, foco: media, margem: 8 });
  R.diz(daMedia, { dur: 4.2, foco: function () { return [R.q('.pm-col.pico'), R.q('.pm-col.vale')]; }, margem: 6 });

  // ---------- 2 ----------
  R.cap('“Qual dia está mais vazio?”');
  var dosDias = 'Os dias da frase são botões: clique para marcar o dia e abrir o detalhe.';
  R.diz(dosDias, { curto: true, foco: diaDaFrase('dom 24'), margem: 6 });
  R.toca(diaDaFrase('dom 24'), { espera: detalheDe('Domingo, 24 de janeiro') });
  R.diz(dosDias, { dur: 4.8, foco: detalhe, margem: 4, perto: 1.45, camera: detalhe });
  var dasSetas = 'No detalhe, as setas passam de um dia para outro.';
  R.toca(noDetalhe('Dia anterior'), { texto: dasSetas, dur: 2.8, espera: detalheDe('Sábado, 23 de janeiro'), perto: 1.45, camera: detalhe });
  R.toca(noDetalhe('Próximo dia'), { dur: 2.4, espera: detalheDe('Domingo, 24 de janeiro'), perto: 1.45, camera: detalhe });
  R.toca(noDetalhe('Fechar'), { espera: semDetalhe });

  // ---------- 3 ----------
  R.cap('“E só o JES?”');
  R.passa(item('JES'), com(semDica, { texto: 'Passe o mouse num serviço da legenda para acendê-lo no mês inteiro.', sobre: true, dur: 5.4, espera: function () { return R.qq('.pm-fatia.apagada').length > 0; } }));
  var daLegenda = 'A legenda liga e desliga cada serviço. A frase e a média acompanham.';
  R.toca(item('Pronto'), { texto: daLegenda, espera: naFrase('996 h') });
  R.diz(daLegenda, { dur: 4.2, foco: frase, margem: 8 });
  R.passa(item('Expediente'), { texto: 'O Expediente vem desligado: ele não usa escala nem guarnição.', dur: 5 });
  var semNada = 'Com tudo desligado, a frase pede para ligar um item.';
  R.toca(item('JES'), { texto: semNada, dur: 1.5, espera: ligado(item('JES'), false) });
  R.toca(item('Bioma'), { dur: 1.5, espera: naFrase('Nenhum item ligado') });
  R.diz(semNada, { dur: 3, foco: frase, margem: 8 });
  R.toca(item('Pronto'), { dur: 1.4, espera: ligado(item('Pronto'), true) });
  R.toca(item('JES'), { dur: 1.4, espera: ligado(item('JES'), true) });
  R.toca(item('Bioma'), { dur: 1.6, espera: naFrase('6.036 h') });

  // ---------- 4 ----------
  R.cap('“Conto o que ainda é rascunho?”');
  R.diz('Os botões do grupo Escala ligam e desligam cada estado: rascunho, prévia, publicada e retificada.', { foco: grupo('Estado da escala'), margem: 6 });
  var doOficial = 'Para ver só o que já é oficial, deixe só Publicada e Retificada.';
  R.toca(estado('Rascunho'), { texto: doOficial, espera: doItem('Bioma', '0 h') });
  R.toca(estado('Prévia'), { espera: doItem('JES', '0 h') });
  R.diz(doOficial, { dur: 4, foco: frase, margem: 8 });
  R.toca(estado('Rascunho'), { dur: 1.5, espera: doItem('Bioma', '96 h') });
  R.toca(estado('Prévia'), { dur: 1.7, espera: naFrase('6.036 h') });

  // ---------- 5 ----------
  R.cap('“Qual guarnição recebeu menos?”');
  var dasGuarnicoes = 'No modo Guarnições, você vê quanto cada guarnição recebeu e quantas horas ficaram sem função.';
  R.toca(modo('Guarnições'), { texto: dasGuarnicoes, espera: naFrase('nas guarnições ligadas') });
  R.diz(dasGuarnicoes, { dur: 5.6, foco: frase, margem: 8 });
  R.passa(item('Sem função'), { texto: 'O que ficou sem função aparece à parte: são as horas no turno, sem vaga.', dur: 5.6 });

  // ---------- 6 ----------
  R.cap('“Quanto da cota já usei?”');
  var dasCotas = 'No modo Cotas, o painel diz quanto da cota do mês já foi usado, em horas ou em cotas.';
  R.toca(modo('Cotas'), { texto: dasCotas, espera: naFrase('h de cotas') });
  R.toca(doGrupo('Medir em', 'Cotas'), { espera: naFrase('cotas ligadas') });
  R.diz(dasCotas, { dur: 5, foco: frase, margem: 8 });
  R.diz('A linha do ritmo é a cota dividida pelos dias: a coluna acima dela gasta a cota mais depressa.', { foco: media, margem: 8 });
  R.passa(function () { return R.qq('.pm-meta')[1] || null; }, { texto: 'O traço na coluna é a meta do dia da cota.', dur: 5 });
  var doDetalhe = 'No detalhe do dia aparecem as cotas e a meta. Cada vaga preenchida consome uma cota.';
  R.toca(coluna(15), { texto: doDetalhe, espera: detalheDe('meta do dia') });
  R.diz(doDetalhe, { dur: 5.6, foco: detalhe, margem: 4, perto: 1.45, camera: detalhe });
  R.toca(noDetalhe('Fechar'), { espera: semDetalhe });

  // ---------- 7 ----------
  R.cap('“Quem está cobrindo cada função?”');
  var dasFuncoes = 'No modo Funções, escolha a guarnição e veja as horas de cada função.';
  R.toca(modo('Funções'), { texto: dasFuncoes, espera: naFrase('nas funções ligadas') });
  R.escolhe(guarnicao, 'Incêndio', { espera: naFrase('na Incêndio') });
  R.diz('Aqui não há comparação: é só o que foi escalado.', { dur: 4.2, foco: frase, margem: 8 });

  // ---------- 8 ----------
  R.cap('“E as unidades de baixo?”');
  var dasDeBaixo = 'Ligue Unidades subordinadas para somar o que as unidades de baixo lançaram.';
  R.toca(modo('Serviços'), { texto: dasDeBaixo, dur: 1.9, espera: naFrase('6.036 h') });
  R.diz(dasDeBaixo, { curto: true, rola: topo, foco: subordinadas, margem: 6 });
  R.toca(subordinadas, { espera: doItem('Pronto', '7.272 h') });
  R.diz(dasDeBaixo, { dur: 4, rola: noGrafico, foco: frase, margem: 8 });
  var daNota = 'O detalhe do dia avisa que a conta inclui as unidades subordinadas.';
  R.toca(coluna(15), { texto: daNota, espera: detalheDe('unidades subordinadas') });
  R.diz(daNota, { dur: 4.8, foco: notaDoDetalhe, margem: 5, perto: 1.45, camera: detalhe });
  R.toca(noDetalhe('Fechar'), { espera: semDetalhe });

  // ---------- 9 ----------
  R.cap('Resumindo');
  R.diz('Resumindo: Serviços mostra onde está o peso do mês; Guarnições, quem recebeu e o que ficou sem função; Cotas, quanto já foi usado; Funções, quem cobre cada função.', { dur: 10.5 });
  R.diz('A frase marca o dia mais cheio e o mais vazio, e a legenda liga e desliga. O painel só lê: para mexer, use a Escala do mês, o Efetivo do dia ou a Grade.', { dur: 10 });
};
