// O tamanho do ciclo do Pronto (6.98.1): a regra CICLO_DO_PRONTO_EQUIPES da unidade, herdada pela árvore e com vigência por mês; sem nenhuma, 4.
import { CICLO_MAX, CICLO_MIN, CICLO_PADRAO } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { parametroEmVigor } from '../cadastros/configuracoes.ts';

export async function tamanhoDoCiclo(c: Consulta, unidadeId: string, mes: string): Promise<number> {
  const n = Number(await parametroEmVigor(c, unidadeId, 'CICLO_DO_PRONTO_EQUIPES', mes));
  return Number.isInteger(n) && n >= CICLO_MIN && n <= CICLO_MAX ? n : CICLO_PADRAO;
}
