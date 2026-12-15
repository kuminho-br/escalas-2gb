import type { Cota, CotaRestante } from 'contratos';

/**
 * As cotas do mês por serviço (desde a 6.72 há uma só por serviço), na ordem em que vêm (a de prioridade). `quantidade` é o total disponível: a recebida mais a sobra do mês anterior (6.178); `usadas`, as distribuídas mais o que o mês seguinte já usou da sobra (6.200).
 * Com `servicoIds`, só os serviços dados (a Escala do mês mostra as cotas dos serviços dela).
 */
export function restantesPorServico(cotas: Cota[], servicoIds?: string[]): CotaRestante[] {
  const porServico = new Map<string, CotaRestante>();
  for (const c of cotas) {
    // a cota vale para os serviços equivalentes (o JES lançado no de cima vale para o da escala, 6.211)
    if (servicoIds && ![c.servicoId, ...(c.equivalentes ?? [])].some((id) => servicoIds.includes(id))) continue;
    const atual = porServico.get(c.servicoId) ?? { servicoId: c.servicoId, servico: c.servico, cor: c.cor, quantidade: 0, usadas: 0 };
    atual.quantidade += c.disponivel;
    atual.usadas += c.distribuidas + c.usadaPeloSeguinte;
    porServico.set(c.servicoId, atual);
  }
  return [...porServico.values()];
}
