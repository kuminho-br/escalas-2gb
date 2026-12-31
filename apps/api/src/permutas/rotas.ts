// As rotas das permutas (6.85). Registrar e conferir: quem escala (`CADASTRO`); registrar "como gestor", autorizar, recusar e desfazer: a gestão da unidade. Toda rota que muda a escala passa por
// `comPassado` com os turnos das duas alocações; a recusa das regras é 409 com a frase.
import { AlteracaoDaPermuta, Data, DecisaoDaPermuta, EscolhaDaResposta, Id, Mes, NovaOferta, NovaPermuta, ParaConferir, PedidoDePermuta, RecusaDaPermuta, RespostaDeOferta } from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, GESTAO, temPapel, unidadeDoRegistro, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { comPassado, respostaDoPassado, tocadoDaAlocacao, type Tocado } from '../escala/passado.ts';
import { documentoDaPermuta } from './documento.ts';
import { documentoParaOSei } from './documento-sei.ts';
import { escolher, lerMural, publicadorDaOferta, publicar, responder, retirar } from './mural.ts';
import { nomeDoArquivo } from './texto-do-documento.ts';
import { aceitar, alocacoesDaPermuta, autorizar, cancelar, comoMinha, conferir, conferirDesfazer, desfazer, listar, militarDaAlocacao, minhasPermutas, mudarNumeroSei, MSG_ESCALA_MUDOU_DESDE_O_REGISTRO, MSG_MESES_DESLIGADA, MSG_MESMO_MES, opcoesDaPermuta, opcoesDoPedido, partesDoPedido, recusar, recusarPeloColega, registrar, servicosDeOutroDia, servicosQuePodemTrocar, unidadeDaPermuta } from './permutas.ts';

/** A permuta não retifica a escala publicada (decisão de 28/11): ela só aparece no Efetivo do dia e na Grade. */
const SEM_RETIFICAR = { retificar: false };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function rotasPermutas(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/permutas', '/permutas/*', '/unidades/:u/permutas', '/minhas-permutas', '/minhas-permutas/*']) r.use(caminho, sessao);

  /** Os turnos das alocações (cada um uma vez só). */
  const tocadosDe = async (c: Consulta, ids: string[]): Promise<Tocado[]> => {
    const todos = (await Promise.all(ids.map((i) => tocadoDaAlocacao(c, i)))).flat();
    return todos.filter((x, i) => todos.findIndex((y) => y.escalaId === x.escalaId && y.data === x.data && y.turnoId === x.turnoId) === i);
  };
  const resposta = (c: Context<AmbienteApi>, e: unknown) => {
    const p = respostaDoPassado(c, e);
    if (p) return p;
    if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
    return respostaDoErroDoBanco(c, e);
  };

  /**
   * A unidade que decide a permuta entre dois serviços (6.324): a seção, ou, entre seções diferentes, a unidade de cima que tem as duas. Entre seções, só a gestão dela registra e confere.
   * Sem a primeira alocação, `null`: quem chama devolve a frase de sempre.
   */
  const unidadeDoPar = async (alocacaoA: string, alocacaoB: string): Promise<{ unidadeId: string | null; entreSecoes: boolean }> => {
    // a seção da primeira e se a da segunda é outra, numa leitura só (uma linha curta, como a da seção de antes); sem a segunda alocação, vale a da primeira
    const { rows } = UUID.test(alocacaoA) && UUID.test(alocacaoB) ? await dep.banco.query<{ unidade_id: string; entre: boolean }>('select a.unidade_id, b.unidade_id <> a.unidade_id as entre from alocacao a join alocacao b on b.id = $2 where a.id = $1', [alocacaoA, alocacaoB]) : { rows: [] };
    const r = rows[0];
    if (!r) return { unidadeId: await unidadeDoRegistro(dep.banco, 'alocacao', alocacaoA), entreSecoes: false };
    if (!r.entre) return { unidadeId: r.unidade_id, entreSecoes: false };
    const b = await unidadeDoRegistro(dep.banco, 'alocacao', alocacaoB);
    return { unidadeId: await unidadeDaPermuta(dep.banco, { unidade_id: r.unidade_id }, { unidade_id: b! }), entreSecoes: true };
  };

  /**
   * O serviço da Grade que a rota de leitura recebe: quem escala na unidade dele; e, com `unidade` (a Grade com "Unidades subordinadas"), a gestão dessa unidade, igual ou acima da seção do serviço
   * e com a chave das seções diferentes ligada nela, também lê os serviços das outras seções (6.324). Para quem não é gestora dela, a `unidade` é ignorada, sem 403.
   */
  const doServicoDaGrade = async (c: Context<AmbienteApi>): Promise<{ resposta: Response } | { alocacaoId: string; daGrade: string | undefined }> => {
    const alocacao = Id.safeParse(c.req.query('alocacaoId'));
    if (!alocacao.success) return { resposta: c.json({ erro: 'Serviço inválido.' }, 400) };
    const unidadeId = await unidadeDoRegistro(dep.banco, 'alocacao', alocacao.data);
    if (!unidadeId) return { resposta: c.json({ erro: 'Serviço não encontrado.' }, 404) };
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return { resposta: negado };
    // a unidade da Grade só vale para a gestão dela: o escalante de cima abre as opções da seção como sempre, e não há 403 por mandá-la
    const pedida = c.req.query('unidade');
    const daGrade = pedida && Id.safeParse(pedida).success && (await temPapel(dep.banco, c.get('usuarioId'), pedida, GESTAO, hojeRecife())) ? pedida : undefined;
    return { alocacaoId: alocacao.data, daGrade };
  };

  /** As opções de troca de um serviço para a Grade: cada serviço do mês, com o motivo de quem não pode trocar. Só lê. */
  r.get('/permutas/opcoes', async (c) => {
    const grade = await doServicoDaGrade(c);
    if ('resposta' in grade) return grade.resposta;
    try {
      return c.json(await opcoesDaPermuta(dep.banco, grade.alocacaoId, grade.daGrade));
    } catch (e) {
      return resposta(c, e);
    }
  });

  /**
   * O "Outro mês" do Registrar permuta (6.325): sem `data`, se a chave dos meses diferentes vale; com `data` (um dia de outro mês), os serviços dele com o motivo de quem não pode trocar. Só lê.
   * A chave desligada e o dia do mesmo mês são erro do pedido (400); o serviço que não sai é recusa (409), como nas opções.
   */
  r.get('/permutas/outro-mes', async (c) => {
    const grade = await doServicoDaGrade(c);
    if ('resposta' in grade) return grade.resposta;
    const pedido = c.req.query('data');
    const dia = pedido ? Data.safeParse(pedido) : null;
    if (dia && !dia.success) return c.json({ erro: 'Dia inválido.' }, 400);
    try {
      return c.json(await servicosDeOutroDia(dep.banco, grade.alocacaoId, dia?.data ?? null, grade.daGrade));
    } catch (e) {
      if (e instanceof Recusa && (e.message === MSG_MESES_DESLIGADA || e.message === MSG_MESMO_MES)) return c.json({ erro: e.message }, 400);
      return resposta(c, e);
    }
  });

  r.post('/permutas/conferir', async (c) => {
    const corpo = await lerCorpo(c, ParaConferir);
    if (!corpo.ok) return corpo.resposta;
    const { unidadeId, entreSecoes } = await unidadeDoPar(corpo.dados.alocacaoA, corpo.dados.alocacaoB);
    if (!unidadeId) return c.json({ erro: MSG_ESCALA_MUDOU_DESDE_O_REGISTRO }, 409);
    const negado = await exigirPapel(c, unidadeId, entreSecoes ? GESTAO : CADASTRO);
    if (negado) return negado;
    try {
      return c.json(await comUsuario(dep.banco, c.get('usuarioId'), (tx) => conferir(tx, corpo.dados.alocacaoA, corpo.dados.alocacaoB)));
    } catch (e) {
      return resposta(c, e);
    }
  });

  r.post('/permutas', async (c) => {
    const corpo = await lerCorpo(c, NovaPermuta);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const { unidadeId, entreSecoes } = await unidadeDoPar(d.alocacaoA, d.alocacaoB);
    if (!unidadeId) return c.json({ erro: MSG_ESCALA_MUDOU_DESDE_O_REGISTRO }, 409);
    // entre seções (6.324), só a gestão da unidade de cima registra
    const negado = await exigirPapel(c, unidadeId, d.comoGestor || entreSecoes ? GESTAO : CADASTRO);
    if (negado) return negado;
    const gestor = await temPapel(dep.banco, c.get('usuarioId'), unidadeId, GESTAO, hojeRecife());
    try {
      // só muda a escala (e então confere o passado) quando autoriza na hora; registrar para aprovar depois não toca em nada
      const fazer = (tx: Consulta) => registrar(tx, d, c.get('usuarioId'), gestor ? 'gestor' : 'escalante');
      const permuta = await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
        d.comoGestor === 'autorizar' ? comPassado(tx, c.get('usuarioId'), (t) => tocadosDe(t, [d.alocacaoA, d.alocacaoB]), d.justificativa, () => fazer(tx), undefined, undefined, SEM_RETIFICAR) : fazer(tx),
      );
      return c.json(permuta, 201);
    } catch (e) {
      return resposta(c, e);
    }
  });

  /** Autorizar e desfazer: só a gestão da unidade da permuta. */
  const decisao = (acao: 'autorizar' | 'desfazer') => async (c: Context<AmbienteApi>) => {
    const id = c.req.param('id') ?? '';
    const unidadeId = await unidadeDoRegistro(dep.banco, 'permuta', id);
    if (!unidadeId) return c.json({ erro: 'Permuta não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, GESTAO);
    if (negado) return negado;
    const corpo = await lerCorpo(c, DecisaoDaPermuta);
    if (!corpo.ok) return corpo.resposta;
    try {
      const permuta = await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
        comPassado(tx, c.get('usuarioId'), async (t) => tocadosDe(t, await alocacoesDaPermuta(t, id)), corpo.dados.justificativa, () => (acao === 'autorizar' ? autorizar(tx, id, c.get('usuarioId')) : desfazer(tx, id, c.get('usuarioId'))), undefined, undefined, SEM_RETIFICAR),
      );
      return c.json(permuta);
    } catch (e) {
      return resposta(c, e);
    }
  };
  r.post('/permutas/:id/autorizar', decisao('autorizar'));
  r.post('/permutas/:id/desfazer', decisao('desfazer'));

  /** O que o painel confere ao abrir o "Desfazer" (6.109): não grava nada. */
  r.post('/permutas/:id/desfazer/conferir', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'permuta', id);
    if (!unidadeId) return c.json({ erro: 'Permuta não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, GESTAO);
    if (negado) return negado;
    try {
      return c.json(await comUsuario(dep.banco, c.get('usuarioId'), (tx) => conferirDesfazer(tx, id)));
    } catch (e) {
      return resposta(c, e);
    }
  });

  r.post('/permutas/:id/recusar', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'permuta', id);
    if (!unidadeId) return c.json({ erro: 'Permuta não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, GESTAO);
    if (negado) return negado;
    const corpo = await lerCorpo(c, RecusaDaPermuta);
    if (!corpo.ok) return corpo.resposta;
    try {
      return c.json(await comUsuario(dep.banco, c.get('usuarioId'), (tx) => recusar(tx, id, c.get('usuarioId'), corpo.dados.motivo)));
    } catch (e) {
      return resposta(c, e);
    }
  });

  /** O número SEI do documento (6.109): quem escala na unidade da permuta grava ou tira. */
  r.patch('/permutas/:id', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'permuta', id);
    if (!unidadeId) return c.json({ erro: 'Permuta não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const corpo = await lerCorpo(c, AlteracaoDaPermuta);
    if (!corpo.ok) return corpo.resposta;
    try {
      return c.json(await comUsuario(dep.banco, c.get('usuarioId'), (tx) => mudarNumeroSei(tx, id, corpo.dados.numeroSei)));
    } catch (e) {
      return resposta(c, e);
    }
  });

  /** O documento .docx de uma permuta, para o SEI (6.87), desde o registro (6.109): quem escala na unidade da permuta baixa, aguardando a aprovação ou autorizada. */
  r.get('/permutas/:id/documento', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'permuta', id);
    if (!unidadeId) return c.json({ erro: 'Permuta não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const p = (await dep.banco.query<{ situacao: string; numero: number; ano: number }>('select situacao, numero, ano from permuta where id = $1', [id])).rows[0]!;
    if (p.situacao !== 'autorizada' && p.situacao !== 'aguardando_aprovacao') return c.json({ erro: 'Só se exporta o documento de uma permuta aguardando aprovação ou autorizada.' }, 409);
    const arquivo = await documentoDaPermuta(dep.banco, id);
    return new Response(new Uint8Array(arquivo), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        // o arquivo leva nomes e matrículas: nada de guardar cópia no navegador ou num intermediário
        'Cache-Control': 'no-store',
        'Content-Disposition': `attachment; filename="${nomeDoArquivo(`${p.numero}/${p.ano}`)}"`,
      },
    });
  });

  /**
   * O documento da permuta para colar no SEI (6.327): o HTML formatado, o texto puro e as permutas que ele cobre (a pedida e, se houver, a que forma as 24 h com ela). O acesso e as situações são os do .docx:
   * quem escala na unidade da permuta, aguardando a aprovação ou autorizada. A resposta leva nomes e matrículas: nada de guardar cópia.
   */
  r.get('/permutas/:id/documento-sei', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'permuta', id);
    if (!unidadeId) return c.json({ erro: 'Permuta não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const situacao = (await dep.banco.query<{ situacao: string }>('select situacao from permuta where id = $1', [id])).rows[0]!.situacao;
    if (situacao !== 'autorizada' && situacao !== 'aguardando_aprovacao') return c.json({ erro: 'Só se exporta o documento de uma permuta aguardando aprovação ou autorizada.' }, 409);
    c.header('Cache-Control', 'no-store');
    return c.json(await documentoParaOSei(dep.banco, id, hojeRecife()));
  });

  r.get('/unidades/:u/permutas', async (c) => {
    const unidadeId = c.req.param('u');
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const mes = Mes.safeParse(c.req.query('mes'));
    if (!mes.success) return c.json({ erro: 'Mês inválido.' }, 400);
    const permutas = await listar(dep.banco, unidadeId, mes.data);
    // 6.325.1: quem vê decide as permutas das unidades em que tem a gestão (RN-88) e baixa o documento e grava o número SEI nas em que escala; as checagens são por unidade distinta, e não por permuta
    // (a da Grade e, no máximo, a de cima). A gestão é um dos níveis de quem escala: sem escalar, nem se pergunta pela gestão.
    const unidades = [...new Set(permutas.map((p) => p.unidade.id))];
    const hoje = hojeRecife();
    const nivel = new Map(
      await Promise.all(
        unidades.map(async (u) => {
          const podeEscalar = await temPapel(dep.banco, c.get('usuarioId'), u, CADASTRO, hoje);
          return [u, { podeEscalar, podeDecidir: podeEscalar && (await temPapel(dep.banco, c.get('usuarioId'), u, GESTAO, hoje)) }] as const;
        }),
      ),
    );
    return c.json(permutas.map((p) => ({ ...p, ...nivel.get(p.unidade.id)! })));
  });

  // ---- O militar pede e o colega aceita (6.86): rotas da própria pessoa; o que vale é ser o militar da conta, e não ter nível de acesso ----

  const MSG_NAO_E_MILITAR = 'Esta conta não é de um militar.';
  const MSG_NAO_E_SEU = 'Este serviço não é seu.';
  const militarDaConta = async (c: Context<AmbienteApi>): Promise<string | null> =>
    (await dep.banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1 and ativo', [c.get('usuarioId')])).rows[0]?.militar_id ?? null;

  /** As permutas em que o militar é uma das pontas, no mês pedido (sem `mes`, todas). */
  r.get('/minhas-permutas', async (c) => {
    const militarId = await militarDaConta(c);
    if (!militarId) return c.json({ erro: MSG_NAO_E_MILITAR }, 404);
    const mes = c.req.query('mes');
    if (mes !== undefined && !Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido.' }, 400);
    return c.json(await minhasPermutas(dep.banco, militarId, mes ?? null));
  });

  /** O caminho 2A (6.140.1): todos os serviços que podem trocar com um serviço do militar da conta, com o militar de cada um; sem nenhum, o porquê. */
  r.get('/permutas/opcoes/:alocacaoId/lista', async (c) => {
    const militarId = await militarDaConta(c);
    if (!militarId) return c.json({ erro: MSG_NAO_E_MILITAR }, 404);
    const alocacao = Id.safeParse(c.req.param('alocacaoId'));
    if (!alocacao.success) return c.json({ erro: 'Serviço não encontrado.' }, 404);
    try {
      const dono = await militarDaAlocacao(dep.banco, alocacao.data);
      if (!dono) return c.json({ erro: 'Serviço não encontrado.' }, 404);
      if (dono !== militarId) return c.json({ erro: MSG_NAO_E_SEU }, 403);
      return c.json(await comUsuario(dep.banco, c.get('usuarioId'), (tx) => servicosQuePodemTrocar(tx, alocacao.data, hojeRecife())));
    } catch (e) {
      return resposta(c, e);
    }
  });

  /** Os militares com serviço que pode trocar com um serviço do militar da conta (e, do militar pedido, os serviços). */
  r.get('/minhas-permutas/opcoes', async (c) => {
    const militarId = await militarDaConta(c);
    if (!militarId) return c.json({ erro: MSG_NAO_E_MILITAR }, 404);
    const alocacao = Id.safeParse(c.req.query('alocacaoId'));
    const outro = c.req.query('militarId') === undefined ? null : Id.safeParse(c.req.query('militarId'));
    if (!alocacao.success || (outro && !outro.success)) return c.json({ erro: 'Serviço inválido.' }, 400);
    try {
      const dono = await militarDaAlocacao(dep.banco, alocacao.data);
      if (!dono) return c.json({ erro: 'Serviço não encontrado.' }, 404);
      if (dono !== militarId) return c.json({ erro: MSG_NAO_E_SEU }, 403);
      return c.json(await comUsuario(dep.banco, c.get('usuarioId'), (tx) => opcoesDoPedido(tx, alocacao.data, outro?.success ? outro.data : null, hojeRecife())));
    } catch (e) {
      return resposta(c, e);
    }
  });

  /** O militar pede: o serviço dele precisa ser dele. O pedido espera sempre o aceite do outro militar (RN-88). */
  r.post('/minhas-permutas', async (c) => {
    const militarId = await militarDaConta(c);
    if (!militarId) return c.json({ erro: MSG_NAO_E_MILITAR }, 404);
    const corpo = await lerCorpo(c, PedidoDePermuta);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    try {
      const dono = await militarDaAlocacao(dep.banco, d.minhaAlocacao);
      if (!dono) return c.json({ erro: 'Serviço não encontrado.' }, 404);
      if (dono !== militarId) return c.json({ erro: MSG_NAO_E_SEU }, 403);
      const permuta = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        const nova = await registrar(tx, { alocacaoA: d.minhaAlocacao, alocacaoB: d.alocacaoDoColega, motivo: d.motivo }, c.get('usuarioId'), 'militar');
        return (await comoMinha(tx, [nova], militarId))[0]!;
      });
      return c.json(permuta, 201);
    } catch (e) {
      return resposta(c, e);
    }
  });

  /** Aceitar e recusar: só o militar que recebeu o pedido (nem quem pediu, nem o gestor). */
  const doColega = (acao: 'aceitar' | 'recusar') => async (c: Context<AmbienteApi>) => {
    const militarId = await militarDaConta(c);
    if (!militarId) return c.json({ erro: MSG_NAO_E_MILITAR }, 404);
    const id = c.req.param('id') ?? '';
    if (!Id.safeParse(id).success) return c.json({ erro: 'Permuta não encontrada.' }, 404);
    try {
      const partes = await partesDoPedido(dep.banco, id);
      if (!partes) return c.json({ erro: 'Permuta não encontrada.' }, 404);
      if (partes.colegaId !== militarId) return c.json({ erro: 'Só o militar que recebeu o pedido aceita ou recusa.' }, 403);
      const permuta = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        const feita = acao === 'aceitar' ? await aceitar(tx, id) : await recusarPeloColega(tx, id, c.get('usuarioId'));
        return (await comoMinha(tx, [feita], militarId))[0]!;
      });
      return c.json(permuta);
    } catch (e) {
      return resposta(c, e);
    }
  };
  r.post('/minhas-permutas/:id/aceitar', doColega('aceitar'));
  r.post('/minhas-permutas/:id/recusar', doColega('recusar'));

  /** Cancelar (6.109): só quem pediu, e só antes de autorizada. */
  r.post('/minhas-permutas/:id/cancelar', async (c) => {
    const militarId = await militarDaConta(c);
    if (!militarId) return c.json({ erro: MSG_NAO_E_MILITAR }, 404);
    const id = c.req.param('id');
    if (!Id.safeParse(id).success) return c.json({ erro: 'Permuta não encontrada.' }, 404);
    try {
      const partes = await partesDoPedido(dep.banco, id);
      if (!partes) return c.json({ erro: 'Permuta não encontrada.' }, 404);
      if (partes.pediuId !== militarId) return c.json({ erro: 'Só quem pediu cancela o pedido.' }, 403);
      const permuta = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => (await comoMinha(tx, [await cancelar(tx, id, c.get('usuarioId'))], militarId))[0]!);
      return c.json(permuta);
    } catch (e) {
      return resposta(c, e);
    }
  });

  // ---- O mural de ofertas (6.140.2): também rotas da própria pessoa ----

  /** As ofertas que o militar da conta pode atender, as que ele publicou e as respostas que ele deu (com `so=ofertas`, só as primeiras). */
  r.get('/minhas-permutas/mural', async (c) => {
    const militarId = await militarDaConta(c);
    if (!militarId) return c.json({ erro: MSG_NAO_E_MILITAR }, 404);
    const hoje = hojeRecife();
    try {
      return c.json(await comUsuario(dep.banco, c.get('usuarioId'), (tx) => lerMural(tx, militarId, hoje, c.req.query('so') === 'ofertas')));
    } catch (e) {
      return resposta(c, e);
    }
  });

  /** Publicar e responder: o serviço precisa ser do militar da conta. */
  const comServicoMeu = async (c: Context<AmbienteApi>, alocacaoId: string, fazer: (tx: Consulta, militarId: string) => Promise<{ id: string }>) => {
    const militarId = await militarDaConta(c);
    if (!militarId) return c.json({ erro: MSG_NAO_E_MILITAR }, 404);
    try {
      const dono = await militarDaAlocacao(dep.banco, alocacaoId);
      if (!dono) return c.json({ erro: 'Serviço não encontrado.' }, 404);
      if (dono !== militarId) return c.json({ erro: MSG_NAO_E_SEU }, 403);
      return c.json(await comUsuario(dep.banco, c.get('usuarioId'), (tx) => fazer(tx, militarId)), 201);
    } catch (e) {
      return resposta(c, e);
    }
  };

  r.post('/minhas-permutas/mural', async (c) => {
    const corpo = await lerCorpo(c, NovaOferta);
    if (!corpo.ok) return corpo.resposta;
    return comServicoMeu(c, corpo.dados.alocacaoId, (tx, militarId) => publicar(tx, corpo.dados.alocacaoId, corpo.dados.motivo, militarId, hojeRecife()));
  });

  r.post('/minhas-permutas/mural/:id/responder', async (c) => {
    const id = c.req.param('id');
    if (!Id.safeParse(id).success) return c.json({ erro: 'Oferta não encontrada.' }, 404);
    const corpo = await lerCorpo(c, RespostaDeOferta);
    if (!corpo.ok) return corpo.resposta;
    return comServicoMeu(c, corpo.dados.alocacaoId, (tx, militarId) => responder(tx, id, corpo.dados.alocacaoId, militarId, hojeRecife()));
  });

  /** Escolher e retirar: só quem publicou. */
  const dePublicador = async (c: Context<AmbienteApi>, soEle: string, fazer: (tx: Consulta, id: string, militarId: string) => Promise<unknown>) => {
    const militarId = await militarDaConta(c);
    if (!militarId) return c.json({ erro: MSG_NAO_E_MILITAR }, 404);
    const id = c.req.param('id') ?? '';
    if (!Id.safeParse(id).success) return c.json({ erro: 'Oferta não encontrada.' }, 404);
    try {
      const publicador = await publicadorDaOferta(dep.banco, id);
      if (!publicador) return c.json({ erro: 'Oferta não encontrada.' }, 404);
      if (publicador !== militarId) return c.json({ erro: soEle }, 403);
      return c.json(await comUsuario(dep.banco, c.get('usuarioId'), (tx) => fazer(tx, id, militarId)));
    } catch (e) {
      return resposta(c, e);
    }
  };

  r.post('/minhas-permutas/mural/:id/escolher', async (c) => {
    const corpo = await lerCorpo(c, EscolhaDaResposta);
    if (!corpo.ok) return corpo.resposta;
    return dePublicador(c, 'Só quem publicou escolhe.', async (tx, id, militarId) => (await comoMinha(tx, [await escolher(tx, id, corpo.dados.respostaId, militarId, hojeRecife(), c.get('usuarioId'))], militarId))[0]!);
  });
  r.post('/minhas-permutas/mural/:id/retirar', (c) => dePublicador(c, 'Só quem publicou retira.', async (tx, id, militarId) => {
    await retirar(tx, id, militarId);
    return { ok: true };
  }));

  return r;
}
