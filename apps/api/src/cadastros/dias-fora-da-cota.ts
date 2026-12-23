// 6.258 (item 204): os dias fora da cota. Numa escala de cota (PJES ou diária), quando a soma das metas dos dias fecha a cota toda do mês (a recebida mais a sobra, RN-143),
// os dias sem meta não aparecem na Escala do mês nem no Efetivo do dia do escalante. A conta é estática, pelas metas, e não pelo que já foi escalado.
import { diaSemCota } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { lerContaDasCotas } from './cota-do-servico.ts';

/**
 * Uma cota do mês, vista pela escala: os serviços da escala que contam nela, o disponível (a recebida mais a sobra), as datas com meta (6.296: só as de meta 1 ou mais) e as datas sem cota
 * (meta 0 e máximo 0, `diaSemCota`).
 */
export type CotaParaEsconder = { servicoIds: string[]; disponivel: number; datasComMeta: string[]; somaDasMetas: number; datasSemCota: string[] };

/** Dos dias de uma cota, o que a conta dos dias fora da cota precisa: as datas com meta, as sem cota (que não são dia com meta) e a soma das metas. */
export function metasDaCota(dias: { data: string; minimo: number; maximo: number | null }[]): Pick<CotaParaEsconder, 'datasComMeta' | 'datasSemCota' | 'somaDasMetas'> {
  return {
    datasComMeta: dias.filter((d) => d.minimo >= 1).map((d) => d.data),
    datasSemCota: dias.filter(diaSemCota).map((d) => d.data),
    somaDasMetas: dias.reduce((total, d) => total + d.minimo, 0),
  };
}

/**
 * As datas que somem. Regra (decisões da PLANEJAMENTO, 18/12/2026 e 22/12/2026):
 * - só some se todos os serviços da escala são de cota (PJES ou diária): com Pronto, Saldo, Expediente ou outro serviço que não depende de cota, nada some;
 * - só some se há cota no mês e todas as cotas dos serviços da escala fecham (a soma das reservas chega ao disponível); o serviço sem cota no mês vale cota zero e não impede, e a cota de quantidade 0 sem
 *   sobra (6.296: nada a distribuir) vale o mesmo: não impede nem fecha, e os dias não somem por causa dela;
 * - o dia some se não tem meta em nenhuma delas e ninguém foi escalado nele nesta escala (`comAlguem`): o escalante precisa ver e poder remover;
 * - 6.296: o dia sem cota (meta 0 e máximo 0) some também sem a cota fechar, desde que esteja sem cota em todas as cotas da escala que têm linha no mês: a linha só da sobra não tem dias e segura o dia.
 *   O dia sem cota não é dia com meta.
 */
export function datasForaDaCota(servicos: { id: string; tipo: string }[], cotas: CotaParaEsconder[], datas: string[], comAlguem: ReadonlySet<string>): Set<string> {
  if (!servicos.length || servicos.some((s) => s.tipo !== 'pjes' && s.tipo !== 'diaria')) return new Set();
  const dasCotas = cotas.filter((k) => k.servicoIds.some((id) => servicos.some((s) => s.id === id)));
  if (!dasCotas.length) return new Set();
  const comCota = dasCotas.filter((k) => k.disponivel > 0);
  const fechadas = comCota.length > 0 && comCota.every((k) => k.somaDasMetas >= k.disponivel);
  const comMeta = new Set(dasCotas.flatMap((k) => k.datasComMeta));
  const semCotaEmTodas = (d: string) => dasCotas.every((k) => k.datasSemCota.includes(d));
  return new Set(datas.filter((d) => !comAlguem.has(d) && (semCotaEmTodas(d) || (fechadas && !comMeta.has(d)))));
}

/** A cota pelo que a leitura já trouxe: o `vale` é a chave da cota (`chaveDaCotaSql`), por onde a sobra do mês é achada. */
export type LinhaDeCota = { servicoIds: string[]; quantidade: number; vale: string; dias: { data: string; minimo: number; maximo: number | null }[] };

/**
 * Do que a leitura já tem para as cotas que a conta usa. A sobra só se lê quando alguma cota tem metas que já chegam à quantidade recebida (as outras não fecham por menos), ou quando há dia sem cota e
 * algum serviço da escala não tem linha de cota (a linha só da sobra segura o dia sem cota): uma leitura só.
 * O serviço da escala que tem sobra e nenhuma cota no mês (a linha só da sobra) conta como cota aberta, porque ainda há o que escalar nele.
 */
export async function cotasParaEsconder(c: Consulta, unidadeId: string, mes: string, linhas: LinhaDeCota[], servicos: { id: string; vale: string; tipo: string }[]): Promise<CotaParaEsconder[]> {
  const tipos = servicos.map((s) => s.tipo);
  // escala com serviço que não é de cota (Pronto, Saldo, Expediente): nada some, e a sobra não precisa ser lida
  if (!servicos.length || tipos.some((t) => t !== 'pjes' && t !== 'diaria')) return [];
  const soma = (l: LinhaDeCota) => l.dias.reduce((total, d) => total + d.minimo, 0);
  const comCota = new Set(linhas.map((l) => l.vale));
  const candidatas = linhas.some((l) => soma(l) >= l.quantidade);
  const semCotaSemLinha = linhas.some((l) => l.dias.some(diaSemCota)) && servicos.some((s) => !comCota.has(s.vale));
  const sobras = candidatas || semCotaSemLinha ? (await lerContaDasCotas(c, unidadeId)).sobras(mes) : null;
  const cotas: CotaParaEsconder[] = linhas.map((l) => ({
    servicoIds: l.servicoIds,
    disponivel: l.quantidade + (sobras?.get(l.vale)?.quantidade ?? 0),
    ...metasDaCota(l.dias),
  }));
  for (const s of servicos) {
    const sobra = sobras?.get(s.vale)?.quantidade ?? 0;
    if (sobra > 0 && !comCota.has(s.vale)) cotas.push({ servicoIds: [s.id], disponivel: sobra, datasComMeta: [], somaDasMetas: 0, datasSemCota: [] });
  }
  return cotas;
}
