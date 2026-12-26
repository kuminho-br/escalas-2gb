// O catálogo do ESE (o sistema antigo de escalas do CBMPE) e as equivalências nos cadastros (6.264.1): a primeira metade da exportação da escala para o ESE.
// O catálogo é do administrador; cada campo de equivalência é uma escolha desse catálogo (sem texto livre), e vazio quer dizer "não vai ao ESE".
import { z } from 'zod';
import { Data, Id } from './comum.ts';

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

/** A unidade: a OME e o Ponto-base, em qualquer unidade. O campo que não vem não muda; `null` tira a marca. */
export const EquivalenciaDaUnidade = z
  .object({ omeId: Id.nullable(), pontoBaseId: Id.nullable() })
  .partial()
  .strict()
  .refine((d) => Object.keys(d).length > 0, 'Informe o que mudar.');
export type EquivalenciaDaUnidade = z.infer<typeof EquivalenciaDaUnidade>;

export type EquivalenciaDaUnidadeNaTela = { omeId: string | null; pontoBaseId: string | null };

/** O modo do bloco "No ESE" de uma guarnição numa unidade (6.268.1): a exportação normal ou a acumulada (quando a guarnição acumula outra inteira). */
export const ModoDoEse = z.enum(['normal', 'acumulada']);
export type ModoDoEse = z.infer<typeof ModoDoEse>;

/** O lançamento do bloco de uma unidade. `null` apaga o bloco inteiro dela naquele modo (com as funções): a unidade volta a seguir a de cima. */
export const LancamentoDoBlocoDoEse = z.object({ lancamentoId: Id.nullable() }).strict();
export type LancamentoDoBlocoDoEse = z.infer<typeof LancamentoDoBlocoDoEse>;

/**
 * As funções do ESE do bloco de uma unidade: uma por chave (a função principal e as acumuladas, que são `[]` na marca simples). `eseFuncaoId: null` apaga a linha da unidade naquela chave;
 * as chaves que não vierem não mudam. As acumuladas são ordenadas e sem repetição pela API.
 */
export const FuncoesDoBlocoDoEse = z
  .object({
    itens: z
      .array(z.object({ funcaoId: Id, acumuladas: z.array(Id).max(20, 'Há funções acumuladas demais.'), eseFuncaoId: Id.nullable() }).strict())
      .max(200, 'Há funções demais.'),
  })
  .strict();
export type FuncoesDoBlocoDoEse = z.infer<typeof FuncoesDoBlocoDoEse>;

/** Uma função do ESE que vale para a unidade: `de` é a sigla da unidade de onde veio a marca, ou `null` quando é da própria unidade. */
export type FuncaoDoBlocoDoEse = { funcaoId: string; acumuladas: string[]; eseFuncaoId: string; de: string | null };

/** O que vale para a unidade num modo: o lançamento (`lancamentoDe` é a sigla de onde veio, `null` se é da própria unidade ou se não há) e as funções. */
export type BlocoDoEse = { lancamentoId: string | null; lancamentoDe: string | null; funcoes: FuncaoDoBlocoDoEse[] };
/** O que vale nos dois modos. A API de leitura e de gravação traz também `cima`: o que valeria sem as marcas da própria unidade (para a tela saber o que há para seguir). */
export type BlocosDoEse = { normal: BlocoDoEse; acumulada: BlocoDoEse; cima?: { normal: BlocoDoEse; acumulada: BlocoDoEse } };

export const MSG_ITEM_DESATIVADO = 'Este item do ESE está desativado.';
export const MSG_ITEM_EM_USO = 'Este item já está marcado em algum cadastro.';
export const MSG_ITEM_DE_OUTRO_TIPO = 'O item do ESE não é do tipo certo para este campo.';
export const MSG_FUNCAO_FORA_DA_GUARNICAO = 'A função não faz parte desta guarnição.';
export const MSG_GUARNICAO_SEM_LANCAMENTO = 'Marque antes o grupo e o lançamento do ESE da guarnição.';
export const MSG_FUNCAO_DE_OUTRO_LANCAMENTO = 'Esta função do ESE não pertence ao lançamento da guarnição.';
export const MSG_COMBINACAO_SEM_ACUMULADA = 'Escolha ao menos uma função acumulada diferente da principal.';

// ---- 6.264.2: a exportação da escala para o ESE ----

/** Uma linha do ESE: o bloco (OME, ponto-base, grupo, lançamento, turno e dia) e o militar (matrícula de 7 dígitos, categoria e função). Os textos são os do ESE, copiados no momento. */
export type LinhaDoEse = { dia: string; ome: string; pontoBase: string; grupo: string; lancamento: string; turno: string; categoria: string; funcao: string; matricula: string };

export const TipoDeExportacaoDoEse = z.enum(['completa', 'diferenca']);
export type TipoDeExportacaoDoEse = z.infer<typeof TipoDeExportacaoDoEse>;

/** Por que uma alocação não vai ao ESE. */
export type MotivoDeForaDoEse = 'ome' | 'ponto_base' | 'categoria' | 'turno' | 'sem_guarnicao' | 'guarnicao' | 'funcao' | 'so_no_editar';

/** Como cada motivo aparece na tela, no plural ("12 sem função do ESE na guarnição"). */
export const TEXTO_DO_MOTIVO_DE_FORA: Record<MotivoDeForaDoEse, string> = {
  ome: 'sem OME do ESE na unidade nem nas de cima',
  ponto_base: 'sem Ponto-base do ESE na unidade',
  categoria: 'sem categoria do ESE no serviço',
  turno: 'sem turno do ESE no turno do serviço',
  sem_guarnicao: 'sem guarnição',
  guarnicao: 'sem grupo e lançamento do ESE na guarnição',
  funcao: 'sem função do ESE na guarnição',
  so_no_editar: 'função que só existe na tela Editar do ESE',
};

/**
 * Um cadastro que a escala usa e está sem equivalência: `onde` é o caminho da tela para marcar. `combinacao` (6.268.2) é a combinação "função principal + acumuladas" que o bloco da guarnição não marcou;
 * `acumulada` é a guarnição que absorveu outra e não tem o bloco acumulado. Nesses dois, `texto` é a frase inteira que a tela mostra (nos outros, a tela monta "nome: campo").
 */
export type FaltandoNoEse = { cadastro: 'unidade' | 'servico' | 'turno' | 'guarnicao' | 'funcao' | 'combinacao' | 'acumulada'; id: string; nome: string; campo: string; onde: string; texto?: string };

/** Os dias de uma exportação (6.302, "Alguns dias"): de `de` até `ate`, os dois incluídos; um dia só é `de` = `ate`. Datas `aaaa-mm-dd`. */
export type RecorteDoEse = { de: string; ate: string };

/** A conferência antes de gerar o script: quanto vai, o que fica de fora e por quê, o que falta marcar. `recorte` são os "Alguns dias" (6.302); nulo é o mês inteiro. */
export type ConferenciaDoEse = {
  tipo: TipoDeExportacaoDoEse;
  recorte: RecorteDoEse | null;
  /** as linhas a incluir (militares) e os blocos em que elas se agrupam */
  incluir: number;
  blocos: number;
  /** na diferença, as linhas que o escalante tira à mão no ESE; na completa, 0 */
  tirar: number;
  deFora: { motivo: MotivoDeForaDoEse; quantidade: number }[];
  faltando: FaltandoNoEse[];
  /** 6.268.2: as linhas que foram com a função de uma combinação ("CHEFE / MOTORISTA") */
  combinadas: number;
  /** 6.268.2: as guarnições que foram na exportação acumulada e em quantos dias */
  acumuladas: { guarnicao: string; dias: number }[];
  /** 6.268.2: o que o escalante precisa saber e não trava a exportação (as vagas de uma guarnição acumuladas por militares de duas guarnições) */
  avisos: string[];
  /** a última exportação desta escala neste mês que cobriu algum dia do recorte (o mês inteiro, ou os dias escolhidos), quando houve */
  anterior: { em: string; por: string | null; tipo: TipoDeExportacaoDoEse; recorte: RecorteDoEse | null } | null;
  avisoDaCompleta: string | null;
};

/**
 * O pedido de uma exportação: o tipo e o recorte (`de` e `ate` nulos são o mês inteiro; um só dos dois é recusado). O modo ensaio saiu na 6.292: um corpo com `ensaio` é recusado.
 * A rota diz `MSG_DIA_FORA_DO_MES` quando o erro é de um dos dois campos.
 */
export const NovaExportacaoDoEse = z
  .object({ tipo: TipoDeExportacaoDoEse, de: Data.nullable(), ate: Data.nullable() })
  .strict()
  .refine((d) => (d.de === null) === (d.ate === null), { message: 'Escolha um dia do mês da escala.', path: ['de'] });
export type NovaExportacaoDoEse = z.infer<typeof NovaExportacaoDoEse>;

/** O que o POST devolve (e o `GET /api/ese/exportacoes/:id`): o script e as linhas, as a incluir e as a tirar à mão. Toda exportação é gravada (a que entra no histórico e serve de base à próxima diferença). */
export type ExportacaoDoEse = { id: string; tipo: TipoDeExportacaoDoEse; recorte: RecorteDoEse | null; em: string; script: string; incluir: LinhaDoEse[]; tirar: LinhaDoEse[] };

export type ItemDoHistoricoDoEse = { id: string; tipo: TipoDeExportacaoDoEse; recorte: RecorteDoEse | null; em: string; por: string | null; estadoDaEscala: string; incluir: number; tirar: number };

export const MSG_RASCUNHO_NAO_EXPORTA = 'Lance a prévia antes de exportar para o ESE.';
export const MSG_NADA_MUDOU_NO_ESE = 'Nada mudou desde a última exportação.';
export const MSG_NADA_VAI_AO_ESE = 'Nenhuma linha da escala vai ao ESE. Veja o que falta marcar.';
/** Os dias escolhidos em "Alguns dias" (os dois campos) têm de ser do mês da escala. */
export const MSG_DIA_FORA_DO_MES = 'Escolha um dia do mês da escala.';
export const MSG_ULTIMO_ANTES_DO_PRIMEIRO = 'O último dia vem antes do primeiro.';

/** Por que o recorte pedido não vale (`null` se vale): só um dos campos, dia fora do mês da escala ou "até" antes de "de". Sem os dois, é o mês inteiro. */
export function recusaDoRecorte(de: string | null, ate: string | null, mes: string): string | null {
  if (de === null && ate === null) return null;
  if (de === null || ate === null || de.slice(0, 7) !== mes || ate.slice(0, 7) !== mes) return MSG_DIA_FORA_DO_MES;
  return ate < de ? MSG_ULTIMO_ANTES_DO_PRIMEIRO : null;
}
