import { describe, expect, it } from 'vitest';
import { avisoMaisAntigoQueOAdjunto, nenhumaGuarnicaoComAFuncao, SEM_FUNCAO_DO_ADJUNTO, vagaDoAdjuntoVazia } from '../src/index.ts';

// 6.163: as frases do adjunto de dia. O nome da função vem do cadastro (na SB, "Graduado de dia"), nunca "adjunto" fixo.
describe('as frases do adjunto de dia', () => {
  it('o aviso do mais antigo leva a função cadastrada em minúsculas', () => {
    expect(avisoMaisAntigoQueOAdjunto('CB Lima', 'Graduado de dia', 'SD Rocha')).toBe('CB Lima é mais antigo que o graduado de dia (SD Rocha).');
  });

  it('a frase da pré-escala sem a função nas Configurações da escala', () => {
    expect(SEM_FUNCAO_DO_ADJUNTO).toBe('Sem a função do adjunto de dia nas Configurações da escala: ninguém foi posto nela.');
  });

  it('a pré-escala sem nenhuma guarnição da escala com a função (o nome cadastrado, em minúsculas)', () => {
    expect(nenhumaGuarnicaoComAFuncao('Graduado de dia')).toBe('Nenhuma guarnição desta escala tem a função graduado de dia: ninguém foi posto nela.');
  });

  it('os dias em que a vaga ainda ficou vazia: "dia" no singular, "dias" no plural', () => {
    expect(vagaDoAdjuntoVazia(1, 'Graduado de dia')).toBe('Em 1 dia a vaga do graduado de dia ficou vazia.');
    expect(vagaDoAdjuntoVazia(23, 'Graduado de dia')).toBe('Em 23 dias a vaga do graduado de dia ficou vazia.');
  });
});
