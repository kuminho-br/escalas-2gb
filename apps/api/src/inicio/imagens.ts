// As imagens dos módulos da tela inicial (6.183, RN-145): cada módulo tem uma arte do sistema, e a unidade pode trocá-la pela sua foto, que fica no depósito `arquivo`. A foto da unidade de cima vale para as de baixo, até
// uma delas pôr a sua: vale a da unidade mais próxima, subindo a cadeia (como o endereço da unidade). Só o gestor ou o administrador troca. A API confere o tipo pelo conteúdo, e não só pelo nome.
import { MODULOS_COM_BLOCO, type ImagemDoModulo, type ModuloComBloco } from 'contratos';
import { Hono } from 'hono';
import { GESTAO, exigirPapel, exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { apagarArquivo, etagConfere, TAMANHO_MAXIMO } from '../instrucoes/arquivos.ts';
import { MSG_ARQUIVO_GRANDE } from 'contratos';
import { unidadeValida } from './evidencia.ts';

export const MSG_IMAGEM = 'Escolha uma imagem JPG, PNG ou WebP.';
const IMAGEM = (m: string): m is ModuloComBloco => (MODULOS_COM_BLOCO as string[]).includes(m);
const SINONIMOS: Record<string, string> = { 'image/jpg': 'image/jpeg', 'image/pjpeg': 'image/jpeg' };
const PELA_EXTENSAO: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

/** O tipo da imagem pelo começo do conteúdo: PNG, JPEG ou WebP (RIFF....WEBP); qualquer outra coisa, nulo. */
export function tipoPeloConteudo(b: Uint8Array): string | null {
  const igual = (de: number, bytes: number[]) => bytes.every((x, i) => b[de + i] === x);
  if (igual(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (igual(0, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (igual(0, [0x52, 0x49, 0x46, 0x46]) && igual(8, [0x57, 0x45, 0x42, 0x50])) return 'image/webp';
  return null;
}

type Linha = { modulo: ModuloComBloco; arquivo_id: string; posta_em: Date | string; unidade_id: string; sigla: string; quem: string | null };
/** As fotos que valem para a unidade: a própria e as de cima, da mais próxima para a mais distante. */
async function fotosDaCadeia(c: Consulta, unidadeId: string): Promise<Linha[]> {
  return (
    await c.query<Linha>(
      `select i.modulo, i.arquivo_id, i.posta_em, a.id as unidade_id, a.sigla, po.sigla || ' ' || m.nome_guerra as quem
         from imagem_do_modulo i
         join unidade a on a.id = i.unidade_id
         join unidade u on u.id = $1 and a.caminho @> u.caminho
         left join usuario us on us.id = i.posta_por left join militar m on m.id = us.militar_id left join posto_grad po on po.id = m.posto_grad_id
        order by nlevel(a.caminho) desc`,
      [unidadeId],
    )
  ).rows;
}

/** A imagem de cada módulo do mosaico para a unidade: a foto dela, a da unidade de cima mais próxima que pôs uma, ou a arte do sistema. */
export async function imagensEmVigor(c: Consulta, unidadeId: string): Promise<ImagemDoModulo[]> {
  const fotos = await fotosDaCadeia(c, unidadeId);
  return MODULOS_COM_BLOCO.map((modulo) => {
    const f = fotos.find((x) => x.modulo === modulo);
    if (!f) return { modulo, origem: 'arte', daUnidade: null, postaPor: null, postaEm: null };
    return { modulo, origem: f.unidade_id === unidadeId ? 'propria' : 'herdada', daUnidade: { id: f.unidade_id, sigla: f.sigla }, postaPor: f.quem, postaEm: new Date(f.posta_em).toISOString() };
  });
}

export function rotasImagens(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/unidades/:u/imagens-dos-modulos', exigirSessao(dep.banco, dep.auth));
  r.use('/unidades/:u/imagens-dos-modulos/*', exigirSessao(dep.banco, dep.auth));
  r.use('/modulos/*', exigirSessao(dep.banco, dep.auth));

  r.get('/unidades/:u/imagens-dos-modulos', async (c) => {
    const u = await unidadeValida(dep.banco, c.req.param('u'));
    if (!u) return c.json({ erro: 'Unidade não encontrada.' }, 404);
    return c.json(await imagensEmVigor(dep.banco, u));
  });

  r.put('/unidades/:u/imagens-dos-modulos/:modulo', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, GESTAO);
    if (negado) return negado;
    const modulo = c.req.param('modulo');
    if (!IMAGEM(modulo)) return c.json({ erro: 'Este módulo não tem imagem.' }, 404);
    const form = (c.req.header('content-type') ?? '').startsWith('multipart/form-data') ? await c.req.parseBody().catch(() => null) : null;
    const arquivo = form?.arquivo;
    if (!(arquivo instanceof File)) return c.json({ erro: MSG_IMAGEM }, 400);
    if (arquivo.size > TAMANHO_MAXIMO) return c.json({ erro: MSG_ARQUIVO_GRANDE }, 400);
    const conteudo = new Uint8Array(await arquivo.arrayBuffer());
    // o conteúdo manda: o nome e o tipo declarado precisam dizer o mesmo que ele (um PDF renomeado para .jpg não passa)
    const tipo = tipoPeloConteudo(conteudo);
    // os sinônimos antigos do JPEG (`image/jpg`, `image/pjpeg`) valem como `image/jpeg`
    const declarado = arquivo.type && arquivo.type !== 'application/octet-stream' ? (SINONIMOS[arquivo.type.toLowerCase()] ?? arquivo.type.toLowerCase()) : tipo;
    if (!tipo || declarado !== tipo || PELA_EXTENSAO[arquivo.name.toLowerCase().split('.').at(-1) ?? ''] !== tipo) return c.json({ erro: MSG_IMAGEM }, 400);
    const usuarioId = c.get('usuarioId');
    await comUsuario(dep.banco, usuarioId, async (tx) => {
      // um envio por vez em cada unidade e módulo (6.195): sem foto ainda, o `for update` não tem linha para travar, e dois envios juntos deixariam um arquivo sem dono
      await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`imagem:${u.toLowerCase()}:${modulo}`]);
      const anterior = (await tx.query<{ arquivo_id: string }>('select arquivo_id from imagem_do_modulo where unidade_id = $1 and modulo = $2 for update', [u, modulo])).rows[0]?.arquivo_id;
      const nome = arquivo.name.trim().slice(0, 200) || 'imagem';
      const novo = (await tx.query<{ id: string }>('insert into arquivo (unidade_id, nome, tipo, tamanho, conteudo, enviado_por) values ($1, $2, $3, $4, $5, $6) returning id', [u, nome, tipo, conteudo.byteLength, conteudo, usuarioId])).rows[0]!.id;
      await tx.query(
        `insert into imagem_do_modulo (unidade_id, modulo, arquivo_id, posta_por) values ($1, $2, $3, $4)
         on conflict (unidade_id, modulo) do update set arquivo_id = excluded.arquivo_id, posta_por = excluded.posta_por, posta_em = now()`,
        [u, modulo, novo, usuarioId],
      );
      if (anterior) await apagarArquivo(tx, anterior);
    });
    return c.body(null, 204);
  });

  r.delete('/unidades/:u/imagens-dos-modulos/:modulo', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, GESTAO);
    if (negado) return negado;
    const modulo = c.req.param('modulo');
    if (!IMAGEM(modulo)) return c.json({ erro: 'Este módulo não tem imagem.' }, 404);
    await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      const tirada = (await tx.query<{ arquivo_id: string }>('delete from imagem_do_modulo where unidade_id = $1 and modulo = $2 returning arquivo_id', [u, modulo])).rows[0]?.arquivo_id;
      if (tirada) await apagarArquivo(tx, tirada);
    });
    return c.body(null, 204);
  });

  // a foto em vigor para a unidade, ou 404 quando vale a arte do sistema. O site põe `&v=<postaEm>` no endereço: trocar a foto muda o endereço, e o cache curto cobre o resto
  r.get('/modulos/:modulo/imagem', async (c) => {
    const modulo = c.req.param('modulo');
    const u = await unidadeValida(dep.banco, c.req.query('unidade'));
    if (!IMAGEM(modulo) || !u) return c.json({ erro: 'Imagem não encontrada.' }, 404);
    const f = (await fotosDaCadeia(dep.banco, u)).find((x) => x.modulo === modulo);
    if (!f) return c.json({ erro: 'Imagem não encontrada.' }, 404);
    // 6.213: o ETag só depende de `posta_em` (trocar a foto muda a data): com ele igual, 304 sem ler o conteúdo do banco. Com `&v=` no endereço (o site o muda a cada troca) o navegador guarda por um dia sem perguntar
    const etag = `"${new Date(f.posta_em).getTime().toString(36)}"`;
    const cache = c.req.query('v') ? 'private, max-age=86400, immutable' : 'private, max-age=3600';
    const comuns = { 'Cache-Control': cache, ETag: etag, 'X-Content-Type-Options': 'nosniff' };
    if (etagConfere(c.req.raw, etag)) return new Response(null, { status: 304, headers: comuns });
    const a = (await dep.banco.query<{ tipo: string; conteudo: Uint8Array }>('select tipo, conteudo from arquivo where id = $1', [f.arquivo_id])).rows[0];
    if (!a) return c.json({ erro: 'Imagem não encontrada.' }, 404);
    return new Response(new Uint8Array(a.conteudo), { headers: { 'Content-Type': a.tipo, 'Content-Disposition': 'inline', ...comuns } });
  });

  return r;
}
