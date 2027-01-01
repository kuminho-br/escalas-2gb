// As consultas de depois do serviço (6.210.4; RN-161 a RN-164): a Tabela e o Histórico, o Espelho do Mapa e os Incêndios florestais. Sem tabela nova: tudo sai das ocorrências, e toda consulta (e a planilha dela) lê só o
// que a pessoa vê (`leituraDa`). O estado das vítimas não entra aqui: o Espelho e o relatório nem o leem, e a Tabela devolve a ocorrência como o serviço devolve (sem o dado a quem só lê).
import {
  ConsultaDaTabela, ConsultaDoDia, type EspelhoDoMapa, type FiltroDeEstado, type IncendioFlorestal, type IncendiosFlorestais, type LinhaDoEspelho,
  type NumeroDoTurno, type OcorrenciaSomada, type SemMudanca, type TabelaDeOcorrencias,
} from 'contratos';
import { diaDeServico } from 'dominio';
import type { Context, Hono } from 'hono';
import type { z } from 'zod';
import type { AmbienteApi } from '../acesso.ts';
import type { Banco, Consulta } from '../banco/banco.ts';
import { recusaDoEsquema } from '../erros.ts';
import { despachaNa, leituraDa, pessoaNoInstante, porNivelOuCompetencia, type Pessoa } from './acesso.ts';
import * as ciclo from './ciclo.ts';
import { marcaDoDia } from './marca.ts';
import { planilhaDoEspelho, planilhaDosIncendios, TIPO_DA_PLANILHA } from './planilhas.ts';

export const MSG_SEM_ACESSO_AOS_NUMEROS = 'Você não tem acesso às ocorrências do grupamento.';
const MSG_DIA_INVALIDO = 'Use o dia de serviço no formato aaaa-mm-dd.';
const MSG_DIA_FUTURO = 'Esse dia ainda não começou.';
const emOrdem = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });

const estadoDaTabela = (l: ciclo.Linha): FiltroDeEstado => (l.estado === 'finalizada' ? (l.conta_no_mapa === 'nao_conta' ? 'anulada' : 'finalizada') : l.estado);

/** As ocorrências do dia que a pessoa vê (a mesma leitura do serviço), com a marca de quais ela vê só por estar na guarnição que atendeu. */
async function doDiaQueVe(c: Consulta, p: Pessoa, dia: string): Promise<{ vistas: ciclo.Linha[]; soPelaGuarnicao: Set<string> }> {
  const cache = new Map<string, boolean>();
  // o nível, a competência e o despacho são por unidade (uma consulta por unidade, não por ocorrência)
  const daUnidade = async (unidadeId: string): Promise<boolean> => {
    let v = cache.get(unidadeId);
    if (v === undefined) {
      v = (await porNivelOuCompetencia(c, p.usuarioId, unidadeId, p.agora)) || (await despachaNa(c, p, unidadeId));
      cache.set(unidadeId, v);
    }
    return v;
  };
  const vistas: ciclo.Linha[] = [];
  const soPelaGuarnicao = new Set<string>();
  for (const l of await ciclo.linhas(c, 'o.dia_de_servico = $1::date', [dia])) {
    if (!(await leituraDa(c, p, ciclo.noAcesso(l)))) continue;
    vistas.push(l);
    if (!(await daUnidade(l.unidade_id))) soPelaGuarnicao.add(l.id);
  }
  return { vistas, soPelaGuarnicao };
}

/** Se a pessoa tem algum caminho até as ocorrências do grupamento: nível ou competência, despacho ou uma guarnição de serviço. Sem nenhum, o Espelho e o relatório são recusados. */
async function temAcesso(c: Consulta, p: Pessoa): Promise<boolean> {
  if (p.despacho.despacha || p.emServico.some((s) => s.modeloId)) return true;
  const unidades = (await c.query<{ id: string }>(
    `select u.id from unidade u where u.ate is null and exists (select 1 from tipo_unidade t where t.codigo = u.tipo and t.atende_ocorrencias)
        and exists (select 1 from unidade gb join tipo_unidade t on t.codigo = gb.tipo where t.reune_ocorrencias and gb.caminho @> u.caminho)`,
  )).rows;
  for (const u of unidades) if (await porNivelOuCompetencia(c, p.usuarioId, u.id, p.agora)) return true;
  return false;
}

/** As guarnições de cada ocorrência (a viatura ou o nome) e o primeiro "chegou ao local" e o último "saiu do local" entre elas. */
async function guarnicoesDas(c: Consulta, ocorrenciaIds: string[]): Promise<Map<string, { nomes: string[]; chegou: number | null; saiu: number | null; semSaida: boolean }>> {
  const mapa = new Map<string, { nomes: string[]; chegou: number | null; saiu: number | null; semSaida: boolean }>();
  if (!ocorrenciaIds.length) return mapa;
  const { rows } = await c.query<{ ocorrencia_id: string; nome: string; chegou_ao_local: Date | string | null; saiu_do_local: Date | string | null }>(
    `select e.ocorrencia_id, coalesce(v.viatura, g.nome) as nome, e.chegou_ao_local, e.saiu_do_local
       from ocorrencia_empenho e join modelo_guarnicao g on g.id = e.modelo_id
       left join lateral (select viatura from modelo_guarnicao_versao v where v.modelo_id = g.id and v.vigencia_desde <= (e.empenhada_em at time zone 'America/Recife')::date order by v.vigencia_desde desc limit 1) v on true
      where e.ocorrencia_id = any($1::uuid[])`,
    [ocorrenciaIds],
  );
  for (const r of rows) {
    const m = mapa.get(r.ocorrencia_id) ?? { nomes: [], chegou: null, saiu: null, semSaida: false };
    if (!m.nomes.includes(r.nome)) m.nomes.push(r.nome);
    const chegou = r.chegou_ao_local ? new Date(r.chegou_ao_local).getTime() : null;
    const saiu = r.saiu_do_local ? new Date(r.saiu_do_local).getTime() : null;
    if (chegou !== null && (m.chegou === null || chegou < m.chegou)) m.chegou = chegou;
    if (saiu !== null && (m.saiu === null || saiu > m.saiu)) m.saiu = saiu;
    // uma guarnição que chegou e não marcou a saída deixa o tempo sem fim: em branco, e não o das outras
    if (chegou !== null && saiu === null) m.semSaida = true;
    mapa.set(r.ocorrencia_id, m);
  }
  for (const m of mapa.values()) m.nomes.sort(emOrdem);
  return mapa;
}

const tituloDe = (l: ciclo.Linha): string => l.subgrupo ?? l.outro ?? l.grupo ?? l.natureza;
const iso = (v: Date | string): string => new Date(v).toISOString();

// ---- a Tabela e o Histórico ----
export async function tabelaDoDia(c: Consulta, p: Pessoa, dia: string, filtro: { estado?: FiltroDeEstado; sb?: string }): Promise<TabelaDeOcorrencias> {
  const { vistas } = await doDiaQueVe(c, p, dia);
  const daSb = vistas.filter((l) => !filtro.sb || l.unidade_id === filtro.sb);
  const contagens: TabelaDeOcorrencias['contagens'] = { todas: daSb.length, acionada: 0, em_andamento: 0, finalizada: 0, anulada: 0 };
  for (const l of daSb) contagens[estadoDaTabela(l)] += 1;
  const lista = daSb.filter((l) => !filtro.estado || estadoDaTabela(l) === filtro.estado);
  return { dia, emAndamento: dia >= diaDeServico(p.agora), ocorrencias: await ciclo.montar(c, p, lista), contagens };
}

// ---- o Espelho do Mapa ----
type Motivo = { id: string; nome: string; conta_no_mapa: 'pela_natureza' | 'linha_propria' | 'nao_conta'; linha_no_mapa: string | null };

export async function espelhoDoDia(c: Consulta, p: Pessoa, dia: string): Promise<EspelhoDoMapa> {
  const { vistas, soPelaGuarnicao } = await doDiaQueVe(c, p, dia);
  const motivos = new Map((await c.query<Motivo>('select id, nome, conta_no_mapa, linha_no_mapa from ocorrencia_motivo')).rows.map((m) => [m.id, m]));
  const naturezas = (await c.query<{ id: string; nome: string }>('select id, nome from ocorrencia_natureza order by ordem_no_mapa, nome')).rows;
  // as linhas: as naturezas na ordem do Mapa, depois as linhas próprias dos motivos (cada nome uma vez), em ordem alfabética
  const propriasDosMotivos = [...new Set([...motivos.values()].filter((m) => m.conta_no_mapa === 'linha_propria' && m.linha_no_mapa).map((m) => m.linha_no_mapa!))].sort(emOrdem);
  const linhas: LinhaDoEspelho[] = [
    ...naturezas.map((n) => ({ chave: `n:${n.id}`, nome: n.nome, propria: false })),
    ...propriasDosMotivos.map((nome) => ({ chave: `l:${nome}`, nome, propria: true })),
  ];

  const somaveis = vistas.filter((l) => l.estado === 'finalizada' && l.motivo_id && motivos.get(l.motivo_id)!.conta_no_mapa !== 'nao_conta');
  const guarnicoes = await guarnicoesDas(c, somaveis.map((l) => l.id));
  const somadas: OcorrenciaSomada[] = [];
  for (const l of somaveis) {
    const m = motivos.get(l.motivo_id!)!;
    const linha = m.conta_no_mapa === 'pela_natureza' ? `n:${l.natureza_id}` : m.linha_no_mapa ? `l:${m.linha_no_mapa}` : null;
    if (!linha) continue;
    somadas.push({
      id: l.id, linha, sbId: l.unidade_id, turno: l.turno_do_mapa as NumeroDoTurno, acionadaEm: iso(l.acionada_em), titulo: tituloDe(l), municipio: l.municipio, motivo: l.motivo!, guarnicoes: guarnicoes.get(l.id)?.nomes ?? [],
    });
  }
  somadas.sort((a, b) => (a.acionadaEm < b.acionadaEm ? -1 : a.acionadaEm > b.acionadaEm ? 1 : 0));

  // as colunas: as SBs que atendem e que a pessoa alcança pelo nível ou pelo despacho, mais as das ocorrências que ela vê; em ordem de número
  const sbs = new Map<string, string>();
  const doGb = (await c.query<{ id: string; sigla: string }>(
    `select u.id, u.sigla from unidade u where u.ate is null and exists (select 1 from tipo_unidade t where t.codigo = u.tipo and t.atende_ocorrencias)
        and exists (select 1 from unidade gb join tipo_unidade t on t.codigo = gb.tipo where t.reune_ocorrencias and gb.caminho @> u.caminho)`,
  )).rows;
  for (const u of doGb) if ((await porNivelOuCompetencia(c, p.usuarioId, u.id, p.agora)) || (await despachaNa(c, p, u.id))) sbs.set(u.id, u.sigla);
  for (const l of vistas) sbs.set(l.unidade_id, l.sigla);

  return {
    dia,
    emAndamento: dia >= diaDeServico(p.agora),
    abertas: vistas.filter((l) => l.estado !== 'finalizada').length,
    anuladas: vistas.filter((l) => l.estado === 'finalizada' && l.motivo_id && motivos.get(l.motivo_id)!.conta_no_mapa === 'nao_conta').length,
    parcial: soPelaGuarnicao.size > 0,
    sbs: [...sbs].map(([id, sigla]) => ({ id, sigla })).sort((a, b) => emOrdem(a.sigla, b.sigla)),
    linhas,
    somadas,
    // o paralelo com o AppSheet (decisão 21) pede uma fonte de comparação que o sistema não tem; a tela mostra a faixa quando ela vier
    paralelo: null,
  };
}

// ---- os Incêndios florestais ----
export async function incendiosDoDia(c: Consulta, p: Pessoa, dia: string): Promise<IncendiosFlorestais> {
  const { vistas, soPelaGuarnicao } = await doDiaQueVe(c, p, dia);
  // finalizados como Atendida (o motivo que conta pela natureza), em subgrupo que pede área
  const entram = vistas.filter((l) => l.estado === 'finalizada' && l.conta_no_mapa === 'pela_natureza' && l.pede_area);
  const guarnicoes = await guarnicoesDas(c, entram.map((l) => l.id));
  const incendios: IncendioFlorestal[] = entram.map((l) => {
    const g = guarnicoes.get(l.id);
    return {
      id: l.id, acionadaEm: iso(l.acionada_em), municipio: l.municipio, sbSigla: l.sigla, subgrupo: l.subgrupo!,
      area: l.area_atingida !== null && l.area_unidade ? { valor: Number(l.area_atingida), unidade: l.area_unidade } : null,
      tempoDeAtuacaoMinutos: g && !g.semSaida && g.chegou !== null && g.saiu !== null && g.saiu >= g.chegou ? Math.round((g.saiu - g.chegou) / 60_000) : null,
      guarnicoes: g?.nomes ?? [],
    };
  });
  incendios.sort((a, b) => (a.acionadaEm < b.acionadaEm ? -1 : a.acionadaEm > b.acionadaEm ? 1 : 0));
  return { dia, incendios, parcial: entram.some((l) => soPelaGuarnicao.has(l.id)) };
}

// ---- as rotas ----
export function consultasDasOcorrencias(r: Hono<AmbienteApi>, dep: { banco: Banco; agora?: () => Date }): void {
  const agora = () => dep.agora?.() ?? new Date();
  const pessoa = (c: Context<AmbienteApi>) => pessoaNoInstante(dep.banco, c.get('usuarioId'), agora());
  /** A consulta lida do endereço: o filtro inválido é 400 com a frase do contrato. */
  const lerConsulta = <T extends { dia?: string }>(c: Context<AmbienteApi>, esquema: z.ZodType<T>): { ok: true; dados: T } | { ok: false; resposta: Response } => {
    const bruta = Object.fromEntries(new URLSearchParams(new URL(c.req.url).search));
    const lida = esquema.safeParse(bruta);
    if (!lida.success) {
      const so = lida.error.issues.length === 1 && lida.error.issues[0]!.path[0] === 'dia';
      return { ok: false, resposta: so ? c.json({ erro: MSG_DIA_INVALIDO }, 400) : recusaDoEsquema(c, lida.error) };
    }
    // o dia de serviço vira às 08h: o que corre vale, o seguinte ainda não começou (com a folga do relógio do aparelho, que calcula o dia)
    if (lida.data.dia && lida.data.dia > diaDeServico(new Date(agora().getTime() + ciclo.FOLGA_DO_RELOGIO))) return { ok: false, resposta: c.json({ erro: MSG_DIA_FUTURO }, 400) };
    return { ok: true, dados: lida.data };
  };
  /** A marca do dia (6.216): igual à que a tela mandou, a resposta é só "sem mudança", antes de ler a pessoa e as ocorrências. Senão, `seguir` recebe a marca de agora (lida antes da leitura). */
  const comMarca = async (c: Context<AmbienteApi>, dados: { dia?: string; marca?: string }, seguir: (marca: string) => Promise<Response>): Promise<Response> => {
    const marca = await marcaDoDia(dep.banco, dados.dia ?? diaDeServico(agora()), agora(), c.get('usuarioId'));
    if (dados.marca === marca) return c.json({ semMudanca: true, marca } satisfies SemMudanca);
    return seguir(marca);
  };
  /** A leitura dos números: a pessoa precisa de um caminho até as ocorrências do grupamento. A planilha não usa a marca. */
  const doRelatorio = async <T>(c: Context<AmbienteApi>, f: (p: Pessoa, dia: string) => Promise<T>, formato: (dados: T, dia: string, marca: string) => Promise<Response>, comAMarca = false): Promise<Response> => {
    const consulta = lerConsulta(c, ConsultaDoDia);
    if (!consulta.ok) return consulta.resposta;
    const ler = async (marca: string) => {
      const p = await pessoa(c);
      if (!(await temAcesso(dep.banco, p))) return c.json({ erro: MSG_SEM_ACESSO_AOS_NUMEROS }, 403);
      const dia = consulta.dados.dia ?? diaDeServico(p.agora);
      return formato(await f(p, dia), dia, marca);
    };
    return comAMarca ? comMarca(c, consulta.dados, ler) : ler('');
  };
  const emJson = async (dados: object, _dia: string, marca: string) => Response.json({ ...dados, marca });
  const emPlanilha = (nome: (dia: string) => string, montar: (dados: never) => Promise<ArrayBuffer>) => async (dados: unknown, dia: string) =>
    new Response(await montar(dados as never), { headers: { 'Content-Type': TIPO_DA_PLANILHA, 'Content-Disposition': `attachment; filename="${nome(dia)}"`, 'Cache-Control': 'no-store' } });

  r.get('/ocorrencias/tabela', async (c) => {
    const consulta = lerConsulta(c, ConsultaDaTabela);
    if (!consulta.ok) return consulta.resposta;
    return comMarca(c, consulta.dados, async (marca) => {
      const p = await pessoa(c);
      const dia = consulta.dados.dia ?? diaDeServico(p.agora);
      return c.json({ ...(await tabelaDoDia(dep.banco, p, dia, { estado: consulta.dados.estado, sb: consulta.dados.sb })), marca });
    });
  });
  r.get('/ocorrencias/espelho', (c) => doRelatorio(c, (p, dia) => espelhoDoDia(dep.banco, p, dia), emJson, true));
  r.get('/ocorrencias/espelho/exportar', (c) =>
    doRelatorio(c, (p, dia) => espelhoDoDia(dep.banco, p, dia), emPlanilha((dia) => `espelho-do-mapa-${dia}.xlsx`, (e: EspelhoDoMapa) => planilhaDoEspelho(e))),
  );
  r.get('/ocorrencias/incendios-florestais', (c) => doRelatorio(c, (p, dia) => incendiosDoDia(dep.banco, p, dia), emJson, true));
  r.get('/ocorrencias/incendios-florestais/exportar', (c) =>
    doRelatorio(c, (p, dia) => incendiosDoDia(dep.banco, p, dia), emPlanilha((dia) => `incendios-florestais-${dia}.xlsx`, (i: IncendiosFlorestais) => planilhaDosIncendios(i))),
  );
}
