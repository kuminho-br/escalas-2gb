// Os textos fixos do documento em PDF (6.161), num lugar só, como em permutas/texto-do-sei.ts (o documento da permuta para o SEI, 6.327).
import { SISTEMA_NEXUS } from '../nome-do-sistema.ts';

export const TEXTOS = {
  estado: 'Estado de Pernambuco',
  secretaria: 'Secretaria de Defesa Social',
  corporacao: 'Corpo de Bombeiros Militar de Pernambuco',
  publicada: 'Publicada',
  publicadaEm: (data: string) => `em ${data}`,
  carimbo: 'Prévia',
  podeMudar: 'pode mudar até o dia do serviço',
  marcaDagua: 'PRÉVIA',
  avisoDaPrevia: 'Prévia.',
  textoDoAviso: (sigla: string) => `Esta escala ainda pode mudar até o dia do serviço. Só quem é da ${sigla} ou das unidades de baixo recebe esta versão.`,
  continuacao: '· continuação',
  // o resumo por militar (6.173)
  resumo: 'Resumo por militar',
  resumoQuantos: (n: number) => `${n} ${n === 1 ? 'militar' : 'militares'}, por antiguidade`,
  colunasDoResumo: ['Militar', 'Matrícula', 'Total', 'Dias e turnos'] as const,
  turnoDoServico: (turno: string) => `${turno} turno`,
  // 6.269 e 6.285: as colunas da tabela do mês; a Guarnição entra entre o Turno e a Função (mais de uma guarnição em algum turno), e o Serviço vem depois da Matrícula (o campo da escala)
  colunasDoMes: (comGuarnicao: boolean, comServico: boolean): string[] => [
    'Dia', 'Turno', ...(comGuarnicao ? ['Guarnição'] : []), 'Função', 'Grad.', 'Nome', 'Matrícula', ...(comServico ? ['Serviço'] : []),
  ],
  colunasDoTurno: ['Guarnição', 'Função', 'Grad.', 'Nome', 'Matrícula', 'Serviço'] as const,
  // 6.269: o grupo de quem está sem posto na escala do mês (a guarnição dele; sem a coluna Guarnição, o rótulo vai na Função)
  semPosto: 'Sem posto',
  // 6.273: a escala executada (o documento da escala do mês na remessa, com a folha final de permutas e alterações)
  executada: {
    titulo: 'Escala executada',
    remessada: 'Remessada',
    emPor: (data: string, por: string | null) => (por ? `em ${data} por ${por}` : `em ${data}`),
    folhaFinal: 'Permutas e alterações registradas',
    permutas: 'Permutas',
    colunasDasPermutas: ['Data', 'Saiu', 'Entrou', 'SEI'] as const,
    alteracoes: 'Alterações em turnos que já tinham começado',
    colunasDasAlteracoes: ['Data', 'O que mudou', 'Quem alterou', 'Justificativa'] as const,
    semPermutas: 'Nenhuma permuta no mês.',
    semAlteracoes: 'Nenhuma alteração em turno que já tinha começado.',
    semRegistros: 'Nenhuma permuta nem alteração registrada no mês.',
  },
  vaga: 'vaga',
  vago: '(vago)',
  entrouPorPermuta: (sei: string | null) => (sei ? `entrou por permuta (${sei})` : 'entrou por permuta'),
  saiu: 'saiu',
  geradoPeloSistema: `Gerado pelo ${SISTEMA_NEXUS} em `,
  porQuem: (por: string) => `, por ${por}`,
  pagina: (p: number, n: number) => `Página ${p} de ${n}`,
  traco: '—',
};

/** A ordem do turno pela letra: A é o 1º, B o 2º, C o 3º (o banco só tem essas três letras desde a migração 0011). */
export const ORDEM_DO_TURNO: Record<string, string> = { A: '1º', B: '2º', C: '3º' };

/**
 * A segunda linha do cabeçalho (6.109): as duas últimas unidades da cadeia (da primeira abaixo da raiz até a da unidade do documento), sem as que o tipo marca para não aparecer na lotação (como a divisão).
 * A unidade do documento entra sempre. Também dá as siglas da linha do cargo do documento da permuta para o SEI (6.327).
 */
export const unidadesDoCabecalho = (cadeia: { nome: string; aparece: boolean }[]) => unidadesDoCabecalhoCom(cadeia).map((u) => u.nome);
/** O mesmo, devolvendo as unidades inteiras (a linha do cargo do documento da permuta precisa do tipo de cada uma, além da sigla). */
export const unidadesDoCabecalhoCom = <T extends { nome: string; aparece: boolean }>(cadeia: T[]): T[] => cadeia.filter((u, i) => u.aparece || i === cadeia.length - 1).slice(-2);
