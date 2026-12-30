// Trilha do vídeo "Permuta pedida pelo próprio militar", a mesma do vídeo "Afastamentos do militar": gerada no computador (sem direitos autorais). Mais enérgica que a dos vídeos anteriores (pedido do usuário, 24/12/2026):
// 112 batidas por minuto, bumbo nos quatro tempos, palma no 2 e no 4, chimbal, baixo em colcheias e um arpejo em semicolcheias. A cada 8 compassos muda a volta de acordes;
// de quatro em quatro voltas a bateria sai por quatro compassos, para respirar. Um clique macio a cada clique na tela e um sininho de duas notas a cada capítulo.
// Uso: node musica.mjs <toques.json> <saida.wav>
import { readFile, writeFile } from 'node:fs/promises';

const [, , arqToques, saida] = process.argv;
const { toques, duracao, capitulos = [] } = JSON.parse(await readFile(arqToques, 'utf8'));
const SR = 44100, N = Math.round(duracao * SR);
const L = new Float32Array(N), R = new Float32Array(N);
const BPM = 112, BATIDA = 60 / BPM, COMPASSO = BATIDA * 4, SEMI = BATIDA / 4;
const f = (n) => 440 * Math.pow(2, (n - 69) / 12);                 // nota MIDI → Hz
// três voltas de quatro acordes (um compasso cada)
const VOLTAS = [
  { ac: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 64]], bx: [33, 29, 36, 31] },   // Am7, Fmaj7, Cmaj7, G6
  { ac: [[53, 57, 60, 64], [55, 59, 62, 64], [57, 60, 64, 67], [52, 55, 59, 62]], bx: [29, 31, 33, 28] },   // Fmaj7, G6, Am7, Em7
  { ac: [[48, 52, 55, 59], [55, 59, 62, 64], [57, 60, 64, 67], [53, 57, 60, 64]], bx: [36, 31, 33, 29] },   // Cmaj7, G6, Am7, Fmaj7
];
const ARPEJOS = [[0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 1, 2], [0, 2, 1, 3, 0, 2, 1, 3, 2, 3, 1, 2, 0, 2, 3, 1], [3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 2]];
const BAIXO = [0, 0, 12, 0, 0, 12, 0, 7];                           // colcheias: a tônica, a oitava e a quinta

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
// o bumbo: um seno que desce de tom depressa
function bumbo(inicio, amp) {
  const i0 = Math.round(inicio * SR), n = Math.round(.3 * SR); let fase = 0;
  for (let k = 0; k < n; k++) {
    const i = i0 + k; if (i < 0 || i >= N) continue;
    const t = k / SR; fase += 2 * Math.PI * (46 + 95 * Math.exp(-t * 36)) / SR;
    const s = Math.sin(fase) * Math.exp(-t * 10) * Math.min(1, t / .002) * amp;
    L[i] += s; R[i] += s;
  }
}
// o ruído (chimbal e palma): sempre o mesmo, para a trilha sair igual a cada vez
let semente = 12345; const acaso = () => { semente = (semente * 1103515245 + 12345) & 0x7fffffff; return semente / 0x3fffffff - 1; };
function ruido(inicio, dur, amp, decai, agudo, pan = 0) {
  const i0 = Math.round(inicio * SR), n = Math.round(dur * SR); let ant = 0, grave = 0;
  for (let k = 0; k < n; k++) {
    const i = i0 + k; if (i < 0 || i >= N) continue;
    const t = k / SR, x = acaso(); let s;
    if (agudo) { s = x - ant; ant = x; } else { grave += (x - grave) * .35; s = grave * 1.6; }
    s *= Math.exp(-t * decai) * Math.min(1, t / .001) * amp;
    L[i] += s * (1 - Math.max(0, pan)); R[i] += s * (1 + Math.min(0, pan));
  }
}

const compassos = Math.ceil(duracao / COMPASSO), fim = duracao - 3.2;
for (let c = 0; c < compassos; c++) {
  const sec = Math.floor(c / 8), volta = VOLTAS[sec % 3], arp = ARPEJOS[sec % 3], ac = c % 4, acorde = volta.ac[ac], ini = c * COMPASSO;
  // a bateria entra no terceiro compasso, sai por quatro compassos a cada quatro voltas e para um pouco antes do fim
  const respiro = sec % 4 === 3 && c % 8 < 4, comBateria = c >= 2 && !respiro && ini < fim, cheio = c >= 4 && !respiro;
  acorde.forEach((m) => [-1.5, 1.5].forEach((cents, q) => tom(ini, COMPASSO - .15, f(m) * Math.pow(2, cents / 1200), .034, { ataque: .25, solta: .5, harm: [1, .3, .1], pan: q ? .4 : -.4 })));   // o colchão
  for (let e = 0; e < 16; e++) {                                   // o arpejo em semicolcheias, com a primeira de cada tempo mais forte
    const t = ini + e * SEMI, m = acorde[arp[e]] + 12;
    tom(t, .04, f(m), (e % 4 === 0 ? .075 : .05) * (respiro ? 1.15 : 1), { ataque: .003, solta: .32, harm: [1, .32, .1], decai: 9, pan: e % 2 ? .35 : -.35 });
  }
  for (let e = 0; e < 8; e++) {                                    // o baixo em colcheias
    if (!cheio && e % 2) continue;
    tom(ini + e * BATIDA / 2, BATIDA / 2 - .06, f(volta.bx[ac] + BAIXO[e]), .15, { ataque: .006, solta: .05, harm: [1, .45, .15], decai: 3.5 });
  }
  if (!comBateria) continue;
  for (let b = 0; b < 4; b++) {
    bumbo(ini + b * BATIDA, .42);
    if (b % 2) { ruido(ini + b * BATIDA, .16, .1, 26, false); ruido(ini + b * BATIDA + .012, .12, .06, 34, true, .2); }   // a palma no 2 e no 4
    ruido(ini + b * BATIDA + BATIDA / 2, .07, .06, 60, true, -.25);                                                        // o chimbal no contratempo
    if (c % 2) { ruido(ini + b * BATIDA + SEMI, .04, .025, 90, true, .3); ruido(ini + b * BATIDA + 3 * SEMI, .04, .03, 90, true, .3); }
  }
  if (c % 8 === 7) for (let e = 0; e < 4; e++) ruido(ini + 3 * BATIDA + e * SEMI, .08, .05 + e * .015, 40, false);          // a virada no fim de cada volta
}
for (const t of toques) {                              // o clique macio
  tom(t, .02, 1250, .16, { ataque: .002, solta: .09, harm: [1, .25], decai: 28 });
  tom(t, .02, 310, .2, { ataque: .002, solta: .12, harm: [1], decai: 24 });
}
for (const [tc] of capitulos) [[tc + .1, 81], [tc + .3, 88]].forEach(([t, m]) => tom(t, .02, f(m), .11, { ataque: .003, solta: 1.1, harm: [1, .4, .12], decai: 3.2, pan: .2 }));   // o sininho de cada capítulo

// o acabamento: o volume geral, a saída aos poucos no fim e os 16 bits
let pico = 0; for (let i = 0; i < N; i++) pico = Math.max(pico, Math.abs(L[i]), Math.abs(R[i]));
const ganho = .7 / (pico || 1);
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
const lp = [0, 0];
for (let i = 0; i < N; i++) {
  const t = i / SR, some = Math.min(1, t / .4) * Math.min(1, Math.max(0, (duracao - t) / 2.6));
  lp[0] += (L[i] - lp[0]) * .7; lp[1] += (R[i] - lp[1]) * .7;
  buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(lp[0] * ganho * some * 32767))), 44 + i * 4);
  buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(lp[1] * ganho * some * 32767))), 46 + i * 4);
}
await writeFile(saida, buf);
console.log('trilha gerada:', saida, duracao + ' s; pico', pico.toFixed(2));
