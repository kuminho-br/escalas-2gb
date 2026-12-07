// Os links úteis da própria conta (6.102.3), em /api/eu/links: cada pessoa vê, cria e tira só os seus. O ícone é da galeria, são as iniciais com cor (JSON), ou um PNG (multipart), guardado na linha.
import { EnderecoDoLink, Id, LIMITE_DE_LINKS, MSG_ESCOLHA_UM_PNG, MSG_LIMITE_DE_LINKS, MSG_LINK_NAO_ENCONTRADO, MSG_PRECISA_SER_PNG, NomeDoLink, NovoLink, iniciaisDoNome, recusaDasMedidas, recusaDoPeso, type IconeDaGaleria, type LinkUtil } from 'contratos';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { conferirSessao } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { lerCorpo, recusaDoEsquema } from '../erros.ts';
import { medidasDoPng } from './png.ts';

type Conta = { Variables: { usuarioId: string } };
export type Linha = { id: string; nome: string; endereco: string; icone: 'galeria' | 'iniciais' | 'imagem'; galeria: IconeDaGaleria | null; iniciais: string | null; cor: string | null };
export type Novo = { nome: string; endereco: string; icone: Linha['icone']; galeria: string | null; iniciais: string | null; cor: string | null; imagem: Uint8Array | null };

// a imagem fica fora das listas: só a rota dela a lê
export const COLUNAS = 'id, nome, endereco, icone, galeria, iniciais, cor';
export const paraLink = (l: Linha): LinkUtil => ({
  id: l.id,
  nome: l.nome,
  endereco: l.endereco,
  icone: l.icone === 'galeria' ? { tipo: 'galeria', galeria: l.galeria! } : l.icone === 'iniciais' ? { tipo: 'iniciais', iniciais: l.iniciais!, cor: l.cor! } : { tipo: 'imagem' },
});

export const CamposDoEnvio = z.object({ nome: NomeDoLink, endereco: EnderecoDoLink });
export const recusaDaImagem = (c: Context, frase: string) => c.json({ erro: frase, campos: { imagem: frase } }, 400);

/** O link do formulário com o PNG: os campos pelo contrato e a imagem conferida de novo aqui (o que a tela deixar passar não entra). */
export async function doFormulario(c: Context): Promise<Novo | Response> {
  const form = await c.req.parseBody().catch(() => null);
  if (!form) return c.json({ erro: 'Não foi possível ler os dados enviados.' }, 400);
  const campos = CamposDoEnvio.safeParse({ nome: typeof form.nome === 'string' ? form.nome : '', endereco: typeof form.endereco === 'string' ? form.endereco : '' });
  if (!campos.success) return recusaDoEsquema(c, campos.error);
  const arquivo = form.imagem;
  if (!(arquivo instanceof File)) return recusaDaImagem(c, MSG_ESCOLHA_UM_PNG);
  const peso = recusaDoPeso(arquivo.size);
  if (peso) return recusaDaImagem(c, peso);
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const medidas = medidasDoPng(bytes);
  if (!medidas) return recusaDaImagem(c, MSG_PRECISA_SER_PNG);
  const fora = recusaDasMedidas(medidas.largura, medidas.altura);
  if (fora) return recusaDaImagem(c, fora);
  return { ...campos.data, icone: 'imagem', galeria: null, iniciais: null, cor: null, imagem: bytes };
}

export async function doJson(c: Context): Promise<Novo | Response> {
  const corpo = await lerCorpo(c, NovoLink);
  if (!corpo.ok) return corpo.resposta;
  const { nome, endereco, icone } = corpo.dados;
  const base = { nome, endereco, galeria: null, iniciais: null, cor: null, imagem: null };
  // as iniciais saem do nome na hora de salvar e ficam guardadas
  return icone.tipo === 'galeria' ? { ...base, icone: 'galeria', galeria: icone.galeria } : { ...base, icone: 'iniciais', iniciais: iniciaisDoNome(nome), cor: icone.cor };
}

export function rotasLinksUteis(banco: Banco, auth: Auth): Hono<Conta> {
  const r = new Hono<Conta>();
  // a conta existe, está ativa e, com a senha provisória, ainda não chega aqui
  r.use('*', async (c, next) => {
    const s = await conferirSessao(banco, auth, c.req.raw.headers);
    if (!s.ok) return c.json({ erro: s.erro }, s.status);
    c.set('usuarioId', s.usuarioId);
    await next();
  });

  r.get('/', async (c) => {
    const { rows } = await banco.query<Linha>(`select ${COLUNAS} from link_util where usuario_id = $1 order by ordem, criado_em`, [c.get('usuarioId')]);
    return c.json(rows.map(paraLink));
  });

  r.post('/', async (c) => {
    const novo = (c.req.header('content-type') ?? '').startsWith('multipart/form-data') ? await doFormulario(c) : await doJson(c);
    if (novo instanceof Response) return novo;
    const usuarioId = c.get('usuarioId');
    const gravado = await comUsuario(banco, usuarioId, async (tx) => {
      // a linha da conta presa até o fim: dois pedidos ao mesmo tempo não passam do limite
      await tx.query('select 1 from usuario where id = $1 for no key update', [usuarioId]);
      const { n, ultima } = (await tx.query<{ n: number; ultima: number }>('select count(*)::int as n, coalesce(max(ordem), 0)::int as ultima from link_util where usuario_id = $1', [usuarioId])).rows[0]!;
      if (n >= LIMITE_DE_LINKS) return null;
      return (await tx.query<Linha>(
        `insert into link_util (usuario_id, ordem, nome, endereco, icone, galeria, iniciais, cor, imagem) values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning ${COLUNAS}`,
        [usuarioId, ultima + 1, novo.nome, novo.endereco, novo.icone, novo.galeria, novo.iniciais, novo.cor, novo.imagem],
      )).rows[0]!;
    });
    return gravado ? c.json(paraLink(gravado), 201) : c.json({ erro: MSG_LIMITE_DE_LINKS }, 409);
  });

  r.delete('/:id', async (c) => {
    const id = c.req.param('id');
    const tirado = Id.safeParse(id).success && (await banco.query('delete from link_util where id = $1 and usuario_id = $2 returning 1 as ok', [id, c.get('usuarioId')])).rows.length > 0;
    return tirado ? c.body(null, 204) : c.json({ erro: MSG_LINK_NAO_ENCONTRADO }, 404);
  });

  r.get('/:id/imagem', async (c) => {
    const id = c.req.param('id');
    const l = Id.safeParse(id).success ? (await banco.query<{ imagem: Uint8Array }>("select imagem from link_util where id = $1 and usuario_id = $2 and icone = 'imagem'", [id, c.get('usuarioId')])).rows[0] : undefined;
    if (!l) return c.json({ erro: MSG_LINK_NAO_ENCONTRADO }, 404);
    // o ícone de um link não muda (para trocar, tira e põe de novo): o navegador pode guardá-lo por um dia, só para a própria pessoa
    return new Response(new Uint8Array(l.imagem), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' } });
  });

  return r;
}
