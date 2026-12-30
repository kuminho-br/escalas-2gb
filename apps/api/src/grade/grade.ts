// Grade geral: o mês de todo o efetivo da seção. Uma linha por militar (agrupada por equipe, o Adm à parte, o efetivo do alcance da competência Escalas e, no fim, quem é de fora dele e foi
// escalado ou trazido para cá), uma coluna por dia. Com as unidades de baixo (6.111), entram os lotados nelas. Leitura: quem escala é o painel do dia.
import type { AfastamentoNaGrade, AgrupamentoDaGrade, BlocoDaGrade, GradeDoMes, GrupoDaGrade, LinhaDaGrade } from 'contratos';
import {
  compararAntiguidade,
  detectarChoques,
  diaDaSemana,
  diasDoMes,
  intervaloDoTurno,
  violacoesDaJornada,
  type AlocChoque,
  type Militar,
} from 'dominio';
import { ordemDaArvore } from '../arvore.ts';
import type { Consulta } from '../banco/banco.ts';
import { feriadosDoAno } from '../cadastros/feriados.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { hojeRecife, somarDias } from '../datas.ts';
import { alocacoesDaJanela, horariosDaUnidade, somarOutrasUnidades, type Tipo } from '../escala/horarios.ts';
import { permutasAutorizadas } from '../permutas/permutas.ts';
import { alcancesQueCobrem, competenciasDeEscalas, noAlcance, nomeDoGrupoDoAlcance } from '../escala/alcance-de-escalas.ts';
import { cotasDeSaldo } from '../escala/cota-de-saldo.ts';
import { PODE_SER_ESCALADO, FORA_DOS_OFICIAIS } from '../escala/quadros-da-escala.ts';

type Pessoa = { id: string; matricula: string; nomeGuerra: string; posto: string; postoOrdem: number; antiguidade: number | null; ativo: boolean; motorista: boolean; cnh: string[]; voluntarioPjes: boolean };
/** `unidadeId` e `sigla`: a unidade da lotação. A ordem das unidades na árvore vem da trilha de `asUnidades`. */
type Lotado = Pessoa & { jornada: 'pronto' | 'adm'; equipeId: string | null; equipe: string | null; ordemCiclo: number | null; desde: string; ate: string | null; unidadeId: string; sigla: string };
type UnidadeDaLinha = { id: string; sigla: string };
type Alocacao = { id: string; militarId: string; unidadeId: string; data: string; servicoId: string; nome: string; cor: string; tipo: Tipo; /** 6.307.1: o serviço cumpre o papel Administrativo na unidade da alocação */ administrativo: boolean; letra: string; inicio: string; fim: string; /** o nome da escala do serviço (6.146); null no serviço sem escala */ escala: string | null };
type Jornada = 'pronto' | 'adm';
/** Um período de lotação no alcance; `cobertas`: as competências (pelo índice) cujo alcance cobre a unidade dele. */
type PeriodoNoAlcance = { desde: string; ate: string | null; ativo: boolean; jornada: Jornada; equipe: string | null; unidadeId: string; sigla: string; cobertas: number[] };
/** De onde é quem está de fora (a lotação do dia 1 do mês ou a mais recente); o texto sai com o rótulo da lotação. */
type DeOnde = { unidadeId: string; sigla: string; jornada: Jornada; equipe: string | null };
type Origem = { jornada: Jornada; deOnde?: DeOnde };

/** O período (com início e fim) que vale no dia. */
const noDia = (p: { desde: string; ate: string | null }, d: string) => p.desde <= d && (p.ate === null || p.ate >= d);
/** A origem como a linha a escreve: "SPQ / 2º GB · ADM", com o rótulo da lotação (6.121, item 105). */
const origemDe = (o: DeOnde, rotulos: Map<string, string>) => `${rotulos.get(o.unidadeId) ?? o.sigla} · ${o.jornada === 'adm' ? 'ADM' : (o.equipe ?? 'Sem equipe')}`;

/**
 * Os dias da linha em ordem de data (6.219). Cada fonte de serviços (da unidade, de baixo, de outra unidade) entra na ordem do id da alocação, e o banco não ordena; a ordem das chaves do
 * objeto seguiria a de entrada. A tela desenha por data, mas a resposta tem de sair sempre igual: as chaves em ordem de data, o conteúdo de cada dia como estava.
 */
export function emOrdemDeDia<T>(blocos: Record<string, T[]>): Record<string, T[]> {
  return Object.fromEntries(Object.keys(blocos).sort().map((dia) => [dia, blocos[dia]!]));
}

/**
 * Junta os dias seguidos do mesmo tipo de afastamento em períodos. `dias` são os dias que valem (em ordem, podem ter buracos: dias que não são seguidos nunca se juntam) e
 * `tipoDoDia` diz o tipo do afastamento em cada um (null: sem afastamento).
 */
export function periodosDeAfastamento(dias: string[], tipoDoDia: (dia: string) => string | null): { tipo: string; inicio: string; fim: string }[] {
  const periodos: { tipo: string; inicio: string; fim: string }[] = [];
  for (const d of dias) {
    const tipo = tipoDoDia(d);
    if (tipo === null) continue;
    const ultimo = periodos.at(-1);
    if (ultimo && ultimo.tipo === tipo && somarDias(ultimo.fim, 1) === d) ultimo.fim = d;
    else periodos.push({ tipo, inicio: d, fim: d });
  }
  return periodos;
}

/** O dia de 'aaaa-mm-dd' pertence ao mês 'aaaa-mm'? */
const doMes = (d: string, mes: string) => d.slice(0, 7) === mes;

/** As unidades que a Grade mostra com "Unidades subordinadas": a da Grade (`$1`) e as de baixo. `coluna` é a do id da unidade. A planilha das alocações (6.275) usa o mesmo trecho. */
export const naArvoreDaGrade = (coluna: string) => `${coluna} in (select x.id from unidade x join unidade y on y.id = $1 where x.caminho <@ y.caminho)`;

/**
 * `extras`: militares que a busca achou (6.95), na ordem dela: os que já estão na Grade saem, e os outros (até `maximoDeExtras`, 6.103) entram no grupo "Achados pela busca", só para ler. Quem corta é a
 * Grade, que sabe quem está nela: cortando antes, um nome comum tomava a conta de quem está fora.
 *
 * `soAsLinhasDaBusca` (6.250): a busca da Grade só quer as linhas dos achados de fora, e montar a Grade do mês de todos para isso lia as alocações, os afastamentos e as horas pedidas de cada um. Com ele, o
 * resultado traz só o grupo "Achados pela busca", com no máximo esse tanto de linhas (as de menor antiguidade, entre os de fora que `maximoDeExtras` deixou passar): quem está na Grade é descoberto só pelos
 * ids (os lotados, o alcance, os vínculos e quem tem serviço no mês, como sempre), e o resto (o que a linha de cada um lê) só é lido para os que ficam. A linha de cada um sai do mesmo `montarLinha`.
 *
 * `soOsMilitares` (6.251): depois de lançar, a Grade que está na tela só quer reler a linha de quem mudou (a do lançamento, as duas da permuta). Quem está na Grade e quem não está continua sendo
 * descoberto pelos ids (como na busca); o que a linha lê (as alocações, os afastamentos, as horas pedidas, os saldos) só é lido para estes ids, e só as linhas deles são montadas, no mesmo `montarLinha`.
 * O resultado traz esses militares nos grupos em que a Grade inteira os poria (um militar com mais de um período no mês tem mais de uma linha), sem os dias e sem os outros.
 *
 * `abaixo` (6.111): entram também os lotados nas unidades de baixo, cada um numa linha da unidade dele, com os serviços lançados por ela como serviços daqui. `agrupar`: um grupo por unidade (o padrão)
 * ou os grupos de equipe, juntando as unidades. E os externos delas (6.121): quem elas trouxeram com vínculo em algum dia do mês e quem elas escalaram no mês, uma linha por unidade, com a marca de
 * externo. Sem consulta por unidade de baixo.
 */
export async function montarGradeDoMes(
  c: Consulta,
  unidadeId: string,
  mes: string,
  opcoes: { extras?: string[]; maximoDeExtras?: number; soAsLinhasDaBusca?: number; soOsMilitares?: string[]; abaixo?: boolean; agrupar?: AgrupamentoDaGrade } = {},
): Promise<GradeDoMes> {
  const porUnidade = !!opcoes.abaixo && opcoes.agrupar !== 'equipe';
  const soABusca = opcoes.soAsLinhasDaBusca !== undefined;
  const soLinhas = opcoes.soOsMilitares ? new Set(opcoes.soOsMilitares) : null;
  // as unidades cujos lotados são "daqui": só a da Grade ou, com o botão ligado, a árvore dela
  const daqui = opcoes.abaixo ? 'l.unidade_id in (select d.id from unidade d join unidade g on g.id = $1 where d.caminho <@ g.caminho)' : 'l.unidade_id = $1';
  const dias = diasDoMes(mes);
  const primeiro = dias[0]!;
  const ultimo = dias[dias.length - 1]!;
  const antes = somarDias(primeiro, -1);
  const depois = somarDias(ultimo, 1);

  // os feriados só vão para a resposta (a coluna do dia), que a busca e a releitura de linhas descartam
  const feriados = new Map<string, string>();
  if (!soABusca && !soLinhas) {
    for (const ano of new Set([antes, depois].map((d) => Number(d.slice(0, 4))))) {
      for (const f of await feriadosDoAno(c, unidadeId, ano)) if (!feriados.has(f.data)) feriados.set(f.data, f.descricao);
    }
  }

  const lotados = (
    await c.query<{
      id: string; matricula: string; nome_guerra: string; posto: string; posto_ordem: number; antiguidade: number | null; motorista: boolean; cnh: string[]; voluntario_pjes: boolean; ativo: boolean; jornada: 'pronto' | 'adm';
      equipe_id: string | null; equipe: string | null; ordem_ciclo: number | null; desde: string; ate: string | null; unidade_id: string; sigla: string;
    }>(
      `select m.id, m.matricula, m.nome_guerra, p.sigla as posto, p.ordem as posto_ordem, m.antiguidade, m.motorista, m.cnh, m.voluntario_pjes, ${PODE_SER_ESCALADO} as ativo, l.jornada, l.equipe_id, e.nome as equipe, e.posicao_ciclo as ordem_ciclo,
              to_char(l.desde, 'YYYY-MM-DD') as desde, to_char(l.ate, 'YYYY-MM-DD') as ate, un.id as unidade_id, un.sigla
         from rastreio l join militar m on m.id = l.militar_id join posto_grad p on p.id = m.posto_grad_id join unidade un on un.id = l.unidade_id
         left join equipe e on e.id = l.equipe_id
        where ${daqui} and l.desde <= $3::date and (l.ate is null or l.ate >= $2::date)
          and ${FORA_DOS_OFICIAIS}`,
      [unidadeId, primeiro, ultimo],
    )
  ).rows.map((r): Lotado => ({
    id: r.id, matricula: r.matricula, nomeGuerra: r.nome_guerra, posto: r.posto, postoOrdem: r.posto_ordem, antiguidade: r.antiguidade, motorista: r.motorista, cnh: r.cnh, voluntarioPjes: r.voluntario_pjes, ativo: r.ativo,
    jornada: r.jornada, equipeId: r.equipe_id, equipe: r.equipe, ordemCiclo: r.ordem_ciclo, desde: r.desde, ate: r.ate, unidadeId: r.unidade_id, sigla: r.sigla,
  }));

  // quem tem serviço no mês, e em que unidade: só isso vem desta consulta. As alocações em si (o mês e o dia antes e o dia depois, para o turno do dia 31 enxergar o dia 1º) vêm da janela mais abaixo,
  // lida uma vez só (6.219: antes as mesmas alocações vinham também desta consulta). Com o botão ligado, vêm também as das unidades de baixo (6.121): delas saem os externos que elas escalaram. Só
  // vale a pré-escala e o serviço sem escala (o que a escala em andamento grava aparece pela janela, como serviço de outra unidade)
  const naArvore = naArvoreDaGrade;
  const comServicoNoMes = (
    await c.query<{ militar_id: string; unidade_id: string | null }>(
      `select distinct a.militar_id, ${opcoes.abaixo ? 'a.unidade_id' : 'null::uuid as unidade_id'}
         from alocacao a left join escala e on e.id = a.escala_id
        where ${opcoes.abaixo ? naArvore('a.unidade_id') : 'a.unidade_id = $1'} and a.data between $2::date and $3::date and (e.id is null or e.distribuicao = 'pre_escala')`,
      [unidadeId, primeiro, ultimo],
    )
  ).rows.map((r) => ({ militarId: r.militar_id, unidadeId: r.unidade_id ?? unidadeId }));
  // com serviço no mês na unidade da Grade e nas de baixo, para a linha delas
  const noMesAqui = comServicoNoMes.filter((a) => a.unidadeId === unidadeId);
  const escaladosAbaixo = comServicoNoMes.filter((a) => a.unidadeId !== unidadeId);

  const idsLotados = new Set(lotados.map((l) => l.id));
  const temAlocacaoNoMes = (id: string) => noMesAqui.some((a) => a.militarId === id);

  // 6.96: os militares trazidos de outra unidade (vínculo externo vigente em algum dia do mês) aparecem em "Externos" mesmo sem serviço, prontos para escalar. O quadro vale pelo período
  // que cobre o primeiro dia do mês (ou o mais recente), como na elegibilidade: o oficial não entra nas telas de praça
  // a sigla da unidade da Grade vem junto (a unidade sem vínculo nenhum devolve uma linha só com ela). 6.121: com o botão ligado, vêm todas as unidades da árvore, com a sigla e a trilha, e os
  // vínculos de cada uma
  const asUnidades = (
    await c.query<{ unidade_id: string; sigla: string; trilha: string[]; militar_id: string | null; desde: string; ate: string | null }>(
      `select d.id as unidade_id, d.sigla, array(select a.sigla::text from unidade a where a.caminho @> d.caminho and a.caminho <@ g.caminho order by nlevel(a.caminho)) as trilha,
              v.militar_id, v.desde, v.ate
         from unidade g join unidade d on ${opcoes.abaixo ? 'd.caminho <@ g.caminho' : 'd.id = g.id'}
         left join (select ve.militar_id, ve.unidade_id, to_char(ve.desde, 'YYYY-MM-DD') as desde, to_char(ve.ate, 'YYYY-MM-DD') as ate
                      from vinculo_externo ve
                      left join lateral (select r.quadro_id from rastreio r where r.militar_id = ve.militar_id
                                          order by (r.desde <= $2::date and (r.ate is null or r.ate >= $2::date)) desc, r.desde desc limit 1) l on true
                     where ${opcoes.abaixo ? naArvore('ve.unidade_id') : 've.unidade_id = $1'} and ve.desde <= $3::date and (ve.ate is null or ve.ate >= $2::date) and ${FORA_DOS_OFICIAIS}) v on v.unidade_id = d.id
        where g.id = $1`,
      [unidadeId, primeiro, ultimo],
    )
  ).rows;
  const unidadeDaArvore = new Map(asUnidades.map((u) => [u.unidade_id, { sigla: u.sigla, trilha: u.trilha }]));
  const aDaGrade: UnidadeDaLinha = { id: unidadeId, sigla: unidadeDaArvore.get(unidadeId)?.sigla ?? '' };
  const todosOsVinculos = asUnidades.filter((v): v is typeof v & { militar_id: string } => v.militar_id !== null);
  /** O militar tem vínculo com a unidade (por padrão a da Grade) no dia? */
  const vinculoNoDia = (id: string, d: string, u: string = unidadeId) => todosOsVinculos.some((v) => v.militar_id === id && v.unidade_id === u && noDia(v, d));

  // 6.95: o efetivo do alcance da competência Escalas da unidade: quem está lotado nele em algum dia do mês em que uma competência vale (quem esteve lotado aqui no mês fica só no grupo daqui)
  const competencias = await competenciasDeEscalas(c, unidadeId, primeiro, ultimo);
  const lotacoesNoAlcance = competencias.length
    ? (
        await c.query<{
          id: string; matricula: string; nome_guerra: string; posto: string; posto_ordem: number; antiguidade: number | null; motorista: boolean; cnh: string[]; voluntario_pjes: boolean; ativo: boolean; jornada: Jornada; equipe: string | null;
          desde: string; ate: string | null; unidade_id: string; sigla: string; cobertas: number[];
        }>(
          `select m.id, m.matricula, m.nome_guerra, p.sigla as posto, p.ordem as posto_ordem, m.antiguidade, m.motorista, m.cnh, m.voluntario_pjes, ${PODE_SER_ESCALADO} as ativo, l.jornada, e.nome as equipe,
                  to_char(l.desde, 'YYYY-MM-DD') as desde, to_char(l.ate, 'YYYY-MM-DD') as ate, un.id as unidade_id, un.sigla, ${alcancesQueCobrem('l.unidade_id', 4, 5)} as cobertas
             from rastreio l join militar m on m.id = l.militar_id join posto_grad p on p.id = m.posto_grad_id join unidade un on un.id = l.unidade_id
             left join equipe e on e.id = l.equipe_id
            where ${noAlcance('l.unidade_id', 4, 5)} and l.desde <= $3::date and (l.ate is null or l.ate >= $2::date) and l.militar_id <> all($1::uuid[]) and ${FORA_DOS_OFICIAIS}
            order by l.militar_id, l.desde`,
          [[...idsLotados], primeiro, ultimo, competencias.map((k) => k.unidadeId), competencias.map((k) => k.incluiAbaixo)],
        )
      ).rows
    : [];
  const porAlcance = new Map<string, Pessoa & { periodos: PeriodoNoAlcance[] }>();
  for (const r of lotacoesNoAlcance) {
    const p = porAlcance.get(r.id) ?? { id: r.id, matricula: r.matricula, nomeGuerra: r.nome_guerra, posto: r.posto, postoOrdem: r.posto_ordem, antiguidade: r.antiguidade, motorista: r.motorista, cnh: r.cnh, voluntarioPjes: r.voluntario_pjes, ativo: true, periodos: [] };
    p.periodos.push({ desde: r.desde, ate: r.ate, ativo: r.ativo, jornada: r.jornada, equipe: r.equipe, unidadeId: r.unidade_id, sigla: r.sigla, cobertas: r.cobertas });
    porAlcance.set(r.id, p);
  }
  /** As competências que valem no dia e cobrem a lotação do período (dia a dia: o intervalo entre duas competências fica fora). */
  const competenciasNoDia = (p: PeriodoNoAlcance, d: string) => (noDia(p, d) ? p.cobertas.filter((i) => noDia(competencias[i]!, d)) : []);
  // os alcances na ordem da sigla: o grupo do militar é o do primeiro que cobre a lotação dele (a do dia 1 do mês ou a mais recente)
  const unidadesDoAlcance = [...new Set(competencias.map((k) => k.unidadeId))];
  const doAlcance = [...porAlcance.values()].flatMap((p) => {
    const comDias = p.periodos.map((x) => ({ x, dias: dias.filter((d) => competenciasNoDia(x, d).length) })).filter((y) => y.dias.length);
    if (!comDias.length) return [];
    const referencia = comDias.find((y) => noDia(y.x, primeiro)) ?? comDias.at(-1)!;
    const competencia = competencias[competenciasNoDia(referencia.x, referencia.dias[0]!)[0]!]!;
    const fora = dias.filter((d) => !p.periodos.some((x) => competenciasNoDia(x, d).length) && !vinculoNoDia(p.id, d));
    return [{ ...p, referencia: referencia.x, competencia, fora }];
  });
  // quem está no alcance não é externo, mesmo trazido
  const idsNoAlcance = new Set(doAlcance.map((p) => p.id));
  const linhasDoAlcance = doAlcance.filter((p) => p.periodos.some((x) => x.ativo) || temAlocacaoNoMes(p.id) || escaladosAbaixo.some((a) => a.militarId === p.id));

  const deFora = (militarId: string) => !idsLotados.has(militarId) && !idsNoAlcance.has(militarId);
  const vinculos = todosOsVinculos.filter((v) => v.unidade_id === unidadeId && deFora(v.militar_id));
  // quem foi escalado aqui sem lotação na seção no mês nem no alcance, e quem foi trazido: vai para "Externos"
  const idsDeFora = [...new Set([...noMesAqui.filter((a) => deFora(a.militarId)).map((a) => a.militarId), ...vinculos.map((v) => v.militar_id)])];
  // 6.121 (item 136): os externos das unidades de baixo, uma linha por militar e unidade: quem elas trouxeram (vínculo em algum dia do mês) e quem escalaram no mês, mesmo com o vínculo já terminado.
  // Quem é lotado na árvore fica só na linha da lotação, e quem está no alcance daqui, na dele
  const externosDeBaixo = new Map(
    [...todosOsVinculos.map((v) => ({ militarId: v.militar_id, unidadeId: v.unidade_id })), ...escaladosAbaixo]
      .filter((x) => x.unidadeId !== unidadeId && deFora(x.militarId))
      .map((x) => [`${x.militarId}|${x.unidadeId}`, { militarId: x.militarId, unidadeId: x.unidadeId }] as const),
  );
  const idsDeForaDeBaixo = [...externosDeBaixo.values()].map((x) => x.militarId);
  const naGrade = new Set([...idsLotados, ...linhasDoAlcance.map((p) => p.id), ...idsDeFora, ...idsDeForaDeBaixo]);
  const idsExtras = [...new Set(opcoes.extras ?? [])].filter((id) => !naGrade.has(id)).slice(0, opcoes.maximoDeExtras);
  // a busca só monta as linhas dos achados: os de fora e os externos de baixo, que a Grade traz de qualquer jeito, ficam para a Grade
  const idsAParte = soABusca ? idsExtras : [...new Set([...idsDeFora, ...idsDeForaDeBaixo, ...idsExtras])];
  const todosOsAParte: (Pessoa & Origem)[] = idsAParte.length
    ? (
        await c.query<{ id: string; matricula: string; nome_guerra: string; posto: string; posto_ordem: number; antiguidade: number | null; motorista: boolean; cnh: string[]; voluntario_pjes: boolean; jornada: Jornada | null; equipe: string | null; unidade_id: string | null; sigla: string | null }>(
          // a jornada real e a origem: a lotação que cobre o dia 1 do mês ou a mais recente
          `select m.id, m.matricula, m.nome_guerra, p.sigla as posto, p.ordem as posto_ordem, m.antiguidade, m.motorista, m.cnh, m.voluntario_pjes, l.jornada, l.equipe, l.unidade_id, l.sigla
             from militar m join posto_grad p on p.id = m.posto_grad_id
             left join lateral (select r.jornada, e.nome as equipe, un.id as unidade_id, un.sigla from rastreio r join unidade un on un.id = r.unidade_id left join equipe e on e.id = r.equipe_id
                                 where r.militar_id = m.id and r.desde <= $3::date order by (r.desde <= $2::date and (r.ate is null or r.ate >= $2::date)) desc, r.desde desc limit 1) l on true
            where m.id = any($1::uuid[])`,
          [idsAParte, primeiro, ultimo],
        )
      ).rows.map((r) => ({
        id: r.id, matricula: r.matricula, nomeGuerra: r.nome_guerra, posto: r.posto, postoOrdem: r.posto_ordem, antiguidade: r.antiguidade, motorista: r.motorista, cnh: r.cnh, voluntarioPjes: r.voluntario_pjes, ativo: true,
        jornada: r.jornada ?? 'pronto', ...(r.unidade_id && r.sigla ? { deOnde: { unidadeId: r.unidade_id, sigla: r.sigla, jornada: r.jornada ?? 'pronto', equipe: r.equipe } } : {}),
      }))
    : [];
  // na ordem de antiguidade das linhas (o posto, a antiguidade e a matrícula), cortado em quantos a busca quer: só desses se lê o resto
  const daAntiguidade = (x: Pessoa, y: Pessoa) =>
    compararAntiguidade(
      { mat: x.matricula, m: { mat: x.matricula, posto: x.posto, postoOrdem: x.postoOrdem, antig: x.antiguidade } as Militar },
      { mat: y.matricula, m: { mat: y.matricula, posto: y.posto, postoOrdem: y.postoOrdem, antig: y.antiguidade } as Militar },
    );
  const aParte = soABusca ? todosOsAParte.sort(daAntiguidade).slice(0, opcoes.soAsLinhasDaBusca) : todosOsAParte;

  const todosOsIds = [...idsLotados, ...linhasDoAlcance.map((p) => p.id), ...idsAParte];
  const ids = soABusca ? aParte.map((p) => p.id) : soLinhas ? todosOsIds.filter((id) => soLinhas.has(id)) : todosOsIds;
  const afastamentos = ids.length
    ? (
        await c.query<{ militar_id: string; tipo: string; inicio: string; fim: string }>(
          `select a.militar_id, ta.nome as tipo, to_char(a.inicio, 'YYYY-MM-DD') as inicio, to_char(a.fim, 'YYYY-MM-DD') as fim
             from afastamento a join tipo_afastamento ta on ta.id = a.tipo_afastamento_id
            where a.militar_id = any($1::uuid[]) and a.inicio <= $3::date and a.fim >= $2::date order by a.inicio`,
          [ids, antes, depois],
        )
      ).rows
    : [];
  const pedidasPorDia = new Map<string, { data: string; minutos: number }[]>();
  if (ids.length) {
    const { rows } = await c.query<{ militar_id: string; data: string; minutos: number }>(
      "select militar_id, to_char(data, 'YYYY-MM-DD') as data, sum(fim_min - inicio_min)::int as minutos from disponibilidade where militar_id = any($1::uuid[]) and data between $2::date and $3::date group by militar_id, data",
      [ids, primeiro, ultimo],
    );
    for (const r of rows) pedidasPorDia.set(r.militar_id, [...(pedidasPorDia.get(r.militar_id) ?? []), { data: r.data, minutos: r.minutos }]);
  }
  const pedidas = new Map([...pedidasPorDia].map(([id, lista]) => [id, lista.reduce((soma, x) => soma + x.minutos, 0)] as const));
  const regras = await horariosDaUnidade(c, unidadeId, mes);
  const { horarios } = regras;
  // 6.37: o choque olha todas as unidades. Os serviços das outras unidades entram na conta dos choques e, desde a 6.96, aparecem na grade com a marca (só para ler)
  const janela = await alocacoesDaJanela(c, ids, antes, depois, unidadeId, undefined, true);
  somarOutrasUnidades(regras, janela);
  const deOutras = janela.filter((a) => a.outra);
  // 6.265: a marca "Quem tira" do serviço de cada alocação (a da unidade, a de baixo e a de outra unidade)
  const quemTiraDe = new Map(janela.map((a) => [a.id, a.quemTira]));
  // os serviços da unidade da Grade (a janela traz também os das outras): a pré-escala e o serviço sem escala
  const alocacoes: Alocacao[] = janela
    .filter((a) => !a.outra && (a.escalaId === null || a.distribuicao === 'pre_escala'))
    .map((a) => ({ id: a.id, militarId: a.militarId, unidadeId: a.unidadeId, data: a.data, servicoId: a.servicoId, nome: a.servicoNome, cor: a.cor, tipo: a.tipo, administrativo: a.administrativo, letra: a.letra, inicio: a.inicio, fim: a.fim, escala: a.escala || null }));
  // 6.111: o que a unidade de baixo lançou e mostra na Grade dela (a pré-escala, como na leitura da própria Grade): na linha do militar dela (o lotado ou o externo dela, 6.121), é serviço daqui
  const idsDeBaixo = new Set([...lotados.filter((l) => l.unidadeId !== unidadeId).map((l) => l.unidadeId), ...[...externosDeBaixo.values()].map((x) => x.unidadeId)]);
  const deBaixo = deOutras.filter((a) => idsDeBaixo.has(a.unidadeId) && (a.escalaId === null || a.distribuicao === 'pre_escala'));
  // 6.85: o serviço que está numa permuta autorizada leva a marca (as duas setas)
  const permutas = await permutasAutorizadas(c, [...alocacoes, ...deBaixo].map((a) => a.id));
  // 6.95 (item 130): PJES, Diárias e horas tiradas somam os serviços do militar no mês em todas as unidades
  const extrasDoMes = janela.filter((a) => (a.tipo === 'pjes' || a.tipo === 'diaria') && doMes(a.data, mes));
  // o nome de cada alocação no motor: o serviço gravado que a unidade não lê pelo nome entra com a sigla da dona (6.98.5)
  const nomeNoChoque = new Map(janela.map((a) => [a.id, a.servico]));
  // a cota de saldo à vista (6.38): a linha do Adm mostra quantos Saldos ele tem no mês, de quanto é a cota
  const cotas = await cotasDeSaldo(c, unidadeId, ids, mes);

  /**
   * `soDoPeriodo`: o militar tem mais de um período no mês (mudou de equipe, de jornada ou de unidade); cada linha vale só nos dias do seu período. `unidade`: a unidade da linha. `externoDeBaixo`
   * (6.121): a linha do externo de uma unidade de baixo tem como serviço daqui só o dela; o da unidade da Grade, que está na linha dele daqui, vem como o de outra unidade.
   */
  function montarLinha(p: Pessoa, jornada: 'pronto' | 'adm', lotacao: { desde: string; ate: string | null; ativo: boolean; jornada?: Jornada }[] | null, soDoPeriodo = false, unidade: UnidadeDaLinha = aDaGrade, externoDeBaixo = false): LinhaDaGrade {
    const cobre = (d: string) => !!lotacao?.some((x) => x.desde <= d && (x.ate === null || x.ate >= d));
    const dentro = (d: string) => !soDoPeriodo || !lotacao || cobre(d);
    const dele = alocacoes.filter((a) => a.militarId === p.id && dentro(a.data));
    const duracao = (a: { inicio: string; fim: string }) => {
      const i = intervaloDoTurno(a.inicio, a.fim);
      return i.fim - i.inicio;
    };
    const blocos: Record<string, BlocoDaGrade[]> = {};
    // os serviços daqui: os da unidade da Grade e, na linha de uma unidade de baixo, os que ela lançou
    const daUnidadeDaLinha = unidade.id === unidadeId ? [] : deBaixo.filter((a) => a.unidadeId === unidade.id && a.militarId === p.id && dentro(a.data));
    // 6.219: cada fonte entra na ordem do id da alocação (o banco não ordena); a ordem entre as fontes é a de sempre: da unidade, depois da unidade de baixo, depois de outra unidade
    const porId = (x: { id: string }, y: { id: string }) => x.id.localeCompare(y.id);
    for (const a of [...(externoDeBaixo ? [] : [...dele].sort(porId)), ...daUnidadeDaLinha.map((x) => ({ ...x, nome: x.servicoNome })).sort(porId)].filter((x) => doMes(x.data, mes))) {
      (blocos[a.data] ??= []).push({
        alocacaoId: a.id, servico: { id: a.servicoId, nome: a.nome, cor: a.cor, tipo: a.tipo, ...(a.administrativo ? { administrativo: true } : {}) }, letra: a.letra, inicio: a.inicio, fim: a.fim, escalaNome: a.escala || null,
        // só o serviço numa permuta autorizada leva a marca; sem permuta, o campo nem vai
        ...(permutas.has(a.id) ? { permuta: { id: permutas.get(a.id)!.id, numero: permutas.get(a.id)!.numero } } : {}),
      });
    }

    // 6.96: o serviço do militar em outra unidade aparece com a marca (só para ler): na unidade de origem, na que o trouxe e nas outras onde ele aparece
    const marcadas = externoDeBaixo ? janela.filter((x) => x.unidadeId !== unidade.id) : deOutras.filter((x) => unidade.id === unidadeId || x.unidadeId !== unidade.id);
    for (const a of marcadas.filter((x) => x.militarId === p.id && doMes(x.data, mes) && dentro(x.data)).sort(porId)) {
      (blocos[a.data] ??= []).push({
        alocacaoId: a.id, servico: { id: a.servicoId, nome: a.servicoNome, cor: a.cor, tipo: a.tipo, ...(a.administrativo ? { administrativo: true } : {}) }, letra: a.letra, inicio: a.inicio, fim: a.fim, deOutraUnidade: { unidadeSigla: a.unidadeSigla, emRascunho: a.emRascunho },
      });
    }

    // 6.71: o expediente é só o serviço Expediente lançado pela pré-escala (já vem em `dele`, como um serviço comum); a Grade não calcula mais o expediente do Adm
    // no empate de início (dois serviços do mesmo dia e hora) vale a ordem em que entraram (estável): por fonte e, dentro da fonte, pelo id da alocação (6.219)
    for (const lista of Object.values(blocos)) lista.sort((x, y) => x.inicio.localeCompare(y.inicio));

    // choques: do motor, entre os serviços de qualquer unidade; as células dos dois lados dentro do mês são marcadas.
    // 6.230: o militar que mudou de período no mês tem uma linha por período, e o choque na virada (o turno que passa a meia-noite do último dia de um período contra o serviço da manhã seguinte,
    // que está na outra linha) vale para as duas: a conta olha os serviços dele nos dois períodos, e cada linha marca só os dias dela. É o mesmo choque que o painel do dia já mostra.
    const doMilitar = alocacoes.filter((a) => a.militarId === p.id);
    const deOutrasDele = deOutras.filter((a) => a.militarId === p.id);
    const existentes: AlocChoque[] = [
      ...doMilitar.map((a) => ({ mat: p.id, dia: a.data, turno: a.letra, servico: nomeNoChoque.get(a.id) ?? a.nome })),
      ...deOutrasDele.map((a) => ({ mat: p.id, dia: a.data, turno: a.letra, servico: a.servico })),
    ];
    const marcados = new Set<string>();
    const pares = new Map<string, { de: string; ate: string }>();
    // 6.108: o descanso depois do PJES e o bloco de PJES contam como choque, sem parâmetro que os libere
    for (const x of detectarChoques(existentes, horarios, { mes, tiramDoExpediente: regras.tiramDoExpediente, descansoDoPjes: regras.descansoDoPjes }).choques) {
      // o choque que não toca nenhum dia desta linha é da outra (o do outro período, sozinho)
      if (!dentro(x.a.dia) && !dentro(x.b.dia)) continue;
      for (const lado of [x.a.dia, x.b.dia]) if (doMes(lado, mes) && dentro(lado)) marcados.add(lado);
      // os dois dias do choque em ordem, inclusive o que fica fora do mês (6.83)
      const [de, ate] = [x.a.dia, x.b.dia].sort() as [string, string];
      pares.set(`${de}|${ate}`, { de, ate });
    }
    // 6.175: o serviço num dia de afastamento NÃO leva mais o contorno (o dia que já passou, o mantido e o lançado aceitando o aviso de afastado): não é um erro, o traço do afastado já o mostra

    // 6.129 (RN-03; 6.265, RN-174: pela marca "Quem tira" do serviço): quem tira o que a jornada dele não aceita (o Adm já lançado no Pronto, ou o do Pronto no Saldo; o dado antigo não é apagado) leva o mesmo contorno. Vale a jornada do dia: a do período de lotação que cobre aquele dia (a linha de quem mudou de jornada
    // junta os períodos); o dia que nenhum período daqui cobre (o serviço de outra unidade de quem já saiu daqui) não é marcado. Sem períodos (externo, busca), vale a jornada da linha
    const jornadaNoDia = (d: string) => (lotacao ? lotacao.find((x) => x.desde <= d && (x.ate === null || x.ate >= d))?.jornada : jornada);
    const daJornada = Object.entries(blocos).flatMap(([data, lista]) => {
      const j = jornadaNoDia(data);
      return j ? lista.map((b) => ({ mat: p.id, dia: data, servico: b.servico.nome, turno: b.letra, quemTira: quemTiraDe.get(b.alocacaoId) ?? 'ambas' as const, jornada: j })) : [];
    });
    for (const v of violacoesDaJornada(daJornada)) marcados.add(v.dia);

    // os afastamentos da linha: cada período só com os dias do mês em que a linha vale; as datas reais vêm do afastamento inteiro
    const daLinha: AfastamentoNaGrade[] = periodosDeAfastamento(dias.filter(dentro), (d) => afastamentos.find((a) => a.militar_id === p.id && a.inicio <= d && a.fim >= d)?.tipo ?? null).map((per) => {
      const inteiro = afastamentos.find((a) => a.militar_id === p.id && a.tipo === per.tipo && a.inicio <= per.inicio && a.fim >= per.inicio)!;
      return { ...per, inicioReal: inteiro.inicio, fimReal: inteiro.fim };
    });

    const doTipo = extrasDoMes.filter((a) => a.militarId === p.id && dentro(a.data));
    return {
      militarId: p.id, posto: p.posto, nomeGuerra: p.nomeGuerra, matricula: p.matricula, motorista: p.motorista, cnh: p.motorista ? p.cnh : null, voluntarioPjes: p.voluntarioPjes, unidadeId: unidade.id, unidadeSigla: unidade.sigla, jornada, ...(jornada === 'adm' ? { saldos: cotas.get(p.id) } : {}),
      dias: emOrdemDeDia(blocos), choques: [...marcados].sort(), paresDeChoque: [...pares.values()].sort((p, q) => p.de.localeCompare(q.de) || p.ate.localeCompare(q.ate)), afastamentos: daLinha,
      pjes: doTipo.filter((a) => a.tipo === 'pjes').length,
      diarias: doTipo.filter((a) => a.tipo === 'diaria').length,
      horasTiradas: doTipo.reduce((soma, a) => soma + duracao(a), 0),
      horasPedidas: soDoPeriodo ? (pedidasPorDia.get(p.id) ?? []).filter((x) => dentro(x.data)).reduce((soma, x) => soma + x.minutos, 0) : (pedidas.get(p.id) ?? 0),
    };
  }

  // a ordem do posto vem do cadastro: a antiguidade não depende da sigla, que o administrador pode renomear
  const ordemDoPostoDe = new Map([...lotados, ...linhasDoAlcance, ...aParte].map((p) => [p.id, p.postoOrdem]));
  const antiguidade = (x: LinhaDaGrade & { antig: number | null }, y: LinhaDaGrade & { antig: number | null }) =>
    compararAntiguidade(
      { mat: x.matricula, m: { mat: x.matricula, posto: x.posto, postoOrdem: ordemDoPostoDe.get(x.militarId), antig: x.antig } as Militar },
      { mat: y.matricula, m: { mat: y.matricula, posto: y.posto, postoOrdem: ordemDoPostoDe.get(y.militarId), antig: y.antig } as Militar },
    );

  // quem aparece: lotados no mês (um militar inativo só se foi escalado), o efetivo do alcance e, no fim, os de fora escalados ou trazidos
  const periodosDoMilitar = new Map<string, number>();
  for (const l of lotados) periodosDoMilitar.set(l.id, (periodosDoMilitar.get(l.id) ?? 0) + 1);
  const grupos = new Map<string, { nome: string; ordem: number; linhas: (LinhaDaGrade & { antig: number | null })[] }>();
  const poe = (chave: string, nome: string, ordem: number, linha: LinhaDaGrade, antig: number | null) => {
    const g = grupos.get(chave) ?? { nome, ordem, linhas: [] };
    g.linhas.push({ ...linha, antig });
    grupos.set(chave, g);
  };
  // quem volta à mesma equipe (ou fica no Adm) no mês tem uma linha só nela, valendo nos dias de todos os períodos dela; agrupando por unidade, a linha é uma por unidade
  const chaveDoGrupo = (l: Lotado) => (porUnidade ? `unidade:${l.unidadeId}` : l.jornada === 'adm' ? 'adm' : (l.equipeId ?? 'sem-equipe'));
  const porLinha = new Map<string, { l: Lotado; periodos: { desde: string; ate: string | null; ativo: boolean; jornada: Jornada }[] }>();
  for (const l of lotados) {
    const k = `${l.id}|${l.unidadeId}|${chaveDoGrupo(l)}`;
    const e = porLinha.get(k) ?? { l, periodos: [] };
    // a jornada da linha é a do período que cobre o dia 1 ou a do mais recente
    if (noDia(l, primeiro) || (!noDia(e.l, primeiro) && l.desde > e.l.desde)) e.l = l;
    e.periodos.push({ desde: l.desde, ate: l.ate, ativo: l.ativo, jornada: l.jornada });
    porLinha.set(k, e);
  }
  // 6.111: as unidades de quem é daqui (e, 6.121, as que trouxeram os externos), na ordem da árvore (a da Grade primeiro), e o rótulo de cada uma
  const comLinhas = [...lotados.map((l) => l.unidadeId), ...(idsDeFora.length ? [unidadeId] : []), ...[...externosDeBaixo.values()].map((x) => x.unidadeId)];
  const trilha = (id: string) => unidadeDaArvore.get(id)!.trilha;
  const unidades = porUnidade ? [...new Set(comLinhas)].sort((x, y) => ordemDaArvore(trilha(x), trilha(y))) : [];
  // as linhas de externo: as da unidade da Grade e, com o botão, as das de baixo (6.121)
  const pessoaAParte = new Map(aParte.map((p) => [p.id, p]));
  const dosExternos = [...idsDeFora.map((militarId) => ({ militarId, unidadeId })), ...externosDeBaixo.values()];
  // uma busca de rótulos para os grupos e para as origens (6.121, item 105)
  const rotulos = soABusca ? new Map<string, string>() : await rotuloDaLotacao(c, [...unidades, ...linhasDoAlcance.map((p) => p.referencia.unidadeId), ...dosExternos.map((x) => pessoaAParte.get(x.militarId)!.deOnde?.unidadeId ?? null)], hojeRecife());
  const montarTodas = () => {
    grupos.clear();
    const comFora = (linha: LinhaDaGrade, fora: string[]): LinhaDaGrade => (fora.length ? { ...linha, foraDoVinculo: fora } : linha);
    // 6.95 (item 123.2): quem a busca achou fora do mês, só para ler (todos os dias fora do vínculo). A linha mostra o afastamento e as horas pedidas como as outras (decisão de 3/12, 6.103)
    const montarOsAchados = () => {
      for (const p of aParte.filter((x) => idsExtras.includes(x.id))) {
        poe('busca', 'Achados pela busca', 3_000_000, comFora(montarLinha(p, p.jornada, null), dias), p.antiguidade);
      }
    };
    if (soABusca) {
      montarOsAchados();
      return;
    }
    for (const { l, periodos } of porLinha.values()) {
      if (soLinhas && !soLinhas.has(l.id)) continue;
      // a linha fica se ele pode ser escalado em algum dos períodos dela (ou se já tem escala no mês)
      const escalado = temAlocacaoNoMes(l.id) || deBaixo.some((a) => a.militarId === l.id && a.unidadeId === l.unidadeId && doMes(a.data, mes));
      if (!periodos.some((p) => p.ativo) && !escalado) continue;
      const linha = montarLinha(l, l.jornada, periodos, periodosDoMilitar.get(l.id)! > 1, { id: l.unidadeId, sigla: l.sigla });
      if (porUnidade) poe(`unidade:${l.unidadeId}`, rotulos.get(l.unidadeId) ?? l.sigla, unidades.indexOf(l.unidadeId), linha, l.antiguidade);
      else if (l.jornada === 'adm') poe('adm', 'ADM', 1_000_000, linha, l.antiguidade);
      else if (l.equipeId) poe(l.equipeId, l.equipe ?? '', l.ordemCiclo ?? 500_000, linha, l.antiguidade);
      else poe('sem-equipe', 'Sem equipe', 999_999, linha, l.antiguidade);
    }
    // juntando as unidades, duas equipes próprias de mesmo nome ficam cada uma com a sigla da unidade
    if (opcoes.abaixo && !porUnidade) {
      const lista = [...grupos.values()];
      const repetidos = lista.filter((x) => lista.some((y) => y !== x && y.nome === x.nome));
      for (const g of repetidos) g.nome = `${g.nome} (${g.linhas[0]!.unidadeSigla})`;
    }
    for (const p of linhasDoAlcance) {
      if (soLinhas && !soLinhas.has(p.id)) continue;
      const linha = montarLinha(p, p.referencia.jornada, p.periodos);
      const { unidadeId: alcance, sigla } = p.competencia;
      poe(`alcance:${alcance}`, nomeDoGrupoDoAlcance(sigla), 1_500_000 + unidadesDoAlcance.indexOf(alcance), { ...comFora(linha, p.fora), origem: origemDe(p.referencia, rotulos) }, p.antiguidade);
    }
    // agrupando por unidade, cada externo no grupo de quem trouxe; senão, em "Externos"
    for (const x of dosExternos) {
      if (soLinhas && !soLinhas.has(x.militarId)) continue;
      const p = pessoaAParte.get(x.militarId)!;
      const unidade = { id: x.unidadeId, sigla: unidadeDaArvore.get(x.unidadeId)!.sigla };
      // os dias sem vínculo com a unidade ficam marcados (o vínculo que acaba ou começa no meio do mês); quem foi escalado sem vínculo nenhum no mês fica com todos (6.103)
      const fora = dias.filter((d) => !vinculoNoDia(p.id, d, x.unidadeId));
      // sem vínculo nenhum no mês, ele só está aqui porque foi escalado
      const linha: LinhaDaGrade = { ...comFora(montarLinha(p, p.jornada, null, false, unidade, x.unidadeId !== unidadeId), fora), ...(p.deOnde ? { origem: origemDe(p.deOnde, rotulos) } : {}), externo: true };
      if (porUnidade) poe(`unidade:${unidade.id}`, rotulos.get(unidade.id) ?? unidade.sigla, unidades.indexOf(unidade.id), linha, p.antiguidade);
      else poe('outras', 'Externos', 2_000_000, linha, p.antiguidade);
    }
    montarOsAchados();
  };
  montarTodas();

  const ordenados: GrupoDaGrade[] = [...grupos.entries()]
    .sort((x, y) => x[1].ordem - y[1].ordem)
    .map(([chave, g]) => ({ chave, nome: g.nome, linhas: g.linhas.sort(antiguidade).map(({ antig: _antig, ...linha }) => linha) }));

  return {
    mes,
    dias: dias.map((data) => ({ data, diaDaSemana: diaDaSemana(data), feriado: feriados.get(data) ?? null })),
    grupos: ordenados,
  };
}
