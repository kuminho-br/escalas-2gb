import { MSG_EMENDA_PROIBIDA } from 'contratos';
import { describe, expect, it } from 'vitest';
import { frasesDeFora } from '@/lib/escala';

// 6.147 (item 91): a emenda proibida conta à parte entre os que ficaram de fora, em frase corrida
describe('frasesDeFora', () => {
  it('a emenda proibida vira "com o PJES emendado em outro serviço", no singular e no plural, e não se mistura com o choque de horário', () => {
    expect(frasesDeFora([{ motivo: MSG_EMENDA_PROIBIDA, quantidade: 1 }])).toBe('1 com o PJES emendado em outro serviço');
    expect(frasesDeFora([{ motivo: MSG_EMENDA_PROIBIDA, quantidade: 3 }, { motivo: 'Choque de horário', quantidade: 2 }])).toBe('3 com o PJES emendado em outro serviço, 2 com choque de horário');
  });
});
