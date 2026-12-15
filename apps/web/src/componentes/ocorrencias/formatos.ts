// Os textos e as horas das telas de ocorrências (6.210.2). Os instantes chegam em ISO; a tela mostra a hora de Recife (UTC-3, sem horário de verão).
import type { EmpenhoDaOcorrencia, EstadoDaOcorrencia, HorarioDaGuarnicao, Ocorrencia } from 'contratos';
import { Bell, CircleCheck, Clock3, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';

const RECIFE = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Recife', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function emRecife(instante: Date): { dia: string; hhmm: string } {
  const p = Object.fromEntries(RECIFE.formatToParts(instante).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hhmm: `${p.hour}:${p.minute}` };
}

/** "17h32". */
export const hora = (iso: string | Date): string => emRecife(new Date(iso)).hhmm.replace(':', 'h');
/** "17:32", o valor do campo de hora. */
export const horaDoCampo = (iso: string | Date): string => emRecife(new Date(iso)).hhmm;
/** "14/12" de um 'aaaa-mm-dd'. */
export const diaCurto = (dia: string): string => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
/** "14/12/2026" de um 'aaaa-mm-dd'. */
export const diaCompleto = (dia: string): string => `${diaCurto(dia)}/${dia.slice(0, 4)}`;
/** O dia de serviço `n` dias depois (ou antes, com `n` negativo) de um 'aaaa-mm-dd'. */
export const somarDiasDeServico = (dia: string, n: number): string => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** "2h10" de uma duração em minutos. */
export const duracao = (minutos: number): string => `${Math.floor(minutos / 60)}h${String(minutos % 60).padStart(2, '0')}`;
/** A área como foi informada: "3,5 ha" ou "300 m²". */
export const areaInformada = (a: { valor: number; unidade: 'm2' | 'ha' }): string => `${a.valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${a.unidade === 'ha' ? 'ha' : 'm²'}`;

/**
 * O instante de um "17:32" digitado: o mais perto de `perto` entre a véspera, o dia e o seguinte dele, sem passar de `ate` nem ficar antes de `de`. Assim, às 00h30 um "23:50"
 * é de ontem, e a correção de um horário antigo fica no dia dele.
 */
export function instanteDaHora(hhmm: string, perto: Date, limites: { ate?: Date; de?: Date } = {}): string | null {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const base = Date.parse(`${emRecife(perto).dia}T${hhmm}:00-03:00`);
  const candidatos = [-1, 0, 1]
    .map((d) => base + d * 86_400_000)
    .filter((t) => (!limites.ate || t <= limites.ate.getTime()) && (!limites.de || t >= limites.de.getTime()))
    .sort((a, b) => Math.abs(a - perto.getTime()) - Math.abs(b - perto.getTime()));
  return candidatos.length ? new Date(candidatos[0]!).toISOString() : null;
}

/** A folga do relógio do aparelho, a mesma da API. */
const FOLGA_DO_RELOGIO = 5 * 60_000;
export type HoraLida = { em: string; recusa?: undefined } | { em?: undefined; recusa: string };

/**
 * A hora digitada de algo que já aconteceu (o acionamento, o encerramento), no dia do que já está gravado (`gravada`) ou no de hoje. Só é de ontem se a de hoje ficar mais de
 * 12 h à frente. Até 5 minutos à frente vale como agora; mais que isso é recusada. `semHora` é a recusa do campo vazio.
 */
export function horaQueJaPassou(hhmm: string, semHora: string, gravada?: string): HoraLida {
  const agora = Date.now();
  const perto = instanteDaHora(hhmm, new Date(gravada ?? agora));
  if (!perto) return { recusa: semHora };
  const limite = agora + FOLGA_DO_RELOGIO;
  let t = Date.parse(perto);
  if (t > limite) {
    const hoje = Date.parse(`${emRecife(new Date(agora)).dia}T${hhmm}:00-03:00`);
    t = hoje - agora > 12 * 3_600_000 ? hoje - 86_400_000 : hoje;
  }
  return t > limite ? { recusa: 'A hora ainda não chegou.' } : { em: new Date(Math.min(t, agora)).toISOString() };
}

/** O relógio da tela, que anda sozinho (a hora escrita no botão grande e no cabeçalho). */
export function useAgora(cada = 15_000): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), cada);
    return () => clearInterval(t);
  }, [cada]);
  return agora;
}

/** O mais específico que houver: o subgrupo (ou o escrito em "Outro"), o grupo ou a natureza. */
export const tituloDe = (o: Ocorrencia): string => o.subgrupo?.nome ?? o.outro ?? o.grupo?.nome ?? o.natureza.nome;
export const classeDe = (o: Ocorrencia): string => [o.natureza.nome, o.grupo?.nome, o.subgrupo?.nome ?? o.outro].filter(Boolean).join(' › ');

export const ESTADOS: Record<EstadoDaOcorrencia, { nome: string; coluna: string; aba: string; Icone: LucideIcon; faixa: string; fio: string; selo: string }> = {
  acionada: { nome: 'Acionada', coluna: 'Acionadas', aba: 'Acionadas', Icone: Bell, faixa: 'bg-alerta-fundo text-alerta', fio: 'bg-alerta', selo: 'bg-alerta text-white' },
  em_andamento: { nome: 'Em andamento', coluna: 'Em andamento', aba: 'Em andamento', Icone: Clock3, faixa: 'bg-pendencia-fundo text-pendencia', fio: 'bg-ambar', selo: 'bg-pendencia-fundo text-pendencia ring-1 ring-ambar ring-inset' },
  finalizada: { nome: 'Finalizada', coluna: 'Finalizadas neste serviço', aba: 'Finalizadas', Icone: CircleCheck, faixa: 'bg-aprovado-fundo text-aprovado', fio: 'bg-aprovado', selo: 'bg-aprovado-fundo text-aprovado' },
};
export const ORDEM_DOS_ESTADOS: EstadoDaOcorrencia[] = ['acionada', 'em_andamento', 'finalizada'];

export const ROTULO_DO_HORARIO: Record<HorarioDaGuarnicao, string> = {
  saiu_do_quartel: 'Saiu do quartel',
  chegou_ao_local: 'Chegou ao local',
  saiu_do_local: 'Saiu do local',
  chegou_ao_hospital: 'Chegou ao hospital',
  saiu_do_hospital: 'Saiu do hospital',
  chegou_no_zero: 'Chegou no zero',
};

export type Fase = HorarioDaGuarnicao | 'empenhada';
const FASE: Record<Fase, { curta: string; liga: string }> = {
  empenhada: { curta: 'acionada', liga: 'às' },
  saiu_do_quartel: { curta: 'a caminho', liga: 'desde' },
  chegou_ao_local: { curta: 'no local', liga: 'desde' },
  saiu_do_local: { curta: 'voltando', liga: 'desde' },
  chegou_ao_hospital: { curta: 'no hospital', liga: 'desde' },
  saiu_do_hospital: { curta: 'voltando do hospital', liga: 'desde' },
  chegou_no_zero: { curta: 'no zero', liga: 'às' },
};
export const faseCurta = (fase: Fase): string => FASE[fase].curta;
/** "no local desde 17h51". */
export const faseComHora = (fase: Fase, desde: string): string => `${FASE[fase].curta} ${FASE[fase].liga} ${hora(desde)}`;

/** A ordem dos botões: depois de "saiu do local", voltar ao zero é o principal; o hospital vem depois. */
export const ordemDosBotoes = (proximos: HorarioDaGuarnicao[]): HorarioDaGuarnicao[] => [...proximos].sort((a, b) => Number(b === 'chegou_no_zero') - Number(a === 'chegou_no_zero'));

const HORARIOS = Object.keys(ROTULO_DO_HORARIO) as HorarioDaGuarnicao[];
/** O último horário marcado no empenho, ou null. */
export const ultimoMarcado = (e: EmpenhoDaOcorrencia): HorarioDaGuarnicao | null => [...HORARIOS].reverse().find((h) => e.tempos[h]) ?? null;
/** A fase do empenho agora, e desde quando. */
export function faseDoEmpenho(e: EmpenhoDaOcorrencia): { fase: Fase; desde: string } {
  const u = ultimoMarcado(e);
  return u ? { fase: u, desde: e.tempos[u]! } : { fase: 'empenhada', desde: e.empenhadaEm };
}
/** O empenho que ainda corre: sem "chegou no zero" e não desviado. */
export const emCurso = (e: EmpenhoDaOcorrencia): boolean => !e.tempos.chegou_no_zero && !e.desviadaPara;

/** Os atalhos do telefone funcional: ligar e mandar mensagem. */
export function atalhosDoTelefone(telefone: string): { ligar: string; mensagem: string } {
  const numero = `55${telefone.replace(/\D/g, '')}`;
  return { ligar: `tel:+${numero}`, mensagem: `https://wa.me/${numero}` };
}
