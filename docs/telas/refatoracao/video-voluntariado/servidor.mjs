// Serve o site de verdade (o build da `main`), com respostas fictícias no lugar da API, e a cena do vídeo no mesmo endereço.
// Nada aqui toca banco nem dado real: nomes, matrículas e serviços são inventados.
// Uso: node servidor.mjs <pasta dist do site> [porta=5199]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const [, , dist, porta = 5199] = process.argv;
const aqui = dirname(fileURLToPath(import.meta.url));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json' };

const UNIDADE = { id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null };
const EU = {
  usuario: { id: 'u1', nome: 'SD FONSECA', email: 'fonseca@exemplo.test' }, militar: { matricula: '102744-8', postoGrad: 'SD', nomeGuerra: 'FONSECA' },
  papeis: [], unidades: [UNIDADE], unidadesSoConsulta: [], lotacao: UNIDADE, trocarSenha: false, nivelSoEmUnidadeExtinta: false, lembreteVoluntariado: null, assuntos: [], somEVibracao: false, tema: 'claro',
};
const BLOCOS = [['00:00', '08:00'], ['08:00', '16:00'], ['16:00', '20:00'], ['20:00', '24:00']].map(([inicio, fim]) => ({ inicio, fim }));
const f = (data, inicio, fim) => ({ data, inicio, fim });
const PJES = { servico: 'PJES', cor: '#6E56A8', rotulo: 'PJES 16h–00h', consideraVoluntariado: true };
const PRONTO = { servico: 'Pronto', cor: '#2F8F5B', consideraVoluntariado: false };
const MARCAS = {
  '2026-12': [f('2026-12-04', '08:00', '20:00'), f('2026-12-10', '00:00', '16:00'), f('2026-12-15', '08:00', '20:00'), f('2026-12-16', '00:00', '16:00'), f('2026-12-20', '08:00', '24:00'), f('2026-12-23', '08:00', '16:00'), f('2026-12-28', '00:00', '24:00')],
  '2027-01': [f('2027-01-05', '08:00', '24:00'), f('2027-01-09', '00:00', '24:00')],
};
const SERVICOS = {
  '2026-12': [5, 9, 13, 21, 25, 29].flatMap((d) => { const dd = (n) => `2026-12-${String(n).padStart(2, '0')}`; return [{ data: dd(d), inicio: '08:00', fim: '24:00', rotulo: 'Pronto 08h–08h', ...PRONTO }, { data: dd(d + 1), inicio: '00:00', fim: '08:00', rotulo: 'Pronto até 08h', ...PRONTO }]; }).concat([{ data: '2026-12-20', inicio: '16:00', fim: '24:00', ...PJES }]),
};
const JANELA = { '2026-12': { de: '2026-12-17', ate: '2026-12-31' }, '2027-01': { de: '2027-01-01', ate: '2027-01-31' } };
const meu = (mes) => ({
  militarId: 'm-eu', mes, faixas: MARCAS[mes] ?? [], doMesAnterior: [], blocos: BLOCOS, folgas: ['2026-12-18'], servicos: SERVICOS[mes] ?? [], editavel: JANELA[mes] ?? null, podeEditar: true, motivoDaEdicao: null,
  militar: { posto: 'Sd', nomeGuerra: 'FONSECA', matricula: '102744-8', lotacao: '1ª SB / 2º GB' }, podeMarcar: !!JANELA[mes], motivo: JANELA[mes] ? null : 'Este mês não se marca.', voluntarioPjes: true, lotacao: '1ª SB / 2º GB',
});
const API = {
  'GET /api/eu': EU,
  'GET /api/eu/acessos': { acessos: {} },
  'GET /api/saude': { ok: true },
  'GET /api/inicio/modulos': { evidencias: [{ id: 'ev1', modulo: 'meu-voluntariado', ate: '2026-12-31' }], imagens: [] },
  'GET /api/unidades/u-1sb/rodape': { sigla: '1ª SB', nome: '1ª Seção de Bombeiros', endereco: null, daUnidade: null },
};
createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); const c = decodeURIComponent(u.pathname);
  const json = (s, b) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
  if (c.startsWith('/api/')) {
    const k = `${req.method} ${c}`; const m = c.match(/^\/api\/eu\/voluntariado\/(\d{4}-\d{2})$/);
    if (k in API) return json(200, API[k]);
    if (m && req.method === 'GET') return json(200, meu(m[1]));
    if (m && req.method === 'PATCH') {
      let b = ''; for await (const x of req) b += x;
      const { dias } = JSON.parse(b), d = meu(m[1]); const fora = new Set(dias.map((x) => x.data));
      return json(200, { ...d, faixas: [...d.faixas.filter((x) => !fora.has(x.data)), ...dias.flatMap((x) => x.faixas.map((y) => ({ data: x.data, ...y })))].sort((a, b2) => a.data.localeCompare(b2.data)) });
    }
    if (req.method !== 'GET') return json(200, {});
    console.log('sem resposta:', k); return json(404, { erro: 'sem resposta no cenário' });
  }
  const arq = c.startsWith('/video/') ? join(aqui, normalize(c.slice(7))) : join(dist, normalize(c));
  try { if (c === '/') throw 0; const b = await readFile(arq); res.writeHead(200, { 'Content-Type': TIPOS[extname(arq)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(b); }
  catch { if (c.startsWith('/video/')) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': TIPOS['.html'], 'Cache-Control': 'no-store' }); res.end(await readFile(join(dist, 'index.html'))); }
}).listen(Number(porta), '127.0.0.1', () => console.log('pronto em http://127.0.0.1:' + porta));
