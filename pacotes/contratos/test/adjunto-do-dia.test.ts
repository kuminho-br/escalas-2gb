import { describe, expect, it } from 'vitest';
import { avisoMaisAntigoQueOAdjunto, SEM_FUNCAO_DO_ADJUNTO } from '../src/index.ts';

// 6.163: as frases do adjunto de dia. O nome da função vem do cadastro (na SB, "Graduado de dia"), nunca "adjunto" fixo.
describe('as frases do adjunto de dia', () => {
  it('o aviso do mais antigo leva a função cadastrada em minúsculas', () => {
    expect(avisoMaisAntigoQueOAdjunto('CB Lima', 'Graduado de dia', 'SD Rocha')).toBe('CB Lima é mais antigo que o graduado de dia (SD Rocha).');
  });

  it('a frase da pré-escala sem a função no cadastro das Instruções', () => {
    expect(SEM_FUNCAO_DO_ADJUNTO).toBe('Sem a função do adjunto de dia no cadastro das Instruções: ninguém foi posto nela.');
  });
});
