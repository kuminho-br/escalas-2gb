// 6.324 (RN-87): as chaves das permutas, nos três blocos da janela "Regras das permutas" (Configurações da escala › Regras do processo).
// As definições (rótulo e descrição) vêm da API; aqui só vai o agrupamento, que a API não conhece.

export type BlocoDasPermutas = 'O par' | 'Quem assume o serviço' | 'O pedido do militar';

export const CHAVES_DAS_PERMUTAS: { bloco: BlocoDasPermutas; chaves: string[] }[] = [
  {
    bloco: 'O par',
    chaves: ['PERMUTA_SERVICOS_DIFERENTES', 'PERMUTA_FUNCOES_DIFERENTES', 'PERMUTA_DURACOES_DIFERENTES', 'PERMUTA_COM_ACUMULO', 'PERMUTA_MESES_DIFERENTES', 'PERMUTA_SECOES_DIFERENTES'],
  },
  {
    bloco: 'Quem assume o serviço',
    chaves: ['PERMUTA_RELEVAR_AFASTAMENTO', 'PERMUTA_RELEVAR_CNH', 'PERMUTA_RELEVAR_VOLUNTARIO_PJES', 'PERMUTA_RELEVAR_DIARIA_UNICA', 'PERMUTA_RELEVAR_DESCANSO_PJES', 'PERMUTA_RELEVAR_JORNADA'],
  },
  { bloco: 'O pedido do militar', chaves: ['PERMUTA_PEDIDO_SERVICO_PASSADO', 'PERMUTA_PEDIDO_ESCALA_FECHADA'] },
];

/** Todas as chaves das permutas que a janela mostra (as que a tabela de Regras do processo deixa de listar). */
export const TODAS_AS_CHAVES_DAS_PERMUTAS: string[] = CHAVES_DAS_PERMUTAS.flatMap((b) => b.chaves);

/** A coluna Valor da linha "Permutas": quantas chaves estão ligadas. */
export function quantasRelaxadas(valores: Map<string, unknown>): string {
  const n = TODAS_AS_CHAVES_DAS_PERMUTAS.filter((k) => valores.get(k) === true).length;
  return n === 0 ? 'Nenhuma relaxada' : n === 1 ? '1 relaxada' : `${n} relaxadas`;
}
