// Serve o site de verdade (o build da `main`) e a cena do vídeo no mesmo endereço, e repassa /api para a API do vídeo (apps/api/.dados/servidor-video.ts, porta 8987),
// que roda com um banco em memória só de dados inventados. Uso: node servidor.mjs <pasta dist do site> [porta=5399]
import { createServer, request } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const [, , dist, porta = 5399] = process.argv;
const API = Number(process.env.API ?? 8987);   // a porta da API do vídeo
const aqui = dirname(fileURLToPath(import.meta.url));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json' };
createServer(async (req, res) => {
  const c = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (c.startsWith('/api/')) {
    const p = request({ host: '127.0.0.1', port: API, path: req.url, method: req.method, headers: { ...req.headers, host: '127.0.0.1:' + API } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    p.on('error', () => { res.writeHead(502); res.end('{"erro":"API fora do ar"}'); });
    return req.pipe(p);
  }
  const arq = c.startsWith('/video/') ? join(aqui, normalize(c.slice(7))) : join(dist, normalize(c));
  try { if (c === '/') throw 0; const b = await readFile(arq); res.writeHead(200, { 'Content-Type': TIPOS[extname(arq)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(b); }
  catch { if (c.startsWith('/video/')) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': TIPOS['.html'], 'Cache-Control': 'no-store' }); res.end(await readFile(join(dist, 'index.html'))); }
}).listen(Number(porta), '127.0.0.1', () => console.log('pronto em http://127.0.0.1:' + porta));
