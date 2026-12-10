// A folha A4 do documento em PDF (6.161), desenhada com o pdf-lib, sem banco. Retrato, preto e branco com o vinho como acento (o âmbar só na prévia), Helvetica e Helvetica-Bold do próprio
// pdf-lib. As medidas são as do mockup aprovado (classes `vz-folha*`, `vz-tab`, `vz-doc-*` e `vz-roster`), de px para pt na proporção da folha dele (794 px de largura = 595,28 pt: 0,75 pt por px).
// O conteúdo corre de cima para baixo; o que não cabe vai para a folha seguinte, que repete o cabeçalho, o título (com "· continuação") e o cabeçalho da tabela. Um dia da escala do mês, uma
// linha de guarnições e uma linha da lista dos militares nunca se partem. O rodapé (quem gerou e "Página p de n") é desenhado depois de todas as folhas existirem.
import { degrees, PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage, type RGB } from 'pdf-lib';
import { BRASAO_CBMPE_PNG } from './brasao.ts';
import { TEXTOS } from './textos.ts';

export type Cabecalho = { linhaDaUnidade: string; estado: { previa: true; sigla: string } | { previa: false; em: string } };
export type Rodape = { geradoEm: string; por: string };
export type Assinatura = { nome: string | null; posto: string | null; cargo: string };
/** Uma linha da tabela da escala do mês; a vazia tem `posto`, `nome` e `matricula` com '', que saem como traço. */
export type LinhaDoMes = { funcao: string; posto: string; nome: string; matricula: string };
export type DiaNaFolha = { dia: number; semana: string; feriado: string | null; cinza: boolean; turnos: { turno: string; linhas: LinhaDoMes[] }[] };
export type GuarnicaoNaFolha = { nome: string; descricao: string; ativada: boolean; linhas: { funcao: string; posto: string; nome: string; matricula: string; servico: string; vaga: boolean }[] };
export type BlocoDaFolha =
  | { tipo: 'tabela-do-mes'; dias: DiaNaFolha[] }
  | { tipo: 'turno'; titulo: string; horario: string; guarnicoes: GuarnicaoNaFolha[] }
  | { tipo: 'militares'; militares: { posto: string; nome: string; matricula: string; escalado: boolean }[] }
  | { tipo: 'nota'; texto: string };
/** Um texto desenhado: `pagina` começa em 0; `x` e `y` são os do pdf-lib (a origem embaixo, à esquerda). */
export type TextoNaFolha = { pagina: number; texto: string; x: number; y: number; tamanho: number; largura: number };
export type Documento = { cabecalho: Cabecalho; titulo: string; subtitulo: string; blocos: BlocoDaFolha[]; assinatura: Assinatura; rodape: Rodape };

const PX = 0.75;
const A4: [number, number] = [595.28, 841.89];
const MARGEM = 40;
const ESQUERDA = MARGEM;
const DIREITA = A4[0] - MARGEM;
const LARGURA = DIREITA - ESQUERDA;
/** O conteúdo não desce abaixo daqui: embaixo fica o rodapé. */
const CHAO = 50;
/** O espaço entre os blocos da folha (o `gap` de 18 px). */
const VAO = 18 * PX;

const cor = (hex: string): RGB => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
const C = {
  preto: cor('#111111'), t333: cor('#333333'), t444: cor('#444444'), t555: cor('#555555'), t666: cor('#666666'), t777: cor('#777777'), t999: cor('#999999'),
  apagado: cor('#B5B5B5'), fio: cor('#E6E6E6'), rodape: cor('#CCCCCC'), cinza: cor('#F2F3F5'), vinho: cor('#8E1B1B'), pendencia: cor('#8A5A00'), notaFundo: cor('#FFF8E6'), verde: cor('#2F8F5B'),
};

/**
 * As colunas da tabela da escala do mês (larguras do mockup); o nome fica com o que sobra. A da função cresce até 160 px quando o texto pede (a função com o nome da guarnição, "ABT-01 · Socorrista").
 */
function colunasDoMes(funcao = 92 * PX) {
  const dia = 74 * PX, tur = 150 * PX, pat = 64 * PX, mat = 84 * PX;
  const nome = LARGURA - dia - tur - funcao - pat - mat;
  const x = [ESQUERDA, ESQUERDA + dia, ESQUERDA + dia + tur, ESQUERDA + dia + tur + funcao, ESQUERDA + dia + tur + funcao + pat, ESQUERDA + dia + tur + funcao + pat + nome];
  return { x, larguras: [dia, tur, funcao, pat, nome, mat] };
}
const PAD = 8 * PX;
const ALTO_DO_CABECALHO_DA_TABELA = 13 * PX + 10 * PX;

type Fontes = { normal: PDFFont; negrito: PDFFont };
type Estilo = { tamanho: number; negrito?: boolean; cor?: RGB };

class Folhas {
  readonly paginas: PDFPage[] = [];
  pagina!: PDFPage;
  /** o alto do espaço livre na folha de agora */
  y = 0;
  private readonly permitidos: Set<number>;

  readonly doc: PDFDocument;
  readonly fontes: Fontes;
  readonly brasao: PDFImage;
  readonly d: Documento;
  readonly registro: TextoNaFolha[] | undefined;

  constructor(doc: PDFDocument, fontes: Fontes, brasao: PDFImage, d: Documento, registro?: TextoNaFolha[]) {
    this.doc = doc;
    this.fontes = fontes;
    this.brasao = brasao;
    this.d = d;
    this.registro = registro;
    this.permitidos = new Set(fontes.normal.getCharacterSet());
  }

  /** O que a Helvetica não desenha (fora do WinAnsi: o emoji, por exemplo) vira "?". */
  limpo(t: string): string {
    return Array.from(t.replace(/[\r\n\t]+/g, ' ')).map((ch) => (this.permitidos.has(ch.codePointAt(0)!) ? ch : '?')).join('');
  }
  largura(t: string, e: Estilo): number {
    return (e.negrito ? this.fontes.negrito : this.fontes.normal).widthOfTextAtSize(this.limpo(t), e.tamanho);
  }
  /** O texto que cabe na largura; o que passa é cortado com "…". */
  cortar(t: string, max: number, e: Estilo): string {
    const limpo = this.limpo(t);
    if (this.largura(limpo, e) <= max) return limpo;
    let corte = limpo;
    while (corte.length > 0 && this.largura(`${corte}…`, e) > max) corte = corte.slice(0, -1);
    return `${corte.trimEnd()}…`;
  }
  /** As linhas de um texto quebrado na largura, pelas palavras. */
  quebrar(t: string, max: number, e: Estilo): string[] {
    const linhas: string[] = [];
    let atual = '';
    for (const palavra of this.limpo(t).split(' ')) {
      const tentativa = atual ? `${atual} ${palavra}` : palavra;
      if (atual && this.largura(tentativa, e) > max) {
        linhas.push(atual);
        atual = palavra;
      } else atual = tentativa;
    }
    if (atual) linhas.push(atual);
    return linhas;
  }
  texto(t: string, x: number, y: number, e: Estilo & { rotacao?: number; opacidade?: number; pagina?: PDFPage }): number {
    const limpo = this.limpo(t);
    const fonte = e.negrito ? this.fontes.negrito : this.fontes.normal;
    const pagina = e.pagina ?? this.pagina;
    const largura = fonte.widthOfTextAtSize(limpo, e.tamanho);
    pagina.drawText(limpo, { x, y, size: e.tamanho, font: fonte, color: e.cor ?? C.preto, ...(e.rotacao ? { rotate: degrees(e.rotacao) } : {}), ...(e.opacidade !== undefined ? { opacity: e.opacidade } : {}) });
    this.registro?.push({ pagina: this.paginas.indexOf(pagina), texto: limpo, x, y, tamanho: e.tamanho, largura });
    return largura;
  }
  /** O texto alinhado pela direita em `xDireita`. */
  aDireita(t: string, xDireita: number, y: number, e: Estilo, pagina?: PDFPage) {
    this.texto(t, xDireita - this.largura(t, e), y, { ...e, pagina });
  }
  centro(t: string, y: number, e: Estilo) {
    this.texto(t, ESQUERDA + (LARGURA - this.largura(t, e)) / 2, y, e);
  }
  fio(x1: number, y: number, x2: number, espessura: number, c: RGB, pagina?: PDFPage) {
    (pagina ?? this.pagina).drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness: espessura, color: c });
  }
  fioVertical(x: number, y1: number, y2: number, espessura: number, c: RGB) {
    this.pagina.drawLine({ start: { x, y: y1 }, end: { x, y: y2 }, thickness: espessura, color: c });
  }
  fundo(x: number, y: number, largura: number, altura: number, c: RGB) {
    this.pagina.drawRectangle({ x, y, width: largura, height: altura, color: c });
  }
  cabe(altura: number): boolean {
    return this.y - altura >= CHAO;
  }
  /** Uma folha nova: o cabeçalho, o título e, só na primeira, o aviso da prévia. */
  novaPagina() {
    this.pagina = this.doc.addPage(A4);
    this.paginas.push(this.pagina);
    const primeira = this.paginas.length === 1;
    this.y = A4[1] - MARGEM;
    this.cabecalho();
    this.titulo(!primeira);
    if (primeira && this.d.cabecalho.estado.previa) this.aviso(this.d.cabecalho.estado.sigla);
    this.inicioDaPagina = this.y;
  }
  /** A marca d'água da prévia, por cima de tudo (como no mockup), bem clara. */
  private marcaDagua(pagina: PDFPage) {
    const e = { tamanho: 112, negrito: true };
    const t = TEXTOS.marcaDagua;
    const w = this.largura(t, e);
    const alto = e.tamanho * 0.72;
    const r = (35 * Math.PI) / 180;
    // o centro do texto no centro da folha: a origem do texto (embaixo, à esquerda) recua o meio do texto já girado
    const x = A4[0] / 2 - ((w / 2) * Math.cos(r) - (alto / 2) * Math.sin(r));
    const y = A4[1] / 2 - ((w / 2) * Math.sin(r) + (alto / 2) * Math.cos(r));
    this.texto(t, x, y, { ...e, cor: C.pendencia, rotacao: 35, opacidade: 0.08, pagina });
  }
  private cabecalho() {
    const lado = 56 * PX;
    const topo = this.y;
    this.pagina.drawImage(this.brasao, { x: ESQUERDA, y: topo - lado, width: lado, height: lado });
    const { estado } = this.d.cabecalho;
    // à direita: "Publicada em" ou o carimbo da prévia
    const larguraDoQuando = 130;
    if (estado.previa) {
      const e = { tamanho: 13 * PX, negrito: true, cor: C.pendencia };
      const w = this.largura(TEXTOS.carimbo, e) + 20 * PX;
      const h = e.tamanho + 8 * PX;
      const x0 = DIREITA - w - 2;
      const y0 = topo - lado / 2 - 2;
      const giro = -4;
      const rad = (giro * Math.PI) / 180;
      this.pagina.drawRectangle({ x: x0, y: y0, width: w, height: h, borderColor: C.pendencia, borderWidth: 2 * PX, rotate: degrees(giro) });
      const dx = 10 * PX;
      const dy = 4 * PX + 1;
      this.texto(TEXTOS.carimbo, x0 + dx * Math.cos(rad) - dy * Math.sin(rad), y0 + dx * Math.sin(rad) + dy * Math.cos(rad), { ...e, rotacao: giro });
      this.aDireita(TEXTOS.podeMudar, DIREITA, y0 - 13 * PX, { tamanho: 10.5 * PX, cor: C.t444 });
    } else {
      this.aDireita(TEXTOS.publicada, DIREITA, topo - lado / 2 + 2, { tamanho: 12 * PX, negrito: true });
      this.aDireita(TEXTOS.publicadaEm(estado.em), DIREITA, topo - lado / 2 - 10 * PX, { tamanho: 10.5 * PX, cor: C.t444 });
    }
    // a instituição, ao lado do brasão
    const x = ESQUERDA + lado + 16 * PX;
    const max = DIREITA - larguraDoQuando - x;
    let y = topo - 9 * PX;
    this.texto(this.cortar(TEXTOS.estado.toUpperCase(), max, { tamanho: 10.5 * PX }), x, y, { tamanho: 10.5 * PX, cor: C.t444 });
    y -= 13 * PX;
    this.texto(this.cortar(TEXTOS.secretaria.toUpperCase(), max, { tamanho: 10.5 * PX }), x, y, { tamanho: 10.5 * PX, cor: C.t444 });
    y -= 15 * PX;
    this.texto(this.cortar(TEXTOS.corporacao, max, { tamanho: 13 * PX, negrito: true }), x, y, { tamanho: 13 * PX, negrito: true });
    y -= 15 * PX;
    this.texto(this.cortar(this.d.cabecalho.linhaDaUnidade, max, { tamanho: 12 * PX, negrito: true }), x, y, { tamanho: 12 * PX, negrito: true });
    const base = topo - lado - 12 * PX;
    this.fio(ESQUERDA, base, DIREITA, 1 * PX, C.preto);
    this.y = base - VAO;
  }
  private titulo(continuacao: boolean) {
    const topo = this.y;
    const xTexto = ESQUERDA + 6 * PX + 14 * PX;
    const max = DIREITA - xTexto;
    const tamanho = 24 * PX;
    let y = topo - 4 * PX - tamanho * 0.8;
    this.texto(this.cortar(this.d.titulo, max, { tamanho, negrito: true }), xTexto, y, { tamanho, negrito: true });
    y -= 2 * PX + 18 * PX;
    // a linha de baixo: a primeira parte em tinta e o resto (depois do primeiro " · ") apagado; na continuação, o resto é "· continuação"
    const [cabeca = '', ...resto] = this.d.subtitulo.split(' · ');
    const e = { tamanho: 14 * PX };
    const w = this.texto(this.cortar(cabeca, max, e), xTexto, y, { ...e, cor: C.t333 });
    const complemento = continuacao ? TEXTOS.continuacao : resto.length ? `· ${resto.join(' · ')}` : '';
    if (complemento) this.texto(this.cortar(complemento, max - w - 4, e), xTexto + w + 4, y, { ...e, cor: C.t666 });
    const base = y - 5 * PX;
    this.pagina.drawRectangle({ x: ESQUERDA, y: base, width: 6 * PX, height: topo - base, color: C.vinho });
    this.y = base - VAO;
  }
  private aviso(sigla: string) {
    const e = { tamanho: 11 * PX };
    const eb = { ...e, negrito: true };
    const pad = 8 * PX;
    const inicio = this.largura(TEXTOS.avisoDaPrevia, eb) + 8 * PX;
    const linhas = this.quebrar(TEXTOS.textoDoAviso(sigla), LARGURA - 2 * pad - inicio, e);
    const altura = linhas.length * 14 * PX + 2 * pad;
    const base = this.y - altura;
    this.pagina.drawRectangle({ x: ESQUERDA, y: base, width: LARGURA, height: altura, color: C.notaFundo, borderColor: C.pendencia, borderWidth: 1 * PX });
    let y = this.y - pad - e.tamanho * 0.8;
    this.texto(TEXTOS.avisoDaPrevia, ESQUERDA + pad, y, { ...eb, cor: C.pendencia });
    for (const l of linhas) {
      this.texto(l, ESQUERDA + pad + inicio, y, { ...e, cor: C.pendencia });
      y -= 14 * PX;
    }
    this.y = base - VAO;
  }
  // ---------- a escala do mês ----------
  private cabecalhoDaTabela() {
    const e = { tamanho: 11 * PX, negrito: true, cor: C.t333 };
    const altura = ALTO_DO_CABECALHO_DA_TABELA;
    const y = this.y - 5 * PX - e.tamanho * 0.8;
    TEXTOS.colunasDoMes.forEach((t, i) => this.texto(t, this.col.x[i]! + PAD, y, e));
    this.fio(ESQUERDA, this.y - altura, DIREITA, 2 * PX, C.preto);
    this.y -= altura;
  }
  /**
   * A tabela da escala do mês: um bloco por dia, que não se parte entre folhas. O dia que não cabe nem numa folha inteira (muitas faixas e guarnições) é a exceção: continua na folha seguinte,
   * com o número do dia e "(cont.)", e o turno repetido na primeira linha da continuação.
   */
  tabelaDoMes(dias: DiaNaFolha[]) {
    const linhaAlta = 15 * PX + 6 * PX;
    const t = { tamanho: 11.5 * PX };
    type LinhaDoDia = { l: LinhaDoMes; turno: string; primeiraDoTurno: boolean; fimDoTurno: boolean };
    const linhasDe = (d: DiaNaFolha): LinhaDoDia[] => d.turnos.flatMap((x) => x.linhas.map((l, i) => ({ l, turno: x.turno, primeiraDoTurno: i === 0, fimDoTurno: i === x.linhas.length - 1 })));
    const maiorFuncao = Math.max(0, ...dias.flatMap((d) => d.turnos.flatMap((x) => x.linhas.map((l) => this.largura(l.funcao, t)))));
    this.col = colunasDoMes(Math.min(Math.max(92 * PX, maiorFuncao + 2 * PAD + 1), 160 * PX));
    const altoDoDia = (d: DiaNaFolha) => 5 * PX + 20 * PX + 12 * PX + (d.feriado ? 12 * PX : 0) + 4 * PX;
    const alturaDe = (d: DiaNaFolha, linhas: number) => Math.max(Math.max(linhas, 1) * linhaAlta, altoDoDia(d));
    // o cabeçalho da tabela não fica sozinho no pé da folha
    if (dias.length && !this.cabe(ALTO_DO_CABECALHO_DA_TABELA + alturaDe(dias[0]!, linhasDe(dias[0]!).length)) && this.paginaTemConteudo()) this.novaPagina();
    this.cabecalhoDaTabela();
    let inicio = this.y;
    let ultimoFim: number | null = null;
    const virarAFolha = () => {
      if (ultimoFim !== null) this.fio(ESQUERDA, ultimoFim, DIREITA, 1 * PX, C.fio);
      this.novaPagina();
      this.cabecalhoDaTabela();
      inicio = this.y;
    };
    /** Uma parte do dia (o dia inteiro, quase sempre): o bloco do dia à esquerda e as linhas. */
    const desenharParte = (d: DiaNaFolha, linhas: LinhaDoDia[], continuacao: boolean) => {
      const altura = alturaDe(d, linhas.length);
      const topo = this.y;
      const base = topo - altura;
      if (d.cinza) this.fundo(ESQUERDA, base, LARGURA, altura, C.cinza);
      // o dia: o número grande, o dia da semana e o feriado; o fio preto em cima e à direita
      this.fio(ESQUERDA, topo, DIREITA, 1 * PX, C.preto);
      this.fioVertical(this.col.x[1]!, topo, base, 1 * PX, C.preto);
      const larguraDoDia = this.col.larguras[0]! - 2 * PAD;
      let y = topo - 5 * PX - 20 * PX * 0.78;
      this.texto(String(d.dia), ESQUERDA + PAD, y, { tamanho: 20 * PX, negrito: true });
      y -= 12 * PX + 2;
      const semana = `${d.semana.charAt(0).toUpperCase()}${d.semana.slice(1)}${continuacao ? ' (cont.)' : ''}`;
      this.texto(this.cortar(semana, larguraDoDia, { tamanho: 10 * PX }), ESQUERDA + PAD, y, { tamanho: 10 * PX, cor: C.t555 });
      if (d.feriado) {
        y -= 12 * PX;
        this.texto(this.cortar(d.feriado, larguraDoDia, { tamanho: 10 * PX, negrito: true }), ESQUERDA + PAD, y, { tamanho: 10 * PX, negrito: true, cor: C.vinho });
      }
      linhas.forEach(({ l, turno, primeiraDoTurno, fimDoTurno }, i) => {
        const topoDaLinha = topo - i * linhaAlta;
        const yTexto = topoDaLinha - 3 * PX - t.tamanho * 0.8 - 1;
        if (primeiraDoTurno || i === 0) this.texto(this.cortar(turno, this.col.larguras[1]! - 2 * PAD, t), this.col.x[1]! + PAD, yTexto, { ...t, cor: C.t333 });
        this.texto(this.cortar(l.funcao, this.col.larguras[2]! - 2 * PAD, t), this.col.x[2]! + PAD, yTexto, { ...t, cor: C.t333 });
        const vazio = !l.nome;
        const celula = (valor: string, coluna: number, e: Estilo) =>
          this.texto(vazio ? TEXTOS.traco : this.cortar(valor, this.col.larguras[coluna]! - 2 * PAD, e), this.col.x[coluna]! + PAD, yTexto, vazio ? { ...t, cor: C.apagado } : e);
        celula(l.posto, 3, { ...t, cor: C.t333 });
        celula(l.nome, 4, { ...t, negrito: true });
        celula(l.matricula, 5, { ...t, cor: C.t333 });
        if (i < linhas.length - 1) this.fio(fimDoTurno ? this.col.x[1]! : this.col.x[2]!, topoDaLinha - linhaAlta, DIREITA, 1 * PX, C.fio);
      });
      this.y = base;
      ultimoFim = base;
    };
    for (const d of dias) {
      let resto = linhasDe(d);
      let continuacao = false;
      for (;;) {
        if (!this.cabe(alturaDe(d, resto.length)) && this.y !== inicio) virarAFolha();
        // numa folha que acabou de abrir, o que não cabe nela inteira vai em partes
        const quantas = this.cabe(alturaDe(d, resto.length)) ? resto.length : Math.max(1, Math.floor((this.y - CHAO) / linhaAlta));
        desenharParte(d, resto.slice(0, quantas), continuacao);
        resto = resto.slice(quantas);
        if (!resto.length) break;
        continuacao = true;
        virarAFolha();
      }
    }
    if (ultimoFim !== null) this.fio(ESQUERDA, ultimoFim, DIREITA, 1 * PX, C.fio);
  }

  // ---------- o efetivo do dia ----------
  private altoDaGuarnicao(g: GuarnicaoNaFolha) {
    return 2 * PX + 13 * PX * 1.1 + 3 * PX + 1 * PX + Math.max(g.linhas.length, 1) * (14 * PX + 4 * PX);
  }
  private tituloDoTurno(titulo: string, horario: string) {
    const e = { tamanho: 15 * PX, negrito: true };
    const y = this.y - e.tamanho * 0.9;
    const w = this.texto(titulo, ESQUERDA, y, e);
    this.texto(horario, ESQUERDA + w + 10 * PX, y, { tamanho: 11 * PX, cor: C.t555 });
    const base = this.y - e.tamanho * 1.1 - 4 * PX;
    this.fio(ESQUERDA, base, DIREITA, 2 * PX, C.preto);
    this.y = base - 8 * PX;
  }
  private guarnicao(g: GuarnicaoNaFolha, x: number, largura: number, topo: number) {
    const nome = { tamanho: 13 * PX, negrito: true };
    const sit = { tamanho: 9.5 * PX, negrito: true, cor: g.ativada ? C.verde : C.t999 };
    const yCab = topo - 2 * PX - nome.tamanho * 0.85;
    const textoSit = (g.ativada ? TEXTOS.ativada : TEXTOS.naoAtivada).toUpperCase();
    const wSit = this.largura(textoSit, sit);
    const wNome = this.texto(this.cortar(g.nome, largura / 2, nome), x, yCab, nome);
    if (g.descricao) this.texto(this.cortar(g.descricao, largura - wNome - wSit - 16 * PX, { tamanho: 10.5 * PX }), x + wNome + 8 * PX, yCab, { tamanho: 10.5 * PX, cor: C.t555 });
    this.texto(textoSit, x + largura - wSit, yCab, sit);
    const baseCab = topo - 2 * PX - nome.tamanho * 1.1 - 3 * PX;
    this.fio(x, baseCab, x + largura, 1 * PX, C.preto);
    // a tabela: Função, Grad., Nome, Matrícula e Serviço
    const fn = 74 * PX, pat = 44 * PX, mat = 66 * PX, serv = 66 * PX;
    const nomeL = largura - fn - pat - mat - serv;
    const t = { tamanho: 11 * PX };
    const alta = 14 * PX + 4 * PX;
    const p = 4 * PX;
    g.linhas.forEach((l, i) => {
      const topoDaLinha = baseCab - i * alta;
      const y = topoDaLinha - 2 * PX - t.tamanho * 0.8 - 0.5;
      const cinza = l.vaga ? C.apagado : undefined;
      this.texto(this.cortar(l.funcao, fn - 2 * p, t), x + p, y, { ...t, cor: cinza ?? C.t333 });
      if (!l.vaga) this.texto(this.cortar(l.posto, pat - 2 * p, t), x + fn + p, y, { ...t, cor: C.t333 });
      this.texto(l.vaga ? TEXTOS.vaga : this.cortar(l.nome, nomeL - 2 * p, { ...t, negrito: true }), x + fn + pat + p, y, l.vaga ? { ...t, cor: C.apagado } : { ...t, negrito: true });
      if (!l.vaga) {
        this.aDireita(this.cortar(l.matricula, mat - 2 * p, t), x + fn + pat + nomeL + mat - p, y, { ...t, cor: C.t333 });
        this.texto(this.cortar(l.servico, serv - 2 * p, { tamanho: 10 * PX }), x + fn + pat + nomeL + mat + p, y, { tamanho: 10 * PX, cor: C.t555 });
      }
      this.fio(x, topoDaLinha - alta, x + largura, 1 * PX, C.fio);
    });
  }
  turno(b: Extract<BlocoDaFolha, { tipo: 'turno' }>) {
    const larguraDaColuna = (LARGURA - 18 * PX) / 2;
    const pares: GuarnicaoNaFolha[][] = [];
    for (let i = 0; i < b.guarnicoes.length; i += 2) pares.push(b.guarnicoes.slice(i, i + 2));
    const altoDoTitulo = 15 * PX * 1.1 + 4 * PX + 8 * PX;
    pares.forEach((par, i) => {
      const alto = Math.max(...par.map((g) => this.altoDaGuarnicao(g)));
      const precisa = alto + (i === 0 ? altoDoTitulo : 0);
      const abriu = !this.cabe(precisa) && this.paginaTemConteudo() ? (this.novaPagina(), true) : false;
      if (i === 0 || abriu) this.tituloDoTurno(b.titulo, b.horario);
      const topo = this.y;
      par.forEach((g, k) => this.guarnicao(g, ESQUERDA + k * (larguraDaColuna + 18 * PX), larguraDaColuna, topo));
      this.y = topo - alto - 10 * PX;
    });
    if (!pares.length) this.tituloDoTurno(b.titulo, b.horario);
  }

  // ---------- a lista dos militares da escala ----------
  militares(lista: Extract<BlocoDaFolha, { tipo: 'militares' }>['militares']) {
    const e = { tamanho: 11 * PX };
    const alta = 14 * PX + 2 * PX;
    const vao = 16 * PX;
    const coluna = (LARGURA - 2 * vao) / 3;
    const titulo = () => {
      const t = { tamanho: 13 * PX, negrito: true };
      this.texto(TEXTOS.militaresDaEscala, ESQUERDA, this.y - t.tamanho * 0.9, t);
      const base = this.y - t.tamanho * 1.1 - 3 * PX;
      this.fio(ESQUERDA, base, DIREITA, 1 * PX, C.preto);
      this.y = base - 4 * PX;
    };
    const altoDoTitulo = 13 * PX * 1.1 + 3 * PX + 4 * PX;
    for (let i = 0; i < lista.length || i === 0; i += 3) {
      const precisa = alta + (i === 0 ? altoDoTitulo : 0);
      const abriu = !this.cabe(precisa) && this.paginaTemConteudo() ? (this.novaPagina(), true) : false;
      if (i === 0 || abriu) titulo();
      const y = this.y - e.tamanho * 0.85;
      lista.slice(i, i + 3).forEach((m, k) => {
        const x = ESQUERDA + k * (coluna + vao);
        const wMat = this.largura(m.matricula, e);
        this.texto(this.cortar(m.posto, 44 * PX - 2, e), x, y, { ...e, cor: C.t333 });
        const eNome = m.escalado ? { ...e, negrito: true } : { ...e, cor: C.t777 };
        this.texto(this.cortar(m.nome, coluna - 44 * PX - 6 * PX - wMat - 6 * PX, eNome), x + 44 * PX + 6 * PX, y, eNome);
        this.aDireita(m.matricula, x + coluna, y, { ...e, cor: C.t666 });
      });
      this.y -= alta;
      if (!lista.length) break;
    }
  }

  nota(texto: string) {
    const e = { tamanho: 10.5 * PX, cor: C.t555 };
    const linhas = this.quebrar(texto, LARGURA, e);
    const alta = 14 * PX;
    if (!this.cabe(linhas.length * alta) && this.paginaTemConteudo()) this.novaPagina();
    for (const l of linhas) {
      this.texto(l, ESQUERDA, this.y - e.tamanho * 0.85, e);
      this.y -= alta;
    }
  }

  assinatura(a: Assinatura) {
    const e = { tamanho: 11.5 * PX };
    const alto = 40 * PX + 6 * PX + 15 * PX * 2 + 4;
    if (!this.cabe(alto)) this.novaPagina();
    const yLinha = this.y - 40 * PX;
    this.fio(ESQUERDA + (LARGURA - 300 * PX) / 2, yLinha, ESQUERDA + (LARGURA + 300 * PX) / 2, 1 * PX, C.preto);
    let y = yLinha - 6 * PX - e.tamanho * 0.85;
    if (a.nome) {
      this.centro(`${a.nome}${a.posto ? ` · ${a.posto}` : ''}`, y, { ...e, negrito: true });
      y -= 15 * PX;
    }
    this.centro(a.cargo, y, { ...e, cor: C.t444 });
    this.y = y - 6 * PX;
  }

  /** O rodapé de cada folha, com o total de folhas já conhecido, e a marca d'água da prévia. */
  rodapes(r: Rodape) {
    const n = this.paginas.length;
    const e = { tamanho: 9.5 * PX, cor: C.t666 };
    const eb = { tamanho: 9.5 * PX, negrito: true, cor: C.t333 };
    this.paginas.forEach((pagina, i) => {
      const yFio = 26 * PX + 12 * PX + 6 * PX;
      this.fio(ESQUERDA, yFio, DIREITA, 1 * PX, C.rodape, pagina);
      const y = 26 * PX + 3;
      let x = ESQUERDA;
      x += this.texto(TEXTOS.geradoPeloSistema, x, y, { ...e, pagina });
      x += this.texto(r.geradoEm, x, y, { ...eb, pagina });
      this.texto(TEXTOS.porQuem(r.por), x, y, { ...e, pagina });
      this.aDireita(TEXTOS.pagina(i + 1, n), DIREITA, y, e, pagina);
      if (this.d.cabecalho.estado.previa) this.marcaDagua(pagina);
    });
  }

  /** As colunas da tabela da escala do mês que está sendo desenhada. */
  private col = colunasDoMes();
  /** Onde o conteúdo começa na folha de agora (depois do título e do aviso). */
  private inicioDaPagina = 0;
  /** A folha de agora já tem conteúdo depois do título? Uma folha sem nada não abre outra: o que não cabe nela inteira é desenhado assim mesmo. */
  paginaTemConteudo(): boolean {
    return this.y < this.inicioDaPagina;
  }
}

/** Desenha o documento inteiro e devolve o PDF. `registro` (para os testes e a conferência) recebe cada texto desenhado. */
export async function desenharFolhas(d: Documento, opcoes: { registro?: TextoNaFolha[] } = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(d.titulo);
  doc.setProducer('Sistema de Escalas');
  doc.setCreator('Sistema de Escalas');
  const fontes = { normal: await doc.embedFont(StandardFonts.Helvetica), negrito: await doc.embedFont(StandardFonts.HelveticaBold) };
  const brasao = await doc.embedPng(BRASAO_CBMPE_PNG);
  const f = new Folhas(doc, fontes, brasao, d, opcoes.registro);
  f.novaPagina();
  d.blocos.forEach((b) => {
    if (f.paginaTemConteudo()) f.y -= VAO;
    if (b.tipo === 'tabela-do-mes') f.tabelaDoMes(b.dias);
    else if (b.tipo === 'turno') f.turno(b);
    else if (b.tipo === 'militares') f.militares(b.militares);
    else f.nota(b.texto);
  });
  f.assinatura(d.assinatura);
  f.rodapes(d.rodape);
  return doc.save();
}
