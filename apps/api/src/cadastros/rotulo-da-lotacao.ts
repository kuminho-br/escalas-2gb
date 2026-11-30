// O rótulo da lotação (6.92): como a unidade de um militar é escrita nas telas (ficha, Minha ficha, busca, consulta, nível de acesso). Uma peça só, e só ela monta o rótulo.
// A regra lê as duas marcas do tipo da unidade (cadastro "Tipos de unidade"), nunca o código nem o nome do tipo:
//   - o rótulo começa pela sigla da própria unidade, que sempre aparece (quem está lotado na própria divisão vê "DA");
//   - se o tipo da unidade tem "mostra a unidade de cima", junta-se " / " e a sigla da primeira unidade acima cujo tipo tem "aparece na lotação" ("1ª SB / 2º GB").
// Se duas unidades saem com o mesmo rótulo (a mesma sigla em lugares diferentes, sem nada que as separe), cada uma cai no menor caminho único da planilha ("DA / SP", "DO / SP").
// O rótulo da planilha (importação e exportação) é outro contrato e continua em `importacao/caminho-da-unidade.ts`.
import type { Consulta } from '../banco/banco.ts';
import { rotulosDoBanco } from '../importacao/caminho-da-unidade.ts';

type Linha = { id: string; sigla: string; mostra: boolean; de_cima: string | null; extinta: boolean };

const igual = (a: string) => a.toLowerCase();

/**
 * O rótulo de cada unidade de `unidadeIds` (os nulos, de quem não tem lotação, são ignorados), lido do banco de uma vez. A unidade extinta (a lotação de um militar pode estar numa que acabou)
 * entra com o grupamento de cima mesmo extinto. O rótulo de uma unidade em vigor não depende de quais outras vieram no pedido. Unidade que não existe fica fora do resultado.
 */
export async function rotuloDaLotacao(c: Consulta, unidadeIds: (string | null)[], hoje: string): Promise<Map<string, string>> {
  const ids = [...new Set(unidadeIds.filter((x): x is string => !!x))];
  const rotulos = new Map<string, string>();
  if (!ids.length) return rotulos;
  const { rows } = await c.query<Linha>(
    `select u.id, u.sigla, coalesce(t.mostra_unidade_de_cima, false) as mostra, (u.ate is not null and u.ate < $1::date) as extinta,
            (select a.sigla from unidade a left join tipo_unidade ta on ta.codigo = a.tipo
              where a.caminho @> u.caminho and a.id <> u.id and coalesce(ta.aparece_na_lotacao, true) order by nlevel(a.caminho) desc limit 1) as de_cima
       from unidade u left join tipo_unidade t on t.codigo = u.tipo
      where u.ate is null or u.ate >= $1::date or u.id = any($2::uuid[])`,
    [hoje, ids],
  );
  const curto = (u: Linha) => (u.mostra && u.de_cima ? `${u.sigla} / ${u.de_cima}` : u.sigla);
  // o rótulo curto das unidades em vigor, contado entre elas; a extinta se compara só com as em vigor
  const emVigor = new Map<string, number>();
  for (const u of rows.filter((x) => !x.extinta)) emVigor.set(igual(curto(u)), (emVigor.get(igual(curto(u))) ?? 0) + 1);
  const repete = (u: Linha) => (emVigor.get(igual(curto(u))) ?? 0) > (u.extinta ? 0 : 1);
  const pedidas = rows.filter((u) => ids.includes(u.id));
  const confusas = pedidas.filter(repete);
  const caminho = confusas.length ? await rotulosDoBanco(c, hoje, ids) : new Map<string, string>();
  for (const u of pedidas) rotulos.set(u.id, repete(u) ? (caminho.get(u.id) ?? curto(u)) : curto(u));
  return rotulos;
}
