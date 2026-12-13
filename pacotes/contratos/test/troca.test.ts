import { describe, expect, it } from 'vitest';
import { Troca } from '../src/index.ts';

// 6.174.1: as duas trocas novas do "Trocar" da Grade. A ordem da união importa: o zod tenta na ordem e um objeto mais curto aceitaria o corpo jogando fora o que sobra.
const ID = '11111111-1111-4111-8111-111111111111';
const ID2 = '22222222-2222-4222-8222-222222222222';

describe('Troca', () => {
  it('a troca por quem está em choque mantém o resolverChoque (a forma curta, militarId e turnoId, não o descarta)', () => {
    const porAlocacao = Troca.parse({ militarId: ID, turnoId: ID2, resolverChoque: { alocacaoId: ID2 }, justificativa: 'Trocou por motivo de saúde' });
    expect(porAlocacao).toEqual({ militarId: ID, turnoId: ID2, resolverChoque: { alocacaoId: ID2 }, justificativa: 'Trocou por motivo de saúde' });
    expect(Troca.parse({ militarId: ID, turnoId: ID2, resolverChoque: { expediente: true } })).toMatchObject({ resolverChoque: { expediente: true } });
  });

  it('a troca por um militar livre segue como antes, sem resolverChoque', () => {
    const livre = Troca.parse({ militarId: ID, turnoId: ID2 });
    expect(livre).toEqual({ militarId: ID, turnoId: ID2 });
    expect('resolverChoque' in livre).toBe(false);
  });

  it('a troca em que o escolhido acumula a vaga leva só o acumularEm', () => {
    expect(Troca.parse({ acumularEm: ID, justificativa: 'Trocou por motivo de saúde' })).toEqual({ acumularEm: ID, justificativa: 'Trocou por motivo de saúde' });
    expect(Troca.safeParse({ acumularEm: 'nao-e-id' }).success).toBe(false);
  });

  it('as trocas de antes seguem: de lugar com quem já está escalado, e para outra função', () => {
    expect(Troca.parse({ comAlocacaoId: ID })).toEqual({ comAlocacaoId: ID });
    expect(Troca.parse({ paraVaga: { guarnicaoId: ID, funcaoId: ID2 } })).toEqual({ paraVaga: { guarnicaoId: ID, funcaoId: ID2 } });
  });

  it('um resolverChoque que não existe é recusado, em vez de a troca virar "por um livre" sem ele', () => {
    expect(Troca.safeParse({ militarId: ID, turnoId: ID2, resolverChoque: { qualquer: true } }).success).toBe(false);
  });
});
