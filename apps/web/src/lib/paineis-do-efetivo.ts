import type { GuarnicaoNoEfetivo, TrechoNoEfetivo } from 'contratos';
import { vaiParaAmanha, vemDeOntem, type Janela } from '@/lib/efetivo';

/**
 * 6.281 (item 242): os painéis das guarnições do Efetivo do dia se ajustam à largura da tela. As medidas são as da prancha aprovada da DESIGN, num lugar só: a coluna mínima, a placa mínima (a de
 * quem tem horário, a apagada e a vaga), o vão entre os painéis, o rótulo da função (6 rem mais o `gap-x-3`) e a moldura do cartão.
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

/** A menor largura que a placa deste trecho aceita: a vaga, a apagada (de ontem ou de amanhã) e a de quem tem horário. */
const larguraMinima = (t: TrechoNoEfetivo) => (!t.ocupante ? VAGA_MIN : vemDeOntem(t) || vaiParaAmanha(t) ? APAGADA_MIN : PLACA_MIN);

/**
 * A largura que o painel precisa para que cada placa caiba inteira: o trecho mais curto, em proporção à janela do dia, mais o rótulo da função (que na tela estreita vai em cima da barra e sai da conta)
 * e a moldura do cartão. A linha fina da função sem limite (6.134) é só um lugar para soltar: não conta.
 */
export function larguraQuePrecisa(g: GuarnicaoNoEfetivo, janela: Janela, estreita: boolean): number {
  const total = janela.fim - janela.inicio;
  let maior = 0;
  for (const t of g.funcoes.flatMap((f) => f.linhas.flat())) {
    if (!t.ocupante && t.opcional === 'linha') continue;
    maior = Math.max(maior, (larguraMinima(t) * total) / Math.max(t.fim - t.inicio, 1));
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
export function arrumarPaineis(gs: GuarnicaoNoEfetivo[], janela: Janela | null, largura: number | null, estreita: boolean): { colunas: number; paineis: Map<string, ArrumacaoDoPainel> } | null {
  if (largura === null || janela === null) return null;
  const colunas = colunasDaGrade(largura, estreita);
  const coluna = (largura - (colunas - 1) * VAO) / colunas;
  const paineis = new Map<string, ArrumacaoDoPainel>();
  for (const g of gs) {
    const precisa = larguraQuePrecisa(g, janela, estreita);
    const span = Math.min(colunas, Math.max(1, Math.ceil((precisa + VAO) / (coluna + VAO))));
    paineis.set(g.guarnicaoId, { span, rola: precisa > span * coluna + (span - 1) * VAO, precisa });
  }
  return { colunas, paineis };
}
