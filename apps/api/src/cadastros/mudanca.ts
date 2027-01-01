// A mudança de cima (6.98.7): quando a dona muda um serviço, uma guarnição ou uma escala que uma unidade de baixo adaptou, a mudança fica registrada e cada adaptação direta recebe um aviso. O
// padrão é só avisar; forçar é um passo a mais, sobre a última mudança do item.
import { mesParaData, mesPorExtenso, somarMeses, VoltarAUsarAdaptacao, type NaFicha } from 'contratos';
import { Hono } from 'hono';
import { porSigla } from '../arvore.ts';
import { CADASTRO, exigirPapel, exigirSessao, temPapel, unidadeDoRegistro, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';
import { podeTravar, travasSobreOItem } from '../travas/travas.ts';
import { ASSUNTO_DO_HERDAVEL, type Herdavel } from './heranca.ts';
import { CAMINHO, MSG_NAO_E_ADAPTACAO, NAO_ENCONTRADO, ultimoMesLancado } from './itens-adaptaveis.ts';

const MSG_SO_O_GESTOR_FORCA = 'Só o gestor força a mudança. Ela foi avisada às unidades de baixo.';
const MSG_SO_A_ULTIMA = 'Só a última mudança do item pode ser forçada.';
const MSG_JA_FORCADA = 'Esta mudança já foi forçada.';
const MSG_NAO_GUARDADA = 'Esta adaptação não está guardada.';
const MSG_VOLTA_NO_MES = 'A adaptação volta a valer a partir deste mês ou de um mês seguinte.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TABELA = { servicos: 'servico', guarnicoes: 'modelo_guarnicao', escalas: 'escala' } as const;

type Mudanca = { id: string; assunto: keyof typeof TABELA; item_id: string; unidade_id: string; modo: 'avisar' | 'forcar' };

const ultimaDoItem = async (c: Consulta, itemId: string) =>
  (await c.query<{ id: string; o_que: string[]; dia: string; modo: string }>(
    `select id, o_que, to_char(feita_em at time zone 'America/Recife', 'YYYY-MM-DD') as dia, modo from mudanca_de_cima where item_id = $1 order by feita_em desc, id desc limit 1`,
    [itemId],
  )).rows[0];

/**
 * Registra o que a gravação mudou no item (`oQue`, como a tela diz) e avisa as adaptações diretas dele que ainda valem ou vão valer. Sem nenhuma, não grava nada. As gravações da mesma pessoa, no mesmo
 * item e no mesmo dia (hora de Recife) somam numa mudança só, enquanto ela não for forçada, e o aviso volta a não lido. Chame dentro da transação da gravação, depois de ela dar certo.
 */
export async function registrarMudanca(tx: Consulta, tipo: Herdavel, itemId: string, oQue: string, usuarioId: string): Promise<void> {
  const agora = new Date();
  const hoje = hojeRecife(agora);
  const copias = (
    await tx.query<{ id: string; unidade_id: string }>(`select id, unidade_id from ${tipo} where adapta_id = $1 and (adaptacao_ate is null or adaptacao_ate >= $2::date)`, [itemId, mesParaData(hoje.slice(0, 7))])
  ).rows;
  if (!copias.length) return;
  const doDia = (
    await tx.query<{ id: string }>(
      `select id from mudanca_de_cima where item_id = $1 and feita_por = $2 and modo = 'avisar' and (feita_em at time zone 'America/Recife')::date = $3::date order by feita_em desc limit 1`,
      [itemId, usuarioId, hoje],
    )
  ).rows[0];
  let mudancaId = doDia?.id;
  if (mudancaId) {
    await tx.query('update mudanca_de_cima set o_que = case when $2 = any(o_que) then o_que else array_append(o_que, $2) end, feita_em = $3 where id = $1', [mudancaId, oQue, agora.toISOString()]);
  } else {
    mudancaId = (
      await tx.query<{ id: string }>(
        `insert into mudanca_de_cima (assunto, item_id, unidade_id, o_que, feita_por, feita_em) select $1, x.id, x.unidade_id, array[$3::text], $4, $5 from ${tipo} x where x.id = $2 returning id`,
        [ASSUNTO_DO_HERDAVEL[tipo], itemId, oQue, usuarioId, agora.toISOString()],
      )
    ).rows[0]!.id;
  }
  for (const copia of copias) {
    await tx.query(
      'insert into aviso_de_mudanca (mudanca_id, adaptacao_id, unidade_id) values ($1, $2, $3) on conflict (mudanca_id, adaptacao_id) do update set lido_em = null, lido_por = null',
      [mudancaId, copia.id, copia.unidade_id],
    );
  }
}

/** Força a mudança: trava o item na dona (se o item e o tema ainda não estiverem travados lá) e guarda cada adaptação avisada, a partir do mês seguinte. */
async function forcar(tx: Consulta, m: Mudanca, usuarioId: string): Promise<void> {
  const agora = new Date();
  const desde = mesParaData(somarMeses(hojeRecife(agora).slice(0, 7), 1));
  await tx.query("update mudanca_de_cima set modo = 'forcar', forcada_por = $2, forcada_em = $3 where id = $1", [m.id, usuarioId, agora.toISOString()]);
  await tx.query(
    `insert into trava (assunto, unidade_id, item_id, marcada_por, marcada_em) select $1, $2, $3, $4, $5
      where not exists (select 1 from trava t where t.retirada_em is null and (t.item_id = $3 or (t.item_id is null and t.unidade_id = $2 and t.assunto = $1)))`,
    [m.assunto, m.unidade_id, m.item_id, usuarioId, agora.toISOString()],
  );
  await tx.query(
    `insert into adaptacao_guardada (assunto, adaptacao_id, unidade_id, mudanca_id, desde)
     select $1, x.id, x.unidade_id, a.mudanca_id, $3::date from aviso_de_mudanca a join ${TABELA[m.assunto]} x on x.id = a.adaptacao_id where a.mudanca_id = $2
     on conflict (adaptacao_id) where ate is null do nothing`,
    [m.assunto, m.id, desde],
  );
  // quem já tinha ficado ciente é avisado de novo: agora a mudança é forçada
  await tx.query('update aviso_de_mudanca set lido_em = null, lido_por = null where mudanca_id = $1', [m.id]);
}

/** O que a ficha diz sobre a mudança de cima: na dona, quem adaptou e a última mudança; na cópia lida pela própria unidade, o aviso por ler e a guarda. Só vai o que tem o que dizer. */
export async function mudancaNaFicha(banco: Consulta, usuarioId: string, tipo: Herdavel, id: string, donaId: string, leitorId: string, origemId: string | null): Promise<Pick<NaFicha, 'abaixo' | 'mudancaDeCima' | 'guardadaPorMudanca'>> {
  if (leitorId !== donaId) return {};
  const hoje = hojeRecife();
  const assunto = ASSUNTO_DO_HERDAVEL[tipo];
  const resposta: Pick<NaFicha, 'abaixo' | 'mudancaDeCima' | 'guardadaPorMudanca'> = {};
  const copias = (
    await banco.query<{ sigla: string; guardadaDesde: string | null }>(
      `select u.sigla, (select to_char(g.desde, 'YYYY-MM') from adaptacao_guardada g where g.adaptacao_id = x.id and g.ate is null) as "guardadaDesde"
         from ${tipo} x join unidade u on u.id = x.unidade_id where x.adapta_id = $1 and (x.adaptacao_ate is null or x.adaptacao_ate >= $2::date) order by u.id`,
      [id, mesParaData(hoje.slice(0, 7))],
    )
  ).rows.sort((a, b) => porSigla(a.sigla, b.sigla));
  if (copias.length) {
    const m = await ultimaDoItem(banco, id);
    resposta.abaixo = {
      unidades: copias,
      ultimaMudanca: m ? { id: m.id, oQue: m.o_que, feitaEm: m.dia, forcada: m.modo === 'forcar', podeForcar: m.modo !== 'forcar' && (await podeTravar(banco, usuarioId, donaId, assunto, hoje)) } : null,
    };
  }
  if (!origemId) return resposta;
  const aviso = (
    await banco.query<{ avisoId: string; de: string; oQue: string[]; feitaEm: string; forcada: boolean }>(
      `select a.id as "avisoId", u.sigla as de, m.o_que as "oQue", to_char(m.feita_em at time zone 'America/Recife', 'YYYY-MM-DD') as "feitaEm", m.modo = 'forcar' as forcada
         from aviso_de_mudanca a join mudanca_de_cima m on m.id = a.mudanca_id join unidade u on u.id = m.unidade_id where a.adaptacao_id = $1 and a.lido_em is null order by m.feita_em desc limit 1`,
      [id],
    )
  ).rows[0];
  if (aviso) resposta.mudancaDeCima = aviso;
  const guarda = (await banco.query<{ desde: string }>("select to_char(desde, 'YYYY-MM') as desde from adaptacao_guardada where adaptacao_id = $1 and ate is null", [id])).rows[0];
  if (guarda) {
    const sobre = await travasSobreOItem(banco, donaId, origemId, assunto);
    resposta.guardadaPorMudanca = { desde: guarda.desde, travadaPor: sobre?.sigla ?? null, podeVoltar: !sobre && (await temPapel(banco, usuarioId, donaId, CADASTRO, hoje)) };
  }
  return resposta;
}

export function rotasMudancas(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);

  r.post('/mudancas/:id/forcar', sessao, async (c) => {
    const id = c.req.param('id')!;
    const m = UUID.test(id) ? (await dep.banco.query<Mudanca>('select id, assunto, item_id, unidade_id, modo from mudanca_de_cima where id = $1', [id])).rows[0] : undefined;
    if (!m) return c.json({ erro: 'Mudança não encontrada.' }, 404);
    if (!(await podeTravar(dep.banco, c.get('usuarioId'), m.unidade_id, m.assunto, hojeRecife()))) return c.json({ erro: MSG_SO_O_GESTOR_FORCA }, 403);
    if ((await ultimaDoItem(dep.banco, m.item_id))!.id !== m.id) return c.json({ erro: MSG_SO_A_ULTIMA }, 409);
    if (m.modo === 'forcar') return c.json({ erro: MSG_JA_FORCADA }, 409);
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) => forcar(tx, m, c.get('usuarioId')));
    return c.json({ id });
  });

  r.post('/avisos-de-mudanca/:id/ciente', sessao, async (c) => {
    const id = c.req.param('id')!;
    const aviso = UUID.test(id) ? (await dep.banco.query<{ unidade_id: string }>('select unidade_id from aviso_de_mudanca where id = $1', [id])).rows[0] : undefined;
    if (!aviso) return c.json({ erro: 'Aviso não encontrado.' }, 404);
    const negado = await exigirPapel(c, aviso.unidade_id, CADASTRO);
    if (negado) return negado;
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) => tx.query('update aviso_de_mudanca set lido_em = coalesce(lido_em, now()), lido_por = coalesce(lido_por, $2) where id = $1', [id, c.get('usuarioId')]));
    return c.json({ id });
  });

  for (const tipo of ['servico', 'modelo_guarnicao', 'escala'] as const) {
    const assunto = ASSUNTO_DO_HERDAVEL[tipo];
    r.post(`/${CAMINHO[tipo]}/:id/voltar-a-usar-adaptacao`, sessao, async (c) => {
      const id = c.req.param('id')!;
      const unidadeId = await unidadeDoRegistro(dep.banco, tipo, id);
      if (!unidadeId) return c.json({ erro: NAO_ENCONTRADO[tipo] }, 404);
      const negado = await exigirPapel(c, unidadeId, CADASTRO);
      if (negado) return negado;
      const origemId = (await dep.banco.query<{ adapta_id: string | null }>(`select adapta_id from ${tipo} where id = $1`, [id])).rows[0]!.adapta_id;
      if (!origemId) return c.json({ erro: MSG_NAO_E_ADAPTACAO }, 400);
      const guarda = (await dep.banco.query<{ id: string; desde: string }>("select id, to_char(desde, 'YYYY-MM') as desde from adaptacao_guardada where adaptacao_id = $1 and ate is null", [id])).rows[0];
      if (!guarda) return c.json({ erro: MSG_NAO_GUARDADA }, 409);
      const corpo = await lerCorpo(c, VoltarAUsarAdaptacao);
      if (!corpo.ok) return corpo.resposta;
      const { desde } = corpo.dados;
      if (desde < hojeRecife().slice(0, 7)) return c.json({ erro: MSG_VOLTA_NO_MES }, 400);
      const sobre = await travasSobreOItem(dep.banco, unidadeId, origemId, assunto);
      if (sobre) return c.json({ erro: `O cadastro de cima continua travado por ${sobre.sigla}. Para voltar a usar a adaptação, a trava precisa sair.` }, 409);
      const lancado = await ultimoMesLancado(dep.banco, tipo, origemId, unidadeId, desde);
      if (lancado) return c.json({ erro: `Já há escala lançada com o cadastro de cima em ${mesPorExtenso(lancado)}. A adaptação pode voltar a valer a partir de ${mesPorExtenso(somarMeses(lancado, 1))}.` }, 409);
      await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
        desde <= guarda.desde
          ? tx.query('delete from adaptacao_guardada where id = $1', [guarda.id])
          : tx.query('update adaptacao_guardada set ate = $2::date where id = $1', [guarda.id, mesParaData(somarMeses(desde, -1))]),
      );
      return c.json({ id });
    });
  }

  return r;
}
