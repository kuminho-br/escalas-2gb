import { expect, vi } from 'vitest';
import { definirLaboratorioAberto } from '../src/laboratorio/aberto.ts';

// O Laboratório vem fechado (6.213); os testes dele rodam com ele aberto, e `laboratorio-fechado.test.ts` prova o fechado.
definirLaboratorioAberto(true);

// Com HOJE_DE_TESTE=aaaa-mm-dd, a suíte inteira roda como se fosse esse dia (só o `Date` é falso). Serve a conferir a virada: último dia do mês, primeiro do seguinte, virada de ano.
// Sem a variável, nada muda. Os arquivos que fixam o próprio dia (`fixarHoje`) mantêm o deles. Ficam de fora os que comparam o `Date` com a hora que o banco grava (`now()`), que
// o `Date` falso desencontra: com o relógio real eles não dependem do dia.
const DO_BANCO = ['escala-passado.test.ts', 'voluntariado-pelo-militar.test.ts', 'visualizacao-leitura.test.ts', 'voluntariado-sem-coleta.test.ts', 'migracao-0102.test.ts'];
const dia = process.env.HOJE_DE_TESTE;
const arquivo = expect.getState().testPath ?? '';
if (dia && !DO_BANCO.some((f) => arquivo.endsWith(f))) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${dia}T15:00:00Z`));
}
