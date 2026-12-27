// A chave da cota: o serviço em vigor da unidade no mês (6.98.6). Quando a unidade adapta um serviço de cima, a cota lançada num dos dois vale para o que está em vigor; o serviço que ninguém
// adapta é a própria chave. Desde a 6.307.2 não há mais equivalência pelo nome entre serviços fixos (6.211): as fusões da 6.301 deixaram um serviço só para cada fixo, e a cota, a contagem das
// alocações e os blocos do voluntariado usam o id. Sem função nova no banco: é um trecho de SQL.
import { mesParaData } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

/** A chave da cota do serviço para a unidade no mês: o serviço em vigor. Os argumentos são expressões SQL (`c.servico_id`, `$1`…); cabe em qualquer `select` e `where`. */
export const chaveDaCotaSql = (servico: string, unidade: string, mes: string): string => `servico_em_vigor(${servico}, ${unidade}, ${mes})`;

/** A chave do serviço para a unidade no mês. */
export async function chaveDaCota(c: Consulta, unidadeId: string, servicoId: string, mes: string): Promise<string> {
  return (await c.query<{ chave: string }>(`select ${chaveDaCotaSql('$1::uuid', '$2::uuid', '$3::date')} as chave`, [servicoId, unidadeId, mesParaData(mes)])).rows[0]!.chave;
}
