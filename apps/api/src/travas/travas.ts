// A trava do tema (6.98.2): a unidade de cima trava um assunto da configuração para as de baixo. A trava vale para as unidades ESTRITAMENTE abaixo da dona, nunca para ela, e o administrador
// nunca é travado. Quem trava: o administrador, a gestão da unidade ou de uma acima e a gestão de uma unidade com a competência do assunto sobre ela (o assessor); o auxiliar não trava.
import { ASSUNTOS_DA_CONFIGURACAO, COMPETENCIA_DO_ASSUNTO, MSG_TRAVADO, NovaTrava, type AssuntoDaConfiguracao, type TravaDoAssunto } from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, ehAdministrador, exigirPapel, exigirSessao, GESTAO, podeNoAssunto, temPapel, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';

/**
 * Os assuntos que cada importação por planilha grava (a rota `/importacao/:cadastro`): a trava de qualquer um deles a recusa. O Pecúlio não é configuração e não está aqui. A importação das
 * configurações pode trazer o ciclo do Pronto, por isso vale também a trava de Equipes.
 */
export const ASSUNTOS_DA_IMPORTACAO: Record<string, AssuntoDaConfiguracao[]> = {
  'servicos-escalas': ['servicos', 'escalas'],
  guarnicoes: ['guarnicoes', 'funcoes'],
  configuracoes: ['regras', 'equipes'],
  feriados: ['feriados'],
  cotas: ['cotas'],
};

export const MSG_SO_O_GESTOR_TRAVA = 'Só o gestor trava a configuração.';
const MSG_JA_TRAVADO = 'Este assunto já está travado nesta unidade.';
const MSG_NAO_TRAVADO = 'Este assunto não está travado nesta unidade.';
const MSG_SO_ITENS = 'Só serviços, guarnições e escalas se travam item a item.';
const MSG_ITEM_DE_OUTRA = 'Este cadastro não é desta unidade.';
const MSG_ITEM_JA_TRAVADO = 'Este item já está travado.';
const MSG_ITEM_NAO_TRAVADO = 'Este item não está travado.';
const MSG_TEMA_TRAVADO = 'O tema inteiro já está travado nesta unidade.';
const MSG_NENHUM_FORA = 'Com o tema travado, nenhum item fica de fora. Tire a trava do tema primeiro.';
/** A tabela dos assuntos que se travam item a item (6.98.6). */
const TABELA_DO_ITEM: Partial<Record<AssuntoDaConfiguracao, 'servico' | 'modelo_guarnicao' | 'escala'>> = { servicos: 'servico', guarnicoes: 'modelo_guarnicao', escalas: 'escala' };

/** Quem pode marcar ou tirar a trava do assunto na unidade: o administrador, a gestão da unidade ou de uma acima, e a gestão de uma unidade com a competência do assunto sobre ela. */
export async function podeTravar(c: Consulta, usuarioId: string, unidadeId: string, assunto: AssuntoDaConfiguracao, hoje: string): Promise<boolean> {
  if (await ehAdministrador(c, usuarioId, hoje)) return true;
  if (await temPapel(c, usuarioId, unidadeId, GESTAO, hoje)) return true;
  const competencia = COMPETENCIA_DO_ASSUNTO[assunto];
  return competencia !== null && (await podeNoAssunto(c, usuarioId, competencia, { unidadeId }, hoje, GESTAO));
}

/** Pode travar algum assunto nesta unidade? (Regras vale pela hierarquia e por Escalas; o Cronograma, por Instrução.) */
async function podeTravarAlgum(c: Consulta, usuarioId: string, unidadeId: string): Promise<boolean> {
  const hoje = hojeRecife();
  return (await podeTravar(c, usuarioId, unidadeId, 'regras', hoje)) || (await podeTravar(c, usuarioId, unidadeId, 'cronograma', hoje));
}

/** A trava ativa do assunto numa unidade estritamente acima de `unidadeId`; havendo mais de uma, a mais alta. */
export async function travaDoTema(c: Consulta, unidadeId: string, assunto: AssuntoDaConfiguracao, hoje: string): Promise<{ unidadeId: string; rotulo: string } | null> {
  const dona = (
    await c.query<{ id: string; sigla: string }>(
      `select a.id, a.sigla from trava t join unidade a on a.id = t.unidade_id join unidade u on u.id = $1
        where t.assunto = $2 and t.item_id is null and t.retirada_em is null and a.caminho @> u.caminho and a.id <> u.id
        order by nlevel(a.caminho) limit 1`,
      [unidadeId, assunto],
    )
  ).rows[0];
  if (!dona) return null;
  return { unidadeId: dona.id, rotulo: (await rotuloDaLotacao(c, [dona.id], hoje)).get(dona.id) ?? dona.sigla };
}

/** A trava ativa DO ITEM numa unidade estritamente acima de `unidadeId` (6.98.6); havendo mais de uma, a mais alta. A do tema é `travaDoTema`: aqui as duas contam. */
export async function travaDoItem(c: Consulta, unidadeId: string, itemId: string, assunto: AssuntoDaConfiguracao, hoje: string): Promise<{ unidadeId: string; rotulo: string } | null> {
  const dona = (
    await c.query<{ id: string; sigla: string }>(
      `select a.id, a.sigla from trava t join unidade a on a.id = t.unidade_id join unidade u on u.id = $1
        where (t.item_id = $2 or (t.item_id is null and t.assunto = $3)) and t.retirada_em is null and a.caminho @> u.caminho and a.id <> u.id
        order by nlevel(a.caminho) limit 1`,
      [unidadeId, itemId, assunto],
    )
  ).rows[0];
  if (!dona) return null;
  return { unidadeId: dona.id, rotulo: (await rotuloDaLotacao(c, [dona.id], hoje)).get(dona.id) ?? dona.sigla };
}

/** A trava ativa (do item ou do tema) acima de `unidadeId` que começou primeiro: a sigla de quem a marcou e o mês (aaaa-mm, hora de Recife) da marcação. */
export async function travasSobreOItem(c: Consulta, unidadeId: string, itemId: string, assunto: AssuntoDaConfiguracao): Promise<{ sigla: string; marcadaNoMes: string } | null> {
  const { rows } = await c.query<{ sigla: string; mes: string }>(
    `select a.sigla, to_char(t.marcada_em at time zone 'America/Recife', 'YYYY-MM') as mes from trava t join unidade a on a.id = t.unidade_id join unidade u on u.id = $1
      where (t.item_id = $2 or (t.item_id is null and t.assunto = $3)) and t.retirada_em is null and a.caminho @> u.caminho and a.id <> u.id
      order by mes, nlevel(a.caminho) limit 1`,
    [unidadeId, itemId, assunto],
  );
  return rows[0] ? { sigla: rows[0].sigla, marcadaNoMes: rows[0].mes } : null;
}

/** Como `exigirSemTrava`, para uma rota que mexe com um item: recusa também a trava do item. */
export async function exigirItemSemTrava(c: Context<AmbienteApi>, unidadeId: string, itemId: string, assunto: AssuntoDaConfiguracao): Promise<Response | null> {
  const banco = c.get('banco');
  const hoje = hojeRecife();
  if (await ehAdministrador(banco, c.get('usuarioId'), hoje)) return null;
  const trava = await travaDoItem(banco, unidadeId, itemId, assunto, hoje);
  return trava ? c.json({ erro: MSG_TRAVADO(trava.rotulo) }, 409) : null;
}

/** O item criado numa unidade que travou o tema inteiro nasce com a trava própria, marcada por quem travou o tema (decisão 15 da ideia). */
export async function travarSeOTemaEstiver(tx: Consulta, assunto: AssuntoDaConfiguracao, unidadeId: string, itemId: string): Promise<void> {
  await tx.query(
    `insert into trava (assunto, unidade_id, item_id, marcada_por)
     select assunto, unidade_id, $3, marcada_por from trava where unidade_id = $1 and assunto = $2 and item_id is null and retirada_em is null`,
    [unidadeId, assunto, itemId],
  );
}

/** As conferências comuns a marcar e a tirar a trava de um item: o assunto, o dono e o tema. */
async function recusaDoItem(c: Context<AmbienteApi>, banco: Banco, unidadeId: string, assunto: AssuntoDaConfiguracao, itemId: string, msgDoTema: string): Promise<Response | null> {
  const tabela = TABELA_DO_ITEM[assunto];
  if (!tabela) return c.json({ erro: MSG_SO_ITENS }, 400);
  const daUnidade = (await banco.query(`select 1 from ${tabela} where id::text = $1 and unidade_id = $2`, [itemId, unidadeId])).rows.length > 0;
  if (!daUnidade) return c.json({ erro: MSG_ITEM_DE_OUTRA }, 400);
  const tema = (await banco.query('select 1 from trava where unidade_id = $1 and assunto = $2 and item_id is null and retirada_em is null', [unidadeId, assunto])).rows.length > 0;
  return tema ? c.json({ erro: msgDoTema }, 409) : null;
}

/** Para as rotas que gravam um assunto: `null` se pode (o administrador, ou sem trava de cima); senão a resposta 409 "Travado por {unidade}.". */
export async function exigirSemTrava(c: Context<AmbienteApi>, unidadeId: string, assunto: AssuntoDaConfiguracao): Promise<Response | null> {
  const banco = c.get('banco');
  const hoje = hojeRecife();
  if (await ehAdministrador(banco, c.get('usuarioId'), hoje)) return null;
  const trava = await travaDoTema(banco, unidadeId, assunto, hoje);
  return trava ? c.json({ erro: MSG_TRAVADO(trava.rotulo) }, 409) : null;
}

export function rotasTravas(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/unidades/:u/travas', '/unidades/:u/travas/*']) r.use(caminho, sessao);
  const existe = async (u: string) => (await dep.banco.query('select 1 from unidade where id::text = $1', [u])).rows.length > 0;

  r.get('/unidades/:u/travas', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    const hoje = hojeRecife();
    const proprias = new Set((await dep.banco.query<{ assunto: string }>('select assunto from trava where unidade_id = $1 and item_id is null and retirada_em is null', [u])).rows.map((x) => x.assunto));
    const lista: TravaDoAssunto[] = [];
    // o administrador nunca é travado: para ele nenhum assunto aparece travado por cima
    const admin = await ehAdministrador(dep.banco, c.get('usuarioId'), hoje);
    for (const assunto of ASSUNTOS_DA_CONFIGURACAO) {
      lista.push({ assunto, travadoPor: admin ? null : await travaDoTema(dep.banco, u, assunto, hoje), travaPropria: proprias.has(assunto), podeTravar: await podeTravar(dep.banco, c.get('usuarioId'), u, assunto, hoje) });
    }
    return c.json(lista);
  });

  r.post('/unidades/:u/travas', async (c) => {
    const u = c.req.param('u');
    if (!(await existe(u))) return c.json({ erro: 'Unidade não encontrada.' }, 404);
    const corpo = await lerCorpo(c, NovaTrava);
    if (!corpo.ok) {
      // quem não trava nada nesta unidade recebe o 403 antes de qualquer conversa sobre o corpo do pedido
      const algum = await podeTravarAlgum(dep.banco, c.get('usuarioId'), u);
      return algum ? corpo.resposta : c.json({ erro: MSG_SO_O_GESTOR_TRAVA }, 403);
    }
    const { assunto, itemId } = corpo.dados;
    if (!(await podeTravar(dep.banco, c.get('usuarioId'), u, assunto, hojeRecife()))) return c.json({ erro: MSG_SO_O_GESTOR_TRAVA }, 403);
    if (itemId) {
      const recusa = await recusaDoItem(c, dep.banco, u, assunto, itemId, MSG_TEMA_TRAVADO);
      if (recusa) return recusa;
      if ((await dep.banco.query('select 1 from trava where item_id = $1 and retirada_em is null', [itemId])).rows.length) return c.json({ erro: MSG_ITEM_JA_TRAVADO }, 409);
      const doItem = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) =>
        (await tx.query<{ id: string }>('insert into trava (assunto, unidade_id, item_id, marcada_por) values ($1, $2, $3, $4) returning id', [assunto, u, itemId, c.get('usuarioId')])).rows[0]!.id,
      );
      return c.json({ id: doItem, assunto, itemId }, 201);
    }
    const ja = (await dep.banco.query('select 1 from trava where unidade_id = $1 and assunto = $2 and item_id is null and retirada_em is null', [u, assunto])).rows.length > 0;
    if (ja) return c.json({ erro: MSG_JA_TRAVADO }, 409);
    const id = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) =>
      (await tx.query<{ id: string }>('insert into trava (assunto, unidade_id, marcada_por) values ($1, $2, $3) returning id', [assunto, u, c.get('usuarioId')])).rows[0]!.id,
    );
    return c.json({ id, assunto }, 201);
  });

  r.delete('/unidades/:u/travas/:assunto', async (c) => {
    const u = c.req.param('u');
    const assunto = c.req.param('assunto');
    if (!(await existe(u))) return c.json({ erro: 'Unidade não encontrada.' }, 404);
    if (!(ASSUNTOS_DA_CONFIGURACAO as readonly string[]).includes(assunto)) {
      const algum = await podeTravarAlgum(dep.banco, c.get('usuarioId'), u);
      return algum ? c.json({ erro: 'Escolha um assunto da lista.' }, 400) : c.json({ erro: MSG_SO_O_GESTOR_TRAVA }, 403);
    }
    if (!(await podeTravar(dep.banco, c.get('usuarioId'), u, assunto as AssuntoDaConfiguracao, hojeRecife()))) return c.json({ erro: MSG_SO_O_GESTOR_TRAVA }, 403);
    const itemId = c.req.query('item');
    if (itemId !== undefined) {
      const recusa = await recusaDoItem(c, dep.banco, u, assunto as AssuntoDaConfiguracao, itemId, MSG_NENHUM_FORA);
      if (recusa) return recusa;
      const saiu = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) =>
        (await tx.query('update trava set retirada_por = $3, retirada_em = now() where unidade_id = $1 and item_id = $2 and retirada_em is null returning id', [u, itemId, c.get('usuarioId')])).rows.length,
      );
      return saiu ? c.json({ assunto, itemId }) : c.json({ erro: MSG_ITEM_NAO_TRAVADO }, 404);
    }
    const tirou = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) =>
      (await tx.query('update trava set retirada_por = $3, retirada_em = now() where unidade_id = $1 and assunto = $2 and item_id is null and retirada_em is null returning id', [u, assunto, c.get('usuarioId')])).rows.length,
    );
    return tirou ? c.json({ assunto }) : c.json({ erro: MSG_NAO_TRAVADO }, 404);
  });

  return r;
}
