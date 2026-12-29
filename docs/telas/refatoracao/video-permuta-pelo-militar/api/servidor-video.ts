// Servidor do vídeo "Permuta pedida pelo próprio militar": a API de verdade, com um banco PGlite em memória e só dados inventados (os serviços da carga de exemplo do projeto e o cenário de api/semente-permuta-pelo-militar.ts).
// A cada subida o banco nasce de novo, igual: a gravação mexe nos dados (pede, aceita, recusa, cancela, publica e retira) e recomeça sempre do mesmo ponto.
// Uso (na pasta apps/api): SEMENTE=./semente-permuta-pelo-militar.ts ORIGEM=http://127.0.0.1:5299 PORTA=8887 ./node_modules/.bin/tsx .dados/servidor-video.ts
import { serve } from '@hono/node-server';
import { criarApp } from '../src/app.ts';
import { criarAuth } from '../src/auth.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { migrar } from '../src/banco/migrar.ts';
import { cargaExemplo } from '../src/carga/exemplo.ts';
import { criarAdmin } from '../src/usuarios/criar-admin.ts';
const { semear } = await import(process.env.SEMENTE ?? './semente-permuta-pelo-militar.ts');

// o endereço do site que fala com esta API; outra gravação ao mesmo tempo usa outras portas (ORIGEM e PORTA)
// O relógio da API é o do vídeo: segunda-feira, 04/01/2027, 9 h de Recife (o mesmo dia do relógio do site, em relogio.js). A Minha escala abre no mês de hoje,
// e os serviços do exemplo são de janeiro: com o relógio do computador (dezembro), a tela abriria vazia. O tempo anda normalmente a partir daí.
{
  const D0 = Date, desloca = new D0(process.env.DIA_DO_VIDEO ?? '2027-01-04T09:00:00-03:00').getTime() - D0.now();
  class DoVideo extends D0 {
    constructor(...a: unknown[]) { if (a.length) super(...(a as [number])); else super(D0.now() + desloca); }
    static override now() { return D0.now() + desloca; }
  }
  (globalThis as { Date: DateConstructor }).Date = DoVideo as unknown as DateConstructor;
}

const ORIGEM = process.env.ORIGEM ?? 'http://127.0.0.1:5299';
const SEGREDO = 'segredo-local-do-video-nao-usar-fora-daqui-123';
export const EMAIL = 'fonseca@exemplo.test';
export const SENHA = 'senha-do-video-123';

const t0 = Date.now();
const banco = await bancoPglite();
await migrar(banco);
await cargaExemplo(banco, undefined, '2026-01-01');
const { usuarioId } = await criarAdmin(banco, { matricula: '100101-1', postoSigla: '2º SGT', nomeGuerra: 'FONSECA', email: EMAIL, senha: SENHA, hoje: '2026-01-01', lotacao: '1ª SB' });
const auth = criarAuth({ banco, segredo: SEGREDO, urlBase: ORIGEM });
const app = criarApp({ banco, auth, segredo: SEGREDO, limiteDeBuscas: Infinity });

// o cookie de quem grava, para semear pela própria API
const entrar = await app.request(`${ORIGEM}/api/auth/sign-in/email`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGEM }, body: JSON.stringify({ email: EMAIL, password: SENHA }) });
const cookie = entrar.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
const pedir = async (metodo: string, caminho: string, corpo?: unknown) => {
  const r = await app.request(`${ORIGEM}${caminho}`, { method: metodo, headers: { Cookie: cookie, Origin: ORIGEM, ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
  const texto = await r.text();
  let json: unknown = null;
  try { json = JSON.parse(texto); } catch { /* sem corpo */ }
  if (r.status >= 400) throw new Error(`${metodo} ${caminho}: ${r.status} ${texto.slice(0, 300)}`);
  return json as any;
};

// para o cenário agir como outro militar (o pedido que já espera o colega): entra com a conta dele e devolve o `pedir` dela
const pedirComo = async (email: string) => {
  const r = await app.request(`${ORIGEM}/api/auth/sign-in/email`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGEM }, body: JSON.stringify({ email, password: SENHA }) });
  if (r.status >= 400) throw new Error(`a conta ${email} não entrou: ${r.status}`);
  const dele = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  return async (metodo: string, caminho: string, corpo?: unknown) => {
    const x = await app.request(`${ORIGEM}${caminho}`, { method: metodo, headers: { Cookie: dele, Origin: ORIGEM, ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
    const texto = await x.text();
    if (x.status >= 400) throw new Error(`${metodo} ${caminho} (${email}): ${x.status} ${texto.slice(0, 300)}`);
    try { return JSON.parse(texto) as any; } catch { return null; }
  };
};

await semear({ banco, pedir, usuarioId, pedirComo });
const porta = Number(process.env.PORTA ?? 8887);
serve({ fetch: app.fetch, port: porta, hostname: '127.0.0.1' }, () => console.log(`API do vídeo pronta em http://127.0.0.1:${porta} (${((Date.now() - t0) / 1000).toFixed(1)} s)`));
