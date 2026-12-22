// Pré-escala do Pronto (entrega 3.1): a prévia do que a geração criaria e o corpo da gravação.
import { z } from 'zod';
import { Id } from './comum.ts';

export const NovaPreEscala = z.object({ equipeDia1Id: Id });
export type NovaPreEscala = z.infer<typeof NovaPreEscala>;

export type PreviaDaPreEscala = {
  mes: string;
  /** as equipes do ciclo da seção, por ordem do ciclo */
  equipes: { id: string; nome: string }[];
  /** a equipe do dia 1 descoberta pelo mês anterior; `motivo` diz por que não deu para saber (vazio quando deu) */
  equipeDetectada: { equipeId: string | null; motivo: string };
  /** a equipe do dia 1 do Pronto já gravado neste mês (vale antes da detectada); gerar com outra é recusado */
  equipeNoMes: { id: string; nome: string } | null;
  /** a escolhida ou, sem escolha, a detectada */
  equipeUsada: { id: string; nome: string } | null;
  /** militares da equipe do dia que a gravação poria no turno do Pronto (sem guarnição: o escalante põe cada um numa vaga depois, à mão) */
  entramNoTurno: number;
  /** militares do Adm que a gravação poria no expediente (dias úteis; fora fim de semana, feriado, afastamento e dia com Saldo no horário); sem escala */
  entramNoExpediente: number;
  /** a unidade não tem o serviço Expediente: o expediente não foi gerado (a frase também vai em `avisos`) */
  semExpediente?: string;
  /** militares (do Pronto ou do expediente) que o escalante removeu e que a geração não devolve */
  removidosQueNaoVoltam: number;
  /** os dias em que a gravação põe o adjunto de dia (o mais antigo do Pronto) na vaga dele (6.163, RN-139) */
  adjuntos: number;
  /** o nome cadastrado da função do adjunto (na SB, "Graduado de dia"); nulo sem a função nas Configurações da escala */
  funcaoDoAdjunto: string | null;
  /** 6.182: os serviços do Pronto que a gravação põe já na guarnição e na função padrão do militar (os novos e os que a pré-escala já tinha posto sem função); sem funções padrão no mês nem no anterior, 0 */
  naFuncaoPadrao: number;
  /** 6.182: os serviços do Pronto que entram sem função; `semPadrao` são os de quem não tem padrão (os outros não couberam: ver `naoCouberam`) */
  semFuncao: { total: number; semPadrao: number };
  /** 6.182: por que o padrão não coube, um item por motivo e por guarnição, função ou militar; `texto` é a frase inteira (a primeira oração é o título) e `servicos` quantos serviços entram sem função por isso */
  naoCouberam: { motivo: 'sem_o_turno' | 'inativa_no_dia' | 'vaga_ocupada' | 'cnh'; texto: string; servicos: number; /** 6.192: o que não coube é um acúmulo (o militar fica na principal) */ acumulo?: true }[];
  /** 6.192: os acúmulos das funções padrão que a gravação põe (nas alocações novas e nas que a pré-escala já tinha posto na vaga principal) */
  acumulos: number;
  /** 6.182: os dias em que o adjunto padrão não está disponível e o próximo mais antigo da equipe o substitui, um texto por trecho de dias */
  adjuntoTrocado: string[];
  avisos: string[];
};
