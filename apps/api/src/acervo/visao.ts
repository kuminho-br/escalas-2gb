// Quem vê e quem monta o acervo (6.245.1). A visão de cada unidade é calculada pelo `caminho` (ltree), como nas Publicações (6.228) e na marca dos blocos (6.236): quem lê como a unidade L vê o que
// é de L e das unidades acima dela; outro ramo nunca entra. Quem monta em L vê também o que é das unidades abaixo de L ("de baixo"), só para espalhar (6.245.2).
import { GESTAO, podeNoAssunto, temPapel } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';

/** O trecho SQL: a unidade dona (apelido SQL `dona`) é a unidade que lê (`unidade`) ou está acima dela. A parte do espalhado entra na 6.245.2. */
export const VE_SQL = (dona: string, unidade: string): string => `${dona}.caminho @> ${unidade}.caminho`;

/** O trecho SQL: a dona está estritamente abaixo da unidade que lê. */
export const DE_BAIXO_SQL = (dona: string, unidade: string): string => `(${unidade}.caminho @> ${dona}.caminho and ${unidade}.id <> ${dona}.id)`;

/**
 * Pode ler como a unidade L: o militar está lotado em L ou abaixo, ou a conta tem nível de acesso em L ou acima, ou tem a competência Instrução sobre L.
 */
export async function podeLerComo(c: Consulta, usuarioId: string, unidadeId: string, hoje: string): Promise<boolean> {
  if (await podeNoAssunto(c, usuarioId, 'instrucao', { unidadeId }, hoje)) return true;
  const { rows } = await c.query(
    `select 1 from usuario x join rastreio r on r.militar_id = x.militar_id join unidade lu on lu.id = r.unidade_id, unidade l
      where x.id = $1 and x.ativo and l.id = $2 and r.desde <= $3::date and (r.ate is null or r.ate >= $3::date) and l.caminho @> lu.caminho limit 1`,
    [usuarioId, unidadeId, hoje],
  );
  return rows.length > 0;
}

/** Pode montar o acervo em L: nível de gestão em L ou acima, ou a competência Instrução sobre L (o nível de acesso do assunto). */
export async function podeMontarAcervo(c: Consulta, usuarioId: string, unidadeId: string, hoje: string): Promise<boolean> {
  return (await temPapel(c, usuarioId, unidadeId, GESTAO, hoje)) || (await podeNoAssunto(c, usuarioId, 'instrucao', { unidadeId }, hoje));
}
