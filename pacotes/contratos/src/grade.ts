// Grade geral: o mês de todo o efetivo da seção, agrupado em equipes (uma linha por militar, uma coluna por dia).
import { z } from 'zod';
import { Data, Id } from './comum.ts';
import type { SaldosDoMes } from './escala-do-mes.ts';

/** Um bloco de um dia: um serviço escalado, com a letra do turno. O expediente do Adm é o serviço "Expediente" lançado pela pré-escala e vem como qualquer outro (6.71). */
export type BlocoDaGrade = {
  alocacaoId: string;
  servico: { id: string; nome: string; cor: string; tipo: 'ordinario' | 'pjes' | 'diaria' };
  letra: string;
  /** HH:MM */
  inicio: string;
  fim: string;
  /** o nome da escala do serviço (6.146): as plaquinhas do Remover em lote o usam quando dois serviços têm o mesmo nome; null no serviço sem escala (o expediente lançado pela pré-escala) */
  escalaNome?: string | null;
  /** o serviço está numa permuta autorizada (6.85): a Grade põe as duas setas no canto do quadradinho */
  permuta?: { id: string; numero: string } | null;
  /** o serviço é de outra unidade (6.96): a Grade o mostra com a marca "escalado em outra unidade", só para ler (sem tirar, trocar nem entrar no lote). `emRascunho` (6.111): a escala de lá não está publicada no mês */
  deOutraUnidade?: { unidadeSigla: string; emRascunho: boolean };
  /** só na Grade da Visualização (6.159): o serviço é de uma escala em prévia (a conta a vê por ser da unidade ou de uma de baixo, ou por estar escalada nela) */
  previa?: true;
  /** 6.206: por que o Remover do lote não tira este serviço (o turno que já começou ou a escala remessada, fora do rascunho); sem o campo, tira. O painel do dia não olha */
  travaNoLote?: string;
};

/**
 * Um período de afastamento da linha, com o tipo ("Férias", do cadastro). `inicio` e `fim` valem para a marca na tabela (recortados ao mês e aos dias que a linha vale; 'aaaa-mm-dd');
 * `inicioReal` e `fimReal` são o período inteiro, para a dica e o painel (podem ser de outro mês).
 */
export type AfastamentoNaGrade = { tipo: string; inicio: string; fim: string; inicioReal: string; fimReal: string };

export type LinhaDaGrade = {
  militarId: string;
  posto: string;
  nomeGuerra: string;
  matricula: string;
  jornada: 'pronto' | 'adm';
  /** a marca de motorista do cadastro e as categorias da CNH dele (6.110, o resumo do dia); `cnh` é nulo para quem não é motorista */
  motorista: boolean;
  cnh: string[] | null;
  /** a unidade em que a linha vale (6.111): a de baixo, na linha do militar dela (é nela que ele é escalado); nas outras, a própria unidade da Grade */
  unidadeId: string;
  unidadeSigla: string;
  /** só os dias do mês com bloco; os blocos de cada dia vêm em ordem de início */
  dias: Record<string, BlocoDaGrade[]>;
  /** os dias do mês com choque de horário */
  choques: string[];
  /** os dois dias de cada choque, em ordem (6.83): a tabela liga num contorno só as células de dias vizinhos; o dia que fica fora do mês vem também; um choque dentro de um dia só tem os dois iguais */
  paresDeChoque: { de: string; ate: string }[];
  /** os períodos de afastamento da linha, em ordem de início; vazio sem afastamento */
  afastamentos: AfastamentoNaGrade[];
  /** quantas alocações do mês em serviços PJES e Diária */
  pjes: number;
  diarias: number;
  /** em minutos: o que ele tirou em PJES e Diária no mês, e o que marcou no voluntariado do mês */
  horasTiradas: number;
  horasPedidas: number;
  /** só na linha do Adm: a cota de saldo do mês, a barra na frente da matrícula */
  saldos?: SaldosDoMes;
  /** só nas linhas de fora da unidade (o alcance, "Externos" e a busca): os dias do mês em que ele não está lotado no alcance nem trazido para cá (6.96, 6.95); a célula abre, mas não aceita serviço novo */
  foraDoVinculo?: string[];
  /** só nas linhas do grupo do alcance e nas de externo (6.95, 6.121): de onde ele é, "DA · ADM", "DA · Alfa" ou "DA · Sem equipe" (a lotação do dia 1 do mês ou a mais recente) */
  origem?: string;
  /** linha de militar externo (6.121): trazido ou escalado por uma unidade fora da lotação dele; no grupo "Externos" ou, agrupando por unidade com as subordinadas, no grupo de quem o trouxe */
  externo?: true;
  /** só na montagem para a Visualização (6.159): a linha existe só porque ele foi escalado aqui no mês (externo sem vínculo, ou sem período em que pode ser escalado); a Visualização tira a linha quando a conta não vê nenhum desses serviços, e não manda a marca */
  soPorEscala?: true;
};

/**
 * `chave`: o id da equipe, 'sem-equipe', 'adm', 'unidade:{id}' (com as unidades de baixo, agrupadas por unidade, 6.111), 'alcance:{unidadeId}' (o efetivo recebido pela competência Escalas,
 * "Efetivo da DA"), 'outras' ("Externos": de fora do alcance, escalados ou trazidos para cá) ou 'busca' ("Achados pela busca": quem não está no mês).
 */
export type GrupoDaGrade = { chave: string; nome: string; linhas: LinhaDaGrade[] };

/** Como a Grade agrupa com as unidades de baixo (6.111): um grupo por unidade, na ordem da árvore, ou os grupos de equipe juntando as unidades. */
export type AgrupamentoDaGrade = 'unidade' | 'equipe';

export type GradeDoMes = {
  mes: string;
  dias: { data: string; diaDaSemana: number; feriado: string | null }[];
  grupos: GrupoDaGrade[];
};

/** Um serviço do militar num dia: a alocação, com a escala, o horário, a guarnição e a função. `acumulaCom`: as vagas que ele também ocupa por acúmulo ("Função Guarnição"). */
export type ServicoNoDia = {
  alocacaoId: string;
  /** nulo no expediente do Adm lançado pela pré-escala (6.40): ele não é de nenhuma escala */
  escalaId: string | null;
  escala: string;
  servico: { id: string; nome: string; cor: string; tipo: string };
  letra: string;
  inicio: string;
  fim: string;
  guarnicao: string | null;
  funcao: string | null;
  acumulaCom: string[];
  /** o serviço está numa permuta autorizada (6.85); `deixou` é quem tinha o serviço e o deixou (o dono original, 6.85.1) */
  permuta?: { id: string; numero: string; deixou: { posto: string; nomeGuerra: string } } | null;
  /** o serviço é de outra unidade (6.96): só para ler. `emRascunho` (6.111): a escala de lá não está publicada no mês */
  deOutraUnidade?: { unidadeSigla: string; emRascunho: boolean };
};

/**
 * Onde ele pode entrar neste dia ("Adicionar serviço neste dia"): uma escala, uma faixa e uma vaga (guarnição e função, ou "Sem guarnição").
 * `servicos` são os serviços possíveis na faixa, na ordem em que a tela os oferece; `semVoluntariado` só falta marcar o horário no voluntariado
 * (a regra pode ser contornada pelo escalante). A flag da opção vale pelo primeiro serviço, o que vem marcado. `ordinario` é verdadeiro quando
 * todos os serviços da opção são fixos (Pronto, Saldo, Expediente, JES, reconhecidos pelo nome): é o que separa a aba Ordinário da Operações.
 */
export type OpcaoDeServico = {
  /** nulo: o serviço sem escala (6.106), com `semEscala` */
  escalaId: string | null;
  escala: string;
  inicio: string;
  fim: string;
  guarnicaoId: string | null;
  guarnicao: string | null;
  funcaoId: string | null;
  funcao: string | null;
  /** `letra`: só no serviço sem escala (6.106), em que a opção é um turno ("Expediente A") */
  servicos: { servicoId: string; turnoId: string; nome: string; letra?: 'A' | 'B' | 'C'; semVoluntariado: boolean }[];
  semVoluntariado: boolean;
  ordinario: boolean;
  /** 6.106: o serviço marcado "Não usa escala nem guarnição": lança sem escala nem vaga */
  semEscala?: boolean;
  /** 6.121: a unidade em que a opção lança, quando não é a da linha: a da Grade de cima (a escala vem com a sigla dela) */
  unidadeId?: string;
};

/** 6.106: lançar um serviço sem escala (a rota `POST /api/unidades/:u/alocacoes-sem-escala`). `mesmoAfastado`: o painel mostrou o aviso do afastamento. */
export const NovaAlocacaoSemEscala = z.object({ militarId: Id, data: Data, turnoId: Id, mesmoAfastado: z.boolean().optional() });
export type NovaAlocacaoSemEscala = z.infer<typeof NovaAlocacaoSemEscala>;
/** A resposta de lançar um serviço sem escala: a alocação criada e, sem travar, o aviso de quem é mais antigo que o adjunto de dia (6.163.1; o expediente não avisa). */
export type AlocacaoSemEscalaCriada = { alocacaoId: string; aviso?: string };

/** O motivo de não lançar serviço novo num dia em que o militar não está nem lotado na unidade, nem no alcance dela, nem trazido para ela (6.95). */
export const MSG_FORA_DO_VINCULO = 'Fora do período em que este militar está nesta unidade.';

export type PainelDoDia = {
  militar: { militarId: string; posto: string; nomeGuerra: string; matricula: string; equipe: string | null; jornada: 'pronto' | 'adm'; cnh: string[]; voluntarioPjes: boolean };
  data: string;
  /** o rótulo da lotação do militar (6.92) quando ele não é desta unidade (um trazido de outra, 6.96); nulo para quem é daqui */
  unidadeDeOrigem?: string | null;
  /** O afastamento que cobre o dia: o tipo ("Férias", "LTS"…) e o período inteiro ('aaaa-mm-dd'); null se não há. */
  afastamento: { tipo: string; inicio: string; fim: string } | null;
  /** HH:MM; o que ele marcou no voluntariado neste dia */
  disponibilidade: { inicio: string; fim: string }[];
  servicos: ServicoNoDia[];
  /** frases do motor sobre os choques que tocam o dia, sem o código da regra */
  choques: string[];
  opcoes: OpcaoDeServico[];
  /** por que não se lança serviço novo neste dia (6.95), com `opcoes` vazio; null quando se lança */
  semLancar: string | null;
};

/** Um serviço do militar no dia, como a Grade da Visualização o mostra (6.159): só o que a conta pode ver, sem nada da montagem. `previa`: a escala está em prévia. */
export type ServicoVisto = { escala: string; servico: { nome: string; cor: string }; letra: string; inicio: string; fim: string; guarnicao: string | null; funcao: string | null; previa: boolean };

/** O painel do dia da Grade da Visualização (6.159): o militar, o dia, se está afastado (sem o tipo) e os serviços que a conta vê. Sem escalar, trocar, remover nem o voluntariado. */
export type PainelDoDiaVisto = {
  militar: { posto: string; nomeGuerra: string; matricula: string; equipe: string | null; jornada: 'pronto' | 'adm'; cnh: string[] };
  data: string;
  afastado: boolean;
  servicos: ServicoVisto[];
};
