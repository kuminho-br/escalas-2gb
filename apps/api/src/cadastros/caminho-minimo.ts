// O caminho mínimo da unidade (6.124): como a posição dela é escrita na planilha da Estrutura (coluna CAMINHO MÍNIMO) e na tela. É o rótulo da lotação (`rotulo-da-lotacao.ts`, 6.92 e 6.114), que já começa pela
// sigla da própria unidade e segue as marcas do tipo: "1ª SB / 2º GB" (a divisão no meio não aparece), "SPZ" (a seção administrativa não mostra a de cima), e cresce para cima, só com as unidades que aparecem na
// lotação, quando duas unidades ficariam com o mesmo texto ("SPQ / 2º GB", "SPQ / 3º GB"). Uma peça só: a exportação, a importação, a prévia e a tela usam esta função, e a regra mora no rótulo.
// Decisão (6.124): o caminho mínimo É o rótulo da lotação. O rótulo já inclui a própria unidade e já cresce até ficar único entre as unidades em vigor, então o que a planilha precisa (um texto que aponta uma
// unidade só) vem dele sem regra nova; copiar a regra aqui as faria se desencontrar. O que o caminho mínimo NÃO diz é a posição exata (o que fica escondido entre a unidade e a de cima): a tela e a planilha mostram uma
// forma simplificada do que o sistema guarda, nunca um espelho do banco.
import type { Consulta } from '../banco/banco.ts';
import { rotuloDaLotacao } from './rotulo-da-lotacao.ts';

/**
 * O caminho mínimo de cada unidade de `unidadeIds` ("1ª SB / 2º GB"), lido do banco de uma vez. O de uma unidade em vigor não depende de quais outras vieram no pedido. Unidade que não existe fica fora
 * do resultado; a extinta tem o dela, para a planilha poder falar dela.
 */
export function caminhoMinimoDas(c: Consulta, unidadeIds: (string | null)[], hoje: string): Promise<Map<string, string>> {
  return rotuloDaLotacao(c, unidadeIds, hoje);
}
