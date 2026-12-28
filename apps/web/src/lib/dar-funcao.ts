// As regras puras do "dar função arrastando" (6.76): quem cabe onde, o plano de uma troca e o inverso de um movimento (o Desfazer).
import { MSG_BLOCO_DIFERENTE, type Movimento } from 'contratos';
import { motivoDaCnh } from 'dominio';
import { horarioDoTurno } from '@/lib/horario';

/** Uma vaga do turno, como a tela a conhece: a guarnição, a função e o texto "Motorista da ABT". */
/** `funcao` e `guarnicao` são os nomes que compõem `lugar` ("Motorista" e "ABT"): o nome que o leitor de tela dá à vaga (6.314). */
export type LugarNoTurno = { guarnicaoId: string; funcaoId: string; lugar: string; funcao?: string; guarnicao?: string; cnhExigida: string | null };
/** A vaga que o servidor tem gravada, quando a tela a mostra como "sem função" (a guarnição saiu do mês): o `de` do movimento. */
export const deGravado = (p: Pegavel) => (p.de ? { guarnicaoId: p.de.guarnicaoId, funcaoId: p.de.funcaoId } : (p.posicaoGravada ?? null));

/** As alocações de um trecho que emenda turnos (6.97): cada uma no seu turno. */
export type AlocacaoDoTrecho = { alocacaoId: string; escalaId: string; inicio: string; fim: string };

/** Quem se pega: uma alocação num turno de um dia de uma escala. `de` é a vaga onde ele está, ou nulo quando está no turno sem função. `nome` é posto + nome de guerra ("SD MACEDO"). Quem emenda turnos na mesma função (6.97) é pego pelas alocações dele todas (`alocacoes`), o bloco inteiro (6.267): `inicio` e `fim` são os do bloco, e ele só cabe numa vaga que cobre o bloco todo. */
export type Pegavel = { alocacaoId: string; /** o trecho que emenda turnos (6.97): todas as alocações dele, na ordem; `alocacaoId` é a primeira */ alocacoes?: AlocacaoDoTrecho[]; nome: string; /** só o Efetivo por dia (6.90) a traz: entra no nome acessível da placa */ matricula?: string; escalaId: string; /** o dia (AAAA-MM-DD): a tela do mês mostra todos os dias, e só se move dentro do mesmo dia */ data: string; inicio: string; fim: string; motorista: boolean; cnh: string[]; de: LugarNoTurno | null; /** o `de` do movimento quando `de` é nulo mas o servidor tem uma vaga gravada (só em quem a leitura põe em "sem posto") */ posicaoGravada?: { guarnicaoId: string; funcaoId: string } };
/** Uma vaga onde se solta: o lugar, a escala e a faixa dele, e quem está lá (para a troca). */
export type Alvo = LugarNoTurno & { escalaId: string; data: string; inicio: string; fim: string; ocupante: Pegavel | null; /** só a vaga vazia: os vínculos (escala, início e fim) que a guarnição tem ali; o bloco (6.267) só cabe se há um para cada turno dele */ turnosDaVaga?: { escalaId: string; inicio: string; fim: string }[] };

/** Quem tem acúmulo não se pega: a dica é a frase da 6.74. */
export const MSG_TIRE_O_ACUMULO = 'Tire o acúmulo antes de mudar de função.';
/** A troca de blocos (6.267): quem ocupa a vaga não tem o mesmo bloco de quem se pegou. Vem do contrato: o servidor diz a mesma frase. */
export { MSG_BLOCO_DIFERENTE };
/** O trecho com mais alocações do que a API aceita num pedido (6.99) não se pega: a dica manda mover um turno por vez. */
export const MSG_TURNOS_DEMAIS = 'Este trecho tem turnos demais para mover de uma vez. Mova um turno por vez.';
/** "dois" com 2 turnos, o número com mais (6.99): "dos dois turnos", "dos 3 turnos". */
export const nTurnos = (n: number) => (n === 2 ? 'dois' : String(n));

/** O bloco (6.267) só cabe numa vaga que cobre os turnos dele todos: a dica das vagas apagadas, com a faixa do bloco ("8h às 8h"). */
export const msgNaoCobre = (faixa: string) => `Esta vaga não cobre o bloco todo dele (${faixa}).`;

const minutosDe = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
/** Do início ao fim em minutos, com a virada da meia-noite (fim até o início conta como o dia seguinte): 08:00–08:00 vale 24 h. */
const duracao = (inicio: string, fim: string) => {
  const d = minutosDe(fim) - minutosDe(inicio);
  return d > 0 ? d : d + 1440;
};
/** A faixa `de` cobre a faixa `b` inteira? Compara pelo deslocamento do início, que não depende de em que dia cada uma começa. */
const cobre = (de: { inicio: string; fim: string }, b: { inicio: string; fim: string }) => {
  const deslocamento = (((minutosDe(b.inicio) - minutosDe(de.inicio)) % 1440) + 1440) % 1440;
  return deslocamento + duracao(b.inicio, b.fim) <= duracao(de.inicio, de.fim);
};
/** Os turnos que a pessoa pega: um por alocação do bloco, ou o turno dela só. */
const turnosDe = (p: Pegavel) => (p.alocacoes ?? [{ alocacaoId: p.alocacaoId, escalaId: p.escalaId, inicio: p.inicio, fim: p.fim }]);

/** Dois pegáveis ocupam o mesmo bloco (6.267): o mesmo dia e os mesmos turnos (escala, início e fim). */
export function mesmoBloco(a: Pegavel, b: Pegavel): boolean {
  if (a.data !== b.data) return false;
  const chaves = (p: Pegavel) => new Set(turnosDe(p).map((t) => `${t.escalaId}|${t.inicio}|${t.fim}`));
  const x = chaves(a);
  const y = chaves(b);
  return x.size === y.size && [...x].every((k) => y.has(k));
}

/** O turno `f` (escala, dia e faixa) é de quem está pego? No trecho que emenda (6.97), é de qualquer um dos turnos dele. */
export function daFaixaDoPego(p: Pegavel, f: { escalaId: string; data: string; inicio: string; fim: string }): boolean {
  if (p.data !== f.data) return false;
  if (p.alocacoes) return p.alocacoes.some((a) => a.escalaId === f.escalaId && a.inicio === f.inicio && a.fim === f.fim);
  return p.escalaId === f.escalaId && p.inicio === f.inicio && p.fim === f.fim;
}

const vaga = (l: LugarNoTurno | null) => (l ? { guarnicaoId: l.guarnicaoId, funcaoId: l.funcaoId } : null);

/**
 * Por que o militar não cabe no lugar: outra escala, outro dia, outro turno (a faixa, início e fim) ou a CNH (a hierarquia do CTB, `motivoDaCnh` do motor). `null` quando cabe.
 * "Sem a CNH exigida" vira "Precisa de CNH {X}"; "Fora do quadro de motoristas" fica como está.
 */
export function motivoDeNaoCaber(p: Pegavel, lugar: { escalaId: string; data: string; inicio: string; fim: string; cnhExigida: string | null; turnosDaVaga?: { escalaId: string; inicio: string; fim: string }[] }): string | null {
  if (p.escalaId !== lugar.escalaId) return 'Outra escala';
  if (p.data !== lugar.data) return 'Outro dia';
  // o bloco de quem emenda turnos (6.267) cabe numa vaga que cobre a faixa inteira dele; o turno de uma alocação só, no turno exato dele
  if (p.alocacoes) {
    const faixaDoBloco = horarioDoTurno(p.inicio, p.fim);
    // o servidor exige um vínculo da guarnição para cada turno do bloco: a vaga vazia de vínculo único 8h às 8h não serve a quem emenda A e B
    if (lugar.turnosDaVaga && !p.alocacoes.every((a) => lugar.turnosDaVaga!.some((v) => v.escalaId === a.escalaId && v.inicio === a.inicio && v.fim === a.fim))) return msgNaoCobre(faixaDoBloco);
    if (!cobre(lugar, p)) return msgNaoCobre(faixaDoBloco);
  } else if (p.inicio !== lugar.inicio || p.fim !== lugar.fim) return 'Outro turno';
  if (!lugar.cnhExigida) return null;
  const motivo = motivoDaCnh(p, lugar.cnhExigida);
  if (!motivo) return null;
  return motivo === 'Sem a CNH exigida' ? `Precisa de CNH ${lugar.cnhExigida}` : motivo;
}

/**
 * O motivo de a vaga `a` não servir a quem está pego (`motivoDeNaoCaber`), com uma ordem a mais (6.267): na vaga ocupada, se um dos dois emenda turnos e eles não ocupam o mesmo bloco,
 * a frase é a do bloco diferente, antes de falar de faixa ou cobertura.
 */
export function motivoDoAlvo(p: Pegavel, a: Alvo): string | null {
  if (a.ocupante && (p.alocacoes || a.ocupante.alocacoes) && !mesmoBloco(p, a.ocupante)) return MSG_BLOCO_DIFERENTE;
  return motivoDeNaoCaber(p, a);
}

/**
 * Soltar numa vaga ocupada troca os dois: quem é arrastado vai para o alvo, e o outro vai para o `de` de quem é arrastado, se couber lá. Se `de` é nulo ou ele não cabe,
 * o outro vai para sem função, no mesmo turno, e `motivoDoOutro` diz por quê (só quando havia um lugar de origem). Quem emenda turnos (6.267) leva um movimento por turno do bloco, e a
 * troca só vale com quem ocupa o mesmo bloco: senão devolve a `recusa` (a frase do servidor) e nenhum movimento.
 */
export function planoDaTroca(p: Pegavel, a: Alvo & { ocupante: Pegavel }): { movimentos: Movimento[]; outroVaiPara: LugarNoTurno | null; motivoDoOutro: string | null; recusa?: string } {
  const outro = a.ocupante;
  if ((p.alocacoes || outro.alocacoes) && !mesmoBloco(p, outro)) return { movimentos: [], outroVaiPara: null, motivoDoOutro: null, recusa: MSG_BLOCO_DIFERENTE };
  const origem = p.de;
  const motivoDoOutro = origem ? motivoDeNaoCaber(outro, { escalaId: p.escalaId, data: p.data, inicio: p.inicio, fim: p.fim, cnhExigida: origem.cnhExigida }) : null;
  const outroVaiPara = origem && !motivoDoOutro ? origem : null;
  const destino = { guarnicaoId: a.guarnicaoId, funcaoId: a.funcaoId };
  return {
    movimentos: [
      ...turnosDe(p).map((t) => ({ alocacaoId: t.alocacaoId, de: deGravado(p), para: destino })),
      ...turnosDe(outro).map((t) => ({ alocacaoId: t.alocacaoId, de: destino, para: vaga(outroVaiPara) })),
    ],
    outroVaiPara,
    motivoDoOutro,
  };
}

/** O Desfazer: os mesmos movimentos com `de` e `para` trocados. */
export function inverter(movimentos: Movimento[]): Movimento[] {
  return movimentos.map((m) => ({ alocacaoId: m.alocacaoId, de: m.para, para: m.de }));
}
