// As rotas do pedido de atualização da ficha (6.116): o pedido do militar (`/eu/ficha/pedido`), a fila e as decisões de quem cuida do Pecúlio e as seções que o militar edita (por unidade).
import { AprovacaoDeCampoDoPedido, MSG_PEDIDO_MUDOU, MSG_SEM_PECULIO, NovaSecaoEditavel, PedidoDeAtualizacao, RecusaDeCampoDoPedido, type EdicaoMilitar, type SecaoDoPedido } from 'contratos';
import { Hono, type Context } from 'hono';
import { exigirSessao, podeNoAssunto, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { aplicarEdicaoDaFicha, respostaDaEdicaoRecusada } from '../cadastros/edicao-da-ficha.ts';
import { exigirPapelNoRegistro } from '../cadastros/militares.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';
import { iguais, type Json } from './campos.ts';
import { assumirAnalise, darCiente, definirSecaoEditavel, filaDaUnidade, largarAnalise, lerPedido, lerPedidoNaFila, meuPedido, militarDaConta, pedidoNaFicha, pedirAtualizacao, podeDecidirDe, RecusaDoPedido, secoesDaUnidade, semDadosPessoais } from './pedidos.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MSG_SEM_MILITAR = 'Esta conta não é de um militar.';
const MSG_JA_DECIDIDO = 'Este campo já foi decidido.';
const MSG_CAMPO_NAO_ACHADO = 'Campo do pedido não encontrado.';
const MSG_CAMPO_NAO_E_SEU = 'Este campo não é do seu pedido.';
const MSG_AINDA_NAO_DECIDIDO = 'Este campo ainda não foi decidido.';
const MSG_PROCESSO_DO_VOLUNTARIADO = 'Escreva o número do processo.';
const MSG_UNIDADE = 'Unidade não encontrada.';
/** As mensagens do banco para a gravação de um campo aprovado (a matrícula não entra: ela nunca é pedida). */
const MSG_DO_BANCO = { '23505': 'Já existe um cadastro com esse valor.', '23503': 'Não dá para gravar: o cadastro já está em uso.' };

type Ctx = Context<AmbienteApi>;

export function rotasPedidosDaFicha(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/eu/ficha/pedido', '/eu/ficha/pedido/*', '/unidades/:u/pedidos-da-ficha', '/unidades/:u/secoes-editaveis', '/pedidos-da-ficha/*', '/militares/:id/pedido-da-ficha']) r.use(caminho, sessao);

  /** O 403 de quem não cuida do Pecúlio da unidade (404 se a unidade não existe). */
  async function exigirPeculioNaUnidade(c: Ctx, unidadeId: string): Promise<Response | null> {
    const existe = UUID.test(unidadeId) && (await dep.banco.query('select 1 from unidade where id = $1', [unidadeId])).rows.length > 0;
    if (!existe) return c.json({ erro: MSG_UNIDADE }, 404);
    return (await podeNoAssunto(dep.banco, c.get('usuarioId'), 'peculio', { unidadeId }, hojeRecife())) ? null : c.json({ erro: MSG_SEM_PECULIO }, 403);
  }

  // o que o militar vê: as seções que edita, o pedido que espera, o último concluído e se há resultado que ele ainda não viu
  r.get('/eu/ficha/pedido', async (c) => {
    const militarId = await militarDaConta(dep.banco, c.get('usuarioId'));
    if (!militarId) return c.json({ erro: MSG_SEM_MILITAR }, 404);
    return c.json(await meuPedido(dep.banco, militarId, hojeRecife()));
  });

  // "Pedir atualização": só os campos que mudaram, conferidos pelas regras da ficha; junta ao pedido que espera (201 quando abre um, 200 quando junta, 204 quando o pedido deixou de ter o que pedir)
  r.post('/eu/ficha/pedido', async (c) => {
    const militarId = await militarDaConta(dep.banco, c.get('usuarioId'));
    if (!militarId) return c.json({ erro: MSG_SEM_MILITAR }, 404);
    const corpo = await lerCorpo(c, PedidoDeAtualizacao);
    if (!corpo.ok) return corpo.resposta;
    try {
      const resultado = await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
        pedirAtualizacao(tx, militarId, corpo.dados.campos.map((x) => ({ ...x, valor: x.valor as Json })), hojeRecife()),
      );
      if (!resultado.pedido) return c.body(null, 204);
      return c.json(resultado.pedido, resultado.criado ? 201 : 200);
    } catch (e) {
      if (e instanceof RecusaDoPedido) return c.json(e.corpo, e.status);
      throw e;
    }
  });

  // "Ciente" (6.127): o militar viu a decisão de um campo (aprovado ou recusado) e tira a marca daquele campo; o aviso da tela inicial fica até o último ciente
  r.post('/eu/ficha/pedido/campos/:id/ciente', async (c) => {
    const militarId = await militarDaConta(dep.banco, c.get('usuarioId'));
    if (!militarId) return c.json({ erro: MSG_SEM_MILITAR }, 404);
    const id = c.req.param('id') ?? '';
    const achado = UUID.test(id)
      ? (await dep.banco.query<{ militar_id: string; situacao: string }>('select p.militar_id, pc.situacao from pedido_campo pc join pedido_de_atualizacao p on p.id = pc.pedido_id where pc.id = $1', [id])).rows[0]
      : undefined;
    if (!achado) return c.json({ erro: MSG_CAMPO_NAO_ACHADO }, 404);
    if (achado.militar_id !== militarId) return c.json({ erro: MSG_CAMPO_NAO_E_SEU }, 403);
    if (achado.situacao === 'pendente') return c.json({ erro: MSG_AINDA_NAO_DECIDIDO }, 409);
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) => darCiente(tx, id));
    return c.body(null, 204);
  });

  // a fila de quem cuida do Pecúlio: os pedidos aguardando dos militares da unidade e de baixo que a pessoa cuida
  r.get('/unidades/:u/pedidos-da-ficha', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPeculioNaUnidade(c, u);
    if (negado) return negado;
    return c.json(await filaDaUnidade(dep.banco, c.get('usuarioId'), u, hojeRecife()));
  });

  /** O militar dono do campo `id` e a seção dele (undefined se o campo não existe). */
  async function donoDoCampo(id: string): Promise<{ militar_id: string; secao: SecaoDoPedido } | undefined> {
    return UUID.test(id)
      ? (await dep.banco.query<{ militar_id: string; secao: SecaoDoPedido }>('select p.militar_id, pc.secao from pedido_campo pc join pedido_de_atualizacao p on p.id = pc.pedido_id where pc.id = $1', [id])).rows[0]
      : undefined;
  }

  /**
   * Decide um campo (aprovar grava na ficha pela mesma função da edição do Pecúlio, com a mesma auditoria; recusar guarda o motivo). Quando todos os campos do pedido estão decididos, o pedido conclui.
   * Devolve o pedido com a situação nova. Um valor que a ficha já não aceita (CPF que passou a ser de outro, e-mail repetido) volta como na edição da ficha, e o campo segue pendente.
   */
  async function decidir(c: Ctx, acao: 'aprovar' | 'recusar') {
    const id = c.req.param('id') ?? '';
    const achado = await donoDoCampo(id);
    if (!achado) return c.json({ erro: MSG_CAMPO_NAO_ACHADO }, 404);
    const hoje = hojeRecife();
    if (!(await podeDecidirDe(dep.banco, c.get('usuarioId'), achado.militar_id, hoje, achado.secao))) return c.json({ erro: MSG_SEM_PECULIO }, 403);
    // a decisão leva o valor que a tela mostrava: se o militar mudou o pedido enquanto a pessoa olhava a fila, ela não decide o que não viu
    let valorVisto: Json;
    let motivo: string | null = null;
    // 6.272: o número do processo que a SP preenche ao aprovar o "sim" do voluntário PJES
    let processoDoVoluntariado: string | null = null;
    if (acao === 'recusar') {
      const corpo = await lerCorpo(c, RecusaDeCampoDoPedido);
      if (!corpo.ok) return corpo.resposta;
      valorVisto = corpo.dados.valor as Json;
      motivo = corpo.dados.motivo;
    } else {
      const corpo = await lerCorpo(c, AprovacaoDeCampoDoPedido);
      if (!corpo.ok) return corpo.resposta;
      valorVisto = corpo.dados.valor as Json;
      processoDoVoluntariado = corpo.dados.processo ?? null;
    }
    let edicao: EdicaoMilitar = {};
    try {
      const pedido = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        // a mesma ordem de trava do pedido do militar (militar, pedido, campo): pedir e decidir ao mesmo tempo não se travam um ao outro; o valor só é lido depois das travas
        await tx.query('select id from militar where id = $1 for update', [achado.militar_id]);
        const pai = (await tx.query<{ pedido_id: string }>('select pedido_id from pedido_campo where id = $1', [id])).rows[0];
        if (!pai) throw new RecusaDoPedido(404, { erro: MSG_CAMPO_NAO_ACHADO });
        await tx.query('select id from pedido_de_atualizacao where id = $1 for update', [pai.pedido_id]);
        const linha = (await tx.query<{ pedido_id: string; campo: string; valor_pedido: Json; situacao: string }>(
          'select pc.pedido_id, pc.campo, pc.valor_pedido, pc.situacao from pedido_campo pc where pc.id = $1 for update', [id])).rows[0];
        if (!linha) throw new RecusaDoPedido(404, { erro: MSG_CAMPO_NAO_ACHADO });
        if (linha.situacao !== 'pendente') throw new RecusaDoPedido(409, { erro: MSG_JA_DECIDIDO });
        if (!iguais(valorVisto, linha.valor_pedido)) throw new RecusaDoPedido(409, { erro: MSG_PEDIDO_MUDOU });
        if (acao === 'aprovar') {
          // o voluntário PJES: "sim" pede o número do processo (a SP o preenche aqui); "não" não mexe nele. O aprovado vale na hora e sai "Conferido" por quem aprovou (a edição da ficha desmarca o Conferido, e a marca volta logo depois)
          const doVoluntariado = linha.campo === 'voluntarioPjes';
          if (doVoluntariado && linha.valor_pedido === true && !processoDoVoluntariado) throw new RecusaDoPedido(400, { erro: MSG_PROCESSO_DO_VOLUNTARIADO, campos: { processo: MSG_PROCESSO_DO_VOLUNTARIADO } });
          edicao = (doVoluntariado && linha.valor_pedido === true ? { voluntarioPjes: true, voluntarioPjesProcesso: processoDoVoluntariado } : { [linha.campo]: linha.valor_pedido }) as EdicaoMilitar;
          await aplicarEdicaoDaFicha(tx, achado.militar_id, edicao);
          if (doVoluntariado) await tx.query('update militar set voluntario_pjes_conferido = true, voluntario_pjes_conferido_por = $2, voluntario_pjes_conferido_em = now() where id = $1', [achado.militar_id, c.get('usuarioId')]);
        }
        await tx.query(
          `update pedido_campo set situacao = $2, motivo = $3, decidido_por = $4, decidido_em = now(), analisando_por = null, analisando_desde = null where id = $1`,
          [id, acao === 'aprovar' ? 'aprovado' : 'recusado', motivo, c.get('usuarioId')],
        );
        const { rows } = await tx.query<{ pendentes: number }>("select count(*) filter (where situacao = 'pendente')::int as pendentes from pedido_campo where pedido_id = $1", [linha.pedido_id]);
        if (rows[0]!.pendentes === 0) await tx.query("update pedido_de_atualizacao set situacao = 'concluido', concluido_em = now() where id = $1", [linha.pedido_id]);
        return lerPedido(tx, linha.pedido_id);
      });
      // quem só decide as Habilitações (as Escalas) não recebe os Dados pessoais do pedido, nem pela resposta
      return c.json(pedido && !(await podeDecidirDe(dep.banco, c.get('usuarioId'), achado.militar_id, hoje, 'dados_pessoais')) ? semDadosPessoais(pedido) : pedido);
    } catch (e) {
      if (e instanceof RecusaDoPedido) return c.json(e.corpo, e.status);
      return respostaDaEdicaoRecusada(c, dep.banco, e, achado.militar_id, edicao, MSG_DO_BANCO);
    }
  }
  r.post('/pedidos-da-ficha/campos/:id/aprovar', (c) => decidir(c, 'aprovar'));
  r.post('/pedidos-da-ficha/campos/:id/recusar', (c) => decidir(c, 'recusar'));

  /**
   * "Assumir" e "Largar" a análise de um campo (6.127): só um sinal para o setor ("Em análise por … desde …"); não trava os outros nem decide nada, e quem tem o Pecúlio do militar pode assumir o que outra
   * pessoa assumiu (troca quem analisa; com duas pessoas ao mesmo tempo, fica a última). Largar só tira o que é de quem larga. Só vale no campo que ainda espera (409 no decidido). Devolve o pedido na forma da fila.
   * A mesma ordem de trava da decisão (militar, pedido, campo).
   */
  async function analisar(c: Ctx, acao: 'assumir' | 'largar') {
    const id = c.req.param('id') ?? '';
    const achado = await donoDoCampo(id);
    if (!achado) return c.json({ erro: MSG_CAMPO_NAO_ACHADO }, 404);
    const hoje = hojeRecife();
    if (!(await podeDecidirDe(dep.banco, c.get('usuarioId'), achado.militar_id, hoje, achado.secao))) return c.json({ erro: MSG_SEM_PECULIO }, 403);
    try {
      const pedido = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await tx.query('select id from militar where id = $1 for update', [achado.militar_id]);
        const pai = (await tx.query<{ pedido_id: string }>('select pedido_id from pedido_campo where id = $1', [id])).rows[0];
        if (!pai) throw new RecusaDoPedido(404, { erro: MSG_CAMPO_NAO_ACHADO });
        await tx.query('select id from pedido_de_atualizacao where id = $1 for update', [pai.pedido_id]);
        const linha = (await tx.query<{ situacao: string }>('select situacao from pedido_campo where id = $1 for update', [id])).rows[0];
        if (!linha) throw new RecusaDoPedido(404, { erro: MSG_CAMPO_NAO_ACHADO });
        if (linha.situacao !== 'pendente') throw new RecusaDoPedido(409, { erro: MSG_JA_DECIDIDO });
        await (acao === 'assumir' ? assumirAnalise : largarAnalise)(tx, id, c.get('usuarioId'));
        return lerPedidoNaFila(tx, pai.pedido_id, hoje);
      });
      return c.json(pedido && !(await podeDecidirDe(dep.banco, c.get('usuarioId'), achado.militar_id, hoje, 'dados_pessoais')) ? semDadosPessoais(pedido) : pedido);
    } catch (e) {
      if (e instanceof RecusaDoPedido) return c.json(e.corpo, e.status);
      throw e;
    }
  }
  r.post('/pedidos-da-ficha/campos/:id/assumir', (c) => analisar(c, 'assumir'));
  r.post('/pedidos-da-ficha/campos/:id/largar', (c) => analisar(c, 'largar'));

  // o pedido do militar na ficha (6.130): o que espera e, por seção, se a pessoa decide; a porta é a da ficha. As Escalas veem o pedido e decidem só as habilitações (item 144)
  r.get('/militares/:id/pedido-da-ficha', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id, ['peculio', 'escalas']);
    if (negado) return negado;
    return c.json(await pedidoNaFicha(dep.banco, c.get('usuarioId'), id, hojeRecife()));
  });

  // as seções que o militar edita, por unidade (a mais próxima na hierarquia vale): ler e marcar é de quem cuida do Pecúlio da unidade
  r.get('/unidades/:u/secoes-editaveis', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPeculioNaUnidade(c, u);
    if (negado) return negado;
    return c.json(await secoesDaUnidade(dep.banco, u));
  });
  r.put('/unidades/:u/secoes-editaveis', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPeculioNaUnidade(c, u);
    if (negado) return negado;
    const corpo = await lerCorpo(c, NovaSecaoEditavel);
    if (!corpo.ok) return corpo.resposta;
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) => definirSecaoEditavel(tx, u, corpo.dados.secao, corpo.dados.editavel, c.get('usuarioId')));
    return c.json(await secoesDaUnidade(dep.banco, u));
  });

  return r;
}
