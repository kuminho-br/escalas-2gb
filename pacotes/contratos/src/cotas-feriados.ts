// Feriados (por unidade, herdados de cima) e cotas das operações (por mês, por serviço, com os dias opcionais).
import { z } from 'zod';
import { Data, Id, Mes, Nome } from './comum.ts';

const Ano = z.number().int('Use um ano com 4 dígitos.').min(1900, 'Use um ano a partir de 1900.').max(2200, 'Use um ano até 2200.');

export const NovoFeriado = z.object({ data: Data, descricao: Nome, fixo: z.boolean() });
export type NovoFeriado = z.infer<typeof NovoFeriado>;
export const EdicaoFeriado = NovoFeriado.partial();
export type EdicaoFeriado = z.infer<typeof EdicaoFeriado>;

/** "Copiar feriados fixos": os da própria unidade, do ano `de` para o ano `para`. */
export const CopiaDeFeriados = z.object({ de: Ano, para: Ano });
export type CopiaDeFeriados = z.infer<typeof CopiaDeFeriados>;

export type Feriado = {
  id: string;
  /** aaaa-mm-dd */
  data: string;
  descricao: string;
  /** cai no mesmo dia todo ano */
  fixo: boolean;
  /** sigla da unidade que cadastrou */
  unidadeSigla: string;
  /** vem de uma unidade acima: aparece, mas não se edita aqui */
  herdado: boolean;
};

/** A quantidade de uma cota: de 0 a 10000 (6.296: a cota de 0 vale, com a sobra do mês anterior ou sem ela). */
const QuantidadeDaCota = z.number().int('Use um número inteiro.').min(0, 'Use um número a partir de 0.').max(10000, 'Use no máximo 10000.');

export const NovaCota = z.object({
  mes: Mes,
  servicoId: Id,
  quantidade: QuantidadeDaCota,
  prioridade: z.number().int('Use um número inteiro.').min(1, 'Use um número a partir de 1.').max(1000, 'Use no máximo 1000.'),
  /** "Acumula para o mês seguinte" (6.178): sem o campo, vale `true`. Só a cota com a opção ligada passa adiante o que faltou escalar no mês (a sobra, RN-143). */
  acumula: z.boolean().optional(),
});
export type NovaCota = z.infer<typeof NovaCota>;
export const EdicaoCota = NovaCota.omit({ mes: true }).partial();
export type EdicaoCota = z.infer<typeof EdicaoCota>;

/**
 * "Copiar cotas de <mês>": as cotas do mês `de` para o mês `para`. Sem `itens`, copia todas, como sempre. Com `itens` (6.296, item 264), só os serviços da lista, cada um com a quantidade dada (0 inclusive):
 * a lista vem da leitura prévia (`ItemDaCopiaDeCotas`), e só se aceitam os que ela marcou como `entra`.
 */
export const CopiaDeCotas = z.object({ de: Mes, para: Mes, itens: z.array(z.object({ servicoId: Id, quantidade: QuantidadeDaCota })).max(200, 'Use no máximo 200 cotas.').optional() });
export type CopiaDeCotas = z.infer<typeof CopiaDeCotas>;

/**
 * Uma cota do mês de origem na leitura prévia da cópia (6.296): o que vai entrar e o que não vai. `entra` se o serviço está ativo e o destino ainda não tem cota nele; `desativado` e `ja_existe` não entram.
 * `prioridade` e `acumula` vêm da origem e não se mudam na cópia.
 */
export type ItemDaCopiaDeCotas = { servicoId: string; servico: string; cor: string; quantidade: number; prioridade: number; acumula: boolean; situacao: 'entra' | 'desativado' | 'ja_existe' };

/** Quem está escalado no serviço da cota num dia (6.296): a leitura que a tela faz antes de marcar "Sem cota neste dia". `nomes` em ordem de antiguidade, cada um como nas placas (`2º Sgt NOVAES`). */
export type EscaladosNoDia = { servico: string; nomes: string[] };

/**
 * Um dia da cota (6.72): o dia obrigatório (`minimo` 1) ou com meta (`minimo` N). `maximo` é o teto do dia. O resto do total do mês vale nos outros dias.
 * O dia sem cota (6.296, item 263) é o dia de meta 0 e máximo 0: ninguém do serviço é escalado nele (`diaSemCota`). A meta 0 só existe nele.
 */
export const DiaDaCota = z
  .object({
    data: Data,
    minimo: z.number().int('Use um número inteiro.').min(0, 'Use um número a partir de 0.').max(10000, 'Use no máximo 10000.'),
    maximo: z.number().int('Use um número inteiro.').min(0, 'Use um número a partir de 0.').max(10000, 'Use no máximo 10000.').nullable(),
  })
  .refine((d) => d.minimo >= 1 || d.maximo === 0, { message: 'A reserva só pode ser 0 no dia sem cota.', path: ['minimo'] });
export type DiaDaCota = z.infer<typeof DiaDaCota>;

/** O dia sem cota (6.296): o máximo do dia é 0. É o único jeito de reconhecê-lo; nada compara `maximo === 0` solto. */
export const diaSemCota = (d: { maximo: number | null }): boolean => d.maximo === 0;

/** Trocar os dias de uma cota: a lista nova substitui a inteira (vazia, limpa). */
export const DiasDaCota = z.object({ dias: z.array(DiaDaCota).max(31, 'Use no máximo 31 dias.') });
export type DiasDaCota = z.infer<typeof DiasDaCota>;

export type Cota = Omit<NovaCota, 'acumula'> & {
  /** `null` na linha só da sobra (6.178): o mês não tem cota do serviço, mas veio sobra do mês anterior; essa linha tem `quantidade` 0 e não se edita nem se remove */
  id: string | null;
  servico: string;
  cor: string;
  /** a opção "Acumula para o mês seguinte"; na linha só da sobra, sempre `false` */
  acumula: boolean;
  /** alocações do serviço no mês, em escalas da unidade */
  distribuidas: number;
  /** quanto da sobra própria deste mês o seguinte já usou (6.200): não resta mais aqui, e as telas descontam */
  usadaPeloSeguinte: number;
  /** o que faltou escalar no mês anterior e entra neste (`mes` é o mês anterior, `aaaa-mm`); `null` sem sobra (RN-143) */
  sobra: { quantidade: number; mes: string } | null;
  /** a cota disponível no mês: a quantidade recebida mais a sobra; é por ela que a trava da cota acabada (RN-126) conta */
  disponivel: number;
  /** os dias com meta, em ordem de data; vazio quando só o total do mês vale */
  dias: DiaDaCota[];
  /** os serviços que contam como o da cota para a unidade (6.211): o fixo de cima e o da escala (o JES) são o mesmo serviço; a Escala do mês casa a cota com os serviços dela por esta lista */
  equivalentes?: string[];
};

export type ResultadoDaCopia = { copiados: number };

/** A cópia de cotas também diz quantas do mês de origem ficaram de fora por serem de serviço desativado (e o destino ainda não tinha). */
export type ResultadoDaCopiaDeCotas = ResultadoDaCopia & { puladas: number };

/** As cotas de uma unidade abaixo da que se está vendo (6.202): só para ver; `sigla` é o rótulo da unidade (o mesmo das exportações). */
export type CotasDaUnidadeAbaixo = { unidadeId: string; sigla: string; cotas: Cota[] };
