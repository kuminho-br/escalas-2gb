// Os textos fixos do documento em PDF (6.161), num lugar só, como em permutas/texto-do-documento.ts.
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
  colunasDoMes: ['Dia', 'Turno', 'Função', 'Grad.', 'Nome', 'Matrícula'] as const,
  // 6.269: com mais de uma guarnição em algum turno, a coluna Guarnição entra entre o Turno e a Função
  colunasDoMesComGuarnicao: ['Dia', 'Turno', 'Guarnição', 'Função', 'Grad.', 'Nome', 'Matrícula'] as const,
  colunasDoTurno: ['Guarnição', 'Função', 'Grad.', 'Nome', 'Matrícula', 'Serviço'] as const,
  // 6.269: o grupo de quem está sem posto na escala do mês (a guarnição dele; sem a coluna Guarnição, o rótulo vai na Função)
  semPosto: 'Sem posto',
  vaga: 'vaga',
  vago: '(vago)',
  entrouPorPermuta: (sei: string | null) => (sei ? `entrou por permuta (${sei})` : 'entrou por permuta'),
  saiu: 'saiu',
  geradoPeloSistema: 'Gerado pelo Sistema de Escalas em ',
  porQuem: (por: string) => `, por ${por}`,
  pagina: (p: number, n: number) => `Página ${p} de ${n}`,
  traco: '—',
};
