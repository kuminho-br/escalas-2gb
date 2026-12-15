// Tela inicial, versão 5 (item 194, 13/12/2026). Nomes, números, missões e publicações são inventados.
// Peças: a tela inicial (computador e celular), os blocos de perto (borda e artes), a tela de Missões e as Configurações em dois blocos.
(function () {
  'use strict';
  var calmo = function () { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); };
  var ic = function (d, cls) { return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; };
  var I = {
    escalas: '<rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M7 13.5h3M11 13.5h3M15 13.5h2M7 17h3"/>',
    peculio: '<path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20"/><circle cx="9.5" cy="7.5" r="3.5"/><path d="M21 20v-1.5a4 4 0 0 0-3-3.9M16 4.1a3.5 3.5 0 0 1 0 6.8"/>',
    estrutura: '<rect x="9" y="2.5" width="6" height="5" rx="1"/><rect x="2.5" y="16.5" width="6" height="5" rx="1"/><rect x="15.5" y="16.5" width="6" height="5" rx="1"/><path d="M12 7.5v4M5.5 16.5v-2.5h13v2.5"/>',
    visualizacao: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
    'meu-voluntariado': '<path d="M9 11.5V5a1.5 1.5 0 0 1 3 0v5M12 10V3.5a1.5 1.5 0 0 1 3 0V10M15 10V5a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.9-2.5L3 13.5a1.6 1.6 0 0 1 2.4-2.1L9 14"/>',
    'minha-ficha': '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2.6"/><path d="M5.5 17a3.6 3.6 0 0 1 7 0M14.5 9.5h4M14.5 13h4"/>',
    instrucoes: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 0 4 21.5zM20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 1 1.5 1.5z"/>',
    quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.8-2.5 2.2-2.5 3.9M12 17h.01"/>',
    configuracoes: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
    laboratorio: '<path d="M9 3h6M10 3v6.5L4.5 19a1.5 1.5 0 0 0 1.3 2.2h12.4a1.5 1.5 0 0 0 1.3-2.2L14 9.5V3M7.5 14.5h9"/>',
    busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    sei: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4"/>',
    portal: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
    tel: '<path d="M21 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 1.1 4.2 2 2 0 0 1 3.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L7 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    chama: '<path d="M12 21.5c-4 0-7-2.8-7-6.8 0-3.2 2.2-5.4 3.6-7.6.4 1.8 1.4 3 2.6 3.6C11 7 12.4 4.4 15 2.5c-.2 3 1 4.8 2.4 6.6 1 1.4 1.6 3 1.6 5 0 4.2-3 7.4-7 7.4z"/>'
  };

  // a arte de cada módulo: um desenho no traço dos ícones, no tom do módulo (viewBox 200 x 140)
  var S = function (inner) { return '<svg viewBox="0 0 200 140" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>'; };
  var ARTE = {
    escalas: S('<rect x="40" y="22" width="150" height="112" rx="8"/><path d="M40 48h150M70 12v20M160 12v20"/>' +
      [0, 1, 2, 3, 4].map(function (c) { return [0, 1, 2].map(function (l) { var x = 50 + c * 28, y = 58 + l * 24, f = (c + l) % 3 === 0; return '<rect x="' + x + '" y="' + y + '" width="20" height="16" rx="3"' + (f ? ' fill="currentColor" fill-opacity=".45"' : '') + '/>'; }).join(''); }).join('')),
    peculio: S('<rect x="70" y="34" width="118" height="78" rx="8" transform="rotate(-8 129 73)"/><rect x="52" y="46" width="118" height="78" rx="8"/><circle cx="86" cy="80" r="14"/><path d="M66 112a20 20 0 0 1 40 0M118 72h36M118 88h28M118 102h20"/>'),
    estrutura: S('<rect x="100" y="10" width="44" height="28" rx="5"/><path d="M122 38v18M60 56h124M60 56v14M122 56v14M184 56v14"/><rect x="40" y="70" width="40" height="26" rx="5"/><rect x="102" y="70" width="40" height="26" rx="5"/><rect x="164" y="70" width="40" height="26" rx="5"/><path d="M60 96v14M46 110h28M122 96v14M110 110h24"/>'),
    visualizacao: S('<path d="M30 76s32-46 84-46 84 46 84 46-32 46-84 46-84-46-84-46z"/><circle cx="114" cy="76" r="26"/><circle cx="114" cy="76" r="9" fill="currentColor" fill-opacity=".45"/>'),
    'meu-voluntariado': S('<rect x="44" y="26" width="140" height="104" rx="8"/><path d="M44 52h140"/>' + [[66, 74], [104, 74], [142, 74], [66, 104], [104, 104]].map(function (p, i) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="11"' + (i < 3 ? ' fill="currentColor" fill-opacity=".4"' : '') + '/>' + (i < 3 ? '<path d="m' + (p[0] - 5) + ' ' + p[1] + ' 4 4 7-8"/>' : ''); }).join('')),
    'minha-ficha': S('<rect x="48" y="22" width="140" height="104" rx="10"/><circle cx="92" cy="66" r="18"/><path d="M64 110a28 28 0 0 1 56 0M134 54h38M134 72h38M134 90h26"/><path d="M48 40h140" stroke-dasharray="4 6"/>'),
    instrucoes: S('<path d="M40 30c20-6 44-6 64 6v92c-20-12-44-12-64-6zM168 30c-20-6-44-6-64 6v92c20-12 44-12 64-6z"/><path d="M52 52h34M52 68h34M122 52h34M122 68h28"/><path d="M150 120c20 0 34 8 40 18" stroke-dasharray="2 7"/>'),
    quiz: S('<circle cx="118" cy="70" r="50"/><path d="M100 56a18 18 0 0 1 35 6c0 12-17 15-17 27M118 104h.1"/><circle cx="48" cy="34" r="10"/><circle cx="180" cy="122" r="8"/>'),
    configuracoes: S('<circle cx="98" cy="72" r="22"/><path d="M98 26v14M98 104v14M52 72h14M130 72h14M65 39l10 10M121 95l10 10M65 105l10-10M121 49l10-10"/><circle cx="168" cy="38" r="12"/><path d="M168 16v6M168 54v6M146 38h6M184 38h6"/>'),
    laboratorio: S('<path d="M96 14h40M104 14v40l-40 66a8 8 0 0 0 7 12h90a8 8 0 0 0 7-12l-40-66V14"/><path d="M78 96h76" /><path d="M70 110l14-14M90 124l28-28M114 124l28-28M138 124l20-20" opacity=".7"/>')
  };
  var MOD = {
    escalas: { nome: 'Confecção de escalas', sit: 'Escalas de dezembro', tom: '#E2483A' },
    peculio: { nome: 'Pecúlio Digital', sit: 'Contatos e dados dos militares', tom: '#E7A33E' },
    estrutura: { nome: 'Árvore hierárquica', sit: 'Do CBMPE até a sua seção', tom: '#3FB3A6' },
    visualizacao: { nome: 'Visualização de escalas', sit: 'Sua escala e as da corporação', tom: '#5B9BE0' },
    'meu-voluntariado': { nome: 'Meu voluntariado', sit: 'Janeiro aberto até dia 20', tom: '#3FB37F' },
    'minha-ficha': { nome: 'Minha ficha', sit: 'Seus dados no Pecúlio', tom: '#A487E0' },
    instrucoes: { nome: 'Instruções', sit: 'O que estudar e quem leu', tom: '#FF8A3D' },
    quiz: { nome: 'Quiz', sit: 'Rodada nova na sexta', tom: '#C8EE3C' },
    configuracoes: { nome: 'Configurações', sit: 'Preferências e sistema', tom: '#9AA6B4' },
    laboratorio: { nome: 'Laboratório', sit: 'Ferramentas em teste', tom: '#E8C93A' }
  };
  var ORDEM = {
    escalante: ['escalas', 'visualizacao', 'peculio', 'instrucoes', 'minha-ficha', 'meu-voluntariado', 'estrutura', 'quiz', 'configuracoes', 'laboratorio'],
    novo: ['visualizacao', 'meu-voluntariado', 'minha-ficha', 'instrucoes', 'quiz', 'peculio', 'configuracoes', 'laboratorio']
  };
  var EVID = { nenhum: [], peculio: ['peculio'], dois: ['peculio', 'instrucoes'], missoes: ['missoes'], publicacoes: ['publicacoes'] };
  var ATE = { peculio: '20/12', instrucoes: '15/12', missoes: '18/12', publicacoes: '17/12' };

  var E = { perfil: 'escalante', evid: 'peculio', borda: 'proposta', foto: 'arte', luz: 'normal', nivel: 'gestor', sec: 'evid', sit: 'pend', per: '30', aba: 'mim', form: false };

  // ---------- os blocos ----------
  function carta(id, tam, o) {
    o = o || {};
    var m = MOD[id], comFoto = o.foto;
    var fundo = comFoto ? '<img src="' + comFoto + '" alt=""><span class="veu"></span>' : ARTE[id];
    var marca = o.evid ? '<span class="v5-evid-tag">' + ic(I.chama, '') .replace('class="ic"', 'class="ic" style="width:13px;height:13px"') + 'Em evidência até ' + ATE[id] + '</span>' : (o.marca ? '<span class="v5-marca">' + o.marca + '</span>' : '');
    return '<a class="v5-carta" href="#tela" style="--tom:' + m.tom + '"' + (o.evid ? ' data-fogo="volta"' : '') + '>' +
      '<span class="fundo" aria-hidden="true">' + fundo + ic(I[id], 'icone-grande') + '</span>' +
      (o.evid ? '<canvas class="fogo-fora" aria-hidden="true"></canvas><canvas class="fogo-dentro" aria-hidden="true"></canvas>' : '') +
      '<span class="txt"><span class="topo">' + ic(I[id]) + marca + '</span><span><b>' + m.nome + '</b><small>' + m.sit + '</small></span></span>' +
      '<span class="anel" aria-hidden="true"></span><span class="luz" aria-hidden="true"></span></a>';
  }
  function mosaico() {
    var ev = EVID[E.evid].filter(function (id) { return MOD[id]; });
    var resto = ORDEM[E.perfil].filter(function (id) { return ev.indexOf(id) < 0; });
    var foto = E.foto === 'foto' ? '../img/quartel.jpg' : null;
    var li = ev.map(function (id) { return '<li class="grande evid">' + carta(id, 'grande', { evid: true }) + '</li>'; });
    resto.forEach(function (id, i) {
      var tam = i === 0 ? 'grande' : i < 3 ? 'largo' : 'normal';
      li.push('<li class="' + tam + '">' + carta(id, tam, { foto: id === 'escalas' ? foto : null, marca: id === 'escalas' && E.perfil === 'escalante' ? 'Sua função' : '' }) + '</li>');
    });
    return '<ul class="v5-mosaico">' + li.join('') + '</ul>';
  }

  // ---------- as missões ----------
  var MISS = [
    { t: 'Preencher as 4 vagas abertas da escala de janeiro', o: 'Automática', p: 'até 20/12', s: 'pend', auto: true, d: 0 },
    { t: 'Conferir o efetivo do Natal', o: 'Do 1º Sgt NOGUEIRA', p: 'até 18/12', s: 'pend', d: 1 },
    { t: 'Atualizar o seu telefone na ficha', o: 'Automática', p: 'venceu em 10/12', s: 'atr', auto: true, d: 3 },
    { t: 'Entregar o relatório da instrução de salvamento', o: 'Do Cap MOURA', p: 'venceu em 12/12', s: 'atr', d: 2 },
    { t: 'Ler a nota sobre o uso do desencarcerador', o: 'Do 2º Sgt PAIVA', p: 'cumprida hoje, às 9h', s: 'ok', h24: true, d: 0 },
    { t: 'Responder a enquete dos destaques', o: 'Automática', p: 'cumprida ontem, às 17h', s: 'ok', h24: true, auto: true, d: 1 },
    { t: 'Revisar a lista de voluntários de dezembro', o: 'Do 1º Sgt NOGUEIRA', p: 'cumprida em 05/12', s: 'ok', d: 8 },
    { t: 'Assinar o termo de cautela do rádio', o: 'Do Cap MOURA', p: 'cumprida em 20/11', s: 'ok', d: 23 }
  ];
  var ENVIADAS = [
    { t: 'Conferir o efetivo do Natal', p: 'até 18/12', feitas: 3, total: 8 },
    { t: 'Ler a nota sobre o EPI novo', p: 'até 22/12', feitas: 11, total: 14 }
  ];
  function colMissoes() {
    var ev = E.evid === 'missoes', pend = MISS.filter(function (m) { return m.s !== 'ok'; }), feitas = MISS.filter(function (m) { return m.h24; });
    return '<section class="v5-col miss v5-painel' + (ev ? ' evid' : '') + '" aria-labelledby="v5-miss-t"' + (ev ? ' data-fogo="topo"' : '') + '>' + (ev ? '<canvas class="fogo-fora" aria-hidden="true"></canvas>' : '') +
      '<div class="corpo"><header><h2 id="v5-miss-t">Missões</h2><span class="v5-losango">' + pend.length + '</span>' + (ev ? '<span class="v5-evid-tag">Em evidência até ' + ATE.missoes + '</span>' : '<a href="#missoes">Nova missão</a>') + '</header>' +
      '<ul>' + pend.map(function (m) { return '<li class="v5-miss"><b>' + m.t + '</b><small>' + m.o + ' · ' + (m.s === 'atr' ? '<span class="atr">Atrasada</span> ' : '') + m.p + '</small>' + (m.auto ? '' : '<button type="button">Marcar como cumprida</button>') + '</li>'; }).join('') + '</ul>' +
      '<div class="v5-feitas"><h3>Cumpridas nas últimas 24 horas</h3><ul>' + feitas.map(function (m) { return '<li><i>Cumprida</i><span>' + m.t + '</span></li>'; }).join('') + '</ul></div>' +
      '<a class="v5-ver" href="#missoes">Ver todas as missões</a></div></section>';
  }
  function colPublicacoes() {
    var ev = E.evid === 'publicacoes';
    var P = [['Escala de Natal e Ano-Novo: como pedir permuta', 'Do 2º GB · ontem', 'linear-gradient(135deg,#8E1B1B,#2a0b0b)'], ['Resultado do quiz de novembro', 'Da 1ª SB · 10/12', 'linear-gradient(135deg,#3C5F9C,#141e33)'], ['Treinamento de altura na quinta, às 8h', 'Da 1ª SB · 08/12', 'linear-gradient(135deg,#2F8F5B,#0f2a1c)']];
    return '<section class="v5-col pub v5-painel' + (ev ? ' evid' : '') + '" aria-labelledby="v5-pub-t"' + (ev ? ' data-fogo="topo"' : '') + '>' + (ev ? '<canvas class="fogo-fora" aria-hidden="true"></canvas>' : '') +
      '<div class="corpo"><header><h2 id="v5-pub-t">Publicações</h2>' + (ev ? '<span class="v5-evid-tag">Em evidência até ' + ATE.publicacoes + '</span>' : '<a href="#tela">Publicar</a>') + '</header>' +
      '<ul>' + P.map(function (p) { return '<li class="v5-pub"><span class="capa" style="--capa:' + p[2] + '"></span><span><b>' + p[0] + '</b><small>' + p[1] + '</small></span></li>'; }).join('') + '</ul>' +
      '<a class="v5-ver" href="#tela">Ver todas as publicações</a></div></section>';
  }

  // ---------- a tela inicial ----------
  function tela(el) {
    var novo = E.perfil === 'novo';
    var servs = [['qua', 16, 'Pronto', '#2F8F5B', '8h às 8h', 'ABT, chefe'], ['dom', 20, 'JES', '#6E56A8', '7h às 19h', 'Diária'], ['qui', 24, 'Pronto', '#2F8F5B', '8h às 8h', 'ABT, chefe']];
    el.innerHTML = '<div class="v5' + (E.borda === 'hoje' ? ' hoje-borda' : '') + '">' +
      '<div class="v5-alto"><div class="v5-saud"><div class="quem"><span class="foto" aria-hidden="true">' + (novo ? 'TA' : 'BA') + '</span><div><p class="data">Domingo, 13 de dezembro</p><h2>Boa tarde, ' + (novo ? 'Sd TAVARES' : '2º Sgt BARRETO') + '</h2></div></div>' +
        '<label class="v5-busca">' + ic(I.busca) + '<span>Buscar militar, módulo ou escala</span></label></div>' +
        '<aside class="v5-avisos" aria-labelledby="' + el.dataset.v5Tela + '-av"><h3 id="' + el.dataset.v5Tela + '-av">Avisos <span class="n">2</span></h3><ul><li><b>Expediente reduzido no dia 24</b><small>Do 2º GB, até 24/12</small></li><li><b>Viatura ABT 2 em manutenção até quarta</b><small>Da 1ª SB, até 16/12</small></li></ul></aside></div>' +
      '<section class="v5-secao" aria-label="Seus próximos serviços"><h2>Seus próximos serviços</h2><div class="v5-servs">' + servs.map(function (s) { return '<div class="v5-serv" style="--cor:' + s[3] + '"><span class="dia"><small>' + s[0] + '</small><b>' + s[1] + '</b></span><span class="o">' + s[2] + ' · ' + s[5] + '</span><span class="h">' + s[4] + '</span></div>'; }).join('') + '</div></section>' +
      '<section class="v5-secao" aria-label="Links úteis"><h2>Links úteis</h2><div class="v5-links">' + [['sei', 'SEI'], ['portal', 'Portal CBMPE'], ['mail', 'E-mail'], ['tel', 'Telefones']].map(function (l) { return '<a class="v5-link" href="#tela"><span>' + ic(I[l[0]]) + '</span>' + l[1] + '</a>'; }).join('') + '</div></section>' +
      '<div class="v5-colunas">' + colMissoes() + '<nav class="v5-cent" aria-label="Módulos"><h2>Módulos</h2>' + mosaico() + '</nav>' + colPublicacoes() + '</div>' +
      '<section class="v5-secao" aria-label="Gestão à vista"><h2>Gestão à vista</h2><div class="v5-vista"><div><b>42</b><small>de serviço hoje</small></div><div><b>6</b><small>vagas abertas em janeiro</small></div><div><b>9</b><small>afastados hoje</small></div><div><b>3</b><small>aniversariantes na semana</small></div></div></section>' +
      '<footer class="v5-rodape"><span>Sistema de Escalas 2º GB</span><span>Som e vibração: ligados</span><span>Sair</span></footer>' +
    '</div>';
  }

  // ---------- os blocos de perto ----------
  function perto() {
    if (!document.querySelector('[data-v5-perto]')) return; // a prancha dos temas reusa só a tela
    var luz = E.luz === 'pouca' ? ' pouca-luz' : '';
    var tres = function () { return '<ul class="v5-mosaico"><li class="largo">' + carta('escalas', 'largo') + '</li><li>' + carta('instrucoes', 'normal') + '</li><li>' + carta('minha-ficha', 'normal') + '</li><li>' + carta('quiz', 'normal') + '</li><li>' + carta('configuracoes', 'normal') + '</li></ul>'; };
    document.querySelector('[data-v5-perto]').innerHTML =
      '<figure><div class="v5 hoje-borda' + luz + '"><h3>Como está hoje</h3>' + tres() + '</div><figcaption class="v5-leg">Sem contorno: o bloco quase some no fundo.</figcaption></figure>' +
      '<figure><div class="v5' + luz + '"><h3>Proposta</h3>' + tres() + '</div><figcaption class="v5-leg">O anel claro por dentro do chanfro, o fio de luz no alto e o tom do módulo.</figcaption></figure>';
    document.querySelector('[data-v5-artes]').innerHTML = '<div class="v5' + luz + '"><h3 style="margin-bottom:10px;font:600 var(--t17)/22px var(--cond)">As artes dos módulos</h3><ul class="v5-mosaico">' +
      Object.keys(MOD).map(function (id) { return '<li>' + carta(id, 'normal') + '</li>'; }).join('') + '</ul></div>';
  }

  // ---------- a tela de Missões ----------
  var PER = { '7': 7, '30': 30, mes: 13, todo: 999 };
  function missoes() {
    var el = document.querySelector('[data-v5-missoes]'); if (!el) return;
    var no = MISS.filter(function (m) { return m.d <= PER[E.per]; });
    var cabe = function (m, s) { return s === 'todas' || m.s === s || (s === 'pend' && m.s === 'atr'); };
    var conta = function (s) { return no.filter(function (m) { return cabe(m, s); }).length; };
    var lista = no.filter(function (m) { return cabe(m, E.sit); });
    var SEL = { pend: ['pend', 'Pendente'], atr: ['atr', 'Atrasada'], ok: ['ok', 'Cumprida'] };
    var corpo = E.aba === 'mim'
      ? '<div class="v5-filtros"><div><span class="rot" id="v5-ms">Situação</span><span class="v5-seg" role="group" aria-labelledby="v5-ms">' + [['pend', 'Pendentes'], ['atr', 'Atrasadas'], ['ok', 'Cumpridas'], ['todas', 'Todas']].map(function (o) { return '<button type="button" data-v5="sit:' + o[0] + '" aria-pressed="' + (E.sit === o[0]) + '">' + o[1] + '<span>' + conta(o[0]) + '</span></button>'; }).join('') + '</span></div>' +
        '<div><label class="rot" for="v5-mp">Período</label><select id="v5-mp" data-v5-sel="per">' + [['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['mes', 'Este mês'], ['todo', 'Todo o período']].map(function (o) { return '<option value="' + o[0] + '"' + (E.per === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div></div>' +
        (lista.length ? '<ul class="v5-lista">' + lista.map(function (m) {
          return '<li><b>' + m.t + '</b><span class="acao">' + (m.s === 'ok' ? '' : m.auto ? '<a class="botao secundario" href="#missoes" style="min-height:32px;font-size:var(--t13)">Resolver</a>' : '<button type="button" class="botao secundario" style="min-height:32px;font-size:var(--t13)">Marcar como cumprida</button>') + '</span>' +
            '<small><span class="v5-selo ' + SEL[m.s][0] + '">' + SEL[m.s][1] + '</span><span>' + m.o + '</span><span>' + m.p + '</span></small></li>';
        }).join('') + '</ul>' : '<p class="v5-lista v5-vazio">Nenhuma missão nesta situação e neste período.</p>')
      : '<ul class="v5-lista">' + ENVIADAS.map(function (m) { return '<li><b>' + m.t + '</b><span class="acao"><button type="button" class="botao discreto" style="min-height:32px;font-size:var(--t13)">Ver quem falta</button></span><small><span>' + m.p + '</span><span>' + m.feitas + ' de ' + m.total + ' cumpriram</span><span class="v5-barra" aria-hidden="true"><i style="width:' + Math.round(m.feitas / m.total * 100) + '%"></i></span></small></li>'; }).join('') + '</ul>';
    el.innerHTML = '<div class="v5-titulo"><h3>Missões</h3><button type="button" class="botao principal">Nova missão</button></div>' +
      '<nav class="mf-grupo" aria-label="De quem" style="margin-bottom:14px"><span class="v5-seg">' + [['mim', 'Para mim'], ['cad', 'Que cadastrei']].map(function (o) { return '<button type="button" data-v5="aba:' + o[0] + '" aria-pressed="' + (E.aba === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</span></nav>' + corpo;
  }

  // ---------- as Configurações ----------
  var SIST = [['postos', 'Patentes'], ['funcoes', 'Funções do militar'], ['situacoes', 'Situações do militar'], ['tipos', 'Tipos de afastamento'], ['travas', 'Travas'], ['quem', 'Quem vê o quê'], ['evid', 'Módulos em evidência', true], ['imgs', 'Imagens dos módulos', true]];
  var EVIDS = [{ m: 'Pecúlio Digital', ate: '20/12/2026', por: '1º Sgt NOGUEIRA', de: '1ª SB' }, { m: 'Instruções', ate: '15/12/2026', por: '1º Sgt NOGUEIRA', de: '1ª SB' }, { m: 'Publicações', ate: '17/12/2026', por: 'Cap MOURA', de: '2º GB', herdada: true }];
  function cfg() {
    var el = document.querySelector('[data-v5-cfg]'), gestor = E.nivel === 'gestor'; if (!el) return;
    var sec = gestor ? E.sec : 'pref';
    var bt = function (v, n, novo) { return '<li><button type="button" data-v5="sec:' + v + '"' + (sec === v ? ' aria-current="page"' : '') + '>' + n + (novo ? '<span class="novo">Nova</span>' : '') + '</button></li>'; };
    var menu = '<nav class="v5-menu" aria-label="Seção das configurações"><div><h4>Minhas preferências</h4><ul>' + bt('pref', 'Preferências') + '</ul></div>' +
      (gestor ? '<div><h4>Configurações do Sistema</h4><ul>' + SIST.map(function (s) { return bt(s[0], s[1], s[2]); }).join('') + '</ul></div><p class="sai">As Enquetes passam para as configurações dos Destaques.</p>' : '') + '</nav>';
    var c;
    if (sec === 'pref') {
      c = '<section class="v5-sec"><h4>Preferências</h4><p>Valem só para você, neste aparelho e nos outros em que você entrar.</p>' +
        '<div class="v5-pref"><span class="rot" id="v5-tema">Tema</span><span class="v5-seg" role="group" aria-labelledby="v5-tema"><button type="button" aria-pressed="true">Padrão</button><button type="button" aria-pressed="false">Claro</button><button type="button" aria-pressed="false">Escuro</button></span><span class="ajuda">Pedido à parte (item 195): o desenho está na prancha "Temas claro e escuro".</span></div>' +
        '<div class="v5-pref"><label class="marcar"><input type="checkbox" checked><span>Animação de entrada</span></label><span class="ajuda">A animação do login até a tela inicial. Como hoje.</span></div>' +
        '<div class="v5-pref"><label class="marcar"><input type="checkbox" checked><span>Som e vibração</span></label><span class="ajuda">Ao entrar num módulo e ao cumprir uma missão. Como hoje.</span></div></section>';
    } else if (sec === 'evid') {
      c = '<section class="v5-sec"><div class="v5-titulo" style="margin:0"><h4 style="margin-right:auto">Módulos em evidência</h4>' + (E.form ? '' : '<button type="button" class="botao principal" data-v5="form:1">Pôr em evidência</button>') + '</div>' +
        '<p>O bloco do módulo pega fogo e sobe para o alto da tela inicial de quem está na 1ª SB e nas unidades de baixo, até a data escolhida. Em Missões e Publicações, pega fogo o alto da coluna.</p>' +
        (E.form ? '<div class="v5-form"><div><label class="rot" for="v5-em">Módulo</label><select id="v5-em"><option>Confecção de escalas</option><option>Visualização de escalas</option><option>Meu voluntariado</option><option>Minha ficha</option><option>Quiz</option><option>Missões</option><option>Publicações</option></select></div><div><label class="rot" for="v5-ea">Até</label><input type="date" id="v5-ea" value="2026-12-31"></div><span style="display:flex;gap:8px;margin-left:auto"><button type="button" class="botao secundario" data-v5="form:0">Cancelar</button><button type="button" class="botao principal" data-v5="form:0">Pôr em evidência</button></span></div>' : '') +
        '<table class="v5-tabela"><thead><tr><th>Módulo</th><th>Até</th><th>Quem pôs</th><th><span class="so-leitor">Ação</span></th></tr></thead><tbody>' +
        EVIDS.map(function (x) { return '<tr' + (x.herdada ? ' class="herdada"' : '') + '><td><span class="v5-selo fogo">Em evidência</span> ' + x.m + (x.herdada ? '<small>Do 2º GB: só lá dá para tirar</small>' : '') + '</td><td>' + x.ate + '</td><td>' + x.por + '</td><td style="text-align:right">' + (x.herdada ? '' : '<button type="button" class="botao discreto" style="min-height:32px;font-size:var(--t13)">Tirar da evidência</button>') + '</td></tr>'; }).join('') + '</tbody></table></section>';
    } else if (sec === 'imgs') {
      var IM = [['escalas', 'foto', '../img/quartel.jpg', 'Foto da 1ª SB', 'posta por 1º Sgt NOGUEIRA em 02/12'], ['instrucoes', 'foto', '../img/combate.jpg', 'Foto do 2º GB', 'vem da unidade de cima'], ['peculio', 'arte'], ['visualizacao', 'arte'], ['meu-voluntariado', 'arte'], ['minha-ficha', 'arte']];
      c = '<section class="v5-sec"><h4>Imagens dos módulos</h4><p>Troque a arte de um módulo pela foto da unidade. A foto vale para as unidades de baixo que não puseram a sua.</p><div class="v5-imgs">' +
        IM.map(function (x) {
          var de = x[1] === 'foto' ? '<b>' + x[3] + '</b>, ' + x[4] : '<b>Arte do sistema</b>';
          var ac = x[1] === 'foto' && x[3] === 'Foto da 1ª SB' ? '<button type="button" class="botao secundario">Trocar a foto</button><button type="button" class="botao discreto">Voltar à arte</button>' : '<button type="button" class="botao secundario">Pôr a foto da 1ª SB</button>';
          return '<div class="v5-img"><div class="mini v5" style="padding:0;border:0">' + carta(x[0], 'normal', { foto: x[1] === 'foto' ? x[2] : null }) + '</div><p class="de">' + de + '</p><div class="acoes">' + ac + '</div></div>';
        }).join('') + '</div></section>';
    } else {
      var nome = SIST.filter(function (s) { return s[0] === sec; })[0][1];
      c = '<section class="v5-sec"><h4>' + nome + '</h4><p>Como hoje: só muda de lugar, para o bloco Configurações do Sistema.</p></section>';
    }
    el.innerHTML = '<div class="v5-titulo"><h3>Configurações</h3></div><div class="v5-cfg">' + menu + c + '</div>';
  }

  // ---------- o fogo (o mesmo da carta da enquete); "topo" acende só o alto da coluna ----------
  var TINTAS = null;
  function tintas() {
    if (TINTAS) return TINTAS;
    var faz = function (pontos) { var c = document.createElement('canvas'); c.width = c.height = 64; var g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); pontos.forEach(function (p) { gr.addColorStop(p[0], p[1]); }); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c; };
    TINTAS = { q: faz([[0, 'rgba(255,246,205,1)'], [.4, 'rgba(255,196,70,.7)'], [1, 'rgba(255,150,30,0)']]), l: faz([[0, 'rgba(255,168,48,1)'], [.45, 'rgba(255,96,22,.6)'], [1, 'rgba(230,60,10,0)']]), v: faz([[0, 'rgba(226,58,24,.9)'], [.5, 'rgba(140,26,10,.45)'], [1, 'rgba(90,10,5,0)']]) };
    return TINTAS;
  }
  var raf = 0, ult = 0;
  function fogo() {
    if (raf || calmo()) return;
    var T = tintas(), M = 26, r = Math.random;
    function passo(agora) {
      var alvos = document.querySelectorAll('[data-fogo]');
      if (!alvos.length) { raf = 0; return; }
      raf = requestAnimationFrame(passo);
      var dt = Math.min(.05, (agora - ult) / 1000 || .016); ult = agora;
      alvos.forEach(function (el) {
        var b = el.getBoundingClientRect(); if (b.bottom < -80 || b.top > innerHeight + 80) return;
        var topo = el.dataset.fogo === 'topo', w = el.clientWidth, h = topo ? 90 : el.clientHeight, k = Math.max(.7, Math.min(1.1, w / 300));
        var p = el._p || (el._p = []), fora = el.querySelector(':scope > .fogo-fora'), dentro = el.querySelector(':scope > .fogo-dentro');
        if (!fora) return;
        if (fora.width !== w + 2 * M || fora.height !== h + 2 * M) { fora.width = w + 2 * M; fora.height = h + 2 * M; fora.style.cssText = 'left:' + (-M) + 'px;top:' + (-M) + 'px;width:' + (w + 2 * M) + 'px;height:' + (h + 2 * M) + 'px'; }
        if (dentro && (dentro.width !== w || dentro.height !== h)) { dentro.width = w; dentro.height = h; }
        var volta = topo ? w + 2 * h * .6 : 2 * (w + h), i;
        for (i = Math.floor(volta * .4 * dt + r()); i > 0; i--) {
          var d = r() * volta, x, y, nx = 0, ny = 0;
          if (topo) { if (d < w) { x = d; y = 0; ny = -1; } else if (d < w + h * .6) { x = 0; y = d - w; nx = -1; } else { x = w; y = d - w - h * .6; nx = 1; } }
          else if (d < w) { x = d; y = 0; ny = -1; } else if (d < w + h) { x = w; y = d - w; nx = 1; } else if (d < 2 * w + h) { x = d - w - h; y = h; ny = 1; } else { x = 0; y = d - 2 * w - h; nx = -1; }
          var lingua = .5 + .5 * Math.sin(d * .06 + agora / 300) * Math.sin(d * .021 - agora / 520 + 1.3);
          p.push({ tp: 'c', x: x - nx * 2, y: y - ny * 2, vx: nx * (3 + r() * 9), vy: ny * (3 + r() * 9) - (10 + 26 * lingua) * k, r: (5 + r() * 5) * k, vida: .3 + .35 * lingua + r() * .15, i: 0, f: r() * 6 });
        }
        if (dentro && r() < 4.5 * dt) p.push({ tp: 'b', x: w * (.08 + r() * .84), y: h * (.45 + r() * .5), vx: -8 + r() * 16, vy: -(22 + r() * 40), r: 1.1 + r() * 1.3, vida: 1.6 + r() * 1.8, i: 0, f: r() * 6 });
        el._p = p.filter(function (q) { q.i += dt; if (q.i >= q.vida) return false; q.x += (q.vx + Math.sin(q.i * 7 + q.f) * (q.tp === 'b' ? 14 : 6)) * dt; q.y += q.vy * dt; return true; });
        [[fora, M, false], [dentro, 0, true]].forEach(function (par) {
          if (!par[0]) return;
          var g = par[0].getContext('2d'), o = par[1];
          g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, par[0].width, par[0].height); g.setTransform(1, 0, 0, 1, o, o); g.globalCompositeOperation = 'lighter';
          el._p.forEach(function (q) {
            var f = q.i / q.vida;
            if (q.tp === 'c') { var rr = q.r * (1 - f * .6); g.globalAlpha = Math.pow(1 - f, 1.2) * (par[2] ? .2 : .34); g.drawImage(f < .2 ? T.q : f < .55 ? T.l : T.v, q.x - rr, q.y - rr * 1.5, rr * 2, rr * 3); }
            else if (par[2]) { g.globalAlpha = Math.sin(Math.PI * Math.min(1, f * 1.15)) * (.75 + .25 * Math.sin(q.i * 18 + q.f)); g.drawImage(T.q, q.x - q.r * 2, q.y - q.r * 2, q.r * 4, q.r * 4); }
          });
          g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        });
      });
    }
    ult = performance.now(); raf = requestAnimationFrame(passo);
  }

  // ---------- as escolhas ----------
  var GRUPOS = {
    tela: [['perfil', 'Quem entra', [['escalante', 'Escalante, com o uso de 30 dias'], ['novo', 'Militar novo, na ordem padrão']]],
      ['evid', 'Em evidência', [['nenhum', 'Nenhum'], ['peculio', 'Pecúlio'], ['dois', 'Pecúlio e Instruções'], ['missoes', 'Missões'], ['publicacoes', 'Publicações']]],
      ['borda', 'Borda dos blocos', [['hoje', 'Como está hoje'], ['proposta', 'Proposta']]],
      ['foto', 'Confecção de escalas', [['arte', 'Arte do sistema'], ['foto', 'Foto da unidade']]]],
    blocos: [['luz', 'Luz da tela', [['normal', 'Normal'], ['pouca', 'Pouca luz']]]],
    temas: [['evid', 'Em evidência', [['nenhum', 'Nenhum'], ['peculio', 'Pecúlio'], ['missoes', 'Missões']]], ['foto', 'Confecção de escalas', [['arte', 'Arte do sistema'], ['foto', 'Foto da unidade']]]],
    cfg: [['nivel', 'Quem abre', [['gestor', 'Gestor da 1ª SB'], ['comum', 'Militar sem nível de acesso']]]]
  };
  function escolhas() {
    document.querySelectorAll('[data-v5-escolhas]').forEach(function (el) {
      el.innerHTML = GRUPOS[el.dataset.v5Escolhas].map(function (gr) {
        return '<div class="mf-grupo" role="radiogroup" aria-label="' + gr[1] + '"><span class="rot">' + gr[1] + '</span>' + gr[2].map(function (o) { return '<button type="button" role="radio" aria-checked="' + (E[gr[0]] === o[0]) + '" data-v5="' + gr[0] + ':' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>';
      }).join('');
    });
  }
  function tudo() {
    escolhas();
    document.querySelectorAll('[data-v5-tela]').forEach(tela);
    perto(); missoes(); cfg(); fogo();
  }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-v5]'); if (!t) return;
    var p = t.dataset.v5.split(':'); E[p[0]] = p[0] === 'form' ? p[1] === '1' : p[1];
    if (p[0] === 'sec') E.form = false;
    tudo();
  });
  document.addEventListener('change', function (ev) { var t = ev.target.closest('[data-v5-sel]'); if (!t) return; E[t.dataset.v5Sel] = t.value; missoes(); });
  tudo();
})();
