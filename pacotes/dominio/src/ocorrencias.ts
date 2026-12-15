// As regras puras do registro de ocorrências do 2º GB (6.210.1, docs/ideias/ocorrencias.md): o dia de serviço e o turno do Mapa, a ordem dos horários da guarnição, o que o encerramento exige e a situação da
// guarnição no painel. Sem banco: quem chama traz os dados.

const RELOGIO_DE_RECIFE = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Recife', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** O dia ('aaaa-mm-dd') e a hora cheia de Recife de um instante. */
function emRecife(instante: Date): { dia: string; hora: number } {
  const p = Object.fromEntries(RELOGIO_DE_RECIFE.formatToParts(instante).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) };
}

/** O dia de serviço da ocorrência: das 08h às 08h, pelo acionamento. */
export function diaDeServico(instante: Date): string {
  const { dia, hora } = emRecife(instante);
  if (hora >= 8) return dia;
  return new Date(Date.parse(`${dia}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}
/** O turno do Mapa: o 1º das 08h às 20h, o 2º das 20h às 08h, pelo acionamento. */
export function turnoDoMapa(instante: Date): 1 | 2 {
  const { hora } = emRecife(instante);
  return hora >= 8 && hora < 20 ? 1 : 2;
}

/** Os horários da guarnição na ocorrência, na ordem (o trecho do hospital é opcional). O "acionada" é o próprio empenho. */
export const HORARIOS_DO_EMPENHO = ['saiu_do_quartel', 'chegou_ao_local', 'saiu_do_local', 'chegou_ao_hospital', 'saiu_do_hospital', 'chegou_no_zero'] as const;
export type HorarioDoEmpenho = (typeof HORARIOS_DO_EMPENHO)[number];
/** Os instantes (ISO) já registrados. */
export type TemposDoEmpenho = Partial<Record<HorarioDoEmpenho, string | null>>;

/** O último horário registrado (o que o "Desfazer" tira), ou null. */
export function ultimoHorario(tempos: TemposDoEmpenho): HorarioDoEmpenho | null {
  return [...HORARIOS_DO_EMPENHO].reverse().find((h) => tempos[h]) ?? null;
}

/** Os horários que os botões oferecem agora: o próximo da ordem (dois depois de "saiu do local": o hospital ou o zero). */
export function horariosSeguintes(tempos: TemposDoEmpenho): HorarioDoEmpenho[] {
  switch (ultimoHorario(tempos)) {
    case null: return ['saiu_do_quartel'];
    case 'saiu_do_quartel': return ['chegou_ao_local'];
    case 'chegou_ao_local': return ['saiu_do_local'];
    case 'saiu_do_local': return ['chegou_ao_hospital', 'chegou_no_zero'];
    case 'chegou_ao_hospital': return ['saiu_do_hospital'];
    case 'saiu_do_hospital': return ['chegou_no_zero'];
    case 'chegou_no_zero': return [];
  }
}

/**
 * Se `horario` pode ser registrado no instante `em`; a frase da recusa, ou null. Um horário esquecido pode ficar em branco, mas não se volta atrás (o "Desfazer" tira o último) e a hora não anda para trás.
 */
export function recusaDoHorario(tempos: TemposDoEmpenho, empenhadaEm: string, horario: HorarioDoEmpenho, em: string): string | null {
  const i = HORARIOS_DO_EMPENHO.indexOf(horario);
  if (tempos[horario]) return 'Este horário já foi registrado.';
  if (HORARIOS_DO_EMPENHO.slice(i + 1).some((h) => tempos[h])) return 'Já há um horário posterior registrado. Desfaça o último antes.';
  if (horario === 'saiu_do_hospital' && !tempos.chegou_ao_hospital) return 'Registre antes a chegada ao hospital.';
  const anteriores = [empenhadaEm, ...HORARIOS_DO_EMPENHO.slice(0, i).map((h) => tempos[h])].filter((x): x is string => !!x);
  if (anteriores.some((a) => Date.parse(em) < Date.parse(a))) return 'O horário não pode ser antes do anterior.';
  return null;
}

export type EncerramentoAValidar = {
  acionadaEm: string; encerradaEm: string; grupoId: string | null; subgrupoId: string | null; outro: string | null; area: number | null; areaUnidade: 'm2' | 'ha' | null;
};

/** O que falta para finalizar: com o motivo que exige a classificação (a Atendida), o grupo, o subgrupo (ou "Outro") e, se o subgrupo pede, a área; e a hora. Lista vazia se pode. */
export function validarEncerramento(o: EncerramentoAValidar, motivo: { exigeClassificacao: boolean }, subgrupo: { pedeArea: boolean } | null): string[] {
  const falta: string[] = [];
  if (motivo.exigeClassificacao) {
    if (!o.grupoId) falta.push('Escolha o grupo.');
    if (!o.subgrupoId && !o.outro?.trim()) falta.push('Escolha o subgrupo ou escreva em "Outro".');
    if (subgrupo?.pedeArea && !(o.area && o.area > 0 && o.areaUnidade)) falta.push('Informe a área atingida.');
  }
  if (Date.parse(o.encerradaEm) < Date.parse(o.acionadaEm)) falta.push('O encerramento não pode ser antes do acionamento.');
  return falta;
}

export type EmpenhoNaSituacao = { ocorrenciaId: string; empenhadaEm: string; tempos: TemposDoEmpenho; desviada: boolean; anulada: boolean };
export type SituacaoDaGuarnicao =
  | { tipo: 'disponivel' }
  | { tipo: 'empenhada'; ocorrenciaId: string; fase: HorarioDoEmpenho | 'empenhada'; desde: string }
  | { tipo: 'indisponivel'; motivo: string };

/**
 * A guarnição no painel: empenhada até o "chegou no zero" do último empenho (o desviado e o de ocorrência anulada não contam), mesmo que a escala tenha virado; senão indisponível, se baixada ou sem ninguém
 * escalado agora; senão disponível.
 */
export function situacaoDaGuarnicao(escalados: number, empenhos: EmpenhoNaSituacao[], baixa: { motivo: string } | null): SituacaoDaGuarnicao {
  const aberto = empenhos
    .filter((e) => !e.desviada && !e.anulada && !e.tempos.chegou_no_zero)
    .sort((a, b) => Date.parse(b.empenhadaEm) - Date.parse(a.empenhadaEm))[0];
  if (aberto) {
    const fase = ultimoHorario(aberto.tempos);
    return { tipo: 'empenhada', ocorrenciaId: aberto.ocorrenciaId, fase: fase ?? 'empenhada', desde: fase ? aberto.tempos[fase]! : aberto.empenhadaEm };
  }
  if (baixa) return { tipo: 'indisponivel', motivo: `Baixada: ${baixa.motivo}` };
  return escalados > 0 ? { tipo: 'disponivel' } : { tipo: 'indisponivel', motivo: 'Sem ninguém escalado agora.' };
}
