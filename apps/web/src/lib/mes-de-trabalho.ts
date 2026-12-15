// O último mês escolhido pela pessoa (6.89): a Grade, a Escala do mês, o Efetivo por dia, as Cotas, o Voluntariado e os Oficiais (6.207) abrem nele, em vez de voltar ao mês atual. Fica só no navegador dela, como o último dia do Efetivo por dia (`lib/efetivo.ts`).
// 6.146: o mês lembrado vale até 2 meses do atual (para trás e para a frente), e a Escala do mês lembra também a última escala aberta em cada unidade.
import { Mes } from 'contratos';
import { mesAtual } from '@/lib/meses';

export const CHAVE_DO_MES = 'mes-de-trabalho';
/** Até quantos meses do atual o mês lembrado ainda vale. */
export const PRAZO_DO_MES_LEMBRADO = 2;

const emMeses = (mes: string) => Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7));

/** O mês lembrado ('aaaa-mm'), ou null sem nada guardado, com formato inválido, sem acesso ao navegador ou a mais de 2 meses de `hoje` (o mês atual). O de fora do prazo é só ignorado: o que está guardado não se apaga. */
export function mesLembrado(hoje: string = mesAtual()): string | null {
  try {
    const m = window.localStorage.getItem(CHAVE_DO_MES);
    if (m === null || !Mes.safeParse(m).success) return null;
    return Math.abs(emMeses(m) - emMeses(hoje)) <= PRAZO_DO_MES_LEMBRADO ? m : null;
  } catch {
    return null;
  }
}

export function lembrarMes(mes: string): void {
  try {
    window.localStorage.setItem(CHAVE_DO_MES, mes);
  } catch {
    // sem acesso ao navegador: as telas abrem no mês atual da próxima vez
  }
}

const chaveDaEscala = (unidadeId: string) => `escala-de-trabalho:${unidadeId}`;

/** A última escala aberta na Escala do mês nesta unidade (o id), ou null sem nada guardado ou sem acesso ao navegador. Quem lê confere se ela ainda vale. */
export function escalaLembrada(unidadeId: string): string | null {
  try {
    return window.localStorage.getItem(chaveDaEscala(unidadeId)) || null;
  } catch {
    return null;
  }
}

export function lembrarEscala(unidadeId: string, escalaId: string): void {
  try {
    window.localStorage.setItem(chaveDaEscala(unidadeId), escalaId);
  } catch {
    // sem acesso ao navegador: a tela abre na escala padrão da próxima vez
  }
}
