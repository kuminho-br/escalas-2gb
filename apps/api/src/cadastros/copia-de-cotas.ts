// A cópia das cotas de um mês para outro (6.178.1, 6.296): a leitura prévia (o que vai entrar) e a gravação (com a lista escolhida ou, sem lista, tudo o que entra). As duas usam a mesma classificação, num trecho
// de SQL só (`CLASSIFICADAS`), para a tela e a gravação nunca divergirem. Os dias não vão: são datas do mês de origem.
import { mesParaData, type ItemDaCopiaDeCotas, type ResultadoDaCopiaDeCotas } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { chaveDaCotaSql } from './chave-da-cota.ts';

/**
 * As cotas do mês `$2` (da unidade `$1`) e o que a cópia para o mês `$3` faz com cada uma, em `situacao`:
 * - `ja_existe`: o destino já tem cota no mesmo serviço em vigor no mês de destino (6.178.1), ou a origem tem outra, de serviço ativo, que dá no mesmo serviço do destino e é a escolhida (a do serviço mais
 *   adaptado e, no empate, a de menor prioridade);
 * - `desativado`: o serviço está desativado (RN-35) e o destino ainda não tem cota nele;
 * - `entra`: as outras.
 * `acumula_destino` é a opção que a cópia grava: a da origem, menos o "desligado" da migração 0097 (as cotas de antes de dezembro de 2026 foram desligadas à força, esses meses não foram escalados no
 * sistema, e a cópia delas nasce ligada, para a sobra do primeiro mês do sistema não se perder em silêncio).
 */
const CLASSIFICADAS = `with recursive cadeia (raiz, adapta_id, n) as (
    select s.id, s.adapta_id, 0 from servico s where s.id in (select servico_id from cota where unidade_id = $1 and mes = $2::date)
    union all
    select k.raiz, x.adapta_id, k.n + 1 from cadeia k join servico x on x.id = k.adapta_id where k.n < 10
  ), origem as (
    select o.id, o.unidade_id, o.servico_id, o.quantidade, o.prioridade, o.mes,
           case when o.mes < date '2026-12-01' then true else o.acumula end as acumula_destino,
           s.nome as servico, s.cor, s.ativo,
           ${chaveDaCotaSql('o.servico_id', 'o.unidade_id', '$3::date')} as vale,
           (select max(k.n) from cadeia k where k.raiz = o.servico_id) as profundidade
      from cota o join servico s on s.id = o.servico_id
     where o.unidade_id = $1 and o.mes = $2::date
  ), classificadas as (
    select o.*, case
             when exists (select 1 from cota x where x.unidade_id = o.unidade_id and x.mes = $3::date and ${chaveDaCotaSql('x.servico_id', 'x.unidade_id', '$3::date')} = o.vale) then 'ja_existe'
             when not o.ativo then 'desativado'
             when exists (select 1 from origem p where p.ativo and p.vale = o.vale and p.id <> o.id and (p.profundidade, -p.prioridade, p.id::text) > (o.profundidade, -o.prioridade, o.id::text)) then 'ja_existe'
             else 'entra' end as situacao
      from origem o
  )`;

type LinhaClassificada = { servicoId: string; servico: string; cor: string; quantidade: number; prioridade: number; acumula: boolean; situacao: ItemDaCopiaDeCotas['situacao'] };

async function classificar(c: Consulta, unidadeId: string, de: string, para: string): Promise<LinhaClassificada[]> {
  const { rows } = await c.query<LinhaClassificada>(
    `${CLASSIFICADAS}
     select servico_id as "servicoId", servico, cor, quantidade, prioridade, acumula_destino as acumula, situacao from classificadas order by prioridade, servico, id`,
    [unidadeId, mesParaData(de), mesParaData(para)],
  );
  return rows;
}

/** A leitura prévia da cópia (6.296, item 264): uma linha por cota do mês de origem, na ordem de prioridade. */
export const lerCopiaDeCotas = (c: Consulta, unidadeId: string, de: string, para: string): Promise<ItemDaCopiaDeCotas[]> => classificar(c, unidadeId, de, para);

/**
 * Copia as cotas de `de` para `para`. Sem `itens`, todas as que entram (e `puladas` diz quantas ficaram de fora por serviço desativado). Com `itens`, só as da lista, cada uma com a quantidade dada: um serviço
 * que a leitura prévia não marca como `entra` (desativado, já existe no destino, de fora da unidade) ou repetido na lista recusa a cópia inteira (`null`), e nada é gravado.
 */
export async function copiarCotas(c: Consulta, unidadeId: string, de: string, para: string, itens?: { servicoId: string; quantidade: number }[]): Promise<ResultadoDaCopiaDeCotas | null> {
  const linhas = await classificar(c, unidadeId, de, para);
  const entram = new Map(linhas.filter((l) => l.situacao === 'entra').map((l) => [l.servicoId, l]));
  let escolhidas: { linha: LinhaClassificada; quantidade: number }[];
  if (itens) {
    if (new Set(itens.map((i) => i.servicoId)).size !== itens.length || itens.some((i) => !entram.has(i.servicoId))) return null;
    escolhidas = itens.map((i) => ({ linha: entram.get(i.servicoId)!, quantidade: i.quantidade }));
  } else {
    escolhidas = [...entram.values()].map((linha) => ({ linha, quantidade: linha.quantidade }));
  }
  const puladas = itens ? 0 : linhas.filter((l) => l.situacao === 'desativado').length;
  if (!escolhidas.length) return { copiados: 0, puladas };
  const feito = await c.query(
    `insert into cota (mes, unidade_id, servico_id, quantidade, prioridade, acumula)
     select $2::date, $1, e.servico_id, e.quantidade, e.prioridade, e.acumula
       from unnest($3::uuid[], $4::int[], $5::int[], $6::boolean[]) as e(servico_id, quantidade, prioridade, acumula)
     on conflict do nothing
     returning id`,
    [unidadeId, mesParaData(para), escolhidas.map((e) => e.linha.servicoId), escolhidas.map((e) => e.quantidade), escolhidas.map((e) => e.linha.prioridade), escolhidas.map((e) => e.linha.acumula)],
  );
  return { copiados: feito.rows.length, puladas };
}
