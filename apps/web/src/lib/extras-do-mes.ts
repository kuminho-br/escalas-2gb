// As frases da barra de PJES ou de diárias do "Escolher militar" (6.282, item 240): a dica ao parar o mouse e a fala do leitor de tela.
import { nomeDoMes, type ExtrasDoMes } from 'contratos';

const rotulo = (e: ExtrasDoMes) => (e.tipo === 'pjes' ? 'PJES' : e.quantidade === 1 ? 'diária' : 'diárias');

/** "Tirou 3 PJES em dezembro", "Tirou 1 diária em dezembro", "Tirou 2 diárias em dezembro" (o mês `aaaa-mm` por extenso, em minúsculas). */
export const dicaDosExtras = (e: ExtrasDoMes, mes: string): string => `Tirou ${e.quantidade} ${rotulo(e)} em ${nomeDoMes(mes)}`;

/** "tirou 3 PJES", "tirou 1 diária": o que o nome acessível da linha diz depois do nome do militar. */
export const falaDosExtras = (e: ExtrasDoMes): string => `tirou ${e.quantidade} ${rotulo(e)}`;
