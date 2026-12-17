// Adaptar o nome, travar a adaptação e espalhar no acervo (6.245.2). Espalhar não copia e não muda a dona: a unidade de cima só replica o que um filho criou, para as unidades dela o verem. Adaptar é outro
// instituto, independente do espalhar: a de cima dá outro nome à pasta (que é de cima ou que ela espalhou), e o nome vale para ela e para as de baixo, até uma de cima travar.
import { MSG_ADAPTACAO_TRAVADA, MSG_PASTA_DA_UNIDADE, MSG_SO_DE_BAIXO } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { gravarMissao } from '../missoes/gravar.ts';
import { NOME_QUE_VALE, PASTA_VISIVEL, TRAVADA_POR } from './regras.ts';

/** A recusa que a rota devolve com o status dela (403 quando a regra recusa; 404 quando a unidade não vê o que pediu). */
export class RecusaDoAcervo extends Recusa {
  constructor(mensagem: string, readonly status: 403 | 404) {
    super(mensagem);
  }
}

type DaPasta = { dona_id: string; visivel: boolean; travada: boolean; nome_de_cima: string };

/** O que a unidade `unidadeId` vê da pasta para adaptar: a dona, se ela a vê sem montar (de cima ou espalhada), se a adaptação está travada para ela e o nome que viria de cima. */
async function lerParaAdaptar(c: Consulta, unidadeId: string, pastaId: string): Promise<DaPasta | null> {
  return (
    (await c.query<DaPasta>(
      `select pa.unidade_id as dona_id, ${PASTA_VISIVEL('pa', 'd', false)} as visivel, ${TRAVADA_POR('pa')} is not null as travada, ${NOME_QUE_VALE('pa', true)} as nome_de_cima
         from acervo_pasta pa join unidade d on d.id = pa.unidade_id, unidade l where pa.id = $2 and l.id = $1`,
      [unidadeId, pastaId],
    )).rows[0] ?? null
  );
}

/**
 * Dar outro nome à pasta, para a unidade e as de baixo. Só em pasta que a unidade vê e que não é dela (a dona renomeia); com a adaptação travada por uma de cima, recusa. Mandar o nome que já vale
 * de cima apaga a adaptação da unidade (nada guardado à toa).
 */
export async function adaptarNome(tx: Consulta, unidadeId: string, usuarioId: string, pastaId: string, nome: string): Promise<void> {
  const p = await lerParaAdaptar(tx, unidadeId, pastaId);
  if (!p || !p.visivel) throw new RecusaDoAcervo('Pasta não encontrada.', 404);
  if (p.dona_id === unidadeId) throw new RecusaDoAcervo(MSG_PASTA_DA_UNIDADE, 403);
  if (p.travada) throw new RecusaDoAcervo(MSG_ADAPTACAO_TRAVADA, 403);
  if (nome === p.nome_de_cima) {
    await tx.query('delete from acervo_nome_adaptado where pasta_id = $1 and unidade_id = $2', [pastaId, unidadeId]);
    return;
  }
  await tx.query(
    `insert into acervo_nome_adaptado (pasta_id, unidade_id, nome, adaptado_por) values ($1, $2, $3, $4)
     on conflict (pasta_id, unidade_id) do update set nome = excluded.nome, adaptado_por = excluded.adaptado_por, adaptado_em = now()`,
    [pastaId, unidadeId, nome, usuarioId],
  );
}

/** Voltar ao nome de cima: tira a adaptação da unidade (sem erro se não havia). */
export async function tirarAdaptacao(tx: Consulta, unidadeId: string, pastaId: string): Promise<void> {
  // sob a trava de uma de cima a adaptação fica guardada: não se desfaz às cegas (ao destravar ela volta)
  const p = await lerParaAdaptar(tx, unidadeId, pastaId);
  if (p?.travada) throw new RecusaDoAcervo(MSG_ADAPTACAO_TRAVADA, 403);
  await tx.query('delete from acervo_nome_adaptado where pasta_id = $1 and unidade_id = $2', [pastaId, unidadeId]);
}

/** A pasta é visível para a unidade (de cima, dela ou espalhada)? É o que se pede para travar. */
export async function pastaVisivelSemMontar(c: Consulta, unidadeId: string, pastaId: string): Promise<boolean> {
  return (await c.query(`select 1 from acervo_pasta pa join unidade d on d.id = pa.unidade_id, unidade l where pa.id = $2 and l.id = $1 and ${PASTA_VISIVEL('pa', 'd', false)}`, [unidadeId, pastaId])).rows.length > 0;
}

/** Travar a adaptação: a adaptação das unidades abaixo desta deixa de valer (fica guardada) na pasta e nas de dentro. Travar de novo não muda nada. */
export async function travarAdaptacao(tx: Consulta, unidadeId: string, usuarioId: string, pastaId: string): Promise<void> {
  await tx.query('insert into acervo_trava (pasta_id, unidade_id, travado_por) values ($1, $2, $3) on conflict (pasta_id, unidade_id) do nothing', [pastaId, unidadeId, usuarioId]);
}

export async function destravarAdaptacao(tx: Consulta, unidadeId: string, pastaId: string): Promise<void> {
  await tx.query('delete from acervo_trava where pasta_id = $1 and unidade_id = $2', [pastaId, unidadeId]);
}

/**
 * Espalhar uma pasta ou um material que é de uma unidade abaixo de `unidadeId` (ponto 8): as unidades dela passam a vê-lo. A dona continua a de baixo. Devolve o id do registro e se ele já existia.
 * Não se espalha o que é de cima, o que é da própria unidade nem o de outro ramo (que ela nem vê: 404).
 */
export async function espalhar(tx: Consulta, unidadeId: string, usuarioId: string, alvo: { pastaId: string } | { materialId: string }): Promise<{ id: string; jaExistia: boolean }> {
  const tabela = 'pastaId' in alvo ? 'acervo_pasta' : 'acervo_material';
  const id = 'pastaId' in alvo ? alvo.pastaId : alvo.materialId;
  const donaDeBaixo = (
    await tx.query<{ de_baixo: boolean }>(
      `select (l.caminho @> d.caminho and l.id <> d.id) as de_baixo from ${tabela} x join unidade d on d.id = x.unidade_id, unidade l where x.id = $2 and l.id = $1`,
      [unidadeId, id],
    )
  ).rows[0];
  if (!donaDeBaixo) throw new RecusaDoAcervo('pastaId' in alvo ? 'Pasta não encontrada.' : 'Material não encontrado.', 404);
  // de outro ramo: nem existe para a unidade; de cima ou dela: existe, mas não se espalha
  const visivel = (
    await tx.query(
      'pastaId' in alvo
        ? `select 1 from acervo_pasta pa join unidade d on d.id = pa.unidade_id, unidade l where pa.id = $2 and l.id = $1 and ${PASTA_VISIVEL('pa', 'd', true)}`
        : `select 1 from acervo_material pa join unidade d on d.id = pa.unidade_id, unidade l where pa.id = $2 and l.id = $1 and (l.caminho @> d.caminho or d.caminho @> l.caminho)`,
      [unidadeId, id],
    )
  ).rows.length;
  if (!visivel) throw new RecusaDoAcervo('pastaId' in alvo ? 'Pasta não encontrada.' : 'Material não encontrado.', 404);
  if (!donaDeBaixo.de_baixo) throw new RecusaDoAcervo(MSG_SO_DE_BAIXO, 403);
  const coluna = 'pastaId' in alvo ? 'pasta_id' : 'material_id';
  const ja = (await tx.query<{ id: string }>(`select id from acervo_espalhado where ${coluna} = $1 and unidade_id = $2`, [id, unidadeId])).rows[0];
  if (ja) return { id: ja.id, jaExistia: true };
  const novo = (await tx.query<{ id: string }>(`insert into acervo_espalhado (${coluna}, unidade_id, espalhado_por) values ($1, $2, $3) returning id`, [id, unidadeId, usuarioId])).rows[0]!;
  return { id: novo.id, jaExistia: false };
}

export async function lerEspalhado(c: Consulta, id: string): Promise<{ id: string; unidadeId: string } | null> {
  const r = (await c.query<{ id: string; unidade_id: string }>('select id, unidade_id from acervo_espalhado where id = $1', [id])).rows[0];
  return r ? { id: r.id, unidadeId: r.unidade_id } : null;
}

export async function deixarDeEspalhar(tx: Consulta, id: string): Promise<void> {
  await tx.query('delete from acervo_espalhado where id = $1', [id]);
}

/**
 * Apagar o que foi espalhado: cada pessoa que espalhou ganha uma Missão de aviso, para ela mesma (e em nome dela: a lista de Missões a mostra mesmo que quem apagou não tenha militar), sem prazo (ponto 14; provisório: o aviso é uma Missão). Na transação de quem apaga, antes de
 * apagar (o registro de espalhar some junto com a pasta ou o material).
 */
export async function avisarQuemEspalhou(tx: Consulta, alvo: { pastaId: string } | { materialId: string }): Promise<void> {
  const eh = 'pastaId' in alvo;
  const id = eh ? alvo.pastaId : alvo.materialId;
  const dado = (
    await tx.query<{ nome: string; sigla: string }>(
      eh
        ? 'select x.nome as nome, d.sigla from acervo_pasta x join unidade d on d.id = x.unidade_id where x.id = $1'
        : 'select x.titulo as nome, d.sigla from acervo_material x join unidade d on d.id = x.unidade_id where x.id = $1',
      [id],
    )
  ).rows[0];
  if (!dado) return;
  const quem = (
    await tx.query<{ militar_id: string; unidade_id: string; usuario_id: string }>(
      `select distinct u.militar_id, ae.unidade_id, u.id as usuario_id from acervo_espalhado ae join usuario u on u.id = ae.espalhado_por
        where ${eh ? 'ae.pasta_id' : 'ae.material_id'} = $1 and u.militar_id is not null`,
      [id],
    )
  ).rows;
  const texto = `${eh ? 'A pasta' : 'O material'} "${dado.nome}" que você espalhou foi apagad${eh ? 'a' : 'o'} pela ${dado.sigla}.`;
  for (const q of quem) {
    await gravarMissao(tx, {
      unidadeId: q.unidade_id, autorId: q.usuario_id, texto, prazo: null, modo: 'cada_um', destino: { tipo: 'lista', militarIds: [q.militar_id] }, militares: [q.militar_id], criadaEm: new Date(),
    });
  }
}
