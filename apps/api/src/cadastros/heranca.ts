// A herança dos cadastros (6.98.5): serviços, guarnições e escalas descem pela árvore, por referência (como os feriados, as equipes e as funções). A unidade de baixo vê o item de cima só para leitura,
// o item próprio ativo de mesmo nome encobre o de cima e entre duas unidades de cima vence a mais próxima. Quem grava continua sendo só a dona. Nada é copiado, e o encobrimento vale para as listas e
// para as leituras que escolhem um item pelo nome: nunca troca um id já gravado (`naArvore`).
import { normalizar } from 'dominio';
import type { Context } from 'hono';
import type { AmbienteApi } from '../acesso.ts';
import type { Banco, Consulta } from '../banco/banco.ts';
import { mesParaData } from 'contratos';
import { hojeRecife } from '../datas.ts';

export const MSG_ITEM_FORA = 'Este cadastro não é desta unidade nem de uma acima dela.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Herdavel = 'servico' | 'guarnicao' | 'escala';
/** `nivel`: o nível da dona na árvore (maior = mais próxima da unidade consultada). `herdadoDe`: a sigla da dona quando ela não é a unidade consultada; `null` no item próprio. */
export type Candidato = { id: string; nome: string; ativo: boolean; nivel: number; herdadoDe: string | null };

/**
 * A regra do encobrimento: os itens são agrupados pelo nome normalizado; em cada grupo, do mais próximo ao mais distante, o vencedor é o primeiro ativo. O resultado traz todos os itens da própria
 * unidade (ativos e inativos, como sempre) e mais o vencedor, se ele vier de cima. A ordem de entrada é mantida.
 */
export function encobrir<T extends Candidato>(itens: T[]): T[] {
  const porNome = new Map<string, T[]>();
  for (const i of itens) {
    const k = normalizar(i.nome);
    porNome.set(k, [...(porNome.get(k) ?? []), i]);
  }
  const ficam = new Set<T>(itens.filter((i) => i.herdadoDe === null));
  for (const grupo of porNome.values()) {
    const vencedor = [...grupo].sort((a, b) => b.nivel - a.nivel).find((i) => i.ativo);
    if (vencedor) ficam.add(vencedor);
  }
  return itens.filter((i) => ficam.has(i));
}

/** A coluna que diz se o item está ativo, em cada cadastro. */
const ATIVO: Record<Herdavel, string> = {
  servico: 'x.ativo',
  escala: 'x.ativa',
  // "ativo" na guarnição é a versão em vigor no mês consultado: sem versão em vigor, a guarnição de cima não aparece
  guarnicao: 'coalesce((select v.ativa from guarnicao_versao v where v.guarnicao_id = x.id and v.vigencia_desde <= $2::date order by v.vigencia_desde desc limit 1), false)',
};

/** Os itens da unidade e das unidades acima dela. `mes` ('aaaa-mm') só vale na guarnição; o padrão é o mês de hoje. */
export async function candidatos(c: Consulta, tipo: Herdavel, unidadeId: string, mes?: string): Promise<Candidato[]> {
  const params: unknown[] = [unidadeId];
  if (tipo === 'guarnicao') params.push(mesParaData(mes ?? hojeRecife().slice(0, 7)));
  const { rows } = await c.query<Candidato>(
    `select x.id, x.nome, ${ATIVO[tipo]} as ativo, nlevel(un.caminho) as nivel, case when un.id = alvo.id then null else un.sigla end as "herdadoDe"
       from ${tipo} x join unidade un on un.id = x.unidade_id join unidade alvo on alvo.id = $1 where un.caminho @> alvo.caminho`,
    params,
  );
  return rows;
}

/** O que a unidade enxerga (os próprios, e de cima o vencedor de cada nome), pelos ids. */
export async function idsVisiveis(c: Consulta, tipo: Herdavel, unidadeId: string, mes?: string): Promise<string[]> {
  return encobrir(await candidatos(c, tipo, unidadeId, mes)).map((x) => x.id);
}

/**
 * Para as leituras do mês que escolhem um item pelo nome (horários, Expediente, blocos, escalas oferecidas): o que a unidade enxerga, menos o próprio inativo quando há um de mesmo nome ativo
 * (o próprio inativo não encobre: vale o de cima).
 */
export async function idsParaLeitura(c: Consulta, tipo: Herdavel, unidadeId: string, mes?: string): Promise<string[]> {
  const vistos = encobrir(await candidatos(c, tipo, unidadeId, mes));
  const comAtivo = new Set(vistos.filter((x) => x.ativo).map((x) => normalizar(x.nome)));
  return vistos.filter((x) => x.ativo || !comAtivo.has(normalizar(x.nome))).map((x) => x.id);
}

/** Os ids cuja dona é a unidade ou uma de cima, SEM o encobrimento: um id já gravado numa composição continua valendo. */
export async function naArvore(c: Consulta, tipo: Herdavel, unidadeId: string, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const { rows } = await c.query<{ id: string }>(
    `select x.id from ${tipo} x join unidade un on un.id = x.unidade_id join unidade alvo on alvo.id = $1 where un.caminho @> alvo.caminho and x.id = any($2::uuid[])`,
    [unidadeId, ids.filter((i) => UUID.test(i))],
  );
  return new Set(rows.map((r) => r.id));
}

/** Para as fichas: a unidade de quem lê (`?unidade=`; sem ela, a dona), que precisa ser a dona ou uma abaixo dela, e a marca `herdadoDe` (a sigla da dona, se quem lê não é ela). */
export async function unidadeQueLe(c: Context<AmbienteApi>, banco: Banco, donaId: string): Promise<{ unidadeId: string; herdadoDe: string | null } | Response> {
  const pedida = c.req.query('unidade');
  if (pedida === undefined || pedida === donaId) return { unidadeId: donaId, herdadoDe: null };
  if (!UUID.test(pedida)) return c.json({ erro: 'Unidade inválida.' }, 400);
  const dona = (await banco.query<{ sigla: string }>('select d.sigla from unidade d join unidade u on u.id = $2 where d.id = $1 and d.caminho @> u.caminho', [donaId, pedida])).rows[0];
  if (!dona) return c.json({ erro: MSG_ITEM_FORA }, 400);
  return { unidadeId: pedida, herdadoDe: dona.sigla };
}
