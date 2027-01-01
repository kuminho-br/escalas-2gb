// A folha A4 do documento em PDF (6.161), desenhada com o pdf-lib, sem banco. Retrato, preto e branco com o vinho como acento (o âmbar só na prévia), Helvetica e Helvetica-Bold do próprio
// pdf-lib. As medidas são as do mockup aprovado (classes `vz-folha*`, `vz-tab` e `vz-doc-*`), de px para pt na proporção da folha dele (794 px de largura = 595,28 pt: 0,75 pt por px).
// O conteúdo corre de cima para baixo; o que não cabe vai para a folha seguinte, que repete o cabeçalho, o título (com "· continuação") e o cabeçalho da tabela. Um dia da escala do mês e uma
// guarnição do efetivo do dia nunca se partem (o que não cabe nem numa folha inteira é a exceção). Entre os dias, o fio preto; entre os turnos do mesmo dia, o cinza médio mais grosso (6.161.2);
// entre as linhas, o cinza-claro. O efetivo do dia (6.161.3, mockup `efetivo-em-pdf`) é uma tabela por turno, da largura da folha, com a guarnição na coluna da esquerda e nada cortado: o texto
// quebra a linha. O rodapé (quem gerou e "Página p de n") é desenhado depois de todas as folhas existirem.
import { motivoDoAfastamento } from 'contratos';
import { degrees, LineCapStyle, PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage, type RGB } from 'pdf-lib';
import { SISTEMA_NEXUS } from '../nome-do-sistema.ts';
import { BRASAO_CBMPE_PNG } from './brasao.ts';
import type { LinhaDoResumo } from './resumo-por-militar.ts';
import { TEXTOS } from './textos.ts';

/** `aviso`: na prévia, a caixa de explicação e "pode mudar até o dia do serviço" (a escala do mês); sem ele ficam o carimbo e a marca d'água (o efetivo do dia, 6.161.3). */
/** `rotulo` (6.233): no lugar de "Publicada", o que o documento é ("Relatório parcial"), com `em` escrito como está embaixo (e não "em dd/mm/aaaa"). */
export type Cabecalho = { linhaDaUnidade: string; estado: { previa: true; sigla: string; aviso: boolean } | { previa: false; em: string; rotulo?: string } };
export type Rodape = { geradoEm: string; por: string };
/** `cargo` nulo: a assinante não tem função digitada, e a segunda linha não é desenhada (6.161.1). */
export type Assinatura = { nome: string | null; posto: string | null; cargo: string | null };
/** Uma linha da tabela da escala do mês; a vazia tem `posto`, `nome` e `matricula` com '', que saem como traço. */
/** `guarnicao` (6.269): o nome da guarnição da linha, '' na linha vazia única da faixa; quem está sem posto leva 'Sem posto' (com a função vazia). */
/** `servico` (6.285): o nome do serviço da linha (o de quem assume, na permuta), '' na vaga vazia; só sai com `comServico`. */
export type LinhaDoMes = { guarnicao: string; funcao: string; posto: string; nome: string; matricula: string; servico: string };
export type DiaNaFolha = { dia: number; semana: string; feriado: string | null; cinza: boolean; turnos: { turno: string; linhas: LinhaDoMes[] }[] };
/**
 * Uma linha de função no turno do efetivo do dia: a vaga ou quem ocupa; `saiu`: quem deixou o serviço pela permuta autorizada (a linha de baixo, com o nome riscado). `saiuPorAfastamento` (6.181): a
 * vaga que quem manteve o serviço num afastamento deixou aberta: a função sai "(vago)" e, embaixo, a linha de quem saiu (a seta vermelha, "saiu", o nome riscado e o motivo, o tipo do afastamento).
 */
export type LinhaDaGuarnicao =
  | { funcao: string; vaga: true; saiuPorAfastamento?: { posto: string; nome: string; matricula: string; motivo: string } }
  | { funcao: string; vaga: false; posto: string; nome: string; matricula: string; servico: string; saiu: { posto: string; nome: string; matricula: string; /** 6.196: o número do SEI da permuta */ sei?: string | null } | null };
/** `viatura`: a sigla na plaquinha; `horario`: o da guarnição que não é o do turno ("8h às 16h"), embaixo do nome. */
export type GuarnicaoNaFolha = { nome: string; viatura: string | null; horario: string | null; linhas: LinhaDaGuarnicao[] };
/** Uma coluna de uma tabela do relatório (6.233): `peso` reparte a largura da folha; `direita` alinha o texto pela direita (os números); `negrito` põe o texto em destaque (o nome). */
export type ColunaDaParte = { titulo: string; peso: number; direita?: boolean; negrito?: boolean };
/** Uma tabela de uma seção do relatório: `titulo` e `detalhe` ("1ª SB / 2º GB", "votaram 3 de 6") antes dela; sem linhas, sai `vazio` no lugar do cabeçalho e das linhas. */
export type TabelaDaParte = { titulo?: string; detalhe?: string; colunas: ColunaDaParte[]; linhas: string[][]; vazio?: string };
export type BlocoDaFolha =
  /** `comGuarnicao` (6.269): a coluna Guarnição entre o Turno e a Função, quando algum turno do documento tem mais de uma guarnição. */
  | { tipo: 'tabela-do-mes'; dias: DiaNaFolha[]; comGuarnicao?: boolean; /** 6.285: a coluna Serviço, depois da Matrícula (o campo da escala "Informar o serviço do militar no PDF") */ comServico?: boolean }
  /** Uma seção do relatório da enquete (6.233): o título (com `quantos` ao lado), e uma ou mais tabelas; a linha nunca se parte, e a folha seguinte repete o título ("· continuação") e o cabeçalho da tabela. */
  | { tipo: 'parte'; titulo: string; quantos?: string; /** 6.278: começa sempre numa folha nova (a dos motoristas do dia) */ folhaNova?: boolean; tabelas: TabelaDaParte[] }
  /** Uma caixa de aviso do relatório (6.233): `titulo` em negrito e o `texto`; `pendencia` é o âmbar da prévia, `neutro` o cinza. */
  | { tipo: 'nota'; titulo: string; texto: string; tom: 'pendencia' | 'neutro' }
  | { tipo: 'turno'; titulo: string; horario: string; guarnicoes: GuarnicaoNaFolha[] }
  /** O resumo por militar (6.173): depois da tabela do mês e antes da assinatura; sem linhas, nada é desenhado. */
  | { tipo: 'resumo'; linhas: LinhaDoResumo[] };
/** Um texto desenhado: `pagina` começa em 0; `x` e `y` são os do pdf-lib (a origem embaixo, à esquerda). */
export type TextoNaFolha = { pagina: number; texto: string; x: number; y: number; tamanho: number; largura: number; italico: boolean; cor: RGB };
/** Um fio horizontal desenhado (para os testes e a conferência): `pagina` começa em 0. */
export type FioNaFolha = { pagina: number; x1: number; x2: number; y: number; espessura: number; cor: RGB };
/** Um ícone desenhado (para os testes): a troca da permuta (vinho) ou a seta para baixo de quem saiu por afastamento (vermelho); `x` e `y` são o canto de cima à esquerda. */
export type IconeNaFolha = { pagina: number; tipo: 'troca' | 'saida'; x: number; y: number; cor: RGB };
/** O símbolo do Nexus no pé de cada folha (9.3): o canto de baixo à esquerda em (x, y) e o lado do quadrado, em pt. */
export type MarcaNaFolha = { pagina: number; x: number; y: number; lado: number; cor: RGB };
/** Um fundo de cor desenhado (para os testes): onde está o retângulo, com `y` o de baixo. */
export type FundoNaFolha = { pagina: number; x: number; y: number; largura: number; altura: number; cor: RGB };
/** `assinatura`: nula no efetivo do dia (6.161.3), que termina no último turno. */
export type Documento = { cabecalho: Cabecalho; titulo: string; subtitulo: string; blocos: BlocoDaFolha[]; assinatura: Assinatura | null; rodape: Rodape };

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
  preto: cor('#111111'), t333: cor('#333333'), t444: cor('#444444'), t555: cor('#555555'), t666: cor('#666666'), t777: cor('#777777'),
  apagado: cor('#B5B5B5'), fio: cor('#E6E6E6'), rodape: cor('#CCCCCC'), cinza: cor('#F2F3F5'), vinho: cor('#8E1B1B'), pendencia: cor('#8A5A00'), notaFundo: cor('#FFF8E6'),
  // 6.181: a seta de quem saiu por afastamento (o vermelho de alerta do sistema) e o "(vago)" da função
  alerta: cor('#B3261E'), vago: cor('#8A8A8A'),
  // entre os turnos do mesmo dia (6.161.2): mais escuro e mais grosso que o fio das linhas
  entreTurnos: cor('#8C8C8C'),
  // o efetivo do dia (6.161.3): o fio entre as linhas, a coluna da guarnição, a vaga e o fundo da plaquinha
  fioDoTurno: cor('#E4E4E4'), colunaDaGuarnicao: cor('#F4F4F5'), vaga: cor('#9A9A9A'), branco: cor('#FFFFFF'),
  // o resumo por militar (6.173): o fundo de uma linha sim, outra não, o fio entre as linhas e o contorno da etiqueta
  linhaPar: cor('#F5F5F6'), fioDoResumo: cor('#DADADA'), etiqueta: cor('#BDBDBD'),
};

/**
 * As colunas da tabela da escala do mês (larguras do mockup); o nome fica com o que sobra. A da função cresce até 160 px quando o texto pede. Com `guarnicao` > 0 (6.269), a coluna Guarnição entra
 * entre o Turno e a Função; sem ela, as seis colunas ficam onde sempre estiveram. `i` guarda o índice de cada coluna (quem desenha não conta com números fixos).
 */
type IndicesDoMes = { dia: number; turno: number; guarnicao: number | null; funcao: number; posto: number; nome: number; matricula: number; servico: number | null };
function colunasDoMes(funcao = 92 * PX, guarnicao = 0, servico = 0) {
  const dia = 74 * PX, tur = 150 * PX, pat = 64 * PX, mat = 84 * PX;
  const nome = LARGURA - dia - tur - guarnicao - funcao - pat - mat - servico;
  // o Serviço (6.285) fica no fim, depois da Matrícula
  const larguras = [dia, tur, ...(guarnicao > 0 ? [guarnicao] : []), funcao, pat, nome, mat, ...(servico > 0 ? [servico] : [])];
  const x = larguras.map((_, k) => ESQUERDA + larguras.slice(0, k).reduce((a, b) => a + b, 0));
  const g = guarnicao > 0 ? 1 : 0;
  const i: IndicesDoMes = { dia: 0, turno: 1, guarnicao: g ? 2 : null, funcao: 2 + g, posto: 3 + g, nome: 4 + g, matricula: 5 + g, servico: servico > 0 ? 6 + g : null };
  return { x, larguras, i };
}
const PAD = 8 * PX;
const ALTO_DO_CABECALHO_DA_TABELA = 13 * PX + 10 * PX;

/** As colunas do turno do efetivo do dia (6.161.3, larguras do mockup): Guarnição, Função, Grad., Nome, Matrícula e Serviço; o Nome fica com o resto. */
const COLUNAS_DO_TURNO = (() => {
  const fixas = [112 * PX, 118 * PX, 50 * PX, 0, 72 * PX, 76 * PX];
  const larguras = fixas.map((l, i) => (i === 3 ? LARGURA - fixas.reduce((a, b) => a + b, 0) : l));
  return { x: larguras.map((_, i) => ESQUERDA + larguras.slice(0, i).reduce((a, b) => a + b, 0)), larguras };
})();
/** As medidas do turno, do CSS do mockup (`vz-ef-*`). */
const TURNO = {
  /** a célula: 3 px em cima e embaixo, 8 px à esquerda e 6 px à direita; o fio de baixo, 1 px */
  padCima: 3 * PX, padBaixo: 3 * PX, padEsquerda: 8 * PX, padDireita: 6 * PX, fio: 1 * PX,
  /** a linha do texto: 14 px; a da linha de quem saiu, 13 px */
  linha: 14 * PX, linhaDoSaiu: 13 * PX,
  /** o título: a linha de 22 px (20 px × 1,1), 5 px até o fio vinho de 2 px */
  alturaDoTitulo: 22 * PX + 5 * PX + 2 * PX,
  /** o cabeçalho da tabela: 6 px em cima, a linha de 12 px, 4 px embaixo e o fio preto de 1 px */
  alturaDoCabecalho: 6 * PX + 12 * PX + 4 * PX + 1 * PX,
  /** o fio preto entre uma guarnição e outra (2 px: 1 px a mais que o fio da linha que ele cobre) */
  separador: 2 * PX, alemDoSeparador: 1 * PX,
  /** a coluna da guarnição: 5 px em cima e embaixo, 8 px dos lados */
  padDaGuarnicao: 5 * PX, ladoDaGuarnicao: 8 * PX,
};
const E = {
  funcao: { tamanho: 11 * PX, cor: C.t333 }, posto: { tamanho: 11 * PX, cor: C.t333 }, nome: { tamanho: 11 * PX, negrito: true, cor: C.preto },
  matricula: { tamanho: 11 * PX, cor: C.t333 }, servico: { tamanho: 10.5 * PX, cor: C.t555 }, vaga: { tamanho: 11 * PX, italico: true, cor: C.vaga },
  entrou: { tamanho: 9.5 * PX, cor: C.t555 }, saiu: { tamanho: 10.5 * PX, cor: C.t444 }, riscado: { tamanho: 10.5 * PX, cor: C.t666 },
  // 6.181: a função "(vago)" (itálico cinza, como a vaga) e o motivo de quem saiu por afastamento (cinza, sem risco)
  vago: { tamanho: 11 * PX, italico: true, cor: C.vago }, motivo: { tamanho: 10.5 * PX, cor: C.t555 },
  cabecalho: { tamanho: 10 * PX, negrito: true, cor: C.t777 },
  guarnicao: { tamanho: 13 * PX, negrito: true, cor: C.preto }, placa: { tamanho: 9.5 * PX, negrito: true, cor: C.preto }, hora: { tamanho: 10.5 * PX, negrito: true, cor: C.vinho },
};
/** As medidas do resumo por militar, do CSS do mockup (`rm-*`, 6.173). */
const RESUMO = {
  /** o espaço entre a tabela e o resumo (o `gap` de 22 px) */
  espaco: 22 * PX,
  /** o título: a linha de 17,6 px (16 px × 1,1), 5 px até o fio preto de 2 px */
  alturaDoTitulo: 17.6 * PX + 5 * PX + 2 * PX,
  /** o cabeçalho das colunas: 5 px em cima, a linha de 12 px, 4 px embaixo e o fio preto de 1 px */
  alturaDoCabecalho: 5 * PX + 12 * PX + 4 * PX + 1 * PX,
  /** a linha do militar: 7 px em cima e embaixo, 6 px dos lados, 8 px entre as colunas, a linha de texto de 16 px e o fio de baixo de 1 px */
  padVertical: 7 * PX, lado: 6 * PX, vao: 8 * PX, linha: 16 * PX, fio: 1 * PX,
  /** a matrícula (50 px, ou a maior, se passar) e o total (24 px) */
  matricula: 50 * PX, total: 24 * PX,
  /** a coluna do militar mede o nome mais longo da escala, até 45% da largura da folha; o que passa disso é cortado com "…" */
  maxDoMilitar: 0.45,
  /** a etiqueta do serviço: o contorno de 1 px, os cantos de 3 px, 6 px dos lados e a linha de 15 px; 5 px entre as etiquetas e 4 px entre as linhas */
  etiqueta: { borda: 1 * PX, raio: 3 * PX, lado: 6 * PX, linha: 15 * PX, entre: 5 * PX, entreLinhas: 4 * PX },
};
const ER = {
  titulo: { tamanho: 16 * PX, negrito: true, cor: C.preto }, quantos: { tamanho: 11.5 * PX, cor: C.t555 },
  cabecalho: { tamanho: 10 * PX, negrito: true, cor: C.t777 },
  posto: { tamanho: 11 * PX, cor: C.t333 }, nome: { tamanho: 11 * PX, negrito: true, cor: C.preto }, matricula: { tamanho: 11 * PX, cor: C.t444 }, total: { tamanho: 12 * PX, negrito: true, cor: C.preto },
  dia: { tamanho: 11 * PX, negrito: true, cor: C.preto }, turno: { tamanho: 11 * PX, cor: C.t444 },
};
/** As medidas e os estilos das seções do relatório da enquete (6.233), no desenho do resumo por militar: o título e o cabeçalho das colunas são os dele. */
const SECAO = {
  /** o espaço entre uma seção e a anterior, e entre duas tabelas da mesma seção */
  espaco: RESUMO.espaco, entreTabelas: 12 * PX,
  alturaDoTitulo: RESUMO.alturaDoTitulo, alturaDoCabecalho: RESUMO.alturaDoCabecalho,
  /** o título da tabela: a linha de 14 px e 4 px até o cabeçalho */
  alturaDoSubtitulo: 14 * PX + 4 * PX,
  /** a linha: 4 px em cima e embaixo, 6 px dos lados, a linha de texto de 14 px e o fio de baixo de 1 px */
  padVertical: 4 * PX, lado: 6 * PX, linha: 14 * PX, fio: 1 * PX,
};
const ES = {
  subtitulo: { tamanho: 12 * PX, negrito: true, cor: C.preto }, detalhe: { tamanho: 11 * PX, cor: C.t555 },
  celula: { tamanho: 11 * PX, cor: C.t333 }, negrito: { tamanho: 11 * PX, negrito: true, cor: C.preto }, vazio: { tamanho: 11 * PX, italico: true, cor: C.vaga },
};
/** A linha de base do texto numa linha de altura `alta` que começa em `topo`: as maiúsculas no meio da linha. */
const linhaDeBase = (topo: number, alta: number, tamanho: number) => topo - (alta + 0.72 * tamanho) / 2;

type Fontes = { normal: PDFFont; negrito: PDFFont; italico: PDFFont };
type Estilo = { tamanho: number; negrito?: boolean; italico?: boolean; cor?: RGB };
/** Um texto de uma célula do turno, já quebrado: `dx` a partir do começo do texto da coluna; `desde`: a linha (da célula) em que começa; `riscar`: o nome de quem saiu (`'vinho'`: o risco em vinho de 1,5 px, o de quem saiu por afastamento). */
type Celula = { coluna: number; linhas: string[]; e: Estilo; dx?: number; desde?: number; riscar?: true | 'vinho' };
/** Uma linha da tabela do turno, medida: a altura conta o fio de baixo; `fio`: a linha de quem entrou pela permuta não tem. */
type LinhaDoTurno = { celulas: Celula[]; alta: number; padCima: number; altura: number; fio: boolean; icone: 'troca' | 'saida' | null };
/** As colunas do resumo (x do pdf-lib): o militar alinhado pela direita em `militarDireita`, a matrícula, o total (centralizado em 24 px) e os dias e turnos, até `diasDireita`. */
type ColunasDoResumo = { militarX: number; militarDireita: number; matriculaX: number; totalX: number; diasX: number; diasDireita: number };
/** Uma linha do resumo, medida: onde cai cada etiqueta (`x` e a linha dela), e a altura, que decide se a linha cabe na folha. */
type LinhaDoResumoMedida = { l: LinhaDoResumo; etiquetas: { x: number; linha: number; dia: string; turno: string; largura: number; larguraDoDia: number; larguraDoEspaco: number }[]; altura: number };
type GuarnicaoMedida = { g: GuarnicaoNaFolha; linhas: LinhaDoTurno[]; nome: string[]; placa: string[]; hora: string[]; alturaDaColuna: number; altura: number };

/** As linhas da guarnição como unidades de quebra: a "entrou por permuta" (sem o fio de baixo) e a "saiu" logo abaixo dela são uma só (6.161.4). */
function unidadesDe(linhas: LinhaDoTurno[]): { n: number; altura: number }[] {
  const unidades: { n: number; altura: number }[] = [];
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i]!;
    const seguinte = linhas[i + 1];
    if (!l.fio && seguinte) {
      unidades.push({ n: 2, altura: l.altura + seguinte.altura });
      i++;
    } else unidades.push({ n: 1, altura: l.altura });
  }
  return unidades;
}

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
  readonly fios: FioNaFolha[] | undefined;
  readonly fundos: FundoNaFolha[] | undefined;
  readonly icones: IconeNaFolha[] | undefined;
  readonly marcas: MarcaNaFolha[] | undefined;

  constructor(doc: PDFDocument, fontes: Fontes, brasao: PDFImage, d: Documento, registro?: TextoNaFolha[], fios?: FioNaFolha[], fundos?: FundoNaFolha[], icones?: IconeNaFolha[], marcas?: MarcaNaFolha[]) {
    this.doc = doc;
    this.fontes = fontes;
    this.brasao = brasao;
    this.d = d;
    this.registro = registro;
    this.fios = fios;
    this.fundos = fundos;
    this.icones = icones;
    this.marcas = marcas;
    this.permitidos = new Set(fontes.normal.getCharacterSet());
  }

  /** O que a Helvetica não desenha (fora do WinAnsi: o emoji, por exemplo) vira "?". */
  limpo(t: string): string {
    return Array.from(t.replace(/[\r\n\t]+/g, ' ')).map((ch) => (this.permitidos.has(ch.codePointAt(0)!) ? ch : '?')).join('');
  }
  fonte(e: Estilo): PDFFont {
    return e.italico ? this.fontes.italico : e.negrito ? this.fontes.negrito : this.fontes.normal;
  }
  largura(t: string, e: Estilo): number {
    return this.fonte(e).widthOfTextAtSize(this.limpo(t), e.tamanho);
  }
  /** O texto que cabe na largura; o que passa é cortado com "…". */
  cortar(t: string, max: number, e: Estilo): string {
    const limpo = this.limpo(t);
    if (this.largura(limpo, e) <= max) return limpo;
    let corte = limpo;
    while (corte.length > 0 && this.largura(`${corte}…`, e) > max) corte = corte.slice(0, -1);
    return `${corte.trimEnd()}…`;
  }
  /** As linhas de um texto quebrado na largura, pelas palavras; a palavra maior que a largura inteira se parte pelas letras (nada sai cortado, 6.161.3). */
  quebrar(t: string, max: number, e: Estilo): string[] {
    const linhas: string[] = [];
    let atual = '';
    for (const palavra of this.limpo(t).split(' ')) {
      for (const pedaco of this.partir(palavra, max, e)) {
        const tentativa = atual ? `${atual} ${pedaco}` : pedaco;
        if (atual && this.largura(tentativa, e) > max) {
          linhas.push(atual);
          atual = pedaco;
        } else atual = tentativa;
      }
    }
    if (atual) linhas.push(atual);
    return linhas;
  }
  private partir(palavra: string, max: number, e: Estilo): string[] {
    if (this.largura(palavra, e) <= max) return [palavra];
    const pedacos: string[] = [];
    let atual = '';
    for (const ch of Array.from(palavra)) {
      if (atual && this.largura(atual + ch, e) > max) {
        pedacos.push(atual);
        atual = ch;
      } else atual += ch;
    }
    if (atual) pedacos.push(atual);
    return pedacos;
  }
  texto(t: string, x: number, y: number, e: Estilo & { rotacao?: number; opacidade?: number; pagina?: PDFPage }): number {
    const limpo = this.limpo(t);
    const fonte = this.fonte(e);
    const pagina = e.pagina ?? this.pagina;
    const largura = fonte.widthOfTextAtSize(limpo, e.tamanho);
    pagina.drawText(limpo, { x, y, size: e.tamanho, font: fonte, color: e.cor ?? C.preto, ...(e.rotacao ? { rotate: degrees(e.rotacao) } : {}), ...(e.opacidade !== undefined ? { opacity: e.opacidade } : {}) });
    this.registro?.push({ pagina: this.paginas.indexOf(pagina), texto: limpo, x, y, tamanho: e.tamanho, largura, italico: Boolean(e.italico), cor: e.cor ?? C.preto });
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
    const p = pagina ?? this.pagina;
    p.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness: espessura, color: c });
    this.fios?.push({ pagina: this.paginas.indexOf(p), x1, x2, y, espessura, cor: c });
  }
  fioVertical(x: number, y1: number, y2: number, espessura: number, c: RGB) {
    this.pagina.drawLine({ start: { x, y: y1 }, end: { x, y: y2 }, thickness: espessura, color: c });
  }
  fundo(x: number, y: number, largura: number, altura: number, c: RGB) {
    this.pagina.drawRectangle({ x, y, width: largura, height: altura, color: c });
    this.fundos?.push({ pagina: this.paginas.indexOf(this.pagina), x, y, largura, altura, cor: c });
  }
  cabe(altura: number): boolean {
    return this.y - altura >= CHAO;
  }
  /** Uma folha nova: o cabeçalho, o título e, só na primeira, o aviso da prévia (quando o documento o pede). */
  novaPagina() {
    this.pagina = this.doc.addPage(A4);
    this.paginas.push(this.pagina);
    const primeira = this.paginas.length === 1;
    this.y = A4[1] - MARGEM;
    this.cabecalho();
    this.titulo(!primeira);
    // o que cabe numa folha inteira (o cabeçalho e o título têm a mesma altura em toda folha)
    this.alturaUtil = this.y - CHAO;
    const { estado } = this.d.cabecalho;
    if (primeira && estado.previa && estado.aviso) this.aviso(estado.sigla);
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
    // 9.4.2: o brasão (PNG de 256 × 248) cabe na caixa quadrada do cabeçalho na proporção dele, sem esticar, centrado na vertical
    const altura = (lado * this.brasao.height) / this.brasao.width;
    this.pagina.drawImage(this.brasao, { x: ESQUERDA, y: topo - lado + (lado - altura) / 2, width: lado, height: altura });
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
      if (estado.aviso) this.aDireita(TEXTOS.podeMudar, DIREITA, y0 - 13 * PX, { tamanho: 10.5 * PX, cor: C.t444 });
    } else {
      this.aDireita(estado.rotulo ?? TEXTOS.publicada, DIREITA, topo - lado / 2 + 2, { tamanho: 12 * PX, negrito: true });
      this.aDireita(estado.rotulo ? estado.em : TEXTOS.publicadaEm(estado.em), DIREITA, topo - lado / 2 - 10 * PX, { tamanho: 10.5 * PX, cor: C.t444 });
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
    TEXTOS.colunasDoMes(this.col.i.guarnicao !== null, this.col.i.servico !== null).forEach((t, i) => this.texto(t, this.col.x[i]! + PAD, y, e));
    this.fio(ESQUERDA, this.y - altura, DIREITA, 2 * PX, C.preto);
    this.y -= altura;
  }
  /**
   * A tabela da escala do mês: um bloco por dia, que não se parte entre folhas. O dia que não cabe nem numa folha inteira (muitas faixas e guarnições) é a exceção: continua na folha seguinte,
   * com o número do dia e "(cont.)", e o turno repetido na primeira linha da continuação.
   */
  tabelaDoMes(dias: DiaNaFolha[], comGuarnicao = false, comServico = false) {
    const linhaAlta = 15 * PX + 6 * PX;
    /** a linha de texto de uma célula que quebra (a Função): o mesmo passo do corpo da linha, sem o respiro de cima e de baixo */
    const passo = 14 * PX;
    const t = { tamanho: 11.5 * PX };
    /** `branca`: a linha de enchimento que dá lugar ao nome da guarnição que quebra em mais linhas do que o grupo tem (sem traço nem fio); `grupo`: a guarnição da linha (-1 sem a coluna). */
    type LinhaDoDia = {
      l: LinhaDoMes; turno: string; primeiraDoTurno: boolean; fimDoTurno: boolean;
      grupo: number; primeiraDaGuarnicao: boolean; fimDaGuarnicao: boolean; textoDaGuarnicao: string[]; branca: boolean;
      textoDaFuncao: string[]; textoDoServico: string[]; altura: number;
    };
    const larguraDaFuncao = (col: ReturnType<typeof colunasDoMes>) => col.larguras[col.i.funcao]! - 2 * PAD;
    // as larguras: a Função cresce até 160 px com o maior texto dela; a Guarnição vale a maior palavra dos nomes (de 60 a 140 px), porque o nome quebra pelas palavras; o Serviço (6.285), a maior palavra dos
    // nomes de serviço (de 56 a 96 px). Com as três ligadas, o Nome fica com 90 px no mínimo: para isso a Função encolhe até 92 px, depois a Guarnição até 60 px e depois o Serviço até 56 px
    const maiorFuncao = Math.max(0, ...dias.flatMap((d) => d.turnos.flatMap((x) => x.linhas.map((l) => this.largura(l.funcao, t)))));
    const maiorPalavra = comGuarnicao ? Math.max(0, ...dias.flatMap((d) => d.turnos.flatMap((x) => x.linhas.flatMap((l) => this.limpo(l.guarnicao).split(' ').map((p) => this.largura(p, t)))))) : 0;
    const maiorServico = comServico ? Math.max(0, ...dias.flatMap((d) => d.turnos.flatMap((x) => x.linhas.flatMap((l) => this.limpo(l.servico).split(' ').map((p) => this.largura(p, t)))))) : 0;
    let larguraDaFuncaoPedida = Math.min(Math.max(92 * PX, maiorFuncao + 2 * PAD + 1), 160 * PX);
    let larguraDaGuarnicao = comGuarnicao ? Math.min(Math.max(60 * PX, maiorPalavra + 2 * PAD + 1), 140 * PX) : 0;
    let larguraDoServico = comServico ? Math.min(Math.max(56 * PX, maiorServico + 2 * PAD + 1), 96 * PX) : 0;
    // sem a coluna Serviço o PDF sai como antes (6.285): a regra dos 90 px só vale com ela
    let falta = comServico ? 90 * PX - (LARGURA - (74 + 150 + 64 + 84) * PX - larguraDaFuncaoPedida - larguraDaGuarnicao - larguraDoServico) : 0;
    if (falta > 0) {
      const daFuncao = Math.min(falta, larguraDaFuncaoPedida - 92 * PX);
      larguraDaFuncaoPedida -= daFuncao;
      falta -= daFuncao;
    }
    if (falta > 0 && comGuarnicao) {
      const daGuarnicao = Math.min(falta, larguraDaGuarnicao - 60 * PX);
      larguraDaGuarnicao -= daGuarnicao;
      falta -= daGuarnicao;
    }
    if (falta > 0 && comServico) larguraDoServico -= Math.min(falta, larguraDoServico - 56 * PX);
    this.col = colunasDoMes(larguraDaFuncaoPedida, larguraDaGuarnicao, larguraDoServico);
    const col = this.col;
    const indice = col.i;
    const nomesQuebrados = new Map<string, string[]>();
    const quebrarGuarnicao = (nome: string) => {
      let linhas = nomesQuebrados.get(nome);
      if (!linhas) nomesQuebrados.set(nome, (linhas = nome ? this.quebrar(nome, col.larguras[indice.guarnicao!]! - 2 * PAD, t) : []));
      return linhas;
    };
    const larguraDoServicoNaCelula = indice.servico !== null ? col.larguras[indice.servico]! - 2 * PAD : 0;
    // a linha tem a altura do maior número de linhas entre a Função e o Serviço (os dois quebram pelas palavras)
    const alturaDaLinha = (textoDaFuncao: string[], textoDoServico: string[]) => linhaAlta + Math.max(0, textoDaFuncao.length - 1, textoDoServico.length - 1) * passo;
    const linhasDe = (d: DiaNaFolha): LinhaDoDia[] => {
      let grupo = 0;
      return d.turnos.flatMap((x) => {
        const reais = x.linhas.map((l, i): LinhaDoDia => {
          // sem a coluna Guarnição, quem está sem posto leva o rótulo na Função (como sempre levou)
          const funcao = l.funcao || (!comGuarnicao && l.guarnicao === TEXTOS.semPosto ? TEXTOS.semPosto : '');
          const textoDaFuncao = funcao ? this.quebrar(funcao, larguraDaFuncao(col), t) : [];
          const textoDoServico = indice.servico !== null && l.servico ? this.quebrar(l.servico, larguraDoServicoNaCelula, t) : [];
          return { l, turno: x.turno, primeiraDoTurno: i === 0, fimDoTurno: i === x.linhas.length - 1, grupo: -1, primeiraDaGuarnicao: false, fimDaGuarnicao: false, textoDaGuarnicao: [], branca: false, textoDaFuncao, textoDoServico, altura: alturaDaLinha(textoDaFuncao, textoDoServico) };
        });
        if (!comGuarnicao) return reais;
        // as linhas seguidas da mesma guarnição formam um grupo; o grupo cujo nome quebra em mais linhas do que ele tem ganha linhas em branco no fim
        const saida: LinhaDoDia[] = [];
        for (let i = 0; i < reais.length; ) {
          let fim = i;
          while (fim + 1 < reais.length && reais[fim + 1]!.l.guarnicao === reais[i]!.l.guarnicao) fim++;
          const membros = reais.slice(i, fim + 1);
          const texto = quebrarGuarnicao(reais[i]!.l.guarnicao);
          const brancas = Math.max(0, texto.length - membros.length);
          const ultimaReal = membros[membros.length - 1]!;
          const turnoFim = ultimaReal.fimDoTurno;
          membros.forEach((m, k) => Object.assign(m, { grupo, primeiraDaGuarnicao: k === 0, fimDaGuarnicao: k === membros.length - 1 && brancas === 0, textoDaGuarnicao: texto, fimDoTurno: false }));
          saida.push(...membros);
          for (let b = 0; b < brancas; b++) {
            saida.push({ l: { guarnicao: reais[i]!.l.guarnicao, funcao: '', posto: '', nome: '', matricula: '', servico: '' }, turno: x.turno, primeiraDoTurno: false, fimDoTurno: false, grupo, primeiraDaGuarnicao: false, fimDaGuarnicao: b === brancas - 1, textoDaGuarnicao: texto, branca: true, textoDaFuncao: [], textoDoServico: [], altura: linhaAlta });
          }
          saida[saida.length - 1]!.fimDoTurno = turnoFim;
          grupo++;
          i = fim + 1;
        }
        return saida;
      });
    };
    const altoDoDia = (d: DiaNaFolha) => 5 * PX + 20 * PX + 12 * PX + (d.feriado ? 12 * PX : 0) + 4 * PX;
    const alturaDe = (d: DiaNaFolha, linhas: LinhaDoDia[]) => Math.max(linhas.reduce((a, l) => a + l.altura, 0), linhaAlta, altoDoDia(d));
    // o cabeçalho da tabela não fica sozinho no pé da folha
    if (dias.length && !this.cabe(ALTO_DO_CABECALHO_DA_TABELA + alturaDe(dias[0]!, linhasDe(dias[0]!))) && this.paginaTemConteudo()) this.novaPagina();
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
      const altura = alturaDe(d, linhas);
      const topo = this.y;
      const base = topo - altura;
      if (d.cinza) this.fundo(ESQUERDA, base, LARGURA, altura, C.cinza);
      // o dia: o número grande, o dia da semana e o feriado; o fio preto em cima e à direita
      this.fio(ESQUERDA, topo, DIREITA, 1 * PX, C.preto);
      this.fioVertical(col.x[indice.turno]!, topo, base, 1 * PX, C.preto);
      const larguraDoDia = col.larguras[indice.dia]! - 2 * PAD;
      let y = topo - 5 * PX - 20 * PX * 0.78;
      this.texto(String(d.dia), ESQUERDA + PAD, y, { tamanho: 20 * PX, negrito: true });
      y -= 12 * PX + 2;
      const semana = `${d.semana.charAt(0).toUpperCase()}${d.semana.slice(1)}${continuacao ? ' (cont.)' : ''}`;
      this.texto(this.cortar(semana, larguraDoDia, { tamanho: 10 * PX }), ESQUERDA + PAD, y, { tamanho: 10 * PX, cor: C.t555 });
      if (d.feriado) {
        y -= 12 * PX;
        this.texto(this.cortar(d.feriado, larguraDoDia, { tamanho: 10 * PX, negrito: true }), ESQUERDA + PAD, y, { tamanho: 10 * PX, negrito: true, cor: C.vinho });
      }
      let topoDaLinha = topo;
      // o nome da guarnição corre pelas linhas dela nesta parte; se a parte começa no meio do grupo, o nome recomeça na primeira linha (como o turno)
      let textoJaDesenhado = 0;
      linhas.forEach((linha, i) => {
        const { l, turno, primeiraDoTurno, fimDoTurno, branca } = linha;
        const yTexto = topoDaLinha - 3 * PX - t.tamanho * 0.8 - 1;
        if (primeiraDoTurno || i === 0) this.texto(this.cortar(turno, col.larguras[indice.turno]! - 2 * PAD, t), col.x[indice.turno]! + PAD, yTexto, { ...t, cor: C.t333 });
        if (indice.guarnicao !== null) {
          if (i === 0 || linhas[i - 1]!.grupo !== linha.grupo) textoJaDesenhado = 0;
          const ultimaDoGrupoNaParte = i === linhas.length - 1 || linhas[i + 1]!.grupo !== linha.grupo;
          // sobra de texto só se a parte tem menos linhas do grupo do que o nome tem de linhas (o grupo maior que a folha): o resto vai junto na última, cortado
          const restante = linha.textoDaGuarnicao.slice(textoJaDesenhado);
          const texto = ultimaDoGrupoNaParte && restante.length > 1 ? this.cortar(restante.join(' '), col.larguras[indice.guarnicao]! - 2 * PAD, t) : (restante[0] ?? '');
          textoJaDesenhado++;
          if (texto) this.texto(texto, col.x[indice.guarnicao]! + PAD, yTexto, { ...t, cor: C.t333 });
        }
        linha.textoDaFuncao.forEach((parte, k) => this.texto(parte, col.x[indice.funcao]! + PAD, yTexto - k * passo, { ...t, cor: C.t333 }));
        if (!branca) {
          const vazio = !l.nome;
          const celula = (valor: string, coluna: number, e: Estilo) =>
            this.texto(vazio ? TEXTOS.traco : this.cortar(valor, col.larguras[coluna]! - 2 * PAD, e), col.x[coluna]! + PAD, yTexto, vazio ? { ...t, cor: C.apagado } : e);
          celula(l.posto, indice.posto, { ...t, cor: C.t333 });
          celula(l.nome, indice.nome, { ...t, negrito: true });
          celula(l.matricula, indice.matricula, { ...t, cor: C.t333 });
          // 6.285: o serviço da linha (o de quem assume, na permuta), quebrado pelas palavras como a Função; a vaga vazia leva o traço
          if (indice.servico !== null) {
            if (vazio) celula('', indice.servico, { ...t, cor: C.t333 });
            else linha.textoDoServico.forEach((parte, k) => this.texto(parte, col.x[indice.servico!]! + PAD, yTexto - k * passo, { ...t, cor: C.t333 }));
          }
        }
        topoDaLinha -= linha.altura;
        // entre dois turnos do mesmo dia, o fio cinza médio mais grosso, da coluna do Turno; entre duas guarnições, o cinza-claro, da coluna da Guarnição; entre as linhas da mesma, o cinza-claro,
        // da Função (a linha em branco do nome não tem fio). Só entre duas linhas desta parte: nunca no pé nem no topo da folha
        if (i < linhas.length - 1) {
          if (fimDoTurno) this.fio(col.x[indice.turno]!, topoDaLinha, DIREITA, 1.5 * PX, C.entreTurnos);
          else if (linhas[i + 1]!.branca) return;
          else if (linha.fimDaGuarnicao) this.fio(col.x[indice.guarnicao!]!, topoDaLinha, DIREITA, 1 * PX, C.fio);
          else this.fio(col.x[indice.funcao]!, topoDaLinha, DIREITA, 1 * PX, C.fio);
        }
      });
      this.y = base;
      ultimoFim = base;
    };
    /** Quantas linhas de `resto` cabem no que resta da folha (ao menos uma). */
    const quantasCabem = (resto: LinhaDoDia[]) => {
      let soma = 0;
      let n = 0;
      for (const r of resto) {
        if (soma + r.altura > this.y - CHAO) break;
        soma += r.altura;
        n++;
      }
      return Math.max(1, n);
    };
    for (const d of dias) {
      let resto = linhasDe(d);
      let continuacao = false;
      for (;;) {
        if (!this.cabe(alturaDe(d, resto)) && this.y !== inicio) virarAFolha();
        // numa folha que acabou de abrir, o que não cabe nela inteira vai em partes
        let quantas = this.cabe(alturaDe(d, resto)) ? resto.length : quantasCabem(resto);
        // com a coluna Guarnição, a parte termina no fim de uma guarnição (e o nome dela não se parte), se houver onde cortar; senão, no meio, e a seguinte repete o nome
        if (comGuarnicao && quantas < resto.length && !resto[quantas]!.primeiraDaGuarnicao) {
          let corte = quantas;
          while (corte >= 1 && !resto[corte]!.primeiraDaGuarnicao) corte--;
          if (corte >= 1) quantas = corte;
        }
        desenharParte(d, resto.slice(0, quantas), continuacao);
        resto = resto.slice(quantas);
        if (!resto.length) break;
        continuacao = true;
        virarAFolha();
      }
    }
    if (ultimoFim !== null) this.fio(ESQUERDA, ultimoFim, DIREITA, 1 * PX, C.fio);
  }

  // ---------- o efetivo do dia (6.161.3) ----------
  /** O título do turno: "Turno A" em vinho e o horário ao lado; o fio vinho embaixo. */
  private tituloDoTurno(titulo: string, horario: string) {
    const e = { tamanho: 20 * PX, negrito: true, cor: C.vinho };
    const topo = this.y;
    const y = linhaDeBase(topo, 22 * PX, e.tamanho);
    const w = this.texto(titulo, ESQUERDA, y, e);
    this.texto(horario, ESQUERDA + w + 10 * PX, y, { tamanho: 13 * PX, negrito: true, cor: C.t333 });
    this.fio(ESQUERDA, topo - TURNO.alturaDoTitulo + 1 * PX, DIREITA, 2 * PX, C.vinho);
    this.y = topo - TURNO.alturaDoTitulo;
  }
  /** Os títulos das colunas, com o fio preto embaixo. */
  private cabecalhoDoTurno() {
    const topo = this.y;
    const y = linhaDeBase(topo - 6 * PX, 12 * PX, E.cabecalho.tamanho);
    TEXTOS.colunasDoTurno.forEach((t, i) => this.texto(t, COLUNAS_DO_TURNO.x[i]! + (i === 0 ? 8 : 6) * PX, y, E.cabecalho));
    this.fio(ESQUERDA, topo - TURNO.alturaDoCabecalho + 0.5 * PX, DIREITA, 1 * PX, C.preto);
    this.y = topo - TURNO.alturaDoCabecalho;
  }
  private util(coluna: number) {
    return COLUNAS_DO_TURNO.larguras[coluna]! - TURNO.padEsquerda - TURNO.padDireita;
  }
  /** Uma linha da tabela, medida pela célula mais alta. */
  private linhaDoTurno(celulas: Celula[], o: { alta?: number; padCima?: number; fio?: boolean; icone?: 'troca' | 'saida' } = {}): LinhaDoTurno {
    const alta = o.alta ?? TURNO.linha;
    const padCima = o.padCima ?? TURNO.padCima;
    const linhas = Math.max(1, ...celulas.map((c) => (c.desde ?? 0) + c.linhas.length));
    return { celulas, alta, padCima, altura: padCima + linhas * alta + TURNO.padBaixo + TURNO.fio, fio: o.fio ?? true, icone: o.icone ?? null };
  }
  /** As linhas de uma guarnição e a coluna dela, medidas (o texto já quebrado na largura de cada coluna). */
  private medirGuarnicao(g: GuarnicaoNaFolha): GuarnicaoMedida {
    const linhas: LinhaDoTurno[] = [];
    for (const l of g.linhas) {
      const funcao: Celula = { coluna: 1, linhas: this.quebrar(l.funcao, this.util(1), E.funcao), e: E.funcao };
      if (l.vaga && l.saiuPorAfastamento) {
        // 6.181: a função "(vago)", sem o fio de baixo, e a linha de quem saiu, no desenho da permuta: a graduação, a seta vermelha para baixo, "saiu", o nome riscado em vinho, o motivo e a matrícula
        const s = l.saiuPorAfastamento;
        linhas.push(this.linhaDoTurno([funcao, { coluna: 3, linhas: [TEXTOS.vago], e: E.vago }], { fio: false }));
        const antes = 12 * PX + 5 * PX;
        const depoisDoSaiu = antes + this.largura(`${TEXTOS.saiu} `, E.saiu);
        const nome = this.quebrar(s.nome, this.util(3) - depoisDoSaiu, E.riscado);
        const motivo = motivoDoAfastamento(s.motivo);
        // o motivo, 1 espaço depois do nome, na mesma linha quando cabe; senão, na linha de baixo, alinhado ao nome
        const dx = depoisDoSaiu + this.largura(`${nome.at(-1) ?? ''} `, E.riscado);
        const cabeAoLado = dx + this.largura(motivo, E.motivo) <= this.util(3);
        linhas.push(
          this.linhaDoTurno(
            [
              { coluna: 2, linhas: this.quebrar(s.posto, this.util(2), E.saiu), e: E.saiu },
              { coluna: 3, linhas: [TEXTOS.saiu], e: E.saiu, dx: antes },
              { coluna: 3, linhas: nome, e: E.riscado, dx: depoisDoSaiu, riscar: 'vinho' },
              cabeAoLado
                ? { coluna: 3, linhas: [motivo], e: E.motivo, dx, desde: Math.max(0, nome.length - 1) }
                : { coluna: 3, linhas: this.quebrar(motivo, this.util(3) - depoisDoSaiu, E.motivo), e: E.motivo, dx: depoisDoSaiu, desde: nome.length },
              { coluna: 4, linhas: this.quebrar(s.matricula, this.util(4), E.saiu), e: E.saiu },
            ],
            { alta: TURNO.linhaDoSaiu, padCima: 0, icone: 'saida' },
          ),
        );
        continue;
      }
      if (l.vaga) {
        linhas.push(this.linhaDoTurno([funcao, { coluna: 3, linhas: [TEXTOS.vaga], e: E.vaga }]));
        continue;
      }
      const nome = this.quebrar(l.nome, this.util(3), E.nome);
      const celulas: Celula[] = [
        funcao,
        { coluna: 2, linhas: this.quebrar(l.posto, this.util(2), E.posto), e: E.posto },
        { coluna: 3, linhas: nome, e: E.nome },
        { coluna: 4, linhas: this.quebrar(l.matricula, this.util(4), E.matricula), e: E.matricula },
        { coluna: 5, linhas: this.quebrar(l.servico, this.util(5), E.servico), e: E.servico },
      ];
      if (l.saiu) {
        // "entrou por permuta", com o número do SEI quando há (6.196), 6 px depois do nome, na mesma linha quando cabe; senão, na linha de baixo, quebrada na largura da coluna
        const ultima = nome.at(-1) ?? '';
        const dx = this.largura(ultima, E.nome) + 6 * PX;
        const entrou = TEXTOS.entrouPorPermuta(l.saiu.sei ?? null);
        const cabeAoLado = dx + this.largura(entrou, E.entrou) <= this.util(3);
        celulas.push({ coluna: 3, linhas: cabeAoLado ? [entrou] : this.quebrar(entrou, this.util(3), E.entrou), e: E.entrou, dx: cabeAoLado ? dx : 0, desde: cabeAoLado ? Math.max(0, nome.length - 1) : nome.length });
        linhas.push(this.linhaDoTurno(celulas, { fio: false }));
        // quem saiu: a graduação, o ícone de troca, "saiu" e o nome riscado, a matrícula
        const antes = 12 * PX + 5 * PX;
        const depoisDoSaiu = antes + this.largura(`${TEXTOS.saiu} `, E.saiu);
        linhas.push(
          this.linhaDoTurno(
            [
              { coluna: 2, linhas: this.quebrar(l.saiu.posto, this.util(2), E.saiu), e: E.saiu },
              { coluna: 3, linhas: [TEXTOS.saiu], e: E.saiu, dx: antes },
              { coluna: 3, linhas: this.quebrar(l.saiu.nome, this.util(3) - depoisDoSaiu, E.riscado), e: E.riscado, dx: depoisDoSaiu, riscar: true },
              { coluna: 4, linhas: this.quebrar(l.saiu.matricula, this.util(4), E.saiu), e: E.saiu },
            ],
            { alta: TURNO.linhaDoSaiu, padCima: 0, icone: 'troca' },
          ),
        );
      } else linhas.push(this.linhaDoTurno(celulas));
    }
    const util = COLUNAS_DO_TURNO.larguras[0]! - 2 * TURNO.ladoDaGuarnicao;
    const nome = this.quebrar(g.nome, util, E.guarnicao);
    const placa = g.viatura ? this.quebrar(g.viatura, util - 10 * PX, E.placa) : [];
    const hora = g.horario ? this.quebrar(g.horario, util, E.hora) : [];
    const alturaDaColuna =
      2 * TURNO.padDaGuarnicao + nome.length * 15 * PX + (placa.length ? 3 * PX + placa.length * 13 * PX + 2 * PX : 0) + (hora.length ? 3 * PX + hora.length * 13 * PX : 0);
    const altura = Math.max(alturaDaColuna, linhas.reduce((s, l) => s + l.altura, 0));
    return { g, linhas, nome, placa, hora, alturaDaColuna, altura };
  }
  /**
   * A coluna da guarnição: o fundo cinza claro, o nome, a plaquinha da viatura e o horário próprio. No pedaço de uma guarnição partida entre folhas (6.161.4), `altura` pode ser menor que a coluna
   * inteira: o nome vem sempre (o pedaço nunca é mais baixo que ele), e a plaquinha e o horário só se couberem no fundo daquele pedaço.
   */
  private colunaDaGuarnicao(m: GuarnicaoMedida, topo: number, altura: number) {
    const x = ESQUERDA + TURNO.ladoDaGuarnicao;
    this.fundo(ESQUERDA, topo - altura, COLUNAS_DO_TURNO.larguras[0]!, altura, C.colunaDaGuarnicao);
    let y = topo - TURNO.padDaGuarnicao;
    // o chão da coluna: o fundo menos o respiro de baixo
    const chao = topo - altura + TURNO.padDaGuarnicao - 0.01;
    for (const l of m.nome) {
      this.texto(l, x, linhaDeBase(y, 15 * PX, E.guarnicao.tamanho), E.guarnicao);
      y -= 15 * PX;
    }
    if (m.placa.length && y - 3 * PX - (m.placa.length * 13 * PX + 2 * PX) >= chao) {
      y -= 3 * PX;
      const alto = m.placa.length * 13 * PX + 2 * PX;
      const largo = Math.max(...m.placa.map((l) => this.largura(l, E.placa))) + 10 * PX;
      this.pagina.drawRectangle({ x, y: y - alto, width: largo, height: alto, color: C.branco, borderColor: C.preto, borderWidth: 1 * PX });
      let yp = y - 1 * PX;
      for (const l of m.placa) {
        this.texto(l, x + 5 * PX, linhaDeBase(yp, 13 * PX, E.placa.tamanho), E.placa);
        yp -= 13 * PX;
      }
      y -= alto;
    }
    if (m.hora.length && y - 3 * PX - m.hora.length * 13 * PX >= chao) {
      y -= 3 * PX;
      for (const l of m.hora) {
        this.texto(l, x, linhaDeBase(y, 13 * PX, E.hora.tamanho), E.hora);
        y -= 13 * PX;
      }
    }
  }
  /** O ícone de troca do mockup (12 px, traço vinho de 2 sobre 24), com o canto de cima à esquerda em (x, y). */
  private iconeDeTroca(x: number, y: number) {
    for (const d of ['M7 4 3 8l4 4', 'M3 8h14', 'm17 20 4-4-4-4', 'M21 16H7'])
      this.pagina.drawSvgPath(d, { x, y, scale: (12 * PX) / 24, borderColor: C.vinho, borderWidth: 2, borderLineCap: LineCapStyle.Round });
    this.icones?.push({ pagina: this.paginas.indexOf(this.pagina), tipo: 'troca', x, y, cor: C.vinho });
  }
  /**
   * O símbolo do Nexus numa cor só, com o canto de baixo à esquerda em (x, y) e `lado` pt de lado (9.3; as formas são as de `docs/telas/refatoracao/marca-nexus/simbolos.js`, o cabo liso). Sobre o papel branco, o vão
   * onde uma peça passa por trás da outra é uma faixa branca: o cabo passa por trás do mosquetão embaixo e pela frente em cima.
   */
  private marcaNoPe(pagina: PDFPage, x: number, y: number, lado: number) {
    const escala = lado / 100;
    const topo = y + lado;
    const desenhar = (d: string, o: { cor: RGB; largura: number }) => pagina.drawSvgPath(d, { x, y: topo, scale: escala, borderColor: o.cor, borderWidth: o.largura });
    const CABO = 'M20 96 V52 a20 20 0 0 1 40 0 V96';
    const ARCO_DO_CABO = 'M20 52 a20 20 0 0 1 40 0';
    const ARCO_DO_MOSQUETAO = 'M40 58 a20 20 0 0 0 40 0';
    const tinta = { cor: C.t333, largura: 12.5 };
    const vao = { cor: C.branco, largura: 19 };
    desenhar(CABO, tinta);
    desenhar(ARCO_DO_MOSQUETAO, vao);
    desenhar('M40 24 V58 a20 20 0 0 0 40 0 L73 24 a16.5 16.5 0 0 0 -33 0 Z', tinta);
    // a trava de rosca: o retângulo de 19 × 26 girado 11,6° para o lado, centrado em (76,4; 39)
    const giro = (-11.6 * Math.PI) / 180;
    const canto = ([px, py]: [number, number]) => `${(76.4 + px * Math.cos(giro) - py * Math.sin(giro)).toFixed(2)} ${(39 + px * Math.sin(giro) + py * Math.cos(giro)).toFixed(2)}`;
    pagina.drawSvgPath(`M${canto([-9.5, -13])} L${canto([9.5, -13])} L${canto([9.5, 13])} L${canto([-9.5, 13])} Z`, { x, y: topo, scale: escala, color: C.t333 });
    desenhar('M70.6 57.4 L88.4 53.8', { cor: C.branco, largura: 2 });
    desenhar(ARCO_DO_CABO, vao);
    desenhar(ARCO_DO_CABO, tinta);
    this.marcas?.push({ pagina: this.paginas.indexOf(pagina), x, y, lado, cor: C.t333 });
  }
  /** A seta para baixo de quem saiu por afastamento (6.181; 12 px, traço vermelho de 2,4 sobre 24: o haste `M12 4v15` e a ponta `m6 13 6 6 6-6`), com o canto de cima à esquerda em (x, y). */
  private iconeDeSaida(x: number, y: number) {
    for (const d of ['M12 4v15', 'm6 13 6 6 6-6'])
      this.pagina.drawSvgPath(d, { x, y, scale: (12 * PX) / 24, borderColor: C.alerta, borderWidth: 2.4, borderLineCap: LineCapStyle.Round });
    this.icones?.push({ pagina: this.paginas.indexOf(this.pagina), tipo: 'saida', x, y, cor: C.alerta });
  }
  /** Uma linha da tabela a partir de `topo`; `altura` pode ser maior que a dela (a última da guarnição, quando a coluna da guarnição é mais alta). */
  private desenharLinha(l: LinhaDoTurno, topo: number, altura: number) {
    for (const c of l.celulas) {
      const x = COLUNAS_DO_TURNO.x[c.coluna]! + TURNO.padEsquerda + (c.dx ?? 0);
      c.linhas.forEach((t, i) => {
        const y = linhaDeBase(topo - l.padCima - ((c.desde ?? 0) + i) * l.alta, l.alta, c.e.tamanho);
        const w = this.texto(t, x, y, c.e);
        // o risco no meio das minúsculas (o de quem saiu por afastamento é vinho, de 1,5 px)
        if (c.riscar) this.fio(x, y + 0.26 * c.e.tamanho, x + w, c.riscar === 'vinho' ? 1.5 * PX : 1 * PX, c.riscar === 'vinho' ? C.vinho : C.t666);
      });
    }
    if (l.icone) {
      const x = COLUNAS_DO_TURNO.x[3]! + TURNO.padEsquerda;
      const y = topo - l.padCima - (l.alta - 12 * PX) / 2;
      if (l.icone === 'saida') this.iconeDeSaida(x, y);
      else this.iconeDeTroca(x, y);
    }
    if (l.fio) this.fio(COLUNAS_DO_TURNO.x[1]!, topo - altura + TURNO.fio / 2, DIREITA, TURNO.fio, C.fioDoTurno);
  }
  /**
   * O turno: o título e a tabela. O turno inteiro vai para a folha seguinte quando não cabe no que resta e cabe numa folha inteira; o maior que uma folha começa onde está e se parte entre as
   * guarnições, com o título e o cabeçalho da tabela repetidos. A guarnição que não cabe nem numa folha inteira é a exceção: parte-se entre as linhas, com a coluna dela repetida.
   */
  turno(b: Extract<BlocoDaFolha, { tipo: 'turno' }>) {
    const medidas = b.guarnicoes.map((g) => this.medirGuarnicao(g));
    const topoDaTabela = TURNO.alturaDoTitulo + TURNO.alturaDoCabecalho;
    const total = topoDaTabela + medidas.reduce((s, m, i) => s + m.altura + (i ? TURNO.alemDoSeparador : 0), 0);
    if (!this.cabe(total) && this.paginaTemConteudo() && total <= this.alturaUtil) this.novaPagina();
    let aberta = false;
    const abrir = () => {
      this.tituloDoTurno(b.titulo, b.horario);
      this.cabecalhoDoTurno();
      aberta = true;
    };
    if (!medidas.length) abrir();
    for (const m of medidas) {
      const precisa = (aberta ? TURNO.alemDoSeparador : topoDaTabela) + m.altura;
      if (!this.cabe(precisa) && (aberta || this.paginaTemConteudo())) {
        this.novaPagina();
        aberta = false;
      }
      if (aberta) {
        // o fio preto entre uma guarnição e outra, de ponta a ponta, por cima do fio da linha de cima
        this.fio(ESQUERDA, this.y, DIREITA, TURNO.separador, C.preto);
        this.y -= TURNO.alemDoSeparador;
      } else abrir();
      this.desenharGuarnicao(m, abrir);
    }
  }
  private desenharGuarnicao(m: GuarnicaoMedida, abrir: () => void) {
    let resto = m.linhas;
    // o pedaço de uma guarnição partida nunca é mais baixo que o nome dela (6.161.4)
    const doNome = 2 * TURNO.padDaGuarnicao + m.nome.length * 15 * PX;
    for (;;) {
      // as linhas que cabem nesta folha (todas, quase sempre); a linha "entrou por permuta" e a "saiu" logo abaixo dela contam como uma só (6.161.4)
      const unidades = unidadesDe(resto);
      let cabem = 0;
      let soma = 0;
      for (const u of unidades) {
        if (!this.cabe(Math.max(soma + u.altura, doNome))) break;
        soma += u.altura;
        cabem += u.n;
      }
      // nenhuma cabe no resto da folha: desenha só a primeira (6.161.4), em vez de todas passando do pé. O turno já abre uma folha nova para a guarnição que não cabe no resto, e cada pedaço
      // seguinte começa numa folha nova: aqui a primeira unidade só deixa de caber quando é mais alta que uma folha inteira
      if (cabem === 0) cabem = unidades[0]!.n;
      const parte = resto.slice(0, cabem);
      const inteira = parte.length === m.linhas.length;
      const altura = inteira ? m.altura : Math.max(parte.reduce((s, l) => s + l.altura, 0), doNome);
      const topo = this.y;
      this.colunaDaGuarnicao(m, topo, altura);
      let y = topo;
      parte.forEach((l, i) => {
        this.desenharLinha(l, y, i === parte.length - 1 ? y - (topo - altura) : l.altura);
        y -= l.altura;
      });
      this.y = topo - altura;
      resto = resto.slice(cabem);
      if (!resto.length) return;
      this.novaPagina();
      abrir();
    }
  }

  // ---------- o resumo por militar (6.173) ----------
  /** As colunas: a do militar mede o posto e o nome mais longos desta escala (até 45% da folha), a da matrícula, 50 px ou a maior matrícula. */
  private colunasDoResumo(linhas: LinhaDoResumo[]): ColunasDoResumo {
    const R = RESUMO;
    const espaco = this.largura(' ', ER.posto);
    const doMilitar = (l: LinhaDoResumo) => this.largura(l.posto.toUpperCase(), ER.posto) + espaco + this.largura(l.nome, ER.nome);
    const militar = Math.min(Math.max(...linhas.map(doMilitar)), R.maxDoMilitar * LARGURA);
    const matricula = Math.max(R.matricula, ...linhas.map((l) => this.largura(l.matricula, ER.matricula)));
    const militarX = ESQUERDA + R.lado;
    const matriculaX = militarX + militar + R.vao;
    const totalX = matriculaX + matricula + R.vao;
    return { militarX, militarDireita: militarX + militar, matriculaX, totalX, diasX: totalX + R.total + R.vao, diasDireita: DIREITA - R.lado };
  }
  /** A linha de um militar, medida: as etiquetas vão da esquerda para a direita e a que não cabe no resto da linha começa a seguinte; a altura é a das linhas de etiquetas mais os 7 px de cima e de baixo. */
  private medirLinhaDoResumo(l: LinhaDoResumo, c: ColunasDoResumo): LinhaDoResumoMedida {
    const E = RESUMO.etiqueta;
    const larguraDoEspaco = this.largura(' ', ER.turno);
    let x = c.diasX;
    let linha = 0;
    const etiquetas = l.servicos.map((s) => {
      const dia = String(s.dia).padStart(2, '0');
      const turno = TEXTOS.turnoDoServico(s.turno);
      const larguraDoDia = this.largura(dia, ER.dia);
      const largura = 2 * (E.borda + E.lado) + larguraDoDia + larguraDoEspaco + this.largura(turno, ER.turno);
      if (x > c.diasX && x + largura > c.diasDireita + 0.01) {
        linha++;
        x = c.diasX;
      }
      const posicao = { x, linha, dia, turno, largura, larguraDoDia, larguraDoEspaco };
      x += largura + E.entre;
      return posicao;
    });
    const linhas = linha + 1;
    const alta = E.linha + 2 * E.borda;
    const altura = 2 * RESUMO.padVertical + Math.max(RESUMO.linha, linhas * alta + (linhas - 1) * E.entreLinhas) + RESUMO.fio;
    return { l, etiquetas, altura };
  }
  /** O título: "Resumo por militar" e, a 10 px, a quantidade e a ordem (na folha seguinte, "· continuação"); o fio preto de 2 px embaixo. */
  private tituloDoResumo(quantos: number, continuacao: boolean) {
    const topo = this.y;
    const y = linhaDeBase(topo, 17.6 * PX, ER.titulo.tamanho);
    const w = this.texto(TEXTOS.resumo, ESQUERDA, y, ER.titulo);
    this.texto(continuacao ? TEXTOS.continuacao : TEXTOS.resumoQuantos(quantos), ESQUERDA + w + 10 * PX, y, ER.quantos);
    this.fio(ESQUERDA, topo - RESUMO.alturaDoTitulo + 1 * PX, DIREITA, 2 * PX, C.preto);
    this.y = topo - RESUMO.alturaDoTitulo;
  }
  private cabecalhoDoResumo(c: ColunasDoResumo) {
    const topo = this.y;
    const y = linhaDeBase(topo - 5 * PX, 12 * PX, ER.cabecalho.tamanho);
    const [militar, matricula, total, dias] = TEXTOS.colunasDoResumo;
    this.aDireita(militar, c.militarDireita, y, ER.cabecalho);
    this.texto(matricula, c.matriculaX, y, ER.cabecalho);
    this.texto(total, c.totalX + (RESUMO.total - this.largura(total, ER.cabecalho)) / 2, y, ER.cabecalho);
    this.texto(dias, c.diasX, y, ER.cabecalho);
    this.fio(ESQUERDA, topo - RESUMO.alturaDoCabecalho + 0.5 * PX, DIREITA, 1 * PX, C.preto);
    this.y = topo - RESUMO.alturaDoCabecalho;
  }
  /** O contorno da etiqueta: retângulo de cantos arredondados com fundo branco, o canto de cima à esquerda em (x, y). A borda de 1 px fica por dentro da caixa, como no CSS. */
  private etiqueta(x: number, y: number, largura: number, altura: number) {
    const { borda, raio } = RESUMO.etiqueta;
    const meia = borda / 2;
    const w = largura - borda;
    const h = altura - borda;
    const r = raio - meia;
    const d = `M ${r} 0 H ${w - r} A ${r} ${r} 0 0 1 ${w} ${r} V ${h - r} A ${r} ${r} 0 0 1 ${w - r} ${h} H ${r} A ${r} ${r} 0 0 1 0 ${h - r} V ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`;
    this.pagina.drawSvgPath(d, { x: x + meia, y: y - meia, color: C.branco, borderColor: C.etiqueta, borderWidth: borda });
  }
  /** Uma linha do resumo a partir de `topo`: o fundo (na sombreada), o militar, a matrícula, o total, as etiquetas e o fio de baixo. */
  private desenharLinhaDoResumo(m: LinhaDoResumoMedida, c: ColunasDoResumo, topo: number, sombreada: boolean) {
    const R = RESUMO;
    const base = topo - m.altura;
    if (sombreada) this.fundo(ESQUERDA, base, LARGURA, m.altura, C.linhaPar);
    const dentro = topo - R.padVertical;
    const yDe = (e: Estilo) => linhaDeBase(dentro, R.linha, e.tamanho);
    // o militar alinhado pela direita: o nome encosta na matrícula e o posto vem antes dele; o nome que passa da coluna é cortado, e o posto fica
    const posto = m.l.posto.toUpperCase();
    const espaco = this.largura(' ', ER.posto);
    // 0,01 pt de folga: a coluna do nome mais longo é a soma das três larguras, e a subtração devolve esse nome com erro de ponto flutuante, que o `cortar` tomaria por falta de lugar
    const nome = this.cortar(m.l.nome, Math.max(0, c.militarDireita - c.militarX - this.largura(posto, ER.posto) - espaco) + 0.01, ER.nome);
    const xNome = c.militarDireita - this.largura(nome, ER.nome);
    this.texto(nome, xNome, yDe(ER.nome), ER.nome);
    this.texto(posto, xNome - espaco - this.largura(posto, ER.posto), yDe(ER.posto), ER.posto);
    this.texto(m.l.matricula, c.matriculaX, yDe(ER.matricula), ER.matricula);
    const total = String(m.l.servicos.length);
    this.texto(total, c.totalX + (R.total - this.largura(total, ER.total)) / 2, yDe(ER.total), ER.total);
    const E = R.etiqueta;
    for (const e of m.etiquetas) {
      const topoDaEtiqueta = dentro - e.linha * (E.linha + 2 * E.borda + E.entreLinhas);
      this.etiqueta(e.x, topoDaEtiqueta, e.largura, E.linha + 2 * E.borda);
      const y = linhaDeBase(topoDaEtiqueta - E.borda, E.linha, ER.dia.tamanho);
      const x = e.x + E.borda + E.lado;
      this.texto(e.dia, x, y, ER.dia);
      this.texto(e.turno, x + e.larguraDoDia + e.larguraDoEspaco, y, ER.turno);
    }
    this.fio(ESQUERDA, base + R.fio / 2, DIREITA, R.fio, C.fioDoResumo);
  }
  /**
   * O resumo por militar, depois da tabela: o título, o cabeçalho das colunas e uma linha por militar. A linha nunca se parte: a que não cabe no resto da folha vai inteira para a seguinte, com o
   * título "· continuação" e o cabeçalho das colunas; o título e o cabeçalho não ficam sozinhos no pé (vão com a primeira linha). Sem linhas, nada é desenhado.
   */
  resumo(linhas: LinhaDoResumo[]) {
    if (!linhas.length) return;
    const c = this.colunasDoResumo(linhas);
    const medidas = linhas.map((l) => this.medirLinhaDoResumo(l, c));
    if (this.paginaTemConteudo()) {
      if (this.cabe(RESUMO.espaco + RESUMO.alturaDoTitulo + RESUMO.alturaDoCabecalho + medidas[0]!.altura)) this.y -= RESUMO.espaco;
      else this.novaPagina();
    }
    this.tituloDoResumo(linhas.length, false);
    this.cabecalhoDoResumo(c);
    let inicio = this.y;
    // o fundo vai na 2ª, 4ª… linha de cada trecho (como no mockup, onde o cabeçalho conta como a 1ª)
    let naFolha = 0;
    for (const m of medidas) {
      // uma folha que acabou de abrir não abre outra: a linha que não cabe nela é desenhada assim mesmo
      if (!this.cabe(m.altura) && this.y !== inicio) {
        this.novaPagina();
        this.tituloDoResumo(linhas.length, true);
        this.cabecalhoDoResumo(c);
        inicio = this.y;
        naFolha = 0;
      }
      this.desenharLinhaDoResumo(m, c, this.y, naFolha % 2 === 1);
      this.y -= m.altura;
      naFolha++;
    }
  }

  // ---------- o relatório da enquete (6.233) ----------
  /** A caixa de aviso do relatório: o título em negrito e o texto quebrado na largura; o âmbar da prévia ou o cinza. Não se parte entre folhas. */
  nota(b: Extract<BlocoDaFolha, { tipo: 'nota' }>) {
    const e = { tamanho: 11 * PX };
    const eb = { ...e, negrito: true };
    const pad = 8 * PX;
    const pendencia = b.tom === 'pendencia';
    const titulo = this.quebrar(b.titulo, LARGURA - 2 * pad, eb);
    const linhas = this.quebrar(b.texto, LARGURA - 2 * pad, e);
    const altura = (titulo.length + linhas.length) * 14 * PX + 2 * pad;
    if (!this.cabe(altura) && this.paginaTemConteudo()) this.novaPagina();
    const base = this.y - altura;
    this.pagina.drawRectangle({ x: ESQUERDA, y: base, width: LARGURA, height: altura, color: pendencia ? C.notaFundo : C.cinza, borderColor: pendencia ? C.pendencia : C.t666, borderWidth: 1 * PX });
    let y = this.y - pad - e.tamanho * 0.8;
    for (const l of titulo) {
      this.texto(l, ESQUERDA + pad, y, { ...eb, cor: pendencia ? C.pendencia : C.preto });
      y -= 14 * PX;
    }
    for (const l of linhas) {
      this.texto(l, ESQUERDA + pad, y, { ...e, cor: pendencia ? C.pendencia : C.t333 });
      y -= 14 * PX;
    }
    this.y = base;
  }
  /** As colunas de uma tabela da seção (a largura da folha repartida pelos pesos) e as linhas medidas: o texto quebrado na largura de cada coluna, a altura pela célula mais alta. */
  private medirTabela(t: TabelaDaParte) {
    const S = SECAO;
    const total = t.colunas.reduce((soma, c) => soma + c.peso, 0);
    const larguras = t.colunas.map((c) => (LARGURA * c.peso) / total);
    const x = larguras.map((_, i) => ESQUERDA + larguras.slice(0, i).reduce((a, b) => a + b, 0));
    const estilo = (i: number): Estilo => (t.colunas[i]!.negrito ? ES.negrito : ES.celula);
    const linhas = t.linhas.map((l) => {
      const celulas = t.colunas.map((_, i) => this.quebrar(l[i] ?? '', larguras[i]! - 2 * S.lado, estilo(i)));
      return { celulas, altura: 2 * S.padVertical + Math.max(1, ...celulas.map((c) => c.length)) * S.linha + S.fio };
    });
    return { larguras, x, estilo, linhas };
  }
  private tituloDaParte(b: Extract<BlocoDaFolha, { tipo: 'parte' }>, continuacao: boolean) {
    const topo = this.y;
    const y = linhaDeBase(topo, 17.6 * PX, ER.titulo.tamanho);
    const w = this.texto(b.titulo, ESQUERDA, y, ER.titulo);
    const resto = continuacao ? TEXTOS.continuacao : b.quantos;
    if (resto) this.texto(resto, ESQUERDA + w + 10 * PX, y, ER.quantos);
    this.fio(ESQUERDA, topo - SECAO.alturaDoTitulo + 1 * PX, DIREITA, 2 * PX, C.preto);
    this.y = topo - SECAO.alturaDoTitulo;
  }
  private subtituloDaTabela(t: TabelaDaParte, continuacao: boolean) {
    if (!t.titulo) return;
    const topo = this.y;
    const y = linhaDeBase(topo, 14 * PX, ES.subtitulo.tamanho);
    const w = this.texto(this.cortar(t.titulo, LARGURA, ES.subtitulo), ESQUERDA, y, ES.subtitulo);
    const resto = continuacao ? TEXTOS.continuacao : t.detalhe;
    if (resto) this.texto(this.cortar(resto, LARGURA - w - 8 * PX, ES.detalhe), ESQUERDA + w + 8 * PX, y, ES.detalhe);
    this.y = topo - SECAO.alturaDoSubtitulo;
  }
  private cabecalhoDaParte(t: TabelaDaParte, m: ReturnType<Folhas['medirTabela']>) {
    const topo = this.y;
    const y = linhaDeBase(topo - 5 * PX, 12 * PX, ER.cabecalho.tamanho);
    t.colunas.forEach((c, i) => {
      const texto = this.cortar(c.titulo, m.larguras[i]! - 2 * SECAO.lado, ER.cabecalho);
      if (c.direita) this.aDireita(texto, m.x[i]! + m.larguras[i]! - SECAO.lado, y, ER.cabecalho);
      else this.texto(texto, m.x[i]! + SECAO.lado, y, ER.cabecalho);
    });
    this.fio(ESQUERDA, topo - SECAO.alturaDoCabecalho + 0.5 * PX, DIREITA, 1 * PX, C.preto);
    this.y = topo - SECAO.alturaDoCabecalho;
  }
  private desenharLinhaDaParte(t: TabelaDaParte, m: ReturnType<Folhas['medirTabela']>, l: { celulas: string[][]; altura: number }) {
    const S = SECAO;
    const topo = this.y;
    l.celulas.forEach((linhas, i) => {
      const e = m.estilo(i);
      linhas.forEach((texto, k) => {
        const y = linhaDeBase(topo - S.padVertical - k * S.linha, S.linha, e.tamanho);
        if (t.colunas[i]!.direita) this.aDireita(texto, m.x[i]! + m.larguras[i]! - S.lado, y, e);
        else this.texto(texto, m.x[i]! + S.lado, y, e);
      });
    });
    this.fio(ESQUERDA, topo - l.altura + S.fio / 2, DIREITA, S.fio, C.fioDoResumo);
    this.y = topo - l.altura;
  }
  /**
   * Uma seção do relatório: o título e as tabelas, uma depois da outra. A linha nunca se parte; a que não cabe no resto da folha vai inteira para a seguinte, com o título "· continuação", o
   * título da tabela e o cabeçalho das colunas. O título e o começo de cada tabela (o título dela, o cabeçalho e a primeira linha) não ficam sozinhos no pé da folha.
   */
  parte(b: Extract<BlocoDaFolha, { tipo: 'parte' }>) {
    const S = SECAO;
    const alturaDoVazio = 2 * S.padVertical + S.linha;
    const tabelas = b.tabelas.map((t) => ({ t, m: this.medirTabela(t) }));
    const comeco = ({ t, m }: (typeof tabelas)[number]) => (t.titulo ? S.alturaDoSubtitulo : 0) + (t.linhas.length ? S.alturaDoCabecalho + m.linhas[0]!.altura : alturaDoVazio);
    // 6.278: a folha vazia (a primeira do documento, ou a que acabou de abrir) não ganha outra em branco
    if (b.folhaNova && this.paginaTemConteudo()) this.novaPagina();
    if (this.paginaTemConteudo()) {
      if (this.cabe(S.espaco + S.alturaDoTitulo + (tabelas[0] ? comeco(tabelas[0]) : 0))) this.y -= S.espaco;
      else this.novaPagina();
    }
    this.tituloDaParte(b, false);
    // a folha acabou de abrir quando o espaço livre é o de depois do cabeçalho dela: o que não cabe nela inteiro é desenhado assim mesmo
    let fresca = Number.NaN;
    let virou = false;
    tabelas.forEach((x, k) => {
      const { t, m } = x;
      if (k > 0) {
        if (this.cabe(S.entreTabelas + comeco(x))) this.y -= S.entreTabelas;
        else {
          this.novaPagina();
          this.tituloDaParte(b, true);
          virou = true;
        }
      }
      this.subtituloDaTabela(t, false);
      if (!t.linhas.length) {
        this.texto(t.vazio ?? '', ESQUERDA + S.lado, linhaDeBase(this.y - S.padVertical, S.linha, ES.vazio.tamanho), ES.vazio);
        this.y -= alturaDoVazio;
        return;
      }
      this.cabecalhoDaParte(t, m);
      if (virou) {
        fresca = this.y;
        virou = false;
      }
      for (const l of m.linhas) {
        if (!this.cabe(l.altura) && this.y !== fresca) {
          this.novaPagina();
          this.tituloDaParte(b, true);
          this.subtituloDaTabela(t, true);
          this.cabecalhoDaParte(t, m);
          fresca = this.y;
        }
        this.desenharLinhaDaParte(t, m, l);
      }
    });
  }

  assinatura(a: Assinatura) {
    const e = { tamanho: 11.5 * PX };
    const alto = 40 * PX + 6 * PX + 15 * PX * (a.cargo ? 2 : 1) + 4;
    if (!this.cabe(alto)) this.novaPagina();
    const yLinha = this.y - 40 * PX;
    this.fio(ESQUERDA + (LARGURA - 300 * PX) / 2, yLinha, ESQUERDA + (LARGURA + 300 * PX) / 2, 1 * PX, C.preto);
    let y = yLinha - 6 * PX - e.tamanho * 0.85;
    // 6.161.4: o nome e o cargo não têm largura garantida: passam de uma linha cortados com "…"
    if (a.nome) {
      const eNome = { ...e, negrito: true };
      this.centro(this.cortar(`${a.nome}${a.posto ? ` · ${a.posto}` : ''}`, LARGURA, eNome), y, eNome);
      y -= 15 * PX;
    }
    if (a.cargo) {
      const eCargo = { ...e, cor: C.t444 };
      this.centro(this.cortar(a.cargo, LARGURA, eCargo), y, eCargo);
    }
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
      // 9.3: o símbolo do Nexus, pequeno e numa cor só (o cabo liso, como nos 32 px para baixo), e a frase depois dele
      const lado = 13 * PX;
      this.marcaNoPe(pagina, x, y - 2 * PX, lado);
      x += lado + 4 * PX;
      x += this.texto(TEXTOS.geradoPeloSistema, x, y, { ...e, pagina });
      x += this.texto(r.geradoEm, x, y, { ...eb, pagina });
      // 6.161.4: o "por …" leva o que sobra da linha, depois de deixar o "Página p de N" à direita; passando, termina em "…"
      const paginaTexto = TEXTOS.pagina(i + 1, n);
      const sobra = DIREITA - this.largura(paginaTexto, e) - 8 * PX - x;
      this.texto(this.cortar(TEXTOS.porQuem(r.por), sobra, e), x, y, { ...e, pagina });
      this.aDireita(paginaTexto, DIREITA, y, e, pagina);
      if (this.d.cabecalho.estado.previa) this.marcaDagua(pagina);
    });
  }

  /** As colunas da tabela da escala do mês que está sendo desenhada. */
  private col = colunasDoMes();
  /** Onde o conteúdo começa na folha de agora (depois do título e do aviso). */
  private inicioDaPagina = 0;
  /** A altura do conteúdo de uma folha inteira, sem o aviso (do fim do título ao chão). */
  private alturaUtil = 0;
  /** A folha de agora já tem conteúdo depois do título? Uma folha sem nada não abre outra: o que não cabe nela inteira é desenhado assim mesmo. */
  paginaTemConteudo(): boolean {
    return this.y < this.inicioDaPagina;
  }
}

/** Desenha o documento inteiro e devolve o PDF. `registro`, `fios`, `fundos` e `icones` (para os testes e a conferência) recebem cada texto, cada fio horizontal, cada fundo de cor e cada ícone desenhado. */
export async function desenharFolhas(d: Documento, opcoes: { registro?: TextoNaFolha[]; fios?: FioNaFolha[]; fundos?: FundoNaFolha[]; icones?: IconeNaFolha[]; marcas?: MarcaNaFolha[] } = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(d.titulo);
  doc.setProducer(SISTEMA_NEXUS);
  doc.setCreator(SISTEMA_NEXUS);
  const fontes = { normal: await doc.embedFont(StandardFonts.Helvetica), negrito: await doc.embedFont(StandardFonts.HelveticaBold), italico: await doc.embedFont(StandardFonts.HelveticaOblique) };
  const brasao = await doc.embedPng(BRASAO_CBMPE_PNG);
  const f = new Folhas(doc, fontes, brasao, d, opcoes.registro, opcoes.fios, opcoes.fundos, opcoes.icones, opcoes.marcas);
  f.novaPagina();
  d.blocos.forEach((b) => {
    // o resumo leva o espaço dele (22 px) e a conta de caber: o título e o cabeçalho não ficam sozinhos no pé
    if (b.tipo === 'resumo') return f.resumo(b.linhas);
    if (b.tipo === 'parte') return f.parte(b);
    if (f.paginaTemConteudo()) f.y -= VAO;
    if (b.tipo === 'nota') f.nota(b);
    else if (b.tipo === 'tabela-do-mes') f.tabelaDoMes(b.dias, b.comGuarnicao ?? false, b.comServico ?? false);
    else f.turno(b);
  });
  if (d.assinatura) f.assinatura(d.assinatura);
  f.rodapes(d.rodape);
  return doc.save();
}
