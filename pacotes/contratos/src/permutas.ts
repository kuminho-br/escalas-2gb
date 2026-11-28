// Permutas (6.85): dois militares trocam dois serviços do mesmo mês, e o gestor da unidade autoriza no sistema.
import { z } from 'zod';
import { Id } from './comum.ts';
import { Justificativa } from './escala-do-mes.ts';

export const SITUACOES_DA_PERMUTA = ['aguardando_aceite', 'aguardando_aprovacao', 'autorizada', 'recusada', 'desfeita'] as const;
export type SituacaoDaPermuta = (typeof SITUACOES_DA_PERMUTA)[number];
/** Como a situação aparece na tela. */
export const ROTULO_DA_SITUACAO: Record<SituacaoDaPermuta, string> = {
  aguardando_aceite: 'Esperando o colega',
  aguardando_aprovacao: 'Aguardando aprovação',
  autorizada: 'Autorizada',
  recusada: 'Recusada',
  desfeita: 'Desfeita',
};

/** Registrar uma permuta entre duas alocações. `comoGestor` (só quem é gestor): "autorizar" registra e autoriza; "so-registrar" deixa aguardando a aprovação. */
export const NovaPermuta = z.object({
  alocacaoA: Id,
  alocacaoB: Id,
  motivo: z.string().trim().min(3, 'Diga o motivo da permuta.').max(500),
  comoGestor: z.enum(['autorizar', 'so-registrar']).optional(),
  justificativa: Justificativa,
});
export type NovaPermuta = z.infer<typeof NovaPermuta>;

/** A conferência antes de gravar: as duas alocações (e só elas). */
export const ParaConferir = z.object({ alocacaoA: Id, alocacaoB: Id });
export type ParaConferir = z.infer<typeof ParaConferir>;

export const RecusaDaPermuta = z.object({ motivo: z.string().trim().min(3, 'Diga o motivo da recusa.').max(500), justificativa: Justificativa });
export type RecusaDaPermuta = z.infer<typeof RecusaDaPermuta>;
export const DecisaoDaPermuta = z.object({ justificativa: Justificativa });

/** Um dos dois serviços: quem o deixa, quem o assume e a vaga (guarnição e função) que o novo dono fica. `alocacaoId` é nulo quando a alocação foi apagada depois (pela Grade). */
export type ItemDaPermuta = {
  alocacaoId: string | null;
  data: string;
  letra: string;
  inicio: string;
  fim: string;
  servico: string;
  deixa: { militarId: string; nome: string };
  assume: { militarId: string; nome: string };
  vaga: string | null;
};

export type Permuta = {
  id: string;
  /** "12/2026" */
  numero: string;
  situacao: SituacaoDaPermuta;
  motivo: string;
  itens: [ItemDaPermuta, ItemDaPermuta];
  registradaPor: string;
  registradaEm: string;
  decididaPor: string | null;
  decididaEm: string | null;
  motivoDaRecusa: string | null;
  avisos: string[];
};

export type ConferenciaDaPermuta = { pode: boolean; recusa: string | null; avisos: string[]; /** "Mesmo mês, mesmo serviço (JES) e mesma duração (12 h)." */ resumo: string };
