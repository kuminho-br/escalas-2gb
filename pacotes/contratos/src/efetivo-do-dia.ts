// Efetivo do dia: o painel das guarnições do dia (a meta de ativação, quem está nelas, o que falta) e as cotas restantes do mês.
import type { z } from 'zod';
import type { CategoriaCnh as Categoria } from './militares.ts';

type CategoriaCnh = z.infer<typeof Categoria>;

/** Cota restante de um serviço no mês: a soma das cotas (interna e externa) e das alocações já distribuídas nelas. */
export type CotaRestante = { servicoId: string; servico: string; cor: string; quantidade: number; usadas: number };

/** Uma alocação dentro de um trecho ocupado: o trecho junta os turnos que o militar emenda na mesma função e no mesmo serviço. */
export type AlocacaoNoTrecho = {
  alocacaoId: string;
  /** a escala da alocação (6.76): o dar função só mexe dentro da mesma escala */
  escalaId: string;
  /** o id do acúmulo quando ele ocupa a função por acúmulo; null na vaga original */
  acumuloId: string | null;
  /** HH:MM do turno da alocação */
  inicio: string;
  fim: string;
  /** os avisos do "Remover", como na Escala do mês: no acúmulo, a vaga original; na vaga original, os acúmulos ("Função Guarnição") */
  acumulaCom: string[];
  /** 6.106: o turno que começou no dia anterior ('aaaa-mm-dd') e passa da meia-noite: aqui é só o trecho que continua (`inicio` é 00:00); ativa, vagas, faltas e cotas contam só no dia dele */
  vemDoDia?: string;
  /** 6.280: o turno do dia seguinte ('aaaa-mm-dd') que começa antes das 08h: aqui é só o trecho até as 08h (`inicio` e `fim` no relógio; o trecho vai de 1440 a 1920 minutos). Só se desenha: não ativa, não fecha vaga nem conta no dia */
  vaiParaODia?: string;
};

/** Por onde se escala uma vaga: a escala e a faixa (HH:MM) de um vínculo da guarnição que cobre a vaga. */
export type OpcaoDaVaga = { escalaId: string; escala: string; inicio: string; fim: string };

/** Um trecho de uma linha do tempo, em minutos desde as 00h do dia (passa de 1440 depois da meia-noite). Sem ocupante, é vaga. */
export type TrechoNoEfetivo = {
  inicio: number;
  fim: number;
  ocupante: {
    militarId: string;
    posto: string;
    nomeGuerra: string;
    /** a matrícula: a placa a mostra embaixo do nome (6.90) */
    matricula: string;
    servico: { id: string; nome: string; cor: string };
    /** a CNH de quem ocupa: a tela acende as vagas onde ele cabe (6.76) */
    motorista: boolean;
    cnh: CategoriaCnh[];
    /** o serviço está numa permuta autorizada (6.85): o militar original, que a tela risca ao lado do novo; nulo sem permuta */
    permutaDe?: { posto: string; nomeGuerra: string } | null;
    /** true quando ele ocupa esta função por acúmulo (já está escalado em outra vaga no mesmo turno) */
    acumulo: boolean;
    alocacoes: AlocacaoNoTrecho[];
  } | null;
  /** só na vaga: os vínculos da guarnição que a cobrem, com as escalas pelo nome */
  opcoes: OpcaoDaVaga[];
  /**
   * 6.134 (item 154): a vaga que não é falta. `vaga` é a opcional, do mínimo ao máximo da função (tracejada, "Vaga opcional"); `linha` é a linha fina da função sem limite ("solte aqui para pôr mais um").
   * As duas aceitam soltar e clicar como a vaga de sempre, e nenhuma conta como falta nem muda a ativação.
   */
  opcional?: 'vaga' | 'linha';
};

/** Uma função da guarnição no dia: uma linha por vaga ocupada ou aberta. `semLimite`: a função aberta (6.134), que tem a linha fina "solte aqui para pôr mais um". */
export type FuncaoNoEfetivo = { funcaoId: string; funcao: string; minimo: number; cnhExigida: string | null; semLimite?: true; linhas: TrechoNoEfetivo[][] };

export type FaltaNoEfetivo = {
  funcao: string;
  faltam: number;
  /** HH:MM; o fim depois da meia-noite já volta ao relógio (08:00) */
  inicio: string;
  fim: string;
};

export type GuarnicaoNoEfetivo = {
  modeloId: string;
  /** 9.1.2: a guarnição da meta do dia (ABS - SEDE, do modelo ABS); só na que está na meta */
  guarnicaoId?: string;
  guarnicaoNome?: string;
  nome: string;
  viatura: string | null;
  /** a posição na meta do dia (1, 2…); null fora da meta */
  ordem: number | null;
  ativada: boolean;
  /** onde a guarnição está vinculada no dia (a união, em HH:MM); vazio = "Sem horário vinculado neste dia" */
  horarios: { inicio: string; fim: string }[];
  faltas: FaltaNoEfetivo[];
  funcoes: FuncaoNoEfetivo[];
  /** quantas alocações e acúmulos do dia estão nela (a pergunta do "Tirar da meta") */
  alocados: number;
  /** 6.258 (item 204): todas as escalas a que ela se vincula estão fora da cota neste dia (as metas fecham a cota do mês e o dia não tem meta) e ninguém está alocado nela: a tela do escalante a esconde */
  foraDaCota?: true;
};

import type { DesfazerDesativacao } from './meta.ts';

/** Quem está alocado no turno sem função no dia (6.76), por escala e faixa: é de onde se arrasta para uma vaga. */
export type SemFuncaoNoEfetivo = {
  escalaId: string;
  escala: string;
  /** HH:MM */
  inicio: string;
  fim: string;
  /** só quem tem alocação com data no dia: o sem função de ontem é de ontem (6.133, item 153) */
  militares: {
    alocacaoId: string; militarId: string; posto: string; nomeGuerra: string; servico: { id: string; nome: string; cor: string }; motorista: boolean; cnh: CategoriaCnh[];
    /** quem ficou com este serviço por uma permuta autorizada (6.138, item 152): o militar que o tinha antes, como na placa da guarnição; ausente sem permuta */
    permutaDe?: { posto: string; nomeGuerra: string } | null;
  }[];
};

/** Um serviço sem escala (6.106) no dia, num turno: quem a unidade lançou nele, com a seção de cada um (o rótulo da lotação, 6.92). */
export type SemEscalaNoEfetivo = {
  servico: { id: string; nome: string; cor: string };
  /** HH:MM */
  inicio: string;
  fim: string;
  /** o turno que começou no dia anterior e passa da meia-noite ('aaaa-mm-dd'): o grupo vai das 00h ao fim e não conta no dia */
  vemDoDia?: string;
  militares: { alocacaoId: string; militarId: string; posto: string; nomeGuerra: string; lotacao: string; motorista: boolean; cnh: CategoriaCnh[] }[];
};

export type EfetivoDoDia = {
  data: string;
  meta: { origem: 'padrao' | 'dia'; total: number; ativadas: number };
  guarnicoes: GuarnicaoNoEfetivo[];
  /** as guarnições da meta padrão do dia que não estão na meta do dia ("Desativadas hoje"); vazio quando o dia segue o padrão */
  desativadas: { modeloId: string; nome: string; viatura: string | null }[];
  cotas: CotaRestante[];
  /** os serviços sem escala (6.106), um grupo por serviço e turno, em ordem de início */
  semEscala: SemEscalaNoEfetivo[];
  /** quem está sem função no dia, por escala e faixa, em ordem de início; grupo sem militar não entra */
  semFuncao: SemFuncaoNoEfetivo[];
};

/** Desativar uma guarnição: o efetivo do dia já atualizado e o que ela tirou, para o "Desfazer". */
export type ResultadoDaDesativacao = { efetivo: EfetivoDoDia; desfazer: DesfazerDesativacao };

/** O mais que um PDF do efetivo do dia junta (6.255, provisório: a BACK-END ajusta depois da medição). Com mais unidades marcadas, o botão fica desligado. */
export const MAX_UNIDADES_NO_PDF = 30;
export const FRASE_DO_LIMITE_DO_PDF = `Marque até ${MAX_UNIDADES_NO_PDF} unidades para gerar o PDF.`;

/**
 * As unidades de baixo de uma unidade no Efetivo do dia (6.255, a árvore): as ativas no dia, na ordem da árvore (a mãe antes das filhas, as irmãs pela sigla), cada uma com quantas guarnições
 * tem naquele dia de serviço (o que a conta pode ver). `maeId` liga cada uma à de cima; a primeira camada tem como mãe a unidade pedida. Só a árvore: o efetivo de cada uma vem ao abrir o bloco dela.
 * `proprias`: as guarnições da própria unidade pedida no dia de serviço (a conta que o PDF faz: a unidade de cima só entra se tem guarnição). `podeGerarPdf`: a conta confecciona na unidade pedida (a de cima e as de baixo): só
 * então a tela mostra a marca "entra no PDF" e o botão.
 */
export type ArvoreDoEfetivo = { unidades: { id: string; sigla: string; maeId: string | null; guarnicoes: number }[]; proprias: number; podeGerarPdf: boolean };
