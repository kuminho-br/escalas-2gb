// A visualização de escalas para a corporação (fase 7.3.1): as escalas que a conta pode ver no mês, a escala em leitura (EscalaDoMes, com o estado), o registro das alterações no passado e a escala do
// próprio militar. Rascunho só quem monta a escala vê; a prévia, a unidade e as de baixo; a publicada, a retificada e a remessada, toda conta de militar.
import type { EstadoDaEscala } from './escala-do-mes.ts';

/** O que se vê de uma escala fora do rascunho. */
export type EstadoVisivel = Exclude<EstadoDaEscala, 'rascunho'>;

/** Uma escala que a conta pode ver num mês. `unidadeId` serve para escolher a unidade pela árvore; `dosOficiais`: é a escala de rodada de cotas dos oficiais; `em`: quando passou para o estado de agora (ISO em UTC). */
export type EscalaVisivel = { escalaId: string; nome: string; unidadeId: string; unidadeSigla: string; mes: string; estado: EstadoVisivel; emRetificacao: boolean; em: string; dosOficiais: boolean };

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
