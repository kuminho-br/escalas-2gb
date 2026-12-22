// O script do Console do ESE (6.264.2): um texto JavaScript que se basta (uma IIFE, sem bibliotecas), com as linhas dentro. O escalante o cola no Console do navegador, com o ESE aberto na tela de Inclusão e
// já logado, e ele lança a escala bloco a bloco. Garantias, todas com teste:
//  - nunca exclui: a única função que clica (`clicar`) recusa o elemento cujo texto, valor ou nome diga excluir, apagar, remover ou deletar (com ou sem acento);
//  - não lê nem copia campo oculto do formulário do ESE (nem o token de sessão): o formulário os manda sozinho; o texto do script nem cita esses campos;
//  - só confirma uma inclusão depois de conferir a tela "Confirmar Inclusão" contra o bloco; se não bater, para e mostra a diferença;
//  - o modo ensaio (ligado por padrão) preenche e confere o primeiro bloco e para antes de gravar: o script do ensaio nem TEM o código de confirmar (mudar o `ENSAIO` dele não o faz gravar) e leva só o primeiro bloco;
//  - o progresso (o último bloco confirmado e o bloco que estava sendo confirmado) fica no `localStorage`, que vale em outra aba do mesmo ESE: se a sessão do ESE cair e abrir outra aba, o script continua do lugar certo ou pede a conferência.
// TUDO o que depende da tela do ESE (Scriptcase) é PROVISÓRIO: ainda não se conhece o DOM da Inclusão. Fica num objeto só, `TELA`, no começo do script; no primeiro uso real, o ajuste muda só ele.
// O corpo do script usa só concatenação de texto (nada de crase nem `${}`), para viver dentro de um texto TypeScript sem escapes.
import type { LinhaDoEse } from 'dominio';

export type OpcoesDoScript = {
  /** o recorte (6.292): o dia só lançado, ou nulo para o mês inteiro */
  dia?: string | null;
  /** o modo ensaio: preenche e confere o primeiro bloco e para antes de gravar */
  ensaio: boolean;
  /** quando o sistema gerou o script (texto, para a primeira linha do Console) */
  geradoEm: string;
  /** o nome da escala, para o Console */
  escala: string;
  /** o id da exportação: a chave do progresso guardado no navegador */
  exportacaoId: string;
  /** a espera máxima por uma opção da cascata, em milissegundos (padrão 10 s; os testes encurtam) */
  esperaMs?: number;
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

  // ---- PROVISÓRIO (tela do ESE): tudo o que depende da tela de Inclusão fica neste objeto ----
  var TELA = {
    // os rótulos visíveis dos campos do bloco (o script acha cada lista pelo texto do rótulo, nunca por id)
    rotulos: { ome: 'OME', pontoBase: 'Ponto Base', grupo: 'Grupo', lancamento: 'Lançamento', turno: 'Turno', dia: 'Dt. Escala', matricula: 'Matrícula', categoria: 'Categoria', funcao: 'Função Operacional' },
    // o texto dos botões
    botoes: { adicionar: 'Adicionar Militar', avancar: 'Incluir', confirmar: 'Confirmar' },
    // o título da tela de confirmação e os títulos das colunas da tabela dela
    confirmacao: { titulo: 'Confirmar Inclusão', colunas: { matricula: 'Matrícula', categoria: 'Categoria', funcao: 'Função Operacional' } },
    // o título da tela de Inclusão, para saber que voltou a ela depois de confirmar
    inclusao: { titulo: 'Inclusão' }
  };

  // o ensaio leva só o primeiro bloco: os totais são os da exportação inteira
  var CHAVE_DO_PROGRESSO = 'ese-2gb:' + EXPORTACAO + ':ultimo-bloco';
  var PROIBIDAS = ['EXCLU', 'APAG', 'REMOV', 'DELET'];
  // só os campos que a pessoa preenche (nunca os escondidos do formulário)
  var CAMPO = 'select, textarea, input[type=text], input[type=search], input[type=tel], input[type=number], input[type=date], input:not([type])';
  var CHAVE_CONFIRMANDO = 'ese-2gb:' + EXPORTACAO + ':confirmando-bloco';

  // sem acento, sem espaço sobrando, em maiúsculas: a comparação dos textos é exata depois disto
  function norm(t) {
    return String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[*:]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
  }
  function dormir(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  async function esperar(condicao, ms) {
    var fim = Date.now() + (ms == null ? ESPERA_MS : ms);
    for (;;) {
      var r = condicao();
      if (r) return r;
      if (Date.now() > fim) return null;
      await dormir(50);
    }
  }
  function parar(mensagem) {
    console.error(mensagem);
    var e = new Error(mensagem);
    e.name = PARADA;
    throw e;
  }

  // a ÚNICA função que clica: nunca em algo que exclua
  function clicar(el) {
    var textos = [el.textContent, el.value, el.title, el.id, el.getAttribute && el.getAttribute('aria-label'), el.getAttribute && el.getAttribute('name'), el.getAttribute && el.getAttribute('onclick'), el.getAttribute && el.getAttribute('href')];
    for (var i = 0; i < textos.length; i++) {
      var t = norm(textos[i]);
      for (var j = 0; j < PROIBIDAS.length; j++) {
        if (t.indexOf(PROIBIDAS[j]) >= 0) parar('Parei: o botão "' + String(textos[i]).trim() + '" exclui, e este script nunca exclui nada no ESE.');
      }
    }
    el.click();
  }

  // o campo que o rótulo visível aponta: o do "for" do rótulo, ou o primeiro campo logo depois dele
  function campoDoRotulo(rotulo) {
    var alvo = norm(rotulo);
    var rotulos = Array.prototype.slice.call(document.querySelectorAll('label, th, td, span, b, strong'));
    for (var i = 0; i < rotulos.length; i++) {
      var r = rotulos[i];
      if (r.children.length > 1 || norm(r.textContent) !== alvo) continue;
      var c = r.control || null;
      if (!c) {
        var proximo = r.nextElementSibling;
        while (proximo && !c) { c = proximo.matches(CAMPO) ? proximo : proximo.querySelector(CAMPO); proximo = proximo.nextElementSibling; }
      }
      if (!c && r.parentElement) c = r.parentElement.querySelector(CAMPO);
      if (c) return c;
    }
    return null;
  }

  async function escolherNaLista(rotulo, texto, onde) {
    var lista = await esperar(function () { return campoDoRotulo(rotulo); });
    if (!lista) parar(onde + ': não achei o campo "' + rotulo + '" na tela.');
    var alvo = norm(texto);
    var opcao = await esperar(function () {
      var opcoes = Array.prototype.slice.call(lista.options || []);
      return opcoes.filter(function (o) { return norm(o.textContent) === alvo; })[0] || null;
    });
    if (!opcao) parar(onde + ': a lista "' + rotulo + '" não tem "' + texto + '".');
    lista.value = opcao.value;
    lista.dispatchEvent(new Event('change', { bubbles: true }));
    await dormir(30);
  }

  async function preencherTexto(rotulo, valor, onde) {
    var campo = await esperar(function () { return campoDoRotulo(rotulo); });
    if (!campo) parar(onde + ': não achei o campo "' + rotulo + '" na tela.');
    campo.value = valor;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    campo.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function botao(texto) {
    var alvo = norm(texto);
    var todos = Array.prototype.slice.call(document.querySelectorAll('button, input[type=button], input[type=submit], a'));
    return todos.filter(function (b) { return norm(b.textContent || b.value) === alvo; })[0] || null;
  }

  // o que está escondido (por ele ou por quem o contém) não conta como "na tela"
  function visivel(el) {
    for (var p = el; p && p.nodeType === 1; p = p.parentElement) {
      if (window.getComputedStyle(p).display === 'none') return false;
    }
    return true;
  }

  function naTela(titulo) {
    var alvo = norm(titulo);
    var titulos = Array.prototype.slice.call(document.querySelectorAll('h1, h2, h3, h4, legend, caption, .titulo'));
    return titulos.some(function (t) { return norm(t.textContent) === alvo && visivel(t); });
  }

  // as linhas da tabela da tela de confirmação, pelas colunas
  function lerConfirmacao() {
    var tabelas = Array.prototype.slice.call(document.querySelectorAll('table')).filter(visivel);
    for (var i = 0; i < tabelas.length; i++) {
      var linhas = Array.prototype.slice.call(tabelas[i].querySelectorAll('tr'));
      if (!linhas.length) continue;
      var titulos = Array.prototype.slice.call(linhas[0].children).map(function (c) { return norm(c.textContent); });
      var col = { matricula: titulos.indexOf(norm(TELA.confirmacao.colunas.matricula)), categoria: titulos.indexOf(norm(TELA.confirmacao.colunas.categoria)), funcao: titulos.indexOf(norm(TELA.confirmacao.colunas.funcao)) };
      if (col.matricula < 0 || col.categoria < 0 || col.funcao < 0) continue;
      return linhas.slice(1).map(function (tr) {
        var c = tr.children;
        return { matricula: String(c[col.matricula].textContent).replace(/\D/g, ''), categoria: norm(c[col.categoria].textContent), funcao: norm(c[col.funcao].textContent) };
      });
    }
    return null;
  }

  function igual(esperados, lidos) {
    var chave = function (m) { return m.matricula + '|' + norm(m.categoria) + '|' + norm(m.funcao); };
    var a = esperados.map(chave).sort();
    var b = lidos.map(chave).sort();
    var sobra = b.filter(function (k) { return a.indexOf(k) < 0; });
    var falta = a.filter(function (k) { return b.indexOf(k) < 0; });
    return { bate: a.length === b.length && !sobra.length && !falta.length, sobra: sobra, falta: falta };
  }

  function dataCurta(dia) { return dia.slice(8, 10) + '/' + dia.slice(5, 7); }
  function dataDoEse(dia) { return dia.slice(8, 10) + '/' + dia.slice(5, 7) + '/' + dia.slice(0, 4); }

  async function lancarBloco(i) {
    var b = BLOCOS[i];
    var onde = 'Bloco ' + (i + 1) + ' de ' + TOTAL.blocos + ' (' + dataCurta(b.dia) + ', ' + b.turno + ', ' + b.grupo + ' › ' + b.lancamento + ')';
    console.info(onde + ': ' + b.militares.length + ' militares.');
    await escolherNaLista(TELA.rotulos.ome, b.ome, onde);
    await escolherNaLista(TELA.rotulos.pontoBase, b.pontoBase, onde);
    await escolherNaLista(TELA.rotulos.grupo, b.grupo, onde);
    await escolherNaLista(TELA.rotulos.lancamento, b.lancamento, onde);
    await escolherNaLista(TELA.rotulos.turno, b.turno, onde);
    await preencherTexto(TELA.rotulos.dia, dataDoEse(b.dia), onde);
    for (var k = 0; k < b.militares.length; k++) {
      var m = b.militares[k];
      await preencherTexto(TELA.rotulos.matricula, m.matricula, onde);
      await escolherNaLista(TELA.rotulos.categoria, m.categoria, onde);
      await escolherNaLista(TELA.rotulos.funcao, m.funcao, onde);
      var adicionar = botao(TELA.botoes.adicionar);
      if (!adicionar) parar(onde + ': não achei o botão "' + TELA.botoes.adicionar + '".');
      clicar(adicionar);
      await dormir(30);
    }
    var avancar = botao(TELA.botoes.avancar);
    if (!avancar) parar(onde + ': não achei o botão "' + TELA.botoes.avancar + '".');
    clicar(avancar);
    if (!(await esperar(function () { return naTela(TELA.confirmacao.titulo); }))) parar(onde + ': a tela "Confirmar Inclusão" não apareceu.');
    var lidos = lerConfirmacao();
    if (!lidos) parar(onde + ': não achei a tabela da tela "Confirmar Inclusão".');
    var conferencia = igual(b.militares, lidos);
    if (!conferencia.bate) {
      console.table({ 'sobra na tela do ESE': conferencia.sobra, 'falta na tela do ESE': conferencia.falta });
      parar(onde + ': a tela "Confirmar Inclusão" não bate com o bloco. Nada foi confirmado. Retome do bloco ' + (i + 1) + '.');
    }
    if (ENSAIO) {
      console.info('Ensaio: o bloco ' + (i + 1) + ' foi preenchido e conferido. Nada foi gravado. Gere de novo sem o ensaio para lançar.');
      return false;
    }
    //<GRAVAR>
    var confirmar = botao(TELA.botoes.confirmar);
    if (!confirmar) parar(onde + ': não achei o botão "' + TELA.botoes.confirmar + '".');
    // antes de clicar, fica guardado que este bloco está sendo confirmado: se o script morrer aqui (a página recarregar, por exemplo), o próximo não segue sem a pessoa conferir
    localStorage.setItem(CHAVE_CONFIRMANDO, String(i + 1));
    clicar(confirmar);
    if (!(await esperar(function () { return naTela(TELA.inclusao.titulo); }))) parar(onde + ': depois de confirmar, a tela de Inclusão não voltou. Veja no ESE se o bloco ' + (i + 1) + ' foi gravado: se foi, mude COMECAR_NO_BLOCO para ' + (i + 2) + '; se não, para ' + (i + 1) + '. Depois cole o script de novo.');
    localStorage.setItem(CHAVE_DO_PROGRESSO, String(i + 1));
    return true;
    //</GRAVAR>
  }

  try {
    console.info('Escala ' + ESCALA + ', gerado em ' + GERADO_EM + ': ' + TOTAL.blocos + ' blocos, ' + TOTAL.militares + ' militares.' + (ENSAIO ? ' Modo ensaio ligado: nada será gravado.' : ''));
    var comeco = COMECAR_NO_BLOCO;
    if (naTela(TELA.confirmacao.titulo)) parar('Estou na tela "Confirmar Inclusão". Volte à tela de Inclusão (ou recarregue com F5) e cole o script de novo.');
    var guardado = Number(localStorage.getItem(CHAVE_DO_PROGRESSO) || 0);
    var confirmando = Number(localStorage.getItem(CHAVE_CONFIRMANDO) || 0);
    if (!ENSAIO && comeco === 1 && confirmando > guardado) {
      parar('O bloco ' + confirmando + ' foi mandado confirmar, mas o script não viu a tela de Inclusão voltar. Veja no ESE se ele foi gravado: se foi, mude COMECAR_NO_BLOCO para ' + (confirmando + 1) + '; se não, para ' + confirmando + '. Depois cole o script de novo.');
    }
    if (!ENSAIO && comeco === 1 && guardado > 0) {
      comeco = guardado + 1;
      console.info('Este navegador já confirmou até o bloco ' + guardado + ' desta exportação: continuo do bloco ' + comeco + '. Para recomeçar do bloco 1, mude COMECAR_NO_BLOCO no alto do script e apague as chaves "' + CHAVE_DO_PROGRESSO + '" e "' + CHAVE_CONFIRMANDO + '" do localStorage.');
    }
    if (comeco > BLOCOS.length) { console.info('Pronto: todos os ' + BLOCOS.length + ' blocos já estavam lançados.'); return; }
    var lancados = 0;
    for (var i = comeco - 1; i < BLOCOS.length; i++) {
      var seguiu = await lancarBloco(i);
      if (!seguiu) return;
      lancados++;
    }
    console.info('Pronto: ' + lancados + ' blocos lançados.');
  } catch (e) {
    if (!e || e.name !== PARADA) console.error('Parei por um erro inesperado: ' + (e && e.message ? e.message : e));
  }
`;

/**
 * O texto do script, com as linhas dentro (agrupadas por bloco) e as constantes do alto: `ENSAIO`, `COMECAR_NO_BLOCO` e a espera. Só as linhas a incluir vão no script; as a tirar o escalante tira à mão.
 */
export function gerarScript(linhas: LinhaDoEse[], opcoes: OpcoesDoScript): string {
  // o script do ensaio não tem o código de confirmar (nem o de guardar o progresso): trocar o `ENSAIO` dele não o faz gravar
  const todos = blocosDoEse(linhas);
  const corpo = opcoes.ensaio ? CORPO.replace(/\/\/<GRAVAR>[\s\S]*?\/\/<\/GRAVAR>/, 'return false;') : CORPO;
  const alto = [
    `// Sistema de Escalas 2º GB: lançamento da escala no ESE. Cole no Console da tela de Inclusão do ESE, com o ESE aberto e já logado.`,
    `// Na primeira vez, o Chrome pede que se digite "permitir colar" (ou "allow pasting") no Console antes de colar.`,
    `// Este script nunca exclui nada no ESE. Para recomeçar de outro bloco, mude COMECAR_NO_BLOCO.`,
    `(async function () {`,
    `  var ENSAIO = ${opcoes.ensaio ? 'true' : 'false'}; // ligado: preenche e confere o primeiro bloco e para antes de gravar`,
    `  var COMECAR_NO_BLOCO = 1;`,
    `  var ESPERA_MS = ${opcoes.esperaMs ?? 10_000};`,
    `  var EXPORTACAO = ${JSON.stringify(opcoes.exportacaoId)};`,
    `  var ESCALA = ${JSON.stringify(opcoes.escala)};`,
    `  var GERADO_EM = ${JSON.stringify(opcoes.geradoEm)};`,
    `  var TOTAL = ${JSON.stringify({ blocos: todos.length, militares: linhas.length })};`,
    `  var BLOCOS = ${JSON.stringify(opcoes.ensaio ? todos.slice(0, 1) : todos)};`,
  ].join('\n');
  return `${alto}\n${corpo}})();\n`;
}
