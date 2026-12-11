import { MSG_BLOCO_DE_PJES, MSG_DESCANSO_DO_PJES } from 'contratos';
import { describe, expect, it } from 'vitest';
import { frasesDeFora } from '@/lib/escala';

// 6.108 (RN-24 refeita): o descanso depois do PJES e o bloco de PJES contam à parte entre os que ficaram de fora, em frase corrida
describe('frasesDeFora', () => {
  it('o descanso curto vira "com menos de 12h de descanso depois do PJES", no singular e no plural, e não se mistura com o choque de horário', () => {
    expect(frasesDeFora([{ motivo: MSG_DESCANSO_DO_PJES, quantidade: 1 }])).toBe('1 com menos de 12h de descanso depois do PJES');
    expect(frasesDeFora([{ motivo: MSG_DESCANSO_DO_PJES, quantidade: 3 }, { motivo: 'Choque de horário', quantidade: 2 }])).toBe('3 com menos de 12h de descanso depois do PJES, 2 com choque de horário');
  });

  it('o bloco de PJES vira "com mais de 24h de PJES seguidas"', () => {
    expect(frasesDeFora([{ motivo: MSG_BLOCO_DE_PJES, quantidade: 1 }])).toBe('1 com mais de 24h de PJES seguidas');
    expect(frasesDeFora([{ motivo: MSG_BLOCO_DE_PJES, quantidade: 2 }])).toBe('2 com mais de 24h de PJES seguidas');
  });
});
