// Grava os quadros do vídeo (1080×1920, 30 por segundo) num Edge sem janela. Dentro do celular roda o site de verdade, com respostas fictícias.
//   1) o site: `pnpm --filter web build`, e `node servidor.mjs <pasta dist>` (porta 5199)
//   2) msedge --headless=new --remote-debugging-port=9333 --user-data-dir=<pasta> about:blank
//   3) node render.mjs <pasta-dos-quadros> [--so 5,12.5,30] [--busca "?cinza=b"]     (--so grava só esses instantes, para conferir)
//   4) node musica.mjs <pasta acima dos quadros>/toques.json musica.wav, e o ffmpeg do fim deste arquivo
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pasta = process.argv[2]; const porta = 9333;
const opcao = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
if (!pasta) { console.error('Uso: node render.mjs <pasta-dos-quadros> [porta]'); process.exit(1); }
const FPS = 30;

let host = '[::1]';
try { await fetch(`http://${host}:${porta}/json/version`); } catch { host = '127.0.0.1'; }
const alvos = await (await fetch(`http://${host}:${porta}/json`)).json();
let alvo = alvos.find((t) => t.type === 'page' && !/^(edge|chrome)/.test(t.url));
if (!alvo) alvo = await (await fetch(`http://${host}:${porta}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = erro; });
let id = 0; const pend = new Map(); const erros = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { const { ok, erro } = pend.get(m.id); pend.delete(m.id); m.error ? erro(new Error(JSON.stringify(m.error))) : ok(m.result); }
  else if (m.method === 'Runtime.exceptionThrown') erros.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
};
const cmd = (method, params = {}) => new Promise((ok, erro) => { const i = ++id; pend.set(i, { ok, erro }); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (e) => { const r = await cmd('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

await cmd('Runtime.enable'); await cmd('Page.enable'); await cmd('Network.enable');
await cmd('Network.setCacheDisabled', { cacheDisabled: true });
await cmd('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false });
const aqui = dirname(fileURLToPath(import.meta.url));
await cmd('Page.addScriptToEvaluateOnNewDocument', { source: await readFile(join(aqui, 'relogio.js'), 'utf8') });
await cmd('Page.navigate', { url: 'http://127.0.0.1:5199/video/cena.html' + (opcao('--busca') || '') });
await pausa(2000);
await js('window.prepara().then(() => 1)');
const dur = await js('window.DURACAO');
const toques = await js('window.TOQUES');
await mkdir(pasta, { recursive: true });
await writeFile(join(pasta, '..', 'toques.json'), JSON.stringify({ toques, duracao: dur }));
const n = Math.round(dur * FPS);
const t0 = Date.now();
const so = opcao('--so')?.split(',').map((x) => Math.round(Number(x) * FPS));
for (let i = 0; i < n; i++) {
  if (so && i > Math.max(...so)) break;
  await js(`window.quadro(${(i / FPS).toFixed(4)})`);
  if (so && !so.includes(i)) continue;
  const d = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
  await writeFile(join(pasta, String(i).padStart(5, '0') + '.jpg'), Buffer.from(d.data, 'base64'));
  if (i % 60 === 0) console.log(`quadro ${i}/${n}  ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
console.log('pronto', n, 'quadros; erros', JSON.stringify(erros));
ws.close(); setTimeout(() => process.exit(0), 200);

// 4) a montagem (ffmpeg 9):
//   ffmpeg -framerate 30 -i <quadros>/%05d.jpg -i musica.wav -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -profile:v high -c:a aac -b:a 160k -movflags +faststart -shortest saida.mp4
