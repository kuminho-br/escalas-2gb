// O registro do adjunto de dia (6.88): quem estava de serviço no horário, quem é o adjunto, e o envio do registro com a lista de presença (guardada como estava ao enviar).
import type { AplicacaoDoDia, Instrucao, ItemDaPresenca, NovoRegistroDoAdjunto, PessoaDeServico, RegistroDoAdjunto, SaiuPorAfastamento } from 'contratos';
import { GESTAO, temPapel } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { hojeRecife, somarDias } from '../datas.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { noDiaDeServico } from '../escala/dia-de-servico.ts';
import { cadeiaDaUnidade, vigentesNaUnidade } from './cronograma.ts';
import { anexarFotos, fotosDaAplicacao, podeApagarFoto } from './fotos.ts';

export const MSG_CORRIGIR_ATE_O_FIM_DO_DIA = 'O registro só pode ser corrigido até o fim do dia.';
export const MSG_SO_NO_PROPRIO_DIA = 'Fora da gestão, a instrução só é registrada no próprio dia.';
export const MSG_ADJUNTO_DE_SERVICO = 'O adjunto precisa estar de serviço neste dia.';
export const MSG_FORA_DA_LISTA = 'Alguém da lista não estava de serviço nesse horário. Atualize a lista.';

/** A frase de quem foi guardado como adjunto e hoje saiu por afastamento no dia (6.184): vai à tela, ao reabrir, e ao 400 do envio com ele. */
export const fraseDoAdjuntoQueSaiu = (a: { posto: string; nomeGuerra: string }) => `O adjunto do registro, ${a.posto} ${a.nomeGuerra}, saiu por afastamento. Escolha outro.`;
/** A recusa do envio com o adjunto guardado que saiu: a rota a devolve no campo do adjunto. */
export class RecusaDoAdjuntoQueSaiu extends Recusa {}

export type DeServico = { militarId: string; nome: string; servico: string };
/** Os turnos que cobrem o horário no dia: o que começa no dia e ainda não acabou, e o que começou no dia anterior e passa da meia-noite (fim <= início). */
const COBRE = `((a.data = $2::date and ((t.inicio < t.fim and $3::time >= t.inicio and $3::time < t.fim) or (t.inicio >= t.fim and $3::time >= t.inicio)))
              or (a.data = $2::date - 1 and t.inicio >= t.fim and $3::time < t.fim))`;
/**
 * Quem está afastado no dia da instrução (`$2`) não está de serviço (6.181, item 190: o serviço mantido num afastamento sai da função, como numa permuta): fica fora da lista de presença, do adjunto, de quem
 * pode registrar, do "de serviço hoje" e do quiz. Vale o dia da instrução, e no turno que vira o dia, o dia D.
 */
const SEM_AFASTADO = 'not exists (select 1 from afastamento f where f.militar_id = a.militar_id and f.inicio <= $2::date and f.fim >= $2::date)';
/**
 * Quem estava de serviço na unidade (nas escalas ou no expediente lançado: o serviço é da unidade) no horário do dia, por antiguidade, sem quem saiu da função por um afastamento nesse dia (6.181).
 * Inclui o turno do dia anterior que passa da meia-noite (às 03:00 entra quem está no turno de 19h às 7h que começou ontem).
 */
export async function deServicoNoHorario(c: Consulta, unidadeId: string, data: string, horario: string): Promise<DeServico[]> {
  const { rows } = await c.query<{ militar_id: string; nome: string; servico: string; letra: string; ordem: number; antiguidade: number | null; nome_guerra: string }>(
    `select distinct on (m.id) m.id as militar_id, po.sigla || ' ' || m.nome_guerra as nome, s.nome as servico, t.letra, po.ordem, m.antiguidade, m.nome_guerra
       from alocacao a join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id join militar m on m.id = a.militar_id join posto_grad po on po.id = m.posto_grad_id
      where a.unidade_id = $1 and ${COBRE} and ${SEM_AFASTADO}
      order by m.id`,
    [unidadeId, data, horario],
  );
  return rows
    .map((r) => ({ militarId: r.militar_id, nome: r.nome, servico: `${r.servico} ${r.letra}`, ordem: r }))
    .sort(porAntiguidade)
    .map(({ ordem: _o, ...x }) => x);
}

/**
 * Quem cobre o horário na escala e está afastado no dia da instrução (6.181): saiu da função, como numa permuta. Cada um com o tipo do afastamento (com mais de um que cubra o dia, o de início mais antigo e, no
 * empate, o de menor id: a regra da leitura da Escala do mês) e a guarnição e a função da alocação dele no horário (nulas sem guarnição, quando ele está sem posto); por antiguidade.
 */
export async function sairamPorAfastamento(c: Consulta, unidadeId: string, data: string, horario: string): Promise<SaiuPorAfastamento[]> {
  const { rows } = await c.query<{ militar_id: string; posto: string; nome_guerra: string; afastamento: string; guarnicao: string | null; funcao: string | null; ordem: number; antiguidade: number | null }>(
    `select distinct on (m.id) m.id as militar_id, po.sigla as posto, m.nome_guerra, po.ordem, m.antiguidade, g.nome as guarnicao, fu.nome as funcao,
            (select t2.nome from afastamento f join tipo_afastamento t2 on t2.id = f.tipo_afastamento_id where f.militar_id = m.id and f.inicio <= $2::date and f.fim >= $2::date order by f.inicio, f.id limit 1) as afastamento
       from alocacao a join turno t on t.id = a.turno_id join militar m on m.id = a.militar_id join posto_grad po on po.id = m.posto_grad_id
       left join modelo_guarnicao g on g.id = a.modelo_id left join funcao fu on fu.id = a.funcao_id
      where a.unidade_id = $1 and ${COBRE} and not (${SEM_AFASTADO})
      order by m.id, t.inicio, g.nome`,
    [unidadeId, data, horario],
  );
  return rows
    .map((r) => ({ militarId: r.militar_id, posto: r.posto, nomeGuerra: r.nome_guerra, afastamento: r.afastamento, guarnicao: r.guarnicao, funcao: r.funcao, ordem: { ordem: r.ordem, antiguidade: r.antiguidade, nome_guerra: r.nome_guerra } }))
    .sort(porAntiguidade)
    .map(({ ordem: _o, ...x }) => x);
}
type ComOrdem = { ordem: { ordem: number; antiguidade: number | null; nome_guerra: string } };
const porAntiguidade = (x: ComOrdem, y: ComOrdem) => y.ordem.ordem - x.ordem.ordem || (x.ordem.antiguidade ?? 1e9) - (y.ordem.antiguidade ?? 1e9) || x.ordem.nome_guerra.localeCompare(y.ordem.nome_guerra, 'pt-BR');

/**
 * O dia do calendário em que cai o horário de um registro do dia de serviço `data` (6.204). Antes das 8h, se nenhum turno da unidade que começa em `data` já cobre o horário, é a madrugada seguinte
 * (às 02:00 do serviço do dia 3 é o dia 4); às 7h30, com o turno das 7h já em serviço, é o próprio dia. O quiz não passa por aqui: ele já guarda a data do calendário.
 */
export async function diaDoHorario(c: Consulta, unidadeId: string, data: string, horario: string): Promise<string> {
  if (horario >= '08:00') return data;
  const { rows } = await c.query(
    'select 1 from alocacao a join turno t on t.id = a.turno_id where a.unidade_id = $1 and a.data = $2::date and $3::time >= t.inicio and (t.inicio >= t.fim or $3::time < t.fim) limit 1',
    [unidadeId, data, horario],
  );
  return rows.length ? data : somarDias(data, 1);
}

/** A guarnição do militar no horário (a da alocação dele que cobre o horário na unidade), ou null: é a equipe dele no quiz da instrução (6.118). */
export async function guarnicaoNoHorario(c: Consulta, unidadeId: string, militarId: string, data: string, horario: string): Promise<string | null> {
  const { rows } = await c.query<{ nome: string }>(
    `select g.nome from alocacao a join turno t on t.id = a.turno_id join modelo_guarnicao g on g.id = a.modelo_id
      where a.unidade_id = $1 and a.militar_id = $4 and ${COBRE} order by t.inicio, g.nome limit 1`,
    [unidadeId, data, horario, militarId],
  );
  return rows[0]?.nome ?? null;
}

/**
 * O adjunto guardado no registro que hoje não está de serviço no dia por causa de um afastamento (6.184): o posto e o nome de guerra dele, ou null (sem adjunto, adjunto de serviço, ou fora do dia por outro motivo).
 * Vale o dia da instrução, como o resto: o afastamento que cobre o dia.
 */
export async function adjuntoQueSaiu(c: Consulta, unidadeId: string, data: string, adjuntoId: string | null): Promise<{ posto: string; nomeGuerra: string } | null> {
  if (!adjuntoId || (await deServicoNoDia(c, unidadeId, data)).some((p) => p.militarId === adjuntoId)) return null;
  const { rows } = await c.query<{ posto: string; nome_guerra: string }>(
    `select po.sigla as posto, m.nome_guerra from militar m join posto_grad po on po.id = m.posto_grad_id
      where m.id = $1 and exists (select 1 from afastamento f where f.militar_id = m.id and f.inicio <= $2::date and f.fim >= $2::date)`,
    [adjuntoId, data],
  );
  return rows[0] ? { posto: rows[0].posto, nomeGuerra: rows[0].nome_guerra } : null;
}

/** Quem tem alocação na unidade no dia (ou no turno do dia anterior que ainda vale), sem quem saiu da função por um afastamento no dia (6.181): de quem o adjunto pode ser e quem pode registrar. */
export async function deServicoNoDia(c: Consulta, unidadeId: string, data: string): Promise<PessoaDeServico[]> {
  const { rows } = await c.query<{ militar_id: string; nome: string; ordem: number; antiguidade: number | null; nome_guerra: string }>(
    `select distinct m.id as militar_id, po.sigla || ' ' || m.nome_guerra as nome, po.ordem, m.antiguidade, m.nome_guerra
       from alocacao a join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id join militar m on m.id = a.militar_id join posto_grad po on po.id = m.posto_grad_id
      where a.unidade_id = $1 and (a.data = $2::date or (a.data = $2::date - 1 and t.inicio >= t.fim)) and ${SEM_AFASTADO}`,
    [unidadeId, data],
  );
  return rows.map((r) => ({ militarId: r.militar_id, nome: r.nome, ordem: r })).sort(porAntiguidade).map(({ ordem: _o, ...x }) => x);
}

const militarDaConta = async (c: Consulta, usuarioId: string): Promise<string | null> =>
  (await c.query<{ militar_id: string }>('select militar_id from usuario where id = $1 and ativo', [usuarioId])).rows[0]?.militar_id ?? null;

/** O gestor da unidade, ou quem tinha alocação nela no dia (o que `podeRegistrar` era até a 6.284: o Quiz segue com esta regra, porque conduzir a sala é de quem está de serviço). */
export async function gestorOuDeServico(c: Consulta, unidadeId: string, data: string, usuarioId: string): Promise<boolean> {
  if (await temPapel(c, usuarioId, unidadeId, GESTAO, hojeRecife())) return true;
  const militarId = await militarDaConta(c, usuarioId);
  return !!militarId && (await deServicoNoDia(c, unidadeId, data)).some((p) => p.militarId === militarId);
}

/** O militar tem lotação no dia na unidade ou numa de baixo, e não está afastado nesse dia (6.181: quem manteve o serviço num afastamento saiu da função). */
export async function lotadoNoDia(c: Consulta, militarId: string, unidadeId: string, data: string): Promise<boolean> {
  const { rows } = await c.query(
    `select 1 from rastreio r join unidade u on u.id = r.unidade_id join unidade alvo on alvo.id = $2
      where r.militar_id = $1 and r.desde <= $3::date and (r.ate is null or r.ate >= $3::date) and u.caminho <@ alvo.caminho
        and not exists (select 1 from afastamento f where f.militar_id = r.militar_id and f.inicio <= $3::date and f.fim >= $3::date)
      limit 1`,
    [militarId, unidadeId, data],
  );
  return rows.length > 0;
}

/**
 * Pode registrar a instrução da unidade no dia (6.284): o gestor da unidade; o militar da conta com lotação nesse dia na unidade ou numa de baixo (a mesma regra de quem vê a instrução, pela lotação do dia, não a de hoje);
 * ou quem tinha alocação na unidade no dia (o externo que tirou serviço ali). Quem está afastado no dia não registra pela lotação (6.181: saiu da função).
 */
export async function podeRegistrar(c: Consulta, unidadeId: string, data: string, usuarioId: string): Promise<boolean> {
  if (await temPapel(c, usuarioId, unidadeId, GESTAO, hojeRecife())) return true;
  const militarId = await militarDaConta(c, usuarioId);
  if (!militarId) return false;
  return (await lotadoNoDia(c, militarId, unidadeId, data)) || (await deServicoNoDia(c, unidadeId, data)).some((p) => p.militarId === militarId);
}

type Guardado = { id: string; instrucao_id: string; horario: string; quem_ministrou: string; adjunto_id: string | null; observacao: string | null; registrada_por: string | null; enviada_em: string };
const registroGuardado = async (c: Consulta, unidadeId: string, instrucaoId: string, data: string): Promise<Guardado | null> =>
  (
    await c.query<Guardado>(
      `select a.id, a.instrucao_id, to_char(a.horario, 'HH24:MI') as horario, a.quem_ministrou, a.adjunto_id, a.observacao,
              coalesce(po.sigla || ' ' || mr.nome_guerra, u.nome) as registrada_por, a.enviada_em::text as enviada_em
         from instrucao_aplicacao a left join usuario u on u.id = a.registrada_por left join militar mr on mr.id = u.militar_id left join posto_grad po on po.id = mr.posto_grad_id
        where a.unidade_id = $1 and a.instrucao_id = $2 and a.data = $3::date`,
      [unidadeId, instrucaoId, data],
    )
  ).rows[0] ?? null;

/** A tela do dia: as instruções vigentes, o registro enviado (se há) e a lista (a guardada; ou, com outro horário, a de agora, mantendo os já desmarcados que continuam nela). */
export async function lerAplicacao(c: Consulta, d: { unidadeId: string; data: string; horario: string | null; instrucaoId: string | null; usuarioId: string }): Promise<AplicacaoDoDia> {
  const instrucoes: Instrucao[] = await vigentesNaUnidade(c, d.unidadeId, d.data);
  const instrucaoId = d.instrucaoId && instrucoes.some((i) => i.id === d.instrucaoId) ? d.instrucaoId : (instrucoes[0]?.id ?? null);
  const guardado = instrucaoId ? await registroGuardado(c, d.unidadeId, instrucaoId, d.data) : null;
  const gestor = await temPapel(c, d.usuarioId, d.unidadeId, GESTAO, hojeRecife());
  const registro: RegistroDoAdjunto | null = guardado ? { horario: guardado.horario, quemMinistrou: guardado.quem_ministrou, adjuntoId: guardado.adjunto_id, observacao: guardado.observacao, registradaPor: guardado.registrada_por, enviadaEm: guardado.enviada_em, fotos: await fotosDaAplicacao(c, guardado.id) } : null;
  // o horário da lista: o pedido ou, sem ele, o do registro guardado; sem nenhum, a lista e quem saiu vêm vazios
  const horarioDaLista = d.horario ?? guardado?.horario ?? null;
  const quando = horarioDaLista ? await diaDoHorario(c, d.unidadeId, d.data, horarioDaLista) : d.data;
  const sairam = horarioDaLista ? await sairamPorAfastamento(c, d.unidadeId, quando, horarioDaLista) : [];
  let lista: ItemDaPresenca[] = [];
  const salvos = guardado
    ? (await c.query<{ militar_id: string; nome: string; presente: boolean; motivo: string | null; ordem: number; antiguidade: number | null; nome_guerra: string }>(
        `select p.militar_id, po.sigla || ' ' || m.nome_guerra as nome, p.presente, p.motivo, po.ordem, m.antiguidade, m.nome_guerra
           from instrucao_participacao p join militar m on m.id = p.militar_id join posto_grad po on po.id = m.posto_grad_id where p.aplicacao_id = $1`,
        [guardado.id],
      )).rows
    : [];
  if (guardado && (!d.horario || d.horario === guardado.horario)) {
    // quem saiu da função por um afastamento no dia da instrução vai para o quadro e não volta à lista (6.181, decisão F: a regra vale na leitura, também para o registro já guardado; se o registro for enviado
    // de novo, ele sai dele). Só quem ainda cobre o horário na escala: quem teve o serviço removido pelo afastamento não "saiu da função", e a presença que ele tinha no registro continua
    const naoSaiu = (id: string) => !sairam.some((x) => x.militarId === id);
    lista = salvos.filter((s) => naoSaiu(s.militar_id)).map((s) => ({ militarId: s.militar_id, nome: s.nome, servico: null, presente: s.presente, motivo: s.motivo, ordem: s })).sort(porAntiguidade).map(({ ordem: _o, ...x }) => x);
  } else if (d.horario || guardado) {
    const agora = await deServicoNoHorario(c, d.unidadeId, quando, (d.horario ?? guardado!.horario));
    lista = agora.map((p) => {
      const antes = salvos.find((s) => s.militar_id === p.militarId);
      return { militarId: p.militarId, nome: p.nome, servico: p.servico, presente: antes ? antes.presente : true, motivo: antes && !antes.presente ? antes.motivo : null };
    });
  }
  return {
    // fora da gestão, só até o fim do dia de serviço (6.117, 6.204), com registro ou sem ele
    data: d.data, instrucoes, instrucaoId, podeCorrigir: gestor || noDiaDeServico(d.data), podeApagarFoto: await podeApagarFoto(c, d.usuarioId, d.unidadeId),
    deServicoNoDia: await deServicoNoDia(c, d.unidadeId, d.data), registro, lista,
    ...(quando !== d.data ? { diaDoHorario: quando } : {}),
    sairamPorAfastamento: sairam, adjuntoQueSaiu: await adjuntoQueSaiu(c, d.unidadeId, d.data, guardado?.adjunto_id ?? null),
  };
}

/** Grava (ou substitui) o registro, a lista inteira e as fotos, numa transação. Quem não é gestor só registra e corrige no dia de serviço da aplicação (das 8h às 8h, hora de Recife). Recusa com a frase: adjunto que não estava de serviço, participante fora da lista, outro dia, correção atrasada, sem foto. */
export async function gravarAplicacao(tx: Consulta, unidadeId: string, usuarioId: string, d: NovoRegistroDoAdjunto, gestor: boolean): Promise<void> {
  const instrucao = (await tx.query<{ unidade_id: string; inicio: string; fim: string }>("select unidade_id, to_char(inicio, 'YYYY-MM-DD') as inicio, to_char(fim, 'YYYY-MM-DD') as fim from instrucao where id = $1", [d.instrucaoId])).rows[0];
  if (!instrucao || !(await cadeiaDaUnidade(tx, unidadeId)).some((u) => u.id === instrucao.unidade_id)) throw new Recusa('Instrução não encontrada.');
  if (d.data < instrucao.inicio || d.data > instrucao.fim) throw new Recusa('Esta instrução não está vigente neste dia.');
  const existente = await registroGuardado(tx, unidadeId, d.instrucaoId, d.data);
  const noPrazo = noDiaDeServico(d.data);
  if (existente && !gestor && !noPrazo && hojeRecife() > d.data) throw new Recusa(MSG_CORRIGIR_ATE_O_FIM_DO_DIA);
  if (!gestor && !noPrazo) throw new Recusa(MSG_SO_NO_PROPRIO_DIA);
  if (d.adjuntoId && !(await deServicoNoDia(tx, unidadeId, d.data)).some((p) => p.militarId === d.adjuntoId)) {
    // o adjunto que o registro já guardava e saiu por afastamento: a frase que a tela mostra ao reabrir (6.184)
    const saiu = existente?.adjunto_id === d.adjuntoId ? await adjuntoQueSaiu(tx, unidadeId, d.data, d.adjuntoId) : null;
    throw saiu ? new RecusaDoAdjuntoQueSaiu(fraseDoAdjuntoQueSaiu(saiu)) : new Recusa(MSG_ADJUNTO_DE_SERVICO);
  }
  const naLista = new Set((await deServicoNoHorario(tx, unidadeId, await diaDoHorario(tx, unidadeId, d.data, d.horario), d.horario)).map((p) => p.militarId));
  if (d.participacao.some((p) => !naLista.has(p.militarId))) throw new Recusa(MSG_FORA_DA_LISTA);
  const aplicacaoId = (
    await tx.query<{ id: string }>(
      `insert into instrucao_aplicacao (instrucao_id, unidade_id, data, horario, quem_ministrou, adjunto_id, registrada_por, observacao) values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (instrucao_id, unidade_id, data) do update set horario = excluded.horario, quem_ministrou = excluded.quem_ministrou, adjunto_id = excluded.adjunto_id, registrada_por = excluded.registrada_por, observacao = excluded.observacao, enviada_em = now()
       returning id`,
      [d.instrucaoId, unidadeId, d.data, d.horario, d.quemMinistrou, d.adjuntoId, usuarioId, d.observacao?.trim() || null],
    )
  ).rows[0]!.id;
  // por último, para as outras recusas virem antes: sem foto, o registro inteiro é desfeito
  await anexarFotos(tx, unidadeId, usuarioId, aplicacaoId, d.fotos);
  await tx.query('delete from instrucao_participacao where aplicacao_id = $1', [aplicacaoId]);
  for (const p of d.participacao) {
    await tx.query('insert into instrucao_participacao (aplicacao_id, militar_id, presente, motivo) values ($1, $2, $3, $4)', [aplicacaoId, p.militarId, p.presente, p.presente ? null : p.motivo?.trim() || null]);
  }
}
