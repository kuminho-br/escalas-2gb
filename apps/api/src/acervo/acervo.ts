// O acervo das Instruções (6.245.1): as pastas (árvore que desce), os materiais (só link), a busca e as regras de quem altera o quê. A leitura de uma pasta traz só os filhos diretos (ponto 18).
import { MSG_PASTA_CHEIA, type AchadoNoAcervo, type InstrucaoDoMaterial, type BaralhoNoAcervo, type ConteudoDaPasta, type MaterialNoAcervo, type MudarMaterial, type NovoMaterial, type PastaNoAcervo, type QuemCriou, type TagDoAcervo } from 'contratos';
import { normalizar } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { NOME_DA_CONTA } from '../notas/notas.ts';
import { gravarMissao } from '../missoes/gravar.ts';
import { ADAPTACAO_QUE_VALE, ADAPTADA_AQUI, BARALHO_VISIVEL, ESPALHADA_AQUI, ESPALHADA_POR, MATERIAL_VISIVEL, MATERIAIS_ESPALHADOS, NOME_QUE_VALE, PASTA_VISIVEL, TRAVADA_AQUI, TRAVADA_POR } from './regras.ts';
import { DE_BAIXO_SQL, podeMontarAcervo, VE_SQL } from './visao.ts';

const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' });

type LinhaDaPasta = {
  id: string; nome: string; nome_da_dona: string; adaptada_por: string | null; adaptada_aqui: boolean; pasta_pai_id: string | null; dona: string; dona_id: string; de_baixo: boolean; pessoa: string | null;
  espalhada_por: string | null; espalhada_aqui_id: string | null; travada_por: string | null; travada_aqui: boolean; visivel_sem_montar: boolean;
};
/** As pastas que a unidade `l` ($1) vê, com o nome que vale para ela e o que o adaptar, o travar e o espalhar dizem de cada uma. */
const PASTAS = (montar: boolean, filtro: string) =>
  `select pa.id, ${NOME_QUE_VALE('pa')} as nome, pa.nome as nome_da_dona, ${ADAPTACAO_QUE_VALE('pa', 'ua.sigla')} as adaptada_por, ${ADAPTADA_AQUI('pa')} as adaptada_aqui, pa.pasta_pai_id, d.sigla as dona, d.id as dona_id,
          ${DE_BAIXO_SQL('d', 'l')} as de_baixo, ${NOME_DA_CONTA('pa.criado_por')} as pessoa, ${ESPALHADA_POR('pa')} as espalhada_por, ${ESPALHADA_AQUI('pa')} as espalhada_aqui_id,
          ${TRAVADA_POR('pa')} as travada_por, ${TRAVADA_AQUI('pa')} as travada_aqui, ${PASTA_VISIVEL('pa', 'd', false)} as visivel_sem_montar
     from acervo_pasta pa join unidade d on d.id = pa.unidade_id, unidade l
    where l.id = $1 and ${PASTA_VISIVEL('pa', 'd', montar)} and ${filtro}`;

/** Um memo de "pode montar na unidade dona?", por unidade (cada uma é uma consulta). */
function podeMudarEm(c: Consulta, usuarioId: string, hoje: string): (donaId: string) => Promise<boolean> {
  const memo = new Map<string, Promise<boolean>>();
  return (donaId) => {
    if (!memo.has(donaId)) memo.set(donaId, podeMontarAcervo(c, usuarioId, donaId, hoje));
    return memo.get(donaId)!;
  };
}

type LinhaDoMaterial = {
  id: string; titulo: string; link: string; descricao: string | null; tags: TagDoAcervo[]; dona: string; dona_id: string; de_baixo: boolean; pessoa: string | null; pasta_id: string;
  espalhado_por: string | null; espalhado_aqui_id: string | null;
};
type MaterialSolto = LinhaDoMaterial;
/** Os materiais que a unidade `l` ($1) vê, com quem criou e o que o espalhar diz de cada um. */
const MATERIAIS = (montar: boolean) =>
  `select ma.id, ma.titulo, ma.link, ma.descricao, ma.tags, ma.pasta_id, d.sigla as dona, d.id as dona_id, ${DE_BAIXO_SQL('d', 'l')} as de_baixo, ${NOME_DA_CONTA('ma.criado_por')} as pessoa,
          (select ue.sigla from acervo_espalhado ae join unidade ue on ue.id = ae.unidade_id where ae.material_id = ma.id and ue.caminho @> l.caminho order by nlevel(ue.caminho) desc limit 1) as espalhado_por,
          (select ae.id from acervo_espalhado ae where ae.material_id = ma.id and ae.unidade_id = l.id) as espalhado_aqui_id
     from acervo_material ma join unidade d on d.id = ma.unidade_id, unidade l
    where l.id = $1 and ${MATERIAL_VISIVEL('ma', 'd', montar)}`;
const paraMaterial = async (m: LinhaDoMaterial, quem: (p: string | null, u: string) => QuemCriou, pode: (donaId: string) => Promise<boolean>): Promise<MaterialNoAcervo> => ({
  id: m.id, titulo: m.titulo, link: m.link, descricao: m.descricao, tags: m.tags, quemCriou: quem(m.pessoa, m.dona), deBaixo: m.de_baixo, espalhadoPor: m.espalhado_por, espalhadoAquiId: m.espalhado_aqui_id, podeMudar: await pode(m.dona_id),
});
/** Os materiais espalhados um a um para a unidade (ou por ela): na raiz entram os que ela não vê pela pasta. */
const materiaisSoltos = async (c: Consulta, unidadeId: string, montar: boolean): Promise<MaterialSolto[]> =>
  (await c.query<LinhaDoMaterial>(`${MATERIAIS(montar)} and ma.id in ${MATERIAIS_ESPALHADOS} order by ma.ordem, ma.criado_em, ma.id`, [unidadeId])).rows;

/**
 * O conteúdo da pasta, como a unidade `unidadeId` o vê (sem `pastaId`, as pastas raiz). `null` quando a pasta não é visível para ela: de outro ramo ou de baixo para quem não monta; a rota responde 404,
 * e não 403, para o id direto na URL não dizer que a pasta existe.
 */
export async function conteudoDaPasta(c: Consulta, usuarioId: string, unidadeId: string, pastaId: string | null, hoje: string): Promise<ConteudoDaPasta | null> {
  const montar = await podeMontarAcervo(c, usuarioId, unidadeId, hoje);
  const pode = podeMudarEm(c, usuarioId, hoje);
  const quem = (pessoa: string | null, unidade: string): QuemCriou => ({ pessoa, unidade });
  const paraPasta = async (r: LinhaDaPasta): Promise<PastaNoAcervo> => ({
    id: r.id, nome: r.nome, nomeOriginal: r.adaptada_por ? r.nome_da_dona : null, adaptadoPor: r.adaptada_por, adaptadaAqui: r.adaptada_por !== null && r.adaptada_aqui, dona: r.dona, quemCriou: quem(r.pessoa, r.dona), deBaixo: r.de_baixo,
    espalhadaPor: r.espalhada_por, espalhadaAquiId: r.espalhada_aqui_id, podeMudar: await pode(r.dona_id), travada: r.travada_por !== null, travadaPor: r.travada_por, travadaAqui: r.travada_aqui,
    podeAdaptar: montar && r.travada_por === null && r.dona_id !== unidadeId && r.visivel_sem_montar,
  });
  let pasta: PastaNoAcervo | null = null;
  const caminho: { id: string; nome: string }[] = [];
  if (pastaId) {
    const propria = (await c.query<LinhaDaPasta>(PASTAS(montar, 'pa.id = $2'), [unidadeId, pastaId])).rows[0];
    if (!propria) return null;
    pasta = await paraPasta(propria);
    // a pasta e as de cima, da raiz até ela: só as que a unidade vê (a pasta espalhada pode ter o pai fora da vista dela, e o caminho começa nela)
    const cadeia = (
      await c.query<{ id: string }>(
        `with recursive acima as (
           select id, pasta_pai_id, 0 as n from acervo_pasta where id = $1
           union all select p.id, p.pasta_pai_id, a.n + 1 from acervo_pasta p join acima a on p.id = a.pasta_pai_id
         ) select id from acima order by n`,
        [pastaId],
      )
    ).rows.map((r) => r.id);
    const vistas = new Map((await c.query<LinhaDaPasta>(PASTAS(montar, 'pa.id = any($2::uuid[])'), [unidadeId, cadeia])).rows.map((r) => [r.id, r.nome]));
    for (const id of cadeia) {
      if (!vistas.has(id)) break;
      caminho.unshift({ id, nome: vistas.get(id)! });
    }
  }
  let filhas: LinhaDaPasta[];
  let soltos: MaterialSolto[] = [];
  if (pastaId) filhas = (await c.query<LinhaDaPasta>(PASTAS(montar, 'pa.pasta_pai_id = $2'), [unidadeId, pastaId])).rows;
  else {
    // a raiz: as pastas sem pai e as que a unidade vê sem ver o pai (a espalhada); e os materiais espalhados um a um cuja pasta ela não vê
    const todas = (await c.query<LinhaDaPasta>(PASTAS(montar, 'true'), [unidadeId])).rows;
    const vistos = new Set(todas.map((r) => r.id));
    filhas = todas.filter((r) => r.pasta_pai_id === null || !vistos.has(r.pasta_pai_id));
    soltos = (await materiaisSoltos(c, unidadeId, montar)).filter((m) => !vistos.has(m.pasta_id));
  }
  const pastas = (await Promise.all(filhas.map(paraPasta))).sort(porNome);
  let materiais: MaterialNoAcervo[] = [];
  let baralhos: BaralhoNoAcervo[] = [];
  if (pastaId) {
    const ms = (await c.query<LinhaDoMaterial>(`${MATERIAIS(montar)} and ma.pasta_id = $2 order by ma.ordem, ma.criado_em, ma.id`, [unidadeId, pastaId])).rows;
    materiais = await Promise.all(ms.map((m) => paraMaterial(m, quem, pode)));
    const bs = (
      await c.query<{ id: string; nome: string; dona: string; dona_id: string; pessoa: string | null }>(
        `select b.id, b.nome, d.sigla as dona, d.id as dona_id, ${NOME_DA_CONTA('b.criado_por')} as pessoa
           from quiz_baralho b join unidade d on d.id = b.unidade_id, unidade l
          where l.id = $1 and b.pasta_id = $2 and ${BARALHO_VISIVEL('b', 'd', montar)}`,
        [unidadeId, pastaId],
      )
    ).rows;
    baralhos = (await Promise.all(bs.map(async (b): Promise<BaralhoNoAcervo> => ({ id: b.id, nome: b.nome, quemCriou: quem(b.pessoa, b.dona), podeMudar: await pode(b.dona_id) })))).sort(porNome);
  }
  if (!pastaId) materiais = await Promise.all(soltos.map((m) => paraMaterial(m, quem, pode)));
  return { pasta, caminho, pastas, materiais, baralhos, podeMontar: montar };
}

/** Os caminhos ("Pasta › Subpasta") das pastas que a unidade vê, pelo id da pasta. */
export async function caminhosDasPastas(c: Consulta, unidadeId: string, montar: boolean): Promise<(pastaId: string | null) => string> {
  const pastas = (await c.query<{ id: string; nome: string; pasta_pai_id: string | null }>(`select p.id, ${NOME_QUE_VALE('p')} as nome, p.pasta_pai_id from acervo_pasta p join unidade d on d.id = p.unidade_id, unidade l where l.id = $1 and ${PASTA_VISIVEL('p', 'd', montar)}`, [unidadeId])).rows;
  const porId = new Map(pastas.map((p) => [p.id, p]));
  return (pastaId) => {
    const nomes: string[] = [];
    for (let p = pastaId ? porId.get(pastaId) : undefined; p; p = p.pasta_pai_id ? porId.get(p.pasta_pai_id) : undefined) nomes.unshift(p.nome);
    return nomes.join(' › ');
  };
}

/** A busca em tudo que a unidade vê: pelo nome (sem caixa e sem acento) e, nos materiais, pela tag. No máximo 50. */
export async function buscarNoAcervo(c: Consulta, usuarioId: string, unidadeId: string, q: string, tag: TagDoAcervo | null, hoje: string): Promise<AchadoNoAcervo[]> {
  const montar = await podeMontarAcervo(c, usuarioId, unidadeId, hoje);
  const pastas = (await c.query<{ id: string; nome: string; pasta_pai_id: string | null; de_baixo: boolean }>(`select p.id, ${NOME_QUE_VALE('p')} as nome, p.pasta_pai_id, ${DE_BAIXO_SQL('d', 'l')} as de_baixo from acervo_pasta p join unidade d on d.id = p.unidade_id, unidade l where l.id = $1 and ${PASTA_VISIVEL('p', 'd', montar)}`, [unidadeId])).rows;
  const porId = new Map(pastas.map((p) => [p.id, p]));
  const caminhoDe = (pastaId: string | null): string => {
    const nomes: string[] = [];
    for (let p = pastaId ? porId.get(pastaId) : undefined; p; p = p.pasta_pai_id ? porId.get(p.pasta_pai_id) : undefined) nomes.unshift(p.nome);
    return nomes.join(' › ');
  };
  const procurado = normalizar(q);
  const bate = (...textos: (string | null)[]) => !procurado || textos.some((t) => t !== null && normalizar(t).includes(procurado));
  const achados: AchadoNoAcervo[] = [];
  if (!tag) for (const p of pastas) if (bate(p.nome)) achados.push({ tipo: 'pasta', id: p.id, nome: p.nome, pastaId: p.id, caminho: caminhoDe(p.pasta_pai_id), deBaixo: p.de_baixo });
  const materiais = (
    await c.query<{ id: string; titulo: string; descricao: string | null; tags: string[]; pasta_id: string; de_baixo: boolean }>(
      `select m.id, m.titulo, m.descricao, m.tags, m.pasta_id, ${DE_BAIXO_SQL('d', 'l')} as de_baixo from acervo_material m join unidade d on d.id = m.unidade_id, unidade l where l.id = $1 and ${MATERIAL_VISIVEL('m', 'd', montar)}`,
      [unidadeId],
    )
  ).rows;
  for (const m of materiais) if ((!tag || m.tags.includes(tag)) && bate(m.titulo, m.descricao)) achados.push({ tipo: 'material', id: m.id, nome: m.titulo, pastaId: m.pasta_id, caminho: caminhoDe(m.pasta_id), deBaixo: m.de_baixo });
  if (!tag) {
    const baralhos = (await c.query<{ id: string; nome: string; pasta_id: string; de_baixo: boolean }>(`select b.id, b.nome, b.pasta_id, ${DE_BAIXO_SQL('d', 'l')} as de_baixo from quiz_baralho b join unidade d on d.id = b.unidade_id, unidade l where l.id = $1 and ${BARALHO_VISIVEL('b', 'd', montar)}`, [unidadeId])).rows;
    for (const b of baralhos) if (bate(b.nome)) achados.push({ tipo: 'baralho', id: b.id, nome: b.nome, pastaId: b.pasta_id, caminho: caminhoDe(b.pasta_id), deBaixo: b.de_baixo });
  }
  const ordemDoTipo = { pasta: 0, material: 1, baralho: 2 };
  return achados.sort((a, b) => ordemDoTipo[a.tipo] - ordemDoTipo[b.tipo] || porNome(a, b)).slice(0, 50);
}

export type PastaLida = { id: string; nome: string; paiId: string | null; unidadeId: string };
export async function lerPasta(c: Consulta, id: string): Promise<PastaLida | null> {
  const r = (await c.query<{ id: string; nome: string; pasta_pai_id: string | null; unidade_id: string }>('select id, nome, pasta_pai_id, unidade_id from acervo_pasta where id = $1', [id])).rows[0];
  return r ? { id: r.id, nome: r.nome, paiId: r.pasta_pai_id, unidadeId: r.unidade_id } : null;
}

export type MaterialLido = { id: string; titulo: string; pastaId: string; unidadeId: string };
export async function lerMaterial(c: Consulta, id: string): Promise<MaterialLido | null> {
  const r = (await c.query<{ id: string; titulo: string; pasta_id: string; unidade_id: string }>('select id, titulo, pasta_id, unidade_id from acervo_material where id = $1', [id])).rows[0];
  return r ? { id: r.id, titulo: r.titulo, pastaId: r.pasta_id, unidadeId: r.unidade_id } : null;
}

/** A pasta é de `unidadeId` ou de uma unidade acima dela (a que ela vê sem montar)? É onde se cria dentro. */
export async function pastaDeCimaVisivel(c: Consulta, unidadeId: string, pastaId: string): Promise<boolean> {
  return (await c.query(`select 1 from acervo_pasta p join unidade d on d.id = p.unidade_id, unidade l where p.id = $2 and l.id = $1 and ${VE_SQL('d', 'l')}`, [unidadeId, pastaId])).rows.length > 0;
}

/** O material é visível para a unidade (de cima ou dela), sem contar o "de baixo". É o que a instrução pode apontar. */
export async function materialVisivelPara(c: Consulta, unidadeId: string, materialId: string): Promise<{ id: string; titulo: string } | null> {
  return (await c.query<{ id: string; titulo: string }>(`select m.id, m.titulo from acervo_material m join unidade d on d.id = m.unidade_id, unidade l where m.id = $2 and l.id = $1 and ${MATERIAL_VISIVEL('m', 'd', false)}`, [unidadeId, materialId])).rows[0] ?? null;
}

export async function criarPasta(tx: Consulta, unidadeId: string, usuarioId: string, nome: string, paiId: string | null): Promise<string> {
  return (await tx.query<{ id: string }>('insert into acervo_pasta (unidade_id, pasta_pai_id, nome, criado_por) values ($1, $2, $3, $4) returning id', [unidadeId, paiId, nome, usuarioId])).rows[0]!.id;
}

/** Apagar a pasta: só a vazia. Nada some em cascata. */
export async function apagarPasta(tx: Consulta, id: string): Promise<void> {
  const cheia = (
    await tx.query(
      'select 1 from acervo_pasta where pasta_pai_id = $1 union all select 1 from acervo_material where pasta_id = $1 union all select 1 from quiz_baralho where pasta_id = $1 limit 1',
      [id],
    )
  ).rows.length > 0;
  if (cheia) throw new Recusa(MSG_PASTA_CHEIA);
  await tx.query('delete from acervo_pasta where id = $1', [id]);
}

/** As instruções em andamento ou futuras (que ainda não acabaram) que usam o material: o que se mostra antes de apagá-lo. */
export async function instrucoesQueUsam(c: Consulta, materialId: string, hoje: string): Promise<InstrucaoDoMaterial[]> {
  const { rows } = await c.query<{ id: string; titulo: string; inicio: string; fim: string; sigla: string }>(
    `select i.id, i.titulo, to_char(i.inicio, 'YYYY-MM-DD') as inicio, to_char(i.fim, 'YYYY-MM-DD') as fim, u.sigla
       from instrucao_material im join instrucao i on i.id = im.instrucao_id join unidade u on u.id = i.unidade_id
      where im.acervo_material_id = $1 and i.fim >= $2::date order by i.inicio, i.titulo, i.id`,
    [materialId, hoje],
  );
  return rows.map((r) => ({ id: r.id, titulo: r.titulo, inicio: r.inicio, fim: r.fim, unidade: r.sigla }));
}

export async function criarMaterial(tx: Consulta, unidadeId: string, usuarioId: string, d: NovoMaterial): Promise<string> {
  return (
    await tx.query<{ id: string }>(
      `insert into acervo_material (pasta_id, unidade_id, titulo, link, descricao, tags, ordem, criado_por)
       values ($1, $2, $3, $4, $5, $6, (select coalesce(max(ordem), 0) + 1 from acervo_material where pasta_id = $1), $7) returning id`,
      [d.pastaId, unidadeId, d.titulo, d.link, d.descricao, d.tags, usuarioId],
    )
  ).rows[0]!.id;
}

export async function mudarMaterial(tx: Consulta, id: string, d: MudarMaterial): Promise<void> {
  const colunas = { titulo: d.titulo, link: d.link, descricao: d.descricao, tags: d.tags };
  const campos = Object.entries(colunas).filter(([, v]) => v !== undefined);
  await tx.query(`update acervo_material set ${campos.map(([k], i) => `${k} = $${i + 2}`).join(', ')} where id = $1`, [id, ...campos.map(([, v]) => v)]);
  // a instrução guarda o último título: se o material for apagado depois, é o que ela mostra
  if (d.titulo !== undefined) await tx.query('update instrucao_material set titulo = $2 where acervo_material_id = $1', [id, d.titulo]);
}

/** A ordem que a dona escolheu: o material do `ids` na posição dele; os que não vieram ficam depois, na ordem de antes. */
export async function ordenarMateriais(tx: Consulta, pastaId: string, ids: string[]): Promise<void> {
  const naPasta = (await tx.query<{ id: string }>('select id from acervo_material where pasta_id = $1 order by ordem, criado_em, id', [pastaId])).rows.map((r) => r.id);
  if (ids.some((id) => !naPasta.includes(id))) throw new Recusa('Esse material não é desta pasta.');
  const ordem = [...ids, ...naPasta.filter((id) => !ids.includes(id))];
  for (const [i, id] of ordem.entries()) await tx.query('update acervo_material set ordem = $2 where id = $1 and ordem is distinct from $2', [id, i + 1]);
}
