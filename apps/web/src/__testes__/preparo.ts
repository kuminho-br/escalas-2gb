import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { esquecerASaidaDoModulo } from '@/laboratorio/modo';
import { esquecerUnidadeDaAba } from '@/lib/unidade-de-trabalho';

configure({ asyncUtilTimeout: 5000 });

// Com HOJE_DE_TESTE, a suíte roda como se fosse aquele dia, como a da API (`apps/api/test/hoje-de-teste.ts`). Serve a conferir a virada: o último dia do mês, o primeiro do seguinte, a virada do ano e a noite de
// Recife (21h a 24h, quando a data em UTC, a do CI, já é a do dia seguinte). Aceita 'aaaa-mm-dd' (o meio-dia de Recife) ou um instante completo ('2027-01-01T02:00:00Z' é 31/12/2026, 23h em Recife).
// Só desloca o `Date` (o relógio anda, como o real: com o relógio congelado, telas que esperam o tempo passar não acabam), e não mexe nos temporizadores; quem fixa o próprio relógio (`vi.useFakeTimers`) mantém o dele.
// Sem a variável, nada muda.
const diaDeTeste = process.env.HOJE_DE_TESTE;
if (diaDeTeste) {
  const DataReal = globalThis.Date;
  const deslocamento = new DataReal(diaDeTeste.includes('T') ? diaDeTeste : `${diaDeTeste}T15:00:00Z`).getTime() - DataReal.now();
  class DataDeslocada extends DataReal {
    constructor(...partes: unknown[]) {
      super(...((partes.length ? partes : [DataReal.now() + deslocamento]) as [number]));
    }
    static override now() {
      return DataReal.now() + deslocamento;
    }
  }
  globalThis.Date = DataDeslocada as DateConstructor;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  esquecerUnidadeDaAba();
  esquecerASaidaDoModulo();
  vi.unstubAllGlobals();
});
