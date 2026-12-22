// 6.287 (itens 245 e 247): a largura que um texto ocupa na placa do Efetivo do dia. A conta de largura dos painéis mede o texto que cada placa mostra, em vez de usar um número fixo; quem mede
// é injetável: o navegador mede com o canvas (a fonte de verdade é a computada do CSS) e, sem layout (o jsdom dos testes), uma estimativa.

/** O estilo do texto medido: a patente (e a matrícula), o nome de guerra e o selo (o do serviço e o "Saiu"). */
export type EstiloDoTexto = 'patente' | 'nome' | 'selo';
/** A largura, em px, do texto no estilo dado. */
export type Medidor = (texto: string, estilo: EstiloDoTexto) => number;

/** O tamanho da fonte de cada estilo, em px: `text-apoio` (0,8125 rem) na patente e no selo, `text-corpo` (0,9375 rem) no nome. */
const TAMANHO: Record<EstiloDoTexto, number> = { patente: 13, selo: 13, nome: 15 };

/** A estimativa do jsdom: 0,6 × o tamanho da fonte × o número de letras. */
export const medidorEstimado: Medidor = (texto, estilo) => 0.6 * TAMANHO[estilo] * texto.length;

/** As classes de cada estilo (as mesmas da placa e da placa apagada): delas se lê a fonte computada. */
const AMOSTRAS: Record<EstiloDoTexto, string> = {
  nome: 'font-cond text-corpo font-semibold tracking-[0.01em]',
  patente: 'text-apoio font-medium',
  selo: 'text-apoio font-medium',
};

/**
 * O medidor do navegador: `measureText` de um canvas 2d, com a fonte computada de um elemento de amostra de cada estilo (lida uma vez). Dá 1 px de folga por texto, para o arredondamento do navegador
 * nunca quebrar uma linha que a conta mandou caber. Sem canvas (o jsdom, ou um navegador sem ele), devolve a estimativa.
 */
export function medidorDoNavegador(): Medidor {
  if (typeof document === 'undefined' || /jsdom/i.test(navigator.userAgent)) return medidorEstimado;
  let ctx: (CanvasRenderingContext2D & { letterSpacing?: string }) | null = null;
  try {
    ctx = document.createElement('canvas').getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) return medidorEstimado;
  const canvas = ctx;
  const lidas = new Map<EstiloDoTexto, { fonte: string; espacamento: string }>();
  const ler = (estilo: EstiloDoTexto) => {
    let l = lidas.get(estilo);
    if (!l) {
      const amostra = document.createElement('span');
      amostra.className = AMOSTRAS[estilo];
      amostra.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
      amostra.textContent = 'A';
      document.body.append(amostra);
      const css = getComputedStyle(amostra);
      l = { fonte: `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`, espacamento: css.letterSpacing === 'normal' ? '0px' : css.letterSpacing };
      amostra.remove();
      lidas.set(estilo, l);
    }
    return l;
  };
  return (texto, estilo) => {
    if (!texto) return 0;
    const l = ler(estilo);
    canvas.font = l.fonte;
    if ('letterSpacing' in canvas) canvas.letterSpacing = l.espacamento;
    return Math.ceil(canvas.measureText(texto).width) + 1;
  };
}
