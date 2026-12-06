// A participação, a apuração e o voto de cada um (6.122).
import type { Acompanhamento, EnqueteNaLista, Escolha, MinhaEnquete, Participacao } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { ordemDaArvore } from '../grade/grade.ts';
import { categoriasDa, enqueteDaPessoa, gruposDas, militarDaConta, pessoas, situacaoDaConta, todasAsEnquetes, votantes, type LinhaDaEnquete } from './quem.ts';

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

type Voto = { votanteId: string; categoriaId: string; votadoId: string; votadoEm: string; ordem: number };

async function votosDa(c: Consulta, enqueteId: string): Promise<Voto[]> {
  const { rows } = await c.query<{ votante_id: string; categoria_id: string; votado_id: string; votado_em: Date; ordem: string }>(
    'select v.votante_id, v.categoria_id, v.votado_id, v.votado_em, v.ordem from enquete_voto v join enquete_categoria k on k.id = v.categoria_id where v.enquete_id = $1 order by v.ordem, k.ordem',
    [enqueteId],
  );
  return rows.map((x) => ({ votanteId: x.votante_id, categoriaId: x.categoria_id, votadoId: x.votado_id, votadoEm: new Date(x.votado_em).toISOString(), ordem: Number(x.ordem) }));
}

/** O grupo de quem votou e ficou sem lotação nenhuma (o rastreio foi apagado depois do voto): por último. */
const SEM_LOTACAO = { nome: 'Sem lotação', trilha: [] as string[] };

/** A unidade de quem votou e hoje não é mais votante: a do último rastreio começado até o dia do voto (o grupo em que a pessoa votou); se uma correção tirou esse período, a do que restar. */
async function unidadeNoVoto(c: Consulta, enqueteId: string, militarIds: string[]): Promise<Map<string, string>> {
  if (!militarIds.length) return new Map();
  const { rows } = await c.query<{ votante_id: string; unidade_id: string }>(
    `select distinct on (v.votante_id) v.votante_id, r.unidade_id from enquete_voto v
       join rastreio r on r.militar_id = v.votante_id
      where v.enquete_id = $1 and v.votante_id = any($2::uuid[])
      order by v.votante_id, (r.desde <= (v.votado_em at time zone 'America/Recife')::date) desc, r.desde desc`,
    [enqueteId, militarIds],
  );
  return new Map(rows.map((x) => [x.votante_id, x.unidade_id]));
}

/**
 * O acompanhamento dos oficiais: a participação (geral e por grupo), o ranking de cada categoria (votos, e o nome no empate), quem falta com a situação da conta, os votos nominais do mais novo ao
 * mais velho e, se este oficial já marcou o visto, o mesmo estado até aquele voto (`antes`).
 */
export async function acompanhamento(c: Consulta, enquete: LinhaDaEnquete, usuarioId: string, hoje: string): Promise<Acompanhamento> {
  const categorias = await categoriasDa(c, enquete.id);
  const deHoje = await votantes(c, enquete, hoje);
  const votos = await votosDa(c, enquete.id);
  const unidadeDe = new Map(deHoje.map((v) => [v.militarId, v.unidadeId]));
  const sairam = [...new Set(votos.map((v) => v.votanteId))].filter((id) => !unidadeDe.has(id));
  for (const [militarId, unidadeId] of await unidadeNoVoto(c, enquete.id, sairam)) unidadeDe.set(militarId, unidadeId);
  const grupos = await gruposDas(c, [...unidadeDe.values()], hoje);
  const grupoDo = (militarId: string) => grupos.get(unidadeDe.get(militarId) ?? '') ?? SEM_LOTACAO;
  const quem = await pessoas(c, [...unidadeDe.keys(), ...sairam, ...votos.map((v) => v.votadoId)], hoje);
  const porNome = (a: string, b: string) => quem.get(a)!.nomeGuerra.localeCompare(quem.get(b)!.nomeGuerra, 'pt') || quem.get(a)!.lotacao.localeCompare(quem.get(b)!.lotacao, 'pt');

  /** A participação, os grupos e o ranking com os votos dados (os de agora, ou os até a marca do visto). */
  function estado(dados: Voto[]) {
    const votaram = new Set(dados.map((v) => v.votanteId));
    const membros = new Set([...deHoje.map((v) => v.militarId), ...votaram]);
    const contagem = new Map<string, { nome: string; trilha: string[]; votaram: number; total: number }>();
    for (const m of membros) {
      const g = grupoDo(m);
      const linha = contagem.get(g.nome) ?? { nome: g.nome, trilha: g.trilha, votaram: 0, total: 0 };
      linha.total++;
      if (votaram.has(m)) linha.votaram++;
      contagem.set(g.nome, linha);
    }
    const apuracao = categorias.map((k) => {
      const por = new Map<string, number>();
      for (const v of dados) if (v.categoriaId === k.id) por.set(v.votadoId, (por.get(v.votadoId) ?? 0) + 1);
      return { categoriaId: k.id, ranking: [...por].sort((a, b) => b[1] - a[1] || porNome(a[0], b[0])).map(([id, n]) => ({ votado: quem.get(id)!, votos: n })) };
    });
    return {
      participacao: { votaram: votaram.size, total: membros.size },
      grupos: [...contagem.values()].sort((a, b) => Number(!a.trilha.length) - Number(!b.trilha.length) || ordemDaArvore(a.trilha, b.trilha)).map((g) => ({ nome: g.nome, votaram: g.votaram, total: g.total })),
      apuracao,
    };
  }

  const agora = estado(votos);
  const jaVotou = new Set(votos.map((v) => v.votanteId));
  const faltando = deHoje.map((v) => v.militarId).filter((id) => !jaVotou.has(id));
  const contas = await situacaoDaConta(c, faltando);
  const ordemDoGrupo = (id: string) => agora.grupos.findIndex((g) => g.nome === grupoDo(id).nome);
  const faltam = faltando.sort((a, b) => ordemDoGrupo(a) - ordemDoGrupo(b) || porNome(a, b)).map((id) => ({ ...quem.get(id)!, grupo: grupoDo(id).nome, conta: contas.get(id)! }));
  const nominais = [...jaVotou]
    .map((id) => {
      const dele = votos.filter((v) => v.votanteId === id);
      const escolhas = categorias.flatMap((k) => dele.filter((v) => v.categoriaId === k.id).map((v) => ({ categoriaId: k.id, votado: quem.get(v.votadoId)! })));
      return { votante: { ...quem.get(id)!, grupo: grupoDo(id).nome }, escolhas, votadoEm: dele[0]!.votadoEm, ordem: Math.max(...dele.map((v) => v.ordem)) };
    })
    .sort((a, b) => b.ordem - a.ordem);
  const marca = (await c.query<{ ate_ordem: string }>('select ate_ordem from enquete_visto where enquete_id = $1 and usuario_id = $2', [enquete.id, usuarioId])).rows[0];
  const ate = marca ? Number(marca.ate_ordem) : null;
  return {
    ...agora,
    faltam,
    votos: nominais,
    ultimaOrdem: votos.at(-1)?.ordem ?? 0,
    antes: ate === null ? null : { ultimaOrdem: ate, ...estado(votos.filter((v) => v.ordem <= ate)) },
  };
}

/** A marca do visto: o último voto que o oficial viu. Nunca volta, e não passa do último voto da enquete. */
export async function marcarVisto(c: Consulta, enqueteId: string, usuarioId: string, ateOrdem: number): Promise<void> {
  await c.query(
    `insert into enquete_visto (enquete_id, usuario_id, ate_ordem)
       values ($1, $2, least($3::bigint, coalesce((select max(ordem) from enquete_voto where enquete_id = $1), 0)))
     on conflict (enquete_id, usuario_id) do update set ate_ordem = greatest(enquete_visto.ate_ordem, excluded.ate_ordem), visto_em = now()`,
    [enqueteId, usuarioId, ateOrdem],
  );
}

/** A lista do cadastro (ou uma só, pelo id), cada uma com "N de M votaram". */
export async function listaDoCadastro(c: Consulta, hoje: string, id: string | null = null): Promise<EnqueteNaLista[]> {
  const out: EnqueteNaLista[] = [];
  for (const e of await todasAsEnquetes(c, id)) {
    out.push({
      id: e.id,
      titulo: e.titulo,
      unidadeId: e.unidadeId,
      unidadeSigla: e.unidadeSigla,
      abreEm: e.abreEm.toISOString(),
      fechaEm: e.fechaEm.toISOString(),
      deTeste: e.deTeste,
      oficiaisVotam: e.oficiaisVotam,
      categorias: await categoriasDa(c, e.id),
      ...(await participacao(c, e, hoje)),
    });
  }
  return out;
}
