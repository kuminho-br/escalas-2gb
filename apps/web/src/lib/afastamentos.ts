import { ehExpediente, type ServicoQueSai } from 'contratos';
import { somarDias } from './meses';

// 6.107: o que a janela do afastamento mostra antes de gravar.

export type Periodo = { inicio: string; fim: string };

/** Os períodos que a alteração acrescenta ao que já estava (o encurtamento não acrescenta nada): o pedaço antes do início antigo e o depois do fim antigo. */
export function diasNovos(antigo: Periodo, novo: Periodo): Periodo[] {
  const antes = novo.inicio < antigo.inicio ? { inicio: novo.inicio, fim: [novo.fim, somarDias(antigo.inicio, -1)].sort()[0]! } : null;
  const depois = novo.fim > antigo.fim ? { inicio: [novo.inicio, somarDias(antigo.fim, 1)].sort()[1]!, fim: novo.fim } : null;
  return [antes, depois].filter((p): p is Periodo => p !== null);
}

/**
 * 6.175: os serviços do período que quem lança escolhe manter ou remover. O Expediente sem escala fica de fora: o expediente nunca cai em dia de afastamento (RN-19) e a API o tira de qualquer
 * jeito; não é um serviço que se mantém.
 */
export const servicosDaEscolha = (servicos: ServicoQueSai[]): ServicoQueSai[] => servicos.filter((s) => s.escalaId !== null || !ehExpediente(s.servico));

const lista = (itens: string[]) => (itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}` : (itens[0] ?? ''));

/** Uma linha por dia: "05/12 Pronto A e B, Saldo C". */
export function servicosPorDia(servicos: ServicoQueSai[]): { data: string; texto: string }[] {
  const dias = new Map<string, Map<string, string[]>>();
  for (const s of [...servicos].sort((a, b) => a.data.localeCompare(b.data))) {
    const doDia = dias.get(s.data) ?? new Map<string, string[]>();
    doDia.set(s.servico, [...(doDia.get(s.servico) ?? []), s.turno]);
    dias.set(s.data, doDia);
  }
  return [...dias].map(([data, doDia]) => ({ data, texto: `${data.slice(8)}/${data.slice(5, 7)} ${[...doDia].map(([servico, turnos]) => `${servico} ${lista(turnos)}`).join(', ')}` }));
}
