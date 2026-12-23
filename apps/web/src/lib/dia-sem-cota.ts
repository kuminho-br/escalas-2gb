/** Quantos nomes a frase diz; os outros viram "e mais N" (as mesmas regras da API, 6.296). */
const NOMES_NA_FRASE = 3;

/**
 * A frase que o painel do dia mostra quando a caixa "Sem cota neste dia" não marca por haver gente escalada (6.296, item 263): quantos e quem, com no máximo três nomes e "e mais N" no resto.
 * Com um nome, no singular. `nomes` vem da API, em ordem de antiguidade e já escritos como nas placas; não é vazio.
 */
export function fraseDoDiaSemCotaComEscalados(servico: string, nomes: string[]): string {
  if (nomes.length === 1) return `Está escalado neste dia em ${servico}: ${nomes[0]}. Tire-o antes de marcar sem cota.`;
  const ate = nomes.slice(0, NOMES_NA_FRASE);
  const resto = nomes.length - ate.length;
  const lista = resto > 0 ? `${ate.join(', ')} e mais ${resto}` : `${ate.slice(0, -1).join(', ')} e ${ate[ate.length - 1]}`;
  return `Estão escalados neste dia em ${servico}: ${lista}. Tire-os antes de marcar sem cota.`;
}
