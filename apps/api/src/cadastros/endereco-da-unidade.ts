// O endereço da unidade (6.87): campos separados na tabela `unidade`. Sem endereço próprio (sem cidade), vale o da unidade de cima mais próxima que tenha cidade.
import type { Endereco, PosicaoNoMapa, UnidadeNoMapa, UnidadesNoMapa } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

type Linha = { id: string; sigla: string; cep: string | null; logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null; cidade: string | null; uf: string | null };
const paraEndereco = (l: Linha): Endereco => ({ cep: l.cep, logradouro: l.logradouro, numero: l.numero, complemento: l.complemento, bairro: l.bairro, cidade: l.cidade, uf: l.uf?.trim() || null });
const temCidade = (l: Linha) => !!l.cidade?.trim();

/** A unidade e as de cima, da própria até a raiz. */
async function cadeiaAteARaiz(c: Consulta, unidadeId: string): Promise<Linha[]> {
  return (
    await c.query<Linha>(
      `select a.id, a.sigla, a.cep, a.logradouro, a.numero, a.complemento, a.bairro, a.cidade, a.uf
         from unidade u join unidade a on a.caminho @> u.caminho
        where u.id = $1 order by nlevel(a.caminho) desc`,
      [unidadeId],
    )
  ).rows;
}

/** O endereço da própria unidade, se ela tem cidade (senão, null: ela usa o de cima). */
export async function enderecoProprio(c: Consulta, unidadeId: string): Promise<Endereco | null> {
  const propria = (await cadeiaAteARaiz(c, unidadeId))[0];
  return propria && temCidade(propria) ? paraEndereco(propria) : null;
}

/** A posição da própria unidade no mapa (6.102.7), ou null. O `numeric` chega do banco como texto. */
export async function posicaoDaUnidade(c: Consulta, unidadeId: string): Promise<PosicaoNoMapa | null> {
  const l = (await c.query<{ latitude: string | null; longitude: string | null }>('select latitude, longitude from unidade where id = $1', [unidadeId])).rows[0];
  return l && l.latitude !== null && l.longitude !== null ? { latitude: Number(l.latitude), longitude: Number(l.longitude) } : null;
}

/** O endereço que vale para a unidade: o dela, ou o da unidade de cima mais próxima que tenha cidade; e de que unidade ele vem. Sem nenhum na cadeia, `null` nos dois. */
export async function enderecoEmVigor(c: Consulta, unidadeId: string): Promise<{ endereco: Endereco | null; daUnidade: { id: string; sigla: string } | null }> {
  const dona = (await cadeiaAteARaiz(c, unidadeId)).find(temCidade);
  return dona ? { endereco: paraEndereco(dona), daUnidade: { id: dona.id, sigla: dona.sigla } } : { endereco: null, daUnidade: null };
}

const ORDEM = new Intl.Collator('pt-BR', { numeric: true });
/** A ordem da árvore pelas siglas do alto até a unidade: a mãe antes das filhas, as irmãs pela sigla (a 2ª SB antes da 10ª SB). */
const naOrdemDaArvore = (x: string[], y: string[]) => {
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const n = ORDEM.compare(x[i]!, y[i]!);
    if (n) return n;
  }
  return x.length - y.length;
};
const comCep = (cep: string) => (/^\d{8}$/.test(cep) ? `${cep.slice(0, 5)}-${cep.slice(5)}` : cep);
/** O endereço próprio em até duas linhas: a rua (logradouro, número, complemento e bairro) e a cidade/UF com o CEP. Sem cidade, nenhuma. */
const linhasDoEndereco = (l: Linha): string[] => {
  if (!temCidade(l)) return [];
  const rua = [l.logradouro, l.numero, l.complemento, l.bairro].filter((x) => x?.trim()).join(', ');
  const cidade = [[l.cidade, l.uf?.trim()].filter(Boolean).join('/'), l.cep ? `CEP ${comCep(l.cep)}` : ''].filter(Boolean).join(', ');
  return [rua, cidade].filter(Boolean);
};

/**
 * As unidades no mapa (6.102.7): as em vigor com posição, na ordem da árvore, e o grupamento de quem pergunta, a partir da unidade em que ele trabalha (a dele, se tem unidades de baixo em vigor;
 * senão, a de cima), com os ids dele e de todas as de baixo.
 */
export async function unidadesNoMapa(c: Consulta, unidadeId: string, hoje: string): Promise<UnidadesNoMapa> {
  const { rows } = await c.query<Linha & { nome: string; de_cima: string | null; latitude: string; longitude: string; siglas: string[] }>(
    `select u.id, u.sigla, u.nome, m.sigla as de_cima, u.cep, u.logradouro, u.numero, u.complemento, u.bairro, u.cidade, u.uf, u.latitude, u.longitude,
            array(select a.sigla from unidade a where a.caminho @> u.caminho order by nlevel(a.caminho)) as siglas
       from unidade u left join unidade m on m.id = u.mae_id
      where u.latitude is not null and u.longitude is not null and (u.ate is null or u.ate >= $1::date)`,
    [hoje],
  );
  const unidades: UnidadeNoMapa[] = rows
    .sort((x, y) => naOrdemDaArvore(x.siglas, y.siglas))
    .map((r) => ({ id: r.id, sigla: r.sigla, nome: r.nome, deCima: r.de_cima, endereco: linhasDoEndereco(r), latitude: Number(r.latitude), longitude: Number(r.longitude) }));
  const g = (
    await c.query<{ id: string; sigla: string; ids: string[] }>(
      `with dela as (select u.id, u.mae_id, exists (select 1 from unidade f where f.mae_id = u.id and (f.ate is null or f.ate >= $2::date)) as tem_de_baixo from unidade u where u.id = $1),
            grupo as (select g.id, g.sigla, g.caminho from dela join unidade g on g.id = case when dela.tem_de_baixo or dela.mae_id is null then dela.id else dela.mae_id end)
       select grupo.id, grupo.sigla, array(select d.id from unidade d where d.caminho <@ grupo.caminho and (d.ate is null or d.ate >= $2::date)) as ids from grupo`,
      [unidadeId, hoje],
    )
  ).rows[0];
  return { unidades, grupamento: g ? { id: g.id, sigla: g.sigla, ids: g.ids } : null };
}
