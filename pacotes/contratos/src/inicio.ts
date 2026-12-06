// A tela inicial (6.102.2): os acessos da pessoa a cada carta do mosaico, que decidem o tamanho das cartas.
import { z } from 'zod';

/** As cartas cuja entrada se conta. O Laboratório abre uma janela e os Retornos são do administrador: nenhum dos dois entra. A mesma lista está no banco (0079). */
export const CARTAS_CONTADAS = ['escalas', 'peculio', 'estrutura', 'visualizacao', 'minha-ficha', 'meu-voluntariado', 'instrucoes', 'configuracoes'] as const;
export type CartaContada = (typeof CARTAS_CONTADAS)[number];

export const NovoAcesso = z.object({ carta: z.enum(CARTAS_CONTADAS) });
export type NovoAcesso = z.infer<typeof NovoAcesso>;

/** Quantas vezes a pessoa entrou em cada carta nos últimos 30 dias (hoje incluído); só as cartas com acesso aparecem. */
export type AcessosDaPessoa = { acessos: Partial<Record<CartaContada, number>> };
