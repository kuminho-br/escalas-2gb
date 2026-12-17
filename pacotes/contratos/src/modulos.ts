// A situação dos módulos (6.244, item 218): cada módulo é publicado (todos veem) ou em desenvolvimento (só o administrador e as matrículas liberadas, com os dados de teste).
import { z } from 'zod';

/**
 * Os módulos que têm situação: os do site (`IdModulo`, `lib/modulos.ts`) e o Laboratório. O Quiz não tem situação própria (segue a das Instruções) e Configurações é sempre publicado.
 * A mesma lista está no banco (0114).
 */
export const ID_DOS_MODULOS = ['escalas', 'peculio', 'visualizacao', 'meu-voluntariado', 'minha-ficha', 'estrutura', 'instrucoes', 'ocorrencias', 'laboratorio'] as const;
export type IdDoModuloComSituacao = (typeof ID_DOS_MODULOS)[number];

export const SituacaoDoModulo = z.enum(['publicado', 'em_desenvolvimento']);
export type SituacaoDoModulo = z.infer<typeof SituacaoDoModulo>;

/** Sem linha na tabela, vale este padrão: Instruções (com o Quiz), Ocorrências e o Laboratório em desenvolvimento; o resto, publicado. O Laboratório não pode ser publicado. */
export const SITUACAO_PADRAO: Record<IdDoModuloComSituacao, SituacaoDoModulo> = {
  escalas: 'publicado',
  peculio: 'publicado',
  visualizacao: 'publicado',
  'meu-voluntariado': 'publicado',
  'minha-ficha': 'publicado',
  estrutura: 'publicado',
  instrucoes: 'em_desenvolvimento',
  ocorrencias: 'em_desenvolvimento',
  laboratorio: 'em_desenvolvimento',
};

/** A recusa (404) do real, e do espelho para quem não é liberado, diante de um módulo em desenvolvimento (6.244.2). O site a reconhece para sair do modo de teste. */
export const MSG_MODULO_EM_DESENVOLVIMENTO = 'Este módulo está em desenvolvimento.';

export const MSG_LABORATORIO_SEMPRE_EM_DESENVOLVIMENTO = 'O Laboratório fica sempre em desenvolvimento.';

export const MudarSituacao = z.object({ situacao: SituacaoDoModulo }).strict();
export type MudarSituacao = z.infer<typeof MudarSituacao>;

export const LiberarMatricula = z.object({ matricula: z.string().trim().min(1) }).strict();
export type LiberarMatricula = z.infer<typeof LiberarMatricula>;

/** Uma linha da tela de Configurações › Módulos: a situação em vigor e quem foi liberado (só importa no que está em desenvolvimento). */
export type ModuloNaConfiguracao = {
  modulo: IdDoModuloComSituacao;
  situacao: SituacaoDoModulo;
  liberados: { militarId: string; posto: string; nomeGuerra: string; matricula: string }[];
};

/** A resposta de liberar uma matrícula: quem foi liberado e se ela já tem conta ativa. Sem conta ativa a liberação é aceita e vale quando a pessoa entrar no sistema (6.244.2). */
export type MatriculaLiberada = ModuloNaConfiguracao['liberados'][number] & { contaAtiva: boolean };

/** O que a pessoa vê (6.244): os módulos em desenvolvimento e, entre eles, aqueles a que ela tem acesso (o administrador, todos). */
export type ModulosDoEu = { emDesenvolvimento: IdDoModuloComSituacao[]; liberado: IdDoModuloComSituacao[] };
