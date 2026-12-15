// As consultas de depois do serviço (6.210.4; docs/ideias/ocorrencias.md, "Consultas, sem tabela"): a Tabela e o Histórico, o Espelho do Mapa e os Incêndios florestais.
// Sem tabela nova: tudo sai das ocorrências. O "quem vê" das ocorrências vale em cada rota e na exportação; o estado das vítimas nunca sai daqui, nem na planilha.
//
// Rotas (todas pedem sessão; todas leem só as ocorrências que a pessoa vê, e `dia` é o dia de serviço 'aaaa-mm-dd', sem ele o de agora):
//   GET /ocorrencias/tabela?dia=&estado=&sb=            -> TabelaDeOcorrencias   (o dia que corre é a Tabela; um dia anterior, o Histórico)
//   GET /ocorrencias/espelho?dia=                       -> EspelhoDoMapa
//   GET /ocorrencias/espelho/exportar?dia=              -> planilha .xlsx do Espelho
//   GET /ocorrencias/incendios-florestais?dia=          -> IncendiosFlorestais
//   GET /ocorrencias/incendios-florestais/exportar?dia= -> planilha .xlsx do relatório
// Recusas: 400 com `erro` (filtro inválido), 403 sem acesso a nenhuma ocorrência do GB.
import { z } from 'zod';
import { Data, Id } from './comum.ts';
import type { Ocorrencia } from './ocorrencias.ts';

/** O filtro por estado da Tabela: a "Anulada" é a finalizada com o motivo que não conta no Mapa. */
export const FILTROS_DE_ESTADO = ['acionada', 'em_andamento', 'finalizada', 'anulada'] as const;
export type FiltroDeEstado = (typeof FILTROS_DE_ESTADO)[number];

/** A marca que a tela recebeu na última resposta do dia (6.216): igual à de agora, a resposta é só `SemMudanca`. */
const Marca = z.string().min(1).max(64);
export const ConsultaDoDia = z.object({ dia: Data.optional(), marca: Marca.optional() });
export const ConsultaDaTabela = z.object({ dia: Data.optional(), estado: z.enum(FILTROS_DE_ESTADO).optional(), sb: Id.optional(), marca: Marca.optional() });
export type ConsultaDaTabela = z.input<typeof ConsultaDaTabela>;

export type TabelaDeOcorrencias = {
  dia: string;
  /** O dia de serviço que ainda corre: a "Tabela". Um dia anterior é o "Histórico". */
  emAndamento: boolean;
  /** As ocorrências do dia que a pessoa vê, da mais recente para a mais antiga, já com o filtro (mesma forma do serviço: o detalhe abre sem outra consulta). */
  ocorrencias: Ocorrencia[];
  /** Quantas há de cada estado no dia (sem o filtro de estado, com o filtro de SB), para os botões do filtro. */
  contagens: Record<'todas' | FiltroDeEstado, number>;
  /** A marca do dia (6.216). */
  marca?: string;
};

/**
 * O desenho do Espelho do Mapa, num lugar só (decisão do usuário, 15/12/2026): as naturezas nas linhas, depois as linhas próprias dos motivos; as SBs nas colunas, cada uma com o 1º e o 2º turno;
 * a coluna e a linha de total. A tela, a planilha e os testes leem daqui.
 */
export const LAYOUT_DO_ESPELHO = {
  /** O alto da coluna das linhas. */
  canto: 'Natureza',
  total: 'Total',
  turnos: [
    { numero: 1, curto: '1º', nome: '1º turno', horas: 'das 08h às 20h' },
    { numero: 2, curto: '2º', nome: '2º turno', horas: 'das 20h às 08h' },
  ],
  /** As linhas de cima para baixo: as naturezas (na ordem do Mapa), depois as linhas próprias dos motivos. */
  blocos: ['naturezas', 'linhas_proprias'],
} as const;
export type NumeroDoTurno = (typeof LAYOUT_DO_ESPELHO.turnos)[number]['numero'];

/** Uma linha do Espelho: `n:<id da natureza>` ou `l:<nome da linha própria>`. */
export type LinhaDoEspelho = { chave: string; nome: string; propria: boolean };
/** Uma ocorrência que o Espelho soma: a linha, a SB e o turno onde ela cai, e o que a tela mostra ao abrir o número. */
export type OcorrenciaSomada = { id: string; linha: string; sbId: string; turno: NumeroDoTurno; acionadaEm: string; titulo: string; municipio: string; motivo: string; guarnicoes: string[] };
export type EspelhoDoMapa = {
  dia: string;
  emAndamento: boolean;
  /** As abertas do dia (que a pessoa vê): só entram quando forem finalizadas. */
  abertas: number;
  /** As anuladas do dia (que a pessoa vê): não contam em lugar nenhum. */
  anuladas: number;
  /** A pessoa soma também ocorrências que vê só por ser da guarnição que atendeu: os números podem ser menores que os do dia. */
  parcial: boolean;
  sbs: { id: string; sigla: string }[];
  linhas: LinhaDoEspelho[];
  somadas: OcorrenciaSomada[];
  /** O paralelo com o AppSheet (decisão 21): os dias de serviço seguidos sem diferença. Nulo enquanto nenhuma fonte de comparação existe no sistema. */
  paralelo: { diasSeguidosSemDiferenca: number; meta: number; ultimaDiferenca: string | null } | null;
  /** A marca do dia (6.216). */
  marca?: string;
};

/** As ocorrências que um número do Espelho soma (cada filtro que faltar vale "todas"), na ordem do dia. */
export function somadasNoEspelho(e: Pick<EspelhoDoMapa, 'somadas'>, de: { linha?: string; sbId?: string; turno?: NumeroDoTurno } = {}): OcorrenciaSomada[] {
  return e.somadas.filter((o) => (!de.linha || o.linha === de.linha) && (!de.sbId || o.sbId === de.sbId) && (!de.turno || o.turno === de.turno));
}

export type IncendioFlorestal = {
  id: string;
  acionadaEm: string;
  municipio: string;
  sbSigla: string;
  /** O que queimou: o subgrupo (que pede área). */
  subgrupo: string;
  /** A área como foi informada ao finalizar. */
  area: { valor: number; unidade: 'm2' | 'ha' } | null;
  /** Da primeira chegada ao local até a última saída do local, entre as guarnições; nulo se faltar um dos dois horários. */
  tempoDeAtuacaoMinutos: number | null;
  guarnicoes: string[];
};
export type IncendiosFlorestais = { dia: string; incendios: IncendioFlorestal[]; parcial: boolean; /** A marca do dia (6.216). */ marca?: string };
