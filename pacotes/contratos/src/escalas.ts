// Escalas: serviços reunidos na ordem de preenchimento, publicação e guarnições por turno (versões).
import type { Adaptacao, NaFicha } from './adaptacao.ts';
import { z } from 'zod';
import { Hora, Id, LIMITE_NOME, Nome } from './comum.ts';
import { PapelNaRodada } from './oficiais.ts';
import { LetraTurno } from './servicos.ts';

export const MilitaresDoc = z.enum(['todos', 'escalados']);
export const DiasDoc = z.enum(['todos', 'com_escalados']);

/** O jeito de distribuir os serviços da escala: a pré-escala (as de sempre) ou a rodada de cotas (a escala dos oficiais, entrega 6.27). */
export const Distribuicao = z.enum(['pre_escala', 'rodada_de_cotas']);
export type Distribuicao = z.infer<typeof Distribuicao>;

/**
 * `distribuicao` e `resumoPorMilitar` são opcionais na edição: sem eles, o jeito de distribuir e o resumo do documento não mudam. 6.161.1: o mesmo vale para quem assina a escala (`assinanteId`, `assinanteFuncao`):
 * ausente não muda nada, `null` tira.
 */
export const DadosEscala = z.object({
  nome: Nome,
  titulo: Nome,
  militaresDoc: MilitaresDoc,
  diasDoc: DiasDoc,
  resumoPorMilitar: z.boolean().optional(),
  /** 6.285: a coluna "Serviço" no PDF da escala do mês e da executada; sem o campo, a edição não o muda */
  servicoNoPdf: z.boolean().optional(),
  distribuicao: Distribuicao.optional(),
  assinanteId: z.string().uuid().nullable().optional(),
  assinanteFuncao: z.string().trim().max(80).nullable().optional(),
});
export type DadosEscala = z.infer<typeof DadosEscala>;

export const NovaEscala = z.object({ nome: Nome });
export type NovaEscala = z.infer<typeof NovaEscala>;
export const EdicaoEscala = DadosEscala;
export type EdicaoEscala = DadosEscala;

export const SituacaoEscala = z.object({ ativa: z.boolean() });
export type SituacaoEscala = z.infer<typeof SituacaoEscala>;

/** O gestor escolhe se a escala entra na montagem dos blocos do dia no voluntariado. */
export const MarcaDeBlocos = z.object({ montaBlocos: z.boolean() });
export type MarcaDeBlocos = z.infer<typeof MarcaDeBlocos>;

/**
 * `papeis` (6.313.1): na escala de rodada de cotas (a dos oficiais), o papel de cada serviço da lista, pelo id: "saldo" (exatamente um) ou "lancado_antes". A API recusa a lista com serviço sem papel e com mais de um do
 * saldo; nas outras escalas o campo é ignorado.
 */
export const ServicosDaEscala = z
  .object({ servicoIds: z.array(Id), papeis: z.record(Id, PapelNaRodada).optional() })
  .refine((s) => new Set(s.servicoIds).size === s.servicoIds.length, { path: ['servicoIds'], message: 'Este serviço já está na escala.' });
export type ServicosDaEscala = z.infer<typeof ServicosDaEscala>;

export const VinculosDaEscala = z
  .object({ itens: z.array(z.object({ guarnicaoId: Id, inicio: Hora, fim: Hora })) })
  .superRefine((v, ctx) => {
    const vistos = new Set<string>();
    v.itens.forEach((it, i) => {
      const k = `${it.guarnicaoId}|${it.inicio}|${it.fim}`;
      if (vistos.has(k)) ctx.addIssue({ code: 'custom', path: ['itens', i, 'inicio'], message: 'Esta guarnição já está nesta faixa.' });
      vistos.add(k);
    });
  });
export type VinculosDaEscala = z.infer<typeof VinculosDaEscala>;

/** Uma coluna da matriz: um horário distinto entre os turnos dos serviços da escala. */
export type FaixaDaEscala = { inicio: string; fim: string; letras: LetraTurno[]; servicos: string[] };

export type LinhaEscala = { id: string; nome: string; ativa: boolean; servicos: string[]; /** 6.307.1: a escala tem o serviço do papel do rodízio (o Pronto) para a unidade que a lê, seja qual for o nome dele; a Escala do mês abre por ela. Ausente vale falso */ comRodizio?: boolean; montaBlocosVoluntariado: boolean; distribuicao: Distribuicao; /** 6.98.5: a sigla da dona quando a escala desce para quem a lê; nulo ou ausente na própria */ herdadoDe?: string | null; /** 6.236: na escala que desce, a sigla de quem decide a marca "Entra nos blocos" que vale para a unidade; nulo quando a marca é dela (é a dona ou tem marca própria que vale) */ blocosDe?: string | null; /** 6.98.6: presente quando o cadastro é a adaptação de um de cima */ adaptacao?: Adaptacao | null; /** 6.98.6: a sigla da unidade cuja trava deixa este cadastro próprio guardado, sem valer */ guardadoPor?: string | null; /** 6.98.7: há mudança de cima por ler nesta adaptação */ mudouEmCima?: boolean; /** 6.322: a unidade desligou esta escala herdada (ou uma de cima desligou para ela): `desde` é o mês de começo e `por`, a sigla da unidade de cima que desligou (nulo quando foi esta). Presente com o desligamento em vigor no mês da lista ou que começa depois dele */ desligada?: DesligamentoDaEscala };
/** 6.322: o desligamento de uma escala herdada na unidade: o mês de começo ('aaaa-mm'), a sigla de quem desligou, quando foi uma unidade de cima, e o mês em que ela volta a valer, quando o religar já foi marcado para depois (nulo ou ausente: sem data para voltar). */
export type DesligamentoDaEscala = { desde: string; por: string | null; ate?: string | null };

export type VinculoSalvo = { guarnicaoId: string; guarnicao: string; ativaNoMes: boolean; inicio: string; fim: string };

export type Escala = NaFicha & {
  /** 6.98.5: a sigla da unidade dona quando o cadastro desce para quem o lê (só leitura); nulo ou ausente no da própria unidade */
  herdadoDe?: string | null;
  id: string;
  nome: string;
  titulo: string;
  militaresDoc: z.infer<typeof MilitaresDoc>;
  diasDoc: z.infer<typeof DiasDoc>;
  /** o PDF da escala do mês leva, depois da tabela, uma linha por militar escalado com os serviços dele (6.173) */
  resumoPorMilitar: boolean;
  /** 6.285: o PDF da escala do mês e o da executada levam a coluna "Serviço", depois da Matrícula */
  servicoNoPdf: boolean;
  /** 6.161.1: o militar que assina o PDF da escala do mês (nulo: sai "Comandante da {sigla}") e a função dele, digitada (impressa abaixo do nome; só vale com o militar) */
  assinante: { militarId: string; posto: string; nomeGuerra: string } | null;
  assinanteFuncao: string | null;
  ativa: boolean;
  distribuicao: Distribuicao;
  /** os serviços desta escala que pedem voluntariado cortam o dia em blocos no voluntariado */
  montaBlocosVoluntariado: boolean;
  /** `papel` (6.313.1): só na escala de rodada de cotas, o que o serviço faz nela (o do saldo ou lançado antes); nulo ou ausente nas outras e no serviço ainda sem papel */
  servicos: { id: string; nome: string; cor: string; ativo: boolean; papel?: PapelNaRodada | null }[];
  /** faixas distintas dos turnos dos serviços, em ordem de início */
  faixas: FaixaDaEscala[];
  /** verdadeiro se cada letra tem uma faixa só e cada faixa uma letra só: a coluna mostra a letra junto do horário */
  comLetra: boolean;
  /** da vigência mais recente para a mais antiga */
  vinculos: { vigencia: string; itens: VinculoSalvo[] }[];
};

/** Título padrão de uma escala nova (como no protótipo), cortado no limite do título para um nome de 120 caracteres não virar título que a tela recusa. */
export const tituloPadraoEscala = (nome: string): string => `ESCALA ${nome.trim().toUpperCase()}`.slice(0, LIMITE_NOME).trimEnd();
