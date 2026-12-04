// O quiz da instrução (6.118): o acervo de temas e baralhos, a carga por planilha, a sessão ao vivo e as deficiências. Só existe no Laboratório.
import { z } from 'zod';
import { Id } from './comum.ts';

const Texto = (limite: number, obrigatorio: string) => z.string().trim().min(1, obrigatorio).max(limite, `Use no máximo ${limite} caracteres.`);

export const NovoTema = z.object({ nome: Texto(80, 'Dê um nome ao tema.'), temaPaiId: Id.nullable().optional(), unidadeId: Id.optional() });
export type NovoTema = z.infer<typeof NovoTema>;

/** Um tema do acervo da unidade; `baralhos`: quantos ele tem. */
export type TemaDoQuiz = { id: string; nome: string; temaPaiId: string | null; baralhos: number };
