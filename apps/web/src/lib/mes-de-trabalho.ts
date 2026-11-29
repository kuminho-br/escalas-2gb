// O último mês escolhido pela pessoa (6.89): a Grade, a Escala do mês e o Efetivo por dia abrem nele, em vez de voltar ao mês atual. Fica só no navegador dela, como o último dia do Efetivo por dia (`lib/efetivo.ts`).
import { Mes } from 'contratos';

export const CHAVE_DO_MES = 'mes-de-trabalho';

/** O mês lembrado ('aaaa-mm'), ou null sem nada guardado, com formato inválido ou sem acesso ao navegador. */
export function mesLembrado(): string | null {
  try {
    const m = window.localStorage.getItem(CHAVE_DO_MES);
    return m !== null && Mes.safeParse(m).success ? m : null;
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
