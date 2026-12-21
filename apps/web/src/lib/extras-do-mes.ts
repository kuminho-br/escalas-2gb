// As frases e as contas da barra de PJES ou de diárias do "Escolher militar" (6.282, item 240; 6.286): a dica ao parar o mouse, a fala do leitor de tela e qual contagem vale para o serviço da escolha.
import { nomeDoMes, type ExtrasDoMes, type TipoExtra } from 'contratos';

/** A contagem que a barra de um cartão mostra: o tipo do serviço escolhido e quantos desse tipo o militar tirou no mês. */
export type EscolhaDosExtras = { tipo: TipoExtra; quantidade: number };

const rotulo = (e: EscolhaDosExtras) => (e.tipo === 'pjes' ? 'PJES' : e.quantidade === 1 ? 'diária' : 'diárias');

/** "Tirou 3 PJES em dezembro", "Tirou 1 diária em dezembro", "Tirou 2 diárias em dezembro" (o mês `aaaa-mm` por extenso, em minúsculas). */
export const dicaDosExtras = (e: EscolhaDosExtras, mes: string): string => `Tirou ${e.quantidade} ${rotulo(e)} em ${nomeDoMes(mes)}`;

/** "tirou 3 PJES", "tirou 1 diária": o que o nome acessível da linha diz depois do nome do militar. */
export const falaDosExtras = (e: EscolhaDosExtras): string => `tirou ${e.quantidade} ${rotulo(e)}`;

/** A barra segue o serviço da escolha (6.286): só o tipo do serviço escolhido (`tipoExtra`), e só se a API mandou a contagem dele; Pronto, Saldo e Expediente não têm tipo extra e ficam sem barra. */
export function extrasDaEscolha(extras: ExtrasDoMes | undefined, tipo: TipoExtra | undefined): EscolhaDosExtras | null {
  if (!extras || !tipo || extras[tipo] === undefined) return null;
  return { tipo, quantidade: extras[tipo] };
}

/**
 * O máximo da barra é por tipo: o maior número de PJES entre os candidatos que podem mostrar uma barra de PJES, e o maior de diárias entre os de diárias. `tipos` são os tipos extras dos serviços que o candidato
 * pode ter na escolha (sem o campo, vale o que veio em `extrasDoMes`): quem só tem o Pronto não estica a barra de ninguém.
 */
export function maximosDosExtras(candidatos: { extrasDoMes?: ExtrasDoMes; tipos?: TipoExtra[] }[]): Record<TipoExtra, number> {
  const maior = (tipo: TipoExtra) => Math.max(0, ...candidatos.filter((c) => !c.tipos || c.tipos.includes(tipo)).map((c) => c.extrasDoMes?.[tipo] ?? 0));
  return { pjes: maior('pjes'), diaria: maior('diaria') };
}
