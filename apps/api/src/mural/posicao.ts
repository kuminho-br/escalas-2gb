// A posição da pessoa na árvore e de onde vem cada linha do mural (6.228): avisos, publicações e links da unidade obedecem a ela.
// A posição são as unidades em que o militar está lotado hoje e as unidades dos níveis de acesso vigentes (qualquer papel); o administrador, na raiz, ocupa a árvore inteira. A lotação numa unidade extinta ainda vale para o "acima"
// (o militar continua vendo o que chega até ele desde a raiz), mas não para o "minha" nem para o "abaixo"; o nível de acesso numa unidade extinta não conta.
// Uma linha da unidade U se classifica, para a conta, em até três classes (a mesma linha nunca vem duas vezes: a classificação é uma lista, e não uma junção):
//   minha:  U está na posição (a unidade viva);
//   acima:  U é ancestral de uma unidade da posição;
//   abaixo: U é descendente de uma unidade de nível de acesso (a lotação não conta para o "abaixo").
import { FiltrosDoMural, ORIGENS_PADRAO_DO_MURAL, OrigemNoMural } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

export const ORIGENS_PADRAO: OrigemNoMural[] = [...ORIGENS_PADRAO_DO_MURAL];
export type PainelDoMural = 'avisos' | 'publicacoes';

/**
 * As unidades da posição da conta hoje: `(unidade_id, caminho, por_papel, viva)`. `conta` e `hoje` são os parâmetros ($n) do usuário e do dia (aaaa-mm-dd). A lotação numa unidade extinta fica (`viva` falso): só vale para o "acima"; o nível numa unidade extinta não entra.
 */
export const posicaoSql = (conta = '$1', hoje = '$2') => `
  select lu.id as unidade_id, lu.caminho, false as por_papel, (lu.ate is null or lu.ate >= ${hoje}::date) as viva
    from rastreio r join usuario x on x.militar_id = r.militar_id join unidade lu on lu.id = r.unidade_id
   where x.id = ${conta} and r.desde <= ${hoje}::date and (r.ate is null or r.ate >= ${hoje}::date)
  union all
  select pa.id, pa.caminho, true, true
    from papel_usuario pu join unidade pa on pa.id = pu.unidade_id
   where pu.usuario_id = ${conta} and pu.desde <= ${hoje}::date and (pu.ate is null or pu.ate >= ${hoje}::date) and (pa.ate is null or pa.ate >= ${hoje}::date)`;

/** As classes (`text[]`: 'minha', 'acima', 'abaixo') da unidade `u` (o apelido da unidade na consulta) para a conta. */
export const origensSql = (u: string, conta = '$1', hoje = '$2') => `array_remove(array[
    case when exists (select 1 from (${posicaoSql(conta, hoje)}) p where p.viva and p.unidade_id = ${u}.id) then 'minha' end,
    case when exists (select 1 from (${posicaoSql(conta, hoje)}) p where ${u}.caminho @> p.caminho and p.unidade_id <> ${u}.id) then 'acima' end,
    case when exists (select 1 from (${posicaoSql(conta, hoje)}) p where p.por_papel and p.caminho @> ${u}.caminho and p.unidade_id <> ${u}.id) then 'abaixo' end
  ], null)`;

/** O que o pedido diz em `?origem=acima,minha,abaixo`: a lista (valores que não existem somem); null sem a query. */
export function origensDaQuery(valor: string | undefined): OrigemNoMural[] | null {
  if (valor === undefined) return null;
  return [...new Set(valor.split(',').map((x) => x.trim()).filter((x): x is OrigemNoMural => OrigemNoMural.safeParse(x).success))];
}

/** As caixas guardadas na conta, com o padrão no que ela ainda não escolheu. */
export async function filtrosDaConta(c: Consulta, usuarioId: string): Promise<FiltrosDoMural> {
  const guardado = (await c.query<{ filtros: unknown }>('select filtros_do_mural as filtros from usuario where id = $1', [usuarioId])).rows[0]?.filtros;
  const lido = FiltrosDoMural.partial().safeParse(guardado ?? {});
  return { avisos: lido.success && lido.data.avisos ? lido.data.avisos : [...ORIGENS_PADRAO], publicacoes: lido.success && lido.data.publicacoes ? lido.data.publicacoes : [...ORIGENS_PADRAO] };
}

/** As caixas que valem para este pedido de um painel: a query, se veio; senão a escolha da conta. */
export async function origensDoPedido(c: Consulta, usuarioId: string, painel: PainelDoMural, valor: string | undefined): Promise<OrigemNoMural[]> {
  return origensDaQuery(valor) ?? (await filtrosDaConta(c, usuarioId))[painel];
}
