// Serviços (de onde vem a hora) e os turnos de cada um.
import { z } from 'zod';
import type { NaFicha } from './adaptacao.ts';
import { Hora, Id, Nome } from './comum.ts';

export const TipoServico = z.enum(['ordinario', 'pjes', 'diaria']);
export type TipoServico = z.infer<typeof TipoServico>;

/** Serviços de que o código depende (design de 20/11/2026): reconhecidos pelo nome, sem caixa e sem espaços nas pontas. O nome, o tipo e a situação deles não mudam. */
export const SERVICOS_FIXOS: Record<string, TipoServico> = { pronto: 'ordinario', saldo: 'ordinario', expediente: 'ordinario', jes: 'pjes' };
export function tipoDoServicoFixo(nome: string): TipoServico | null {
  return SERVICOS_FIXOS[nome.trim().toLowerCase()] ?? null;
}
/** O serviço fixo Expediente, pelo nome: o da pré-escala do Adm, sempre sem escala (6.106). */
export const ehExpediente = (nome: string): boolean => nome.trim().toLowerCase() === 'expediente';
/**
 * 6.300 (etapa 1 da herança): o serviço que cumpre cada papel na unidade, no lugar do nome do serviço. O rodízio é o serviço que as equipes do Pronto tiram em rodízio (hoje o Pronto); o administrativo, o do
 * expediente de quem é do Adm (hoje o Expediente); o operacional, o do operacional de quem é do Adm (hoje o Saldo). Vale o da unidade mais próxima, subindo a árvore.
 */
export const PapelDoServico = z.enum(['rodizio', 'administrativo', 'operacional']);
export type PapelDoServico = z.infer<typeof PapelDoServico>;
export const NOME_DO_PAPEL: Record<PapelDoServico, string> = { rodizio: 'Serviço do rodízio das equipes', administrativo: 'Serviço Administrativo', operacional: 'Serviço Operacional' };
/** O papel numa unidade: o serviço, a unidade que o define (`deQuem` é o rótulo dela) e se é a própria unidade. Sem serviço, `servicoId` é nulo. */
export type ServicoDoPapelDaUnidade = { papel: PapelDoServico; servicoId: string | null; servico: string | null; deQuem: string | null; propria: boolean };
/** Troca o serviço do papel na unidade; `servicoId` nulo tira a definição da unidade, que volta a herdar da de cima. */
export const NovoServicoDoPapel = z.object({ papel: PapelDoServico, servicoId: Id.nullable() });
export type NovoServicoDoPapel = z.infer<typeof NovoServicoDoPapel>;

/** 6.106: a marca "Não usa escala nem guarnição" é só do serviço ordinário (PJES e diária ficam na trava do passado, na remessa e na impressão das escalas). */
export const MSG_SO_ORDINARIO_SEM_ESCALA = 'Só serviço ordinário pode ficar sem escala.';

export const LetraTurno = z.enum(['A', 'B', 'C']);
export type LetraTurno = z.infer<typeof LetraTurno>;

/** Turno padrão do voluntariado, com o dia relativo ao dia em que o turno do serviço começa. */
export const TurnoPadrao = z.object({ dia: z.union([z.literal(-1), z.literal(0), z.literal(1)]), turno: z.enum(['A', 'B']) });
export type TurnoPadrao = z.infer<typeof TurnoPadrao>;

const TextoOpcional = (limite: number) =>
  z
    .string()
    .trim()
    .max(limite, `Use no máximo ${limite} caracteres.`)
    .transform((v) => (v === '' ? null : v))
    .nullable();

/** 6.265: quem pode ser escalado no serviço, pela jornada. Na tela: "Pronto", "Adm", "As duas". */
export const QuemTira = z.enum(['pronto', 'adm', 'ambas']);
export type QuemTira = z.infer<typeof QuemTira>;
/**
 * A marca com que um serviço NASCE quando o cadastro não diz (a criação pela API e a importação): o Pronto é "do Pronto"; o Saldo e o Expediente, "do Adm"; os demais, "as duas". É só o ponto de partida do serviço
 * novo, pelo nome normalizado: depois a marca é do cadastro, e quem decide a jornada é ela, e não o nome.
 */
export function quemTiraPeloNome(nome: string): QuemTira {
  const n = nome.trim().toLowerCase();
  return n === 'pronto' ? 'pronto' : n === 'saldo' || n === 'expediente' ? 'adm' : 'ambas';
}
export const NOME_DE_QUEM_TIRA: Record<QuemTira, string> = { pronto: 'Pronto', adm: 'ADM', ambas: 'As duas' };

export const DadosServico = z
  .object({
    nome: Nome,
    tipo: TipoServico,
    operacao: TextoOpcional(120),
    rotuloImpressao: TextoOpcional(60),
    cor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use a cor no formato #RRGGBB.'),
    /** 6.37: lançar este serviço no horário do expediente do Adm tira o militar do expediente do dia, depois de confirmar. Sem o campo: no cadastro novo, desligada (o Saldo já nasce ligado); na edição, não muda. */
    tiraDoExpediente: z.boolean().optional(),
    /** 6.106: "Não usa escala nem guarnição": lançado direto no dia, sem escala; só no serviço ordinário. No Expediente a marca não sai. Sem o campo: no cadastro novo, desligada (o Expediente já nasce marcado); na edição, não muda. */
    semEscala: z.boolean().optional(),
    /** 6.174: "Considera o voluntariado": decide se a escolha do militar confere o voluntariado (RN-48) e se os horários do serviço cortam os blocos do dia nas escalas marcadas (RN-107). Sem o campo: no cadastro novo, desligada; na edição, não muda. */
    consideraVoluntariado: z.boolean().optional(),
    /** 6.265 (RN-174): "Quem tira": o militar do Pronto, o do Adm ou os dois. Sem o campo: no cadastro novo, as duas; na edição, não muda. */
    quemTira: QuemTira.optional(),
  })
  .refine((s) => s.operacao === null || s.tipo === 'diaria', { path: ['operacao'], message: 'Operação só existe em serviço de diária.' });
export type DadosServico = z.infer<typeof DadosServico>;

export const NovoServico = DadosServico;
export type NovoServico = DadosServico;
export const EdicaoServico = DadosServico;
export type EdicaoServico = DadosServico;

export const SituacaoServico = z.object({ ativo: z.boolean() });
export type SituacaoServico = z.infer<typeof SituacaoServico>;

export const DadosTurno = z.object({ letra: LetraTurno, inicio: Hora, fim: Hora });
export type DadosTurno = z.infer<typeof DadosTurno>;

export type TurnoSalvo = {
  id: string;
  letra: LetraTurno;
  inicio: string;
  fim: string;
  duracaoMinutos: number;
  turnosPadrao: TurnoPadrao[];
  /** 6.264.1: o item "Turno (ESE)" do catálogo do ESE; nulo (ou ausente) quando o turno não vai ao ESE. A API sempre envia */
  eseTurnoId?: string | null;
};

export type Servico = NaFicha & {
  /** 6.98.5: a sigla da unidade dona quando o cadastro desce para quem o lê (só leitura); nulo ou ausente no da própria unidade */
  herdadoDe?: string | null;
  /** 6.98.6: a sigla da unidade cuja trava deixa este cadastro próprio guardado, sem valer */
  guardadoPor?: string | null;
  /** 6.98.7: há mudança de cima por ler nesta adaptação */
  mudouEmCima?: boolean;
  id: string;
  nome: string;
  tipo: TipoServico;
  operacao: string | null;
  rotuloImpressao: string | null;
  cor: string;
  /** Pode tirar o militar do Adm do expediente (6.37): ligada no Saldo, desligada nos demais. Desligada, lançar no horário do expediente é choque. */
  tiraDoExpediente: boolean;
  /** 6.106: "Não usa escala nem guarnição" (a marca do Expediente, e de quem mais a ligar) */
  semEscala: boolean;
  /** 6.174: considera o voluntariado (RN-141): quem não marcou o horário fica à parte na escolha do militar, e os horários do serviço cortam os blocos do dia nas escalas marcadas */
  consideraVoluntariado: boolean;
  /** 6.265 (RN-174): quem tira o serviço, pela jornada do militar no dia; as recusas e as marcas da Grade leem esta marca, e não o nome do serviço */
  quemTira?: QuemTira;
  ativo: boolean;
  /** serviço fixo do sistema (Pronto, Saldo, Expediente e JES): nome, tipo e situação não mudam */
  fixo: boolean;
  /** 6.300: é o Serviço Administrativo de alguma unidade (hoje o Expediente): a marca "sem escala" dele não sai. A API sempre envia */
  administrativo?: boolean;
  /** 6.264.1: o item "Categoria (ESE)" do catálogo do ESE; nulo (ou ausente) quando o serviço não vai ao ESE. A API sempre envia */
  eseCategoriaId?: string | null;
  /** na ordem A, B, C */
  turnos: TurnoSalvo[];
};

/** Cores iniciais da especificação de telas; os demais serviços recebem COR_PADRAO_SERVICO. */
export const CORES_SERVICO: Record<string, string> = {
  Pronto: '#2F8F5B',
  JES: '#6E56A8',
  Saldo: '#2B7BB9',
  Bioma: '#C08A1E',
  'PE Seguro': '#3C5F9C',
  Defensoria: '#8C4A7A',
  Expediente: '#8A94A1',
};
export const COR_PADRAO_SERVICO = '#5B6675';

/** '08:00' -> '08h', '07:30' -> '07h30'. */
export function textoHora(hhmm: string): string {
  const [h, m] = hhmm.split(':');
  return m === undefined || m === '00' ? `${h}h` : `${h}h${m}`;
}

/** '08:00', '20:00' -> '08h–20h'. */
export function textoFaixa(inicio: string, fim: string): string {
  return `${textoHora(inicio)}–${textoHora(fim)}`;
}
