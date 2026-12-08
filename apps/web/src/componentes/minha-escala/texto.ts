// Os textos e as contas da Minha escala (6.140.1): puro, sem React. Datas 'aaaa-mm-dd', horas 'hh:mm'.
import type { MeuServico, MinhaPermuta } from 'contratos';
import { horarioCurto } from '@/lib/proximos-servicos';

/** '8h às 20h', '16h às 24h', '20h às 8h do dia seguinte': o que vira o dia diz até quando. */
export const horarioDoServico = (s: Pick<MeuServico, 'inicio' | 'fim'>): string =>
  `${horarioCurto(s.inicio, s.fim)}${s.fim <= s.inicio && s.fim !== '00:00' ? ' do dia seguinte' : ''}`;

export const ehFimDeSemana = (data: string): boolean => [0, 6].includes(new Date(`${data}T00:00:00Z`).getUTCDay());

/** Quanto falta para o serviço: 'hoje' (começa às, ou começou às), 'amanhã' ou 'em N dias'. */
export function contagem(s: Pick<MeuServico, 'data' | 'inicio' | 'fim'>, hoje: string, agora: Date): { quando: string; hora: string } {
  const dias = Math.round((Date.parse(s.data) - Date.parse(hoje)) / 86_400_000);
  const as = horarioCurto(s.inicio, s.fim).split(' às ')[0]!;
  if (dias <= 0) return { quando: 'hoje', hora: `${Date.parse(`${s.data}T${s.inicio}:00-03:00`) <= agora.getTime() ? 'começou' : 'começa'} às ${as}` };
  return { quando: dias === 1 ? 'amanhã' : `em ${dias} dias`, hora: `das ${as}` };
}

/** A permuta viva em que o serviço está: esperando um aceite, aguardando o gestor ou já autorizada. Um serviço assim não pede outra. */
export type PermutaDoServico = { numero: string; situacao: MinhaPermuta['situacao']; esperaVoce: boolean };

export function permutasPorAlocacao(permutas: MinhaPermuta[]): Map<string, PermutaDoServico> {
  const mapa = new Map<string, PermutaDoServico>();
  for (const p of permutas) {
    if (!['aguardando_aceite', 'aguardando_aprovacao', 'autorizada'].includes(p.situacao)) continue;
    for (const i of p.itens) if (i.alocacaoId) mapa.set(i.alocacaoId, { numero: p.numero, situacao: p.situacao, esperaVoce: p.esperaVoce });
  }
  return mapa;
}

/** O que o serviço diz no lugar do botão. O pedido que ainda espera o aceite do militar não é uma permuta em que ele entrou. */
export const rotuloDaPermuta = (p: PermutaDoServico): string =>
  `${p.situacao === 'autorizada' ? 'Permuta autorizada' : p.esperaVoce ? 'Esperando o seu aceite' : 'Em permuta'}, nº ${p.numero}`;

/** "1 permuta espera o seu aceite": a faixa da Minha escala e o aviso da tela inicial. */
export const textoDoAceite = (n: number): string => (n === 1 ? '1 permuta espera o seu aceite' : `${n} permutas esperam o seu aceite`);
