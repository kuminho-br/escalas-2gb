// Os oficiais de outras unidades na escala dos oficiais (6.313.2, spec 2.4): um oficial lotado fora da unidade da escala tira serviço nela por um vínculo próprio (`oficiais_externo`), com início e, se o gestor quiser,
// fim. O vínculo vale só para a escala dos oficiais: não põe o oficial em outra escala, na Grade, nas operações nem na lista de Militares, e a lotação dele não muda. Quem traz é o gestor da unidade da escala
// (o mesmo acesso de quem marca os participantes da rodada, RN-126). Na rodada, o oficial vem em `elegiveisDoMes` (participantes.ts). Não é o `vinculo_externo` (cadastros/externos.ts): são dois vínculos.
import { Id, MudarOficialExterno, NovoOficialExterno, type OficialExterno } from 'contratos';
import { Hono, type Context } from 'hono';
import { GESTAO, exigirPapel, exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { QUADROS_DE_OFICIAL_EM_SQL } from '../escala/quadros-da-escala.ts';
import { Recusa } from './cotas.ts';
import { elegiveisDoMes } from './participantes.ts';

const MSG_SO_OFICIAL = 'Só oficial (QOC ou QOA) entra na escala dos oficiais.';
const MSG_SOBREPOSTO = 'Este oficial já está na escala nesse período.';
const MSG_DA_CASA = 'Este oficial já é da unidade: ele entra pela lista dos participantes.';
const MSG_OUTRA_DISTRIBUICAO = 'Só a escala dos oficiais (rodada de cotas) traz oficiais de outras unidades.';
const MSG_FIM_ANTES = 'O fim do período não pode ser antes do início.';
const MSG_SEM_VINCULO = 'Vínculo não encontrado.';
const MSG_SEM_ESCALA = 'Escala não encontrada.';
/** O externo só pega turno nos dias do vínculo (como o afastado não pega no dia do afastamento): o gestor muda o período para escalar fora dele. */
export const MSG_FORA_DO_PERIODO = 'Este dia está fora do período deste oficial na escala. Mude o período em "Oficiais de outras unidades".';
const frasePorParticipar = (mes: string) => `Este oficial participa da rodada de ${mes.slice(5)}/${mes.slice(0, 4)}: tire-o da lista dos participantes antes.`;

type Ctx = Context<AmbienteApi>;

/**
 * Os vínculos da escala com quem é, a lotação de origem (a de hoje, senão a mais recente) e o período; do posto mais alto para o mais baixo, e por antiguidade dentro do posto. Sem `vinculoId`,
 * os que não terminaram antes de hoje (inclusive os que começam no futuro); com ele, só aquele, mesmo terminado.
 */
export async function vinculosDaEscala(c: Consulta, escalaId: string, hoje: string, vinculoId: string | null = null): Promise<OficialExterno[]> {
  const { rows } = await c.query<OficialExterno & { unidadeDaLotacao: string }>(
    `select ox.id as "vinculoId", m.id as "militarId", regexp_replace(p.sigla, ' BM$', '') as posto, m.nome_guerra as "nomeGuerra", m.matricula,
            un.sigla as lotacao, un.id as "unidadeDaLotacao", to_char(ox.desde, 'YYYY-MM-DD') as desde, to_char(ox.ate, 'YYYY-MM-DD') as ate, ox.observacao
       from oficiais_externo ox
       join militar m on m.id = ox.militar_id
       join posto_grad p on p.id = m.posto_grad_id
       join lateral (select r.unidade_id from rastreio r where r.militar_id = m.id
                      order by (r.desde <= $2::date and (r.ate is null or r.ate >= $2::date)) desc, r.desde desc limit 1) l on true
       join unidade un on un.id = l.unidade_id
      where ox.escala_id = $1 and (case when $3::uuid is null then ox.ate is null or ox.ate >= $2::date else ox.id = $3::uuid end)
      order by p.ordem desc, m.antiguidade nulls last, m.nome_guerra, ox.desde`,
    [escalaId, hoje, vinculoId],
  );
  const rotulos = await rotuloDaLotacao(c, rows.map((r) => r.unidadeDaLotacao), hoje);
  return rows.map(({ unidadeDaLotacao, ...r }) => ({ ...r, lotacao: rotulos.get(unidadeDaLotacao) ?? r.lotacao }));
}

/** O militar tem lotação em quadro de oficial (QOC ou QOA) em algum dia do período (`ate` null: sem fim)? */
async function ehOficialNoPeriodo(c: Consulta, militarId: string, desde: string, ate: string | null): Promise<boolean> {
  const { rows } = await c.query(
    `select 1 from rastreio r join quadro q on q.id = r.quadro_id and q.sigla in (${QUADROS_DE_OFICIAL_EM_SQL})
      where r.militar_id = $1 and r.desde <= coalesce($3::date, 'infinity'::date) and (r.ate is null or r.ate >= $2::date) limit 1`,
    [militarId, desde, ate],
  );
  return rows.length > 0;
}

/** O militar é lotado na unidade da escala, ou numa de baixo dela, em algum dia do período? */
async function ehDaUnidadeNoPeriodo(c: Consulta, militarId: string, unidadeId: string, desde: string, ate: string | null): Promise<boolean> {
  const { rows } = await c.query(
    `select 1 from rastreio r join unidade un on un.id = r.unidade_id join unidade alvo on alvo.id = $4
      where r.militar_id = $1 and un.caminho <@ alvo.caminho and r.desde <= coalesce($3::date, 'infinity'::date) and (r.ate is null or r.ate >= $2::date) limit 1`,
    [militarId, desde, ate, unidadeId],
  );
  return rows.length > 0;
}

/** O período cruza outro vínculo do mesmo oficial na mesma escala (`semEste`: o vínculo que se está mudando)? */
async function sobrepoe(c: Consulta, escalaId: string, militarId: string, desde: string, ate: string | null, semEste: string | null): Promise<boolean> {
  const { rows } = await c.query(
    `select 1 from oficiais_externo where escala_id = $1 and militar_id = $2 and ($5::uuid is null or id <> $5::uuid)
        and daterange(desde, ate, '[]') && daterange($3::date, $4::date, '[]') limit 1`,
    [escalaId, militarId, desde, ate, semEste],
  );
  return rows.length > 0;
}

/**
 * O oficial é de um serviço da escala fora do período do vínculo? Só vale para quem tem vínculo nesta escala: um oficial da casa não tem período. No dia em que ele também é lotado na unidade
 * (virou da casa), o dia vale.
 */
export async function foraDoPeriodoDoVinculo(c: Consulta, unidadeId: string, escalaId: string, militarId: string, dia: string): Promise<boolean> {
  const { rows } = await c.query<{ tem: boolean; cobre: boolean; da_casa: boolean }>(
    `select exists (select 1 from oficiais_externo where escala_id = $1 and militar_id = $2) as tem,
            exists (select 1 from oficiais_externo where escala_id = $1 and militar_id = $2 and desde <= $3::date and (ate is null or ate >= $3::date)) as cobre,
            exists (select 1 from rastreio r join unidade un on un.id = r.unidade_id join unidade alvo on alvo.id = $4
                      join quadro q on q.id = r.quadro_id and q.sigla in (${QUADROS_DE_OFICIAL_EM_SQL})
                     where r.militar_id = $2 and un.caminho <@ alvo.caminho and r.desde <= $3::date and (r.ate is null or r.ate >= $3::date)) as da_casa`,
    [escalaId, militarId, dia, unidadeId],
  );
  const x = rows[0]!;
  return x.tem && !x.cobre && !x.da_casa;
}

/**
 * Depois de mudar ou tirar o vínculo (dentro da transação): o oficial tem cota num mês aberto e ainda não publicado em que deixou de ser elegível? Então a mudança não vale: as cotas
 * do mês contariam com ele, escondido; quem refaz as cotas é a lista dos participantes (que ele deixa antes). Devolve a frase, ou null.
 */
async function recusaPorParticipar(tx: Consulta, unidadeId: string, escalaId: string, militarId: string): Promise<string | null> {
  const { rows } = await tx.query<{ mes: string }>(
    `select to_char(m.mes, 'YYYY-MM') as mes from oficiais_mes m join oficiais_cota ct on ct.mes_id = m.id
      where m.escala_id = $1 and ct.militar_id = $2 and m.aberto_em is not null and m.fechada_em is null order by m.mes`,
    [escalaId, militarId],
  );
  for (const { mes } of rows) if (!(await elegiveisDoMes(tx, unidadeId, mes, escalaId)).some((p) => p.militarId === militarId)) return frasePorParticipar(mes);
  return null;
}

export function rotasOficiaisExternos(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/escalas/:id/oficiais-externos', '/escalas/:id/oficiais-externos/*']) r.use(caminho, sessao);

  /** A escala da rodada de cotas e o gestor ou administrador da unidade dela; devolve a resposta de recusa (404, 403 ou 400), se houver. */
  async function daEscala(c: Ctx): Promise<{ resposta: Response } | { escalaId: string; unidadeId: string }> {
    const escalaId = c.req.param('id')!;
    const escala = Id.safeParse(escalaId).success ? (await dep.banco.query<{ unidade_id: string; distribuicao: string }>('select unidade_id, distribuicao from escala where id = $1', [escalaId])).rows[0] : undefined;
    if (!escala) return { resposta: c.json({ erro: MSG_SEM_ESCALA }, 404) };
    const negado = await exigirPapel(c, escala.unidade_id, GESTAO);
    if (negado) return { resposta: negado };
    if (escala.distribuicao !== 'rodada_de_cotas') return { resposta: c.json({ erro: MSG_OUTRA_DISTRIBUICAO }, 400) };
    return { escalaId, unidadeId: escala.unidade_id };
  }

  r.get('/escalas/:id/oficiais-externos', async (c) => {
    const a = await daEscala(c);
    if ('resposta' in a) return a.resposta;
    return c.json(await vinculosDaEscala(dep.banco, a.escalaId, hojeRecife()));
  });

  r.post('/escalas/:id/oficiais-externos', async (c) => {
    const a = await daEscala(c);
    if ('resposta' in a) return a.resposta;
    const corpo = await lerCorpo(c, NovoOficialExterno);
    if (!corpo.ok) return corpo.resposta;
    const { militarId, desde } = corpo.dados;
    const ate = corpo.dados.ate ?? null;
    const observacao = corpo.dados.observacao || null;
    if (ate !== null && ate < desde) return c.json({ erro: MSG_FIM_ANTES }, 400);
    if (!(await dep.banco.query('select 1 from militar where id = $1', [militarId])).rows.length) return c.json({ erro: 'Militar não encontrado.' }, 404);
    if (!(await ehOficialNoPeriodo(dep.banco, militarId, desde, ate))) return c.json({ erro: MSG_SO_OFICIAL }, 400);
    if (await ehDaUnidadeNoPeriodo(dep.banco, militarId, a.unidadeId, desde, ate)) return c.json({ erro: MSG_DA_CASA }, 400);
    if (await sobrepoe(dep.banco, a.escalaId, militarId, desde, ate, null)) return c.json({ erro: MSG_SOBREPOSTO }, 400);
    try {
      const vinculoId = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) =>
        (await tx.query<{ id: string }>('insert into oficiais_externo (escala_id, militar_id, desde, ate, observacao) values ($1, $2, $3::date, $4::date, $5) returning id', [a.escalaId, militarId, desde, ate, observacao])).rows[0]!.id,
      );
      return c.json((await vinculosDaEscala(dep.banco, a.escalaId, hojeRecife(), vinculoId))[0]!, 201);
    } catch (e) {
      // duas pessoas trazendo ao mesmo tempo: a tabela recusa a sobreposição
      return respostaDoErroDoBanco(c, e, { '23P01': MSG_SOBREPOSTO });
    }
  });

  r.patch('/escalas/:id/oficiais-externos/:vinculoId', async (c) => {
    const a = await daEscala(c);
    if ('resposta' in a) return a.resposta;
    const vinculoId = c.req.param('vinculoId')!;
    const atual = Id.safeParse(vinculoId).success
      ? (await dep.banco.query<{ militar_id: string; desde: string; ate: string | null; observacao: string | null }>(
          "select militar_id, to_char(desde, 'YYYY-MM-DD') as desde, to_char(ate, 'YYYY-MM-DD') as ate, observacao from oficiais_externo where id = $1 and escala_id = $2", [vinculoId, a.escalaId])).rows[0]
      : undefined;
    if (!atual) return c.json({ erro: MSG_SEM_VINCULO }, 404);
    const corpo = await lerCorpo(c, MudarOficialExterno);
    if (!corpo.ok) return corpo.resposta;
    const desde = corpo.dados.desde ?? atual.desde;
    const ate = corpo.dados.ate === undefined ? atual.ate : corpo.dados.ate;
    const observacao = corpo.dados.observacao === undefined ? atual.observacao : corpo.dados.observacao || null;
    if (ate !== null && ate < desde) return c.json({ erro: MSG_FIM_ANTES }, 400);
    if (await sobrepoe(dep.banco, a.escalaId, atual.militar_id, desde, ate, vinculoId)) return c.json({ erro: MSG_SOBREPOSTO }, 400);
    try {
      await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await tx.query('update oficiais_externo set desde = $2::date, ate = $3::date, observacao = $4 where id = $1', [vinculoId, desde, ate, observacao]);
        const recusa = await recusaPorParticipar(tx, a.unidadeId, a.escalaId, atual.militar_id);
        if (recusa) throw new Recusa(409, recusa);
      });
    } catch (e) {
      if (e instanceof Recusa) return c.json({ erro: e.message }, e.status);
      return respostaDoErroDoBanco(c, e, { '23P01': MSG_SOBREPOSTO });
    }
    return c.json((await vinculosDaEscala(dep.banco, a.escalaId, hojeRecife(), vinculoId))[0]!);
  });

  r.delete('/escalas/:id/oficiais-externos/:vinculoId', async (c) => {
    const a = await daEscala(c);
    if ('resposta' in a) return a.resposta;
    const vinculoId = c.req.param('vinculoId')!;
    const existente = Id.safeParse(vinculoId).success ? (await dep.banco.query<{ militar_id: string }>('select militar_id from oficiais_externo where id = $1 and escala_id = $2', [vinculoId, a.escalaId])).rows[0] : undefined;
    if (!existente) return c.json({ erro: MSG_SEM_VINCULO }, 404);
    try {
      await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await tx.query('delete from oficiais_externo where id = $1', [vinculoId]);
        const recusa = await recusaPorParticipar(tx, a.unidadeId, a.escalaId, existente.militar_id);
        if (recusa) throw new Recusa(409, recusa);
      });
    } catch (e) {
      if (e instanceof Recusa) return c.json({ erro: e.message }, e.status);
      throw e;
    }
    return c.body(null, 204);
  });

  return r;
}
