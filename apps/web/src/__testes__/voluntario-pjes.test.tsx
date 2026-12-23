import type { MinhaFicha } from 'contratos';
import { describe, expect, it } from 'vitest';
import { voluntarioPjesNaFicha } from '@/lib/voluntario-pjes';

// 6.298 (item 259): a regra de quando mostrar o processo e o dia da saída do voluntariado PJES vale igual na tela da Minha ficha e na folha impressa. Processo fictício.
const f = (c: Partial<Pick<MinhaFicha, 'voluntarioPjes' | 'voluntarioPjesProcesso' | 'voluntarioPjesSaiuEm'>>) => c;

describe('voluntarioPjesNaFicha', () => {
  it('voluntário com processo: "Sim" e o processo, sem "Saiu em"', () => {
    expect(voluntarioPjesNaFicha(f({ voluntarioPjes: true, voluntarioPjesProcesso: '2026/0001' }))).toEqual({ valor: 'Sim', processo: '2026/0001', saiuEm: null, apagado: false });
  });

  it('quem voltou a ser voluntário (com processo novo e uma saída antiga gravada): "Sim" e o processo, sem "Saiu em"', () => {
    expect(voluntarioPjesNaFicha(f({ voluntarioPjes: true, voluntarioPjesProcesso: '2026/0002', voluntarioPjesSaiuEm: '2026-11-03' }))).toEqual({ valor: 'Sim', processo: '2026/0002', saiuEm: null, apagado: false });
  });

  it('voluntário sem processo: só "Sim"', () => {
    expect(voluntarioPjesNaFicha(f({ voluntarioPjes: true }))).toEqual({ valor: 'Sim', processo: null, saiuEm: null, apagado: false });
  });

  it('quem saiu, com a data: "Não", o processo e o dia, tudo apagado', () => {
    expect(voluntarioPjesNaFicha(f({ voluntarioPjes: false, voluntarioPjesProcesso: '2026/0001', voluntarioPjesSaiuEm: '2026-12-05' }))).toEqual({ valor: 'Não', processo: '2026/0001', saiuEm: '2026-12-05', apagado: true });
  });

  it('quem saiu antes de a data ser gravada: "Não" e o processo, apagados, sem "Saiu em"', () => {
    expect(voluntarioPjesNaFicha(f({ voluntarioPjes: false, voluntarioPjesProcesso: '2026/0001' }))).toEqual({ valor: 'Não', processo: '2026/0001', saiuEm: null, apagado: true });
  });

  it('quem saiu com a data e sem processo: "Não" e o dia', () => {
    expect(voluntarioPjesNaFicha(f({ voluntarioPjes: false, voluntarioPjesSaiuEm: '2026-12-05' }))).toEqual({ valor: 'Não', processo: null, saiuEm: '2026-12-05', apagado: true });
  });

  it('quem nunca foi voluntário (sem processo e sem data): só "Não", sem apagar', () => {
    expect(voluntarioPjesNaFicha(f({ voluntarioPjes: false }))).toEqual({ valor: 'Não', processo: null, saiuEm: null, apagado: false });
    expect(voluntarioPjesNaFicha(f({ voluntarioPjes: false, voluntarioPjesProcesso: null, voluntarioPjesSaiuEm: null }))).toEqual({ valor: 'Não', processo: null, saiuEm: null, apagado: false });
  });
});
