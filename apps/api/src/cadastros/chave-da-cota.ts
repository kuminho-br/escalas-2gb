// A chave da cota (6.211): nas contas de cota, o serviço fixo (Pronto, Saldo, JES, Expediente) é reconhecido pelo nome entre os da unidade e os das de cima (RN-111). O JES que a escala da seção usa
// (o da unidade dona da escala) e o JES em que a cota foi lançada (o que a tela Cotas oferece) são o mesmo serviço para a conta: a cota vale para os dois, e a contagem soma os dois.
// A chave é o id de um deles, o mais próximo da unidade (a própria, se tem o seu): quem já tinha o JES próprio com a cota nele não muda em nada. O serviço que não é fixo (ou é fixo de fora
// da cadeia da unidade, como o JES da 1ª SB visto pela 2ª SB) segue a regra de sempre: o serviço em vigor (a adaptação, 6.98.6). Sem função nova no banco: são trechos de SQL.
import { mesParaData } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

/**
 * O fixo da cadeia da unidade que vale pelo serviço (o mais próximo da unidade entre os de mesmo nome, sem caixa e sem espaços nas pontas), ou nulo se o serviço não é fixo ou o fixo é de fora
 * da cadeia (a unidade dona dele não é a própria nem uma de cima). Os argumentos são expressões SQL (`c.servico_id`, `$1`…).
 */
export const fixoDaCadeiaSql = (servico: string, unidade: string): string =>
  `(select f.id from servico s0 join unidade d0 on d0.id = s0.unidade_id join unidade u0 on u0.id = ${unidade}
      join servico f on f.fixo and lower(btrim(f.nome)) = lower(btrim(s0.nome))
      join unidade df on df.id = f.unidade_id and df.caminho @> u0.caminho
     where s0.id = ${servico} and s0.fixo and d0.caminho @> u0.caminho
       and ${semAdaptacaoNaCadeia('s0', 'u0')} and ${semAdaptacaoNaCadeia('f', 'u0')}
     order by nlevel(df.caminho) desc limit 1)`;

/**
 * O fixo que a adaptação (6.98.6) já liga a outro não entra na equivalência pelo nome: ele nem adapta outro serviço nem é adaptado por uma unidade da cadeia. Nesses, que têm datas de início e de fim
 * (a adaptação que começa em dezembro), vale o serviço em vigor, como sempre.
 */
const semAdaptacaoNaCadeia = (servico: string, unidade: string): string =>
  `(${servico}.adapta_id is null and not exists (select 1 from servico z join unidade dz on dz.id = z.unidade_id where z.adapta_id = ${servico}.id and dz.caminho @> ${unidade}.caminho))`;

/** Os serviços que contam como o do argumento para a unidade (ele e, se é fixo da cadeia, os fixos de mesmo nome da cadeia), como uma lista na mesma consulta: sem consulta a mais por cota (6.211). */
export const equivalentesSql = (servico: string, unidade: string): string =>
  `array(select f.id from servico s0 join unidade d0 on d0.id = s0.unidade_id join unidade u0 on u0.id = ${unidade}
      join servico f on f.fixo and lower(btrim(f.nome)) = lower(btrim(s0.nome)) join unidade df on df.id = f.unidade_id and df.caminho @> u0.caminho
     where s0.id = ${servico} and s0.fixo and d0.caminho @> u0.caminho and ${semAdaptacaoNaCadeia('s0', 'u0')} and ${semAdaptacaoNaCadeia('f', 'u0')}
     union select ${servico})`;

/** A chave da cota do serviço para a unidade no mês: o fixo da cadeia, ou o serviço em vigor. Cabe em qualquer `select` e `where`. */
export const chaveDaCotaSql = (servico: string, unidade: string, mes: string): string => `coalesce(${fixoDaCadeiaSql(servico, unidade)}, servico_em_vigor(${servico}, ${unidade}, ${mes}))`;

/** Em que serviço a alocação conta para a cota da unidade: o fixo da cadeia (todas as alocações do JES de cima e do de baixo somam no mesmo), ou o próprio serviço dela, como sempre. */
export const contaComoSql = (servico: string, unidade: string): string => `coalesce(${fixoDaCadeiaSql(servico, unidade)}, ${servico})`;

/** A chave do serviço para a unidade no mês. */
export async function chaveDaCota(c: Consulta, unidadeId: string, servicoId: string, mes: string): Promise<string> {
  return (await c.query<{ chave: string }>(`select ${chaveDaCotaSql('$1::uuid', '$2::uuid', '$3::date')} as chave`, [servicoId, unidadeId, mesParaData(mes)])).rows[0]!.chave;
}

/**
 * Os serviços que contam como o mesmo para a unidade no mês: o serviço em vigor e, se ele é fixo da cadeia, os fixos de mesmo nome das unidades da cadeia. É com eles que se conta as alocações
 * (`alocacao.servico_id = any(...)`) de uma cota.
 */
export async function servicosEquivalentes(c: Consulta, unidadeId: string, servicoId: string, mes: string): Promise<string[]> {
  const { rows } = await c.query<{ id: string }>(
    `select distinct id from (
       select ${chaveDaCotaSql('$1::uuid', '$2::uuid', '$3::date')} as id
       union all
       select f.id from servico s0 join unidade d0 on d0.id = s0.unidade_id join unidade u0 on u0.id = $2::uuid
         join servico f on f.fixo and lower(btrim(f.nome)) = lower(btrim(s0.nome)) join unidade df on df.id = f.unidade_id and df.caminho @> u0.caminho
        where s0.id = $1::uuid and s0.fixo and d0.caminho @> u0.caminho and ${semAdaptacaoNaCadeia('s0', 'u0')} and ${semAdaptacaoNaCadeia('f', 'u0')}
     ) x order by id`,
    [servicoId, unidadeId, mesParaData(mes)],
  );
  return rows.map((r) => r.id);
}
