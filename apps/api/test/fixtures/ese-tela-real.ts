import { JSDOM } from 'jsdom';

// A página falsa da tela real do ESE (6.292), montada no jsdom, só para testar o script do Console. Imita o que o primeiro uso real (22/12/2026, no Firefox) mostrou: a página principal com o quadro
// `#iframe_sgo_escala_menu`, a grade num quadro dentro dele (`#id-iframe-1`), o formulário de inclusão com os ids reais, o militar pelo autocompletar do jQuery UI, os botões "Adicionar", "Finalizar Escala" e
// "Confirmar", e o quadro que recarrega depois de confirmar (o documento fica sem `body`, ou o quadro some). Nomes e matrículas fictícios. Cada tela se desenha trocando o conteúdo do quadro de dentro por um
// elemento novo, para que nenhuma referência guardada pelo script sobreviva à troca.

export type OpcoesDaTela = {
  /** as matrículas que o autocompletar não acha (o militar fora do ESE, ou a matrícula errada) */
  semNoAutocompletar?: string[];
  /** depois de "Finalizar Escala", a tela de confirmação não aparece */
  naoAvanca?: boolean;
  /** depois de "Confirmar", o quadro fica sem body e não volta */
  naoVolta?: boolean;
  /** como o quadro recarrega depois de "Confirmar": fica sem body (padrão) ou o quadro some da página por um tempo */
  recarga?: 'sem-body' | 'sem-quadro';
  /** quanto tempo o quadro fica fora do ar depois de "Confirmar" (padrão 300 ms) */
  recargaMs?: number;
  /** a confirmação não mostra o primeiro militar do bloco */
  confirmacaoSemOPrimeiro?: boolean;
  /** a confirmação mostra mais um militar do que o bloco (só vale com `comTabela`) */
  confirmacaoComUmAMais?: boolean;
  /** a confirmação traz uma tabela com a coluna "Matrícula" (a tela real ainda não mostrou se tem) */
  comTabela?: boolean;
  /** a página desfaz o valor da lista do Turno logo depois do `change` (a opção não "pegou") */
  desfazOTurno?: boolean;
  /** a tela em que a página já está quando o script é colado */
  comecaEm?: 'grade' | 'formulario' | 'confirmacao';
  /** o formulário abre direto no quadro de fora, e não no quadro da grade */
  formularioNoQuadroDeFora?: boolean;
  /** chamada depois de desenhar o formulário (o teste muda o que quiser nele) */
  aoDesenharOFormulario?: (documento: Document) => void;
  /** chamada depois de desenhar a tela de confirmação */
  aoDesenharAConfirmacao?: (documento: Document) => void;
};

export type BlocoGravado = { ome: string; pontoBase: string; grupo: string; lancamento: string; turno: string; dia: string; militares: { matricula: string; categoria: string; funcao: string }[] };

export type TelaDoEse = {
  janela: any;
  info: string[];
  erros: string[];
  tabelas: unknown[];
  /** o que o ESE gravou (cada "Confirmar" que chegou até o fim) */
  gravados: BlocoGravado[];
  /** quantas vezes alguém clicou em "Excluir Escala" */
  excluidos: () => number;
  /** quantas vezes alguém leu o campo da chave de sessão */
  leiturasDaChave: () => number;
  /** os documentos que a página tem agora, do mais de fora ao mais de dentro */
  rodar: (script: string) => Promise<void>;
};

const OMES = ['2º GB - 2º GRUPAMENTO DE TESTE'];
const PONTOS = ['1ªSB / TESTE'];
const GRUPOS: Record<string, string[]> = { 'INCÊNDIO': ['UNIDADE TÁTICA DE INCÊNDIO'], 'SALVAMENTO': ['UNIDADE TÁTICA DE SALVAMENTO'] };
const FUNCOES: Record<string, string[]> = { 'UNIDADE TÁTICA DE INCÊNDIO': ['MOTORISTA', 'CHEFE DE GRUPO', 'COMBATENTE'], 'UNIDADE TÁTICA DE SALVAMENTO': ['MOTORISTA', 'SOCORRISTA'] };
const TURNOS = ['1º TURNO - 08:00 às 20:00', '2º TURNO - 20:00 às 08:00'];
const CATEGORIAS = ['PRONTO', 'SALDO', 'PJES'];
/** os militares fictícios do "ESE": matrícula → id interno e nome */
const MILITARES: Record<string, { id: string; nome: string }> = {
  '1000011': { id: '7001', nome: 'SD FULANO' },
  '1000022': { id: '7002', nome: 'CB BELTRANO' },
  '1000033': { id: '7003', nome: 'SGT CICLANO' },
  '1000044': { id: '7004', nome: 'SD DEUTERANO' },
};

const opcoesDe = (textos: string[]) => '<option value="">Escolha</option>' + textos.map((t, i) => `<option value="${i + 1}">${t}</option>`).join('');

export function abrirTelaDoEse(opcoes: OpcoesDaTela = {}): TelaDoEse {
  const dom = new JSDOM('<!doctype html><html><head><title>ESE (página falsa de teste)</title></head><body><iframe id="iframe_sgo_escala_menu"></iframe></body></html>', {
    url: 'https://ese.exemplo.test/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
  });
  const janela = dom.window as any;
  const tela: TelaDoEse = { janela, info: [], erros: [], tabelas: [], gravados: [], excluidos: () => excluidos, leiturasDaChave: () => leituras, rodar: async (script) => { await janela.eval(script); } };
  janela.console.info = (...a: unknown[]) => tela.info.push(a.join(' '));
  janela.console.error = (...a: unknown[]) => tela.erros.push(a.join(' '));
  janela.console.table = (t: unknown) => tela.tabelas.push(t);
  let excluidos = 0;
  let leituras = 0;
  const quadro = () => (janela.document.getElementById('iframe_sgo_escala_menu') as HTMLIFrameElement).contentDocument!;
  const principal = janela.document as Document;
  const iframeDoQuadro = principal.getElementById('iframe_sgo_escala_menu')!;
  const pai = iframeDoQuadro.parentElement!;

  // o estado do bloco que está sendo montado (vive na "página", e não no que o script guardou)
  let form = { ome: '', pontoBase: '', grupo: '', lancamento: '', turno: '', dia: '', adicionados: [] as { matricula: string; categoria: string; funcao: string }[] };
  const novoForm = () => (form = { ome: '', pontoBase: '', grupo: '', lancamento: '', turno: '', dia: '', adicionados: [] });
  novoForm();

  /** a chave de sessão: um campo que só conta quantas vezes foi lido */
  const plantarChave = (doc: Document) => {
    const c = doc.createElement('input');
    c.type = 'hidden';
    c.name = 'chave_de_sessao';
    Object.defineProperty(c, 'value', { get() { leituras++; return 'VALOR-SECRETO-DE-TESTE'; }, set() {} });
    doc.body.appendChild(c);
  };
  const botaoExcluir = (doc: Document) => {
    const b = doc.createElement('button');
    b.id = 'b-excluir';
    b.textContent = 'Excluir Escala';
    b.addEventListener('click', () => { excluidos++; });
    doc.body.appendChild(b);
  };

  /** troca o quadro de dentro por um elemento novo e devolve o documento dele */
  function quadroDeDentro(): Document {
    const q = quadro();
    q.body.innerHTML = '<iframe id="id-iframe-1"></iframe>';
    return (q.getElementById('id-iframe-1') as HTMLIFrameElement).contentDocument!;
  }
  /** o documento onde o formulário fica */
  const documentoDoFormulario = () => (opcoes.formularioNoQuadroDeFora ? quadroDeFora() : quadroDeDentro());
  function quadroDeFora(): Document {
    const q = quadro();
    q.body.innerHTML = '';
    return q;
  }

  function desenharGrade(): void {
    const d = quadroDeDentro();
    d.body.innerHTML = '<h2>Escalas</h2><table><tr><th>Escala</th></tr><tr><td>ORDINÁRIO DE TESTE</td></tr></table><button id="sc_adicionar_escala_xp_top">Adicionar Escala</button>';
    d.getElementById('sc_adicionar_escala_xp_top')!.addEventListener('click', () => setTimeout(desenharFormulario, 30));
    botaoExcluir(d);
    plantarChave(d);
  }

  function desenharFormulario(): void {
    novoForm();
    const d = documentoDoFormulario();
    d.body.innerHTML = `
      <h2>Inclusão de Escala</h2>
      <select id="id_sc_field_id_ome_fk">${opcoesDe(OMES)}</select>
      <select id="id_sc_field_id_posto_fk">${opcoesDe([])}</select>
      <select id="id_sc_field_id_natur_servi_fk">${opcoesDe([])}</select>
      <select id="id_sc_field_id_tipo_servi_fk">${opcoesDe([])}</select>
      <select id="id_sc_field_id_turn_servi_fk">${opcoesDe(TURNOS)}</select>
      <input id="id_sc_field_dt_escal_servi" type="text">
      <input id="id_ac_id_pess_fk" type="text"><input id="id_sc_field_id_pess_fk" type="text" value="">
      <select id="id_sc_field_id_categoria_servico_fk">${opcoesDe(CATEGORIAS)}</select>
      <select id="id_sc_field_id_func_oper_fk">${opcoesDe([])}</select>
      <button type="button" id="b-adicionar">Adicionar</button>
      <button type="button" id="b-finalizar">Finalizar Escala</button>
      <div id="adicionados"></div>`;
    const $ = (id: string) => d.getElementById(id) as HTMLSelectElement & HTMLInputElement;
    const texto = (id: string) => $(id).selectedOptions[0]?.textContent ?? '';
    const cascata = (de: string, para: string, textosDe: () => string[]) =>
      $(de).addEventListener('change', () => setTimeout(() => { $(para).innerHTML = opcoesDe(textosDe()); }, 60));
    cascata('id_sc_field_id_ome_fk', 'id_sc_field_id_posto_fk', () => PONTOS);
    cascata('id_sc_field_id_posto_fk', 'id_sc_field_id_natur_servi_fk', () => Object.keys(GRUPOS));
    cascata('id_sc_field_id_natur_servi_fk', 'id_sc_field_id_tipo_servi_fk', () => GRUPOS[texto('id_sc_field_id_natur_servi_fk')] ?? []);
    cascata('id_sc_field_id_tipo_servi_fk', 'id_sc_field_id_func_oper_fk', () => FUNCOES[texto('id_sc_field_id_tipo_servi_fk')] ?? []);
    if (opcoes.desfazOTurno) $('id_sc_field_id_turn_servi_fk').addEventListener('change', () => setTimeout(() => { $('id_sc_field_id_turn_servi_fk').value = ''; }, 20));

    // o autocompletar do jQuery UI: o script pega a instância pelo jQuery do próprio quadro, chama `options.source` e `options.select`
    const busca = $('id_ac_id_pess_fk');
    const interno = $('id_sc_field_id_pess_fk');
    const instancia = {
      options: {
        source: (pedido: { term: string }, resposta: (itens: { label: string; value: string }[]) => void) => {
          setTimeout(() => {
            const itens = Object.entries(MILITARES)
              .filter(([matricula]) => matricula.includes(pedido.term) && !(opcoes.semNoAutocompletar ?? []).includes(matricula))
              .map(([matricula, m]) => ({ label: `${m.nome} - ${matricula}`, value: m.id }));
            resposta(itens);
          }, 40);
        },
        select: function (this: HTMLInputElement, _evento: unknown, ui: { item: { label: string; value: string } }) {
          this.value = ui.item.label;
          interno.value = ui.item.value;
        },
      },
    };
    const jq: any = (el: Element) => ({
      autocomplete: (acao: string) => (el === busca && acao === 'instance' ? instancia : undefined),
      data: (chave: string) => (el === busca && chave === 'ui-autocomplete' ? instancia : undefined),
    });
    jq.Event = (tipo: string) => ({ type: tipo });
    (d.defaultView as any).jQuery = jq;

    $('b-adicionar').addEventListener('click', () => {
      const matricula = Object.entries(MILITARES).find(([, m]) => m.id === interno.value)?.[0];
      if (!matricula) return;
      form.adicionados.push({ matricula, categoria: texto('id_sc_field_id_categoria_servico_fk'), funcao: texto('id_sc_field_id_func_oper_fk') });
      setTimeout(() => {
        d.getElementById('adicionados')!.textContent = 'Militares: ' + form.adicionados.map((a) => `${a.matricula} ${a.categoria} ${a.funcao}`).join(' | ');
        busca.value = '';
        interno.value = '';
      }, 30);
    });
    $('b-finalizar').addEventListener('click', () => {
      if (opcoes.naoAvanca) return;
      form = { ...form, ome: texto('id_sc_field_id_ome_fk'), pontoBase: texto('id_sc_field_id_posto_fk'), grupo: texto('id_sc_field_id_natur_servi_fk'), lancamento: texto('id_sc_field_id_tipo_servi_fk'), turno: texto('id_sc_field_id_turn_servi_fk'), dia: $('id_sc_field_dt_escal_servi').value };
      setTimeout(desenharConfirmacao, 30);
    });
    botaoExcluir(d);
    plantarChave(d);
    opcoes.aoDesenharOFormulario?.(d);
  }

  function desenharConfirmacao(): void {
    const d = documentoDoFormulario();
    let lidos = form.adicionados.slice(opcoes.confirmacaoSemOPrimeiro ? 1 : 0);
    if (opcoes.confirmacaoComUmAMais) lidos = [...lidos, { matricula: '1000044', categoria: 'PRONTO', funcao: 'MOTORISTA' }];
    const corpo = opcoes.comTabela
      ? `<table><tr><th>Matrícula</th><th>Categoria</th><th>Função Operacional</th></tr>${lidos.map((l) => `<tr><td>${l.matricula}</td><td>${l.categoria}</td><td>${l.funcao}</td></tr>`).join('')}</table>`
      : lidos.map((l) => `<p>${l.matricula} - ${l.categoria} - ${l.funcao}</p>`).join('');
    d.body.innerHTML = `<h2>CONFIRMAR INCLUSÃO</h2><p>${form.dia} ${form.turno}</p>${corpo}<button type="button" id="b-confirmar">Confirmar</button>`;
    d.getElementById('b-confirmar')!.addEventListener('click', () => {
      tela.gravados.push({ ome: form.ome, pontoBase: form.pontoBase, grupo: form.grupo, lancamento: form.lancamento, turno: form.turno, dia: form.dia, militares: form.adicionados.slice() });
      recarregar();
    });
    botaoExcluir(d);
    plantarChave(d);
    opcoes.aoDesenharAConfirmacao?.(d);
  }

  /** o quadro recarrega depois de confirmar: sem body (ou o quadro some) por um tempo, e depois volta à grade */
  function recarregar(): void {
    const q = quadro();
    if (opcoes.recarga === 'sem-quadro') pai.removeChild(iframeDoQuadro);
    else q.documentElement.removeChild(q.body);
    if (opcoes.naoVolta) return;
    setTimeout(() => {
      if (opcoes.recarga === 'sem-quadro') pai.appendChild(iframeDoQuadro);
      else q.documentElement.appendChild(q.createElement('body'));
      desenharGrade();
    }, opcoes.recargaMs ?? 300);
  }

  if (opcoes.comecaEm === 'confirmacao') {
    desenharGrade();
    desenharFormulario();
    form.adicionados.push({ matricula: '1000011', categoria: 'PRONTO', funcao: 'MOTORISTA' });
    desenharConfirmacao();
  } else if (opcoes.comecaEm === 'formulario') desenharFormulario();
  else desenharGrade();
  return tela;
}
