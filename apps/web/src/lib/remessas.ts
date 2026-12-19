import { somarMeses, type EscalaVisivel } from 'contratos';

/** A conta das remessas de um mês (6.274): quantas das escalas da lista já foram remessadas, quantas faltam e até quando (o menor prazo entre elas). */
export type ResumoDasRemessas = { total: number; remessadas: number; faltam: number; prazo: string | null };

/**
 * O resumo das remessas, sobre a lista que a tela mostra (uma linha por escala e unidade: a escala que desce conta uma vez em cada unidade). É nulo enquanto o mês não terminou (a lista conta a partir do dia 1º do
 * mês seguinte, sem olhar o fim do último turno de cada escala: essa conta é só do botão "Remessar") e com a lista vazia. O que está em prévia ou publicado também falta; o rascunho não vem na lista.
 */
export function resumoDasRemessas(escalas: EscalaVisivel[], mes: string, hoje: string): ResumoDasRemessas | null {
  if (!escalas.length || hoje < `${somarMeses(mes, 1)}-01`) return null;
  const remessadas = escalas.filter((e) => e.estado === 'remessada').length;
  const prazos = escalas.map((e) => e.prazoDaRemessa).sort();
  return { total: escalas.length, remessadas, faltam: escalas.length - remessadas, prazo: prazos[0] ?? null };
}

/** A frase do resumo ("Remessadas: 5 de 8 · faltam 3 (prazo 05/01)"; com tudo remessado, só "Remessadas: 8 de 8"). `atrasado`: passou o prazo e ainda falta alguma (muda o tom e o texto, "prazo passou em 05/01"; nada bloqueia). */
export function textoDoResumo(r: ResumoDasRemessas, hoje: string): { texto: string; atrasado: boolean } {
  if (r.faltam === 0 || !r.prazo) return { texto: `Remessadas: ${r.remessadas} de ${r.total}`, atrasado: false };
  const dia = `${r.prazo.slice(8, 10)}/${r.prazo.slice(5, 7)}`;
  const atrasado = hoje > r.prazo;
  // passado o prazo, o texto também diz (não só a cor)
  return { texto: `Remessadas: ${r.remessadas} de ${r.total} · faltam ${r.faltam} (${atrasado ? 'prazo passou em' : 'prazo'} ${dia})`, atrasado };
}
