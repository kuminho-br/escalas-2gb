// Grava os quadros do vídeo "Primeiro acesso" (1080×1920, em pé, 30 por segundo; a máquina é a do vídeo "Permuta pedida pelo próprio militar") num Edge sem janela. Dentro do celular roda o site de verdade, ligado à API do vídeo.
// As portas são as desta gravação (outra gravação ao mesmo tempo usa outras): o site em 5299, a API em 8887 e o Edge em 9433; ORIGEM e EDGE mudam as daqui.
//   1) a API: SEMENTE=./semente-permuta-pelo-militar.ts ORIGEM=http://127.0.0.1:5299 PORTA=8887 em apps/api/.dados/servidor-video.ts (a cada gravação, subir de novo: o banco em memória recomeça igual)
//   2) o site: `pnpm --filter web build`, e `node servidor.mjs <pasta dist> 5299 8887`
//   3) msedge --headless=new --remote-debugging-port=9433 --user-data-dir=<pasta> about:blank
//   4) node render.mjs <pasta-dos-quadros> [--so 5,12.5,30 | --cada 6 --de 100]     (grava só esses instantes, para conferir); [--desde 7200] grava só do quadro 7200 em diante
//   5) node musica.mjs <pasta acima dos quadros>/toques.json musica.wav, e o ffmpeg do fim deste arquivo
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pasta = process.argv[2]; const porta = Number(process.env.EDGE ?? 9333), BASE = process.env.ORIGEM ?? 'http://127.0.0.1:5199';
const opcao = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
if (!pasta) { console.error('Uso: node render.mjs <pasta-dos-quadros> [--so t1,t2]'); process.exit(1); }
const FPS = 30;

const host = '127.0.0.1';
for (const t of await (await fetch(`http://${host}:${porta}/json`)).json()) if (t.type === 'page') await fetch(`http://${host}:${porta}/json/close/${t.id}`).catch(() => {});
const alvo = await (await fetch(`http://${host}:${porta}/json/new?about:blank`, { method: 'PUT' })).json();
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
// a foto do quadro: com a máquina carregada o navegador às vezes recusa uma ("Unable to capture screenshot"); o quadro já está desenhado, então é só pedir de novo
const foto = async () => {
  for (let k = 0; ; k++) {
    try { return await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 92 }); }
    catch (e) { if (k >= 8) throw e; console.log('a foto falhou, tento de novo (' + (k + 1) + '):', String(e.message).slice(0, 90)); await pausa(500 * (k + 1)); }
  }
};

await cmd('Runtime.enable'); await cmd('Page.enable'); await cmd('Network.enable');
await cmd('Network.setCacheDisabled', { cacheDisabled: true });
await cmd('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false });
await mkdir(pasta, { recursive: true });
// o que o site baixar durante a gravação vai para a pasta acima dos quadros (este vídeo não baixa nada)
await cmd('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: join(pasta, '..').replace(/\//g, '\\') }).catch(() => {});
// entra com a conta da Seção de Pessoal sem passar pela tela de login (o militar entra depois, pela tela de entrar, no próprio vídeo)
const entrou = await fetch(BASE + '/api/auth/sign-in/email', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ email: 'lemos@exemplo.test', password: 'senha-do-video-123' }) });
for (const c of entrou.headers.getSetCookie().map((x) => x.split(';')[0])) { const i = c.indexOf('='); await cmd('Network.setCookie', { name: c.slice(0, i), value: decodeURIComponent(c.slice(i + 1)), url: BASE, path: '/' }); }
const aqui = dirname(fileURLToPath(import.meta.url));
await cmd('Page.addScriptToEvaluateOnNewDocument', { source: await readFile(join(aqui, 'relogio.js'), 'utf8') });
await cmd('Page.navigate', { url: BASE + '/video/cena.html' });
// a cena pode demorar a chegar (o navegador recém-aberto, a máquina carregada): espera até ela existir
for (let k = 0; k < 120 && !(await js('typeof window.prepara === "function"')); k++) await pausa(500);
await pausa(1500);
await js('window.prepara().then(() => 1)');
const dur = await js('window.DURACAO');
await writeFile(join(pasta, '..', 'toques.json'), JSON.stringify({ toques: await js('window.TOQUES'), duracao: dur, capitulos: await js('window.CAPITULOS'), passos: await js('window.PASSOS') }));
const n = Math.round(dur * FPS);
const t0 = Date.now();
// --so t1,t2: só esses instantes; --cada N: um quadro a cada N segundos (com --de A, a partir de A)
const cada = Number(opcao('--cada') ?? 0), de = Number(opcao('--de') ?? 0);
const desde = Number(opcao('--desde') ?? 0);
const so = cada ? Array.from({ length: Math.floor((dur - de) / cada) + 1 }, (_, k) => Math.round((de + k * cada) * FPS)) : opcao('--so')?.split(',').map((x) => Math.round(Number(x) * FPS));
console.log('duração', dur, 's;', n, 'quadros');
let falhas = 0;
for (let i = 0; i < n; i++) {
  if (so && i > Math.max(...so)) break;
  // na conferência, só um quadro a cada seis entre os instantes pedidos (os toques acontecem do mesmo jeito)
  if (so && !so.includes(i) && i % 6) continue;
  const f = await js(`window.quadro(${(i / FPS).toFixed(4)})`);
  if (f > falhas) { falhas = f; console.log('falha em', (i / FPS).toFixed(1), 's:', JSON.stringify(await js('window.FALHAS.slice(-1)'))); }
  if (so && !so.includes(i)) continue;
  // --desde N: os quadros antes do N são só percorridos (os cliques acontecem), sem foto: para regravar o fim de uma gravação cujos primeiros pedaços já estão montados
  if (i < desde) continue;
  const d = await foto();
  await writeFile(join(pasta, String(i).padStart(5, '0') + '.jpg'), Buffer.from(d.data, 'base64'));
  if (!so && i % 300 === 0) console.log(`quadro ${i}/${n}  ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
console.log('pronto; falhas', JSON.stringify(await js('window.FALHAS')), 'erros', JSON.stringify(erros).slice(0, 600));
ws.close(); setTimeout(() => process.exit(0), 200);

// 5) a montagem (ffmpeg 9):
//   ffmpeg -framerate 30 -i <quadros>/%05d.jpg -i musica.wav -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -profile:v high -c:a aac -b:a 160k -movflags +faststart -shortest saida.mp4
