// A tela inicial (6.102.2): os acessos da pessoa a cada carta do mosaico, que decidem o tamanho das cartas.
import { z } from 'zod';

/** As cartas cuja entrada se conta. O Laboratório abre uma janela e os Retornos são do administrador: nenhum dos dois entra. A mesma lista está no banco (0079). */
export const CARTAS_CONTADAS = ['escalas', 'peculio', 'estrutura', 'visualizacao', 'minha-ficha', 'meu-voluntariado', 'instrucoes', 'configuracoes'] as const;
export type CartaContada = (typeof CARTAS_CONTADAS)[number];

export const NovoAcesso = z.object({ carta: z.enum(CARTAS_CONTADAS) });
export type NovoAcesso = z.infer<typeof NovoAcesso>;

/** Quantas vezes a pessoa entrou em cada carta nos últimos 30 dias (hoje incluído); só as cartas com acesso aparecem. */
export type AcessosDaPessoa = { acessos: Partial<Record<CartaContada, number>> };

/** Um dos quatro números da "Gestão à vista" (6.102.6): o valor já escrito ("3", "24 h", "18/24", "—"), a legenda no singular ou no plural e se pede atenção (âmbar). */
export type NumeroDaVista = { valor: string; legenda: string; atencao: boolean };

/**
 * A "Gestão à vista" da tela inicial (6.102.6), com os quatro números sempre na mesma ordem. `perfil: 'gestao'`: quem tem nível de acesso na unidade de trabalho (vagas vazias no mês, de serviço hoje,
 * permutas aguardando, quantos leram a instrução), com a sigla da unidade e ", agora" ao lado do título. `perfil: 'militar'`: quem não tem (serviços seus no mês, horas escaladas, instruções para ler,
 * permutas pendentes), com o posto e o nome de guerra ao lado. A rota devolve `null` para a conta sem nível e sem militar: a tela não mostra a seção.
 */
export type GestaoAVista = { perfil: 'gestao' | 'militar'; titulo: string; aoLado: string; numeros: NumeroDaVista[] };
