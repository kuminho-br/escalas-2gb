// O "botão com peso" (6.136, aprovado em 02/12 na Tela inicial v4): ao apertar, afunda um pouco e escurece; ao soltar, volta com uma pequena mola. São utilitários (e não uma
// classe solta no CSS), para quem usa a peça poder trocar a transição ou o translate: o `cn` (twMerge) resolve o conflito a favor de quem chama. Só o movimento respeita "menos movimento".
export const COM_PESO =
  'com-peso transition-[color,background-color,border-color,translate,scale,filter] duration-300 ease-[cubic-bezier(0.3,1.7,0.5,1)] active:duration-75 active:brightness-[.86] motion-safe:active:translate-y-0.5 motion-safe:active:scale-96 motion-reduce:transition-none';
/** Para as peças grandes (os módulos), que afundam menos. */
export const COM_PESO_LEVE = 'motion-safe:active:scale-[.985]';
