// O fogo da carta da enquete (6.122): porte fiel de `fogo()` e `tintas()` do mockup (docs/telas/refatoracao/enquete/enquete.js). Uma chama leve e baixa corre por toda a volta da carta (atrás dela,
// só a ponta aparece; dentro, rente à borda) e algumas brasas sobem no meio. Desenha num canvas, com as cores do mockup.
import { pedeMenosMovimento } from '@/lib/transicao-login/regra';

/** A folga em volta da carta onde as pontas das chamas aparecem. */
const M = 26;

export type Tintas = { q: HTMLCanvasElement; l: HTMLCanvasElement; v: HTMLCanvasElement };
let tintasProntas: Tintas | null = null;

/** As três "tintas" da chama, desenhadas uma vez: o padrão do fogo da enquete e dos módulos em evidência (6.183). */
export function tintas(): Tintas {
  if (tintasProntas) return tintasProntas;
  const faz = (pontos: [number, string][]) => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [p, cor] of pontos) gr.addColorStop(p, cor);
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return c;
  };
  tintasProntas = {
    q: faz([[0, 'rgba(255,246,205,1)'], [0.4, 'rgba(255,196,70,.7)'], [1, 'rgba(255,150,30,0)']]),
    l: faz([[0, 'rgba(255,168,48,1)'], [0.45, 'rgba(255,96,22,.6)'], [1, 'rgba(230,60,10,0)']]),
    v: faz([[0, 'rgba(226,58,24,.9)'], [0.5, 'rgba(140,26,10,.45)'], [1, 'rgba(90,10,5,0)']]),
  };
  return tintasProntas;
}

/** Uma chama (`c`) ou uma brasa (`b`): lugar, velocidade, raio, quanto dura, quanto já viveu e a fase do balanço. */
type Particula = { tp: 'c' | 'b'; x: number; y: number; vx: number; vy: number; r: number; vida: number; i: number; f: number };

/**
 * Acende o fogo na carta e devolve a função que o apaga de uma vez (sem animação). Com menos movimento, ou sem canvas, não acende.
 * 6.183: `opcoes.tintas` troca as cores da chama (o padrão são as de hoje); `opcoes.topo` acende só o alto da coluna, com essa altura, e sem o canvas de dentro (`dentro` nulo): a chama corre pelo alto e
 * pelas duas laterais, e não pela base, como o `topo` do mockup.
 */
export function iniciarFogo(carta: HTMLElement, fora: HTMLCanvasElement, dentro: HTMLCanvasElement | null, opcoes: { tintas?: Tintas; topo?: number } = {}): () => void {
  const gFora = fora.getContext('2d');
  const gDentro = dentro ? dentro.getContext('2d') : null;
  if (pedeMenosMovimento() || !gFora || (dentro && !gDentro)) return () => {};
  const T = opcoes.tintas ?? tintas();
  const topo = opcoes.topo;
  const r = Math.random;
  let particulas: Particula[] = [];
  let ult = performance.now();
  let raf = 0;
  function passo(agora: number) {
    raf = requestAnimationFrame(passo);
    const dt = Math.min(0.05, (agora - ult) / 1000 || 0.016);
    ult = agora;
    // fora da tela, não desenha
    const caixa = carta.getBoundingClientRect();
    if (caixa.bottom < -80 || caixa.top > window.innerHeight + 80) return;
    const w = carta.clientWidth;
    const h = topo ?? carta.clientHeight;
    const k = Math.max(0.7, Math.min(1.1, w / 300));
    // no alto da coluna a volta é o alto e as duas laterais (60% da altura de cada), sem a base
    const volta = topo ? w + 2 * h * 0.6 : 2 * (w + h);
    if (fora.width !== w + 2 * M || fora.height !== h + 2 * M) {
      fora.width = w + 2 * M;
      fora.height = h + 2 * M;
      Object.assign(fora.style, { left: `${-M}px`, top: `${-M}px`, width: `${w + 2 * M}px`, height: `${h + 2 * M}px` });
    }
    if (dentro && (dentro.width !== w || dentro.height !== h)) {
      dentro.width = w;
      dentro.height = h;
    }
    // nascem as chamas, em toda a volta (a altura muda ao longo da borda e com o tempo)
    for (let n = Math.floor(volta * 0.4 * dt + r()); n > 0; n--) {
      const d = r() * volta;
      let x: number;
      let y: number;
      let nx = 0;
      let ny = 0;
      if (topo) {
        if (d < w) { x = d; y = 0; ny = -1; }
        else if (d < w + h * 0.6) { x = 0; y = d - w; nx = -1; }
        else { x = w; y = d - w - h * 0.6; nx = 1; }
      } else if (d < w) { x = d; y = 0; ny = -1; }
      else if (d < w + h) { x = w; y = d - w; nx = 1; }
      else if (d < 2 * w + h) { x = d - w - h; y = h; ny = 1; }
      else { x = 0; y = d - 2 * w - h; nx = -1; }
      const lingua = 0.5 + 0.5 * Math.sin(d * 0.06 + agora / 300) * Math.sin(d * 0.021 - agora / 520 + 1.3);
      particulas.push({ tp: 'c', x: x - nx * 2, y: y - ny * 2, vx: nx * (3 + r() * 9), vy: ny * (3 + r() * 9) - (10 + 26 * lingua) * k, r: (5 + r() * 5) * k, vida: 0.3 + 0.35 * lingua + r() * 0.15, i: 0, f: r() * 6 });
    }
    // nascem poucas brasas, no meio da carta
    if (dentro && r() < 4.5 * dt) particulas.push({ tp: 'b', x: w * (0.08 + r() * 0.84), y: h * (0.45 + r() * 0.5), vx: -8 + r() * 16, vy: -(22 + r() * 40), r: 1.1 + r() * 1.3, vida: 1.6 + r() * 1.8, i: 0, f: r() * 6 });
    particulas = particulas.filter((q) => {
      q.i += dt;
      if (q.i >= q.vida) return false;
      q.x += (q.vx + Math.sin(q.i * 7 + q.f) * (q.tp === 'b' ? 14 : 6)) * dt;
      q.y += q.vy * dt;
      return true;
    });
    // pintam: as chamas atrás da carta (só a ponta aparece em volta dela) e dentro, rente à borda; as brasas, só dentro
    for (const [g, o, tela, interna] of [[gFora!, M, fora, false], ...(dentro && gDentro ? ([[gDentro, 0, dentro, true]] as const) : [])] as const) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, tela.width, tela.height);
      g.setTransform(1, 0, 0, 1, o, o);
      g.globalCompositeOperation = 'lighter';
      for (const q of particulas) {
        const f = q.i / q.vida;
        if (q.tp === 'c') {
          const rr = q.r * (1 - f * 0.6);
          g.globalAlpha = Math.pow(1 - f, 1.2) * (interna ? 0.2 : 0.32);
          g.drawImage(f < 0.2 ? T.q : f < 0.55 ? T.l : T.v, q.x - rr, q.y - rr * 1.5, rr * 2, rr * 3);
        } else if (interna) {
          g.globalAlpha = Math.sin(Math.PI * Math.min(1, f * 1.15)) * (0.75 + 0.25 * Math.sin(q.i * 18 + q.f));
          g.drawImage(T.q, q.x - q.r * 2, q.y - q.r * 2, q.r * 4, q.r * 4);
        }
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
  }
  raf = requestAnimationFrame(passo);
  return () => cancelAnimationFrame(raf);
}
