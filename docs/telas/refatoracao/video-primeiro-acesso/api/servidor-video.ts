// Servidor do vídeo "Primeiro acesso": a API de verdade, com um banco PGlite em memória e só dados inventados (a carga de exemplo do projeto e o cenário de janeiro de 2027).
// O relógio do servidor fica no dia do cenário (RELOGIO=aaaa-mm-dd, às 9 h): o "hoje" da API e o now() do banco passam a ser esse dia, e a Grade mostra janeiro como o mês corrente.
// A cada subida o banco nasce de novo, igual: a gravação mexe nos dados (escala, remove, troca e faz o lote) e recomeça sempre do mesmo ponto.
// Uso (na pasta apps/api): ./node_modules/.bin/tsx .dados/servidor-video.ts
import './relogio-do-servidor.ts';   // antes de tudo: os outros módulos e o PGlite leem a hora por Date
import { serve } from '@hono/node-server';
import { criarApp } from '../src/app.ts';
import { criarAuth } from '../src/auth.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { migrar } from '../src/banco/migrar.ts';
import { cargaExemplo } from '../src/carga/exemplo.ts';
import { criarAdmin } from '../src/usuarios/criar-admin.ts';
const { semear } = await import(process.env.SEMENTE ?? './semente-primeiro-acesso.ts');

// o endereço do site que fala com esta API; outra gravação ao mesmo tempo usa outras portas (ORIGEM e PORTA)
const ORIGEM = process.env.ORIGEM ?? 'http://127.0.0.1:5199';
const SEGREDO = 'segredo-local-do-video-nao-usar-fora-daqui-123';
export const EMAIL = 'fonseca@exemplo.test';
export const SENHA = 'senha-do-video-123';

const t0 = Date.now();
const banco = await bancoPglite();
await migrar(banco);
await cargaExemplo(banco, undefined, '2026-01-01');
const { usuarioId } = await criarAdmin(banco, { matricula: '100101-1', postoSigla: '2º SGT', nomeGuerra: 'FONSECA', email: EMAIL, senha: SENHA, hoje: '2026-01-01', lotacao: '1ª SB' });
const auth = criarAuth({ banco, segredo: SEGREDO, urlBase: ORIGEM });
// Nenhum e-mail sai daqui: o "envio" só guarda a mensagem em memória, e a cena do vídeo a lê em /api/_video/email para desenhar o e-mail e digitar o código de verdade.
const caixa: { para: string; assunto: string; texto: string; html: string }[] = [];
const app = criarApp({ banco, auth, segredo: SEGREDO, limiteDeBuscas: Infinity, enviarEmail: async (m) => { caixa.push(m); } });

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

await semear({ banco, pedir, usuarioId });
const porta = Number(process.env.PORTA ?? 8787);
const atende = (req: Request, ...resto: unknown[]) => new URL(req.url).pathname === '/api/_video/email' ? Response.json(caixa.at(-1) ?? null) : (app.fetch as (...a: unknown[]) => Response | Promise<Response>)(req, ...resto);
serve({ fetch: atende, port: porta, hostname: '127.0.0.1' }, () => console.log(`API do vídeo pronta em http://127.0.0.1:${porta} (${((Date.now() - t0) / 1000).toFixed(1)} s)`));
