// 6.296 (item 263): quem está escalado no serviço de uma cota num dia. A tela lê antes de marcar "Sem cota neste dia" (a caixa não marca com gente escalada, e o painel diz quem), e o `PUT` dos dias
// confere de novo na gravação. A contagem é a das "distribuídas" da tela Cotas: as alocações do serviço da chave da cota (as do JES de cima e as do da escala somam, 6.211), com escala ou sem ela.
import type { Consulta } from '../banco/banco.ts';
import { antiguidadeDe, porAntiguidade } from '../enquete/quem.ts';
import { chaveDaCota, contaComoSql } from './chave-da-cota.ts';

/** Quantos nomes a frase da recusa diz; os outros viram "e mais N". */
const NOMES_NA_FRASE = 3;

/**
 * Os nomes de quem está escalado no dia no serviço da cota (a chave da cota no mês do dia), um por militar, em ordem de antiguidade (a patente mais alta primeiro; na mesma patente, o número de
 * antiguidade, e quem não tem vai por último; por fim, o nome de guerra: RN-02 e RN-81). Cada nome é `posto nome de guerra`, como nas placas (`2º SGT NOVAES`).
 */
export async function escaladosNoDiaDaCota(c: Consulta, unidadeId: string, servicoId: string, data: string): Promise<string[]> {
  const vale = await chaveDaCota(c, unidadeId, servicoId, data.slice(0, 7));
  const { rows } = await c.query<{ id: string; posto: string; nomeGuerra: string }>(
    `select distinct m.id, p.sigla as posto, m.nome_guerra as "nomeGuerra"
       from alocacao a
       cross join lateral (select ${contaComoSql('a.servico_id', '$1::uuid')} as chave) ac
       join militar m on m.id = a.militar_id join posto_grad p on p.id = m.posto_grad_id
      where a.unidade_id = $1 and a.data = $3::date and ac.chave = ${contaComoSql('$2::uuid', '$1::uuid')}`,
    [unidadeId, vale, data],
  );
  if (!rows.length) return [];
  const ordem = await antiguidadeDe(c, rows.map((r) => r.id));
  return rows
    .map((r) => ({ id: r.id, posto: r.posto, nomeGuerra: r.nomeGuerra, lotacao: '' }))
    .sort(porAntiguidade(ordem))
    .map((r) => `${r.posto} ${r.nomeGuerra}`);
}

/**
 * A frase da recusa de marcar o dia sem cota com gente escalada (6.296): quantos e quem, com no máximo três nomes e "e mais N" no resto. Com um nome, no singular.
 * `nomes` já vem em ordem de antiguidade e não é vazio.
 */
export function fraseDoDiaSemCotaComEscalados(servico: string, nomes: string[]): string {
  if (nomes.length === 1) return `Está escalado neste dia em ${servico}: ${nomes[0]}. Tire-o antes de marcar sem cota.`;
  const ate = nomes.slice(0, NOMES_NA_FRASE);
  const resto = nomes.length - ate.length;
  const lista = resto > 0 ? `${ate.join(', ')} e mais ${resto}` : `${ate.slice(0, -1).join(', ')} e ${ate[ate.length - 1]}`;
  return `Estão escalados neste dia em ${servico}: ${lista}. Tire-os antes de marcar sem cota.`;
}
