// Quem despacha, quem vê e quem edita as ocorrências (6.210.1; docs/ideias/ocorrencias.md, decisões 1, 3, 4 e 6). O estado das vítimas é dado de saúde: toda rota passa por aqui.
import { diaDeServico } from 'dominio';
import { podeNoAssunto, type Papel } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { agoraRecife, hojeRecife } from '../datas.ts';

/** O que o acesso precisa saber de uma ocorrência. `encerradaEm` diz até quando quem atendeu corrige a finalizada. */
export type OcorrenciaNoAcesso = { id: string; unidadeId: string; diaDeServico: string; estado: 'acionada' | 'em_andamento' | 'finalizada'; encerradaEm: string | null };
export type ParteDaOcorrencia = 'acionamento' | 'andamento' | 'encerramento' | 'reabrir' | 'anular';
export type Despacho = { despacha: boolean; por: 'escala' | 'habilitado' | 'assumido' | null; /** os grupamentos em que despacha agora */ gbs: string[] };
/** Uma função que o militar está cumprindo agora, pela escala. */
export type EmServico = { unidadeId: string; guarnicaoId: string | null; funcaoId: string | null; despacha: boolean; chefe: boolean };

const hhmm = (minutos: number) => `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;

/**
 * As linhas da escala que valem no instante `agora` (o turno contém a hora; o que passa da meia-noite conta até acabar), com as funções acumuladas e sem quem saiu por afastamento no dia. Como o Efetivo do
 * dia, vale a escala como está, em qualquer estado. `$1` é o dia e `$2` a hora de Recife.
 */
export const NA_ESCALA_AGORA = `(
  select a.militar_id, a.unidade_id, a.guarnicao_id, a.funcao_id, t.inicio, t.fim
    from alocacao a join turno t on t.id = a.turno_id
   where ((a.data = $1::date and $2::time >= t.inicio and (t.inicio >= t.fim or $2::time < t.fim)) or (a.data = $1::date - 1 and t.inicio >= t.fim and $2::time < t.fim))
     and not exists (select 1 from afastamento f where f.militar_id = a.militar_id and f.inicio <= $1::date and f.fim >= $1::date)
  union all
  select a.militar_id, a.unidade_id, x.guarnicao_id, x.funcao_id, t.inicio, t.fim
    from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id join turno t on t.id = a.turno_id
   where ((a.data = $1::date and $2::time >= t.inicio and (t.inicio >= t.fim or $2::time < t.fim)) or (a.data = $1::date - 1 and t.inicio >= t.fim and $2::time < t.fim))
     and not exists (select 1 from afastamento f where f.militar_id = a.militar_id and f.inicio <= $1::date and f.fim >= $1::date)
)`;
export const instanteNaEscala = (agora: Date): [string, string] => {
  const { dia, minutos } = agoraRecife(agora);
  return [dia, hhmm(minutos)];
};

export async function emServicoAgora(c: Consulta, militarId: string, agora: Date): Promise<EmServico[]> {
  const { rows } = await c.query<{ unidade_id: string; guarnicao_id: string | null; funcao_id: string | null; despacha: boolean; chefe: boolean }>(
    `select s.unidade_id, s.guarnicao_id, s.funcao_id, coalesce(f.despacha_ocorrencias, false) as despacha, coalesce(f.chefe_da_guarnicao, false) as chefe
       from ${NA_ESCALA_AGORA} s left join funcao f on f.id = s.funcao_id where s.militar_id = $3`,
    [...instanteNaEscala(agora), militarId],
  );
  return rows.map((r) => ({ unidadeId: r.unidade_id, guarnicaoId: r.guarnicao_id, funcaoId: r.funcao_id, despacha: r.despacha, chefe: r.chefe }));
}

/** O grupamento de uma unidade (ela ou a de cima); sem grupamento acima, ela mesma. É o alcance de quem despacha. */
export async function grupamentoDe(c: Consulta, unidadeId: string): Promise<string> {
  const { rows } = await c.query<{ id: string }>(
    "select g.id from unidade u join unidade g on g.caminho @> u.caminho where u.id = $1 and g.tipo = 'grupamento' order by nlevel(g.caminho) desc limit 1",
    [unidadeId],
  );
  return rows[0]?.id ?? unidadeId;
}

export async function militarDaConta(c: Consulta, usuarioId: string): Promise<string | null> {
  return (await c.query<{ militar_id: string }>('select militar_id from usuario where id = $1 and ativo', [usuarioId])).rows[0]?.militar_id ?? null;
}

/** Tudo o que se sabe da pessoa no instante, para decidir sobre várias ocorrências sem perguntar de novo. */
export type Pessoa = { usuarioId: string; militarId: string | null; emServico: EmServico[]; despacho: Despacho; agora: Date };

export async function pessoaNoInstante(c: Consulta, usuarioId: string, agora: Date): Promise<Pessoa> {
  const militarId = await militarDaConta(c, usuarioId);
  if (!militarId) return { usuarioId, militarId: null, emServico: [], despacho: { despacha: false, por: null, gbs: [] }, agora };
  const emServico = await emServicoAgora(c, militarId, agora);
  const habilitado = (await c.query<{ unidade_id: string }>('select unidade_id from despachante_habilitado where militar_id = $1 and tirado_em is null', [militarId])).rows.map((r) => r.unidade_id);
  const assumido = (await c.query<{ unidade_id: string }>('select unidade_id from despacho_assumido where militar_id = $1 and dia_de_servico = $2::date', [militarId, diaDeServico(agora)])).rows.map((r) => r.unidade_id);
  const porEscala = emServico.filter((s) => s.despacha).map((s) => s.unidadeId);
  const caminhos: [Despacho['por'], string[]][] = [['escala', porEscala], ['habilitado', habilitado], ['assumido', assumido]];
  const gbs = new Set<string>();
  for (const [, unidades] of caminhos) for (const u of unidades) gbs.add(await grupamentoDe(c, u));
  const por = caminhos.find(([, unidades]) => unidades.length)?.[0] ?? null;
  return { usuarioId, militarId, emServico, despacho: { despacha: por !== null, por, gbs: [...gbs] }, agora };
}

/** Quem despacha (decisão 3): escalado numa função que despacha, habilitado pelo gestor, ou quem assumiu o despacho no dia de serviço. */
export async function quemDespacha(c: Consulta, usuarioId: string, agora: Date): Promise<Despacho> {
  return (await pessoaNoInstante(c, usuarioId, agora)).despacho;
}

/** Se quem despacha alcança a unidade (a ocorrência dela ou, ao acionar, a SB escolhida). */
export async function despachaNa(c: Consulta, p: Pessoa, unidadeId: string): Promise<boolean> {
  if (!p.despacho.gbs.length) return false;
  return (await c.query('select 1 from unidade g join unidade u on g.caminho @> u.caminho where u.id = $1 and g.id = any($2::uuid[]) limit 1', [unidadeId, p.despacho.gbs])).rows.length > 0;
}

/**
 * Se a pessoa é da guarnição empenhada: de serviço agora numa guarnição empenhada nesta ocorrência, ou de serviço agora e na lista de quem estava no empenho. Vale enquanto o empenho está aberto e, fechado,
 * até o fim do dia de serviço da ocorrência: a guarnição de amanhã não vê a de ontem.
 */
export async function daGuarnicaoEmpenhada(c: Consulta, p: Pessoa, o: OcorrenciaNoAcesso): Promise<boolean> {
  if (!p.militarId || !p.emServico.length) return false;
  const guarnicoes = p.emServico.map((s) => s.guarnicaoId).filter(Boolean);
  return (await c.query(
    `select 1 from ocorrencia_empenho e
      where e.ocorrencia_id = $1 and ($2 or (e.chegou_no_zero is null and e.desviada_para is null))
        and (e.guarnicao_id = any($3::uuid[]) or exists (select 1 from ocorrencia_empenho_militar m where m.empenho_id = e.id and m.militar_id = $4))
      limit 1`,
    [o.id, o.diaDeServico === diaDeServico(p.agora), guarnicoes, p.militarId],
  )).rows.length > 0;
}

/** O nível de acesso na SB ou acima, ou a competência Ocorrências que alcance a SB (e o administrador). */
export const porNivelOuCompetencia = (c: Consulta, usuarioId: string, unidadeId: string, agora: Date, papeis?: Papel[]) =>
  podeNoAssunto(c, usuarioId, 'ocorrencias', { unidadeId }, hojeRecife(agora), papeis);

/** Quem vê (decisão 4): nível ou competência, quem despacha no grupamento e a guarnição empenhada. */
export async function veOcorrencia(c: Consulta, p: Pessoa, o: OcorrenciaNoAcesso): Promise<boolean> {
  return (await porNivelOuCompetencia(c, p.usuarioId, o.unidadeId, p.agora)) || (await despachaNa(c, p, o.unidadeId)) || daGuarnicaoEmpenhada(c, p, o);
}
export async function podeVerOcorrencia(c: Consulta, usuarioId: string, o: OcorrenciaNoAcesso, agora: Date): Promise<boolean> {
  return veOcorrencia(c, await pessoaNoInstante(c, usuarioId, agora), o);
}

/** Até quando quem atendeu corrige a finalizada: até as 08h seguintes à finalização. */
export const aindaNoDiaDaFinalizacao = (o: OcorrenciaNoAcesso, agora: Date): boolean => o.encerradaEm !== null && diaDeServico(agora) === diaDeServico(new Date(o.encerradaEm));

/**
 * Quem edita cada parte. Aberta: o acionamento é de quem despacha; o andamento e o encerramento (a anulação inclusive), também da guarnição empenhada. Finalizada: até as 08h, quem despacha e a guarnição
 * corrigem, reabrem e anulam (o andamento pede reabrir antes); depois, só o nível de acesso ou a competência.
 */
export async function editaOcorrencia(c: Consulta, p: Pessoa, o: OcorrenciaNoAcesso, parte: ParteDaOcorrencia): Promise<boolean> {
  if (o.estado !== 'finalizada') {
    if (parte === 'reabrir') return false;
    if (await despachaNa(c, p, o.unidadeId)) return true;
    return parte !== 'acionamento' && daGuarnicaoEmpenhada(c, p, o);
  }
  if (parte === 'andamento') return false;
  if (aindaNoDiaDaFinalizacao(o, p.agora)) return (await despachaNa(c, p, o.unidadeId)) || (parte !== 'acionamento' && daGuarnicaoEmpenhada(c, p, o));
  return porNivelOuCompetencia(c, p.usuarioId, o.unidadeId, p.agora);
}
export async function podeEditar(c: Consulta, usuarioId: string, o: OcorrenciaNoAcesso, parte: ParteDaOcorrencia, agora: Date): Promise<boolean> {
  return editaOcorrencia(c, await pessoaNoInstante(c, usuarioId, agora), o, parte);
}
