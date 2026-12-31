// O script do Console do ESE (6.264.2, refeito na 6.292 sobre a tela real): um texto JavaScript que se basta (uma IIFE, sem bibliotecas), com as linhas dentro. O escalante o cola no Console da página principal do ESE,
// com a grade de escalas aberta e já logado, e ele lança a escala bloco a bloco: abre o formulário pelo "Adicionar Escala", escolhe os campos pelo id, acha o militar pelo autocompletar do jQuery UI, "Adicionar",
// "Finalizar Escala" e, conferida a tela "CONFIRMAR INCLUSÃO", "Confirmar". Garantias, todas com teste:
//  - nunca exclui: a única função que clica (`clicar`) recusa o elemento cujo texto, valor ou nome diga excluir, apagar, remover ou deletar (com ou sem acento);
//  - não lê as chaves de sessão do ESE (o texto do script nem as cita): o formulário as manda sozinho. Lê só o campo interno do militar (`id_sc_field_id_pess_fk`), que confirma que a escolha pegou;
//  - só confirma uma inclusão depois de conferir a tela "CONFIRMAR INCLUSÃO" contra o bloco; se faltar alguém, para e mostra o que falta;
//  - a espera tolera o quadro recarregando (o documento sem `body`, ou o quadro que some): repete a cada 200 ms, engole o erro e só desiste em 30 s, dizendo o que esperava e o último erro;
//  - o progresso (o último bloco confirmado e o bloco que estava sendo confirmado) fica no `localStorage`, que vale em outra aba do mesmo ESE: se a sessão do ESE cair e abrir outra aba, o script continua do lugar certo ou pede a conferência.
// A tela do ESE (Scriptcase) é a do primeiro uso real (22/12/2026, no Firefox): tudo o que depende dela fica num objeto só, `TELA`, no começo do script. Os eventos se criam pelo documento do próprio campo
// (`createEvent('HTMLEvents')`): `new Event` criado na página principal falha no Firefox quando disparado num campo do quadro. O corpo do script usa só concatenação de texto (nada de crase nem `${}`), para viver
// dentro de um texto TypeScript sem escapes.
import { doRecorte, type LinhaDoEse, type RecorteDoEse } from 'dominio';
import { dataEHoraRecife } from '../datas.ts';
import { SISTEMA_NEXUS } from '../nome-do-sistema.ts';

export type OpcoesDoScript = {
  /** o recorte (6.292, 6.302): os dias lançados (`de` e `ate`, um dia só é `de` = `ate`), ou nulo para o mês inteiro; só as linhas deles vão no script */
  recorte: RecorteDoEse | null;
  /** quando o sistema gerou o script (instante em texto ISO; a primeira linha do Console o mostra na hora de Recife, como "29/12/2026 às 21:40") */
  geradoEm: string;
  /** o nome da escala, para o Console */
  escala: string;
  /** o id da exportação: a chave do progresso guardado no navegador */
  exportacaoId: string;
  /** a espera máxima por uma coisa da tela, em milissegundos (padrão 30 s; os testes encurtam) */
  esperaMs?: number;
  /** a pausa depois de escolher numa lista, para a cascata carregar a seguinte (padrão 700 ms; os testes encurtam) */
  cascataMs?: number;
  /** de quanto em quanto tempo a espera olha de novo (padrão 200 ms; os testes encurtam) */
  passoMs?: number;
};

type Bloco = { ome: string; pontoBase: string; grupo: string; lancamento: string; turno: string; dia: string; militares: { matricula: string; categoria: string; funcao: string }[] };

/** As linhas agrupadas por bloco (OME, ponto-base, grupo, lançamento, turno e dia), na ordem em que chegam (já ordenadas por dia, turno, grupo, lançamento). */
export function blocosDoEse(linhas: LinhaDoEse[]): Bloco[] {
  const blocos = new Map<string, Bloco>();
  for (const l of linhas) {
    const chave = JSON.stringify([l.ome, l.pontoBase, l.grupo, l.lancamento, l.turno, l.dia]);
    let b = blocos.get(chave);
    if (!b) blocos.set(chave, (b = { ome: l.ome, pontoBase: l.pontoBase, grupo: l.grupo, lancamento: l.lancamento, turno: l.turno, dia: l.dia, militares: [] }));
    b.militares.push({ matricula: l.matricula, categoria: l.categoria, funcao: l.funcao });
  }
  return [...blocos.values()];
}

const CORPO = String.raw`
  'use strict';
  var PARADA = 'parada-do-script';

  // ---- A TELA DO ESE (a do primeiro uso real): tudo o que depende dela fica neste objeto ----
  var TELA = {
    // a página principal tem o quadro de tudo; a grade fica noutro quadro, dentro dele; os dois são lidos de novo a cada passo
    quadro: 'iframe_sgo_escala_menu',
    grade: 'id-iframe-1',
    // o botão da grade que abre o formulário de inclusão
    abrirFormulario: 'sc_adicionar_escala_xp_top',
    // os campos, pelo id (e não pelo rótulo); "militarBusca" é o campo de busca (autocompletar) e "militarEscolhido", o campo interno que guarda o escolhido
    campos: {
      ome: 'id_sc_field_id_ome_fk', pontoBase: 'id_sc_field_id_posto_fk', grupo: 'id_sc_field_id_natur_servi_fk', lancamento: 'id_sc_field_id_tipo_servi_fk', turno: 'id_sc_field_id_turn_servi_fk',
      dia: 'id_sc_field_dt_escal_servi', categoria: 'id_sc_field_id_categoria_servico_fk', funcao: 'id_sc_field_id_func_oper_fk', militarBusca: 'id_ac_id_pess_fk', militarEscolhido: 'id_sc_field_id_pess_fk'
    },
    // como a tela chama cada campo (só para as mensagens)
    nomes: { ome: 'OME', pontoBase: 'Ponto Base', grupo: 'Grupo', lancamento: 'Lançamento', turno: 'Turno', dia: 'Dt. Escala', categoria: 'Categoria', funcao: 'Função Operacional', militarBusca: 'Militar' },
    // o texto dos botões
    botoes: { adicionar: 'Adicionar', finalizar: 'Finalizar Escala', confirmar: 'Confirmar' },
    // o texto que mostra que a tela de confirmação está aberta
    confirmacao: 'CONFIRMAR INCLUSAO'
  };

  var CHAVE_DO_PROGRESSO = 'ese-2gb:' + EXPORTACAO + ':ultimo-bloco';
  var CHAVE_CONFIRMANDO = 'ese-2gb:' + EXPORTACAO + ':confirmando-bloco';
  var PROIBIDAS = ['EXCLU', 'APAG', 'REMOV', 'DELET'];
  var ONDE = 'Início';
  // o que se diz a mais quando o script para com o formulário ou a tela de confirmação abertos: colar de novo ali adicionaria os militares outra vez
  var DICA = '';
  var CONFERIU_A_SOBRA = true;

  // sem acento, sem espaço sobrando, em maiúsculas: a comparação dos textos é exata depois disto
  function norm(t) {
    return String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[*:]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
  }
  function dormir(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function parar(mensagem) {
    mensagem = mensagem + DICA;
    console.error(mensagem);
    var e = new Error(mensagem);
    e.name = PARADA;
    throw e;
  }
  function erroTexto(e) { return e && e.message ? e.message : String(e); }

  // espera uma condição: repete a cada PASSO_MS, engole o erro de cada tentativa (o quadro recarregando deixa o documento sem body, ou o quadro some) e só desiste no tempo-limite
  async function tentar(condicao, ms) {
    var fim = Date.now() + (ms == null ? ESPERA_MS : ms);
    var ultimoErro = null;
    for (;;) {
      try {
        var r = condicao();
        if (r) return { valor: r, erro: null };
      } catch (e) {
        ultimoErro = e;
      }
      if (Date.now() > fim) return { valor: null, erro: ultimoErro };
      await dormir(PASSO_MS);
    }
  }
  async function esperar(descricao, condicao, ms) {
    var r = await tentar(condicao, ms);
    if (!r.valor) parar(ONDE + ': esperei ' + descricao + ' e não veio' + (r.erro ? ' (último erro: ' + erroTexto(r.erro) + ')' : '') + '.');
    return r.valor;
  }

  // a trava: para antes de qualquer botão que exclua (pelo texto, pelo nome, pelo onclick ou pelo endereço)
  function conferirBotao(el) {
    var textos = [el.textContent, el.value, el.title, el.id, el.getAttribute && el.getAttribute('aria-label'), el.getAttribute && el.getAttribute('name'), el.getAttribute && el.getAttribute('onclick'), el.getAttribute && el.getAttribute('href')];
    for (var i = 0; i < textos.length; i++) {
      var t = norm(textos[i]);
      for (var j = 0; j < PROIBIDAS.length; j++) {
        if (t.indexOf(PROIBIDAS[j]) >= 0) parar('Parei: o botão "' + String(textos[i]).trim() + '" exclui, e este script nunca exclui nada no ESE.');
      }
    }
  }
  // a ÚNICA função que clica: nunca em algo que exclua
  function clicar(el) {
    conferirBotao(el);
    el.click();
  }

  // o documento de cada quadro é lido de novo a cada chamada: o ESE recarrega o quadro depois de cada confirmação, e nenhuma referência sobrevive a isso
  function quadro() { return document.getElementById(TELA.quadro).contentDocument; }
  function grade() { return quadro().getElementById(TELA.grade).contentDocument; }
  function documentos() {
    var lista = [];
    var q = quadro();
    lista.push(q);
    var quadros = q.querySelectorAll('iframe');
    for (var i = 0; i < quadros.length; i++) {
      var d = quadros[i].contentDocument;
      if (d) lista.push(d);
    }
    return lista;
  }
  // o campo pelo id, no primeiro documento que o tiver
  function campo(id) {
    var docs = documentos();
    for (var i = 0; i < docs.length; i++) {
      var c = docs[i].getElementById(id);
      if (c) return c;
    }
    return null;
  }
  // o texto de tudo o que está na tela (o documento sem body, durante o recarregamento, dá erro: quem espera o engole)
  function textoDaTela() {
    return documentos().map(function (d) { return d.body.innerText !== undefined ? d.body.innerText : d.body.textContent; }).join('\n');
  }
  function naConfirmacao() { return norm(textoDaTela()).indexOf(TELA.confirmacao) >= 0; }
  function botao(texto) {
    var alvo = norm(texto);
    var docs = documentos();
    for (var i = 0; i < docs.length; i++) {
      var todos = Array.prototype.slice.call(docs[i].querySelectorAll('button, input[type=button], input[type=submit], a'));
      var achado = todos.filter(function (b) { return norm(b.textContent || b.value) === alvo; })[0];
      if (achado) return achado;
    }
    return null;
  }
  // os eventos se criam pelo documento do próprio campo: no Firefox, new Event feito na página principal falha num campo do quadro
  function disparar(el, tipo) {
    var ev = el.ownerDocument.createEvent('HTMLEvents');
    ev.initEvent(tipo, true, false);
    el.dispatchEvent(ev);
  }

  // escolhe a opção da lista pelo texto (sem acento, em maiúsculas, desprezando a de valor vazio), espera a cascata carregar a seguinte e confere que o valor ficou
  async function escolher(chave, texto) {
    var nome = TELA.nomes[chave];
    var id = TELA.campos[chave];
    var alvo = norm(texto);
    var opcao = await esperar('a opção "' + texto + '" na lista "' + nome + '"', function () {
      var lista = campo(id);
      var opcoes = lista ? Array.prototype.slice.call(lista.options || []) : [];
      return opcoes.filter(function (o) { return o.value !== '' && norm(o.textContent) === alvo; })[0] || null;
    });
    var lista = campo(id);
    lista.value = opcao.value;
    disparar(lista, 'change');
    await dormir(CASCATA_MS);
    var depois = campo(id);
    if (!depois || depois.value !== opcao.value) parar(ONDE + ': a lista "' + nome + '" não ficou com "' + texto + '".');
  }

  async function preencherData(texto) {
    var c = await esperar('o campo "' + TELA.nomes.dia + '"', function () { return campo(TELA.campos.dia); });
    c.value = texto;
    disparar(c, 'input');
    disparar(c, 'change');
  }

  // o militar entra pelo autocompletar do jQuery UI do próprio quadro: busca pela matrícula, escolhe o resultado que a tem no rótulo e espera o campo interno receber o escolhido
  async function escolherMilitar(matricula) {
    var c = await esperar('o campo "' + TELA.nomes.militarBusca + '"', function () { return campo(TELA.campos.militarBusca); });
    var jq = c.ownerDocument.defaultView.jQuery;
    if (!jq) parar(ONDE + ': não achei o jQuery do ESE para buscar o militar ' + matricula + '.');
    var inst = jq(c).autocomplete('instance') || jq(c).data('ui-autocomplete');
    if (!inst) parar(ONDE + ': não achei o autocompletar do campo "' + TELA.nomes.militarBusca + '".');
    var resposta = null;
    inst.options.source({ term: matricula }, function (res) { resposta = res || []; });
    var itens = await esperar('a busca da matrícula ' + matricula, function () { return resposta; });
    var item = itens.filter(function (r) { return String(r.label).indexOf(matricula) >= 0; })[0];
    if (!item) parar(ONDE + ': a matrícula ' + matricula + ' não foi achada no ESE.');
    inst.options.select.call(c, jq.Event('autocompleteselect'), { item: item });
    await esperar('o campo do militar ' + matricula + ' receber a escolha', function () {
      var interno = campo(TELA.campos.militarEscolhido);
      return interno && String(interno.value) === String(item.value);
    });
  }

  // o formulário de inclusão está aberto na tela?
  function formularioAberto() {
    try { return !!campo(TELA.campos.ome); } catch (e) { return false; }
  }
  // abre o formulário pelo "Adicionar Escala" da grade
  async function abrirFormulario() {
    var abrir = await esperar('o botão "Adicionar Escala" da grade', function () { return grade().getElementById(TELA.abrirFormulario); });
    clicar(abrir);
    await esperar('o formulário de inclusão (o campo "' + TELA.nomes.ome + '")', function () { return campo(TELA.campos.ome); });
  }

  // a tabela da tela de confirmação, se ela tiver uma com a coluna "Matrícula": as matrículas que ela mostra
  function matriculasDaTabela() {
    var docs = documentos();
    for (var i = 0; i < docs.length; i++) {
      var tabelas = Array.prototype.slice.call(docs[i].querySelectorAll('table'));
      for (var t = 0; t < tabelas.length; t++) {
        var linhas = Array.prototype.slice.call(tabelas[t].querySelectorAll('tr'));
        if (!linhas.length) continue;
        var titulos = Array.prototype.slice.call(linhas[0].children).map(function (c) { return norm(c.textContent); });
        var col = titulos.indexOf('MATRICULA');
        if (col < 0) continue;
        return linhas.slice(1).map(function (tr) { return tr.children[col] ? String(tr.children[col].textContent).replace(/\D/g, '') : ''; }).filter(Boolean);
      }
    }
    return null;
  }

  // a conferência da tela de confirmação: cada militar do bloco com a matrícula, a categoria e a função no texto da tela; havendo tabela com a coluna "Matrícula", nada pode sobrar
  function conferir(b) {
    var texto = norm(textoDaTela());
    var falta = b.militares.filter(function (m) {
      return texto.indexOf(m.matricula) < 0 || texto.indexOf(norm(m.categoria)) < 0 || texto.indexOf(norm(m.funcao)) < 0;
    });
    var sobra = [];
    var lidas = matriculasDaTabela();
    if (lidas) {
      var esperadas = b.militares.map(function (m) { return m.matricula; });
      sobra = lidas.filter(function (m) { return esperadas.indexOf(m) < 0; });
    } else if (CONFERIU_A_SOBRA) {
      CONFERIU_A_SOBRA = false;
      console.info('Aviso: não achei uma tabela de matrículas na tela de confirmação; confiro só se estão todos os militares do bloco, não se sobra alguém.');
    }
    return { falta: falta, sobra: sobra };
  }

  function dataCurta(dia) { return dia.slice(8, 10) + '/' + dia.slice(5, 7); }
  function dataDoEse(dia) { return dia.slice(8, 10) + '/' + dia.slice(5, 7) + '/' + dia.slice(0, 4); }
  function contar(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

  async function lancarBloco(i) {
    var b = BLOCOS[i];
    ONDE = 'Bloco ' + (i + 1) + ' de ' + TOTAL.blocos + ' (' + dataCurta(b.dia) + ', ' + b.turno + ', ' + b.grupo + ' › ' + b.lancamento + ')';
    console.info(ONDE + ': ' + contar(b.militares.length, 'militar', 'militares') + '.');
    await abrirFormulario();
    DICA = ' Antes de colar de novo, volte à grade de escalas do ESE sem gravar (feche o formulário ou a tela de confirmação): o que já foi adicionado a ele entraria outra vez.';
    await escolher('ome', b.ome);
    await escolher('pontoBase', b.pontoBase);
    await escolher('grupo', b.grupo);
    await escolher('lancamento', b.lancamento);
    await escolher('turno', b.turno);
    await preencherData(dataDoEse(b.dia));
    for (var k = 0; k < b.militares.length; k++) {
      var m = b.militares[k];
      await escolherMilitar(m.matricula);
      await escolher('categoria', m.categoria);
      await escolher('funcao', m.funcao);
      var adicionar = await esperar('o botão "' + TELA.botoes.adicionar + '"', function () { return botao(TELA.botoes.adicionar); });
      clicar(adicionar);
      await esperar('a matrícula ' + m.matricula + ' aparecer na tela depois de "' + TELA.botoes.adicionar + '"', function () { return textoDaTela().indexOf(m.matricula) >= 0; });
    }
    var finalizar = await esperar('o botão "' + TELA.botoes.finalizar + '"', function () { return botao(TELA.botoes.finalizar); });
    clicar(finalizar);
    await esperar('a tela "CONFIRMAR INCLUSÃO"', naConfirmacao);
    var conf = conferir(b);
    if (conf.falta.length || conf.sobra.length) {
      console.table({ 'falta na tela do ESE': conf.falta.map(function (m) { return m.matricula + ' ' + m.categoria + ' ' + m.funcao; }), 'sobra na tela do ESE': conf.sobra });
      parar(ONDE + ': a tela "CONFIRMAR INCLUSÃO" não bate com o bloco. Nada foi confirmado. Retome do bloco ' + (i + 1) + '.');
    }
    var confirmar = await esperar('o botão "' + TELA.botoes.confirmar + '"', function () { return botao(TELA.botoes.confirmar); });
    // a trava vem antes da marca: um botão recusado não pode deixar o bloco como "mandado confirmar"
    conferirBotao(confirmar);
    // antes de clicar, fica guardado que este bloco está sendo confirmado: se o script morrer aqui (a página recarregar, por exemplo), o próximo não segue sem a pessoa conferir
    localStorage.setItem(CHAVE_CONFIRMANDO, String(i + 1));
    clicar(confirmar);
    DICA = '';
    // só com a grade de volta o bloco vale como gravado: uma demora no recarregamento não é falha na gravação
    var volta = await tentar(function () { return grade().getElementById(TELA.abrirFormulario); });
    if (!volta.valor) parar(ONDE + ': depois de confirmar, esperei a grade de escalas voltar e não veio' + (volta.erro ? ' (último erro: ' + erroTexto(volta.erro) + ')' : '') + '. Veja no ESE se o bloco ' + (i + 1) + ' foi gravado: se foi, mude COMECAR_NO_BLOCO para ' + (i + 2) + '; se não, para ' + (i + 1) + '. Depois cole o script de novo.');
    localStorage.setItem(CHAVE_DO_PROGRESSO, String(i + 1));
  }

  try {
    console.info('Escala ' + ESCALA + ', gerado em ' + GERADO_EM + ': ' + contar(TOTAL.blocos, 'bloco', 'blocos') + ', ' + contar(TOTAL.militares, 'militar', 'militares') + '. Lança: ' + (!RECORTE ? 'o mês inteiro' : RECORTE.de === RECORTE.ate ? 'só o dia ' + dataDoEse(RECORTE.de) : 'de ' + dataDoEse(RECORTE.de) + ' a ' + dataDoEse(RECORTE.ate)) + '.');
    if (!document.getElementById(TELA.quadro)) parar('Não achei o quadro do ESE (' + TELA.quadro + '). Cole o script no Console da página principal do ESE, com a grade de escalas aberta.');
    var comeco = COMECAR_NO_BLOCO;
    var naConfirmacaoAgora = false;
    try { naConfirmacaoAgora = naConfirmacao(); } catch (e) { naConfirmacaoAgora = false; }
    if (naConfirmacaoAgora) parar('Estou na tela de confirmação. Volte à grade de escalas do ESE e cole o script de novo.');
    if (formularioAberto()) parar('Há um formulário de escala aberto no ESE. Feche-o sem gravar, volte à grade de escalas e cole o script de novo: o que ficou nele entraria outra vez.');
    var guardado = Number(localStorage.getItem(CHAVE_DO_PROGRESSO) || 0);
    var confirmando = Number(localStorage.getItem(CHAVE_CONFIRMANDO) || 0);
    if (comeco === 1 && confirmando > guardado) {
      parar('O bloco ' + confirmando + ' foi mandado confirmar, mas o script não viu a grade de escalas voltar. Veja no ESE se ele foi gravado: se foi, mude COMECAR_NO_BLOCO para ' + (confirmando + 1) + '; se não, para ' + confirmando + '. Depois cole o script de novo.');
    }
    if (comeco === 1 && guardado > 0) {
      comeco = guardado + 1;
      console.info('Este navegador já confirmou até o bloco ' + guardado + ' desta exportação: continuo do bloco ' + comeco + '. Para recomeçar do bloco 1, mude COMECAR_NO_BLOCO no alto do script e apague as chaves "' + CHAVE_DO_PROGRESSO + '" e "' + CHAVE_CONFIRMANDO + '" do localStorage.');
    }
    if (comeco > BLOCOS.length) { console.info(BLOCOS.length === 1 ? 'Pronto: o único bloco já estava lançado.' : 'Pronto: todos os ' + BLOCOS.length + ' blocos já estavam lançados.'); return; }
    var lancados = 0;
    for (var i = comeco - 1; i < BLOCOS.length; i++) {
      await lancarBloco(i);
      lancados++;
    }
    console.info('Pronto: ' + contar(lancados, 'bloco', 'blocos') + (lancados === 1 ? ' lançado.' : ' lançados.'));
  } catch (e) {
    if (!e || e.name !== PARADA) console.error('Parei por um erro inesperado' + (ONDE === 'Início' ? '' : ' em ' + ONDE) + ': ' + erroTexto(e) + DICA);
  }
`;

/** A frase do alto do script: `Lança: só o dia 05/01/2027.`, `Lança: de 05/01/2027 a 12/01/2027.` ou `Lança: o mês inteiro.` */
const recorteNoScript = (r: RecorteDoEse | null): string => {
  const data = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  return !r ? 'Lança: o mês inteiro.' : r.de === r.ate ? `Lança: só o dia ${data(r.de)}.` : `Lança: de ${data(r.de)} a ${data(r.ate)}.`;
};

/**
 * O texto do script, com as linhas dentro (agrupadas por bloco) e as constantes do alto: `COMECAR_NO_BLOCO`, as esperas e o recorte (`RECORTE`). Só as linhas a incluir vão no script, e com dias escolhidos, só as
 * deles; as a tirar o escalante tira à mão. Não há modo ensaio: o script lança e confirma direto, conferindo cada bloco antes de confirmar.
 */
export function gerarScript(linhas: LinhaDoEse[], opcoes: OpcoesDoScript): string {
  const dosDias = doRecorte(linhas, opcoes.recorte);
  const todos = blocosDoEse(dosDias);
  const alto = [
    `// ${SISTEMA_NEXUS}: lançamento da escala no ESE. Cole no Console da página principal do ESE, com a grade de escalas aberta e já logado.`,
    `// Na primeira vez, o navegador pede que se digite allow pasting (Firefox) ou permitir colar (Chrome) no Console antes de colar.`,
    `// ${recorteNoScript(opcoes.recorte)}`,
    `// Este script nunca exclui nada no ESE. Para recomeçar de outro bloco, mude COMECAR_NO_BLOCO.`,
    `(async function () {`,
    `  var COMECAR_NO_BLOCO = 1;`,
    `  var ESPERA_MS = ${opcoes.esperaMs ?? 30_000}; // quanto esperar por uma coisa da tela antes de parar`,
    `  var CASCATA_MS = ${opcoes.cascataMs ?? 700}; // a pausa para a lista seguinte carregar depois de escolher numa lista`,
    `  var PASSO_MS = ${opcoes.passoMs ?? 200};`,
    `  var RECORTE = ${JSON.stringify(opcoes.recorte)};`,
    `  var EXPORTACAO = ${JSON.stringify(opcoes.exportacaoId)};`,
    `  var ESCALA = ${JSON.stringify(opcoes.escala)};`,
    `  var GERADO_EM = ${JSON.stringify(dataEHoraRecife(opcoes.geradoEm))};`,
    `  var TOTAL = ${JSON.stringify({ blocos: todos.length, militares: dosDias.length })};`,
    `  var BLOCOS = ${JSON.stringify(todos)};`,
  ].join('\n');
  return `${alto}\n${CORPO}})();\n`;
}
