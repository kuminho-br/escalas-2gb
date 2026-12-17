// As missões da tela inicial (6.102.4): GET /api/missoes (as minhas), POST (cadastrar), marcar e desmarcar, e o alcance de quem cadastra. As gravações levam a conta à auditoria (`comUsuario`).
import {
  FiltroDasMissoes, Id, MarcarMissao, MSG_DATA_PASSADA, MSG_FORA_DO_ALCANCE, MSG_JA_CUMPRIDA, MSG_MISSAO_NAO_ENCONTRADA, MSG_NINGUEM_NO_DESTINO, MSG_PRAZO_PASSOU, MSG_SEM_NIVEL_NA_UNIDADE, MSG_SO_QUEM_MARCOU,
  MSG_TIRAR_TODOS, MudarMissao, NovaMissao, type ModoDaMissao,
} from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirSessao, militaresForaDoAlcance, temPapel, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';
import { situacoesDoProcesso } from '../modulos/guarda.ts';
import { missoesAutomaticas } from './automaticas.ts';
import { militaresDoDestino, nomesFora } from './destinos.ts';
import { gravarMissao } from './gravar.ts';
import { alcanceDaMissao, iso, militaresDoAlcance, minhasMissoes, missoesEnviadas, missoesParaMim } from './missoes.ts';

const MSG_PESSOA_SUMIU = 'Uma das pessoas escolhidas não existe mais. Escolha de novo.';

/** A missão no ar e a situação de quem se marca ou desmarca. */
type Alvo = { id: string; modo: ModoDaMissao; prazo: string | null; autor: boolean; militarId: string; cumpridaEm: string | null; marcadaPor: string | null };

/** `agora`: o relógio (os testes o trocam). */
/** `noReal` (padrão): no real a Missão da instrução segue a situação das Instruções (6.244.2); no espelho, onde o módulo roda em teste, ela existe sempre. */
export function rotasMissoes(dep: { banco: Banco; auth: Auth; agora?: () => Date; noReal?: boolean }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/missoes', exigirSessao(dep.banco, dep.auth));
  r.use('/missoes/*', exigirSessao(dep.banco, dep.auth));
  const agora = () => dep.agora?.() ?? new Date();
  const hoje = () => hojeRecife(agora());
  const naoAchada = (c: Context) => c.json({ erro: MSG_MISSAO_NAO_ENCONTRADA }, 404);

  r.get('/missoes', async (c) => c.json(await minhasMissoes(dep.banco, c.get('usuarioId'), hoje(), agora())));

  // a tela de Missões, aba "Para mim": `?situacao=pendentes|atrasadas|cumpridas|todas&periodo=7d|30d|mes|tudo` (sem nada, Pendentes nos últimos 30 dias)
  r.get('/missoes/todas', async (c) => {
    const filtro = FiltroDasMissoes.safeParse({ situacao: c.req.query('situacao') ?? undefined, periodo: c.req.query('periodo') ?? undefined });
    if (!filtro.success) return c.json({ erro: 'Filtro inválido.' }, 400);
    return c.json(await missoesParaMim(dep.banco, c.get('usuarioId'), filtro.data, hoje()));
  });

  // à parte das cadastradas: cada mês de cada escala monta a escala inteira, e a tela não espera por isso
  r.get('/missoes/automaticas', async (c) => {
    const comInstrucoes = dep.noReal === false || (await situacoesDoProcesso(dep.banco)).instrucoes === 'publicado';
    return c.json(await missoesAutomaticas(dep.banco, c.get('usuarioId'), c.req.query('unidade'), hoje(), comInstrucoes));
  });

  r.get('/missoes/alcance', async (c) => c.json(await alcanceDaMissao(dep.banco, c.get('usuarioId'), hoje())));

  r.get('/missoes/alcance/militares', async (c) => c.json(await militaresDoAlcance(dep.banco, c.get('usuarioId'), c.req.query('busca') ?? '', hoje())));

  r.post('/missoes', async (c) => {
    const corpo = await lerCorpo(c, NovaMissao);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const usuarioId = c.get('usuarioId');
    const dia = hoje();
    const unidade = (await dep.banco.query<{ extinta: boolean }>('select (ate is not null and ate < $2::date) as extinta from unidade where id = $1', [d.unidadeId, dia])).rows[0];
    if (!unidade) return c.json({ erro: 'Unidade não encontrada.' }, 404);
    if (unidade.extinta) return c.json({ erro: 'Esta unidade não existe mais.' }, 400);
    if (!(await temPapel(dep.banco, usuarioId, d.unidadeId, CADASTRO, dia))) return c.json({ erro: MSG_SEM_NIVEL_NA_UNIDADE }, 403);
    if (d.prazo && d.prazo < dia) return c.json({ erro: 'Confira os campos destacados.', campos: { prazo: MSG_DATA_PASSADA } }, 400);
    const destino = d.destino;
    const militares = await militaresDoDestino(dep.banco, destino, dia);
    if (!militares.length) return c.json({ erro: MSG_NINGUEM_NO_DESTINO }, 400);
    if (destino.tipo === 'lista' && militares.length < destino.militarIds.length) return c.json({ erro: MSG_PESSOA_SUMIU }, 400);
    // alguém fora do alcance recusa o cadastro inteiro: a lista não é cortada em silêncio. No nível de acesso, a recusa diz quem é (os outros destinos só oferecem quem está no alcance)
    const fora = await militaresForaDoAlcance(dep.banco, usuarioId, militares, dia);
    if (fora.length) {
      const erro = destino.tipo === 'nivel' ? `${MSG_FORA_DO_ALCANCE} Fora do seu alcance: ${await nomesFora(dep.banco, fora)}. Para mandar às outras, use "Escolher pessoas".` : MSG_FORA_DO_ALCANCE;
      return c.json({ erro }, 403);
    }
    const id = await comUsuario(dep.banco, usuarioId, (tx) => gravarMissao(tx, { unidadeId: d.unidadeId, autorId: usuarioId, texto: d.texto, prazo: d.prazo, modo: d.modo, destino, militares, criadaEm: agora() }));
    return c.json({ id, destinatarios: militares.length }, 201);
  });

  /**
   * Quem se marca ou desmarca: sem `militarId`, a própria pessoa; com ele, só o autor, e o militar precisa estar na lista. Na "uma vez basta", o autor desmarca sem dizer quem (o cumprimento é da missão).
   * Quem não é destinatário nem autor, e a missão cancelada, são 404.
   */
  async function alvoDa(c: Context<AmbienteApi>, acao: 'cumprir' | 'desmarcar'): Promise<{ resposta: Response } | Alvo> {
    const corpo = await lerCorpo(c, MarcarMissao);
    if (!corpo.ok) return { resposta: corpo.resposta };
    const id = c.req.param('id') ?? '';
    if (!Id.safeParse(id).success) return { resposta: naoAchada(c) };
    const usuarioId = c.get('usuarioId');
    const m = (await dep.banco.query<{ autor_id: string; modo: ModoDaMissao; prazo: string | null; cumprida_em: string | null; marcada_por: string | null; meu: string }>(
      `select m.autor_id, m.modo, to_char(m.prazo, 'YYYY-MM-DD') as prazo, ${iso('m.cumprida_em')} as cumprida_em, m.marcada_por, (select militar_id from usuario where id = $2) as meu
         from missao m where m.id = $1 and m.cancelada_em is null`,
      [id, usuarioId],
    )).rows[0];
    if (!m) return { resposta: naoAchada(c) };
    const autor = m.autor_id === usuarioId;
    if (corpo.dados.militarId !== undefined && !autor) return { resposta: naoAchada(c) };
    const militarId = corpo.dados.militarId ?? m.meu;
    const dele = (await dep.banco.query<{ cumprida_em: string | null; marcada_por: string | null }>(
      `select ${iso('cumprida_em')} as cumprida_em, marcada_por from missao_destinatario where missao_id = $1 and militar_id = $2 and tirado_em is null`,
      [id, militarId],
    )).rows[0];
    const unicaDoAutor = acao === 'desmarcar' && m.modo === 'uma_vez' && autor && corpo.dados.militarId === undefined;
    if (!dele && !unicaDoAutor) return { resposta: naoAchada(c) };
    const cumprimento = m.modo === 'uma_vez' ? m : dele!;
    return { id, modo: m.modo, prazo: m.prazo, autor, militarId, cumpridaEm: cumprimento.cumprida_em, marcadaPor: cumprimento.marcada_por };
  }

  r.post('/missoes/:id/cumprir', async (c) => {
    const a = await alvoDa(c, 'cumprir');
    if ('resposta' in a) return a.resposta;
    const usuarioId = c.get('usuarioId');
    if (a.modo === 'cada_um') {
      // marcar de novo não muda quem marcou
      await comUsuario(dep.banco, usuarioId, (tx) => tx.query('update missao_destinatario set cumprida_em = $3, marcada_por = $4 where missao_id = $1 and militar_id = $2 and cumprida_em is null', [a.id, a.militarId, agora(), usuarioId]));
      return c.body(null, 204);
    }
    // `cumprida_em is null`: de duas marcações ao mesmo tempo, só a primeira grava
    const gravou = await comUsuario(dep.banco, usuarioId, (tx) =>
      tx.query('update missao set cumprida_em = $2, cumprida_por = $3, marcada_por = $4 where id = $1 and cumprida_em is null and cancelada_em is null returning id', [a.id, agora(), a.militarId, usuarioId]),
    );
    if (gravou.rows.length) return c.body(null, 204);
    return (await dep.banco.query('select 1 from missao where id = $1 and cancelada_em is null', [a.id])).rows.length ? c.json({ erro: MSG_JA_CUMPRIDA }, 409) : naoAchada(c);
  });

  r.post('/missoes/:id/desmarcar', async (c) => {
    const a = await alvoDa(c, 'desmarcar');
    if ('resposta' in a) return a.resposta;
    const usuarioId = c.get('usuarioId');
    if (a.cumpridaEm === null) return c.body(null, 204);
    if (a.marcadaPor !== usuarioId) return c.json({ erro: MSG_SO_QUEM_MARCOU }, 409);
    if (a.prazo !== null && hoje() > a.prazo) return c.json({ erro: MSG_PRAZO_PASSOU }, 409);
    await comUsuario(dep.banco, usuarioId, (tx) =>
      a.modo === 'uma_vez'
        ? tx.query('update missao set cumprida_em = null, cumprida_por = null, marcada_por = null where id = $1 and marcada_por = $2', [a.id, usuarioId])
        : tx.query('update missao_destinatario set cumprida_em = null, marcada_por = null where missao_id = $1 and militar_id = $2 and marcada_por = $3', [a.id, a.militarId, usuarioId]),
    );
    return c.body(null, 204);
  });

  r.get('/missoes/enviadas', async (c) => c.json(await missoesEnviadas(dep.banco, c.get('usuarioId'), hoje())));

  /** A missão que a conta cadastrou e não cancelou; para qualquer outra pessoa, 404. */
  async function doAutor(c: Context<AmbienteApi>): Promise<{ resposta: Response } | { id: string; texto: string; prazo: string | null }> {
    const id = c.req.param('id') ?? '';
    const m = Id.safeParse(id).success
      ? (await dep.banco.query<{ texto: string; prazo: string | null }>("select texto, to_char(prazo, 'YYYY-MM-DD') as prazo from missao where id = $1 and autor_id = $2 and cancelada_em is null", [id, c.get('usuarioId')])).rows[0]
      : undefined;
    return m ? { id, ...m } : { resposta: naoAchada(c) };
  }

  r.patch('/missoes/:id', async (c) => {
    const m = await doAutor(c);
    if ('resposta' in m) return m.resposta;
    const corpo = await lerCorpo(c, MudarMissao);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const mudaTexto = d.texto !== undefined && d.texto !== m.texto;
    const mudaPrazo = d.prazo !== undefined && d.prazo !== m.prazo;
    // sem mudança não grava: a auditoria só recebe mudança de verdade
    if (!mudaTexto && !mudaPrazo) return c.body(null, 204);
    // o prazo só se confere quando muda: a atrasada continua editável
    if (mudaPrazo && d.prazo && d.prazo < hoje()) return c.json({ erro: 'Confira os campos destacados.', campos: { prazo: MSG_DATA_PASSADA } }, 400);
    const gravou = await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
      tx.query('update missao set texto = coalesce($2::text, texto), prazo = case when $3::boolean then $4::date else prazo end where id = $1 and cancelada_em is null returning id', [m.id, d.texto ?? null, mudaPrazo, d.prazo ?? null]),
    );
    return gravou.rows.length ? c.body(null, 204) : naoAchada(c);
  });

  r.post('/missoes/:id/cancelar', async (c) => {
    const m = await doAutor(c);
    if ('resposta' in m) return m.resposta;
    const usuarioId = c.get('usuarioId');
    const cancelou = await comUsuario(dep.banco, usuarioId, (tx) => tx.query('update missao set cancelada_em = $2, cancelada_por = $3 where id = $1 and cancelada_em is null returning id', [m.id, agora(), usuarioId]));
    return cancelou.rows.length ? c.body(null, 204) : naoAchada(c);
  });

  r.post('/missoes/:id/destinatarios/:militarId/tirar', async (c) => {
    const m = await doAutor(c);
    if ('resposta' in m) return m.resposta;
    const militarId = c.req.param('militarId');
    const usuarioId = c.get('usuarioId');
    const feito = await comUsuario(dep.banco, usuarioId, async (tx) => {
      // a missão presa até o fim: duas retiradas ao mesmo tempo não deixam a lista vazia
      if (!(await tx.query('select 1 from missao where id = $1 and cancelada_em is null for no key update', [m.id])).rows.length) return 'nao' as const;
      const lista = (await tx.query<{ militar_id: string }>('select militar_id from missao_destinatario where missao_id = $1 and tirado_em is null', [m.id])).rows;
      if (!lista.some((d) => d.militar_id === militarId)) return 'nao' as const;
      if (lista.length === 1) return 'ultimo' as const;
      await tx.query('update missao_destinatario set tirado_em = $3, tirado_por = $4 where missao_id = $1 and militar_id = $2', [m.id, militarId, agora(), usuarioId]);
      return 'ok' as const;
    });
    if (feito === 'nao') return naoAchada(c);
    return feito === 'ultimo' ? c.json({ erro: MSG_TIRAR_TODOS }, 409) : c.body(null, 204);
  });

  return r;
}
