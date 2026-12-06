import type { EdicaoMilitar } from 'contratos';

/** Os campos que o bloco "Identificação" da ficha edita, já como o servidor os guarda. */
export type ValoresIdentificacao = {
  postoGradId: string;
  nomeCompleto: string;
  nomeGuerra: string;
  sexo: 'M' | 'F' | null;
  antiguidade: number | null;
  funcaoMilitarId: string | null;
  abonoPermanencia: boolean;
};

/** O nome é comparado como o servidor o guarda: em maiúsculas e sem espaços nas pontas. */
const nomeNormalizado = (nome: string) => nome.trim().toUpperCase();

/**
 * Só o que mudou entre o último gravado (`antes`) e o que está na tela (`depois`). Sem diferença, objeto vazio.
 * A antiguidade apagada sai como `null` (é o que a API entende como "sem antiguidade").
 */
export function alteracoesDaIdentificacao(antes: ValoresIdentificacao, depois: ValoresIdentificacao): EdicaoMilitar {
  const mudou: EdicaoMilitar = {};
  if (depois.postoGradId !== antes.postoGradId) mudou.postoGradId = depois.postoGradId;
  // o nome completo vai como está escrito (só sem espaços nas pontas); apagá-lo não é uma alteração (a ficha pede que continue preenchido)
  if (depois.nomeCompleto.trim() !== antes.nomeCompleto.trim() && depois.nomeCompleto.trim() !== '') mudou.nomeCompleto = depois.nomeCompleto.trim();
  if (depois.sexo !== antes.sexo) mudou.sexo = depois.sexo;
  if (nomeNormalizado(depois.nomeGuerra) !== nomeNormalizado(antes.nomeGuerra)) mudou.nomeGuerra = nomeNormalizado(depois.nomeGuerra);
  if (depois.antiguidade !== antes.antiguidade) mudou.antiguidade = depois.antiguidade;
  if (depois.funcaoMilitarId !== antes.funcaoMilitarId) mudou.funcaoMilitarId = depois.funcaoMilitarId;
  if (depois.abonoPermanencia !== antes.abonoPermanencia) mudou.abonoPermanencia = depois.abonoPermanencia;
  return mudou;
}

/** Os campos da seção "Voluntariado" da ficha (6.115): a caixa e o número do processo, já como o servidor os guarda (o processo vazio é `null`). */
export type ValoresVoluntariado = { voluntarioPjes: boolean; processo: string | null };

/** O que a tela escreve no campo do processo, como o servidor o guarda: sem os espaços das pontas, e vazio vira `null`. */
export const processoNormalizado = (texto: string): string | null => texto.trim() || null;

/** Só o que mudou na seção Voluntariado entre o último gravado e o que está na tela; sem diferença, objeto vazio. */
export function alteracoesDoVoluntariado(antes: ValoresVoluntariado, depois: ValoresVoluntariado): EdicaoMilitar {
  const mudou: EdicaoMilitar = {};
  if (depois.voluntarioPjes !== antes.voluntarioPjes) mudou.voluntarioPjes = depois.voluntarioPjes;
  if (depois.processo !== antes.processo) mudou.voluntarioPjesProcesso = depois.processo;
  return mudou;
}
