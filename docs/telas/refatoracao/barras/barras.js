// As barras de contagem: o saldo do Adm (régua: a cota do mês) e o PJES e as Diárias (régua: o maior número do mês na coluna).
// Cada segmento é um serviço. window.Barras.barra(valor, total, estilo, tipo) devolve o HTML de uma barra. Nomes e números são de exemplo.
(function () {
  'use strict';
  var CABEM = 12;   // na coluna de 64 px cabem até 12 segmentos; acima disso, cada segmento vale 5 serviços

  function dica(tipo, valor, total) {
    if (tipo === 'saldo') return valor + ' de ' + total + ' saldos no mês' + (valor > total ? ' (' + (valor - total) + ' acima da cota)' : '');
    var nome = tipo === 'pjes' ? 'PJES' : (valor === 1 ? 'diária' : 'diárias');
    return valor + ' ' + nome + ' no mês. O maior da coluna: ' + total + '.';
  }

  // tipo 'saldo': total é a cota; o que passa entra em âmbar depois do último segmento. tipo 'pjes'/'dia': total é o maior da coluna.
  function barra(valor, total, estilo, tipo, novo) {
    var segs = [], i;
    if (tipo !== 'saldo' && total > CABEM) {   // blocos de 5
      var blocos = Math.ceil(total / 5);
      for (i = 0; i < blocos; i++) {
        var dentro = Math.max(0, Math.min(5, valor - i * 5));
        segs.push('<i class="bl' + (dentro === 5 ? ' ch' : '') + '"><b style="width:' + (dentro / 5 * 100) + '%"></b></i>');
      }
    } else {
      var n = tipo === 'saldo' ? Math.max(total, valor) : total;
      for (i = 0; i < n; i++) {
        var cls = i < valor ? (tipo === 'saldo' && i >= total ? 'ac' : 'ch') : '';
        if (i === valor - 1) cls += ' ult';
        if (novo && i === valor - 1) cls += ' novo';
        segs.push('<i class="' + cls.trim() + '" style="--k:' + ((i + 1) / n).toFixed(3) + '"></i>');
      }
    }
    var t = dica(tipo, valor, total);
    return '<span class="seg ' + estilo + (tipo === 'saldo' ? ' sal' : '') + '" role="img" aria-label="' + t + '" title="' + t + '">' + segs.join('') + '</span>';
  }

  // ---------------- 1. as três ampliadas
  function ampliadas(raiz) {
    var linhas = [['Saldo', 4, 6, 'saldo'], ['Acima', 8, 6, 'saldo'], ['PJES', 5, 9, 'pjes'], ['Diárias', 2, 4, 'dia']];
    var nomes = { A: 'A. Escudo', B: 'B. Lâminas inclinadas', C: 'C. Pílulas com brilho', D: 'D. Marcas finas', E: 'E. Cápsula dividida', F: 'F. Degraus', G: 'G. Ponta de seta' };
    raiz.innerHTML = ['E', 'D', 'G', 'F', 'A', 'B', 'C'].map(function (e) {
      return '<section data-estilo="' + e + '"><h3>' + nomes[e] + '</h3>' + linhas.map(function (l) {
        return '<div class="lin"><span>' + l[0] + '</span>' + barra(l[1], l[2], e, l[3]) + '<b>' + l[1] + (l[3] === 'saldo' ? ' de ' + l[2] : '') + '</b></div>';
      }).join('') + '</section>';
    }).join('');
  }

  // ---------------- 2. na Grade
  var GENTE = [
    { p: 'ST', n: 'ARAÚJO', m: '000101-1', adm: false, pj: 2, di: 1 },
    { p: '2º SGT', n: 'BEZERRA', m: '000102-2', adm: false, pj: 9, di: 2 },
    { p: '3º SGT', n: 'CAVALCANTE', m: '000103-3', adm: true, sal: 4, pj: 0, di: 0 },
    { p: '3º SGT', n: 'DUARTE', m: '000104-4', adm: false, pj: 5, di: 4 },
    { p: 'CB', n: 'ESTEVES', m: '000105-5', adm: true, sal: 6, pj: 1, di: 1 },
    { p: 'CB', n: 'FARIAS', m: '000106-6', adm: true, sal: 8, pj: 3, di: 0 },
    { p: 'SD', n: 'GALVÃO', m: '000107-7', adm: false, pj: 7, di: 3 },
    { p: 'SD', n: 'HOLANDA', m: '000108-8', adm: true, sal: 0, pj: 0, di: 2 } ];
  var COTA = 6;
  function grade(raiz, estilo, novo) {
    var maxPj = Math.max.apply(null, GENTE.map(function (g) { return g.pj; })), maxDi = Math.max.apply(null, GENTE.map(function (g) { return g.di; }));
    var cel = function (v, max, tipo, chave, g) {
      return '<td class="num"><span class="br-cel' + (v ? '' : ' zero') + '">' + barra(v, max, estilo, tipo, novo === chave + g.n) + '<b>' + v + '</b></span></td>';
    };
    raiz.innerHTML = '<table class="br-t"><thead><tr><th class="nome" scope="col">Militar</th><th scope="col">Dias do mês</th><th scope="col">PJES</th><th scope="col">Diárias</th></tr></thead><tbody>' +
      GENTE.map(function (g) {
        return '<tr><th scope="row" class="nome"><span class="br-nb"><span class="l1"><small>' + g.p + '</small><strong>' + g.n + '</strong></span><span class="mat">' + g.m + '</span>' +
          (g.adm ? barra(g.sal, COTA, estilo, 'saldo', novo === 'sal' + g.n) : '') + '</span></th><td class="dias">· · · · · · · · · ·</td>' +
          cel(g.pj, maxPj, 'pjes', 'pj', g) + cel(g.di, maxDi, 'dia', 'di', g) + '</tr>';
      }).join('') + '</tbody></table>';
  }

  // ---------------- 3. os casos
  function casos(raiz, estilo) {
    var x4 = function (v, t, tipo) { return '<span class="x4">' + barra(v, t, estilo, tipo) + '</span>'; };
    raiz.innerHTML =
      '<section class="br-caso"><h3>Passou da cota do saldo</h3><p>Os saldos a mais entram depois do último segmento, em âmbar, e a barra cresce um pouco para a direita. Nada trava. A dica diz quantos passaram.</p>' +
        '<div class="mostra"><span>8 de 6 ' + x4(8, 6, 'saldo') + '</span><span>No tamanho real ' + barra(8, 6, estilo, 'saldo') + '</span></div><span class="br-dica">8 de 6 saldos no mês (2 acima da cota)</span></section>' +
      '<section class="br-caso"><h3>Muitos PJES na coluna</h3><p>Até 12 segmentos cabem na coluna de 64 px. Num mês em que o maior da coluna passa de 12, cada segmento vale 5 serviços e enche por dentro, na proporção. O número ao lado continua exato.</p>' +
        '<div class="mostra"><span class="w64"><span class="br-cel">' + barra(16, 16, estilo, 'pjes') + '<b>16</b></span></span><span class="w64"><span class="br-cel">' + barra(7, 16, estilo, 'pjes') + '<b>7</b></span></span><span class="w64"><span class="br-cel">' + barra(12, 12, estilo, 'pjes') + '<b>12</b></span></span></div></section>' +
      '<section class="br-caso"><h3>Ninguém tem o serviço no mês</h3><p>Com o maior da coluna em zero, a coluna mostra só o 0, em cinza, sem barra. Quem tem zero num mês em que outros têm mostra os segmentos vazios.</p>' +
        '<div class="mostra"><span class="w64"><span class="br-cel zero">' + barra(0, 0, estilo, 'dia') + '<b>0</b></span></span><span class="w64"><span class="br-cel zero">' + barra(0, 4, estilo, 'dia') + '<b>0</b></span></span></div></section>' +
      '<section class="br-caso"><h3>O cartão da guarnição e o celular</h3><p>No cartão da guarnição, o saldo continua como número ao lado da etiqueta ("2/6", âmbar acima da cota), porque o espaço é a linha da pessoa. Na tela cheia do celular, como hoje, a barra some e o número fica na ficha.</p>' +
        '<div class="mostra"><span>Leitor de tela e dica: a mesma frase da barra.</span></div></section>';
  }

  window.Barras = { barra: barra, ampliadas: ampliadas, grade: grade, casos: casos, gente: GENTE };
})();
