import { createContext } from 'react';

/**
 * A ficha refeita no estilo da Minha ficha (6.130) é a "ficha nova": dentro dela, `Secao` (a moldura dos blocos da ficha) vira um cartão sempre aberto, com o título e as ações à direita.
 * Fora dela (a ficha da Grade, a Consulta, as telas de cadastro), `Secao` segue como a seção que recolhe e abre.
 */
export const DentroDaFichaNova = createContext(false);

/** A seção de campos aberta para edição: quem a edita pode cancelar, e fecha a edição depois de gravar. */
export type EdicaoDaSecao = { cancelar: () => void; salvou: () => void };
/** Dentro dela, `Secao` não desenha nada (o cartão já tem o título) e `AcoesDoBloco` ganha o "Cancelar". */
export const EdicaoAberta = createContext<EdicaoDaSecao | null>(null);
