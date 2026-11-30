// O rótulo da lotação (6.92): como a unidade de um militar é escrita nas telas (ficha, Minha ficha, busca, consulta, nível de acesso). Uma peça só, e só ela monta o rótulo.
// A regra lê as duas marcas do tipo da unidade (cadastro "Tipos de unidade"), nunca o código nem o nome do tipo:
//   - o rótulo começa pela sigla da própria unidade, que sempre aparece (quem está lotado na própria divisão vê "DA");
//   - se o tipo da unidade tem "mostra a unidade de cima", junta-se " / " e a sigla da primeira unidade acima cujo tipo tem "aparece na lotação" ("1ª SB / 2º GB").
// Se duas unidades saem com o mesmo rótulo (a mesma sigla em lugares diferentes), o rótulo cresce para cima, sempre só com as unidades que aparecem na lotação ("SP / 2º GB", "SP / 3º GB"),
// até ficar único; se nem assim, cai no menor caminho único da planilha ("DA / SP", "DO / SP").
// O rótulo da planilha (importação e exportação) é outro contrato e continua em `importacao/caminho-da-unidade.ts`.
import type { Consulta } from '../banco/banco.ts';
import { rotulosDoBanco } from '../importacao/caminho-da-unidade.ts';

/** `acima`: as siglas das unidades de cima cujo tipo aparece na lotação, da mais próxima para a mais distante. */
type Linha = { id: string; sigla: string; mostra: boolean; acima: string[]; extinta: boolean };

/** O rótulo com as `k` primeiras unidades de cima; o rótulo normal da unidade traz a de cima só se o tipo manda ("mostra"). */
const comAcima = (u: Linha, k: number) => [u.sigla, ...u.acima.slice(0, k)].join(' / ').toLowerCase();
const base = (u: Linha) => (u.mostra ? 1 : 0);

/**
 * O rótulo de cada unidade de `unidadeIds` (os nulos, de quem não tem lotação, são ignorados), lido do banco de uma vez. A unidade extinta (a lotação de um militar pode estar numa que acabou)
 * entra com o grupamento de cima mesmo extinto. O rótulo de uma unidade em vigor não depende de quais outras vieram no pedido (ela se compara com todas as em vigor; a extinta, também só com elas).
 * Unidade que não existe fica fora do resultado.
 */
export async function rotuloDaLotacao(c: Consulta, unidadeIds: (string | null)[], hoje: string): Promise<Map<string, string>> {
  const ids = [...new Set(unidadeIds.filter((x): x is string => !!x))];
  const rotulos = new Map<string, string>();
  if (!ids.length) return rotulos;
  const { rows } = await c.query<Linha>(
    `select u.id, u.sigla, coalesce(t.mostra_unidade_de_cima, false) as mostra, (u.ate is not null and u.ate < $1::date) as extinta,
            array(select a.sigla from unidade a left join tipo_unidade ta on ta.codigo = a.tipo
                   where a.caminho @> u.caminho and a.id <> u.id and coalesce(ta.aparece_na_lotacao, true) order by nlevel(a.caminho) desc) as acima
       from unidade u left join tipo_unidade t on t.codigo = u.tipo
      where u.ate is null or u.ate >= $1::date or u.id = any($2::uuid[])`,
    [hoje, ids],
  );
  const emVigor = rows.filter((x) => !x.extinta);
  /** Ninguém mais em vigor tem este rótulo com `k` unidades de cima (cada uma com pelo menos o seu rótulo normal). */
  const unico = (u: Linha, k: number) => !emVigor.some((o) => o.id !== u.id && comAcima(o, Math.max(k, base(o))) === comAcima(u, k));
  const caminho = new Map<string, string>();
  let planilha: Map<string, string> | null = null;
  for (const u of rows.filter((x) => ids.includes(x.id))) {
    const k = [...Array(u.acima.length + 1).keys()].find((n) => n >= base(u) && unico(u, n));
    if (k !== undefined) {
      rotulos.set(u.id, [u.sigla, ...u.acima.slice(0, k)].join(' / '));
      continue;
    }
    planilha ??= await rotulosDoBanco(c, hoje, ids);
    caminho.set(u.id, planilha.get(u.id) ?? u.sigla);
    rotulos.set(u.id, caminho.get(u.id)!);
  }
  return rotulos;
}
