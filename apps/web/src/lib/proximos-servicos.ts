// O texto e a hora das placas dos próximos serviços na tela inicial (6.55, 6.102.1): puro, sem React. Datas 'aaaa-mm-dd', horas 'hh:mm'.
import type { MeuServico } from 'contratos';
import { diaDaSemanaPorExtenso } from './meses';

const SEMANA_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const SEMANA_LONGA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const diaDaSemana = (data: string) => new Date(`${data}T00:00:00Z`).getUTCDay();

/** '2026-11-26' -> 'qui' */
export const diaDaSemanaCurto = (data: string): string => SEMANA_CURTA[diaDaSemana(data)]!;

/** '2026-11-26' -> 'quinta' (sem "-feira": é o que o cartão e a barra dizem) */
export const diaDaSemanaLongo = (data: string): string => SEMANA_LONGA[diaDaSemana(data)]!;

/** '2026-12-01' -> '1º'; os outros dias, só o número: '2026-12-02' -> '2' */
export function diaDoMes(data: string): string {
  const dia = Number(data.slice(8, 10));
  return dia === 1 ? '1º' : String(dia);
}

/** '07:00' -> '7h'; '07:30' -> '7h30' */
function horaCurta(hora: string): string {
  const h = Number(hora.slice(0, 2));
  const m = hora.slice(3, 5);
  return m === '00' ? `${h}h` : `${h}h${m}`;
}

/** O horário do turno: '7h às 19h', '7h30 às 19h30'; fim à meia-noite é '24h' ('16h às 24h'); o turno que vira o dia é escrito como é ('19h às 7h'). */
export function horarioCurto(inicio: string, fim: string): string {
  const fimTexto = fim === '00:00' ? '24h' : horaCurta(fim);
  return `${horaCurta(inicio)} às ${fimTexto}`;
}

/** O que a leitura de tela diz do cartão: 'quinta, 26, Pronto, das 7h às 19h'. */
export function rotuloDoCartao(s: Pick<MeuServico, 'data' | 'servico' | 'inicio' | 'fim'>): string {
  return `${diaDaSemanaLongo(s.data)}, ${diaDoMes(s.data)}, ${s.servico}, das ${horarioCurto(s.inicio, s.fim)}`;
}

const UM_DIA = 24 * 60 * 60 * 1000;
const instante = (data: string, hora: string) => Date.parse(`${data}T${hora}:00-03:00`);

/** O serviço está acontecendo agora? No horário de Recife; quando o fim não é depois do início, ele é no dia seguinte (a regra de `jaAcabou`, na API). */
export function emServicoAgora(s: Pick<MeuServico, 'data' | 'inicio' | 'fim'>, agora: Date): boolean {
  const inicio = instante(s.data, s.inicio);
  let fim = instante(s.data, s.fim);
  if (fim <= inicio) fim += UM_DIA;
  return inicio <= agora.getTime() && agora.getTime() < fim;
}

// ---- o detalhe do serviço (6.136, item 150, forma B)

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const NOMES_DO_ESTADO = { previa: 'Prévia', publicada: 'Publicada', retificada: 'Retificada', remessada: 'Remessada' } as const;

/** O título do painel: 'Pronto, das 19h às 7h'. */
export const tituloDoServico = (s: Pick<MeuServico, 'servico' | 'inicio' | 'fim'>): string => `${s.servico}, das ${horarioCurto(s.inicio, s.fim)}`;

/** A linha do dia: 'Sábado, 5 de dezembro, turno B'; nos dias de semana, com '-feira' ('Terça-feira, 1º de dezembro, turno B'), como o mockup. */
export function linhaDoDia(s: Pick<MeuServico, 'data' | 'turno'>): string {
  const semana = diaDaSemanaPorExtenso(s.data);
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${diaDoMes(s.data)} de ${MESES[Number(s.data.slice(5, 7)) - 1]}, turno ${s.turno}`;
}

/** O nome do estado da escala, como a Minha escala o diz. */
export const nomeDoEstado = (estado: NonNullable<MeuServico['estado']>): string => NOMES_DO_ESTADO[estado];

/** Quanto do turno já passou, de 0 a 100 (para a linha do turno do serviço em andamento). */
export function progressoDoTurno(s: Pick<MeuServico, 'data' | 'inicio' | 'fim'>, agora: Date): number {
  const inicio = instante(s.data, s.inicio);
  let fim = instante(s.data, s.fim);
  if (fim <= inicio) fim += UM_DIA;
  return Math.max(0, Math.min(100, ((agora.getTime() - inicio) / (fim - inicio)) * 100));
}
