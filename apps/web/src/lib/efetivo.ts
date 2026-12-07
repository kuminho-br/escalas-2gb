// A janela do dia do Efetivo por dia (as linhas de todos os cards seguem nela) e o dia guardado no navegador.
import type { GuarnicaoNoEfetivo, TrechoNoEfetivo } from 'contratos';
import { minutosDoDia } from 'dominio';
import { textoMinutos } from '@/lib/turnos';

/** O horário vinculado em minutos a partir das 00h do dia; o que atravessa a meia-noite passa de 1440. */
function intervalo(h: { inicio: string; fim: string }): [number, number] | null {
  const i = minutosDoDia(h.inicio);
  const f = minutosDoDia(h.fim);
  if (i === null || f === null) return null;
  return [i, f <= i ? f + 1440 : f];
}

/** Do menor início ao maior fim do dia (horários vinculados e trechos); null quando não há nada para mostrar. */
export function janelaDoDia(guarnicoes: GuarnicaoNoEfetivo[]): { inicio: number; fim: number } | null {
  const pontos = guarnicoes.flatMap((g) => [
    ...g.horarios.flatMap((h) => intervalo(h) ?? []),
    ...g.funcoes.flatMap((f) => f.linhas.flatMap((l) => l.flatMap((t) => [t.inicio, t.fim]))),
  ]);
  if (!pontos.length) return null;
  return { inicio: Math.min(...pontos), fim: Math.max(...pontos) };
}

/** "vem do dia 30": o turno que começou no dia anterior e continua neste (6.106). `data` é o dia em que ele começa. */
export const textoDaVinda = (data: string) => `vem do dia ${Number(data.slice(8))}`;

/** A janela do dia: do menor início ao maior fim, em minutos desde as 00h do dia. */
export type Janela = { inicio: number; fim: number };

/** O dia em que começou o turno que continua neste (6.106), de um trecho: só quem vem de ontem tem. */
export const vemDeOntem = (t: TrechoNoEfetivo): string | undefined => t.ocupante?.alocacoes[0]?.vemDoDia;

/** "07h", "07h e 08h", "07h, 08h e 09h". */
const listar = (itens: string[]) => (itens.length < 2 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`);

/**
 * O que um cartão diz da madrugada (6.133, item 139, forma B): quem continua de ontem fica numa linha apagada, e um rótulo único diz de que dia vem e até que horas ("do dia 6, até 08h"; com mais
 * de um fim, "até 07h e 08h"). `hojeComeca` é o minuto em que o serviço de hoje começa neste cartão, onde vai o pontilhado: null quando hoje já começa às 00h (a guarnição que entra à meia-noite).
 * Null quando ninguém vem de ontem no cartão: sem rótulo, sem pontilhado e sem faixa vazia.
 */
export type Madrugada = { rotulo: string; /** a dica da faixa vazia: "Ninguém veio do dia 6 nesta função" */ semNinguem: string; hojeComeca: number | null };
export function madrugadaDoCartao(g: GuarnicaoNoEfetivo): Madrugada | null {
  const trechos = g.funcoes.flatMap((f) => f.linhas.flat());
  const deOntem = trechos.filter((t) => vemDeOntem(t));
  if (!deOntem.length) return null;
  const dia = Number(vemDeOntem(deOntem[0]!)!.slice(8));
  const fins = [...new Set(deOntem.map((t) => t.fim))].sort((a, b) => a - b).map(textoMinutos);
  const deHoje = trechos.filter((t) => !vemDeOntem(t)).map((t) => t.inicio);
  const comeca = deHoje.length ? Math.min(...deHoje) : 0;
  return { rotulo: `do dia ${dia}, até ${listar(fins)}`, semNinguem: `Ninguém veio do dia ${dia} nesta função`, hojeComeca: comeca > 0 ? comeca : null };
}

/** A posição (em %) de um minuto do dia dentro da janela. */
export const posicao = (janela: Janela, min: number) => `${((min - janela.inicio) / (janela.fim - janela.inicio || 1)) * 100}%`;

const CHAVE = 'efetivo-por-dia:ultimo-dia';

/** O último dia visto nesta tela (null sem nada guardado ou sem acesso ao navegador). */
export function ultimoDiaVisto(): string | null {
  try {
    const d = window.localStorage.getItem(CHAVE);
    return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
  } catch {
    return null;
  }
}

export function guardarUltimoDia(data: string): void {
  try {
    window.localStorage.setItem(CHAVE, data);
  } catch {
    // sem acesso ao navegador: a tela abre em hoje da próxima vez
  }
}
