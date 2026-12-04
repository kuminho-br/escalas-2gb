// A gravação de uma missão (6.102.4): a missão e a lista de destinatários do dia, que não cresce depois. Usada pelo cadastro pela tela e pelas pendências que o sistema cria (6.107).
import type { Destino, ModoDaMissao } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

export type MissaoNova = { unidadeId: string; autorId: string; texto: string; prazo: string | null; modo: ModoDaMissao; destino: Destino; militares: string[]; criadaEm: Date };

/** Grava na transação de quem chama e devolve o id. */
export async function gravarMissao(tx: Consulta, m: MissaoNova): Promise<string> {
  const destino = m.destino;
  const daUnidade = destino.tipo === 'unidade' || destino.tipo === 'equipe' || destino.tipo === 'nivel';
  const criada = (await tx.query<{ id: string }>(
    `insert into missao (unidade_id, autor_id, texto, prazo, modo, destino, destino_unidade_id, destino_so_a_unidade, destino_equipe_id, destino_papel, criada_em)
     values ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, $10, $11) returning id`,
    [m.unidadeId, m.autorId, m.texto, m.prazo, m.modo, destino.tipo, daUnidade ? destino.unidadeId : null, daUnidade ? destino.soAUnidade : false,
      destino.tipo === 'equipe' ? destino.equipeId : null, destino.tipo === 'nivel' ? destino.papel : null, m.criadaEm],
  )).rows[0]!.id;
  await tx.query('insert into missao_destinatario (missao_id, militar_id, incluido_em) select $1, x, $3 from unnest($2::uuid[]) as x', [criada, m.militares, m.criadaEm]);
  return criada;
}
