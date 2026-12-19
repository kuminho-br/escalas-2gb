// A visualização de escalas para a corporação (fase 7.3.1): as escalas que a conta pode ver no mês, a escala em leitura (EscalaDoMes, com o estado), o registro das alterações no passado e a escala do
// próprio militar. Rascunho só quem monta a escala vê; a prévia, a unidade e as de baixo; a publicada, a retificada e a remessada, toda conta de militar.
import { z } from 'zod';
import { Data, Id, Mes } from './comum.ts';
import { FRASE_DO_LIMITE_DO_PDF, MAX_UNIDADES_NO_PDF } from './efetivo-do-dia.ts';
import type { EstadoDaEscala } from './escala-do-mes.ts';

/** O que se vê de uma escala fora do rascunho. */
export type EstadoVisivel = Exclude<EstadoDaEscala, 'rascunho'>;

/** Uma escala que a conta pode ver num mês. `unidadeId` serve para escolher a unidade pela árvore; `dosOficiais`: é a escala de rodada de cotas dos oficiais; `em`: quando passou para o estado de agora (ISO em UTC); `prazoDaRemessa` (6.274, 'aaaa-mm-dd'): o dia-limite da remessa no mês seguinte, pelo parâmetro da unidade da linha (só aviso). */
export type EscalaVisivel = { escalaId: string; nome: string; unidadeId: string; unidadeSigla: string; mes: string; estado: EstadoVisivel; emRetificacao: boolean; em: string; dosOficiais: boolean; prazoDaRemessa: string };

/** Um serviço do militar numa escala que não é rascunho. `composicao` é a guarnição daquele turno (vazia quando ele está sem guarnição); `eu` marca o próprio militar; `estado` e `emRetificacao` dizem em que pé está a escala. */
export type MeuServico = {
  alocacaoId: string;
  data: string;
  inicio: string;
  fim: string;
  servico: string;
  /** a cor do serviço (#RRGGBB), que a tela inicial usa no fundo do cartão (6.55) */
  cor: string;
  /** a letra do turno: A, B ou C (o banco não tem outra desde a migração 0011) */
  turno: 'A' | 'B' | 'C';
  /** nulo no serviço lançado sem escala (6.119) */
  escala: string | null;
  unidadeSigla: string;
  /** o id da unidade da escala: a tela distingue duas unidades de mesma sigla pela unidade de cima (6.53) */
  unidadeId: string;
  /** nulo no serviço lançado sem escala (6.119): ele não tem rascunho, prévia nem publicação */
  estado: EstadoVisivel | null;
  emRetificacao: boolean;
  /** da escala dos oficiais (rodada de cotas): não entra em permuta (6.140.1) */
  dosOficiais: boolean;
  guarnicao: string | null;
  funcao: string | null;
  composicao: { patente: string; nomeGuerra: string; funcao: string | null; eu: boolean }[];
};

export type MinhaEscala = { mes: string; servicos: MeuServico[] };

/** Quantos serviços a tela inicial mostra nos cartões. */
export const LIMITE_DE_PROXIMOS = 6;

/** Os próximos serviços do militar da conta (os que ainda não acabaram), em ordem de data e início, atravessando o mês (6.55). */
export type ProximosServicos = { servicos: MeuServico[] };

/**
 * Uma linha de função no cartão da guarnição (6.158): quem ocupa (com a matrícula, que o cartão mostra) ou a vaga que falta para o mínimo. `saiu`: quem deixou o serviço, quando a alocação está
 * numa permuta autorizada (6.161.3). `saiuPorAfastamento` (6.181, item 190): a vaga que quem manteve o serviço num afastamento deixou aberta, com quem saiu e o tipo do afastamento ("Curso"), como numa
 * permuta; a vaga comum não leva o campo.
 */
export type LinhaDaFuncaoNaCorporacao =
  | { funcao: string; vaga: false; posto: string; nomeGuerra: string; matricula: string; servico: { nome: string; cor: string }; saiu?: { posto: string; nomeGuerra: string; matricula: string; /** 6.196: o número do SEI da permuta; só o documento em PDF o pede (a tela não o recebe) */ sei?: string }, /** 6.266: só o militar do quadro de motoristas leva a marca: as categorias que a carteira habilita e a ordem do cartão (posto e antiguidade), para a lista "Motoristas do dia" */ motorista?: { cnh: string[]; ordemDoPosto: number; antiguidade: number | null } }
  | { funcao: string; vaga: true; saiuPorAfastamento?: { posto: string; nomeGuerra: string; matricula: string; afastamento: string } };
/** `descricao` é o tipo de viatura da versão do mês; `escala` é a que o cartão diz (a prévia, quando há prévia no cartão), com o id (6.161: o documento do dia segue os "Dias no documento" dela). */
export type GuarnicaoNaCorporacao = {
  guarnicaoId: string;
  nome: string;
  descricao: string | null;
  viatura: string | null;
  ativada: boolean;
  escala: { escalaId: string; nome: string; estado: EstadoVisivel };
  linhas: LinhaDaFuncaoNaCorporacao[];
};
/** Um turno do dia de serviço: `inicio` e `fim` em HH:MM; `fimNoDiaSeguinte`: o fim cai depois do dia D (no dia seguinte ao dia de serviço). */
/** `desde`: quantos minutos depois das 08h do dia de serviço o turno começa (negativo para quem começa antes e é desse dia; 6.202). */
export type TurnoNaCorporacao = { letra: string; inicio: string; fim: string; fimNoDiaSeguinte: boolean; desde: number; guarnicoes: GuarnicaoNaCorporacao[] };
/**
 * O efetivo do dia de serviço (das 08h de `dia` às 08h do dia seguinte) de uma unidade, como a conta o pode ver: um bloco por turno, um cartão por guarnição (6.158).
 * `escalas` são as que entraram na foto, com a cor do primeiro serviço delas no dia.
 */
export type EfetivoDaCorporacao = {
  dia: string;
  unidadeId: string;
  unidadeSigla: string;
  turnos: TurnoNaCorporacao[];
  escalas: { escalaId: string; nome: string; cor: string; estado: EstadoVisivel; emRetificacao: boolean }[];
};

/**
 * Um documento em PDF gerado pelo servidor (6.161), no histórico da unidade: a escala do mês (`referencia` é o dia 1 do mês) ou o efetivo do dia (`referencia` é o dia de serviço). `geradoEm` em ISO
 * (UTC); `por`: o posto e o nome de guerra de quem gerou (a conta sem militar, o nome da conta).
 */
export type DocumentoDaBusca = { id: string; tipo: 'escala_do_mes' | 'escala_executada' | 'efetivo_do_dia'; titulo: string; referencia: string; previa: boolean; geradoEm: string; por: string };

/**
 * Um PDF na lista da escala e do mês, ou do dia (6.229). `desatualizado`: a escala mudou depois da hora em que ele foi gerado (uma alocação, um acúmulo, uma permuta, o estado do mês ou um
 * afastamento que toca o mês ou o dia).
 */
export type DocumentoNoHistorico = DocumentoDaBusca & { desatualizado: boolean };

/** O pedido de um documento em PDF (6.161): a escala do mês (com a unidade do mês, como na leitura da escala, 6.98.4) ou o efetivo do dia de uma unidade. */
export const PedidoDeDocumento = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('escala_do_mes'), escalaId: Id, mes: Mes, unidadeId: Id.optional() }),
  // 6.255: `unidades` (a unidade de cima e/ou as de baixo, na ordem da tela) junta o efetivo de cada uma num arquivo só, cada uma numa página nova; sem ele, só a `unidadeId`
  z.object({ tipo: z.literal('efetivo_do_dia'), unidadeId: Id, dia: Data, unidades: z.array(Id).min(1).max(MAX_UNIDADES_NO_PDF, FRASE_DO_LIMITE_DO_PDF).optional() }),
]);
export type PedidoDeDocumento = z.infer<typeof PedidoDeDocumento>;
