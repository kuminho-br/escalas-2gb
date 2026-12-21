import { MSG_FORA_DO_VINCULO, type BlocoDaGrade, type LinhaDaGrade } from 'contratos';

/** No lote, o dia fora do vínculo (6.95) sem serviço desta unidade trava com este motivo; fora do lote, a célula abre como as outras. */
export const MOTIVO_FORA_DO_VINCULO = MSG_FORA_DO_VINCULO;

/** O que a tabela da Grade precisa do lote (6.84) para desenhar e tratar cada célula. */
export type EstadoDaCelulaDoLote = {
  /**
   * `livre`: encaixe tracejado, clicar escala (ou, no Remover, `alvo`: tem serviço que o clique tira). `travada`: hachurada, com o motivo na dica. `feita`: contorno vinho (feito neste lote).
   * `apagada`: no Remover, a célula sem nada para tirar. Sem verde e sem vermelho.
   */
  tipo: 'livre' | 'travada' | 'feita' | 'alvo' | 'apagada';
  motivo: string | null;
  /** o pedido desta célula está em andamento (o clique duplo grava uma vez só) */
  ocupada: boolean;
  /** no Remover: as alocações que acendem (as que o clique tira); as outras do dia se apagam */
  acesos: Set<string> | null;
};
export type LoteNaTabela = {
  estado: (linha: LinhaDaGrade, data: string, blocos: BlocoDaGrade[]) => EstadoDaCelulaDoLote;
  /** `elemento`: a célula clicada, onde o menu de vagas se cola */
  aoClicar: (linha: LinhaDaGrade, data: string, elemento: HTMLElement) => void;
  /** no Remover, com mais de um serviço aceso na célula (6.187): o quadradinho clicado sai */
  aoClicarNoBloco: (linha: LinhaDaGrade, data: string, alocacaoId: string) => void;
};

/** Um clique do lote no histórico: o que foi feito, com o que o "Desfazer" precisa. */
export type ItemDoHistorico = {
  id: number;
  /** `moveu` (6.196): quem estava no turno sem função foi para a vaga; o "Desfazer" o devolve ao turno */
  tipo: 'escalou' | 'moveu' | 'removeu';
  militarId: string;
  /** a unidade da linha: a cota e a vaga que o lote acerta na tela (6.279) são por unidade */
  unidadeId: string;
  /** "SD ALFA" */
  quem: string;
  data: string;
  /** "JES A" */
  servico: string;
  /** "sem função" ou "Motorista, ABT"; só no escalar e no mover */
  vaga: string | null;
  alocacaoId: string | null;
  /** o turno em que escalou (a célula "feita" vale só para ele: em outro turno do mesmo dia o mapa é quem diz) */
  turnoId: string | null;
  vagaIds: { guarnicaoId: string | null; funcaoId: string | null };
  remocaoId: string | null;
  /** só no `removeu`: o id da alocação que saiu. A devolução a traz de volta com outro id, e o `escalou` que veio antes dela passa a procurar o novo (6.146) */
  alocacaoRemovida: string | null;
  /** `nao-gravado` (6.279): o servidor recusou o clique; fica no histórico com a frase em `erro`, sem "Desfazer" e fora da conta dos feitos */
  estado: 'feito' | 'desfeito' | 'nao-desfeito' | 'nao-gravado';
  erro: string | null;
};
