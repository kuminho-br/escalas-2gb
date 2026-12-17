// O cronograma das instruções (6.88): ler as instruções de uma unidade com o material, as leituras e os avisos de período cruzado; o que o militar vê (a da lotação ou, sem ela, a da unidade de cima mais próxima); a função do adjunto de dia herdada.
import { AVISO_PERIODO_CRUZADO, type ConfigDoAdjunto, type Instrucao, type MaterialDaInstrucao, type MinhasInstrucoes } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

type Linha = { id: string; unidade_id: string; sigla: string; titulo: string; objetivo: string; inicio: string; fim: string; quem_ministra: string };
const SELECT = `select i.id, i.unidade_id, u.sigla, i.titulo, i.objetivo, to_char(i.inicio, 'YYYY-MM-DD') as inicio, to_char(i.fim, 'YYYY-MM-DD') as fim, i.quem_ministra
                  from instrucao i join unidade u on u.id = i.unidade_id`;

/** A unidade e as de cima, da própria até a raiz (a mais próxima primeiro). */
export async function cadeiaDaUnidade(c: Consulta, unidadeId: string): Promise<{ id: string; sigla: string }[]> {
  return (await c.query<{ id: string; sigla: string }>('select a.id, a.sigla from unidade u join unidade a on a.caminho @> u.caminho where u.id = $1 order by nlevel(a.caminho) desc', [unidadeId])).rows;
}

/** A unidade em que o militar está lotado no dia (a lotação vigente), ou null. */
export async function lotacaoVigente(c: Consulta, militarId: string, dia: string): Promise<string | null> {
  return (await c.query<{ unidade_id: string }>('select unidade_id from rastreio where militar_id = $1 and desde <= $2::date and (ate is null or ate >= $2::date) order by desde desc limit 1', [militarId, dia])).rows[0]?.unidade_id ?? null;
}

/** Monta as instruções com o material, a leitura do militar (se há) e os avisos de período cruzado. */
async function montar(c: Consulta, linhas: Linha[], militarId: string | null): Promise<Instrucao[]> {
  if (!linhas.length) return [];
  const ids = linhas.map((l) => l.id);
  const materiais = (
    await c.query<{ instrucao_id: string; id: string; titulo: string; link: string | null; arquivo_apagado: boolean; arq_id: string | null; nome: string | null; tipo: string | null; tamanho: number | null; acervo_id: string | null; material_apagado: boolean }>(
      `select m.instrucao_id, m.id, coalesce(am.titulo, m.titulo) as titulo, coalesce(m.link, am.link) as link, m.arquivo_apagado, a.id as arq_id, a.nome, a.tipo, a.tamanho, m.acervo_material_id as acervo_id, m.material_apagado
         from instrucao_material m left join arquivo a on a.id = m.arquivo_id left join acervo_material am on am.id = m.acervo_material_id where m.instrucao_id = any($1::uuid[]) order by m.ordem, m.id`,
      [ids],
    )
  ).rows;
  const lidas = militarId ? new Set((await c.query<{ instrucao_id: string }>('select instrucao_id from instrucao_leitura where militar_id = $2 and instrucao_id = any($1::uuid[])', [ids, militarId])).rows.map((r) => r.instrucao_id)) : new Set<string>();
  const cruzadas = new Set(
    (
      await c.query<{ id: string }>(
        `select distinct a.id from instrucao a join instrucao b on b.unidade_id = a.unidade_id and b.id <> a.id and b.inicio <= a.fim and b.fim >= a.inicio where a.id = any($1::uuid[])`,
        [ids],
      )
    ).rows.map((r) => r.id),
  );
  return linhas.map((l): Instrucao => ({
    id: l.id, unidade: { id: l.unidade_id, sigla: l.sigla }, titulo: l.titulo, objetivo: l.objetivo, inicio: l.inicio, fim: l.fim, quemMinistra: l.quem_ministra,
    materiais: materiais.filter((m) => m.instrucao_id === l.id).map((m): MaterialDaInstrucao => ({ id: m.id, titulo: m.titulo, link: m.link, arquivo: m.arq_id ? { id: m.arq_id, nome: m.nome!, tipo: m.tipo!, tamanho: m.tamanho! } : null, arquivoApagado: m.arquivo_apagado, acervoMaterialId: m.acervo_id, materialApagado: m.material_apagado })),
    lidaPorMim: militarId ? lidas.has(l.id) : null,
    avisos: cruzadas.has(l.id) ? [AVISO_PERIODO_CRUZADO] : [],
  }));
}

/** Uma instrução pelo id (com o material e os avisos); null se não existe. */
export async function lerInstrucao(c: Consulta, id: string, militarId: string | null = null): Promise<Instrucao | null> {
  return (await montar(c, (await c.query<Linha>(`${SELECT} where i.id = $1`, [id])).rows, militarId))[0] ?? null;
}

/** O cronograma da unidade (só as dela), por período (`de` e `ate` opcionais: as que tocam o intervalo), em ordem de início. */
export async function instrucoesDaUnidade(c: Consulta, unidadeId: string, de: string | null, ate: string | null): Promise<Instrucao[]> {
  const { rows } = await c.query<Linha>(`${SELECT} where i.unidade_id = $1 and ($2::date is null or i.fim >= $2::date) and ($3::date is null or i.inicio <= $3::date) order by i.inicio, i.titulo`, [unidadeId, de, ate]);
  return montar(c, rows, null);
}

/** As instruções vigentes no dia na unidade ou, se ela não tem nenhuma, na unidade de cima mais próxima que tenha (o mesmo critério do que o militar vê). */
export async function vigentesNaUnidade(c: Consulta, unidadeId: string, dia: string): Promise<Instrucao[]> {
  for (const u of await cadeiaDaUnidade(c, unidadeId)) {
    const { rows } = await c.query<Linha>(`${SELECT} where i.unidade_id = $1 and i.inicio <= $2::date and i.fim >= $2::date order by i.inicio, i.titulo`, [u.id, dia]);
    if (rows.length) return montar(c, rows, null);
  }
  return [];
}

/** A unidade da instrução (para conferir o acesso); null se não existe. */
export async function unidadeDaInstrucao(c: Consulta, id: string): Promise<string | null> {
  return (await c.query<{ unidade_id: string }>('select unidade_id from instrucao where id = $1', [id])).rows[0]?.unidade_id ?? null;
}

/**
 * O que o militar vê: a(s) instrução(ões) vigente(s) hoje da unidade da lotação dele ou, se ela não tem nenhuma, da unidade de cima mais próxima que tenha; e as próximas (da unidade que valeu, ou da mais próxima que tenha alguma).
 * Sem lotação, nada.
 */
export async function minhasInstrucoes(c: Consulta, militarId: string, hoje: string): Promise<MinhasInstrucoes> {
  const lotacao = await lotacaoVigente(c, militarId, hoje);
  if (!lotacao) return { vigentes: [], proximas: [], naoLidas: 0, registrarHoje: null, deServicoHoje: null };
  const cadeia = await cadeiaDaUnidade(c, lotacao);
  let vigentes: Instrucao[] = [];
  let daUnidade: string | null = null;
  for (const u of cadeia) {
    const { rows } = await c.query<Linha>(`${SELECT} where i.unidade_id = $1 and i.inicio <= $2::date and i.fim >= $2::date order by i.inicio, i.titulo`, [u.id, hoje]);
    if (rows.length) {
      vigentes = await montar(c, rows, militarId);
      daUnidade = u.id;
      break;
    }
  }
  let proximas: MinhasInstrucoes['proximas'] = [];
  for (const u of daUnidade ? cadeia.filter((x) => x.id === daUnidade) : cadeia) {
    const { rows } = await c.query<Linha>(`${SELECT} where i.unidade_id = $1 and i.inicio > $2::date order by i.inicio, i.titulo limit 4`, [u.id, hoje]);
    if (rows.length) {
      proximas = rows.map((l) => ({ id: l.id, titulo: l.titulo, inicio: l.inicio, fim: l.fim, quemMinistra: l.quem_ministra }));
      break;
    }
  }
  return { vigentes, proximas, naoLidas: vigentes.filter((i) => !i.lidaPorMim).length, registrarHoje: null, deServicoHoje: null };
}

/** O militar pode ver (e marcar a leitura de) uma instrução da unidade dada? Só se a lotação dele é nessa unidade ou numa de baixo. */
export async function militarVeAUnidade(c: Consulta, militarId: string, unidadeId: string, hoje: string): Promise<boolean> {
  const lotacao = await lotacaoVigente(c, militarId, hoje);
  return !!lotacao && (await cadeiaDaUnidade(c, lotacao)).some((u) => u.id === unidadeId);
}

/** A função do adjunto de dia: a da própria unidade ou a da unidade de cima mais próxima que tenha escolhido. */
export async function configDoAdjunto(c: Consulta, unidadeId: string): Promise<ConfigDoAdjunto> {
  const cadeia = await cadeiaDaUnidade(c, unidadeId);
  const { rows } = await c.query<{ unidade_id: string; funcao_adjunto_id: string }>('select unidade_id, funcao_adjunto_id from instrucao_config where unidade_id = any($1::uuid[]) and funcao_adjunto_id is not null', [cadeia.map((u) => u.id)]);
  const dona = cadeia.find((u) => rows.some((r) => r.unidade_id === u.id));
  const propria = rows.find((r) => r.unidade_id === unidadeId)?.funcao_adjunto_id ?? null;
  return { funcaoAdjuntoId: dona ? rows.find((r) => r.unidade_id === dona.id)!.funcao_adjunto_id : null, propria, daUnidade: dona ?? null };
}
