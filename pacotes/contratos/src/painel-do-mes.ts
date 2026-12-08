// Painel do mês das escalas (6.139): o mês agregado por dia de serviço (das 08h às 08h; o turno que passa da meia-noite é do dia em que começa), para o gráfico por serviço,
// por modelo de guarnição e por cota. Com "Unidades subordinadas", o que tem o mesmo nome em unidades diferentes soma num item só.
import type { EstadoDaEscala } from './escala-do-mes.ts';

/** Os estados que o filtro do Painel oferece. A remessada não tem botão próprio: entra junto com a publicada. */
export const ESTADOS_DO_PAINEL = ['rascunho', 'previa', 'publicada', 'retificada'] as const satisfies readonly EstadoDaEscala[];
export type EstadoDoPainel = (typeof ESTADOS_DO_PAINEL)[number];

export type ServicoDoPainel = { id: string; nome: string; cor: string; expediente: boolean; semEscala: boolean };
/** `ordem` é a posição para dar a cor: as da meta padrão da unidade, na ordem dela, e depois as outras, pelo nome. */
export type GuarnicaoDoPainel = { id: string; nome: string; ordem: number };
/** `horasPorCota` é a duração de um turno do serviço (a média, se há turnos de durações diferentes): serve para o ritmo em horas. */
export type CotaDoPainel = { id: string; servicoId: string; nome: string; quantidade: number; prioridade: number; horasPorCota: number; metas: { data: string; minimo: number }[] };

/** `quem`: um número por militar, sem nome, que só vale dentro desta resposta: serve para contar os distintos quando vários itens estão ligados. */
export type ParteDoDia = { horas: number; militares: number; quem: number[] };

export type DiaDoPainel = {
  data: string;
  porServico: (ParteDoDia & { id: string })[];
  /** `id` nulo é "Sem função": no turno, sem vaga. O Expediente e os que não usam guarnição ficam de fora. */
  porGuarnicao: (ParteDoDia & { id: string | null })[];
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
  cotas: CotaDoPainel[];
  dias: DiaDoPainel[];
};
