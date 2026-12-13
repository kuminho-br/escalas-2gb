// Funções padrão do Pronto e "Zerar escala" (item 196, 13/12/2026). Nomes e matrículas são inventados.
// Peças: a barra da Escala do mês, a tela das funções padrão (computador e celular), as listas abertas, a prévia da pré-escala e a confirmação de zerar.
(function () {
  'use strict';
  var IC = {
    info: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/></svg>',
    volta: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
    seta: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    lamp: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2z"/></svg>',
    fecha: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    esq: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
    dir: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>'
  };
  var E = { versao: 'proposta', situacao: 'rascunho', inicio: 'copiado', previa: 'proposta', zerar: 'confirmar' };

  // as guarnições do Pronto na escala Ordinário; o Salvamento só tem o turno A
  var G = [
    { id: 'abt', nome: 'Incêndio', sigla: 'ABT', fn: [['chefe', 'Chefe', 1], ['mot', 'Motorista', 1, 'D'], ['cl', 'Chefe de Linha', 1], ['al', 'Auxiliar de Linha', 1]] },
    { id: 'ar', nome: 'Resgate', sigla: 'AR', fn: [['chefe', 'Chefe', 1], ['mot', 'Motorista', 1, 'C'], ['res', 'Resgatista', 1]] },
    { id: 'absa', nome: 'Salvamento', sigla: 'ABSA', so: 'A', fn: [['chefe', 'Chefe', 1], ['mot', 'Motorista', 1, 'B'], ['sv', 'Salva-vidas', 2]] },
    { id: 'apoio', nome: 'Apoio Aquartelado', fn: [['adj', 'Adjunto de dia', 1], ['desp', 'Despachante', 1]] }
  ];
  var gu = function (id) { return G.filter(function (g) { return g.id === id; })[0]; };
  var fu = function (g, f) { return gu(g).fn.filter(function (x) { return x[0] === f; })[0]; };
  var ORDEM_CNH = ['B', 'C', 'D', 'E'];
  // a hierarquia do CTB: A é isolada; B, C, D e E habilitam as de baixo, em cadeia
  function habilita(tem, pede) {
    if (!pede) return true;
    if (!tem) return false;
    if (tem === 'A' || pede === 'A') return tem === pede;
    return ORDEM_CNH.indexOf(tem) >= ORDEM_CNH.indexOf(pede);
  }

  // as equipes, na ordem do ciclo; dentro, do mais antigo ao mais moderno. "dez": o padrão de dezembro, copiado para janeiro
  var M = function (id, pat, nm, mt, cnh, dez, af) { return { id: id, pat: pat, nm: nm, mt: mt, cnh: cnh, dez: dez, af: af }; };
  var EQ = [
    { nome: 'ALFA', mil: [
      M('a1', '1º Sgt', 'NOGUEIRA', '102707-4', 'B', ['apoio', 'adj']),
      M('a2', '2º Sgt', 'BARRETO', '102300-0', 'B', ['abt', 'chefe']),
      M('a3', '3º Sgt', 'MEDEIROS', '102633-7', 'C', ['ar', 'chefe']),
      M('a4', 'Cb', 'MORAES', '102411-1', 'D', ['abt', 'mot']),
      M('a5', 'Sd', 'TAVARES', '102596-6', 'C', ['ar', 'mot']),
      M('a6', 'Sd', 'ANA BEATRIZ', '102559-3', 'B', ['abt', 'cl']),
      M('a7', 'Sd', 'PINTO', '102485-5', null, ['abt', 'al']),
      M('a8', 'Sd', 'FONSECA', '102744-8', 'B', ['ar', 'res'])
    ] },
    { nome: 'BRAVO', mil: [
      M('b1', '1º Sgt', 'CARDOSO', '102118-3', 'D', ['apoio', 'adj'], { txt: 'férias de 1 a 15/1', inicio: true }),
      M('b2', '2º Sgt', 'PAIVA', '102205-6', 'C', ['abt', 'chefe']),
      M('b3', '3º Sgt', 'SAMPAIO', '102342-1', 'D', ['ar', 'chefe']),
      M('b4', 'Cb', 'LUIZ FERNANDO', '102670-0', 'B', ['absa', 'mot']),
      M('b5', 'Cb', 'BRANDÃO', '102781-1', 'D', ['abt', 'mot']),
      M('b6', 'Sd', 'GALVÃO', '102818-2', 'C', ['absa', 'sv']),
      M('b7', 'Sd', 'VIANA', '102867-0', 'C', ['ar', 'mot'], { txt: 'curso de 18 a 22/1' }),
      M('b8', 'Sd', 'MACEDO', '102855-9', null, null)
    ] },
    { nome: 'CHARLIE', mil: [
      M('c1', '2º Sgt', 'QUEIROZ', '102231-9', 'C', ['apoio', 'adj']),
      M('c2', '3º Sgt', 'RAMALHO', '102379-2', 'B', ['abt', 'chefe']),
      M('c3', '3º Sgt', 'TEIXEIRA', '102398-5', 'D', ['ar', 'chefe']),
      M('c4', 'Cb', 'LACERDA', '102452-7', 'D', ['abt', 'mot']),
      M('c5', 'Sd', 'AMORIM', '102611-4', 'C', ['ar', 'mot']),
      M('c6', 'Sd', 'REBOUÇAS', '102729-8', null, ['abt', 'cl'])
    ] },
    { nome: 'DELTA', mil: [
      M('d1', '1º Sgt', 'PRADO', '102143-0', 'E', ['apoio', 'adj']),
      M('d2', '2º Sgt', 'FALCÃO', '102266-2', 'B', ['abt', 'chefe']),
      M('d3', 'Cb', 'BEZERRA', '102437-9', 'E', ['abt', 'mot']),
      M('d4', 'Cb', 'DANTAS', '102508-1', 'B', ['ar', 'mot']),
      M('d5', 'Sd', 'SIQUEIRA', '102652-3', 'B', ['absa', 'mot']),
      M('d6', 'Sd', 'LEMOS', '102797-6', null, ['ar', 'res'])
    ] }
  ];
  var TODOS = []; EQ.forEach(function (e) { e.mil.forEach(function (m) { m.eq = e; TODOS.push(m); }); });
  var porId = {}; TODOS.forEach(function (m) { porId[m.id] = m; });

  // o estado da tela: o padrão de cada militar e se é a sugestão de adjunto
  var INI = {}, P = {}, SUG = {};
  function comecar() {
    INI = {}; SUG = {};
    EQ.forEach(function (e) {
      e.mil.forEach(function (m) { INI[m.id] = E.inicio === 'copiado' && m.dez && !(m.af && m.af.inicio && m.dez[1] === 'adj') ? m.dez.slice() : null; });
      var adj = e.mil.filter(function (m) { return !(m.af && m.af.inicio); })[0];
      // a sugestão: o mais antigo que não está afastado no início do mês; quem tinha o adjunto copiado e não é ele perde o padrão
      e.mil.forEach(function (m) { if (m !== adj && INI[m.id] && INI[m.id][1] === 'adj') INI[m.id] = null; });
      if (!INI[adj.id] || INI[adj.id][1] !== 'adj') { INI[adj.id] = ['apoio', 'adj']; SUG[adj.id] = true; }
      else if (E.inicio === 'primeiro') SUG[adj.id] = true;
    });
    P = {}; for (var k in INI) P[k] = INI[k] ? INI[k].slice() : null;
    salvo = false; sair = false; fechada = false;
    ABERTA = {}; EQ.forEach(function (e) { ABERTA[e.nome] = pede(e).length > 0; });
  }
  var salvo = false, sair = false, fechada = false, ABERTA = {};
  // a equipe abre sozinha quando tem algo a ver: alguém sem padrão ou um padrão que pede uma CNH que o militar não tem
  function pede(e) {
    var sem = e.mil.filter(function (m) { return !P[m.id] || !P[m.id][1]; }).length;
    var cnh = e.mil.filter(function (m) { var p = P[m.id]; return p && p[1] && !habilita(m.cnh, fu(p[0], p[1])[3]); }).length;
    var out = [];
    if (sem) out.push(sem === 1 ? '1 sem padrão' : sem + ' sem padrão');
    if (cnh) out.push(cnh === 1 ? '1 aviso de CNH' : cnh + ' avisos de CNH');
    return out;
  }
  var igual = function (a, b) { return (!a && !b) || (a && b && a[0] === b[0] && a[1] === b[1]); };
  var mudancas = function () { return TODOS.filter(function (m) { return !igual(P[m.id], INI[m.id]); }).length; };
  function ocupadas(m, g, f) { return m.eq.mil.filter(function (o) { return o !== m && P[o.id] && P[o.id][0] === g && P[o.id][1] === f; }).length; }
  function motivo(m, g, f) {
    var x = fu(g, f);
    if (!habilita(m.cnh, x[3])) return 'pede CNH ' + x[3];
    var n = ocupadas(m, g, f);
    if (n >= x[2]) return 'cheia, ' + n + ' de ' + x[2];
    return null;
  }
  var rotG = function (g) { return g.nome + (g.sigla ? ' (' + g.sigla + ')' : '') + (g.so ? ', só turno ' + g.so : ''); };

  // ---------- a barra ----------
  var SIT = {
    rascunho: { mes: 'janeiro de 2027', estado: ['Rascunho', 'Só quem monta esta escala a vê.'], resumo: [151, 186], zerar: null },
    comecou: { mes: 'dezembro de 2026', estado: ['Rascunho', 'Só quem monta esta escala a vê.'], resumo: [180, 186], zerar: 'Só dá para zerar antes de o mês começar.' },
    previa: { mes: 'janeiro de 2027', estado: ['Prévia', 'Prévia lançada em 12/12/2026 por 2º Sgt BARRETO. A sua unidade e as de baixo veem. Pode mudar até o dia do serviço.'], resumo: [151, 186], zerar: 'Só dá para zerar em rascunho. Esta escala já tem prévia.' },
    vazio: { mes: 'janeiro de 2027', estado: ['Rascunho', 'Só quem monta esta escala a vê.'], resumo: [0, 186], zerar: 'Nada para zerar: a pré-escala ainda não foi gerada neste mês.' },
    oficiais: { mes: 'janeiro de 2027', estado: ['Rascunho', 'Só quem monta esta escala a vê.'], resumo: [12, 31], zerar: null, oficiais: true }
  };
  function barra() {
    var s = SIT[E.situacao], prop = E.versao === 'proposta', ofi = s.oficiais;
    var bts = (prop && !ofi ? '<button type="button" class="botao secundario" data-ir="padroes">Funções padrão</button>' +
      '<button type="button" class="botao perigoso" data-ir="zerar"' + (s.zerar ? ' disabled aria-describedby="fp-motivo"' : '') + '>Zerar escala</button>' : '') +
      '<button type="button" class="botao principal" data-ir="previa">Gerar pré-escala</button>' +
      '<button type="button" class="botao secundario" aria-pressed="false">Ocultar guarnições completas</button>';
    var vaz = s.resumo[1] - s.resumo[0];
    document.querySelector('[data-fp-barra]').innerHTML =
      '<div class="fp-barra">' +
        '<div class="campo-b"><label class="rot" for="fp-escala">Escala</label><select id="fp-escala"><option>' + (ofi ? 'Oficiais' : 'Ordinário') + '</option></select></div>' +
        '<div class="campo-b"><span class="rot" id="fp-mes-r">Mês</span><span class="mes" role="group" aria-labelledby="fp-mes-r"><button type="button" aria-label="Mês anterior">' + IC.esq + '</button><output>' + s.mes + '</output><button type="button" aria-label="Próximo mês">' + IC.dir + '</button></span></div>' +
        '<p class="resumo">' + s.resumo[0] + ' de ' + s.resumo[1] + ' vagas obrigatórias preenchidas, <b>' + vaz + ' vazias</b></p>' +
        '<div class="acoes">' + bts + '</div>' +
      '</div>' +
      (prop && s.zerar && !ofi ? '<p class="fp-motivo" id="fp-motivo">' + IC.info + '<span>' + s.zerar + '</span></p>' : '') +
      '<div class="fp-estado"><b>' + s.estado[0] + '</b><span>' + s.estado[1] + '</span>' + (s.estado[0] === 'Rascunho' ? '<button type="button" class="botao secundario">Lançar prévia</button>' : '') + '<button type="button" class="botao secundario">Publicar</button></div>';
  }

  // ---------- a tela das funções padrão ----------
  function linha(m, pre) {
    var p = P[m.id], g = p && p[0], f = p && p[1], sid = pre + '-' + m.id;
    var og = '<option value="">Sem padrão</option>' + G.map(function (x) { return '<option value="' + x.id + '"' + (x.id === g ? ' selected' : '') + '>' + rotG(x) + '</option>'; }).join('');
    var of = g ? '<option value=""' + (f ? '' : ' selected') + '>Escolha a função</option>' + gu(g).fn.map(function (x) {
      var mot = x[0] === f ? null : motivo(m, g, x[0]);
      return '<option value="' + x[0] + '"' + (x[0] === f ? ' selected' : '') + (mot ? ' disabled' : '') + '>' + x[1] + (mot ? ' (' + mot + ')' : '') + '</option>';
    }).join('') : '<option>Sem função</option>';
    var dados = m.mt + ' · ' + (m.cnh ? 'CNH ' + m.cnh : 'sem CNH') + (m.af ? ' · <span class="af">' + m.af.txt + '</span>' : '');
    var x = g && f ? fu(g, f) : null;
    var nota = x && !habilita(m.cnh, x[3]) ? '<span class="fp-falta">Pede CNH ' + x[3] + '; no cadastro ele tem ' + (m.cnh || 'nenhuma') + '. Entra sem função até você trocar.</span>' : SUG[m.id] && igual(p, ['apoio', 'adj']) ? '<span class="fp-selo">' + IC.lamp + 'Sugestão: o mais antigo</span>' : (g && !f ? '<span class="fp-falta">Escolha a função, ou ele fica sem padrão.</span>' : '');
    return '<div class="fp-mil' + (!igual(p, INI[m.id]) ? ' mudou' : '') + '">' +
      '<div class="fp-quem"><b><small>' + m.pat + '</small>' + m.nm + '</b><span>' + dados + '</span></div>' +
      '<select id="' + sid + '-g" data-g="' + m.id + '" aria-label="Guarnição padrão de ' + m.pat + ' ' + m.nm + '"' + (g ? '' : ' class="sem"') + '>' + og + '</select>' +
      '<div class="fp-fn"><select id="' + sid + '-f" data-f="' + m.id + '" aria-label="Função padrão de ' + m.pat + ' ' + m.nm + '"' + (g ? (f ? '' : ' class="sem"') : ' disabled') + '>' + of + '</select>' + nota + '</div>' +
    '</div>';
  }
  function padroes() {
    var n = mudancas();
    document.querySelectorAll('[data-fp-padroes]').forEach(function (el) {
      var cel = el.dataset.fpPadroes === 'cel', pre = 'fp-' + el.dataset.fpPadroes;
      if (fechada) {
        el.innerHTML = '<div class="fp-fechada"><p>A janela fechou e a Escala do mês volta a ficar livre.</p>' + (salvo ? '<div class="aviso" role="status"><span class="dito">Padrões de janeiro salvos.</span></div>' : '') +
          '<button type="button" class="botao secundario" data-fp="abrir">Funções padrão</button></div>';
        return;
      }
      var copia = E.inicio === 'copiado'
        ? '<p class="fp-copia" role="status">' + IC.info + '<span><b>Copiado de dezembro.</b> O que você mudar aqui vale só para janeiro e para esta escala.</span></p>'
        : '<p class="fp-copia" role="status">' + IC.info + '<span><b>Primeiro mês com funções padrão.</b> Todos começam sem padrão, fora o adjunto de dia sugerido em cada equipe.</span></p>';
      var eqs = EQ.map(function (e) {
        var com = e.mil.filter(function (m) { return P[m.id] && P[m.id][1]; }).length, ab = ABERTA[e.nome], cid = pre + '-eq-' + e.nome;
        var marcas = pede(e).map(function (t) { return '<span class="fp-marca">' + t + '</span>'; }).join('');
        return '<section class="fp-equipe' + (ab ? ' aberta' : '') + '"><h4><button type="button" class="fp-eq-bt" data-eq="' + e.nome + '" aria-expanded="' + ab + '" aria-controls="' + cid + '">' + IC.seta +
            '<b>' + e.nome + '</b><span>' + e.mil.length + ' militares, ' + com + ' com função padrão</span>' + marcas + '</button></h4>' +
          '<div id="' + cid + '"' + (ab ? '' : ' hidden') + '><div class="fp-cols" aria-hidden="true"><span>Militar</span><span>Guarnição</span><span>Função</span></div>' +
            e.mil.map(function (m) { return linha(m, pre); }).join('') + '</div></section>';
      }).join('');
      var pe = sair
        ? '<p class="conta">Sair sem salvar? ' + (n === 1 ? 'A mudança se perde.' : 'As ' + n + ' mudanças se perdem.') + '</p><span class="ate-o-fim"><button type="button" class="botao secundario" data-fp="ficar">Continuar editando</button><button type="button" class="botao perigoso cheio" data-fp="sair">Sair sem salvar</button></span>'
        : '<p class="conta">' + (n ? (n === 1 ? '1 mudança sem salvar' : n + ' mudanças sem salvar') : 'Nenhuma mudança') + '</p><span class="ate-o-fim"><button type="button" class="botao secundario" data-fp="descartar"' + (n ? '' : ' disabled') + '>Descartar</button><button type="button" class="botao principal" data-fp="salvar"' + (n ? '' : ' disabled') + '>Salvar padrões</button></span>';
      var jan = '<div class="dialogo fp-jan" role="dialog" aria-modal="true" aria-labelledby="' + pre + '-t">' +
        '<header class="fp-jan-cab"><div><h4 id="' + pre + '-t">Funções padrão</h4><p class="fp-de">Ordinário, janeiro de 2027. A pré-escala põe cada militar nesta guarnição e nesta função nos turnos A e B do Pronto.</p></div>' +
          '<button type="button" class="botao discreto so-icone" data-fp="fechar" aria-label="Fechar">' + IC.fecha + '</button></header>' +
        '<div class="fp-jan-corpo">' + copia + eqs + '</div>' +
        '<footer class="fp-jan-pe' + (sair ? ' sair' : '') + '">' + pe + '</footer></div>';
      el.innerHTML = cel ? '<div class="fp-cel">' + jan + '</div>' : '<div class="fp-palco fp-palco-jan">' + jan + '</div>';
    });
  }

  // ---------- as listas abertas ----------
  function listas() {
    var m = porId.a7, g = 'abt';
    var lg = '<div class="lista-aberta" role="listbox" aria-label="Guarnição padrão">' +
      '<span role="option" aria-selected="false">Sem padrão</span>' +
      G.map(function (x) { return '<span role="option" aria-selected="' + (x.id === g) + '"' + (x.id === g ? ' class="e-passa"' : '') + '>' + rotG(x) + '</span>'; }).join('') + '</div>';
    var opF = function (mm, gg, sel) {
      return '<div class="lista-aberta" role="listbox" aria-label="Função padrão">' +
        '<span role="option" aria-selected="false">Escolha a função</span>' +
        gu(gg).fn.map(function (x) {
          var mot = x[0] === sel ? null : motivo(mm, gg, x[0]);
          return '<span role="option" aria-selected="' + (x[0] === sel) + '"' + (mot ? ' aria-disabled="true"' : '') + (x[0] === sel ? ' class="e-passa"' : '') + '>' + x[1] + (mot ? '<em>' + mot + '</em>' : '') + '</span>';
        }).join('') + '</div>';
    };
    var seletor = function (t) { return '<span class="seletor" aria-hidden="true"><span>' + t + '</span>' + IC.seta + '</span>'; };
    document.querySelector('[data-fp-listas]').innerHTML =
      '<div><div class="fp-tela"><h3>A guarnição</h3><p class="quem">Sd PINTO, ALFA</p>' + seletor('Incêndio (ABT)') + lg + '</div><p class="fp-leg">As quatro do Pronto no Ordinário. O Salvamento avisa que só tem o turno A; a pré-escala o põe sem função no B.</p></div>' +
      '<div><div class="fp-tela"><h3>A função</h3><p class="quem">Sd PINTO, ALFA, sem CNH, no Incêndio</p>' + seletor('Auxiliar de Linha') + opF(m, g, 'al') + '</div><p class="fp-leg">Motorista pede CNH D. Chefe e Chefe de Linha já são de BARRETO e ANA BEATRIZ.</p></div>' +
      '<div><div class="fp-tela"><h3>Duas vagas</h3><p class="quem">Cb LUIZ FERNANDO, BRAVO, CNH B, no Salvamento</p>' + seletor('Motorista') + opF(porId.b4, 'absa', 'mot') + '</div><p class="fp-leg">Salva-vidas tem duas vagas: com o GALVÃO, ainda cabe um.</p></div>';
  }

  // ---------- a prévia ----------
  function previa() {
    var prop = E.previa === 'proposta';
    var conta = prop
      ? '<div class="fp-conta"><p>Entram 248 serviços no turno do Pronto e 40 no expediente.</p><p>Na função padrão: 183. Sem função: 65, 8 deles de quem está sem padrão. <a href="#padroes">Funções padrão</a></p><p>16 dias com o adjunto de dia.</p></div>' +
        '<div class="fp-avisos" role="status"><h5>Entram sem função, por estes motivos</h5><ul>' +
          '<li><span><b>O Salvamento não tem o turno B.</b> Cb LUIZ FERNANDO, Sd GALVÃO e Sd SIQUEIRA entram sem função nos turnos B (24 serviços).</span></li>' +
          '<li><span><b>O Incêndio está inativo nos dias 6 e 22.</b> Os quatro da ABT da equipe do dia entram sem função (16 serviços).</span></li>' +
          '<li><span><b>Vaga já ocupada.</b> Dia 9, turno A: Motorista do Resgate já tem o Sd AMORIM, posto à mão. Sd TAVARES entra sem função.</span></li>' +
          '<li><span><b>Sem a CNH.</b> Cb DANTAS está como Motorista do Resgate, que pede CNH C, e no cadastro tem B (16 serviços).</span></li>' +
        '</ul><h5>Adjunto trocado</h5><ul>' +
          '<li><span>Dias 18 a 22: o 1º Sgt PRADO, adjunto padrão da DELTA, está afastado (Dispensa médica). O adjunto é o 2º Sgt FALCÃO.</span></li>' +
        '</ul></div>'
      : '<div class="fp-conta"><p>Entram 248 militares no turno do Pronto e 40 no expediente.</p><p>16 dias com o adjunto de dia.</p></div>';
    document.querySelector('[data-fp-previa]').innerHTML =
      '<div class="fp-palco"><div class="dialogo" role="dialog" aria-modal="false" aria-labelledby="fp-g-t">' +
        '<h4 id="fp-g-t">Gerar pré-escala</h4>' +
        '<p class="apoio">' + (prop ? 'Coloca a equipe de cada dia nos turnos do Pronto, cada um na sua função padrão, e o ADM no expediente dos dias úteis. Quem já está escalado não é mexido.' : 'Coloca a equipe de cada dia no turno do Pronto e o ADM no expediente dos dias úteis. Quem já está escalado não é mexido, e cada um vai para uma vaga depois, à mão.') + '</p>' +
        '<div class="campo-b"><label class="rot" for="fp-g-eq">Equipe do dia 1</label><select id="fp-g-eq"><option>ALFA</option><option>BRAVO</option><option>CHARLIE</option><option>DELTA</option></select><p class="ajuda">Pelo mês anterior, o dia 1 é da equipe ALFA.</p></div>' +
        conta +
        '<div class="acoes"><button type="button" class="botao secundario">Cancelar</button><button type="button" class="botao principal">Gravar pré-escala</button></div>' +
      '</div></div>';
  }

  // ---------- zerar ----------
  function zerar() {
    var el = document.querySelector('[data-fp-zerar]');
    if (E.zerar === 'depois') {
      el.innerHTML = '<div class="fp-depois"><div class="aviso" role="status"><span class="dito">Escala de janeiro zerada: 248 serviços saíram.</span><button type="button" class="fecha" aria-label="Fechar">' + IC.fecha + '</button></div><p>O aviso aparece no pé da tela, como os outros. A escala volta a "0 de 186 vagas obrigatórias preenchidas".</p></div>';
      return;
    }
    el.innerHTML = '<div class="fp-palco fp-zerar"><div class="dialogo" role="alertdialog" aria-modal="false" aria-labelledby="fp-z-t" aria-describedby="fp-z-d">' +
      '<h4 id="fp-z-t">Zerar a escala de janeiro?</h4>' +
      '<p id="fp-z-d">248 serviços gerados pela pré-escala saem, inclusive os que já estão numa função. As 12 remoções do mês são esquecidas: na próxima pré-escala, quem foi removido volta.</p>' +
      '<p class="fica">Ficam os 9 serviços lançados à mão: 4 de PJES, 3 diárias e 2 trocas.</p>' +
      '<div class="acoes"><button type="button" class="botao secundario" data-fp-z="cancelar">Cancelar</button><button type="button" class="botao perigoso cheio" data-fp-z="zerar">Zerar escala</button></div>' +
    '</div></div>';
  }

  // ---------- as escolhas ----------
  var GRUPOS = {
    barra: [['versao', 'Versão', [['hoje', 'Como está hoje'], ['proposta', 'Proposta']]], ['situacao', 'Situação', [['rascunho', 'Rascunho, antes do mês'], ['comecou', 'O mês já começou'], ['previa', 'Prévia lançada'], ['vazio', 'Sem pré-escala'], ['oficiais', 'Escala dos oficiais']]]],
    padroes: [['inicio', 'Começo do mês', [['copiado', 'Com o mês anterior'], ['primeiro', 'Primeiro mês']]]],
    previa: [['previa', 'Versão', [['hoje', 'Como está hoje'], ['proposta', 'Proposta']]]],
    zerar: [['zerar', 'Momento', [['confirmar', 'A confirmação'], ['depois', 'Depois de zerar']]]]
  };
  function escolhas() {
    document.querySelectorAll('[data-fp-escolhas]').forEach(function (el) {
      el.innerHTML = GRUPOS[el.dataset.fpEscolhas].map(function (gr) {
        return '<div class="mf-grupo" role="radiogroup" aria-label="' + gr[1] + '"><span class="rot">' + gr[1] + '</span>' + gr[2].map(function (o) {
          return '<button type="button" role="radio" aria-checked="' + (E[gr[0]] === o[0]) + '" data-esc="' + gr[0] + ':' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>';
      }).join('');
    });
  }

  function tudo() { escolhas(); barra(); padroes(); listas(); previa(); zerar(); }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-esc]');
    if (t) { var p = t.dataset.esc.split(':'); E[p[0]] = p[1]; if (p[0] === 'inicio') comecar(); tudo(); return; }
    t = ev.target.closest('[data-ir]');
    if (t && !t.disabled) { if (t.dataset.ir === 'zerar') { E.zerar = 'confirmar'; zerar(); escolhas(); } document.getElementById(t.dataset.ir).scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    t = ev.target.closest('[data-fp]');
    if (t) {
      var a = t.dataset.fp;
      if (a === 'descartar') { var ab = ABERTA; comecar(); ABERTA = ab; }
      else if (a === 'salvar') { for (var k in P) INI[k] = P[k] ? P[k].slice() : null; SUG = Object.keys(SUG).reduce(function (o, id) { if (igual(P[id], ['apoio', 'adj'])) o[id] = true; return o; }, {}); salvo = true; fechada = true; }
      else if (a === 'fechar') { if (mudancas()) sair = true; else { fechada = true; salvo = false; } }
      else if (a === 'ficar') sair = false;
      else if (a === 'sair') { comecar(); fechada = true; }
      else if (a === 'abrir') { var sv = salvo; comecar(); salvo = sv; }
      padroes(); return;
    }
    t = ev.target.closest('[data-eq]');
    if (t) { ABERTA[t.dataset.eq] = !ABERTA[t.dataset.eq]; var f = t.dataset.eq, alvo = t.closest('[data-fp-padroes]').dataset.fpPadroes; padroes(); var b = document.querySelector('[data-fp-padroes="' + alvo + '"] [data-eq="' + f + '"]'); if (b) b.focus(); return;
    }
    t = ev.target.closest('[data-fp-z]');
    if (t) { E.zerar = t.dataset.fpZ === 'zerar' ? 'depois' : 'confirmar'; zerar(); escolhas(); }
  });
  document.addEventListener('change', function (ev) {
    var t = ev.target, foco = t.id;
    if (t.dataset.g) { P[t.dataset.g] = t.value ? [t.value, null] : null; delete SUG[t.dataset.g]; }
    else if (t.dataset.f) { var p = P[t.dataset.f]; P[t.dataset.f] = [p[0], t.value || null]; delete SUG[t.dataset.f]; }
    else return;
    salvo = false; sair = false; padroes();
    var de = document.getElementById(foco); if (de) de.focus();
  });
  comecar(); tudo();
})();
