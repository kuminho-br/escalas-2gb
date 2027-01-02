// Meta de ativação no banco: a meta padrão (versões por data) e os dias diferentes (lista própria por dia).
import type { DesfazerDesativacao, ItemDaMeta, MetaDoDia, VersaoDaMetaPadrao } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { naArvore } from '../cadastros/heranca.ts';
import { acumular, escalar, JA_ESCALADO_NO_TURNO, Recusa, RecusaDaCota, remover, vagaTemLugar } from '../escala/alocacoes.ts';
import { fraseDoDesfazer } from '../cadastros/cota-do-servico.ts';
import { guarnicaoDaVaga, guarnicaoPadrao } from '../cadastros/guarnicoes-da-unidade.ts';

/** Os dados do "Desfazer" não batem com esta seção (400). */
export class DadosInvalidos extends Error {}

/** Os ids que não são modelos desta seção (a mensagem do campo, ou null se está tudo certo). */
export async function modelosForaDaSecao(c: Consulta, unidadeId: string, ids: string[]): Promise<string | null> {
  if (!ids.length) return null;
  // 6.98.5: os modelos da seção e os de cima
  return (await naArvore(c, 'modelo_guarnicao', unidadeId, ids)).size === new Set(ids).size ? null : 'Use modelos de guarnição desta seção ou das unidades acima dela.';
}

/** Os modelos de uma meta, na ordem. Com `vista` (a meta de um dia, 6.98.6), cada um é o que vale para a unidade no mês do dia; sem ela (o cadastro da meta padrão), os gravados. */
async function itensDaVersao(c: Consulta, tabela: 'meta_padrao_item' | 'meta_dia_item', coluna: 'versao_id' | 'meta_dia_id', pai: string, vista?: { unidadeId: string; data: string }): Promise<ItemDaMeta[]> {
  const { rows } = await c.query<ItemDaMeta>(
    `select g.id as "modeloId", g.nome, i.guarnicao_id as "guarnicaoId", gu.nome as "guarnicaoNome" from ${tabela} i join modelo_guarnicao g on g.id = ${vista ? 'modelo_em_vigor(i.modelo_id, $2, $3::date)' : 'i.modelo_id'}
       join guarnicao gu on gu.id = i.guarnicao_id where i.${coluna} = $1 order by i.ordem`,
    vista ? [pai, vista.unidadeId, vista.data] : [pai],
  );
  return rows;
}

/** Todas as versões da meta padrão, da mais nova para a mais antiga. */
export async function versoesDaMetaPadrao(c: Consulta, unidadeId: string): Promise<VersaoDaMetaPadrao[]> {
  const { rows } = await c.query<{ id: string; desde: string }>(
    "select id, to_char(desde, 'YYYY-MM-DD') as desde from meta_padrao_versao where unidade_id = $1 order by desde desc",
    [unidadeId],
  );
  const versoes: VersaoDaMetaPadrao[] = [];
  for (const v of rows) versoes.push({ desde: v.desde, guarnicoes: await itensDaVersao(c, 'meta_padrao_item', 'versao_id', v.id) });
  return versoes;
}

/** A meta padrão que vale no dia: a versão de maior `desde` até ele, ou vazia. */
export async function metaPadraoDoDia(c: Consulta, unidadeId: string, data: string): Promise<MetaDoDia> {
  const versao = (
    await c.query<{ id: string }>('select id from meta_padrao_versao where unidade_id = $1 and desde <= $2::date order by desde desc limit 1', [unidadeId, data])
  ).rows[0];
  return { data, origem: 'padrao', guarnicoes: versao ? await itensDaVersao(c, 'meta_padrao_item', 'versao_id', versao.id, { unidadeId, data }) : [] };
}

/** A meta que vale no dia: a lista própria do dia, se houver; senão a da meta padrão. */
export async function metaDoDia(c: Consulta, unidadeId: string, data: string): Promise<MetaDoDia> {
  const dia = (await c.query<{ id: string }>('select id from meta_dia where unidade_id = $1 and data = $2::date', [unidadeId, data])).rows[0];
  if (dia) return { data, origem: 'dia', guarnicoes: await itensDaVersao(c, 'meta_dia_item', 'meta_dia_id', dia.id, { unidadeId, data }) };
  return metaPadraoDoDia(c, unidadeId, data);
}

/** Grava a meta padrão a partir de `desde`, no lugar da versão do mesmo `desde` (se houver). Lista vazia vale. */
export async function gravarMetaPadrao(tx: Consulta, unidadeId: string, desde: string, guarnicoes: string[]): Promise<void> {
  await tx.query('delete from meta_padrao_versao where unidade_id = $1 and desde = $2::date', [unidadeId, desde]);
  const id = (await tx.query<{ id: string }>('insert into meta_padrao_versao (unidade_id, desde) values ($1, $2::date) returning id', [unidadeId, desde])).rows[0]!.id;
  if (!guarnicoes.length) return;
  // 9.1.2: cada modelo da meta é a guarnição dele na unidade (a única ativa, ou a criada com o nome do modelo)
  const daUnidade = await Promise.all(guarnicoes.map((m) => guarnicaoPadrao(tx, m, unidadeId)));
  await tx.query(
    'insert into meta_padrao_item (versao_id, modelo_id, guarnicao_id, ordem) select $1, x.g, x.gu, x.p::int from unnest($2::uuid[], $3::uuid[]) with ordinality as x(g, gu, p)',
    [id, guarnicoes, daUnidade],
  );
}

/** Dá ao dia a lista própria, no lugar da que ele já tinha. Lista vazia vale: dia sem meta. */
export async function gravarMetaDoDia(tx: Consulta, unidadeId: string, data: string, guarnicoes: string[]): Promise<void> {
  await tx.query('delete from meta_dia where unidade_id = $1 and data = $2::date', [unidadeId, data]);
  const id = (await tx.query<{ id: string }>('insert into meta_dia (unidade_id, data) values ($1, $2::date) returning id', [unidadeId, data])).rows[0]!.id;
  if (!guarnicoes.length) return;
  const daUnidade = await Promise.all(guarnicoes.map((m) => guarnicaoPadrao(tx, m, unidadeId)));
  await tx.query(
    'insert into meta_dia_item (meta_dia_id, modelo_id, guarnicao_id, ordem) select $1, x.g, x.gu, x.p::int from unnest($2::uuid[], $3::uuid[]) with ordinality as x(g, gu, p)',
    [id, guarnicoes, daUnidade],
  );
}

/**
 * Desativa a guarnição no dia: ela sai da meta do dia (o dia que seguia o padrão passa a ter lista própria, o padrão sem ela; pode ficar
 * vazia) e o militar sai só dela, nunca da outra em que estava (a original e a acumulada têm o mesmo peso):
 * - quem está só nela é desescalado (a alocação sai, com a marca de remoção);
 * - quem está nela e acumula em outra continua escalado: o primeiro acúmulo fora (na ordem da meta) vira a vaga dele e os demais seguem acúmulos;
 * - quem está em outra e acumula nela perde só o acúmulo.
 * Devolve o que tirou ou mudou e a meta de antes, para o "Desfazer".
 */
export async function desativar(tx: Consulta, unidadeId: string, data: string, modeloId: string, usuarioId: string): Promise<DesfazerDesativacao> {
  const atual = await metaDoDia(tx, unidadeId, data);
  if (!atual.guarnicoes.some((g) => g.modeloId === modeloId)) throw new Recusa('Esta guarnição não está na meta deste dia.');
  const metaAntes = { origem: atual.origem, guarnicoes: atual.guarnicoes.map((g) => g.modeloId) };

  const alocacoes = (
    await tx.query<{ id: string; militar_id: string; escala_id: string; servico_id: string; turno_id: string; modelo_id: string | null; guarnicao_id: string | null; funcao_id: string | null; origem: DesfazerDesativacao['alocacoes'][number]['origem'] }>(
      `select a.id, a.militar_id, a.escala_id, a.servico_id, a.turno_id, a.modelo_id, a.guarnicao_id, a.funcao_id, a.origem
         from alocacao a join escala e on e.id = a.escala_id where a.unidade_id = $1 and a.data = $2::date and a.modelo_id = $3`,
      [unidadeId, data, modeloId],
    )
  ).rows;
  // os acúmulos que importam: os nesta guarnição (saem) e os de quem está nela, em outras guarnições (um deles vira a vaga)
  const acumulos = (
    await tx.query<{ id: string; alocacao_id: string; modelo_id: string; guarnicao_id: string; funcao_id: string }>(
      `select x.id, x.alocacao_id, x.modelo_id, x.guarnicao_id, x.funcao_id from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id join escala e on e.id = a.escala_id
         join funcao f on f.id = x.funcao_id
        where a.unidade_id = $1 and a.data = $2::date and (x.modelo_id = $3 or a.id = any($4::uuid[]))
        order by f.nome, x.id`,
      [unidadeId, data, modeloId, alocacoes.map((a) => a.id)],
    )
  ).rows;
  // a ordem da meta decide qual acúmulo vira a vaga (guarnição fora da meta fica por último)
  const posicaoNaMeta = (id: string) => {
    const i = metaAntes.guarnicoes.indexOf(id);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  const promovidas: { alocacao: (typeof alocacoes)[number]; acumulo: (typeof acumulos)[number] }[] = [];
  const saem: typeof alocacoes = [];
  for (const a of alocacoes) {
    const primeiro = acumulos
      .filter((x) => x.alocacao_id === a.id && x.modelo_id !== modeloId)
      .sort((x, y) => posicaoNaMeta(x.modelo_id) - posicaoNaMeta(y.modelo_id))[0];
    if (primeiro) promovidas.push({ alocacao: a, acumulo: primeiro });
    else saem.push(a);
  }
  const acumulosQueSaem = acumulos.filter((x) => x.modelo_id === modeloId);

  await gravarMetaDoDia(tx, unidadeId, data, metaAntes.guarnicoes.filter((id) => id !== modeloId));
  const apagar = [...acumulosQueSaem, ...promovidas.map((p) => p.acumulo)];
  if (apagar.length) await tx.query('delete from alocacao_acumulo where id = any($1::uuid[])', [apagar.map((x) => x.id)]);
  for (const p of promovidas) await tx.query('update alocacao set modelo_id = $2, guarnicao_id = $4, funcao_id = $3 where id = $1', [p.alocacao.id, p.acumulo.modelo_id, p.acumulo.funcao_id, p.acumulo.guarnicao_id]);
  for (const a of saem) await remover(tx, a.id, usuarioId);
  return {
    modeloId,
    metaAntes,
    alocacoes: saem.map((a) => ({
      alocacaoId: a.id, militarId: a.militar_id, escalaId: a.escala_id, servicoId: a.servico_id, turnoId: a.turno_id, data,
      modeloId: a.modelo_id, ...(a.guarnicao_id ? { guarnicaoId: a.guarnicao_id } : {}), funcaoId: a.funcao_id, origem: a.origem,
    })),
    acumulos: acumulosQueSaem.map((x) => ({ alocacaoId: x.alocacao_id, modeloId: x.modelo_id, guarnicaoId: x.guarnicao_id, funcaoId: x.funcao_id })),
    promovidas: promovidas.map((p) => ({
      alocacaoId: p.alocacao.id, modeloId: modeloId, ...(p.alocacao.guarnicao_id ? { guarnicaoId: p.alocacao.guarnicao_id } : {}), funcaoId: p.alocacao.funcao_id!, acumuloModeloId: p.acumulo.modelo_id, acumuloGuarnicaoId: p.acumulo.guarnicao_id, acumuloFuncaoId: p.acumulo.funcao_id,
    })),
  };
}

const NAO_DEU_PARA_DESFAZER = 'Não deu para desfazer: alguém já ocupa um desses lugares.';
const ESCALA_MUDOU = 'A escala mudou desde então. Não dá mais para desfazer.';

/**
 * Desfaz a desativação, na mesma transação. O corpo vem do cliente, então nada nele vale por si: tudo precisa ser desta seção e deste dia, e
 * cada alocação e cada acúmulo é recriado pelas mesmas regras de "escalar" e "acumular" (militar lotado na seção, CNH, choque, vaga com a
 * função livre…). Devolve a meta (o dia que seguia o padrão volta a segui-lo). Qualquer recusa desfaz tudo e vira `Recusa` com o motivo.
 */
export async function desfazerDesativacao(tx: Consulta, unidadeId: string, data: string, d: DesfazerDesativacao): Promise<void> {
  // tudo precisa ser desta seção e deste dia (antes de gravar qualquer coisa)
  const unicos = (ids: string[]) => [...new Set(ids)];
  const escalas = unicos(d.alocacoes.map((a) => a.escalaId));
  const servicos = unicos(d.alocacoes.map((a) => a.servicoId));
  const guarnicoes = unicos([
    d.modeloId, ...d.metaAntes.guarnicoes, ...d.alocacoes.flatMap((a) => (a.modeloId ? [a.modeloId] : [])), ...d.acumulos.map((x) => x.modeloId),
    ...d.promovidas.flatMap((x) => [x.modeloId, x.acumuloModeloId]),
  ]);
  const turnosDoServico = unicos(d.alocacoes.map((a) => `${a.servicoId}|${a.turnoId}`));
  const voltam = new Set(d.alocacoes.map((a) => a.alocacaoId));
  // o acúmulo de uma alocação que não volta, e as promovidas, estão em alocações que continuam existindo: as que sumiram desde a desativação
  // são "a escala mudou" (409); as que existem mas são de outra seção ou de outro dia não são deste "Desfazer" (400)
  const aoAcumuloDeFora = unicos(d.acumulos.map((x) => x.alocacaoId).filter((id) => !voltam.has(id)));
  const asPromovidas = unicos(d.promovidas.map((x) => x.alocacaoId));
  const aConferir = unicos([...aoAcumuloDeFora, ...asPromovidas]);
  const achadas = aConferir.length
    ? (
        await tx.query<{ id: string; unidade_id: string; data: string }>(
          `select a.id, a.unidade_id, to_char(a.data, 'YYYY-MM-DD') as data from alocacao a join escala e on e.id = a.escala_id where a.id = any($1::uuid[])`,
          [aConferir],
        )
      ).rows
    : [];
  const sumiuAlguma = aConferir.some((id) => !achadas.some((r) => r.id === id));
  const deForaDaSecaoOuDoDia = achadas.some((r) => r.unidade_id !== unidadeId || r.data !== data);
  const ok =
    d.alocacoes.every((a) => a.data === data && Boolean(a.modeloId) === Boolean(a.funcaoId)) &&
    // a promovida só volta à vaga da guarnição desativada: o corpo não escolhe outra
    d.promovidas.every((x) => x.modeloId === d.modeloId) &&
    // 6.98.5: a escala e o serviço lançados na seção podem ser os de cima (herdados)
    (await naArvore(tx, 'escala', unidadeId, escalas)).size === new Set(escalas).size &&
    (await naArvore(tx, 'servico', unidadeId, servicos)).size === new Set(servicos).size &&
    (await modelosForaDaSecao(tx, unidadeId, guarnicoes)) === null &&
    (await Promise.all(turnosDoServico.map(async (t) => (await tx.query('select 1 from turno where id = $1 and servico_id = $2', [t.split('|')[1], t.split('|')[0]])).rows.length === 1))).every(Boolean) &&
    !deForaDaSecaoOuDoDia;
  if (!ok) throw new DadosInvalidos();
  if (sumiuAlguma) throw new Recusa(ESCALA_MUDOU);

  if (d.metaAntes.origem === 'padrao') await voltarMetaAoPadrao(tx, unidadeId, data);
  else await gravarMetaDoDia(tx, unidadeId, data, d.metaAntes.guarnicoes);

  // a recusa de uma regra de escalar vira a frase do "Desfazer"; o lugar já ocupado pelo mesmo militar tem a frase própria
  const comoRecusaDoDesfazer = (e: unknown): never => {
    // o serviço de volta passa pela conferência da cota, como no escalar (6.81)
    if (e instanceof RecusaDaCota) throw new Recusa(fraseDoDesfazer(e));
    if (e instanceof Recusa) {
      const jaDiz = e.message.startsWith('Não deu para desfazer') || e.message === ESCALA_MUDOU;
      throw new Recusa(e.message === JA_ESCALADO_NO_TURNO ? NAO_DEU_PARA_DESFAZER : jaDiz ? e.message : `Não deu para desfazer: ${e.message}`);
    }
    const codigo = (e as { code?: string } | null)?.code;
    if (codigo === '23505') throw new Recusa(NAO_DEU_PARA_DESFAZER);
    // a alocação de um acúmulo que ficou já não existe: a escala mudou desde então
    if (codigo === '23503') throw new Recusa(ESCALA_MUDOU);
    throw e;
  };
  const novos = new Map<string, string>();
  try {
    // as promovidas voltam primeiro: a alocação (a mesma) volta à vaga de antes, se a função ainda tem lugar, e o acúmulo é recriado
    for (const x of d.promovidas) {
      const p = (
        await tx.query<{ escala_id: string; modelo_id: string | null; guarnicao_id: string | null; funcao_id: string | null; inicio: string; fim: string; motorista: boolean; cnh: string[] }>(
          `select a.escala_id, a.modelo_id, a.guarnicao_id, a.funcao_id, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, m.motorista, m.cnh
             from alocacao a join turno t on t.id = a.turno_id join militar m on m.id = a.militar_id where a.id = $1`,
          [x.alocacaoId],
        )
      ).rows[0];
      // ela precisa continuar na vaga que era o acúmulo: se mudou de lugar, a escala mudou desde então
      if (!p || p.modelo_id !== x.acumuloModeloId || p.funcao_id !== x.acumuloFuncaoId || (x.acumuloGuarnicaoId && p.guarnicao_id !== x.acumuloGuarnicaoId)) throw new Recusa(ESCALA_MUDOU);
      if (!(await vagaTemLugar(tx, p.escala_id, data, p, x.modeloId, x.funcaoId, p, unidadeId, x.guarnicaoId))) throw new Recusa(NAO_DEU_PARA_DESFAZER);
      // a vaga de antes é a da guarnição que a desativação guardou; sem ela (o corpo de antes da 9.1.2), a única do modelo
      await tx.query('update alocacao set modelo_id = $2, guarnicao_id = $4, funcao_id = $3 where id = $1', [x.alocacaoId, x.modeloId, x.funcaoId, await guarnicaoDaVaga(tx, x.modeloId, unidadeId, x.guarnicaoId)]);
      await acumular(tx, x.alocacaoId, { modeloId: x.acumuloModeloId, guarnicaoId: x.acumuloGuarnicaoId, funcaoId: x.acumuloFuncaoId });
    }
    for (const a of d.alocacoes) {
      await escalar(tx, a.escalaId, { militarId: a.militarId, data: a.data, turnoId: a.turnoId, modeloId: a.modeloId, guarnicaoId: a.guarnicaoId, funcaoId: a.funcaoId }, unidadeId);
      // a alocação volta com a origem que tinha (o `escalar` grava "manual")
      const { rows } = await tx.query<{ id: string }>(
        'update alocacao set origem = $5 where militar_id = $1 and data = $2::date and servico_id = $3 and turno_id = $4 returning id',
        [a.militarId, a.data, a.servicoId, a.turnoId, a.origem],
      );
      novos.set(a.alocacaoId, rows[0]!.id);
    }
    for (const x of d.acumulos) await acumular(tx, novos.get(x.alocacaoId) ?? x.alocacaoId, { modeloId: x.modeloId, guarnicaoId: x.guarnicaoId, funcaoId: x.funcaoId });
  } catch (e) {
    comoRecusaDoDesfazer(e);
  }
}

/** Tira a lista própria do dia: ele volta a valer a meta padrão. */
export async function voltarMetaAoPadrao(tx: Consulta, unidadeId: string, data: string): Promise<void> {
  await tx.query('delete from meta_dia where unidade_id = $1 and data = $2::date', [unidadeId, data]);
}
