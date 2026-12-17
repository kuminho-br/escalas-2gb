// Os trechos de SQL do acervo para adaptar, travar e espalhar (6.245.2). Todos leem a unidade que lê pelo apelido `l` (uma linha de `unidade`) e a pasta, o material ou o baralho pelo apelido que a consulta der.
// Os apelidos de dentro (`ra`, `arv`, `anc`, `an`, `ua`, `tv`, `ut`, `ae`, `ue`, `p2`, `p3`) são só destes trechos.
import { DE_BAIXO_SQL, VE_SQL } from './visao.ts';

/** As pastas que a pasta `pasta` (uma expressão SQL: `pa.id`) e as de cima dela: a própria e as acima, até a raiz. */
export const ANCESTRAIS = (pasta: string): string =>
  `(with recursive anc as (select id, pasta_pai_id from acervo_pasta where id = ${pasta} union all select p3.id, p3.pasta_pai_id from acervo_pasta p3 join anc on p3.id = anc.pasta_pai_id) select id from anc)`;

/**
 * As pastas que a unidade `l` recebe por espalhar: as que ela ou uma unidade acima dela espalhou e tudo o que está dentro delas (a pasta espalhada leva as de dentro, os materiais e os baralhos;
 * espalhar não copia, então o que entra depois na dona também chega).
 */
export const PASTAS_ESPALHADAS = `(with recursive ra as (
    select ae.pasta_id as id from acervo_espalhado ae join unidade ue on ue.id = ae.unidade_id where ae.pasta_id is not null and ue.caminho @> l.caminho
  ), arv as (
    select id from ra union select p2.id from acervo_pasta p2 join arv on p2.pasta_pai_id = arv.id
  ) select id from arv)`;

/** Os materiais espalhados um a um para a unidade `l` (por ela ou por uma unidade acima). */
export const MATERIAIS_ESPALHADOS = `(select ae.material_id from acervo_espalhado ae join unidade ue on ue.id = ae.unidade_id where ae.material_id is not null and ue.caminho @> l.caminho)`;

const BASE = (dona: string, montar: boolean) => (montar ? `(${VE_SQL(dona, 'l')} or ${DE_BAIXO_SQL(dona, 'l')})` : VE_SQL(dona, 'l'));

/** A pasta `pa` é visível para `l`: a dona é de `l` ou de cima (quem monta vê também as de baixo) ou a pasta chega por espalhar. */
export const PASTA_VISIVEL = (pasta: string, dona: string, montar: boolean): string => `(${BASE(dona, montar)} or ${pasta}.id in ${PASTAS_ESPALHADAS})`;

/** O material `ma`: pela dona, por ter sido espalhado um a um ou por estar numa pasta espalhada. */
export const MATERIAL_VISIVEL = (material: string, dona: string, montar: boolean): string =>
  `(${BASE(dona, montar)} or ${material}.id in ${MATERIAIS_ESPALHADOS} or ${material}.pasta_id in ${PASTAS_ESPALHADAS})`;

/** O baralho `b`: pela dona ou por estar numa pasta espalhada. */
export const BARALHO_VISIVEL = (baralho: string, dona: string, montar: boolean): string => `(${BASE(dona, montar)} or ${baralho}.pasta_id in ${PASTAS_ESPALHADAS})`;

/**
 * A unidade `ua` (a que adaptou) não está estritamente abaixo de uma unidade que travou a pasta ou uma pasta acima dela: a trava de cima derruba a adaptação de baixo, que fica guardada (como a trava
 * do Voluntariado na marca dos blocos, 6.236).
 */
const SEM_TRAVA_ACIMA = (adaptou: string, pasta: string): string =>
  `not exists (select 1 from acervo_trava tv join unidade ut on ut.id = tv.unidade_id where tv.pasta_id in ${ANCESTRAIS(`${pasta}.id`)} and ut.caminho @> ${adaptou}.caminho and ut.id <> ${adaptou}.id)`;

/**
 * A adaptação que vale para `l` na pasta: a da unidade mais próxima de `l`, entre `l` e as de cima, que não esteja sob uma trava. `campo`: `an.nome` (o nome) ou `ua.sigla` (quem adaptou).
 * A dona da pasta nunca recebe a adaptação (a autoria fica com quem criou; decisão do usuário de 17/12/2026): para ela vale sempre o nome que ela deu. `semPropria`: sem contar a de `l` (o nome que viria de cima).
 */
export const ADAPTACAO_QUE_VALE = (pasta: string, campo: 'an.nome' | 'ua.sigla', semPropria = false): string =>
  `(select ${campo} from acervo_nome_adaptado an join unidade ua on ua.id = an.unidade_id
     where an.pasta_id = ${pasta}.id and ua.caminho @> l.caminho and l.id <> ${pasta}.unidade_id ${semPropria ? 'and ua.id <> l.id' : ''} and ${SEM_TRAVA_ACIMA('ua', pasta)}
     order by nlevel(ua.caminho) desc limit 1)`;

/** A unidade `l` tem adaptação própria da pasta (guardada, valendo ou não). */
export const ADAPTADA_AQUI = (pasta: string): string => `exists (select 1 from acervo_nome_adaptado an where an.pasta_id = ${pasta}.id and an.unidade_id = l.id)`;

/** O nome da pasta para quem lê como `l`: o adaptado que vale, ou o da dona. */
export const NOME_QUE_VALE = (pasta: string, semPropria = false): string => `coalesce(${ADAPTACAO_QUE_VALE(pasta, 'an.nome', semPropria)}, ${pasta}.nome)`;

/** A sigla da unidade acima de `l` (estritamente) que travou a pasta ou uma de cima dela: a adaptação de `l` está travada por ela. A mais alta. */
export const TRAVADA_POR = (pasta: string): string =>
  `(select ut.sigla from acervo_trava tv join unidade ut on ut.id = tv.unidade_id where tv.pasta_id in ${ANCESTRAIS(`${pasta}.id`)} and ut.caminho @> l.caminho and ut.id <> l.id order by nlevel(ut.caminho) limit 1)`;

/** `l` mesma travou a pasta ou uma de cima dela. */
export const TRAVADA_AQUI = (pasta: string): string => `exists (select 1 from acervo_trava tv where tv.pasta_id in ${ANCESTRAIS(`${pasta}.id`)} and tv.unidade_id = l.id)`;

/** A sigla de quem espalhou a pasta para `l` (a unidade mais próxima de `l` que espalhou a pasta ou uma de cima dela). */
export const ESPALHADA_POR = (pasta: string): string =>
  `(select ue.sigla from acervo_espalhado ae join unidade ue on ue.id = ae.unidade_id where ae.pasta_id in ${ANCESTRAIS(`${pasta}.id`)} and ue.caminho @> l.caminho order by nlevel(ue.caminho) desc limit 1)`;

/** O registro de espalhar que `l` mesma fez da pasta (null se não fez). */
export const ESPALHADA_AQUI = (pasta: string): string => `(select ae.id from acervo_espalhado ae where ae.pasta_id = ${pasta}.id and ae.unidade_id = l.id)`;
