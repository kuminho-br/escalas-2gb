import { describe, expect, it } from 'vitest';
import { dicaDoIndice, textoDasHoras, textoDoIndice } from '@/lib/indice-do-voluntariado';

// 6.320: os textos do índice do voluntariado e das horas no Escolher militar. Os números vêm da API em minutos; o índice usa os minutos exatos e as horas da tela são arredondadas.
const V = { marcado: 96 * 60, emDiasVermelhos: 32 * 60, escalado: 24 * 60 };

describe('o índice do voluntariado', () => {
  it('uma casa decimal, com vírgula', () => {
    expect(textoDoIndice(V)).toBe('4,0');
    expect(textoDoIndice({ marcado: 1800, emDiasVermelhos: 0, escalado: 720 })).toBe('2,5');
  });

  it('sem voluntariado, 0,0; sem hora escalada, o total de horas marcadas', () => {
    expect(textoDoIndice({ marcado: 0, emDiasVermelhos: 0, escalado: 0 })).toBe('0,0');
    expect(textoDoIndice({ marcado: 96 * 60, emDiasVermelhos: 0, escalado: 0 })).toBe('96,0');
  });

  it('usa os minutos exatos: 1h30 marcada e 1h escalada dão 1,5', () => {
    expect(textoDoIndice({ marcado: 90, emDiasVermelhos: 0, escalado: 60 })).toBe('1,5');
  });
});

describe('as horas', () => {
  it('inteiras: as marcadas e, depois, as que caem em dia vermelho', () => {
    expect(textoDasHoras(V)).toBe('96h · 32h');
    expect(textoDasHoras({ marcado: 0, emDiasVermelhos: 0, escalado: 0 })).toBe('0h · 0h');
  });

  it('arredondadas para a hora mais próxima', () => {
    expect(textoDasHoras({ marcado: 90, emDiasVermelhos: 0, escalado: 0 })).toBe('2h · 0h');
    expect(textoDasHoras({ marcado: 89, emDiasVermelhos: 29, escalado: 0 })).toBe('1h · 0h');
  });
});

describe('a dica', () => {
  it('diz a conta por extenso, com o mês em minúsculas', () => {
    expect(dicaDoIndice(V, '2027-01')).toBe('Índice 4,0: 96 h de voluntariado ÷ 24 h escaladas em PJES e Diária em janeiro. 32 h em dias vermelhos (fins de semana e feriados).');
  });

  it('sem hora escalada, diz que a conta divide por 1', () => {
    expect(dicaDoIndice({ marcado: 96 * 60, emDiasVermelhos: 32 * 60, escalado: 0 }, '2027-01')).toBe(
      'Índice 96,0: 96 h de voluntariado, sem horas escaladas em PJES e Diária em janeiro (a conta divide por 1). 32 h em dias vermelhos (fins de semana e feriados).',
    );
  });
});
