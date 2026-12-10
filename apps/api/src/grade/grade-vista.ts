// A Grade geral como a Visualização a mostra (6.159): a Grade, a busca e o painel do dia da Confecção, passados por um filtro que tira o que a conta não pode ver (a regra de
// `visibilidade.ts`: a publicada, de toda conta; a prévia, da unidade e das de baixo, marcada; o rascunho, nunca) e tudo o que é da montagem (saldo, choque, permuta, voluntariado, a conta de
// PJES e diárias). O serviço sem escala segue a regra `VISIVEL` da Visualização: aparece, menos o Expediente. O afastamento sai só como "Afastado".
import type { BlocoDaGrade, EstadoDaEscala, GradeDoMes, LinhaDaGrade, PainelDoDia, PainelDoDiaVisto } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { visibilidadeDoMes } from '../escala/visibilidade.ts';

type Como = 'oculto' | 'visivel' | 'previa';
type Origem = { id: string; escala_id: string | null; unidade_id: string; mes: string; estado: EstadoDaEscala | null; oficiais: boolean; expediente: boolean };

/**
 * Como cada alocação aparece para a conta: numa consulta só, a escala, a unidade e o estado de cada uma; a regra de visibilidade, uma vez por escala, unidade e mês (e cada mês uma vez).
 */
async function comoAparecem(c: Consulta, usuarioId: string, alocacaoIds: string[]): Promise<Map<string, Como>> {
  const como = new Map<string, Como>();
  if (!alocacaoIds.length) return como;
  const { rows } = await c.query<Origem>(
    `select a.id, a.escala_id, a.unidade_id, to_char(a.data, 'YYYY-MM') as mes, k.estado, coalesce(e.distribuicao <> 'pre_escala', false) as oficiais,
            (s.fixo and lower(btrim(s.nome)) = 'expediente') as expediente
       from alocacao a
       join servico s on s.id = a.servico_id
       left join escala e on e.id = a.escala_id
       left join escala_estado k on k.escala_id = a.escala_id and k.unidade_id = a.unidade_id and k.mes = date_trunc('month', a.data)::date
      where a.id = any($1::uuid[])`,
    [[...new Set(alocacaoIds)]],
  );
  const porMes = new Map<string, ReturnType<typeof visibilidadeDoMes>>();
  const decididas = new Map<string, boolean>();
  for (const o of rows) {
    if (!o.escala_id) {
      como.set(o.id, o.expediente ? 'oculto' : 'visivel');
      continue;
    }
    // o rascunho nunca aparece aqui, nem para quem o monta
    if (!o.estado || o.estado === 'rascunho') {
      como.set(o.id, 'oculto');
      continue;
    }
    const chave = `${o.escala_id}|${o.unidade_id}|${o.mes}`;
    if (!decididas.has(chave)) {
      if (!porMes.has(o.mes)) porMes.set(o.mes, visibilidadeDoMes(c, usuarioId, o.mes));
      decididas.set(chave, await porMes.get(o.mes)!({ id: o.escala_id, unidadeId: o.unidade_id, dosOficiais: o.oficiais, estado: o.estado }));
    }
    como.set(o.id, !decididas.get(chave) ? 'oculto' : o.estado === 'previa' ? 'previa' : 'visivel');
  }
  return como;
}

/**
 * A linha sem o que a conta não vê e sem o que é da montagem; a linha fica mesmo vazia (a lotação é pública). A que só existe porque ele foi escalado aqui (`soPorEscala`) sai quando a conta
 * não vê nenhum serviço daqui dela: senão a linha diria que ele está numa escala que a conta não pode ver. A prévia de outra unidade não vem como rascunho: o que fica é a marca da prévia.
 */
function linhaVista(l: LinhaDaGrade, como: Map<string, Como>): LinhaDaGrade | null {
  const { saldos: _saldos, soPorEscala, ...resto } = l;
  const dias: Record<string, BlocoDaGrade[]> = {};
  for (const [data, blocos] of Object.entries(l.dias)) {
    const vistos = blocos.flatMap((b): BlocoDaGrade[] => {
      const c = como.get(b.alocacaoId) ?? 'oculto';
      if (c === 'oculto') return [];
      return [{ ...b, permuta: null, ...(b.deOutraUnidade ? { deOutraUnidade: { ...b.deOutraUnidade, emRascunho: false } } : {}), ...(c === 'previa' ? { previa: true as const } : {}) }];
    });
    if (vistos.length) dias[data] = vistos;
  }
  if (soPorEscala && !Object.values(dias).flat().some((b) => !b.deOutraUnidade)) return null;
  return {
    ...resto,
    dias,
    choques: [],
    paresDeChoque: [],
    afastamentos: l.afastamentos.map((a) => ({ ...a, tipo: 'Afastado' })),
    pjes: 0,
    diarias: 0,
    horasTiradas: 0,
    horasPedidas: 0,
  };
}

const alocacoesDe = (linhas: LinhaDaGrade[]) => linhas.flatMap((l) => Object.values(l.dias).flat().map((b) => b.alocacaoId));

/** As linhas (a busca) como a Visualização as mostra. */
export async function linhasVistas(c: Consulta, usuarioId: string, linhas: LinhaDaGrade[]): Promise<LinhaDaGrade[]> {
  const como = await comoAparecem(c, usuarioId, alocacoesDe(linhas));
  return linhas.flatMap((l) => linhaVista(l, como) ?? []);
}

/** A Grade do mês como a Visualização a mostra; o grupo que fica sem ninguém sai. */
export async function gradeVista(c: Consulta, usuarioId: string, grade: GradeDoMes): Promise<GradeDoMes> {
  const como = await comoAparecem(c, usuarioId, alocacoesDe(grade.grupos.flatMap((g) => g.linhas)));
  return { ...grade, grupos: grade.grupos.map((g) => ({ ...g, linhas: g.linhas.flatMap((l) => linhaVista(l, como) ?? []) })).filter((g) => g.linhas.length > 0) };
}

/**
 * O militar só está ligado a esta unidade no mês por serviços daqui que a conta não vê? (6.159) O painel do dia da Confecção acha quem foi escalado aqui no mês, de qualquer escala; a Visualização
 * só o mostra se a conta vê algum desses serviços ou se ele tem outro motivo para estar na Grade (`semEscala`, a mesma procura sem as escalas).
 */
export async function soPorEscalaQueNaoVe(c: Consulta, usuarioId: string, unidadeId: string, militarId: string, mes: string, semEscala: () => Promise<boolean>): Promise<boolean> {
  const { rows } = await c.query<{ id: string }>("select id from alocacao where militar_id = $1 and unidade_id = $2::uuid and to_char(data, 'YYYY-MM') = $3", [militarId, unidadeId, mes]);
  if (!rows.length) return false;
  const como = await comoAparecem(c, usuarioId, rows.map((r) => r.id));
  if (rows.some((r) => como.get(r.id) !== 'oculto')) return false;
  return !(await semEscala());
}

/** O painel do dia como a Visualização o mostra: o militar, o dia, "afastado" (sem o tipo) e os serviços que a conta vê. */
export async function painelVisto(c: Consulta, usuarioId: string, p: PainelDoDia): Promise<PainelDoDiaVisto> {
  const como = await comoAparecem(c, usuarioId, p.servicos.map((s) => s.alocacaoId));
  return {
    militar: { posto: p.militar.posto, nomeGuerra: p.militar.nomeGuerra, matricula: p.militar.matricula, equipe: p.militar.equipe, jornada: p.militar.jornada, cnh: p.militar.cnh },
    data: p.data,
    afastado: p.afastamento !== null,
    servicos: p.servicos.flatMap((s) => {
      const c2 = como.get(s.alocacaoId) ?? 'oculto';
      return c2 === 'oculto' ? [] : [{ escala: s.escala, servico: { nome: s.servico.nome, cor: s.servico.cor }, letra: s.letra, inicio: s.inicio, fim: s.fim, guarnicao: s.guarnicao, funcao: s.funcao, previa: c2 === 'previa' }];
    }),
  };
}
