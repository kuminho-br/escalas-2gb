import type { GuarnicaoNoEfetivo, TrechoNoEfetivo } from 'contratos';
import { vaiParaAmanha, vemDeOntem, type Janela } from '@/lib/efetivo';
import { medidorEstimado, type Medidor } from '@/lib/medida-do-texto';

/**
 * 6.281 (item 242): os painéis das guarnições do Efetivo do dia se ajustam à largura da tela. As medidas são as da prancha aprovada da DESIGN, num lugar só: a coluna mínima, a placa mínima (a de
 * quem tem horário, a apagada e a vaga), o vão entre os painéis, o rótulo da função (6 rem mais o `gap-x-3`) e a moldura do cartão. Desde a 6.287 (itens 245 e 247) a placa do dia e a apagada medem o
 * próprio texto e `PLACA_MIN` e `APAGADA_MIN` são só o piso; a vaga segue com `VAGA_MIN`.
 */
export const COLUNA_MIN = 420;
export const PLACA_MIN = 118;
export const APAGADA_MIN = 80;
export const VAGA_MIN = 56;
export const VAO = 16;
export const ROTULO = 108;
export const MOLDURA_DO_CARTAO = 30;
/** O `sm` do Tailwind: abaixo dele a função vai em cima da barra e a grade tem uma coluna só. */
export const TELA_ESTREITA = 640;

type Ocupante = NonNullable<TrechoNoEfetivo['ocupante']>;

/** Os recuos da placa do dia, em px: o `pl` da faixa do serviço (15), o `pr-1` (4), a borda (2) e o `mr-1` do selo (4). */
export const PADS_DA_PLACA = 15 + 4 + 2 + 4;
/** Os recuos da placa apagada: o `pr-2` (8) e o `pl-2.75` (11). */
export const PADS_DA_APAGADA = 8 + 11;

/** O selo do serviço: o texto, o quadradinho (7), o espaço (4), o recuo dos dois lados (12) e a borda (2). */
const seloDoServico = (nome: string, medir: Medidor) => medir(nome, 'selo') + 7 + 4 + 12 + 2;
/** O selo "Saiu" da permuta: o texto, o ícone (12), o espaço (4) e o recuo (12). */
const seloSaiu = (medir: Medidor) => medir('Saiu', 'selo') + 12 + 4 + 12;

/**
 * 6.287 (item 247): a menor largura da placa de quem tem horário, pelo texto que ela mostra, para que nenhuma linha quebre além do necessário: o nome de guerra; a patente, o espaço de 6 e o selo do
 * serviço (que dividem a primeira linha); a matrícula; e, na permuta, a linha de quem saiu (o selo "Saiu", 8 de espaço e o nome riscado). Nunca abaixo de `PLACA_MIN`.
 */
export function larguraDaPlacaDoDia(o: Ocupante, medir: Medidor): number {
  let maior = Math.max(medir(o.nomeGuerra, 'nome'), medir(o.posto, 'patente') + 6 + seloDoServico(o.servico.nome, medir), medir(o.matricula, 'patente'));
  if (o.permutaDe) maior = Math.max(maior, seloSaiu(medir) + 8 + medir(`${o.permutaDe.posto} ${o.permutaDe.nomeGuerra}`, 'patente'));
  if (o.acumulo) maior = Math.max(maior, medir('acumula', 'patente'));
  return Math.max(PLACA_MIN, Math.ceil(maior + PADS_DA_PLACA));
}

/**
 * 6.287 (item 245): a menor largura da placa apagada (a de ontem e a de amanhã), em que o nome de guerra, quebrado entre as palavras, ocupa no máximo `linhasDoNome` linhas (a quebra gulosa; uma palavra
 * nunca se parte, então a mais larga é o piso do nome). A patente e a matrícula também contam. Nunca abaixo de `APAGADA_MIN`.
 */
export function larguraDaApagada(o: Ocupante, linhasDoNome: number, medir: Medidor): number {
  const palavras = o.nomeGuerra.split(/\s+/).filter(Boolean).map((p) => medir(p, 'nome'));
  const espaco = medir(' ', 'nome');
  const inteiro = palavras.reduce((soma, w, i) => soma + w + (i ? espaco : 0), 0);
  const linhas = (limite: number) => {
    let n = 1;
    let atual = -1;
    for (const w of palavras) {
      if (atual < 0) atual = w;
      else if (atual + espaco + w <= limite) atual += espaco + w;
      else {
        n += 1;
        atual = w;
      }
    }
    return n;
  };
  // a busca binária, em px inteiros, da menor largura em que o nome cabe em `linhasDoNome` linhas (da palavra mais larga ao nome inteiro)
  let baixo = Math.ceil(Math.max(0, ...palavras));
  let alto = Math.max(baixo, Math.ceil(inteiro));
  while (baixo < alto) {
    const meio = Math.floor((baixo + alto) / 2);
    if (linhas(meio) <= linhasDoNome) alto = meio;
    else baixo = meio + 1;
  }
  return Math.max(APAGADA_MIN, Math.ceil(Math.max(baixo, medir(o.posto, 'patente'), medir(o.matricula, 'patente')) + PADS_DA_APAGADA));
}

const ehApagada = (t: TrechoNoEfetivo) => !!(vemDeOntem(t) || vaiParaAmanha(t));

/**
 * A largura que o painel precisa para que cada placa caiba inteira: o trecho mais curto, em proporção à janela do dia, mais o rótulo da função (que na tela estreita vai em cima da barra e sai da conta)
 * e a moldura do cartão. A largura de cada placa vem do texto dela (6.287): a vaga tem 56 px, a placa do dia mede o nome, a patente com o selo e a permuta, e a apagada deixa o nome em até 2 linhas, ou 3
 * quando alguma placa do dia da mesma função tem permuta (a placa do dia mais alta da linha). As apagadas do painel têm uma largura só, a maior delas, para ficarem alinhadas. A linha fina da função
 * sem limite (6.134) é só um lugar para soltar: não conta.
 */
export function larguraQuePrecisa(g: GuarnicaoNoEfetivo, janela: Janela, estreita: boolean, medir: Medidor = medidorEstimado): number {
  const total = janela.fim - janela.inicio;
  let apagadaDoPainel = 0;
  for (const f of g.funcoes) {
    const trechos = f.linhas.flat();
    const linhasDoNome = trechos.some((t) => t.ocupante?.permutaDe && !ehApagada(t)) ? 3 : 2;
    for (const t of trechos) if (t.ocupante && ehApagada(t)) apagadaDoPainel = Math.max(apagadaDoPainel, larguraDaApagada(t.ocupante, linhasDoNome, medir));
  }
  let maior = 0;
  for (const t of g.funcoes.flatMap((f) => f.linhas.flat())) {
    if (!t.ocupante && t.opcional === 'linha') continue;
    const minima = !t.ocupante ? VAGA_MIN : ehApagada(t) ? apagadaDoPainel : larguraDaPlacaDoDia(t.ocupante, medir);
    maior = Math.max(maior, (minima * total) / Math.max(t.fim - t.inicio, 1));
  }
  return Math.ceil(maior + (estreita ? 0 : ROTULO) + MOLDURA_DO_CARTAO);
}

/** Quantas colunas de `COLUNA_MIN` cabem na grade de cartões (com o vão entre elas); uma só na tela estreita. */
export const colunasDaGrade = (largura: number, estreita: boolean): number => (estreita ? 1 : Math.max(1, Math.floor((largura + VAO) / (COLUNA_MIN + VAO))));

/** Quantas colunas o painel ocupa, se rola de lado (nem a grade toda basta) e a largura que ele precisa. */
export type ArrumacaoDoPainel = { span: number; rola: boolean; precisa: number };

/**
 * A arrumação de todos os painéis na grade da largura medida: o número de colunas e, para cada guarnição (pelo id), o menor número de colunas em que as placas cabem. Sem largura medida (o primeiro
 * desenho, o teste sem layout) ou sem janela, devolve null e a grade fica como era.
 */
export function arrumarPaineis(gs: GuarnicaoNoEfetivo[], janela: Janela | null, largura: number | null, estreita: boolean, medir: Medidor = medidorEstimado): { colunas: number; paineis: Map<string, ArrumacaoDoPainel> } | null {
  if (largura === null || janela === null) return null;
  const colunas = colunasDaGrade(largura, estreita);
  const coluna = (largura - (colunas - 1) * VAO) / colunas;
  const paineis = new Map<string, ArrumacaoDoPainel>();
  for (const g of gs) {
    const precisa = larguraQuePrecisa(g, janela, estreita, medir);
    const span = Math.min(colunas, Math.max(1, Math.ceil((precisa + VAO) / (coluna + VAO))));
    paineis.set(g.guarnicaoId, { span, rola: precisa > span * coluna + (span - 1) * VAO, precisa });
  }
  return { colunas, paineis };
}
