// As publicações (6.102.5): a lista e a aberta pelo endereço, publicar, marcar como aberta, alterar e retirar. As gravações levam a conta à auditoria (`comUsuario`).
import { Id, MSG_PUBLICACAO_NAO_ENCONTRADA, MSG_SEM_NIVEL_PARA_PUBLICAR, MudarPublicacao, NovaPublicacao, type ListaDePublicacoes } from 'contratos';
import { Hono, type Context } from 'hono';
import { exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';
import { apagarArquivo } from '../instrucoes/arquivos.ts';
import { enderecoDoTitulo, enderecoLivre } from './endereco.ts';
import { noAr, ondePublicar, podePublicarNa, podeVerPublicacao, publicacaoDoEndereco, publicacoesVisiveis } from './publicacoes.ts';

const LIMITE_DA_LISTA = 100;
/** Tentativas quando dois títulos iguais disputam o mesmo endereço ao mesmo tempo. */
const TENTATIVAS = 10;

type Anexo = { anexo_nome: string | null; anexo_link: string | null; anexo_arquivo_id: string | null; anexo_arquivo_apagado: boolean };
type Linha = Anexo & { titulo: string; resumo: string; texto: string; capa_id: string | null };

/** `agora`: o relógio (os testes o trocam). */
export function rotasPublicacoes(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/publicacoes', exigirSessao(dep.banco, dep.auth));
  r.use('/publicacoes/*', exigirSessao(dep.banco, dep.auth));
  const agora = () => dep.agora?.() ?? new Date();
  const hoje = () => hojeRecife(agora());
  const naoAchada = (c: Context) => c.json({ erro: MSG_PUBLICACAO_NAO_ENCONTRADA }, 404);

  r.get('/publicacoes', async (c) => {
    const pedido = Number(c.req.query('limite'));
    const limite = Number.isInteger(pedido) && pedido > 0 ? Math.min(pedido, LIMITE_DA_LISTA) : LIMITE_DA_LISTA;
    const usuarioId = c.get('usuarioId');
    return c.json({ publicacoes: await publicacoesVisiveis(dep.banco, usuarioId, hoje(), limite), ondePublicar: await ondePublicar(dep.banco, usuarioId, hoje()) } satisfies ListaDePublicacoes);
  });

  r.post('/publicacoes', async (c) => {
    const corpo = await lerCorpo(c, NovaPublicacao);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const usuarioId = c.get('usuarioId');
    const dia = hoje();
    const unidade = (await dep.banco.query<{ extinta: boolean }>('select (ate is not null and ate < $2::date) as extinta from unidade where id = $1', [d.unidadeId, dia])).rows[0];
    if (!unidade) return c.json({ erro: 'Unidade não encontrada.' }, 404);
    if (unidade.extinta) return c.json({ erro: 'Esta unidade não existe mais.' }, 400);
    if (!(await podePublicarNa(dep.banco, usuarioId, d.unidadeId, dia))) return c.json({ erro: MSG_SEM_NIVEL_PARA_PUBLICAR }, 403);
    const base = enderecoDoTitulo(d.titulo);
    for (let tentativa = 1; ; tentativa++) {
      try {
        const criada = await comUsuario(dep.banco, usuarioId, async (tx) =>
          (await tx.query<{ id: string; endereco: string }>(
            `insert into publicacao (unidade_id, autor_id, titulo, resumo, texto, endereco, anexo_nome, anexo_link, publicada_em) values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id, endereco`,
            [d.unidadeId, usuarioId, d.titulo, d.resumo, d.texto, await enderecoLivre(tx, base), d.anexoLink?.nome ?? null, d.anexoLink?.link ?? null, agora()],
          )).rows[0]!,
        );
        return c.json(criada, 201);
      } catch (e) {
        // dois títulos iguais ao mesmo tempo: o índice único segura, e o endereço se escolhe de novo
        if ((e as { code?: string }).code !== '23505' || tentativa >= TENTATIVAS) throw e;
      }
    }
  });

  r.get('/publicacoes/:endereco', async (c) => {
    const p = await publicacaoDoEndereco(dep.banco, c.get('usuarioId'), hoje(), c.req.param('endereco'));
    return p ? c.json(p) : naoAchada(c);
  });

  r.post('/publicacoes/:id/aberta', async (c) => {
    const id = c.req.param('id');
    const usuarioId = c.get('usuarioId');
    if (!Id.safeParse(id).success || !(await noAr(dep.banco, usuarioId, hoje(), id)) || !(await podeVerPublicacao(dep.banco, usuarioId, id, hoje()))) return naoAchada(c);
    await dep.banco.query('insert into publicacao_leitura (publicacao_id, militar_id, aberta_em) select $1, militar_id, $3 from usuario where id = $2 and militar_id is not null on conflict do nothing', [id, usuarioId, agora()]);
    return c.body(null, 204);
  });

  /** A publicação no ar que a conta pode alterar: 404 se não existe ou foi retirada, 403 para quem não é o autor nem tem nível de acesso na unidade (ou acima). */
  async function paraAlterar(c: Context<AmbienteApi>): Promise<{ resposta: Response } | { id: string; unidadeId: string }> {
    const id = c.req.param('id') ?? '';
    const p = Id.safeParse(id).success ? await noAr(dep.banco, c.get('usuarioId'), hoje(), id) : null;
    if (!p) return { resposta: naoAchada(c) };
    if (!p.podeAlterar) return { resposta: c.json({ erro: MSG_SEM_NIVEL_PARA_PUBLICAR }, 403) };
    return { id, unidadeId: p.unidadeId };
  }

  r.patch('/publicacoes/:id', async (c) => {
    const p = await paraAlterar(c);
    if ('resposta' in p) return p.resposta;
    const corpo = await lerCorpo(c, MudarPublicacao);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const feito = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      const atual = (await tx.query<Linha>('select titulo, resumo, texto, capa_id, anexo_nome, anexo_link, anexo_arquivo_id, anexo_arquivo_apagado from publicacao where id = $1 and retirada_em is null for update', [p.id])).rows[0];
      if (!atual) return false;
      const semAnexo: Anexo = { anexo_nome: null, anexo_link: null, anexo_arquivo_id: null, anexo_arquivo_apagado: false };
      let anexo: Anexo = atual;
      if (d.tirarAnexo) anexo = semAnexo;
      if (d.anexoLink) anexo = { ...semAnexo, anexo_nome: d.anexoLink.nome, anexo_link: d.anexoLink.link };
      else if (d.anexoLink === null && atual.anexo_link) anexo = semAnexo;
      const nova: Linha = {
        titulo: d.titulo ?? atual.titulo, resumo: d.resumo ?? atual.resumo, texto: d.texto ?? atual.texto, capa_id: d.tirarCapa ? null : atual.capa_id,
        anexo_nome: anexo.anexo_nome, anexo_link: anexo.anexo_link, anexo_arquivo_id: anexo.anexo_arquivo_id, anexo_arquivo_apagado: anexo.anexo_arquivo_apagado,
      };
      // sem mudança não grava: nem a auditoria, nem o "atualizada em"
      if ((Object.keys(nova) as (keyof Linha)[]).every((k) => nova[k] === atual[k])) return true;
      await tx.query(
        'update publicacao set titulo = $2, resumo = $3, texto = $4, capa_id = $5, anexo_nome = $6, anexo_link = $7, anexo_arquivo_id = $8, anexo_arquivo_apagado = $9, atualizada_em = $10 where id = $1',
        [p.id, nova.titulo, nova.resumo, nova.texto, nova.capa_id, nova.anexo_nome, nova.anexo_link, nova.anexo_arquivo_id, nova.anexo_arquivo_apagado, agora()],
      );
      await apagarOsQueSairam(tx, atual, nova);
      return true;
    });
    return feito ? c.body(null, 204) : naoAchada(c);
  });

  r.post('/publicacoes/:id/retirar', async (c) => {
    const p = await paraAlterar(c);
    if ('resposta' in p) return p.resposta;
    const usuarioId = c.get('usuarioId');
    const retirou = await comUsuario(dep.banco, usuarioId, (tx) => tx.query('update publicacao set retirada_em = $2, retirada_por = $3 where id = $1 and retirada_em is null returning id', [p.id, agora(), usuarioId]));
    return retirou.rows.length ? c.body(null, 204) : naoAchada(c);
  });

  return r;
}

/** Os arquivos que a publicação deixou de usar saem do depósito, na mesma transação (depois de ela os soltar, para o gatilho não a marcar). */
export async function apagarOsQueSairam(tx: Consulta, antes: { capa_id: string | null; anexo_arquivo_id: string | null }, depois: { capa_id: string | null; anexo_arquivo_id: string | null }): Promise<void> {
  for (const k of ['capa_id', 'anexo_arquivo_id'] as const) if (antes[k] && antes[k] !== depois[k]) await apagarArquivo(tx, antes[k]!);
}
