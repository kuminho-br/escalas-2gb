// A participação, a apuração e o voto de cada um (6.122).
import type { Escolha, MinhaEnquete, Participacao } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { categoriasDa, enqueteDaPessoa, militarDaConta, pessoas, votantes, type LinhaDaEnquete } from './quem.ts';

/** "N de M" (decisão leve 5): M são os votantes de hoje mais quem já votou e não é mais votante; N é quem votou. */
export async function participacao(c: Consulta, enquete: LinhaDaEnquete, hoje: string): Promise<Participacao> {
  const deHoje = (await votantes(c, enquete, hoje)).map((v) => v.militarId);
  const votaram = (await c.query<{ votante_id: string }>('select distinct votante_id from enquete_voto where enquete_id = $1', [enquete.id])).rows.map((x) => x.votante_id);
  return { votaram: votaram.length, total: new Set([...deHoje, ...votaram]).size };
}

/** O voto do militar nesta enquete, na ordem das categorias (null se não votou). */
async function votoDe(c: Consulta, enqueteId: string, militarId: string, hoje: string): Promise<{ votadoEm: string; escolhas: Escolha[] } | null> {
  const { rows } = await c.query<{ categoria_id: string; votado_id: string; votado_em: Date }>(
    `select v.categoria_id, v.votado_id, v.votado_em from enquete_voto v join enquete_categoria k on k.id = v.categoria_id
      where v.enquete_id = $1 and v.votante_id = $2 order by k.ordem`,
    [enqueteId, militarId],
  );
  if (!rows.length) return null;
  const quem = await pessoas(c, rows.map((x) => x.votado_id), hoje);
  return { votadoEm: new Date(rows[0]!.votado_em).toISOString(), escolhas: rows.map((x) => ({ categoriaId: x.categoria_id, votado: quem.get(x.votado_id)! })) };
}

/** A enquete como a pessoa a vê: o papel, as categorias, a participação e, se votou, o próprio voto. Nunca a apuração. */
export async function minhaEnquete(c: Consulta, usuarioId: string, agora: Date, hoje: string): Promise<MinhaEnquete> {
  const achada = await enqueteDaPessoa(c, usuarioId, agora, hoje);
  if (!achada) return null;
  const { enquete, papel } = achada;
  const eu = (await militarDaConta(c, usuarioId))!;
  const encerrada = agora >= enquete.fechaEm;
  return {
    enquete: { id: enquete.id, titulo: enquete.titulo, abreEm: enquete.abreEm.toISOString(), fechaEm: enquete.fechaEm.toISOString(), aberta: !encerrada, encerrada },
    papel,
    categorias: await categoriasDa(c, enquete.id),
    participacao: await participacao(c, enquete, hoje),
    meuVoto: await votoDe(c, enquete.id, eu.id, hoje),
    sexo: eu.sexo,
  };
}
