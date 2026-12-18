// O catálogo do ESE (o sistema antigo de escalas do CBMPE) e as equivalências nos cadastros (6.264.1): a primeira metade da exportação da escala para o ESE.
// O catálogo é do administrador; cada campo de equivalência é uma escolha desse catálogo (sem texto livre), e vazio quer dizer "não vai ao ESE".
import { z } from 'zod';
import { Id } from './comum.ts';

export const TipoDeItemDoEse = z.enum(['ome', 'ponto_base', 'grupo', 'lancamento', 'categoria', 'turno', 'funcao']);
export type TipoDeItemDoEse = z.infer<typeof TipoDeItemDoEse>;

/** Na ordem em que a tela mostra os blocos do catálogo. */
export const TIPOS_DO_ESE: readonly TipoDeItemDoEse[] = ['ome', 'ponto_base', 'categoria', 'turno', 'grupo', 'lancamento', 'funcao'];

/** Uma opção de lista do ESE. O lançamento tem o grupo por pai e a função tem o lançamento; os outros tipos não têm pai. */
export type ItemDoEse = {
  id: string;
  tipo: TipoDeItemDoEse;
  /** o texto exato, como aparece no ESE */
  nome: string;
  /** o código da opção no ESE, quando conhecido */
  codigoEse: string | null;
  paiId: string | null;
  /** a função só aparece na tela Editar do ESE: o lançamento só vai pela Inclusão, então a linha do militar nela não vai na exportação */
  soNoEditar: boolean;
  ativo: boolean;
  ordem: number;
};

const NomeDoItem = z.string().trim().min(1, 'Informe o nome.').max(120, 'Use no máximo 120 caracteres.');
const CodigoDoItem = z
  .string()
  .trim()
  .max(20, 'Use no máximo 20 caracteres.')
  .transform((c) => (c === '' ? null : c))
  .nullable();

/** O `tipo` só entra na criação. O lançamento e a função pedem o `paiId` (o grupo e o lançamento); os outros tipos não o aceitam. */
export const NovoItemDoEse = z
  .object({
    tipo: TipoDeItemDoEse,
    nome: NomeDoItem,
    codigoEse: CodigoDoItem.optional(),
    paiId: Id.nullish(),
    soNoEditar: z.boolean().optional(),
    ordem: z.number().int().min(0).max(100000).optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    const temPai = d.tipo === 'lancamento' || d.tipo === 'funcao';
    if (temPai && !d.paiId) ctx.addIssue({ code: 'custom', path: ['paiId'], message: d.tipo === 'lancamento' ? 'Escolha o grupo.' : 'Escolha o lançamento.' });
    if (!temPai && d.paiId) ctx.addIssue({ code: 'custom', path: ['paiId'], message: 'Este tipo de item não tem item de cima.' });
    if (d.soNoEditar && d.tipo !== 'funcao') ctx.addIssue({ code: 'custom', path: ['soNoEditar'], message: 'A marca "só no Editar" é só das funções.' });
  });
export type NovoItemDoEse = z.infer<typeof NovoItemDoEse>;

/** Só o que vier é mudado. O tipo não se troca; o `paiId` só muda com o item ainda sem marca em cadastro nenhum. */
export const EdicaoItemDoEse = z
  .object({
    nome: NomeDoItem,
    codigoEse: CodigoDoItem,
    paiId: Id,
    soNoEditar: z.boolean(),
    ativo: z.boolean(),
    ordem: z.number().int().min(0).max(100000),
  })
  .partial()
  .strict()
  .refine((d) => Object.keys(d).length > 0, 'Informe o que mudar.');
export type EdicaoItemDoEse = z.infer<typeof EdicaoItemDoEse>;

/** A equivalência de um cadastro com um item só (serviço, turno e guarnição). `null` tira a marca: o cadastro não vai ao ESE. */
export const EquivalenciaDoEse = z.object({ itemId: Id.nullable() }).strict();
export type EquivalenciaDoEse = z.infer<typeof EquivalenciaDoEse>;

/** A unidade: a OME (só no Grupamento) e o Ponto-base (só na Seção). O campo que não vem não muda; `null` tira a marca. */
export const EquivalenciaDaUnidade = z
  .object({ omeId: Id.nullable(), pontoBaseId: Id.nullable() })
  .partial()
  .strict()
  .refine((d) => Object.keys(d).length > 0, 'Informe o que mudar.');
export type EquivalenciaDaUnidade = z.infer<typeof EquivalenciaDaUnidade>;

export type EquivalenciaDaUnidadeNaTela = { omeId: string | null; pontoBaseId: string | null };

/** A função do ESE de cada função da guarnição. A lista inteira substitui a da guarnição; `eseFuncaoId: null` apaga a marca daquela função. */
export const FuncoesDoEseDaGuarnicao = z
  .object({ funcoes: z.array(z.object({ funcaoId: Id, eseFuncaoId: Id.nullable() }).strict()).max(200, 'Há funções demais.') })
  .strict();
export type FuncoesDoEseDaGuarnicao = z.infer<typeof FuncoesDoEseDaGuarnicao>;

/** Como a ficha da guarnição traz as funções marcadas. */
export type FuncaoDoEseDaGuarnicao = { funcaoId: string; eseFuncaoId: string };

export const MSG_ITEM_DESATIVADO = 'Este item do ESE está desativado.';
export const MSG_ITEM_EM_USO = 'Este item já está marcado em algum cadastro.';
export const MSG_ITEM_DE_OUTRO_TIPO = 'O item do ESE não é do tipo certo para este campo.';
export const MSG_FUNCAO_FORA_DA_GUARNICAO = 'A função não faz parte desta guarnição.';
export const MSG_GUARNICAO_SEM_LANCAMENTO = 'Marque antes o grupo e o lançamento do ESE da guarnição.';
export const MSG_FUNCAO_DE_OUTRO_LANCAMENTO = 'Esta função do ESE não pertence ao lançamento da guarnição.';
