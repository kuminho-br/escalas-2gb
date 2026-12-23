// Os horários dos turnos da seção, na forma que o motor de choques recebe (chave "serviço|letra"), e o tipo de cada serviço.
// Usado pela lista "Escolher militar" (elegibilidade) e pela Grade geral.
import { candidatos, paraLeitura } from '../cadastros/heranca.ts';
import { ehDoPapelSql } from '../cadastros/servico-do-papel.ts';
import { montarHorarios, type Horarios, type QuemTira } from 'dominio';
import type { Consulta } from '../banco/banco.ts';

export type Tipo = 'ordinario' | 'pjes' | 'diaria';
export const NOME_DO_TIPO: Record<Tipo, string> = { ordinario: 'Ordinário', pjes: 'PJES', diaria: 'Diária' };

export type HorariosDeChoque = {
  horarios: Horarios;
  /** o tipo de cada serviço pelo nome ("Ordinário", "PJES", "Diária") */
  tipos: Record<string, string>;
  /** os nomes dos serviços cadastrados com "Pode tirar o militar do Adm do expediente" (a regra nova do `detectarChoques`) */
  tiramDoExpediente: string[];
  /** os ids dos serviços que a unidade lê pelo nome (6.98.5): um serviço gravado que não está aqui entra no motor com a sigla da dona */
  lidos: Set<string>;
  /** o descanso depois do PJES (RN-24, 6.108): os nomes dos serviços PJES e dos ordinários, menos o Expediente. A regra é fixa, em toda unidade: não há parâmetro que a desligue */
  descansoDoPjes: { pjes: string[]; ordinarios: string[] };
  /** 6.300: os serviços que cumprem o papel de Serviço Administrativo (hoje o Expediente) para a unidade (os da unidade e de cima, e as adaptações deles): não contam como ordinário no descanso do PJES */
  administrativoIds: Set<string>;
};

/**
 * Os horários de todos os turnos dos serviços da seção (mais o expediente), o tipo de cada serviço pelo nome, quais deles tiram o militar do expediente e as listas do descanso depois do
 * PJES pelo tipo do serviço (6.108).
 */
export async function horariosDaUnidade(c: Consulta, unidadeId: string, mes: string): Promise<HorariosDeChoque> {
  // 6.98.5: os serviços da unidade e os que descem, numa consulta só (o `left join` deixa o serviço sem turnos encobrir o de cima de mesmo nome)
  const linhas = await candidatos<{ tipo: Tipo; letra: 'A' | 'B' | 'C' | null; inicio: string; fim: string; tira_do_expediente: boolean; administrativo: boolean }>(c, 'servico', unidadeId, mes, {
    // 6.300: se o serviço é o Serviço Administrativo da unidade vem na mesma consulta ($1 é a unidade)
    colunas: `x.tipo, x.tira_do_expediente, ${ehDoPapelSql('administrativo', 'x.id', '$1')} as administrativo, t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim`,
    juncao: 'left join turno t on t.servico_id = x.id',
  });
  const lidas = paraLeitura(linhas);
  const doUnidade = lidas.filter((t): t is typeof t & { letra: 'A' | 'B' | 'C' } => t.letra !== null);
  const horarios = montarHorarios(doUnidade.map((t) => ({ servico: t.nome, turno: t.letra, inicio: t.inicio, fim: t.fim }))).porChave;
  const tipos = Object.fromEntries(doUnidade.map((t) => [t.nome, NOME_DO_TIPO[t.tipo]]));
  const tiramDoExpediente = [...new Set(doUnidade.filter((t) => t.tira_do_expediente).map((t) => t.nome))];
  const administrativoIds = new Set(linhas.filter((l) => l.administrativo).map((l) => l.id));
  const nomesDo = (serve: (t: { id: string; nome: string; tipo: Tipo }) => boolean) => [...new Set(doUnidade.filter(serve).map((t) => t.nome))];
  const descansoDoPjes = { pjes: nomesDo((t) => t.tipo === 'pjes'), ordinarios: nomesDo((t) => t.tipo === 'ordinario' && !administrativoIds.has(t.id)) };
  return { horarios, tipos, tiramDoExpediente, descansoDoPjes, administrativoIds, lidos: new Set(lidas.map((l) => l.id)) };
}

/**
 * Uma alocação do militar em qualquer unidade (6.37: o choque olha todas). `servico` é o nome do serviço e, quando ele é de outra unidade (`outra`), leva a sigla
 * dela: "JES (2ª SB)" (dois serviços de unidades diferentes podem ter o mesmo nome e horários diferentes).
 */
export type AlocacaoDaJanela = {
  id: string; militarId: string; data: string; servico: string; tipo: Tipo; letra: 'A' | 'B' | 'C'; inicio: string; fim: string; tira: boolean; outra: boolean;
  /** para dizer onde o militar está (6.38): o nome do serviço sem a sigla, a escala e a unidade */
  servicoNome: string; donaSigla: string; escalaId: string | null; escala: string; distribuicao: string; unidadeId: string; unidadeSigla: string;
  /** a Grade desenha o serviço de outra unidade (6.96): o serviço e a cor dele */
  servicoId: string; cor: string;
  /** 6.265 (RN-174): a marca "Quem tira" do serviço, que a Grade confere contra a jornada do militar no dia */
  quemTira: QuemTira;
  /** 6.300: o serviço é o Serviço Administrativo da unidade da alocação (hoje o Expediente) */
  administrativo: boolean;
  /** 6.111: a escala dele, no mês e na unidade dele, não está publicada (rascunho ou prévia); sem escala, nunca */
  emRascunho: boolean;
  /** a vaga em que ele está (6.40: quem a pré-escala pôs no turno está sem guarnição) e o turno */
  guarnicaoId: string | null; turnoId: string;
};

type LinhaDaJanela = {
  id: string; militar_id: string; data: string; nome: string; sigla: string; tipo: Tipo; letra: 'A' | 'B' | 'C'; inicio: string; fim: string; tira: boolean;
  escala_id: string | null; escala: string; distribuicao: string; unidade_id: string; guarnicao_id: string | null; turno_id: string; servico_id: string; cor: string; quem_tira: QuemTira; dona: string; em_rascunho: boolean; administrativo: boolean;
};

/**
 * O que um pedido já leu das alocações de uns militares entre `de` e `ate` (6.215): as linhas como vêm do banco, sem a marca de "outra unidade" (que é de quem lê) e sem nenhum objeto que alguém
 * possa mudar. Passada a `alocacoesDaJanela`, serve a leitura de qualquer unidade e de qualquer janela e grupo de militares menores que ela, sem ir ao banco; cada leitura monta objetos novos.
 */
export type JanelaLida = { ids: ReadonlySet<string>; de: string; ate: string; /** sem a guarnição e o turno (ver `lerJanela`): só serve a quem também os dispensa */ enxuta: boolean; linhas: readonly LinhaDaJanela[] };

/**
 * Lê as alocações dos militares entre `de` e `ate` em serviços de qualquer unidade, numa consulta só. Sem militar, não consulta. `enxuta` (a Grade, 6.215): não traz a guarnição nem o turno,
 * que só a elegibilidade e o choque do lançamento usam; vêm `null` (guarnição) e '' (turno).
 */
export async function lerJanela(c: Consulta, ids: string[], de: string, ate: string, enxuta = false): Promise<JanelaLida> {
  if (!ids.length) return { ids: new Set(), de, ate, enxuta, linhas: [] };
  const { rows } = await c.query<LinhaDaJanela>(
    `select a.id, a.militar_id, to_char(a.data, 'YYYY-MM-DD') as data, s.nome, un.sigla, s.id as servico_id, s.cor, s.quem_tira, ${ehDoPapelSql('administrativo', 's.id', 'a.unidade_id')} as administrativo, s.tipo, s.tira_do_expediente as tira, t.letra,
            to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, e.id as escala_id, coalesce(e.nome, '') as escala, coalesce(e.distribuicao, '') as distribuicao, a.unidade_id, ${enxuta ? 'null::uuid' : 'a.guarnicao_id'} as guarnicao_id, ${enxuta ? "''" : 'a.turno_id'} as turno_id, d.sigla as dona,
            (a.escala_id is not null and coalesce(k.estado, 'rascunho') in ('rascunho', 'previa')) as em_rascunho
       from alocacao a join servico s on s.id = a.servico_id join unidade d on d.id = s.unidade_id join unidade un on un.id = a.unidade_id join turno t on t.id = a.turno_id left join escala e on e.id = a.escala_id
       left join escala_estado k on k.escala_id = a.escala_id and k.unidade_id = a.unidade_id and k.mes = date_trunc('month', a.data)::date
      where a.militar_id = any($1::uuid[]) and a.data between $2::date and $3::date`,
    [ids, de, ate],
  );
  // o id pode chegar em maiúsculas (a URL aceita); o banco devolve em minúsculas, e é com elas que a janela confere quem leu
  return { ids: new Set(ids.map((id) => id.toLowerCase())), de, ate, enxuta, linhas: rows };
}

/**
 * As alocações dos militares entre `de` e `ate` em serviços de qualquer unidade (a da seção `unidadeId` e as outras), numa consulta só. Com a `lida` do pedido que já cobre os militares e as datas,
 * não vai ao banco. `outra` é a marca de quem lê: o serviço de uma unidade que não é `unidadeId`.
 */
export async function alocacoesDaJanela(c: Consulta, ids: string[], de: string, ate: string, unidadeId: string, lida?: JanelaLida, enxuta = false): Promise<AlocacaoDaJanela[]> {
  if (!ids.length) return [];
  const pedidos = new Set(ids.map((id) => id.toLowerCase()));
  const cobre = !!lida && (enxuta || !lida.enxuta) && lida.de <= de && lida.ate >= ate && [...pedidos].every((id) => lida.ids.has(id));
  const linhas = cobre ? lida.linhas.filter((r) => pedidos.has(r.militar_id) && r.data >= de && r.data <= ate) : (await lerJanela(c, ids, de, ate, enxuta)).linhas;
  const daUnidade = unidadeId.toLowerCase();
  return linhas.map((r) => {
    const outra = r.unidade_id.toLowerCase() !== daUnidade;
    return {
      id: r.id, militarId: r.militar_id, data: r.data, servico: outra ? `${r.nome} (${r.sigla})` : r.nome, tipo: r.tipo, letra: r.letra, inicio: r.inicio, fim: r.fim, tira: r.tira, outra,
      servicoNome: r.nome, donaSigla: r.dona, emRascunho: r.em_rascunho, escalaId: r.escala_id, escala: r.escala, distribuicao: r.distribuicao, unidadeId: r.unidade_id, unidadeSigla: r.sigla, guarnicaoId: r.guarnicao_id, turnoId: r.turno_id, servicoId: r.servico_id, cor: r.cor, quemTira: r.quem_tira, administrativo: r.administrativo,
    };
  });
}

/** O serviço, com o turno, como o motor de choques precisa conhecê-lo. */
export type ServicoNoChoque = { servicoId: string; nome: string; donaSigla: string; tipo: Tipo; tira: boolean; letra: 'A' | 'B' | 'C'; inicio: string; fim: string };

/** Soma às regras um serviço que entra no motor com outro nome (`nome`, com a sigla), com o horário, o tipo e as opções dele (os da unidade valem primeiro). */
function somar(base: HorariosDeChoque, nome: string, s: Omit<ServicoNoChoque, 'servicoId' | 'nome' | 'donaSigla'> & { administrativo: boolean }): void {
  for (const [k, h] of Object.entries(montarHorarios([{ servico: nome, turno: s.letra, inicio: s.inicio, fim: s.fim }]).porChave)) base.horarios[k] ??= h;
  base.tipos[nome] ??= NOME_DO_TIPO[s.tipo];
  if (s.tira && !base.tiramDoExpediente.includes(nome)) base.tiramDoExpediente.push(nome);
  // o descanso depois do PJES vale pelo tipo também nos serviços que entram com a sigla (os de outra unidade e os encobertos)
  if (s.tipo === 'pjes' && !base.descansoDoPjes.pjes.includes(nome)) base.descansoDoPjes.pjes.push(nome);
  if (s.tipo === 'ordinario' && !s.administrativo && !base.descansoDoPjes.ordinarios.includes(nome)) base.descansoDoPjes.ordinarios.push(nome);
}

/**
 * Junta ao que a unidade já sabe os serviços que ela não lê pelo nome: os das outras unidades da lista e, desde a 6.98.5, o serviço gravado no mês dela que um de mesmo nome encobre (ou que ficou
 * inativo em cima). Esse entra com a sigla da dona ("Pronto (2º GB)") e com o horário dele: o encobrimento nunca troca um serviço já gravado. Muda o `servico` das alocações recebidas.
 */
export function somarOutrasUnidades(base: HorariosDeChoque, janela: AlocacaoDaJanela[]): void {
  for (const a of janela) {
    if (!a.outra && base.lidos.has(a.servicoId)) continue;
    if (!a.outra) a.servico = `${a.servicoNome} (${a.donaSigla})`;
    somar(base, a.servico, a);
  }
}

/** O nome com que o serviço de uma vaga entra no motor: o próprio, quando é o que a unidade lê por esse nome; o encoberto entra com a sigla da dona e o horário dele somado às regras. */
export function nomeNoMotor(base: HorariosDeChoque, s: ServicoNoChoque): string {
  if (base.lidos.has(s.servicoId)) return s.nome;
  const nome = `${s.nome} (${s.donaSigla})`;
  somar(base, nome, { ...s, administrativo: base.administrativoIds.has(s.servicoId) });
  return nome;
}
