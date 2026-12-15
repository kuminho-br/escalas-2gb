// A tela inicial (6.102.2): os acessos da pessoa a cada carta do mosaico, que decidem o tamanho das cartas.
import { z } from 'zod';
import { Data } from './comum.ts';

/** As cartas cuja entrada se conta. O Laboratório abre uma janela e os Retornos são do administrador: nenhum dos dois entra. A mesma lista está no banco (0079). */
export const CARTAS_CONTADAS = ['escalas', 'peculio', 'estrutura', 'visualizacao', 'minha-ficha', 'meu-voluntariado', 'instrucoes', 'configuracoes'] as const;
export type CartaContada = (typeof CARTAS_CONTADAS)[number];

export const NovoAcesso = z.object({ carta: z.enum(CARTAS_CONTADAS) });
export type NovoAcesso = z.infer<typeof NovoAcesso>;

/** Quantas vezes a pessoa entrou em cada carta nos últimos 30 dias (hoje incluído); só as cartas com acesso aparecem. */
export type AcessosDaPessoa = { acessos: Partial<Record<CartaContada, number>> };

/** Um dos quatro números da "Gestão à vista" (6.102.6): o valor já escrito ("3", "24 h", "18/24", "—"), a legenda no singular ou no plural e se pede atenção (âmbar). `instrucao` marca o que vem das Instruções (6.188): a tela só o mostra onde elas existem. */
export type NumeroDaVista = { valor: string; legenda: string; atencao: boolean; instrucao?: true };

/**
 * A "Gestão à vista" da tela inicial (6.102.6), com os quatro números sempre na mesma ordem. `perfil: 'gestao'`: quem tem nível de acesso na unidade de trabalho (vagas vazias no mês, de serviço agora,
 * permutas aguardando, quantos leram a instrução), com a sigla da unidade e ", agora" ao lado do título. `perfil: 'militar'`: quem não tem (serviços seus no mês, horas escaladas, instruções para ler,
 * permutas pendentes), com o posto e o nome de guerra ao lado. A rota devolve `null` para a conta sem nível e sem militar: a tela não mostra a seção.
 */
export type GestaoAVista = { perfil: 'gestao' | 'militar'; titulo: string; aoLado: string; numeros: NumeroDaVista[] };

/**
 * Os módulos da tela inicial que o gestor pode pôr em evidência e cuja imagem a unidade pode trocar (6.183): os blocos do mosaico e, só para a evidência, as colunas `missoes` e `publicacoes` (elas não têm bloco).
 * A mesma lista está no banco (0100). O nome de cada um é o de `lib/modulos.ts`, no site.
 */
export const MODULOS_DA_INICIAL = ['escalas', 'peculio', 'estrutura', 'visualizacao', 'meu-voluntariado', 'minha-ficha', 'instrucoes', 'quiz', 'configuracoes', 'laboratorio', 'missoes', 'publicacoes'] as const;
export type ModuloDaInicial = (typeof MODULOS_DA_INICIAL)[number];
/** Os que têm bloco no mosaico: só eles têm imagem. */
export const MODULOS_COM_BLOCO = MODULOS_DA_INICIAL.filter((m) => m !== 'missoes' && m !== 'publicacoes') as Exclude<ModuloDaInicial, 'missoes' | 'publicacoes'>[];
export type ModuloComBloco = (typeof MODULOS_COM_BLOCO)[number];

/** Pôr um módulo em evidência até o dia `ate` (inclusive, pelo dia de Recife; a data mínima é hoje). Pôr de novo o mesmo módulo na mesma unidade muda o "até". */
export const NovaEvidencia = z.object({ modulo: z.enum(MODULOS_DA_INICIAL), ate: Data });
export type NovaEvidencia = z.infer<typeof NovaEvidencia>;

/**
 * Um módulo em evidência para a unidade de trabalho: o que ela pôs e o que veio das de cima (a soma da unidade e das de cima; o mesmo módulo em duas, vale o da mais de cima). `podeTirar` só no que é da própria
 * unidade e para quem é gestor ou administrador dela; o que veio de cima só se tira lá (`daUnidade`).
 */
export type ModuloEmEvidencia = { id: string; modulo: ModuloDaInicial; ate: string; postoPor: string; daUnidade: { id: string; sigla: string }; podeTirar: boolean };

/** A imagem em vigor de um módulo para a unidade: a arte do sistema, a foto da própria unidade ou a da unidade de cima mais próxima que pôs uma. */
export type ImagemDoModulo = { modulo: ModuloComBloco; origem: 'arte' | 'propria' | 'herdada'; daUnidade: { id: string; sigla: string } | null; postaPor: string | null; postaEm: string | null };

/** O que a tela inicial lê de uma vez (6.183): os módulos em evidência e as imagens em vigor da unidade de trabalho. */
export type ModulosDaInicial = { evidencias: ModuloEmEvidencia[]; imagens: ImagemDoModulo[] };
