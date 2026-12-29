// A tela do ESE refeita para o vídeo "Exportar para o ESE" (ilustração, dados inventados). O ESE é um sistema do Estado, com dados reais: o vídeo não o filma. Este arquivo desenha, com divs, o que o escalante vê lá
// (a grade de escalas, a inclusão, a confirmação e o Console do navegador), a partir das fotos e dos vídeos de referência do usuário, que ficam fora do repositório. Os militares são os do cenário (ese-dados.js).
// window.ESE.pinta(estágio, dt) desenha o instante dt (em segundos) de um estágio; cada estágio é uma função do tempo, sem memória, como o resto da cena.
(function () {
  'use strict';
  var cl = function (x) { return Math.max(0, Math.min(1, x)); };
  var suav = function (x) { x = cl(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var entre = function (t, a, b, f) { return Math.min(cl((t - a) / f), cl((b - t) / f)); };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
  var raiz, D, $ = function (s) { return raiz.querySelector(s); };
  var H_CONSOLE = 300, FAIXA = 176;                       // o desenho vai até o pé do quadro; a faixa da legenda cobre os 176 px de baixo

  function monta(el, dados) {
    raiz = el; D = dados;
    var cal = '<b>JANEIRO 2027</b>' + ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(function (x) { return '<i>' + x + '</i>'; }).join('');
    for (var k = 0; k < 5; k++) cal += '<i></i>';                                   // 1º de janeiro de 2027 é sexta-feira
    for (var d = 1; d <= 31; d++) cal += '<i' + (d === 1 ? ' class="hoje"' : '') + '>' + (d < 10 ? '0' : '') + d + '</i>';
    var campo = function (id, rotulo, tipo, obrig) { return '<div class="linha"><label>' + rotulo + (obrig ? ' <em>*</em>' : '') + '</label><span class="cx ' + tipo + ' vazia" data-c="' + id + '">.</span>' + (id === 'dia' ? '<span class="dica">dd/mm/aaaa</span>' : '') + '</div>'; };
    raiz.innerHTML =
      '<div class="nav"><span class="aba">Sistema de Escala</span><span class="end">ESE · grade de escalas</span><span class="selo">ESE (ilustração, dados inventados)</span></div>' +
      '<div class="topo"><img src="/brasao-cbmpe.png" alt=""><div><b>Sistema de Escala</b><small>Militar: ' + esc(D.usuario) + '</small></div><nav><span>Início</span><span>Escala de<br>Serviço</span><span>Publicar<br>Escala</span><span>Relatórios</span><span>Alterar<br>Senha</span><span>Sair</span></nav></div>' +
      '<div class="pagina">' +
        '<div class="grade"><div class="filtros"><span class="cx sel">' + esc(D.ome) + '</span><span class="cx sel">' + esc(D.pontoBase) + '</span><span class="cx sel" style="color:#777">Tipo de Serviço</span><span class="cx txt" style="color:#777">Militares</span><div class="cal">' + cal + '</div><span><span class="bt">Consultar</span></span></div>' +
          '<div class="dir"><h3>Escala de Serviço: 01/01/2027</h3><div class="acoes"><span class="bt">Adicionar Escala (Novo)</span> <span class="bt">Imprimir</span></div><div class="tabela"></div></div></div>' +
        '<div class="inclusao"><div class="rol"><h3>Inclusão - Escalas de Serviços</h3>' +
          campo('ome', 'OME', 'sel', 1) + campo('pontoBase', 'PONTO BASE ou EMPREGO', 'sel', 1) + campo('grupo', 'Grupo de Serviço', 'sel', 1) + campo('lancamento', 'Lançamento', 'sel', 1) + campo('turno', 'Turno', 'sel', 1) + campo('dia', 'Dt. Escala', 'txt', 1) +
          campo('funcao', 'Função Operacional', 'sel', 1) + campo('categoria', 'Categoria', 'sel', 1) + campo('militar', 'Militar', 'txt', 0) +
          '<div style="margin-top:2px"><span class="bt" data-c="adicionar">Adicionar</span></div><div class="barra">— Escalas Adicionadas</div><div class="adicionadas"></div><div class="fim"><span class="bt" data-c="finalizar">FINALIZAR ESCALA</span></div></div><div class="aguarde">Processando Aguarde...</div></div>' +
        '<div class="confirmar"><h3>CONFIRMAR INCLUSÃO</h3><p></p><div class="tabela"></div><span class="bt">Confirmar</span></div>' +
      '</div>' +
      '<div class="console"><div class="abas"><span>Inspetor</span><b>Console</b><span>Debugger</span><span>Rede</span><span>Editor de estilos</span><span>Desempenho</span><span>Memória</span><span>Armazenamento</span></div>' +
        '<div class="filtro"><span>Filtrar saída</span><span>Erros</span><span>Warnings</span><u>Info</u><u>Logs</u><span>Debug</span></div><div class="saida"><div class="rolo"></div></div></div>' +
      '<div class="tecla"></div>';
  }

  // ---------- os textos ----------
  var noBloco = function (k) { var b = D.blocos[k]; return 'Bloco ' + (k + 1) + ' de ' + D.total.blocos + ' (' + b.dia.slice(0, 5) + ', ' + b.turno + ', ' + b.grupo + ' › ' + b.lancamento + '): ' + b.militares.length + ' militares.'; };
  var AVISO = 'Aviso do navegador, só na primeira vez: antes de colar um texto no Console, ele pede que você digite a frase de confirmação.';
  var CODIGO = '<s>// Sistema de Escalas 2º GB: lançamento da escala no ESE.</s>\n<s>// Lança: o mês inteiro.</s>\n<s>// Este script nunca exclui nada no ESE.</s>\n(<i>async function</i> () {\n  <i>var</i> COMECAR_NO_BLOCO = 1;\n  <i>var</i> TOTAL = {"blocos":%B,"militares":%M};\n  …';
  var codigo = function () { return CODIGO.replace('%B', D.total.blocos).replace('%M', D.total.militares); };
  var cabecalho = function () { return 'Escala ' + D.escala + ', gerado em ' + D.geradoEm + ': ' + D.total.blocos + ' blocos, ' + D.total.militares + ' militares. Lança: o mês inteiro.'; };

  // ---------- o desenho ----------
  var memo = {};
  var poe = function (chave, el, html) { if (memo[chave] !== html) { memo[chave] = html; el.innerHTML = html; } };
  function grade(n, parcial) {
    // n blocos inteiros lançados
    if (!n) return '';                                                               // antes do script, o dia ainda não tem escala lançada
    var h = '<table><tr class="unid"><td colspan="2">' + esc(D.omeCurta) + ' - ' + esc(D.pontoBase) + '</td></tr><tr class="dia"><td colspan="2">01/01/2027</td></tr>';
    for (var k = 0; k < n && k < D.blocos.length; k++) {
      var b = D.blocos[k];
      h += '<tr class="blo"><td colspan="2">' + esc(b.lancamento) + ' - ' + esc(b.turno.replace(' - ', ' (').replace(' às ', ' - ')) + ') <span>(EDITAR / COPIAR / EXCLUIR)</span></td></tr>';
      b.militares.forEach(function (m) { h += '<tr><td>' + esc(m.funcao) + ' - ' + esc(m.categoria) + '</td><td>' + esc(m.posto + ' ' + m.matricula + ' ' + m.nome) + '</td></tr>'; });
    }
    return h + '</table>';
  }
  function adicionadas(b, n) {
    if (!n) return '<p style="margin:3px 0 0;font-size:12px">Nenhuma escala adicionada!</p>';
    var h = '<table><tr><th>OME</th><th>Posto</th><th>Grupo de Serviço</th><th>Lançamento</th><th>Turno</th><th>Dt. Escala</th></tr><tr><td>' + [D.ome, D.pontoBase, b.grupo, b.lancamento, b.turno, b.dia].map(esc).join('</td><td>') + '</td></tr></table><ul>';
    for (var k = 0; k < n; k++) { var m = b.militares[k]; h += '<li>' + esc(m.funcao) + ' (' + esc(m.categoria) + ') - ' + esc(m.completo) + ' MAT.: ' + m.matricula + '</li>'; }
    return h + '</ul>';
  }
  var linhasHtml = function (linhas) { return linhas.map(function (l) { return '<div class="' + l[0] + '">' + (l[0] === 'cod' ? l[1] : esc(l[1])) + '</div>'; }).join(''); };

  /** O estado de cada estágio no instante dt. */
  function estado(e, dt) {
    var s = { op: 1, pag: 'grade', blocos: 0, con: 1, linhas: [], entrada: '', tecla: '', teclaOp: 0, campos: 0, mil: 0, prontos: 0, aguarde: 0, confirma: false };
    var b0 = D.blocos[0];
    var ate = function (n) { var l = [['aviso', AVISO], ['cod', codigo()], ['info', cabecalho()]]; for (var k = 0; k < n; k++) l.push(['info', noBloco(k)]); return l; };
    if (e === 'grade') { s.op = cl(dt / .45); s.con = 0; }
    else if (e === 'f12') { s.con = suav((dt - 1.1) / .5); s.tecla = 'F12'; s.teclaOp = entre(dt, .3, 2.2, .2); }
    else if (e === 'aviso') {
      if (dt >= .4) s.linhas = [['aviso', AVISO]];
      var frase = D.frase, n = Math.floor((dt - 2.4) / .1);
      if (dt < 5.2) s.entrada = frase.slice(0, Math.max(0, Math.min(frase.length, n)));
      s.tecla = 'Enter'; s.teclaOp = entre(dt, 4.2, 5.6, .2);
    }
    else if (e === 'cola') {
      s.linhas = [['aviso', AVISO]];
      if (dt < 1.2) { s.tecla = 'Ctrl + V'; s.teclaOp = entre(dt, .25, 1.6, .2); } else if (dt < 2.2) { s.tecla = 'Ctrl + V'; s.teclaOp = entre(dt, .25, 1.6, .2); } else { s.tecla = 'Enter'; s.teclaOp = entre(dt, 2.6, 4, .2); }
      if (dt >= 1 && dt < 3.2) s.entrada = '\u0001';                                    // o script colado, ainda na linha de entrada
      if (dt >= 3.2) s.linhas.push(['cod', codigo()]);
      if (dt >= 3.7) s.linhas.push(['info', cabecalho()]);
    }
    else if (e === 'preenche') {
      s.linhas = ate(dt >= .5 ? 1 : 0); s.pag = 'inclusao';
      // os seis campos do bloco, um a cada 0,34 s; depois, cada militar: função, categoria, a busca pela matrícula e "Adicionar"
      s.campos = Math.max(0, Math.min(6, Math.floor((dt - .7) / .34) + 1));
      var t1 = dt - (.7 + 6 * .34 + .2), cada = 1.55;
      if (t1 >= 0) { s.mil = Math.min(b0.militares.length - 1, Math.floor(t1 / cada)); var u = t1 - s.mil * cada; s.prontos = Math.min(b0.militares.length, Math.floor(t1 / cada)); s.passo = u < .3 ? 1 : u < .6 ? 2 : u < 1.25 ? 3 : 4; s.aguarde = entre(u, .62, .95, .08); if (t1 >= b0.militares.length * cada) { s.prontos = b0.militares.length; s.passo = 0; s.fim = true; } }
    }
    else if (e === 'confere') {
      s.linhas = ate(dt >= 3.5 ? 2 : 1);
      if (dt < 3) { s.pag = 'confirmar'; s.confirma = dt >= 2.2; } else { s.pag = 'grade'; s.blocos = 1; }
    }
    else if (e === 'segue') {
      var n2 = Math.min(D.blocos.length, 1 + Math.floor(dt / .85) + (dt >= .85 ? 0 : 0));
      s.blocos = n2; s.linhas = ate(Math.min(D.blocos.length, n2 + 1));
    }
    else if (e === 'pronto') {
      s.blocos = D.blocos.length; s.linhas = ate(D.blocos.length);
      if (dt >= .5) { s.linhas = s.linhas.slice(0, 3).concat([['info', '…'], ['info', 'Bloco ' + D.total.blocos + ' de ' + D.total.blocos + ' (' + D.ultimo + '): ' + D.ultimoMilitares + ' militares.']]); }
      if (dt >= 1.1) s.linhas.push(['info', 'Pronto: ' + D.total.blocos + ' blocos lançados.']);
    }
    else if (e === 'sai') { s.blocos = D.blocos.length; s.linhas = ate(D.blocos.length); s.op = 1 - cl(dt / .4); s.sai = true; }
    return s;
  }

  function pinta(e, dt) {
    if (!raiz) return;
    if (e == null) { raiz.style.opacity = 0; return; }
    var s = estado(e, dt), b0 = D.blocos[0];
    raiz.style.opacity = s.op;
    // a página encolhe quando o Console abre embaixo, como no navegador
    $('.pagina').style.bottom = (FAIXA + H_CONSOLE * s.con) + 'px';
    $('.console').style.transform = 'translateY(' + (1 - s.con) * (H_CONSOLE + FAIXA) + 'px)';
    ['grade', 'inclusao', 'confirmar'].forEach(function (p) { $('.pagina .' + p).style.opacity = s.pag === p ? 1 : 0; });
    $('.nav .end').textContent = s.pag === 'grade' ? 'ESE · grade de escalas' : 'ESE · inclusão de escala';
    // a grade
    poe('grade', $('.grade .tabela'), grade(s.blocos));
    var tab = $('.grade .dir'), sobra = tab.scrollHeight + 16 - $('.pagina').clientHeight;
    tab.style.transform = 'translateY(' + (-Math.max(0, sobra)) + 'px)';
    // a inclusão
    if (s.pag === 'inclusao') {
      var m = b0.militares[s.mil] || b0.militares[0];
      var valores = { ome: D.ome, pontoBase: D.pontoBase, grupo: b0.grupo, lancamento: b0.lancamento, turno: b0.turno, dia: b0.dia };
      ['ome', 'pontoBase', 'grupo', 'lancamento', 'turno', 'dia'].forEach(function (c, i) { var el = $('[data-c="' + c + '"]'), cheio = i < s.campos; el.textContent = cheio ? valores[c] : '.'; el.classList.toggle('vazia', !cheio); el.classList.toggle('agora', i === s.campos - 1 && !s.passo && !s.fim); });
      var p = s.passo || 0;
      var poeCampo = function (c, texto, agora) { var el = $('[data-c="' + c + '"]'); el.textContent = texto == null ? '.' : texto; el.classList.toggle('vazia', texto == null); el.classList.toggle('agora', !!agora); };
      poeCampo('funcao', p >= 1 ? m.funcao : null, p === 1);
      poeCampo('categoria', p >= 2 ? m.categoria : null, p === 2);
      // a busca do militar: primeiro a matrícula digitada, depois o nome que o ESE devolve
      poeCampo('militar', p === 3 ? m.matricula : p === 4 ? m.completo + ' MAT.: ' + m.matricula : null, p === 3);
      $('.aguarde').style.opacity = s.aguarde;
      $('[data-c="adicionar"]').style.outline = s.passo === 4 ? '3px solid rgba(181,18,27,.5)' : 'none';
      $('[data-c="finalizar"]').style.outline = s.fim ? '3px solid rgba(181,18,27,.6)' : 'none';
      poe('adic', $('.inclusao .adicionadas'), adicionadas(b0, s.prontos));
      // a página rola quando a lista de adicionados passa do pé, como a de verdade
      var rol = $('.inclusao .rol'); rol.style.transform = 'translateY(' + (-Math.max(0, rol.scrollHeight - $('.pagina').clientHeight)) + 'px)';
    }
    // a confirmação
    if (s.pag === 'confirmar') {
      $('.confirmar p').textContent = b0.dia + ' · ' + b0.turno + ' · ' + b0.grupo + ' › ' + b0.lancamento;
      poe('conf', $('.confirmar .tabela'), '<table><tr><th>Matrícula</th><th>Categoria</th><th>Função Operacional</th></tr>' + b0.militares.map(function (x) { return '<tr><td>' + x.matricula + '</td><td>' + esc(x.categoria) + '</td><td>' + esc(x.funcao) + '</td></tr>'; }).join('') + '</table>');
      $('.confirmar > .bt').classList.toggle('agora', !!s.confirma);
    }
    // o Console
    var entrada = s.entrada === '\u0001' ? '<div class="cod">' + codigo() + '</div>' : '<div class="entra">' + esc(s.entrada) + '<em></em></div>';
    poe('console', $('.console .rolo'), linhasHtml(s.linhas) + entrada);
    // a tecla
    var tc = $('.tecla'); tc.textContent = s.tecla; tc.style.opacity = s.teclaOp; tc.style.transform = 'scale(' + (.94 + .06 * s.teclaOp) + ')';
  }

  window.ESE = { monta: monta, pinta: pinta };
})();
