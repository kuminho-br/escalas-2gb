// As regras puras do "dar função arrastando" (6.76): quem cabe onde, o plano de uma troca e o inverso de um movimento (o Desfazer).
import type { Movimento } from 'contratos';
import { motivoDaCnh } from 'dominio';

/** Uma vaga do turno, como a tela a conhece: a guarnição, a função e o texto "Motorista da ABT". */
export type LugarNoTurno = { guarnicaoId: string; funcaoId: string; lugar: string; cnhExigida: string | null };
/** A vaga que o servidor tem gravada, quando a tela a mostra como "sem função" (a guarnição saiu do mês): o `de` do movimento. */
export const deGravado = (p: Pegavel) => (p.de ? { guarnicaoId: p.de.guarnicaoId, funcaoId: p.de.funcaoId } : (p.posicaoGravada ?? null));

/** Quem se pega: uma alocação num turno de um dia de uma escala. `de` é a vaga onde ele está, ou nulo quando está no turno sem função. `nome` é posto + nome de guerra ("SD MACEDO"). */
export type Pegavel = { alocacaoId: string; nome: string; /** só o Efetivo por dia (6.90) a traz: entra no nome acessível da placa */ matricula?: string; escalaId: string; /** o dia (AAAA-MM-DD): a tela do mês mostra todos os dias, e só se move dentro do mesmo dia */ data: string; inicio: string; fim: string; motorista: boolean; cnh: string[]; de: LugarNoTurno | null; /** o `de` do movimento quando `de` é nulo mas o servidor tem uma vaga gravada (só em quem a leitura põe em "sem posto") */ posicaoGravada?: { guarnicaoId: string; funcaoId: string } };
/** Uma vaga onde se solta: o lugar, a escala e a faixa dele, e quem está lá (para a troca). */
export type Alvo = LugarNoTurno & { escalaId: string; data: string; inicio: string; fim: string; ocupante: Pegavel | null };

/** Quem tem acúmulo não se pega: a dica é a frase da 6.74. */
export const MSG_TIRE_O_ACUMULO = 'Tire o acúmulo antes de mudar de função.';

const vaga = (l: LugarNoTurno | null) => (l ? { guarnicaoId: l.guarnicaoId, funcaoId: l.funcaoId } : null);

/**
 * Por que o militar não cabe no lugar: outra escala, outro dia, outro turno (a faixa, início e fim) ou a CNH (a hierarquia do CTB, `motivoDaCnh` do motor). `null` quando cabe.
 * "Sem a CNH exigida" vira "Precisa de CNH {X}"; "Fora do quadro de motoristas" fica como está.
 */
export function motivoDeNaoCaber(p: Pegavel, lugar: { escalaId: string; data: string; inicio: string; fim: string; cnhExigida: string | null }): string | null {
  if (p.escalaId !== lugar.escalaId) return 'Outra escala';
  if (p.data !== lugar.data) return 'Outro dia';
  if (p.inicio !== lugar.inicio || p.fim !== lugar.fim) return 'Outro turno';
  if (!lugar.cnhExigida) return null;
  const motivo = motivoDaCnh(p, lugar.cnhExigida);
  if (!motivo) return null;
  return motivo === 'Sem a CNH exigida' ? `Precisa de CNH ${lugar.cnhExigida}` : motivo;
}

/**
 * Soltar numa vaga ocupada troca os dois: quem é arrastado vai para o alvo, e o outro vai para o `de` de quem é arrastado, se couber lá. Se `de` é nulo ou ele não cabe,
 * o outro vai para sem função, no mesmo turno, e `motivoDoOutro` diz por quê (só quando havia um lugar de origem).
 */
export function planoDaTroca(p: Pegavel, a: Alvo & { ocupante: Pegavel }): { movimentos: Movimento[]; outroVaiPara: LugarNoTurno | null; motivoDoOutro: string | null } {
  const outro = a.ocupante;
  const origem = p.de;
  const motivoDoOutro = origem ? motivoDeNaoCaber(outro, { escalaId: p.escalaId, data: p.data, inicio: p.inicio, fim: p.fim, cnhExigida: origem.cnhExigida }) : null;
  const outroVaiPara = origem && !motivoDoOutro ? origem : null;
  return {
    movimentos: [
      { alocacaoId: p.alocacaoId, de: deGravado(p), para: { guarnicaoId: a.guarnicaoId, funcaoId: a.funcaoId } },
      { alocacaoId: outro.alocacaoId, de: { guarnicaoId: a.guarnicaoId, funcaoId: a.funcaoId }, para: vaga(outroVaiPara) },
    ],
    outroVaiPara,
    motivoDoOutro,
  };
}

/** O Desfazer: os mesmos movimentos com `de` e `para` trocados. */
export function inverter(movimentos: Movimento[]): Movimento[] {
  return movimentos.map((m) => ({ alocacaoId: m.alocacaoId, de: m.para, para: m.de }));
}
