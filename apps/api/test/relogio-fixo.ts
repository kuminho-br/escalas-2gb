import { afterAll, vi } from 'vitest';

/**
 * Fixa "hoje" num dia do mês em que o arquivo de teste foi escrito. Os testes que montam o mês, os turnos e as permutas com datas escritas à mão, ou que contam com "ontem" dentro do mês, não podem
 * depender do dia em que a suíte roda: na virada de mês (1/12/2026) eles quebravam. Chame no alto do arquivo, depois dos imports e antes de qualquer constante que leia a data: o relógio
 * já vale quando o resto do arquivo é lido. Só o `Date` é falso: os temporizadores e o banco seguem reais.
 */
export function fixarHoje(dia = '2026-11-17', { andando = false } = {}) {
  // `andando`: o relógio sai do dia fixado e anda, como o real (para o teste que grava duas vezes e precisa de instantes diferentes: o ETag e a ordem por hora de gravação)
  vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: andando });
  vi.setSystemTime(new Date(`${dia}T15:00:00Z`));
  afterAll(() => {
    vi.useRealTimers();
  });
}
