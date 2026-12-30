// O relógio do servidor no dia do cenário: com RELOGIO=aaaa-mm-dd, o "agora" passa a ser esse dia às 9 h e anda dali (o now() do PGlite acompanha, porque ele lê a hora por Date).
// É importado antes de tudo em servidor-video.ts. Sem RELOGIO, vale o relógio do computador.
if (process.env.RELOGIO) {
  const D0 = Date, [a, m, d] = process.env.RELOGIO.split('-').map(Number), salto = new D0(a!, m! - 1, d!, 9, 0, 0).getTime() - D0.now();
  class DoVideo extends D0 {
    constructor(...x: any[]) { if (x.length) super(...(x as [any])); else super(D0.now() + salto); }
    static now() { return D0.now() + salto; }
  }
  (globalThis as any).Date = DoVideo;
}
export {};
