/* Temas claro e escuro (item 195, 14/12/2026). A prancha reusa as telas já aprovadas (inicio-v5, grade-geral, escala-do-mes) e só troca as cores:
   cada quadro [data-tm="inicial|interna"] recebe a classe tm-claro ou tm-escuro conforme o tema escolhido no alto da página. */
(function () {
  'use strict';
  var T = { tema: 'padrao', entrega: '2', aba: 'podem' };
  var TEMAS = {
    padrao: ['Padrão', 'Início escuro, outras telas claras. Como hoje.', 'a tela inicial escura e as outras claras, como hoje.'],
    claro: ['Claro', 'Tudo claro, a tela inicial também.', 'tudo claro. A tela inicial clara é a parte nova.'],
    escuro: ['Escuro', 'Tudo escuro, os módulos também.', 'tudo escuro. As telas internas escuras são a parte nova.']
  };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); };

  // ---------- o contraste (WCAG), para o texto sobre a cor do serviço e para a borda fina ----------
  function lum(h) {
    var c = [1, 3, 5].map(function (i) { var v = parseInt(h.substr(i, 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  }
  function contraste(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
  function sobre(cor) { return contraste(cor, '#FFFFFF') >= contraste(cor, '#1C2430') ? '#FFFFFF' : '#1C2430'; }

  // ---------- qual tema cada quadro mostra ----------
  function temaDe(tipo) { return T.tema === 'padrao' ? (tipo === 'inicial' ? 'escuro' : 'claro') : T.tema; }
  function aplicar() {
    document.querySelectorAll('[data-tm]').forEach(function (el) {
      var t = temaDe(el.dataset.tm);
      el.classList.toggle('tm-escuro', t === 'escuro');
      el.classList.toggle('tm-claro', t === 'claro');
    });
    var seg = document.querySelector('[data-tm-seg]');
    seg.innerHTML = ['padrao', 'claro', 'escuro'].map(function (k) { return '<button type="button" aria-pressed="' + (T.tema === k) + '" data-tm-set="tema:' + k + '">' + TEMAS[k][0] + '</button>'; }).join('');
    document.querySelector('[data-tm-diz]').textContent = TEMAS[T.tema][0] + ': ' + TEMAS[T.tema][2];
    document.querySelectorAll('[data-tm-set^="entrega:"]').forEach(function (b) { b.setAttribute('aria-checked', b.dataset.tmSet === 'entrega:' + T.entrega); });
    prefs(); janela();
  }

  // ---------- "Minhas preferências" ----------
  var SIST = ['Patentes', 'Funções do militar', 'Situações do militar', 'Tipos de afastamento', 'Travas', 'Quem vê o quê', 'Módulos em evidência', 'Imagens dos módulos'];
  function mini(k) {
    var a = k === 'claro' ? 'c' : 'e', b = k === 'escuro' ? 'e' : 'c';
    return '<span class="tm-mini" aria-hidden="true"><i class="ini ' + a + '"><u></u><u></u><u></u></i><i class="int ' + b + '"><u></u><u></u><u></u></i></span>';
  }
  function prefs() {
    var el = document.querySelector('[data-tm-prefs]'); if (!el) return;
    var ops = T.entrega === '1' ? ['padrao', 'escuro'] : ['padrao', 'claro', 'escuro'];
    var marcado = ops.indexOf(T.tema) < 0 ? 'padrao' : T.tema;
    el.innerHTML = '<div class="v5-titulo"><h3>Configurações</h3></div><div class="v5-cfg">' +
      '<nav class="v5-menu" aria-label="Seções das configurações"><div><h4>Para você</h4><ul><li><button type="button" aria-current="page">Minhas preferências</button></li></ul></div>' +
        '<div><h4>Configurações do Sistema</h4><ul>' + SIST.map(function (n) { return '<li><button type="button">' + n + '</button></li>'; }).join('') + '</ul></div></nav>' +
      '<section class="v5-sec" aria-labelledby="tm-pref-t"><h4 id="tm-pref-t">Minhas preferências</h4><p>Valem só para você, em todos os aparelhos em que entrar.</p>' +
        '<div class="v5-pref"><span class="rot" id="tm-tema-t">Tema</span>' +
          '<div class="tm-opcoes" role="radiogroup" aria-labelledby="tm-tema-t">' + ops.map(function (k) {
            return '<button type="button" class="tm-op" role="radio" aria-checked="' + (marcado === k) + '" data-tm-set="tema:' + k + '">' + mini(k) + '<span class="txt"><b>' + TEMAS[k][0] + '</b><small>' + TEMAS[k][1] + '</small></span></button>';
          }).join('') + '</div>' +
          '<span class="ajuda">PDF e impressão saem sempre claros. As telas de Destaques são sempre escuras.' + (T.entrega === '1' ? ' O tema claro para a tela inicial chega depois.' : '') + '</span></div>' +
        '<div class="v5-pref"><label class="marcar"><input type="checkbox" checked><span>Animação de entrada</span></label><span class="ajuda">A animação do login até a tela inicial.</span></div>' +
        '<div class="v5-pref"><label class="marcar"><input type="checkbox" checked><span>Som e vibração</span></label><span class="ajuda">Ao entrar num módulo e ao cumprir uma missão.</span></div>' +
      '</section></div>';
  }

  // ---------- a janela "Escolher militar" ----------
  var CAND = {
    podem: [['3º Sgt', 'MEDEIROS', '100234-1, voluntário JES, 2 serviços no mês'], ['Cb', 'TAVARES', '100871-4, voluntário JES, 1 serviço no mês'], ['Sd', 'FONSECA', '101302-9, CNH D, nenhum serviço no mês'], ['Sd', 'BRANDÃO', '101455-6, voluntário JES, 3 serviços no mês']],
    semVol: [['Cb', 'GALVÃO', '100912-5, não marcou este dia', 'Sem voluntariado'], ['Sd', 'LEMOS', '101510-2, não marcou este dia', 'Sem voluntariado']],
    acumular: [['Sd', 'NOGUEIRA', '101288-3, está em ABT, auxiliar, no mesmo turno']],
    choque: [['Sd', 'MACEDO', '101377-0, está em PJES, das 16h às 00h', 'Choque de horário']]
  };
  var ABAS = [['podem', 'Podem ocupar', 'Escolher'], ['semVol', 'Sem voluntariado', 'Escalar mesmo assim'], ['acumular', 'Acumular', 'Acumular'], ['choque', 'Em choque', 'Tirar de lá e escalar aqui']];
  function janela() {
    var el = document.querySelector('[data-tm-janela]'); if (!el) return;
    var aba = ABAS.filter(function (a) { return a[0] === T.aba; })[0];
    el.innerHTML = '<div class="es-veu"><div class="es-janela" role="dialog" aria-labelledby="tm-jan-t">' +
      '<header><div><h4 id="tm-jan-t">Escolher militar</h4><p>Terça, 1º de dezembro, das 8h às 20h: Motorista (CNH D) na ABT 1.</p></div><button type="button" class="botao discreto so-icone" aria-label="Fechar"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>' +
      '<label class="campo"><span class="so-leitor">Buscar por nome ou matrícula</span><input type="search" placeholder="Buscar por nome ou matrícula"></label>' +
      '<div class="abas" role="tablist" aria-label="Quem pode ocupar">' + ABAS.map(function (a) { return '<button type="button" role="tab" data-tm-set="aba:' + a[0] + '" aria-selected="' + (T.aba === a[0]) + '">' + a[1] + '<span class="n">' + CAND[a[0]].length + '</span></button>'; }).join('') + '</div>' +
      '<div class="es-cands" role="tabpanel">' + CAND[T.aba].map(function (c) {
        return '<button type="button" class="es-cand' + (T.aba === 'choque' ? ' choque' : '') + '"><span class="posto">' + c[0] + '</span><b>' + c[1] + '</b><small>' + esc(c[2]) + '</small>' + (c[3] ? '<span class="tag">' + c[3] + '</span>' : '') + '<span class="acao">' + aba[2] + '</span></button>';
      }).join('') + '</div>' +
      '<p class="es-fora">Não aparecem: 3 afastados no dia e 2 sem a CNH D.</p></div></div>';
  }

  // ---------- as cores dos serviços nos dois temas ----------
  var SERV = [['Pronto', '#2F8F5B'], ['JES', '#6E56A8'], ['Saldo', '#2B7BB9'], ['Bioma', '#C08A1E'], ['PE Seguro', '#3C5F9C'], ['Defensoria', '#8C4A7A'], ['Expediente', '#8A94A1'], ['Uma cor muito escura', '#1B2A4A', true], ['Uma cor muito clara', '#F2E28A', true]];
  function servicos() {
    var el = document.querySelector('[data-tm-servicos]'); if (!el) return;
    el.innerHTML = [['claro', 'No tema claro', '#FFFFFF'], ['escuro', 'No tema escuro', '#161C22']].map(function (t) {
      return '<div class="tm-serv tm-' + t[0] + '"><h3>' + t[1] + '</h3><table><thead><tr><th scope="col">Serviço</th><th scope="col">Selo</th><th scope="col">Na placa</th><th scope="col">Na Grade</th><th scope="col">Contraste</th></tr></thead><tbody>' +
        SERV.map(function (s) {
          var k = Math.round(contraste(s[1], t[2]) * 10) / 10, borda = k < 3, txt = sobre(s[1]);
          return '<tr' + (s[2] ? ' class="extremo"' : '') + '><th scope="row">' + s[0] + '<small>' + s[1] + '</small></th>' +
            '<td><span class="tm-selo' + (borda ? ' borda' : '') + '" style="background:' + s[1] + ';color:' + txt + '">' + (s[2] ? 'Serviço' : s[0]) + '</span></td>' +
            '<td><span class="tm-placa' + (borda ? ' borda' : '') + '" style="--cor:' + s[1] + '"><small>2º Sgt</small><b>BARRETO</b></span></td>' +
            '<td><span class="tm-quad' + (borda ? ' borda' : '') + '" style="background:' + s[1] + '"></span></td>' +
            '<td class="num">' + k.toFixed(1).replace('.', ',') + (borda ? '<small>com borda</small>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }).join('');
  }

  // ---------- as cores de cada tema ----------
  var ESCURO = [
    ['Fundo da tela', '#EDEFF2', '#0E1216'], ['Painel, cartão e janela', '#FFFFFF', '#161C22'], ['Mouse em cima, fim de semana, etiqueta neutra', '#F3F5F8', '#1E252D'], ['Linhas', '#D8DDE4', '#2C3641'],
    ['Texto', '#1C2430', '#EEF1F4'], ['Texto de apoio', '#5B6675', '#A9B3BF'], ['Contorno de campo e de botão', '#7D8A9C', '#77828F'],
    ['Alerta e choque', '#B3261E', '#E2483A'], ['Fundo do alerta', '#FBEAE8', '#2E1715'], ['Pendência', '#8A5A00', '#E7A33E'], ['Fundo da pendência', '#FCF1D6', '#2C2312'], ['Foco do teclado', '#1C2430', '#C8EE3C'],
    ['Vinho em texto, link e traço fino', '#8E1B1B', '#F29C92', 1], ['Horário ocupado', '#C9D0D9', '#3A4450', 1], ['Traço do afastado na Grade', '#A06C0A', '#E0A23A', 1], ['Selo do acúmulo na placa', '#E9EDF3', '#262F39', 1],
    ['Faixa do turno na Escala do mês', '#E2E6EB', '#222A33', 1], ['Pedido em análise', '#1F5C99', '#7DB4EC', 1], ['Aprovado', '#24693F', '#5CC98C', 1], ['Fundo do aprovado', '#E4F2E9', '#14281D', 1],
    ['Seção fechada da ficha', '#F8F9FB', '#131920', 1], ['Quem vem de ontem, no Efetivo', '#A7B0BC', '#5E6976', 1]
  ];
  var CLARO = [
    ['Fundo da tela', '#0E1216', '#EDEFF2'], ['Painel de missões e de publicações', '#161C22', '#FFFFFF'], ['Ícone dos links úteis', '#1E252D', '#F3F5F8'], ['Fundo do bloco do módulo', '#262F39', '#E4E8EE'],
    ['Linhas', '#2C3641', '#D8DDE4'], ['Texto', '#EEF1F4', '#1C2430'], ['Texto de apoio', '#A9B3BF', '#5B6675'], ['Anel do bloco', '#8C99AA', '#7D8A9C'],
    ['Contador de avisos e carimbo', '#E2483A', '#B3261E'], ['Missão atrasada', '#E7A33E', '#8A5A00'], ['Contorno do fogo', '#FF8A3D', '#D9480F'], ['Fundo do bloco em evidência', '#25140C', '#FFE9D9'], ['Foco do teclado', '#C8EE3C', '#1C2430']
  ];
  function cores() {
    var el = document.querySelector('[data-tm-cores]'); if (!el) return;
    var tab = function (titulo, de, para, linhas, comNova) {
      return '<div class="tm-cores"><h3>' + titulo + '</h3><table><thead><tr><th scope="col">Onde</th><th scope="col">' + de + '</th><th scope="col">' + para + '</th></tr></thead><tbody>' +
        linhas.map(function (l) {
          var am = function (c) { return '<span class="tm-am"><i style="background:' + c + '"></i>' + c + '</span>'; };
          return '<tr><th scope="row">' + l[0] + (comNova && l[3] ? '<span class="tm-nova">nova</span>' : '') + '</th><td>' + am(l[1]) + '</td><td>' + am(l[2]) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    };
    el.innerHTML = tab('O escuro nas telas internas', 'No claro', 'No escuro', ESCURO, true) + tab('O claro na tela inicial', 'No escuro (hoje)', 'No claro', CLARO, false);
  }

  // ---------- a Grade ----------
  function grade() {
    if (!window.Grade) return;
    var pc = document.querySelector('[data-gg="pc"]'), cel = document.querySelector('[data-gg="cel"]');
    if (pc) { window.Grade.montar(pc, { n: 'pc' }); pc.setAttribute('data-af', 'ambar'); window.Grade.palco(document.querySelector('[data-palco]'), pc, function () { return false; }); }
    if (cel) { window.Grade.montar(cel, { cel: true, n: 'c1' }); cel.setAttribute('data-af', 'ambar'); }
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-tm-set]'); if (!t) return;
    var p = t.dataset.tmSet.split(':'); T[p[0]] = p[1];
    if (p[0] === 'entrega' && p[1] === '1' && T.tema === 'claro') T.tema = 'padrao';
    aplicar();
  });

  grade(); servicos(); cores(); aplicar();
})();
