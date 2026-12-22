// 6.289 (item 250): o toque longo no bloco do calendário do Voluntariado, no celular. Segurar o dedo 500 ms diz quem marcou, sem marcar nem desmarcar; mexer mais de 8 px antes é rolagem da página.

/** Quanto o dedo fica parado para valer como toque longo. Maior que o dos 380 ms de arrastar do dar função (`DarFuncao`), para não confundir com o toque curto. */
export const TOQUE_LONGO_MS = 500;
/** Quanto o dedo pode se mexer antes de o gesto virar rolagem; é o limiar do dar função. */
export const ROLAGEM_PX = 8;

/** O dedo saiu do ponto de partida mais do que `ROLAGEM_PX`: o gesto é rolagem, não toque longo. */
export const rolouDemais = (de: { x: number; y: number }, para: { x: number; y: number }): boolean => Math.hypot(para.x - de.x, para.y - de.y) > ROLAGEM_PX;
