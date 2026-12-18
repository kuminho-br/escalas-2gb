// Painel do mês das escalas (6.139): o mês agregado por dia de serviço (das 08h às 08h; o turno que passa da meia-noite é do dia em que começa), para o gráfico por serviço,
// por modelo de guarnição e por cota. Com "Unidades subordinadas", o que tem o mesmo nome em unidades diferentes soma num item só.
import type { EstadoDaEscala } from './escala-do-mes.ts';

/** Os estados que o filtro do Painel oferece. A remessada não tem botão próprio: entra junto com a publicada. */
export const ESTADOS_DO_PAINEL = ['rascunho', 'previa', 'publicada', 'retificada'] as const satisfies readonly EstadoDaEscala[];
export type EstadoDoPainel = (typeof ESTADOS_DO_PAINEL)[number];

export type ServicoDoPainel = { id: string; nome: string; cor: string; expediente: boolean; semEscala: boolean };
/** `ordem` é a posição para dar a cor: as da meta padrão da unidade, na ordem dela, e depois as outras, pelo nome. */
export type GuarnicaoDoPainel = { id: string; nome: string; ordem: number };
/**
 * Uma função do modo "Funções" (6.252): pelo nome, como as guarnições (com as subordinadas, a de mesmo nome em unidades diferentes soma numa só). `id` nulo é "Sem função": a alocação que tem guarnição mas
 * não tem função, ou que não tem nenhuma das duas. `guarnicaoIds`: as guarnições (as do `guarnicoes`) em que a função existe, pela composição em vigor no mês ou por ter hora lançada nelas; é o que o seletor de
 * guarnição usa para mostrar só as funções dela. "Sem função" vem com a lista vazia: vale em qualquer guarnição.
 */
export type FuncaoDoPainel = { id: string | null; nome: string; ordem: number; guarnicaoIds: string[] };
/** `horasPorCota` é a duração de um turno do serviço (a média, se há turnos de durações diferentes): serve para o ritmo em horas. */
export type CotaDoPainel = { id: string; servicoId: string; nome: string; quantidade: number; prioridade: number; horasPorCota: number; metas: { data: string; minimo: number }[] };

/** `quem`: um número por militar, sem nome, que só vale dentro desta resposta: serve para contar os distintos quando vários itens estão ligados. */
export type ParteDoDia = { horas: number; militares: number; quem: number[] };

export type DiaDoPainel = {
  data: string;
  porServico: (ParteDoDia & { id: string })[];
  /** `id` nulo é "Sem função": no turno, sem vaga. O Expediente e os que não usam guarnição ficam de fora. */
  porGuarnicao: (ParteDoDia & { id: string | null })[];
  /** 6.252: as horas por função dentro de cada guarnição (o modo Funções soma as guarnições, ou conta só a escolhida). O Expediente e os que não usam guarnição ficam de fora, como em `porGuarnicao` */
  porFuncao: (ParteDoDia & { guarnicaoId: string | null; funcaoId: string | null })[];
  /** uma vaga preenchida consome uma cota (RN-33) */
  porCota: { id: string; horas: number; vagas: number }[];
};

export type PainelDoMes = {
  mes: string;
  /** os estados que a pessoa pode ligar no filtro */
  estadosVisiveis: EstadoDoPainel[];
  /** os do mês, da unidade e das de cima, em ordem */
  feriados: { data: string; descricao: string }[];
  servicos: ServicoDoPainel[];
  guarnicoes: GuarnicaoDoPainel[];
  /** 6.252: as funções do modo Funções, em ordem; "Sem função" (`id` nulo) é a última */
  funcoes: FuncaoDoPainel[];
  cotas: CotaDoPainel[];
  dias: DiaDoPainel[];
};
