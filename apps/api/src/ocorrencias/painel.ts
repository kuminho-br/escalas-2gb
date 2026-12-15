// O painel diário das guarnições (6.210.1): quem está escalado em cada uma agora e a situação dela (disponível, empenhada ou indisponível), a baixa e a volta. Tem o "quem vê" das ocorrências.
import type { BaixaDaGuarnicao, GuarnicaoDoDia, MilitarNoEmpenho } from 'contratos';
import { situacaoDaGuarnicao, type EmpenhoNaSituacao } from 'dominio';
import type { z } from 'zod';
import type { Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { despachaNa, instanteNaEscala, NA_ESCALA_AGORA, porNivelOuCompetencia, type Pessoa } from './acesso.ts';
import { empenhosQueOcupam, Falha, travar } from './ciclo.ts';

const iso = (v: Date | string | null): string | null => (v === null ? null : new Date(v).toISOString());
const chefeDela = (p: Pessoa, guarnicaoId: string) => p.emServico.some((s) => s.guarnicaoId === guarnicaoId && s.chefe);

type LinhaDaGuarnicao = { id: string; nome: string; unidade_id: string; sigla: string; viatura: string | null; tipo_viatura: string | null; telefone_funcional: string | null; ativa: boolean; aberta: boolean };

/** As guarnições das unidades de um grupamento, com o modelo em vigor no mês: as ativas e, mesmo desativada, a que tem empenho aberto. */
async function guarnicoes(c: Consulta, mes: string): Promise<LinhaDaGuarnicao[]> {
  return (await c.query<LinhaDaGuarnicao>(
    `select * from (
       select g.id, g.nome, g.unidade_id, u.sigla, v.viatura, v.tipo_viatura, v.telefone_funcional, coalesce(v.ativa, false) as ativa,
              exists (select 1 from ocorrencia_empenho e where e.guarnicao_id = g.id and e.chegou_no_zero is null and e.desviada_para is null) as aberta
         from guarnicao g join unidade u on u.id = g.unidade_id
         left join lateral (select viatura, tipo_viatura, telefone_funcional, ativa from guarnicao_versao v where v.guarnicao_id = g.id and v.vigencia_desde <= $1::date order by v.vigencia_desde desc limit 1) v on true
        where exists (select 1 from unidade gb join tipo_unidade t on t.codigo = gb.tipo where t.reune_ocorrencias and gb.caminho @> u.caminho)
     ) x where x.ativa or x.aberta`,
    [`${mes}-01`],
  )).rows.sort((a, b) => a.sigla.localeCompare(b.sigla, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR'));
}

export async function painel(c: Consulta, p: Pessoa): Promise<GuarnicaoDoDia[]> {
  // o nível e o despacho são por unidade; a guarnição em que a pessoa está aparece para ela de qualquer jeito
  const porUnidade = new Map<string, { nivel: boolean; despacha: boolean }>();
  const daUnidade = async (unidadeId: string) => {
    let r = porUnidade.get(unidadeId);
    if (!r) {
      r = { nivel: await porNivelOuCompetencia(c, p.usuarioId, unidadeId, p.agora), despacha: await despachaNa(c, p, unidadeId) };
      porUnidade.set(unidadeId, r);
    }
    return r;
  };
  const minhas = new Set(p.emServico.map((s) => s.guarnicaoId));
  const visiveis: (LinhaDaGuarnicao & { despacha: boolean })[] = [];
  for (const g of await guarnicoes(c, hojeRecife(p.agora).slice(0, 7))) {
    const r = await daUnidade(g.unidade_id);
    if (r.nivel || r.despacha || minhas.has(g.id)) visiveis.push({ ...g, despacha: r.despacha });
  }
  if (!visiveis.length) return [];
  const ids = visiveis.map((g) => g.id);

  const escalados = (await c.query<{ guarnicao_id: string; militar_id: string; nome: string; funcao_id: string | null; funcao: string | null; chefe: boolean }>(
    `select x.* from (
       select distinct s.guarnicao_id, s.militar_id, po.sigla || ' ' || m.nome_guerra as nome, s.funcao_id, f.nome as funcao, coalesce(f.chefe_da_guarnicao, false) as chefe, po.ordem, m.antiguidade, m.nome_guerra
         from ${NA_ESCALA_AGORA} s join militar m on m.id = s.militar_id join posto_grad po on po.id = m.posto_grad_id left join funcao f on f.id = s.funcao_id
        where s.guarnicao_id = any($3::uuid[])
     ) x order by x.chefe desc, x.ordem desc, x.antiguidade nulls last, x.nome_guerra`,
    [...instanteNaEscala(p.agora), ids],
  )).rows;
  const empenhos = (await c.query<{ id: string; guarnicao_id: string; ocorrencia_id: string; natureza: string; anulada: boolean; empenhada_em: Date | string; saiu_do_quartel: Date | string | null; chegou_ao_local: Date | string | null; saiu_do_local: Date | string | null; chegou_ao_hospital: Date | string | null; saiu_do_hospital: Date | string | null }>(
    `select e.id, e.guarnicao_id, e.ocorrencia_id, n.nome as natureza, coalesce(o.estado = 'finalizada' and mo.conta_no_mapa = 'nao_conta', false) as anulada, e.empenhada_em,
            e.saiu_do_quartel, e.chegou_ao_local, e.saiu_do_local, e.chegou_ao_hospital, e.saiu_do_hospital
       from ocorrencia_empenho e join ocorrencia o on o.id = e.ocorrencia_id join ocorrencia_natureza n on n.id = o.natureza_id left join ocorrencia_motivo mo on mo.id = o.motivo_id
      where e.guarnicao_id = any($1::uuid[]) and e.chegou_no_zero is null and e.desviada_para is null order by e.empenhada_em desc`,
    [ids],
  )).rows;
  const baixas = (await c.query<{ guarnicao_id: string; motivo: string; desde: Date | string; previsao_de_volta: Date | string | null }>(
    'select guarnicao_id, motivo, desde, previsao_de_volta from guarnicao_baixa where guarnicao_id = any($1::uuid[]) and voltou_em is null', [ids],
  )).rows;

  return visiveis.map((g) => {
    const nela: MilitarNoEmpenho[] = escalados.filter((x) => x.guarnicao_id === g.id).map((x) => ({ militarId: x.militar_id, nome: x.nome, funcaoId: x.funcao_id, funcao: x.funcao, chefe: x.chefe }));
    const abertos = empenhos.filter((e) => e.guarnicao_id === g.id);
    const paraSituacao: EmpenhoNaSituacao[] = abertos.map((e) => ({
      ocorrenciaId: e.ocorrencia_id, empenhadaEm: iso(e.empenhada_em)!, desviada: false, anulada: e.anulada,
      tempos: { saiu_do_quartel: iso(e.saiu_do_quartel), chegou_ao_local: iso(e.chegou_ao_local), saiu_do_local: iso(e.saiu_do_local), chegou_ao_hospital: iso(e.chegou_ao_hospital), saiu_do_hospital: iso(e.saiu_do_hospital) },
    }));
    const baixa = baixas.find((b) => b.guarnicao_id === g.id);
    const s = situacaoDaGuarnicao(new Set(nela.map((m) => m.militarId)).size, paraSituacao, baixa ? { motivo: baixa.motivo } : null);
    const vigente = abertos.find((e) => !e.anulada);
    return {
      id: g.id, nome: g.nome, unidadeId: g.unidade_id, unidadeSigla: g.sigla, viatura: g.viatura, tipoViatura: g.tipo_viatura, telefoneFuncional: g.telefone_funcional,
      escalados: nela,
      situacao: s.tipo === 'empenhada' ? { ...s, natureza: abertos.find((e) => e.ocorrencia_id === s.ocorrenciaId)!.natureza } : s,
      baixa: baixa ? { motivo: baixa.motivo, desde: iso(baixa.desde)!, previsaoDeVolta: iso(baixa.previsao_de_volta) } : null,
      empenhoAbertoId: vigente?.id ?? null,
      podeBaixar: g.despacha || chefeDela(p, g.id),
    };
  });
}

/** A hora da baixa e da volta: a do toque (a fila sem sinal manda a hora em que a pessoa tocou), com a mesma folga de relógio do resto; sem ela, a do servidor. */
function horaDoToque(em: string | undefined, agora: Date): string {
  if (!em) return agora.toISOString();
  if (Date.parse(em) > agora.getTime() + 5 * 60_000) throw new Falha('A hora não pode ser no futuro.');
  return em;
}

/** A baixa e a volta são de quem despacha e do chefe da guarnição de serviço (decisão 12). */
export async function conferirBaixa(c: Consulta, p: Pessoa, id: string): Promise<void> {
  const g = (await c.query<{ unidade_id: string }>('select unidade_id from guarnicao where id = $1', [id])).rows[0];
  if (!g) throw new Falha('Guarnição não encontrada.', 404);
  if (!chefeDela(p, id) && !(await despachaNa(c, p, g.unidade_id))) throw new Falha('A baixa é do despachante e do chefe da guarnição.', 403);
}

export async function baixar(c: Consulta, p: Pessoa, id: string, d: z.output<typeof BaixaDaGuarnicao>): Promise<void> {
  await travar(c, 'guarnicao', id);
  await conferirBaixa(c, p, id);
  if ((await c.query('select 1 from guarnicao_baixa where guarnicao_id = $1 and voltou_em is null', [id])).rows.length) throw new Falha('A guarnição já está baixada.', 409);
  // a tela já desliga o botão; aqui a API não deixa baixar a que ainda está numa ocorrência (o mesmo critério do empenho)
  if ((await empenhosQueOcupam(c, id, p.agora)).length) throw new Falha('A guarnição está empenhada. Marque Chegou no zero antes de baixar.', 409);
  await c.query('insert into guarnicao_baixa (guarnicao_id, desde, motivo, previsao_de_volta, marcada_por) values ($1, $2, $3, $4, $5)', [id, horaDoToque(d.em, p.agora), d.motivo, d.previsaoDeVolta ?? null, p.usuarioId]);
}

export async function voltar(c: Consulta, p: Pessoa, id: string, em?: string): Promise<void> {
  await conferirBaixa(c, p, id);
  const { rows } = await c.query('update guarnicao_baixa set voltou_em = $2, voltou_por = $3 where guarnicao_id = $1 and voltou_em is null returning id', [id, horaDoToque(em, p.agora), p.usuarioId]);
  if (!rows.length) throw new Falha('A guarnição não está baixada.', 409);
}
