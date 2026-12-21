// Trilha do vídeo 2.6, gerada no computador (sem direitos autorais): um colchão suave de acordes e um arpejo leve, que mudam a cada 8 compassos
// para não cansar em seis minutos; um toque macio a cada toque na tela e um sininho de duas notas a cada capítulo.
// Uso: node musica.mjs <toques.json> <saida.wav>
import { readFile, writeFile } from 'node:fs/promises';

const [, , arqToques, saida] = process.argv;
const { toques, duracao, capitulos = [] } = JSON.parse(await readFile(arqToques, 'utf8'));
const SR = 44100, N = Math.round(duracao * SR);
const L = new Float32Array(N), R = new Float32Array(N);
const BPM = 92, BATIDA = 60 / BPM, COMPASSO = BATIDA * 4;
const f = (n) => 440 * Math.pow(2, (n - 69) / 12);                 // nota MIDI → Hz
// três voltas de quatro acordes (dois compassos cada), que se revezam a cada 8 compassos
const VOLTAS = [
  { ac: [[48, 52, 55, 59], [45, 48, 52, 55], [41, 45, 48, 52], [43, 47, 50, 52]], bx: [36, 33, 29, 31], arp: [0, 2, 1, 3, 2, 1, 3, 2] },   // Cmaj7, Am7, Fmaj7, G6
  { ac: [[45, 48, 52, 55], [41, 45, 48, 52], [48, 52, 55, 59], [43, 47, 50, 55]], bx: [33, 29, 36, 31], arp: [0, 1, 2, 3, 2, 1, 2, 3] },   // Am7, Fmaj7, Cmaj7, G
  { ac: [[41, 45, 48, 52], [43, 47, 50, 52], [45, 48, 52, 55], [48, 52, 55, 59]], bx: [29, 31, 33, 36], arp: [3, 2, 1, 0, 1, 2, 3, 1] },   // Fmaj7, G6, Am7, Cmaj7
];

function tom(inicio, dur, hz, amp, { ataque = .02, solta = .1, harm = [1], pan = 0, decai = 0 } = {}) {
  const i0 = Math.round(inicio * SR), n = Math.round((dur + solta) * SR);
  for (let k = 0; k < n; k++) {
    const i = i0 + k; if (i < 0 || i >= N) continue;
    const t = k / SR;
    let env = Math.min(1, t / ataque) * (t > dur ? Math.max(0, 1 - (t - dur) / solta) : 1);
    if (decai) env *= Math.exp(-t * decai);
    let s = 0; for (let h = 0; h < harm.length; h++) s += Math.sin(2 * Math.PI * hz * (h + 1) * t) * harm[h];
    s *= env * amp;
    L[i] += s * (1 - Math.max(0, pan)); R[i] += s * (1 + Math.min(0, pan));
  }
}
const compassos = Math.ceil(duracao / COMPASSO);
for (let c = 0; c < compassos; c++) {
  const sec = Math.floor(c / 8), volta = VOLTAS[sec % 3], ACORDES = volta.ac, BAIXOS = volta.bx, leve = sec % 4 === 3 ? .45 : 1;
  const ac = Math.floor(c / 2) % 4, ini = c * COMPASSO;
  if (c % 2 === 0) {                                    // o colchão: um acorde a cada dois compassos, com atraque e solta longos
    ACORDES[ac].forEach((m, j) => {
      [-1.6, 1.6].forEach((cents, q) => tom(ini, COMPASSO * 2 - .4, f(m) * Math.pow(2, cents / 1200), .05, { ataque: 1.1, solta: 1.3, harm: [1, .28, .08], pan: q ? .35 : -.35 }));
    });
    tom(ini, COMPASSO * 2 - .3, f(BAIXOS[ac]), .13, { ataque: .35, solta: .9, harm: [1, .22] });
  }
  for (let e = 0; e < 8; e++) {                         // o arpejo: colcheias leves
    const acorde = ACORDES[ac], m = acorde[volta.arp[e]] + 12;
    const t = ini + e * BATIDA / 2;
    tom(t, .05, f(m), .075 * leve, { ataque: .004, solta: .5, harm: [1, .18], decai: 5.5, pan: e % 2 ? .4 : -.4 });
    tom(t + BATIDA * .75, .05, f(m), .03 * leve, { ataque: .004, solta: .5, harm: [1, .18], decai: 5.5, pan: e % 2 ? -.5 : .5 });   // o eco
  }
}
for (const t of toques) {                              // o toque macio
  tom(t, .02, 1250, .16, { ataque: .002, solta: .09, harm: [1, .25], decai: 28 });
  tom(t, .02, 310, .2, { ataque: .002, solta: .12, harm: [1], decai: 24 });
}
for (const [tc] of capitulos) [[tc + .1, 76], [tc + .3, 83]].forEach(([t, m]) => tom(t, .02, f(m), .1, { ataque: .003, solta: 1.1, harm: [1, .4, .12], decai: 3.2, pan: .2 }));   // o sininho de cada capítulo

// o acabamento: filtro suave contra o chiado, volume geral e os 16 bits
let pico = 0; for (let i = 0; i < N; i++) pico = Math.max(pico, Math.abs(L[i]), Math.abs(R[i]));
const ganho = .62 / (pico || 1);
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
let lp = [0, 0];
for (let i = 0; i < N; i++) {
  lp[0] += (L[i] - lp[0]) * .55; lp[1] += (R[i] - lp[1]) * .55;
  buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(lp[0] * ganho * 32767))), 44 + i * 4);
  buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(lp[1] * ganho * 32767))), 46 + i * 4);
}
await writeFile(saida, buf);
console.log('trilha gerada:', saida, duracao + ' s');
