import { expect, vi } from 'vitest';

// Com HOJE_DE_TESTE=aaaa-mm-dd, a suíte inteira roda como se fosse esse dia (só o `Date` é falso). Serve a conferir a virada: último dia do mês, primeiro do seguinte, virada de ano.
// Sem a variável, nada muda. Os arquivos que fixam o próprio dia (`fixarHoje`) mantêm o deles. Ficam de fora os que comparam o `Date` com a hora que o banco grava (`now()`), que
// o `Date` falso desencontra: com o relógio real eles não dependem do dia.
// 9.4.4: `pdf-na-confeccao`, `documentos-executada`, `ese-exportacao`, `pre-escala-funcoes-padrao` e `modulos-em-desenvolvimento` caem em QUALQUER dia falso (inclusive um de dezembro de 2026) e passam com o relógio real: comparam o `Date` com
// a hora que o banco grava ("desatualizado": a alteração gravada com `now()` depois do PDF, a diferença do ESE) ou dependem de o tempo andar; `mudanca-de-cima` chama `vi.useRealTimers()` no meio e volta ao dia de verdade, depois do dia falso em
// que as contas foram criadas (o papel "desde" o mês falso ainda não vale). Quem cai só num dia falso futuro (e passa no de dezembro de 2026) tem um mês escrito à mão que vence: ganha `fixarHoje` (relogio-fixo.ts).
const DO_BANCO = [
  'escala-passado.test.ts', 'voluntariado-pelo-militar.test.ts', 'visualizacao-leitura.test.ts', 'voluntariado-sem-coleta.test.ts', 'migracao-0102.test.ts',
  'pdf-na-confeccao.test.ts', 'documentos-executada.test.ts', 'ese-exportacao.test.ts', 'pre-escala-funcoes-padrao.test.ts', 'modulos-em-desenvolvimento.test.ts', 'mudanca-de-cima.test.ts',
];
const dia = process.env.HOJE_DE_TESTE;
const arquivo = expect.getState().testPath ?? '';
if (dia && !DO_BANCO.some((f) => arquivo.endsWith(f))) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${dia}T15:00:00Z`));
}
