// O endereço da unidade (6.87): campos separados na tabela `unidade`. Sem endereço próprio (sem cidade), vale o da unidade de cima mais próxima que tenha cidade.
import type { Endereco, PosicaoNoMapa } from 'contratos';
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
