/** O serviço escolhido para sair da permuta (a alocação e o militar dono). */
export type ServicoQueSai = { alocacaoId: string; militarId: string };

/** O estado da faixa "registrar permuta" na Grade (6.85.1): no 1º passo falta o serviço que sai; no 2º, falta o do colega. */
export type EscolhaDaPermuta = { etapa: 'sai' } | { etapa: 'colega'; sai: ServicoQueSai };

/** Por alocação, o motivo de não poder trocar com o serviço que sai (nulo: pode), como a API de opções devolve. */
export type MotivosDaTroca = Map<string, string | null>;

export const MOTIVO_EXPEDIENTE = 'Expediente não entra em permuta.';
export const MOTIVO_FORA_DA_UNIDADE = 'Fora das escalas desta unidade.';

/** O motivo de um serviço que a API não listou (o Expediente sem escala, ou de outra unidade): a marca do papel Administrativo (6.307.1), e não o nome, decide a frase. */
export const motivoDoQueNaoVeio = (servico: { administrativo?: boolean }) => (servico.administrativo ? MOTIVO_EXPEDIENTE : MOTIVO_FORA_DA_UNIDADE);

import type { BlocoDaGrade, LinhaDaGrade } from 'contratos';

/** O que a tabela da Grade precisa na escolha da permuta: o serviço que já saiu (se saiu), os motivos (no 2º passo) e o clique num serviço. */
export type EscolhaNaTabela = { sai: string | null; motivos: MotivosDaTroca | null; aoClicar: (bloco: BlocoDaGrade, linha: LinhaDaGrade) => void; /** tocar num serviço hachurado: no toque a dica não aparece, então o motivo vai para a faixa */ aoTravado?: (motivo: string) => void };
