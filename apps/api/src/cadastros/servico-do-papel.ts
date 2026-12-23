// 6.300 (etapa 1 da migração da herança): o serviço que cumpre cada papel na unidade, no lugar do nome do serviço. Três papéis: o rodízio das equipes do Pronto (hoje o Pronto), o Serviço Administrativo
// do Adm (hoje o Expediente) e o Serviço Operacional do Adm (hoje o Saldo). O valor que vale é o da unidade mais próxima, subindo a árvore (a unidade que não tem linha herda da de cima); nenhum
// resultado muda em relação ao nome. O papel vale pela unidade do registro: a alocação pela `alocacao.unidade_id`, a escala pela unidade dela e o militar pela lotação no dia.
import type { Consulta } from '../banco/banco.ts';

export const PAPEIS_DO_SERVICO = ['rodizio', 'administrativo', 'operacional'] as const;
export type PapelDoServico = (typeof PAPEIS_DO_SERVICO)[number];

/** O nome do papel como o escalante o lê (a aba Equipes das configurações da escala). */
export const ROTULO_DO_PAPEL: Record<PapelDoServico, string> = { rodizio: 'Serviço do rodízio das equipes', administrativo: 'Serviço Administrativo', operacional: 'Serviço Operacional' };

/**
 * Um trecho de SQL que dá o id do serviço do papel para a unidade (`unidadeSql` é uma expressão: `a.unidade_id`, `$1`…): a linha da unidade mais próxima, subindo a árvore. Cabe em qualquer `select` e
 * `where`, para as leituras em lote (a pré-escala, o painel). Sem linha em nenhuma unidade do caminho, dá nulo.
 */
export const servicosDosPapeisSql = (papel: PapelDoServico, unidadeSql: string): string =>
  `(select p.servico_id from servico_do_papel p join unidade up on up.id = p.unidade_id join unidade alvo on alvo.id = ${unidadeSql} where p.papel = '${papel}' and up.caminho @> alvo.caminho order by nlevel(up.caminho) desc limit 1)`;

/** Os três papéis da unidade de uma vez, numa consulta só (uma por pedido): o id do serviço de cada um, ou nulo se nenhuma unidade do caminho o define. */
export async function servicosDosPapeis(c: Consulta, unidadeId: string): Promise<Record<PapelDoServico, string | null>> {
  const { rows } = await c.query<{ papel: PapelDoServico; servico_id: string }>(
    `select distinct on (p.papel) p.papel, p.servico_id
       from servico_do_papel p join unidade up on up.id = p.unidade_id join unidade alvo on alvo.id = $1
      where up.caminho @> alvo.caminho order by p.papel, nlevel(up.caminho) desc`,
    [unidadeId],
  );
  const dos: Record<PapelDoServico, string | null> = { rodizio: null, administrativo: null, operacional: null };
  for (const r of rows) dos[r.papel] = r.servico_id;
  return dos;
}

/** O serviço é o Serviço Administrativo de alguma unidade? (a marca da ficha do serviço, que o torna travado como hoje o Expediente fixo.) */
export async function ehServicoAdministrativo(c: Consulta, servicoId: string): Promise<boolean> {
  return (await c.query("select 1 from servico_do_papel where papel = 'administrativo' and servico_id = $1 limit 1", [servicoId])).rows.length > 0;
}
