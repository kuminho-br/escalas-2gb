import { MSG_BLOCO_DE_PJES, MSG_DESCANSO_DO_PJES } from 'contratos';

/** "Ficaram de fora: 3 afastados, 2 sem a CNH exigida, 1 com choque de horário" — o motivo da API em frase corrida. */
const COMO_SE_LE: Record<string, [singular: string, plural: string]> = {
  Afastado: ['afastado', 'afastados'],
  Desativado: ['desativado', 'desativados'],
  'Sem a CNH exigida': ['sem a CNH exigida', 'sem a CNH exigida'],
  'Fora do quadro de motoristas': ['fora do quadro de motoristas', 'fora do quadro de motoristas'],
  'Choque de horário': ['com choque de horário', 'com choque de horário'],
  // 6.108: as frases fixas da API do descanso depois do PJES (RN-24) viram, em frase corrida, o que aconteceu
  [MSG_DESCANSO_DO_PJES]: ['com menos de 12h de descanso depois do PJES', 'com menos de 12h de descanso depois do PJES'],
  [MSG_BLOCO_DE_PJES]: ['com mais de 24h de PJES seguidas', 'com mais de 24h de PJES seguidas'],
  'Já escalado neste horário': ['já escalado neste horário', 'já escalados neste horário'],
  'Não é voluntário PJES': ['sem ser voluntário PJES', 'sem ser voluntários PJES'],
  'Não marcou voluntariado neste horário': ['sem voluntariado neste horário', 'sem voluntariado neste horário'],
  'Não está lotado na seção neste dia': ['fora da seção neste dia', 'fora da seção neste dia'],
};

export function frasesDeFora(fora: { motivo: string; quantidade: number }[]): string {
  return fora
    .map(({ motivo, quantidade }) => {
      const [um, varios] = COMO_SE_LE[motivo] ?? [motivo.toLowerCase(), motivo.toLowerCase()];
      return `${quantidade} ${quantidade === 1 ? um : varios}`;
    })
    .join(', ');
}

/** "Chefe ABT" (função e guarnição) ou só o nome da guarnição quando ela tem uma função só ("Graduado de dia"); a mesma regra da API. */
export function nomeDaVaga(guarnicao: string, funcao: string, funcoesNaComposicao: number): string {
  return funcoesNaComposicao <= 1 ? guarnicao : `${funcao} ${guarnicao}`;
}

/** "A", "A e B", "A, B e C". */
export function listaComE(itens: string[]): string {
  return itens.length <= 1 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/**
 * Como um militar livre aparece na lista com a chave "Marcaram o voluntariado neste horário" (6.221): `null` quando a chave o esconde.
 * Sem a chave (o serviço não considera o voluntariado) todos aparecem. Marcada, só quem marcou o horário (sem `voluntario: false`), com os serviços de sempre.
 * Desmarcada, quem não marcou (todos os serviços dele são "mesmo assim") e também quem já é livre num serviço (o Pronto) e só não marcou o horário de outro (o JES):
 * esse vem com o JES na frente, para o escalante combinar com ele, e o Pronto logo depois. `mesmoAssim(turnoId)` diz se o serviço escolhido é um desses.
 */
export function livreNaChave(
  c: { voluntario?: false; servicos: { servicoId: string; turnoId: string; nome: string }[]; servicosSemVoluntariado?: { servicoId: string; turnoId: string; nome: string }[] },
  considera: boolean,
  soVoluntarios: boolean,
): { servicos: { servicoId: string; turnoId: string; nome: string }[]; mesmoAssim: (turnoId: string) => boolean } | null {
  if (!considera) return { servicos: c.servicos, mesmoAssim: () => false };
  if (soVoluntarios) return c.voluntario === false ? null : { servicos: c.servicos, mesmoAssim: () => false };
  if (c.voluntario === false) return { servicos: c.servicos, mesmoAssim: () => true };
  const sem = c.servicosSemVoluntariado ?? [];
  if (sem.length === 0) return null;
  const ids = new Set(sem.map((s) => s.turnoId));
  return { servicos: [...sem, ...c.servicos], mesmoAssim: (turnoId) => ids.has(turnoId) };
}
