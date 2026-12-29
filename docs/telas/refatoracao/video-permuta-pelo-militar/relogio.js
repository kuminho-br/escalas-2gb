// Posto antes de tudo em cada página (render.mjs): o relógio do site passa a ser o do vídeo. O dia é a segunda-feira 04/01/2027, parado às 9 h (o relógio da API do vídeo também é adiantado para esse dia, em api/servidor-video.ts: o dia tem de ser o mesmo nos dois), e, depois de __congela(), o tempo só anda com __passo(ms):
// as animações e as esperas do site ficam iguais em toda gravação, seja qual for a velocidade da máquina.
(() => {
  const D0 = Date, d0 = new D0(), base = new D0(2027, 0, 4, 9, 0, 0).getTime(), p0 = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window), st = window.setTimeout.bind(window), ct = window.clearTimeout.bind(window);
  const t0 = p0(); let frio = false, v = 0; const agora = () => (frio ? v : p0() - t0);
  class D extends D0 { constructor(...a) { a.length ? super(...a) : super(base + agora()); } static now() { return base + agora(); } }
  window.Date = D; performance.now = agora;
  let fila = [], n = 0; const mortos = new Set();
  window.requestAnimationFrame = (cb) => { const id = ++n; const roda = (t) => { if (!mortos.delete(id)) cb(t); }; if (frio) fila.push(roda); else raf(() => (frio ? fila.push(roda) : roda(agora()))); return id; };
  window.cancelAnimationFrame = (id) => mortos.add(id);
  let esperas = [], e = 1e9;
  window.setTimeout = (cb, ms = 0, ...a) => { if (!frio || ms < 30) return st(cb, ms, ...a); const id = ++e; esperas.push({ id, em: v + ms, cb: () => cb(...a) }); return id; };
  window.clearTimeout = (id) => { if (id > 1e9) esperas = esperas.filter((x) => x.id !== id); else ct(id); };
  window.__congela = () => { v = agora(); frio = true; };
  window.__passo = (ms) => {
    v += ms;
    for (const x of esperas.filter((y) => y.em <= v)) { esperas = esperas.filter((y) => y !== x); x.cb(); }
    const f = fila; fila = []; f.forEach((cb) => cb(v));
    for (const a of document.getAnimations()) {
      if (!a.__v) { a.__v = true; a.pause(); }
      const t = (a.currentTime || 0) + ms, fim = a.effect ? a.effect.getComputedTiming().endTime : Infinity;
      if (t >= fim) { try { a.finish(); } catch { a.cancel(); } } else a.currentTime = t;
    }
  };
})();
