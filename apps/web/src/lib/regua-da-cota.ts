import { nomeDoMes, type Cota } from 'contratos';

/** As medidas da régua de uma cota (6.297): o que veio do mês, a sobra do mês anterior, quem já foi escalado e as metas dos dias. */
export type MedidasDaRegua = {
  /** as distribuídas mais o que o mês seguinte já usou da sobra (a mesma conta de `restantesPorServico`) */
  escalados: number;
  doMes: number;
  sobra: number;
  /** o mês de onde veio a sobra, por extenso ("novembro"); null sem sobra */
  sobraDe: string | null;
  disponivel: number;
  somaDasMetas: number;
  diasComMeta: number;
  /** os dias tirados da cota (6.296): têm máximo 0 */
  diasSemCota: number;
  /** a cota de quantidade 0 que só tem a sobra do mês anterior */
  soSobra: boolean;
};

export function medidasDaRegua(c: Cota): MedidasDaRegua {
  const semCota = c.dias.filter((d) => d.maximo === 0);
  const comMeta = c.dias.filter((d) => d.maximo !== 0 && d.minimo > 0);
  const sobra = c.sobra?.quantidade ?? 0;
  return {
    escalados: c.distribuidas + c.usadaPeloSeguinte,
    doMes: c.quantidade,
    sobra,
    sobraDe: c.sobra ? nomeDoMes(c.sobra.mes) : null,
    disponivel: c.disponivel,
    somaDasMetas: comMeta.reduce((total, d) => total + d.minimo, 0),
    diasComMeta: comMeta.length,
    diasSemCota: semCota.length,
    soSobra: c.quantidade === 0 && sobra > 0,
  };
}

/**
 * As três frases da régua, em palavras: quantos já foram escalados do disponível, de onde vem o disponível (só com sobra) e as metas dos dias. A cota de quantidade 0 sem sobra
 * não tem o que escalar: a primeira frase diz o motivo e as outras ficam vazias. A reserva é o que o dia da cota precisa ter (o campo `minimo`; até a emenda de 22/12 se chamava meta).
 */
export function textosDaRegua(m: MedidasDaRegua): { escalados: string; origem: string; metas: string } {
  if (m.disponivel === 0) return { escalados: '0 do mês, sem sobra: a cota não aceita reservas', origem: '', metas: '' };
  const semCota = m.diasSemCota > 0 ? `${m.diasSemCota} sem cota` : '';
  let metas: string;
  if (m.diasComMeta > 0) metas = `reserva de ${m.somaDasMetas} em ${m.diasComMeta} ${m.diasComMeta === 1 ? 'dia' : 'dias'}${semCota ? `, ${semCota}` : ''}`;
  else metas = semCota ? `só o total, ${semCota}` : 'só o total, qualquer dia';
  return {
    escalados: `${m.escalados} de ${m.disponivel} escalados`,
    origem: m.sobraDe ? `${m.doMes} do mês + ${m.sobra} de ${m.sobraDe}` : '',
    metas,
  };
}

/** A régua dita para o leitor de tela: as três frases juntas, com o aviso quando passou do disponível. */
export function rotuloDaRegua(m: MedidasDaRegua): string {
  const t = textosDaRegua(m);
  return [t.escalados, t.origem, t.metas].filter(Boolean).join(', ') + (m.escalados > m.disponivel ? ', passou da cota' : '');
}
