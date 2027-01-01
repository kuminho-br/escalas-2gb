import { afterAll, vi } from 'vitest';

/**
 * Fixa "hoje" num dia do mês em que o arquivo de teste foi escrito. Os testes que montam o mês, os turnos e as permutas com datas escritas à mão, ou que contam com "ontem" dentro do mês, não podem
 * depender do dia em que a suíte roda: na virada de mês (1/12/2026) eles quebravam. Chame no alto do arquivo, depois dos imports e antes de qualquer constante que leia a data: o relógio
 * já vale quando o resto do arquivo é lido. Só o `Date` é falso: os temporizadores seguem reais (o banco em memória lê o mesmo `Date`: o `now()` dele também fica no dia fixado).
 *
 * Com `andando`, o relógio parte do dia fixado mas ANDA como o real (um `Date` deslocado, e não congelado): para o teste que grava duas vezes e precisa de instantes diferentes (o ETag da
 * imagem é a hora da gravação em milissegundos; a ordem por hora de gravação). Congelado, todos os `now()` saem iguais.
 */
export function fixarHoje(dia = '2026-11-17', { andando = false } = {}) {
  const instante = new Date(`${dia}T15:00:00Z`);
  if (!andando) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(instante);
    afterAll(() => {
      vi.useRealTimers();
    });
    return;
  }
  // o `Date` de verdade, mesmo se a suíte já o trocou por um congelado (HOJE_DE_TESTE): o deslocamento parte do relógio real
  vi.useRealTimers();
  const DataReal = globalThis.Date;
  const deslocamento = instante.getTime() - DataReal.now();
  class DataDeslocada extends DataReal {
    constructor(...partes: unknown[]) {
      super(...((partes.length ? partes : [DataReal.now() + deslocamento]) as [number]));
    }
    static override now() {
      return DataReal.now() + deslocamento;
    }
  }
  globalThis.Date = DataDeslocada as DateConstructor;
  afterAll(() => {
    globalThis.Date = DataReal;
  });
}
