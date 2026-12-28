// Escala dos oficiais (QOC e QOA): uma escala comum de rodada de cotas (entrega 6.27). O mês tem um lugar por dia e por letra de turno; o lugar é tomado por um
// lançamento de serviço lançado antes (à mão, por cota; o "jes" do pedido e da tela) ou de Saldo (a rodada de cotas, o que sobra depois dos lançados antes). Quem diz o que cada serviço faz é o
// cadastro da escala (6.313.1: `escala_servico.papel`), e não o nome nem a ordem. As cotas se refazem sozinhas entre "Abrir o mês" e fechar a escala.
import { z } from 'zod';
import { Data, Id } from './comum.ts';
import { Justificativa } from './escala-do-mes.ts';

/** `nao-aberto`: o mês ainda não foi aberto, e as cotas não existem. */
export type EtapaDosOficiais = 'nao-aberto' | 'escolhas' | 'fechada' | 'encerrada';
/** O que um lançamento é: de serviço lançado antes (lançado à mão, por cota; a chave segue "jes" até a refatoração da tela) ou de Saldo (a rodada de cotas). */
export type ServicoDaRodada = 'jes' | 'saldo';
/** O papel de um serviço na escala dos oficiais (`escala_servico.papel`): o do saldo (exatamente um) ou lançado antes (um ou mais). */
export type PapelNaRodada = 'saldo' | 'lancado_antes';
export const PapelNaRodada = z.enum(['saldo', 'lancado_antes'], 'Escolha o papel do serviço: o do saldo ou lançado antes.');
export const NOME_DO_PAPEL_NA_RODADA: Record<PapelNaRodada, string> = { saldo: 'Serviço do saldo', lancado_antes: 'Serviço lançado antes' };

/** Um serviço da escala dos oficiais; `cor` é a do cadastro do serviço (a faixa da placa no calendário). */
export interface ServicoDaEscala {
  id: string;
  nome: string;
  cor?: string;
}

export interface OficialDoMes {
  militarId: string;
  matricula: string;
  posto: string;
  nomeGuerra: string;
  quadro: 'QOC' | 'QOA';
  lotacao: string;
  ordem: number;
  semAntiguidade: boolean;
  saldoAnterior: number;
  dias: number;
  devido: number | null;
  /** O saldo do oficial com o mês como está agora: o acumulado até o mês anterior + os lugares de Saldo tirados − o devido (com a parte quebrada). Sem cota, é o saldo que ele já traz. Só vale como prévia: o acumulado muda ao encerrar. */
  saldoPrevisto: number;
  /** A cota de saldo: os lugares que sobram depois dos JES, repartidos pela presença. */
  cota: number | null;
  sobra: boolean;
  /** Quantos lugares de Saldo o oficial já tomou no mês. */
  escolhidos: number;
  /** Quantos lugares de serviço lançado antes ele tomou no mês (não contam na cota de saldo). */
  jes: number;
  /** Quantos lugares em dia vermelho o oficial tomou no mês, de JES ou de Saldo (todos pesam igual; não mudam a cota). */
  vermelhos: number;
  /** É voluntário PJES: só quem é pode tomar um lugar de JES. */
  voluntarioPjes: boolean;
  afastamentos: { inicio: string; fim: string; tipo: string }[];
  /** O gestor marcou este oficial para a rodada do mês. Quem não participa não tem cota, vez nem turno. */
  participa: boolean;
  /** Elegível que não estava no mês anterior da unidade e ainda não foi marcado. */
  novo: boolean;
}

/** Um serviço lançado antes e a cota dele no mês: `cota` é a soma das cotas do serviço na unidade no mês (a recebida mais a sobra do mês anterior; null sem cadastro) e `usados`, os lançados no mês em todas as escalas da unidade. Só informa: nada bloqueia. */
export interface LancadoAntes {
  servico: ServicoDaEscala;
  cota: number | null;
  usados: number;
  /** A sobra do mês que o seguinte já usou (6.200): ela não resta mais. */
  usadaPeloSeguinte: number;
}

export interface EscalaDosOficiais {
  mes: string;
  etapa: EtapaDosOficiais;
  abertaEm: string | null;
  fechadaEm: string | null;
  encerradaEm: string | null;
  /** Só no mês fechado pelo botão antigo (antes da 6.142) e não encerrado: as cotas estão congeladas e o saldo dele não é calculado. */
  fechadaSemSaldo?: true;
  /** A escala da rodada de cotas em que a tela trabalha; null se a unidade ainda não tem uma. */
  escala: { id: string; nome: string } | null;
  /** As escalas da unidade com rodada de cotas (o campo "Escala" da tela). */
  escalas: { id: string; nome: string }[];
  /** O serviço do saldo da escala (o que o cadastro marca com esse papel); null se ainda não há. Os lançados antes vêm em `lancadosAntes`. */
  servicos: { saldo: ServicoDaEscala | null };
  /** Os lugares de cada dia, por letra: os turnos do serviço de Saldo (o horário de cada lugar). */
  turnosDoServico: { id: string; letra: string; inicio: string; fim: string; rotulo: 'Dia' | 'Noite' }[];
  oficiais: OficialDoMes[];
  /** O oficial da vez de escolher: o primeiro da ordem que ainda não lançou toda a cota de saldo; null quando ninguém falta. A vez é só uma sugestão. */
  vez: string | null;
  /** Um item para cada lugar do mês (dia e letra), depois de aberto o mês; `turnoId` é o do serviço de Saldo naquela letra. */
  turnos: { dia: string; letra: string; turnoId: string; servico: ServicoDaRodada | null; alocacaoId: string | null; militarId: string | null; saiuMilitarId: string | null }[];
  /** Quantos lugares o mês tem para a rodada de Saldo: os lugares do mês menos os dos serviços lançados antes. */
  lugaresDeSaldo: number;
  /** Os serviços lançados antes da escala, na ordem dela, cada um com a cota dele no mês. */
  lancadosAntes: LancadoAntes[];
  /** Os dias vermelhos do mês (dias ruins, que ninguém quer tirar), em ordem. */
  diasVermelhos: string[];
  avisos: { dia: string; turnoId: string; militarId: string; texto: string }[];
  /** Só na resposta de uma mudança: uma frase para cada oficial que saiu da rodada e deixou lugares sem ninguém. */
  liberados?: string[];
  /** Só na resposta de um lançamento de Saldo fora da vez: "Fora da ordem: a vez era de CAP FULANO." (aviso, não impede). */
  foraDaOrdem?: string;
}

export interface OficialNoSaldo {
  militarId: string;
  matricula: string;
  posto: string;
  nomeGuerra: string;
  quadro: string | null;
  lotacao: string | null;
  saldo: number;
  meses: { mes: string; valor: number }[];
  /** Os lugares em dia vermelho que o oficial tirou nos meses encerrados. */
  vermelhos: number;
  /** Turnos tirados, somados por rótulo (Dia ou Noite). */
  turnos: { rotulo: 'Dia' | 'Noite'; quantidade: number }[];
  registro: { tipo: 'mes' | 'entrada' | 'ajuste' | 'cobriu' | 'saiu'; data: string; mes: string | null; valor: number | null; texto: string }[];
}

/** Um lançamento: o oficial toma o lugar do `dia` na `letra`, como JES ou como Saldo. */
/** `resolverChoque` (6.39): o escalante decidiu pôr o serviço por cima do expediente do Adm (só vale para o serviço com a opção "Pode tirar o militar do Adm do expediente"). */
export const Lancamento = z.object({
  dia: Data, letra: z.enum(['A', 'B', 'C', 'U'], 'Escolha o turno.'), servico: z.enum(['jes', 'saldo'], 'Escolha JES ou Saldo.'), militarId: Id,
  /** Qual serviço lançado antes, quando a escala tem mais de um (6.313.1); omitido, vale o único. */
  servicoId: Id.optional(),
  resolverChoque: z.object({ expediente: z.literal(true) }).optional(),
  justificativa: Justificativa,
});
/** Os dias vermelhos do mês: a lista inteira (o que não vem deixa de ser vermelho). Cada dia é validado contra o mês na rota. */
export const DiasVermelhos = z.object({ dias: z.array(Data).max(31, 'Um mês tem no máximo 31 dias.') });
/** Marca ou tira um dia vermelho (um por vez: duas telas abertas não se apagam). */
export const MarcaDiaVermelho = z.object({ dia: Data, vermelho: z.boolean() });
export const OrdemManual = z.object({ militarIds: z.array(Id).max(200), justificativa: Justificativa });
/** Quem participa da rodada do mês: a lista inteira (quem não vem fica desmarcado). */
export const Participantes = z.object({ militarIds: z.array(Id).max(200), justificativa: Justificativa });
export const AjusteDeSaldo = z.object({
  militarId: Id,
  valor: z.number('Informe o valor do ajuste.').refine((v) => v !== 0 && Math.abs(v) <= 100, 'Use um valor diferente de zero, de até 100 (para mais ou para menos).'),
  motivo: z.string().trim().min(1, 'Diga o motivo do ajuste.').max(200, 'Use até 200 caracteres.'),
});
export type LancamentoEntrada = z.infer<typeof Lancamento>;
export type DiasVermelhosEntrada = z.infer<typeof DiasVermelhos>;
export type OrdemManualEntrada = z.infer<typeof OrdemManual>;
export type ParticipantesEntrada = z.infer<typeof Participantes>;
export type AjusteDeSaldoEntrada = z.infer<typeof AjusteDeSaldo>;

/** A conta das cotas num momento: o que entrou na divisão e quanto deu para cada um. Guardada inteira em cada registro do memorial. */
export interface ContaDasCotas {
  turnos: number;
  jes: number;
  rodada: number;
  participantes: {
    militarId: string;
    patente: string;
    nomeGuerra: string;
    diasNoMes: number;
    afastamentos: { tipo: string; inicio: string; fim: string }[];
    devido: number;
    cota: number;
    sobra: boolean;
  }[];
  sobraram: number;
}

/** Um recálculo das cotas: quando, quem fez (null se o sistema refez sozinho sem usuário identificado), o motivo e a conta. */
export interface RegistroDoMemorial {
  criadoEm: string;
  por: { patente: string; nomeGuerra: string } | null;
  motivo: string;
  conta: ContaDasCotas;
}

/** Um lugar tomado no mês, com o nome de quem ficou com ele (e de quem cobriu, se for cobertura). */
export interface ServicoDoMemorial {
  dia: string;
  letra: string;
  servico: 'jes' | 'saldo';
  patente: string;
  nomeGuerra: string;
  cobriu: string | null;
}

/** O memorial do mês: a conta atual, os registros do mais novo ao mais antigo e a lista de serviços do mês. */
export interface MemorialDaEscala {
  contaAtual: ContaDasCotas | null;
  registros: RegistroDoMemorial[];
  servicos: ServicoDoMemorial[];
}
