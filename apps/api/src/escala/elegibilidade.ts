// Quem pode ocupar uma vaga da escala (telas: "Escolher militar"). As regras de choque, CNH e voluntariado vêm do motor
// (`pacotes/dominio`); aqui o banco é traduzido para o que o motor recebe (matrícula = id do militar, serviço = nome, turno = letra).
import { MSG_BLOCO_DE_PJES, MSG_DESCANSO_DO_PJES, type Candidato, type Candidatos, type CandidatoEmChoque, type ChoqueDoCandidato } from 'contratos';
import {
  chaveAloc,
  cnhParaEscala,
  motivoDaCnh,
  compararAntiguidade,
  detectarChoques,
  diasDoMes,
  ehOficialPeloQuadro,
  motivoDaJornada,
  turnoCoberto,
  unirFaixas,
  type Faixa,
  violacoesDiariaUnica,
  type AlocChoque,
  type QuemTira,
  type Militar,
} from 'dominio';
import { CADASTRO, temPapel } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { parametroEmVigor } from '../cadastros/configuracoes.ts';
import { ehDoPapelSql } from '../cadastros/servico-do-papel.ts';
import { vinculosDaEscala } from '../cadastros/escalas.ts';
import { versaoNoMes } from '../cadastros/guarnicoes-regras.ts';
import { novoMemoDoPedido, versoesDasGuarnicoes, versoesEmVigor, type MemoDoPedido } from '../cadastros/guarnicoes.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { hojeRecife, somarDias } from '../datas.ts';
import { alocacoesDaJanela, type AlocacaoDaJanela, horariosDaUnidade, type HorariosDeChoque, type JanelaLida, nomeNoMotor, type ServicoNoChoque, somarOutrasUnidades, type Tipo } from './horarios.ts';
import { noAlcanceNoDia, noAlcanceNoPeriodo } from './alcance-de-escalas.ts';
import { foraDoDiaDaEquipe, lerCiclo, novosCiclosLidos, type CiclosLidos } from './ciclo-do-mes.ts';
import { cotasDeSaldo } from './cota-de-saldo.ts';
import { extrasDoMesDe, tipoExtraDaFaixa, tiposExtrasDaFaixa } from './extras-do-mes.ts';
import { voluntariadoDoMesDe } from './voluntariado-do-candidato.ts';
import { nomeDaVaga } from './vagas.ts';

/**
 * `tirarDoExpediente` (6.38): o escalante decidiu pôr o serviço por cima do expediente do dia; vale só para o serviço cadastrado com a opção.
 * `ignorarAfastamento` (6.70): o painel do dia da Grade escala quem está afastado depois do aviso; só o afastamento deixa de recusar, as outras regras continuam.
 * `ignorarAlocacoes` (6.85): as alocações que a busca de choques deixa de fora. A permuta troca o dono de duas alocações e confere o novo dono: o serviço que ele assume (e o que deixou, já do colega)
 * não pode contar como choque.
 */
export type VagaConsultada = { /** nulo: o serviço sem escala (6.106), com os turnos em `turnos` */ escalaId: string | null; /** os turnos já lidos (o serviço sem escala não tem escala de onde ler); a faixa pedida os filtra */ turnos?: TurnoDaFaixa[]; /** 6.98.4: a unidade do mês (a dona da escala ou uma abaixo dela): os candidatos, os choques, os horários e a cota são os dela */ unidadeId: string; data: string; inicio: string; fim: string; guarnicaoId: string | null; funcaoId: string | null; tirarDoExpediente?: boolean; ignorarAfastamento?: boolean; ignorarAlocacoes?: string[] };

/** `consideraVoluntariado` (6.174, RN-141): a opção do cadastro do serviço; decide se quem não marcou o horário fica "sem voluntariado" neste turno. Nenhuma regra de voluntariado olha o tipo nem o nome do serviço. */
export type TurnoDaFaixa = { turnoId: string; servicoId: string; nome: string; /** a cor do cadastro do serviço (6.260): a etiqueta da placa */ cor?: string; donaSigla: string; tipo: Tipo; letra: 'A' | 'B' | 'C'; inicio: string; fim: string; tira: boolean; consideraVoluntariado: boolean; /** 6.265 (RN-174): a marca "Quem tira" do serviço: a jornada do militar contra ela decide a recusa, e não o nome do serviço */ quemTira: QuemTira; /** 6.300: é o serviço do rodízio das equipes na unidade (hoje o Pronto) */ rodizio: boolean; /** 6.307.2: cumpre algum dos três papéis (rodízio, administrativo ou operacional) na unidade; só o serviço sem escala o traz (a aba Ordinário) */ dePapel?: boolean };
export const MSG_EXTERNO_SO_EM_OPERACOES = 'Militar externo só entra em operações.';

/**
 * De onde o militar vem: lotado na unidade; no alcance da competência Escalas dela (6.95), que entra em qualquer serviço; ou trazido pelo vínculo (6.33), só nos serviços extras (PJES e Diária)
 * lançados à mão (6.36, 6.64), e a pré-escala e as distribuições automáticas nunca o põem.
 */
export type OrigemDoCandidato = 'unidade' | 'alcance' | 'externo';
/** `externo`: o mesmo que `origem === 'externo'`. */
/** O que choca com o militar num turno: as alocações dele que se sobrepõem e se o expediente também (6.38). */
/** `expedienteLancado`: o expediente que a pré-escala lançou (sem escala) está entre o que choca; só um serviço que tira do expediente o tira (6.40). */
export type Conflito = {
  alocacoes: AlocacaoDaJanela[]; expediente: boolean; expedienteLancado?: AlocacaoDaJanela;
  /** 6.108: nenhum horário se cruza, só falta o descanso depois do PJES (`descanso`) ou os PJES colados passam de 24h (`bloco`); com sobreposição junto, null */
  descanso: 'descanso' | 'bloco' | null;
};
/**
 * 6.324 (RN-87): as regras que a permuta pode relevar, cada uma com a sua chave na unidade. Relevada, a regra deixa de barrar e o motivo dela vai para `relevados`; a conferência segue para as próximas.
 * Choque de horário, militar ativo, "já escalado neste horário", oficial pelo quadro, externo no ordinário e o dia da equipe nunca são relevados.
 */
export type RegraRelevavel = 'afastamento' | 'cnh' | 'voluntario_pjes' | 'diaria_unica' | 'descanso_pjes' | 'jornada' | 'lotacao';
export type Avaliado = {
  /** 6.174: `true` quando nenhum turno da faixa considera o voluntariado ou quando o militar cobre a faixa (`turnoCoberto`, com a flexibilidade); o "já escalado" também o tem, para o Acumulando */
  voluntario: boolean;
  externo: boolean; origem: OrigemDoCandidato; candidato: Omit<Candidato, 'servicos'>; militarMotivo: string | null; porTurno: { turno: TurnoDaFaixa; motivo: string | null; conflito?: Conflito; /** 6.324: os motivos do turno que a opção `relevar` deixou passar (jornada, voluntário PJES, descanso, diária) */ relevados: string[] }[];
  /** 6.324: os motivos do militar que a opção `relevar` deixou passar (a lotação, o afastamento, a CNH) */
  relevados: string[];
  antig: number | null; postoOrdem: number; cnh: string[]; lotacaoUnidadeId: string;
  /** o quadro de motoristas e a CNH do cadastro (`cnh`, acima, já é a que vale para escala): com eles o motivo da CNH de uma vaga é o mesmo de quem a avalia (6.198) */
  habilitacao: { motorista: boolean; cnh: string[] };
  /** a alocação que a pré-escala pôs neste turno sem guarnição (6.40) e o turno dela */
  noTurno?: { alocacaoId: string; turnoId: string };
  /** 6.234: a faixa só tem turnos do Pronto e todos caem num dia de outra equipe (só com a opção `equipeDoDia`); a lista não o conta em "Ficaram de fora" */
  foraDoDiaDaEquipe: boolean;
};

export const NAO_LOTADO = 'Não está lotado na seção neste dia';
/** O choque com o expediente do Adm (o militar está de expediente no horário): o serviço que pode tirá-lo de lá tem o botão de resolver (6.38). */
export const DE_EXPEDIENTE = 'De expediente neste dia';
/** 6.108: o descanso depois do PJES (RN-24) tem motivos próprios, em vez de "Choque de horário": nenhum horário se cruza. */
export const DESCANSO_DO_PJES = MSG_DESCANSO_DO_PJES;
export const BLOCO_DE_PJES = MSG_BLOCO_DE_PJES;
// sufixo do nome da candidata no motor (ver mais abaixo): nunca é igual ao nome de um serviço cadastrado
const NOVA = ' (nova)';
export const JA_ESCALADO = 'Já escalado neste horário';
/** 6.234 (RN-167): o militar do Pronto só tira o turno do Pronto no dia da equipe dele; no dia de outra equipe a lista o esconde (sem contá-lo em "Ficaram de fora"). */
export const FORA_DO_DIA_DA_EQUIPE = 'Não é o dia da equipe';
/** O motivo "só falta marcar o horário": é a última conferência de cada turno, então ele quer dizer que todas as outras regras passaram. */
export const SEM_VOLUNTARIADO = 'Não marcou voluntariado neste horário';

import { MOTIVO_OFICIAL } from './quadros-da-escala.ts';

const PESO_DA_ORIGEM: Record<OrigemDoCandidato, number> = { unidade: 0, alcance: 1, externo: 2 };

/** As leituras que valem para o mês inteiro (6.103, o mapa do lote): `avaliarFaixa` recorta o dia delas em vez de ler de novo. */
export type LeiturasDoMes = {
  /** a população lida; o dia com um candidato fora dela é lido como sempre */
  ids: Set<string>;
  /** lidas uma vez; cada dia usa uma cópia (os serviços de outras unidades e a candidata entram nelas) */
  regras: HorariosDeChoque;
  flexibilidadeMin: number;
  /** `${militarId}|${data}` */
  afastados: Set<string>;
  /** `${militarId}|${data}`, do primeiro dia do mês ao primeiro do seguinte */
  disponibilidade: Map<string, Faixa[]>;
  /** do último dia do mês anterior ao primeiro do seguinte */
  alocacoes: AlocacaoDaJanela[];
};

/** A flexibilidade do voluntariado em vigor no mês, em minutos. */
const flexibilidadeDoMes = async (c: Consulta, unidadeId: string, mes: string) => Number(await parametroEmVigor(c, unidadeId, 'FLEXIBILIDADE_VOLUNTARIADO_HORAS', mes)) * 60;

const disponibilidadeEntre = async (c: Consulta, ids: string[], de: string, ate: string): Promise<Map<string, Faixa[]>> => {
  const mapa = new Map<string, Faixa[]>();
  if (!ids.length) return mapa;
  const { rows } = await c.query<{ militar_id: string; data: string; inicio_min: number; fim_min: number }>(
    "select militar_id, to_char(data, 'YYYY-MM-DD') as data, inicio_min, fim_min from disponibilidade where militar_id = any($1) and data between $2::date and $3::date",
    [ids, de, ate],
  );
  for (const r of rows) mapa.set(`${r.militar_id}|${r.data}`, [...(mapa.get(`${r.militar_id}|${r.data}`) ?? []), { inicio: r.inicio_min, fim: r.fim_min }]);
  return mapa;
};

/** Tudo o que `avaliarFaixa` lê por dia e vale para o mês: de quem pode ser candidato em algum dia (a unidade, o alcance e os trazidos), numa leitura de cada coisa. */
export async function lerLeiturasDoMes(c: Consulta, unidadeId: string, mes: string): Promise<LeiturasDoMes> {
  const dias = diasDoMes(mes);
  const primeiro = dias[0]!;
  const ultimo = dias.at(-1)!;
  const ids = (
    await c.query<{ militar_id: string }>(
      `select l.militar_id from rastreio l where (l.unidade_id = $1 or ${noAlcanceNoPeriodo('l.unidade_id', 1, 2, 3)}) and l.desde <= $3::date and (l.ate is null or l.ate >= $2::date)
       union select ve.militar_id from vinculo_externo ve where ve.unidade_id = $1 and ve.desde <= $3::date and (ve.ate is null or ve.ate >= $2::date)`,
      [unidadeId, primeiro, ultimo],
    )
  ).rows.map((r) => r.militar_id);
  const regras = await horariosDaUnidade(c, unidadeId, mes);
  const flexibilidadeMin = await flexibilidadeDoMes(c, unidadeId, mes);
  const periodos = ids.length
    ? (
        await c.query<{ militar_id: string; inicio: string; fim: string }>(
          "select militar_id, to_char(inicio, 'YYYY-MM-DD') as inicio, to_char(fim, 'YYYY-MM-DD') as fim from afastamento where militar_id = any($1) and inicio <= $3::date and fim >= $2::date",
          [ids, primeiro, ultimo],
        )
      ).rows
    : [];
  const afastados = new Set(periodos.flatMap((a) => dias.filter((d) => a.inicio <= d && a.fim >= d).map((d) => `${a.militar_id}|${d}`)));
  const disponibilidade = await disponibilidadeEntre(c, ids, primeiro, somarDias(ultimo, 1));
  const alocacoes = await alocacoesDaJanela(c, ids, somarDias(primeiro, -1), somarDias(ultimo, 1), unidadeId);
  return { ids: new Set(ids), regras, flexibilidadeMin, afastados, disponibilidade, alocacoes };
}

/** As regras do mês para um dia: o dia mexe nelas (os serviços de fora e a candidata), e o mês não pode mudar por isso. */
const copiaDasRegras = (r: HorariosDeChoque): HorariosDeChoque => ({
  horarios: { ...r.horarios }, tipos: { ...r.tipos }, tiramDoExpediente: [...r.tiramDoExpediente], lidos: r.lidos,
  descansoDoPjes: { pjes: [...r.descansoDoPjes.pjes], ordinarios: [...r.descansoDoPjes.ordinarios] }, administrativoIds: new Set(r.administrativoIds),
});

/**
 * Os turnos da faixa (de início e fim iguais) nos serviços que a escala tem para a unidade. O serviço que vale para a unidade é o do mês (`servico_em_vigor` arredonda a data para o mês): a resposta é a
 * mesma em todo dia do mês, e quem avalia o mês inteiro (o mapa do lote, 6.215) a lê uma vez e a passa em `VagaConsultada.turnos`.
 */
export async function turnosDaFaixa(c: Consulta, escalaId: string | null, unidadeId: string, inicio: string, fim: string, data: string): Promise<TurnoDaFaixa[]> {
  return (
    await c.query<{ id: string; servico_id: string; nome: string; cor: string; dona: string; tipo: Tipo; tira: boolean; considera: boolean; quem_tira: QuemTira; rodizio: boolean; letra: 'A' | 'B' | 'C'; inicio: string; fim: string }>(
      // 6.300: o serviço do rodízio é o da unidade da escala ($4), e não o nome
      `select t.id, s.id as servico_id, s.nome, s.cor, d.sigla as dona, s.tipo, s.tira_do_expediente as tira, s.considera_voluntariado as considera, s.quem_tira, ${ehDoPapelSql('rodizio', 's.id', '$4')} as rodizio, t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim
         from servicos_da_escala($1, $4, $5::date) es join servico s on s.id = es.servico_id join unidade d on d.id = s.unidade_id join turno t on t.servico_id = s.id
        where t.inicio = $2::time and t.fim = $3::time order by es.ordem, t.letra`,
      [escalaId, inicio, fim, unidadeId, data],
    )
  ).rows.map((t): TurnoDaFaixa => ({ turnoId: t.id, servicoId: t.servico_id, nome: t.nome, cor: t.cor, donaSigla: t.dona, tipo: t.tipo, letra: t.letra, inicio: t.inicio, fim: t.fim, tira: t.tira, consideraVoluntariado: t.considera, quemTira: t.quem_tira, rodizio: t.rodizio }));
}

/**
 * Avalia, para uma faixa e um dia, cada militar da unidade, do alcance da competência Escalas dela (6.95) e os trazidos: o motivo de não poder (ou nulo) e, por turno da faixa, o motivo de cada turno.
 * `soDaUnidade`: sem o alcance (a pré-escala do Pronto segue as equipes da própria unidade). `doMes`: as leituras do mês já feitas (6.103); o resultado é o mesmo de ler no dia.
 */
export async function avaliarFaixa(c: Consulta, v: VagaConsultada, somenteMilitar?: string, opcoes: { soDaUnidade?: boolean; doMes?: LeiturasDoMes; /** a CNH da vaga já lida por quem avalia o mês inteiro (6.187): não se busca a composição de novo a cada dia */ cnhExigida?: string | null; /** as guarnições que o pedido já leu (6.213): a CNH da vaga e a conferência de quem acumula leem uma vez só */ memo?: MemoDoPedido; /** as alocações dos militares que o pedido já leu (6.215): a janela do dia sai delas, sem ir ao banco */ janela?: JanelaLida; /** 6.234 (RN-167): os ciclos que o pedido já leu. Com ela, o militar do Pronto só tem o turno do Pronto no dia da equipe dele; sem ela, a regra não vale (a gravação, o Desfazer, a permuta e a pré-escala não a usam) */ equipeDoDia?: CiclosLidos; /** 6.324 (RN-87): as regras que a permuta releva (cada uma com a chave ligada na unidade); a conferência segue e o motivo vai para `relevados` */ relevar?: ReadonlySet<RegraRelevavel>; /** 6.324: só com `somenteMilitar`: o militar de qualquer lotação que cubra o dia entra no pool, como do alcance; com `lotacao` relevada, "não lotado na seção" vira relevado em vez de barrar */ deQualquerLotacao?: boolean } = {}): Promise<{ turnos: TurnoDaFaixa[]; avaliados: Avaliado[] }> {
  const unidadeId = v.unidadeId;
  const turnos = v.turnos?.filter((t) => t.inicio === v.inicio && t.fim === v.fim) ?? (await turnosDaFaixa(c, v.escalaId, unidadeId, v.inicio, v.fim, v.data));

  // quem tem lotação na seção ou no alcance dela (6.95, o que vale no dia da vaga) em algum momento do mês da vaga (ou só o militar pedido)
  // (uma consulta só, com o alcance e os externos em `union all`: o painel do dia conta as consultas)
  // os externos: militares de outra unidade que o gestor trouxe (vinculo_externo) e cujo vínculo vale em algum dia do mês da vaga. Os dados dele (jornada, situação,
  // quadro) são do período de rastreio que vale no dia, na lotação dele; a equipe é a Externa do cadastro (a única, da corporação, 6.64); `lotado_no_dia` é o vínculo cobrir o dia
  const pool = (
    await c.query<{
      id: string; matricula: string; nome_guerra: string; ativo: boolean; situacao: string; motorista: boolean; cnh: string[]; voluntario_pjes: boolean; posto: string; posto_ordem: number; antiguidade: number | null;
      jornada: 'pronto' | 'adm'; equipe: string | null; equipe_id: string | null; lotado_no_dia: boolean; quadro: string | null; origem: OrigemDoCandidato; lotacao_unidade: string; lotacao_sigla: string | null; so_de_fora: boolean;
    }>(
      `select m.id, m.matricula, m.nome_guerra, sm.escalavel as ativo, sm.nome as situacao, m.motorista, m.cnh, m.voluntario_pjes, p.sigla as posto, p.ordem as posto_ordem, m.antiguidade, l.jornada, e.nome as equipe, l.equipe_id, q.sigla as quadro,
              (l.desde <= $2::date and (l.ate is null or l.ate >= $2::date)) as lotado_no_dia, 'unidade' as origem, l.unidade_id as lotacao_unidade, null as lotacao_sigla, false as so_de_fora
         from militar m join posto_grad p on p.id = m.posto_grad_id
         join rastreio l on l.militar_id = m.id and l.unidade_id = $1
         left join equipe e on e.id = l.equipe_id
         join situacao_militar sm on sm.id = l.situacao_id
         left join quadro q on q.id = l.quadro_id
        where ($3::uuid is null or m.id = $3)
          and l.desde <= (date_trunc('month', $2::date) + interval '1 month' - interval '1 day')::date
          and (l.ate is null or l.ate >= date_trunc('month', $2::date)::date)
       union all
       select m.id, m.matricula, m.nome_guerra, sm.escalavel as ativo, sm.nome as situacao, m.motorista, m.cnh, m.voluntario_pjes, p.sigla as posto, p.ordem as posto_ordem, m.antiguidade, l.jornada, e.nome as equipe, l.equipe_id, q.sigla as quadro,
              (l.desde <= $2::date and (l.ate is null or l.ate >= $2::date)) as lotado_no_dia, 'alcance' as origem, l.unidade_id as lotacao_unidade, un.sigla as lotacao_sigla, not (${noAlcanceNoDia('l.unidade_id', 1, 2)}) as so_de_fora
         from militar m join posto_grad p on p.id = m.posto_grad_id
         join rastreio l on l.militar_id = m.id and l.unidade_id <> $1
         join unidade un on un.id = l.unidade_id
         left join equipe e on e.id = l.equipe_id
         join situacao_militar sm on sm.id = l.situacao_id
         left join quadro q on q.id = l.quadro_id
        where not $4::boolean and ($3::uuid is null or m.id = $3)
          and l.desde <= (date_trunc('month', $2::date) + interval '1 month' - interval '1 day')::date
          and (l.ate is null or l.ate >= date_trunc('month', $2::date)::date)
          and (${noAlcanceNoDia('l.unidade_id', 1, 2)} or ($5::boolean and $3::uuid is not null and l.desde <= $2::date and (l.ate is null or l.ate >= $2::date)))
       union all
       select m.id, m.matricula, m.nome_guerra, sm.escalavel as ativo, sm.nome as situacao, m.motorista, m.cnh, m.voluntario_pjes, p.sigla as posto, p.ordem as posto_ordem, m.antiguidade,
              l.jornada, (select ex.nome from equipe ex where ex.tipo = 'externa' limit 1) as equipe, null::uuid as equipe_id, q.sigla as quadro, (ve.desde <= $2::date and (ve.ate is null or ve.ate >= $2::date)) as lotado_no_dia, 'externo' as origem, l.unidade_id as lotacao_unidade, null as lotacao_sigla, false as so_de_fora
         from vinculo_externo ve
         join militar m on m.id = ve.militar_id join posto_grad p on p.id = m.posto_grad_id
         join lateral (select r.* from rastreio r where r.militar_id = m.id
                        order by (r.desde <= $2::date and (r.ate is null or r.ate >= $2::date)) desc, r.desde desc limit 1) l on true
         join situacao_militar sm on sm.id = l.situacao_id
         left join quadro q on q.id = l.quadro_id
        where ve.unidade_id = $1 and ($3::uuid is null or m.id = $3)
          and ve.desde <= (date_trunc('month', $2::date) + interval '1 month' - interval '1 day')::date
          and (ve.ate is null or ve.ate >= date_trunc('month', $2::date)::date)`,
      [unidadeId, v.data, somenteMilitar ?? null, !!opcoes.soDaUnidade, !!opcoes.deQualquerLotacao],
    )
  ).rows;
  // um militar com duas linhas (duas lotações no mês, ou lotado e trazido) vale pela que cobre o dia e, entre elas, a unidade antes do alcance e o alcance antes do vínculo (quem está no alcance não é externo)
  // quem só entrou por `deQualquerLotacao` (6.324) pesa mais que o vínculo externo: o externo continua externo, e o serviço ordinário continua fora do alcance dele
  const peso = (m: (typeof pool)[number]) => (m.lotado_no_dia ? 0 : 3) + PESO_DA_ORIGEM[m.origem] + (m.so_de_fora ? 2 : 0);
  const porMilitar = new Map<string, (typeof pool)[number]>();
  for (const m of pool) {
    const ja = porMilitar.get(m.id);
    if (!ja || peso(m) < peso(ja)) porMilitar.set(m.id, m);
  }
  // as telas de praças só pegam quem não é oficial (o QBMG e quem está sem quadro), pelo quadro do período que vale no dia; o militar pedido pelo id passa (e recebe o motivo)
  const militares = [...porMilitar.values()].filter((m) => somenteMilitar !== undefined || !ehOficialPeloQuadro(m.quadro));
  const ids = militares.map((m) => m.id);
  const doMes = opcoes.doMes && ids.every((id) => opcoes.doMes!.ids.has(id)) ? opcoes.doMes : null;
  const doDia = new Set(ids);

  const afastados = doMes
    ? new Set(ids.filter((id) => doMes.afastados.has(`${id}|${v.data}`)))
    : new Set(
        ids.length
          ? (await c.query<{ militar_id: string }>('select militar_id from afastamento where militar_id = any($1) and inicio <= $2::date and fim >= $2::date', [ids, v.data])).rows.map((r) => r.militar_id)
          : [],
      );
  const regras = doMes ? copiaDasRegras(doMes.regras) : await horariosDaUnidade(c, unidadeId, v.data.slice(0, 7));
  const { horarios, tipos } = regras;

  // as alocações do dia anterior ao seguinte (o turno que passa da meia-noite pega o dia vizinho): as dos serviços da seção e, desde a 6.37, as de todas as outras unidades
  // (o choque vale em qualquer unidade; o serviço de fora entra com a sigla: "Pronto (2ª SB)"). As do mês vêm em cópia: o nome do serviço muda ao entrar nas regras
  const anterior = somarDias(v.data, -1);
  const seguinte = somarDias(v.data, 1);
  const janela = doMes
    ? doMes.alocacoes.filter((a) => a.data >= anterior && a.data <= seguinte && doDia.has(a.militarId)).map((a) => ({ ...a }))
    : await alocacoesDaJanela(c, ids, anterior, seguinte, unidadeId, opcoes.janela);
  const todas = janela.filter((a) => !v.ignorarAlocacoes?.includes(a.id));
  somarOutrasUnidades(regras, todas);
  const porChave = new Map(todas.map((a) => [chaveAloc({ mat: a.militarId, dia: a.data, servico: a.servico, turno: a.letra }), a] as const));
  // a disponibilidade lançada no dia e no dia seguinte (o turno pertence ao dia em que começa; o que passa da meia-noite usa o dia seguinte)
  const disponibilidade = doMes ? doMes.disponibilidade : await disponibilidadeEntre(c, ids, v.data, seguinte);
  // flexibilidade do voluntariado (horas cheias que podem faltar nas pontas do turno), em vigor no mês da vaga; só afrouxa o voluntariado
  const flexibilidadeMin = doMes ? doMes.flexibilidadeMin : await flexibilidadeDoMes(c, unidadeId, v.data.slice(0, 7));

  let exigida: string | null = opcoes.cnhExigida ?? null;
  if (opcoes.cnhExigida === undefined && v.guarnicaoId && v.funcaoId) {
    const mesDaVaga = v.data.slice(0, 7);
    // sem o memo do pedido, só a versão do mês da vaga (6.215); com ele, a história que ele já guarda
    const versoesDaVaga = opcoes.memo ? await versoesDasGuarnicoes(c, [v.guarnicaoId], opcoes.memo) : await versoesEmVigor(c, [v.guarnicaoId], mesDaVaga, mesDaVaga);
    const versao = versaoNoMes(versoesDaVaga.get(v.guarnicaoId) ?? [], mesDaVaga);
    exigida = versao?.composicao.find((f) => f.funcaoId === v.funcaoId)?.cnhExigida ?? null;
  }

  // 6.174: a faixa considera o voluntariado quando algum serviço dela o considera (a opção do cadastro, e não o tipo)
  const faixaConsidera = turnos.some((t) => t.consideraVoluntariado);
  // 6.234 (RN-167): só com a opção e só numa faixa com turno do Pronto, o ciclo de cada lotação do Pronto com equipe é lido (uma vez por unidade e mês no pedido)
  // o rodízio das equipes é do serviço do rodízio da unidade (hoje o Pronto; 6.300): a marca "Quem tira" é sobre a jornada de quem pode tirar o serviço (RN-174), e não sobre qual serviço segue o rodízio
  const ehTurnoDoPronto = (t: TurnoDaFaixa) => t.tipo === 'ordinario' && t.rodizio;
  const ciclos = new Map<string, Awaited<ReturnType<typeof lerCiclo>>>();
  if (opcoes.equipeDoDia && turnos.some(ehTurnoDoPronto)) {
    const unidades = [...new Set(militares.filter((m) => m.jornada === 'pronto' && m.equipe_id).map((m) => m.lotacao_unidade))];
    const lidos = await Promise.all(unidades.map((u) => lerCiclo(c, opcoes.equipeDoDia!, u, v.data.slice(0, 7))));
    unidades.forEach((u, i) => ciclos.set(u, lidos[i]!));
  }
  const avaliados = militares.map((m): Avaliado => {
    // o voluntariado do militar nesta faixa: uma vez por militar, antes dos retornos antecipados (o "já escalado" também o tem, para o Acumulando)
    const voluntario = !faixaConsidera || turnoCoberto((dia) => unirFaixas(disponibilidade.get(`${m.id}|${dia}`) ?? []), v.data, v.inicio, v.fim, flexibilidadeMin);
    const base = { militarId: m.id, posto: m.posto, nomeGuerra: m.nome_guerra, matricula: m.matricula, equipe: m.equipe, jornada: m.jornada, ...(m.origem === 'alcance' ? { unidade: m.lotacao_sigla! } : {}) };
    const externo = m.origem === 'externo';
    // 6.234: quem já tem alocação neste turno do Pronto neste dia fica como está (Já escalado, Acumulando, movível); a regra vale para o turno em que ele ainda não está
    const ciclo = m.jornada === 'pronto' ? ciclos.get(m.lotacao_unidade) : undefined;
    const jaNoTurno = ciclo ? new Set(todas.filter((a) => a.militarId === m.id && a.data === v.data && a.inicio === v.inicio && a.fim === v.fim).map((a) => a.turnoId)) : null;
    const foraDoDia = (t: TurnoDaFaixa) => !!ciclo && ehTurnoDoPronto(t) && foraDoDiaDaEquipe(ciclo, m.equipe_id, v.data) && !jaNoTurno!.has(t.turnoId);
    // o Saldo (do Adm, no horário do Pronto) não conta: quem é do Pronto nunca o tira, e não é ele que o mantém na lista
    const soSaldo = (t: TurnoDaFaixa) => t.tipo === 'ordinario' && t.quemTira === 'adm';
    const foraDoDiaDaEquipeNaFaixa = !!ciclo && turnos.some(foraDoDia) && turnos.every((t) => foraDoDia(t) || soSaldo(t));
    let noTurno: AlocacaoDaJanela | undefined;
    // 6.324: o que a opção `relevar` deixou passar no militar; num turno, a lista é a do turno
    const relevadosDoMilitar: string[] = [];
    const pronto = (militarMotivo: string | null, porTurno: Avaliado['porTurno'] = []): Avaliado => ({ relevados: relevadosDoMilitar, voluntario, externo, origem: m.origem, candidato: base, militarMotivo, porTurno, antig: m.antiguidade, postoOrdem: m.posto_ordem, cnh: cnhParaEscala(m), habilitacao: { motorista: m.motorista, cnh: m.cnh }, lotacaoUnidadeId: m.lotacao_unidade, foraDoDiaDaEquipe: foraDoDiaDaEquipeNaFaixa, ...(noTurno ? { noTurno: { alocacaoId: noTurno.id, turnoId: noTurno.turnoId } } : {}) });
    if (!m.lotado_no_dia) return pronto(NAO_LOTADO);
    // 6.324: quem só entrou no pool por ter lotação em outra unidade no dia (`deQualquerLotacao`) só passa com a lotação relevada, e o motivo vai para os relevados
    if (m.so_de_fora) {
      if (!opcoes.relevar?.has('lotacao')) return pronto(NAO_LOTADO);
      relevadosDoMilitar.push(NAO_LOTADO);
    }
    if (ehOficialPeloQuadro(m.quadro)) return pronto(MOTIVO_OFICIAL);
    if (!m.ativo) return pronto(m.situacao);
    if (afastados.has(m.id) && !v.ignorarAfastamento) {
      if (!opcoes.relevar?.has('afastamento')) return pronto('Afastado');
      relevadosDoMilitar.push('Afastado');
    }
    const motivoCnh = exigida ? motivoDaCnh(m, exigida) : null;
    if (motivoCnh) {
      if (!opcoes.relevar?.has('cnh')) return pronto(motivoCnh);
      relevadosDoMilitar.push(motivoCnh);
    }
    const dele = todas.filter((a) => a.militarId === m.id);
    // quem já está neste horário: "Já escalado". Exceção (6.40): numa vaga de guarnição, quem a pré-escala pôs neste turno desta escala sem guarnição não é "já escalado": é candidato,
    // e escolhê-lo MOVE a alocação dele para a vaga (ela não conta como choque consigo mesma)
    const mesmoHorario = dele.filter((a) => a.data === v.data && a.inicio === v.inicio && a.fim === v.fim);
    const movivel = v.guarnicaoId !== null && mesmoHorario.length > 0 && mesmoHorario.every((a) => a.escalaId === v.escalaId && a.unidadeId === v.unidadeId && a.guarnicaoId === null);
    if (mesmoHorario.length && !movivel) return pronto(JA_ESCALADO);
    noTurno = movivel ? mesmoHorario[0] : undefined;
    const existentes: AlocChoque[] = dele.filter((a) => !movivel || !mesmoHorario.includes(a)).map((a) => ({ mat: m.id, dia: a.data, turno: a.letra, servico: a.servico }));
    // 6.71: o expediente é só o serviço Expediente lançado pela pré-escala (ele já vem em `existentes`); a API não monta mais o expediente calculado
    return pronto(
      null,
      turnos.map((turno) => {
        let motivo: string | null = null;
        let conflito: Conflito | undefined;
        const relevados: string[] = [];
        // 6.324: a regra relevada deixa de barrar e a conferência segue para a próxima
        const relevada = (regra: RegraRelevavel, texto: string) => {
          if (!opcoes.relevar?.has(regra)) return false;
          relevados.push(texto);
          return true;
        };
        const daJornada = motivoDaJornada(turno.quemTira, m.jornada);
        // o externo (6.36) é candidato nos serviços extras (PJES e Diária) lançados à mão, com as regras de todos; no ordinário (Pronto, Saldo, Expediente) nunca (6.64, o filtro é por `servico.tipo`)
        if (externo && turno.tipo === 'ordinario') motivo = MSG_EXTERNO_SO_EM_OPERACOES;
        // RN-174 (6.265; era a RN-03 pelo nome do serviço): a jornada do militar no dia contra a marca "Quem tira" do serviço, em qualquer dia e em qualquer turno dele. Trava a alocação, não o fechamento da escala
        else if (daJornada && !relevada('jornada', daJornada)) motivo = daJornada;
        // 6.234: logo depois do Adm e antes do choque, para quem é de outra equipe não ir para "Em choque" pelo Pronto
        else if (foraDoDia(turno)) motivo = FORA_DO_DIA_DA_EQUIPE;
        // o voluntário é do tipo de serviço PJES (JES, CPRH, Defensoria…), e não de um serviço pelo nome (6.105); a diária não exige
        else if (turno.tipo === 'pjes' && !m.voluntario_pjes && !relevada('voluntario_pjes', 'Não é voluntário PJES')) motivo = 'Não é voluntário PJES';
        else {
          const choque = choqueDoTurno({ militarId: m.id, data: v.data, turno, existentes, regras, porChave, poePorCima: !!v.tirarDoExpediente && turno.tira });
          // 6.324: só o descanso depois do PJES (e o bloco de 24h) é relevável; a sobreposição de horário e o expediente continuam barrando
          if (choque && !(choque.conflito.descanso !== null && relevada('descanso_pjes', choque.motivo))) {
            motivo = choque.motivo;
            conflito = choque.conflito;
          }
          // RN-36: uma diária por dia para o mesmo militar
          else if (violacoesDiariaUnica([...existentes, { mat: m.id, dia: v.data, turno: turno.letra, servico: nomeNoMotor(regras, turno) }], { tipos }).some((x) => x.chave === chaveAloc({ mat: m.id, dia: v.data, turno: turno.letra, servico: nomeNoMotor(regras, turno) })) && !relevada('diaria_unica', 'Já tem uma diária neste dia')) motivo = 'Já tem uma diária neste dia';
          // por último: só o voluntariado pode ser contornado pelo escalante (com a flexibilidade do gestor já aplicada). Vale no serviço que considera o voluntariado (6.174) e para todos, o externo
          // inclusive: o voluntariado é do militar (RN-124)
          else if (turno.consideraVoluntariado && !voluntario) motivo = SEM_VOLUNTARIADO;
        }
        return { turno, motivo, relevados, ...(conflito ? { conflito } : {}) };
      }),
    );
  });
  return { turnos, avaliados };
}

/**
 * O choque de um serviço novo com o que o militar já tem (em todas as unidades), o expediente lançado pela pré-escala incluído (6.37, 6.71). A candidata entra no motor com outro nome: o serviço
 * que pode tirar o militar do expediente, lançado agora, continua sendo choque; só o que já está gravado tira o expediente do dia. Com `poePorCima` (o escalante decidiu,
 * 6.38, e o serviço pode), a candidata entra com o nome de verdade e tira o expediente. Quem confere o choque (a escala do mês, a dos oficiais) usa esta função.
 */
export function choqueDoTurno(d: {
  militarId: string; data: string; turno: ServicoNoChoque; existentes: AlocChoque[];
  regras: HorariosDeChoque; porChave: Map<string, AlocacaoDaJanela>; poePorCima: boolean;
}): { motivo: string; conflito: Conflito } | null {
  const { turno, regras } = d;
  // sem nada gravado, não há com o que chocar: a conta nem é montada (o mapa do lote pergunta isto por militar e por dia, com o alcance em centenas)
  if (!d.existentes.length) return null;
  // antes de copiar as listas do descanso: o serviço encoberto (6.98.5) entra nas regras com a sigla
  const nome = nomeNoMotor(regras, turno);
  const candidata: AlocChoque = { mat: d.militarId, dia: d.data, turno: turno.letra, servico: d.poePorCima ? nome : `${nome}${NOVA}` };
  regras.horarios[`${candidata.servico}|${turno.letra}`] = regras.horarios[`${nome}|${turno.letra}`]!;
  const chave = chaveAloc(candidata);
  // a candidata leva o sufixo NOVA no nome (a menos que ponha por cima): o descanso depois do PJES a reconhece com ele
  const { pjes, ordinarios } = regras.descansoDoPjes;
  const descansoDoPjes = { pjes: [...pjes, ...pjes.map((n) => n + NOVA)], ordinarios: [...ordinarios, ...ordinarios.map((n) => n + NOVA)] };
  const { choques } = detectarChoques([...d.existentes, candidata], regras.horarios, { tiramDoExpediente: regras.tiramDoExpediente, descansoDoPjes });
  // 6.108: o bloco de PJES que passa de 24h é da candidata também quando ela é a peça do começo (o choque é relatado entre as duas peças do fim)
  const dela = choques.filter((x) => x.a.chave === chave || x.b.chave === chave || !!x.bloco?.includes(chave));
  if (!dela.length) return null;
  const lados = dela.flatMap((x) => [x.a, x.b]).filter((l) => l.chave !== chave && !l.implicito);
  const reais = [...new Map(lados.flatMap((l) => (d.porChave.has(l.chave) ? [[l.chave, d.porChave.get(l.chave)!] as const] : []))).values()];
  // o expediente lançado pela pré-escala (o Serviço Administrativo da unidade da alocação, 6.300) é o expediente: o choque com ele é "De expediente neste dia", e não com um serviço qualquer
  const lancado = reais.find((a) => a.administrativo);
  const expediente = dela.some((x) => x.tipo === 'expediente') || !!lancado;
  // 6.108: nenhum horário se cruza, só o descanso depois do PJES falta (ou o bloco de PJES passa de 24h): o motivo próprio; com sobreposição junto, vale "Choque de horário"
  const soDescanso = !expediente && dela.every((x) => x.tipo === 'descanso' || x.tipo === 'bloco');
  const descanso = !soDescanso ? null : dela.every((x) => x.tipo === 'bloco') ? 'bloco' : 'descanso';
  return {
    motivo: expediente ? DE_EXPEDIENTE : descanso === 'bloco' ? BLOCO_DE_PJES : descanso === 'descanso' ? DESCANSO_DO_PJES : 'Choque de horário',
    conflito: { alocacoes: reais.filter((a) => a !== lancado), expediente, descanso, ...(lancado ? { expedienteLancado: lancado } : {}) },
  };
}

// 6.234: o motivo "não é o dia da equipe" só vale como final quando é o único: se outro turno da faixa tem motivo próprio, é esse
const motivoFinal = (a: Avaliado): string | null =>
  a.militarMotivo ?? (a.porTurno.some((t) => t.motivo === null) ? null : (a.porTurno.find((t) => t.motivo !== FORA_DO_DIA_DA_EQUIPE)?.motivo ?? a.porTurno[0]?.motivo ?? 'Não há serviço nesta faixa'));

export const porAntiguidade = (x: Avaliado, y: Avaliado) =>
  compararAntiguidade(
    { mat: x.candidato.matricula, m: { mat: x.candidato.matricula, posto: x.candidato.posto, postoOrdem: x.postoOrdem, antig: x.antig } as Militar },
    { mat: y.candidato.matricula, m: { mat: y.candidato.matricula, posto: y.candidato.posto, postoOrdem: y.postoOrdem, antig: y.antig } as Militar },
  );

/**
 * Quem já está escalado nesta faixa (desta escala, com vaga de guarnição) e pode acumular esta vaga: cumpre os requisitos dela
 * (a CNH é conferida antes de "já escalado") e ainda não ocupa essa função nessa guarnição, nem como posto nem como acúmulo.
 */
async function quemPodeAcumular(c: Consulta, v: VagaConsultada, avaliados: Avaliado[], memo: MemoDoPedido): Promise<{ a: Avaliado; alocacaoId: string; turnoId: string; vaga: string }[]> {
  const doFaixa = (
    await c.query<{ id: string; militar_id: string; turno_id: string; guarnicao_id: string; funcao_id: string }>(
      `select a.id, a.militar_id, a.turno_id, a.guarnicao_id, a.funcao_id from alocacao a join turno t on t.id = a.turno_id
        where a.escala_id = $1 and a.unidade_id = $5 and a.data = $2::date and t.inicio = $3::time and t.fim = $4::time and a.guarnicao_id is not null and a.funcao_id is not null`,
      [v.escalaId, v.data, v.inicio, v.fim, v.unidadeId],
    )
  ).rows;
  if (!doFaixa.length) return [];
  const ocupa = (
    await c.query<{ alocacao_id: string; guarnicao_id: string; funcao_id: string }>('select alocacao_id, guarnicao_id, funcao_id from alocacao_acumulo where alocacao_id = any($1)', [doFaixa.map((a) => a.id)])
  ).rows;
  const guarnicaoIds = [...new Set(doFaixa.map((a) => a.guarnicao_id))];
  const nomes = new Map((await c.query<{ id: string; nome: string }>('select id, nome from guarnicao where id = any($1)', [guarnicaoIds])).rows.map((g) => [g.id, g.nome]));
  const versoes = await versoesDasGuarnicoes(c, guarnicaoIds, memo);
  const mes = v.data.slice(0, 7);
  // só conta como vaga de card a que ainda está vinculada a esta faixa neste mês (a original de quem ficou sem guarnição aparece em "Sem guarnição")
  const vinculo = (await vinculosDaEscala(c, v.escalaId!, { unidadeId: v.unidadeId, mes }, memo)).find((x) => x.vigencia <= mes);
  const lista: { a: Avaliado; alocacaoId: string; turnoId: string; vaga: string }[] = [];
  const jaVistos = new Set<string>();
  for (const al of doFaixa) {
    const a = avaliados.find((x) => x.candidato.militarId === al.militar_id);
    if (!a || a.militarMotivo !== JA_ESCALADO || jaVistos.has(al.militar_id)) continue;
    const mesmaVaga = (g: string, f: string) => g === v.guarnicaoId && f === v.funcaoId;
    if (mesmaVaga(al.guarnicao_id, al.funcao_id) || ocupa.some((x) => x.alocacao_id === al.id && mesmaVaga(x.guarnicao_id, x.funcao_id))) continue;
    if (!vinculo?.itens.some((i) => i.guarnicaoId === al.guarnicao_id && i.inicio === v.inicio && i.fim === v.fim)) continue;
    const versao = versaoNoMes(versoes.get(al.guarnicao_id) ?? [], mes);
    const funcao = versao?.ativa ? versao.composicao.find((f) => f.funcaoId === al.funcao_id) : undefined;
    if (!versao || !funcao) continue;
    jaVistos.add(al.militar_id);
    lista.push({ a, alocacaoId: al.id, turnoId: al.turno_id, vaga: nomeDaVaga(nomes.get(al.guarnicao_id) ?? '', funcao.funcao, versao.composicao.length) });
  }
  return lista.sort((x, y) => porAntiguidade(x.a, y.a));
}

/** Os que podem ocupar a vaga (a própria unidade antes do alcance, o Pronto antes do Adm, depois por posto e antiguidade), os que podem acumulá-la e quantos ficaram de fora, por motivo. */
export async function avaliarCandidatos(c: Consulta, v: VagaConsultada, quem?: { usuarioId: string; hoje: string }): Promise<Candidatos> {
  const memo = novoMemoDoPedido();
  const { turnos, avaliados } = await avaliarFaixa(c, v, undefined, { memo, equipeDoDia: novosCiclosLidos() });
  const acumulando = v.guarnicaoId && v.funcaoId ? await quemPodeAcumular(c, v, avaliados, memo) : [];
  const idsAcumulando = new Set(acumulando.map((x) => x.a.candidato.militarId));
  // 6.282, 6.286 e 6.295 (o "Trocar militar" também): quantos PJES e quantas diárias cada um já tirou no mês, dos tipos extras que a faixa tem (uma consulta só): a barra do cartão é a do tipo do serviço da escolha. Quem tirou menos vem primeiro só
  // quando a faixa é toda de um tipo extra (`tipoUnico`), e no empate vale a ordem de antes; nas faixas com escolhas de tipos diferentes (o Pronto e o JES) vale só a ordem de antes
  const tiposExtras = tiposExtrasDaFaixa(turnos);
  const tipoUnico = tipoExtraDaFaixa(turnos);
  const idsDosCandidatos = [...new Set([...avaliados.map((a) => a.candidato.militarId), ...idsAcumulando])];
  const tirados = tiposExtras.length ? await extrasDoMesDe(c, idsDosCandidatos, v.data.slice(0, 7), tiposExtras) : null;
  const conta = (militarId: string) => (tipoUnico ? (tirados?.get(militarId)?.[tipoUnico] ?? 0) : 0);
  const tipoExtraDe = (tipo: string) => (tiposExtras.includes(tipo as 'pjes' | 'diaria') ? { tipoExtra: tipo as 'pjes' | 'diaria' } : {});
  // quem já está no turno sem guarnição vem primeiro (6.40); depois a própria unidade (e os trazidos) antes do alcance (6.95), o Pronto antes do Adm, por posto e antiguidade
  const ordem = (x: Avaliado, y: Avaliado) =>
    Number(!!y.noTurno) - Number(!!x.noTurno) || Number(x.origem === 'alcance') - Number(y.origem === 'alcance') || Number(x.candidato.jornada === 'adm') - Number(y.candidato.jornada === 'adm') || porAntiguidade(x, y);
  // quem já está no turno sem função tem a alocação do próprio turno na conta do mês (a Grade a conta), mas escolhê-lo só a move: na ordem ela não pesa contra ele
  const contaNaOrdem = (a: Avaliado) => conta(a.candidato.militarId) - (a.noTurno ? 1 : 0);
  const ordemComExtras = (x: Avaliado, y: Avaliado) => (tipoUnico ? contaNaOrdem(x) - contaNaOrdem(y) : 0) || ordem(x, y);
  const comServicos = (a: Avaliado, motivo: string | null): Candidato => ({
    ...a.candidato,
    ...(a.noTurno ? { noTurno: { alocacaoId: a.noTurno.alocacaoId } } : {}),
    // quem está no turno só vai para a vaga no serviço em que já está
    servicos: a.porTurno.filter((t) => t.motivo === motivo && (!a.noTurno || t.turno.turnoId === a.noTurno.turnoId)).map((t) => ({ servicoId: t.turno.servicoId, turnoId: t.turno.turnoId, nome: t.turno.nome, ...(t.turno.cor ? { cor: t.turno.cor } : {}), ...tipoExtraDe(t.turno.tipo) })),
  });
  // 6.221: quem já é livre (o militar do Pronto, que não considera o voluntariado) e tem também turnos em que só falta o voluntariado (o JES) leva esses turnos à parte: com a chave desmarcada a tela o mostra neles
  const doJesSemVoluntariado = (a: Avaliado) => {
    const sem = comServicos(a, SEM_VOLUNTARIADO).servicos;
    return sem.length ? { servicosSemVoluntariado: sem } : {};
  };
  // quem está no turno só serve se o turno em que ele já está passa em todas as regras da vaga
  const apto = (a: Avaliado) => motivoFinal(a) === null && (!a.noTurno || a.porTurno.find((t) => t.turno.turnoId === a.noTurno!.turnoId)?.motivo === null);
  // 6.174: quem tem turno livre e quem só tem turno "sem voluntariado" (todas as outras regras passam) ficam no mesmo grupo, numa ordem só; esse leva `voluntario: false` e o serviço dos turnos em que só
  // falta marcar o horário. A tela decide, pela chave, qual das duas turmas mostra. O militar livre (o do Pronto, numa faixa mista) que também tem turno sem voluntariado (o JES) vem sem `voluntario` e com `servicosSemVoluntariado` (6.221); a tela o mostra com a chave desmarcada.
  const livres = avaliados.filter(apto);
  const soSemVoluntariado = avaliados.filter((a) => !livres.includes(a) && a.militarMotivo === null && motivoFinal(a) !== null && a.porTurno.some((t) => t.motivo === SEM_VOLUNTARIADO));
  const semVoluntariadoIds = new Set(soSemVoluntariado.map((a) => a.candidato.militarId));
  const aptos: Candidato[] = [...livres, ...soSemVoluntariado]
    .sort(ordemComExtras)
    .map((a) => ({
      ...(semVoluntariadoIds.has(a.candidato.militarId) ? { ...comServicos(a, SEM_VOLUNTARIADO), voluntario: false as const } : { ...comServicos(a, null), ...doJesSemVoluntariado(a) }),
      ...(a.externo ? { externo: true as const } : {}),
    }));
  // em choque (6.38): sem turno livre nem "só falta o voluntariado", e ao menos um turno que só não passa porque choca; aparece com o que choca
  const emChoqueAvaliados = avaliados.filter(
    (a) => a.militarMotivo === null && motivoFinal(a) !== null && !semVoluntariadoIds.has(a.candidato.militarId) && !idsAcumulando.has(a.candidato.militarId) && a.porTurno.some((t) => t.conflito),
  );
  const idsEmChoque = new Set(emChoqueAvaliados.map((a) => a.candidato.militarId));
  const lembrada = comMemoria(c);
  const emChoque = await Promise.all(emChoqueAvaliados.sort(ordemComExtras).map((a) => comChoque(lembrada, v, a, quem, tiposExtras)));
  const contagem = new Map<string, number>();
  for (const a of avaliados) {
    if (a.foraDoDiaDaEquipe || idsAcumulando.has(a.candidato.militarId) || idsEmChoque.has(a.candidato.militarId) || semVoluntariadoIds.has(a.candidato.militarId)) continue; // quem pode acumular, está em choque ou só não marcou o horário aparece nos grupos, não como "de fora"
    const m = motivoFinal(a);
    if (m) contagem.set(m, (contagem.get(m) ?? 0) + 1);
  }
  const fora = [...contagem.entries()].map(([motivo, quantidade]) => ({ motivo, quantidade })).sort((a, b) => b.quantidade - a.quantidade || a.motivo.localeCompare(b.motivo, 'pt-BR'));
  // 6.174: quem acumula já tem um serviço nesta faixa, e o voluntariado que vale é o do serviço dele: só leva `voluntario: false` se esse serviço considera o voluntariado e ele não marcou o horário. Na faixa
  // mista (o Pronto desligado e o Saldo ligado) quem está no Pronto acumula sem o campo. Sem o turno entre os da faixa (o serviço saiu da escala), vale o da faixa.
  const consideraNoTurno = (turnoId: string) => turnos.find((t) => t.turnoId === turnoId)?.consideraVoluntariado ?? turnos.some((t) => t.consideraVoluntariado);
  const acumular: Candidatos['acumular'] = acumulando.map(({ a, alocacaoId, turnoId, vaga }) => ({
    alocacaoId, militarId: a.candidato.militarId, posto: a.candidato.posto, nomeGuerra: a.candidato.nomeGuerra, matricula: a.candidato.matricula, vaga, ...(!a.voluntario && consideraNoTurno(turnoId) ? { voluntario: false as const } : {}),
    ...tipoExtraDe(turnos.find((t) => t.turnoId === turnoId)?.tipo ?? ''),
  }));
  // 6.282: a contagem do mês em cada candidato (a barra no lugar do "Escolher"); quem acumula também vem por quem tirou menos
  if (tirados) {
    // 6.320: o índice do voluntariado e as horas de voluntariado do mês, onde está a barra: uma consulta a mais, para todos
    const voluntariado = await voluntariadoDoMesDe(c, idsDosCandidatos, v.data.slice(0, 7), v.unidadeId);
    for (const x of [...aptos, ...emChoque, ...acumular]) {
      if (tirados.has(x.militarId)) x.extrasDoMes = { ...tirados.get(x.militarId)! };
      if (voluntariado.has(x.militarId)) x.voluntariadoDoMes = { ...voluntariado.get(x.militarId)! };
    }
    if (tipoUnico) acumular.sort((p, q) => conta(p.militarId) - conta(q.militarId));
  }
  // a lotação de quem é do alcance (6.95) pelo rótulo da 6.92 (6.114), lida de uma vez; sem ninguém do alcance, nenhuma consulta a mais
  const doAlcance = avaliados.filter((a) => a.origem === 'alcance');
  if (doAlcance.length) {
    const rotulos = await rotuloDaLotacao(c, doAlcance.map((a) => a.lotacaoUnidadeId), hojeRecife());
    const deQuem = new Map(doAlcance.map((a) => [a.candidato.militarId, rotulos.get(a.lotacaoUnidadeId)]));
    for (const x of [...aptos, ...emChoque]) {
      const rotulo = deQuem.get(x.militarId);
      if (rotulo) x.unidade = rotulo;
    }
  }
  // a cota de saldo do Adm à vista (6.38): só quem é do Adm, numa consulta só
  const doAdm = [...aptos, ...emChoque].filter((x) => x.jornada === 'adm');
  if (doAdm.length) {
    const cotas = await cotasDeSaldo(c, v.unidadeId, doAdm.map((x) => x.militarId), v.data.slice(0, 7));
    for (const x of doAdm) x.saldos = cotas.get(x.militarId)!;
  }
  return { aptos, emChoque, fora, acumular, ...(turnos.some((t) => t.consideraVoluntariado) ? { consideraVoluntariado: true as const } : {}) };
}

/**
 * A consulta que lembra o que já perguntou, só para leituras: na lista em choque, a pergunta "pode tirar de lá?" se repete por militar da mesma unidade (o alcance traz dezenas, 6.95) e vai ao banco
 * uma vez só.
 */
export function comMemoria(c: Consulta): Consulta {
  const feitas = new Map<string, Promise<{ rows: unknown[] }>>();
  return {
    exec: (sql) => c.exec(sql),
    query: <T>(sql: string, params?: unknown[]) => {
      const chave = JSON.stringify([sql, params ?? []]);
      const ja = feitas.get(chave) ?? c.query(sql, params);
      feitas.set(chave, ja);
      return ja as Promise<{ rows: T[] }>;
    },
  };
}

/** O militar em choque, com o choque de cada turno em que ele acontece e se quem pede pode resolvê-lo. */
async function comChoque(c: Consulta, v: VagaConsultada, a: Avaliado, quem?: { usuarioId: string; hoje: string }, tiposExtras: ('pjes' | 'diaria')[] = []): Promise<CandidatoEmChoque> {
  const unidadeDaEscala = v.unidadeId;
  const servicos: CandidatoEmChoque['servicos'] = [];
  for (const t of a.porTurno.filter((x) => x.conflito)) {
    const { alocacoes, expediente } = t.conflito!;
    let choque: ChoqueDoCandidato;
    if (alocacoes.length > 0) {
      // o primeiro que choca (o mais cedo); só se resolve quando ele é o único e o expediente não entra na conta
      const l = [...alocacoes].sort((x, y) => `${x.data}${x.inicio}`.localeCompare(`${y.data}${y.inicio}`))[0]!;
      const unico = alocacoes.length === 1 && !expediente;
      choque = { tipo: 'alocacao', ...(t.conflito!.descanso ? { descanso: t.conflito!.descanso } : {}), alocacaoId: l.id, servico: l.servicoNome, data: l.data, inicio: l.inicio, fim: l.fim, escala: l.escala, unidadeSigla: l.unidadeSigla, podeResolver: unico && !!quem && (await podeTirarDe(c, quem, l, unidadeDaEscala)) };
    } else {
      choque = { tipo: 'expediente', data: v.data, podeResolver: t.turno.tira && !!quem && (await podeTirarDoExpediente(c, quem, a.lotacaoUnidadeId, t.conflito!.expedienteLancado?.unidadeId)) };
    }
    servicos.push({ servicoId: t.turno.servicoId, turnoId: t.turno.turnoId, nome: t.turno.nome, ...(t.turno.cor ? { cor: t.turno.cor } : {}), ...(tiposExtras.includes(t.turno.tipo as 'pjes' | 'diaria') ? { tipoExtra: t.turno.tipo as 'pjes' | 'diaria' } : {}), choque });
  }
  // 6.174: sem marcar o horário e só em serviços que consideram o voluntariado: `voluntario: false` (a chave da tela); o externo leva a marca dele
  const semVoluntariado = !a.voluntario && a.porTurno.filter((x) => x.conflito).every((x) => x.turno.consideraVoluntariado);
  return { ...a.candidato, ...(a.externo ? { externo: true as const } : {}), ...(semVoluntariado ? { voluntario: false as const } : {}), servicos };
}

/**
 * Quem pode tirar o militar do expediente (6.38): quem tem nível de acesso na lotação dele ou na unidade que lançou o expediente (6.95: o do Adm do alcance é lançado por quem tem a competência,
 * e ela já podia tirá-lo pelo painel).
 */
export async function podeTirarDoExpediente(c: Consulta, quem: { usuarioId: string; hoje: string }, lotacaoUnidadeId: string, lancadoEm: string | undefined): Promise<boolean> {
  // a que lançou primeiro: é quase sempre a mesma para todos (a de quem escala aqui), e a pergunta fica uma só mesmo com o alcance em muitas unidades
  if (lancadoEm && (await temPapel(c, quem.usuarioId, lancadoEm, CADASTRO, quem.hoje))) return true;
  return temPapel(c, quem.usuarioId, lotacaoUnidadeId, CADASTRO, quem.hoje);
}

/**
 * Quem escala aqui pode tirar o militar do serviço de lá (6.38): a escala de lá é de escalante (não é uma rodada de cotas) numa unidade igual à da escala daqui ou
 * abaixo dela, e quem pede tem nível de acesso nela.
 */
export async function podeTirarDe(c: Consulta, quem: { usuarioId: string; hoje: string }, onde: { unidadeId: string; distribuicao: string }, unidadeDaEscalaDeAqui: string): Promise<boolean> {
  if (onde.distribuicao !== 'pre_escala') return false;
  const abaixo = (await c.query<{ ok: boolean }>('select a.caminho @> l.caminho as ok from unidade a, unidade l where a.id = $1 and l.id = $2', [unidadeDaEscalaDeAqui, onde.unidadeId])).rows[0]?.ok;
  return !!abaixo && (await temPapel(c, quem.usuarioId, onde.unidadeId, CADASTRO, quem.hoje));
}

/**
 * Por que o militar não pode ocupar a vaga neste turno (a frase que a tela mostra) e o que a opção `relevar` deixou passar (6.324): o `motivo` é o da primeira regra que ainda barra (null se pode) e os
 * `relevados` juntam os do militar e os do turno pedido. Sem `relevar`, o resultado é o de `motivoDeFora`.
 */
export async function conferenciaDeFora(c: Consulta, v: VagaConsultada & { militarId: string; turnoId: string }, opcoes: { doMes?: LeiturasDoMes; relevar?: ReadonlySet<RegraRelevavel>; deQualquerLotacao?: boolean } = {}): Promise<{ motivo: string | null; relevados: string[] }> {
  const { avaliados } = await avaliarFaixa(c, v, v.militarId, opcoes);
  const a = avaliados[0];
  if (!a) return { motivo: NAO_LOTADO, relevados: [] };
  if (a.militarMotivo) return { motivo: a.militarMotivo, relevados: [...a.relevados] };
  const doTurno = a.porTurno.find((t) => t.turno.turnoId === v.turnoId);
  return { motivo: doTurno ? doTurno.motivo : 'Este turno não é desta faixa', relevados: [...a.relevados, ...(doTurno?.relevados ?? [])] };
}

/** Por que o militar não pode ocupar a vaga neste turno (a frase que a tela mostra); null se pode. */
export async function motivoDeFora(c: Consulta, v: VagaConsultada & { militarId: string; turnoId: string }, opcoes: { doMes?: LeiturasDoMes } = {}): Promise<string | null> {
  return (await conferenciaDeFora(c, v, opcoes)).motivo;
}
