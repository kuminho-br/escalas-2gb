import { afterAll, beforeEach, vi } from 'vitest';

/**
 * Fixa "hoje" num dia do mês em que o arquivo de teste foi escrito. Os testes que montam a Grade, as permutas e o painel do dia com um mês escrito à mão não podem depender do dia em que a
 * suíte roda: na virada de mês (1/12/2026) a Grade passou a abrir no mês do teste e centenas deles quebraram. Chame no alto do arquivo, depois dos imports: o relógio já vale quando o resto
 * do arquivo é lido, e volta a valer antes de cada teste (um teste que troca o relógio e o devolve com `vi.useRealTimers()` não deixa o seguinte com a data de verdade). Só o `Date` é falso.
 */
export function fixarHoje(dia = '2026-11-17') {
  const instante = new Date(`${dia}T15:00:00Z`);
  const instalar = () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(instante);
  };
  instalar();
  beforeEach(() => {
    if (!vi.isFakeTimers()) instalar();
  });
  afterAll(() => {
    vi.useRealTimers();
  });
}
