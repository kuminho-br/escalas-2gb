// O militar externo (6.33): um militar de outra unidade que quem escala na unidade (6.96) traz para a escala desta unidade, para tirar serviço extra (JES, Diária, PJES).
// O vínculo (`vinculo_externo`) vale "até alguém tirar": o fim vazio é o vínculo aberto, e tirar grava o fim. O período pode ser mudado (6.121). A lotação do militar não muda.
import { MudarPeriodoDoExterno, NovoExterno, Id, type MilitarExterno } from 'contratos';
import { Hono } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, podeNoAssunto, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife, somarDias } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { noAlcanceNoDia } from '../escala/alcance-de-escalas.ts';
import { rotuloDaLotacao } from './rotulo-da-lotacao.ts';

const FRASE_DE_QUEM_ESCALA = 'Trazer e tirar militar de outra unidade é de quem escala nesta unidade.';
const FRASE_DA_UNIDADE = 'Este militar já é desta unidade.';
const SEM_LOTACAO = 'Este militar ainda não tem lotação.';
const MSG_NO_ALCANCE = 'Este militar já pode ser escalado aqui: ele está no alcance da competência de Escalas desta unidade.';
const SEM_VINCULO = 'Vínculo não encontrado.';
const MSG_FIM_ANTES = 'O fim do período não pode ser antes do início.';

/**
 * Os vínculos da unidade com quem é, a lotação de origem (a de hoje, senão a mais recente) e o período; do posto mais alto para o mais baixo, e por antiguidade dentro do posto.
 * Sem `vinculoId`, os que não terminaram antes de hoje (inclusive os que começam no futuro, 6.121); com ele, só aquele, mesmo terminado.
 */
async function vinculosDaUnidade(c: Consulta, unidadeId: string, hoje: string, vinculoId: string | null = null): Promise<MilitarExterno[]> {
  const { rows } = await c.query<MilitarExterno & { unidadeDaLotacao: string }>(
    `select ve.id as "vinculoId", m.id as "militarId", p.sigla as posto, m.nome_guerra as "nomeGuerra", m.matricula,
            un.sigla as lotacao, un.id as "unidadeDaLotacao", to_char(ve.desde, 'YYYY-MM-DD') as desde, to_char(ve.ate, 'YYYY-MM-DD') as ate
       from vinculo_externo ve
       join militar m on m.id = ve.militar_id
       join posto_grad p on p.id = m.posto_grad_id
       join lateral (select r.unidade_id from rastreio r where r.militar_id = m.id
                      order by (r.desde <= $2::date and (r.ate is null or r.ate >= $2::date)) desc, r.desde desc limit 1) l on true
       join unidade un on un.id = l.unidade_id
      where ve.unidade_id = $1 and (case when $3::uuid is null then ve.ate is null or ve.ate >= $2::date else ve.id = $3::uuid end)
      order by p.ordem desc, m.antiguidade nulls last, m.nome_guerra, ve.desde`,
    [unidadeId, hoje, vinculoId],
  );
  // 6.121 (item 105): a lotação pelo rótulo, que cresce para cima quando duas unidades saem iguais
  const rotulos = await rotuloDaLotacao(c, rows.map((r) => r.unidadeDaLotacao), hoje);
  return rows.map(({ unidadeDaLotacao, ...r }) => ({ ...r, lotacao: rotulos.get(unidadeDaLotacao) ?? r.lotacao }));
}

export function rotasExternos(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/unidades/:u/externos', '/unidades/:u/externos/*']) r.use(caminho, sessao);

  /**
   * null se quem pede escala na unidade (6.96): o nível de acesso de cadastro nela ou acima, ou a competência Escalas sobre ela (a mesma soma de sempre, `podeNoAssunto`); senão a resposta
   * (404 da unidade, 403 com a frase fixa).
   */
  async function soQuemEscala(c: import('hono').Context<AmbienteApi>, unidadeId: string): Promise<Response | null> {
    const existe = Id.safeParse(unidadeId).success && (await dep.banco.query('select 1 from unidade where id = $1', [unidadeId])).rows.length > 0;
    if (!existe) return c.json({ erro: 'Unidade não encontrada.' }, 404);
    return (await podeNoAssunto(dep.banco, c.get('usuarioId'), 'escalas', { unidadeId }, hojeRecife())) ? null : c.json({ erro: FRASE_DE_QUEM_ESCALA }, 403);
  }

  r.get('/unidades/:u/externos', async (c) => {
    const u = c.req.param('u');
    // quem escala na unidade lê (o nível de cadastro, ou a competência Escalas); quem não, cai na recusa de sempre dos cadastros
    const recusa = await soQuemEscala(c, u);
    const negado = recusa === null ? null : recusa.status === 403 ? await exigirPapel(c, u, CADASTRO) : recusa;
    if (negado) return negado;
    return c.json(await vinculosDaUnidade(dep.banco, u, hojeRecife()));
  });

  r.post('/unidades/:u/externos', async (c) => {
    const u = c.req.param('u');
    const negado = await soQuemEscala(c, u);
    if (negado) return negado;
    const corpo = await lerCorpo(c, NovoExterno);
    if (!corpo.ok) return corpo.resposta;
    const { militarId } = corpo.dados;
    const hoje = hojeRecife();
    const militar = (await dep.banco.query<{ id: string }>('select id from militar where id = $1', [militarId])).rows[0];
    if (!militar) return c.json({ erro: 'Militar não encontrado.' }, 404);
    const siglaDaUnidade = (await dep.banco.query<{ sigla: string }>('select sigla from unidade where id = $1', [u])).rows[0]!.sigla;
    // a lotação de hoje (ou a mais recente): quem já é da unidade, ou de uma de baixo dela, não é externo
    const lotacao = (
      await dep.banco.query<{ da_unidade: boolean }>(
        `select un.caminho <@ alvo.caminho as da_unidade
           from rastreio r join unidade un on un.id = r.unidade_id join unidade alvo on alvo.id = $2
          where r.militar_id = $1 order by (r.desde <= $3::date and (r.ate is null or r.ate >= $3::date)) desc, r.desde desc limit 1`,
        [militarId, u, hoje],
      )
    ).rows[0];
    if (!lotacao) return c.json({ erro: SEM_LOTACAO }, 400);
    if (lotacao.da_unidade) return c.json({ erro: FRASE_DA_UNIDADE }, 400);
    // 6.95: quem está hoje no alcance da competência Escalas desta unidade já é escalado aqui, e não é externo
    const noAlcance = (
      await dep.banco.query(`select 1 from rastreio r where r.militar_id = $1 and r.desde <= $2::date and (r.ate is null or r.ate >= $2::date) and ${noAlcanceNoDia('r.unidade_id', 3, 2)}`, [militarId, hoje, u])
    ).rows.length > 0;
    if (noAlcance) return c.json({ erro: MSG_NO_ALCANCE }, 409);
    const jaEsta = `Já está na escala de ${siglaDaUnidade}.`;
    const aberto = (await dep.banco.query('select 1 from vinculo_externo where militar_id = $1 and unidade_id = $2 and (ate is null or ate >= $3::date)', [militarId, u, hoje])).rows.length > 0;
    if (aberto) return c.json({ erro: jaEsta }, 409);
    try {
      const vinculoId = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) =>
        (await tx.query<{ id: string }>('insert into vinculo_externo (militar_id, unidade_id, desde) values ($1, $2, $3::date) returning id', [militarId, u, hoje])).rows[0]!.id,
      );
      const criado = (await vinculosDaUnidade(dep.banco, u, hoje, vinculoId))[0]!;
      return c.json(criado, 201);
    } catch (e) {
      // duas pessoas trazendo ao mesmo tempo: a tabela recusa a sobreposição, e a resposta é a mesma do vínculo aberto
      return respostaDoErroDoBanco(c, e, { '23P01': jaEsta });
    }
  });

  // 6.121: o período do vínculo muda para qualquer dia (decisão do usuário, 5/12), sem aviso. Vale para qualquer vínculo da unidade, e as alocações não mudam.
  r.patch('/unidades/:u/externos/:vinculoId', async (c) => {
    const u = c.req.param('u');
    const negado = await soQuemEscala(c, u);
    if (negado) return negado;
    const corpo = await lerCorpo(c, MudarPeriodoDoExterno);
    if (!corpo.ok) return corpo.resposta;
    const { desde, ate } = corpo.dados;
    if (ate !== null && ate < desde) return c.json({ erro: MSG_FIM_ANTES }, 400);
    const vinculoId = c.req.param('vinculoId');
    const unidade = Id.safeParse(vinculoId).success
      ? (await dep.banco.query<{ sigla: string }>('select un.sigla from vinculo_externo ve join unidade un on un.id = ve.unidade_id where ve.id = $1 and ve.unidade_id = $2', [vinculoId, u])).rows[0]
      : undefined;
    if (!unidade) return c.json({ erro: SEM_VINCULO }, 404);
    try {
      await comUsuario(dep.banco, c.get('usuarioId'), (tx) => tx.query('update vinculo_externo set desde = $2::date, ate = $3::date where id = $1', [vinculoId, desde, ate]));
    } catch (e) {
      // a tabela recusa dois períodos sobrepostos do mesmo militar na mesma unidade
      return respostaDoErroDoBanco(c, e, { '23P01': `Este militar já tem outro período na escala de ${unidade.sigla} nessas datas.` });
    }
    return c.json((await vinculosDaUnidade(dep.banco, u, hojeRecife(), vinculoId))[0]!);
  });

  r.delete('/unidades/:u/externos/:vinculoId', async (c) => {
    const u = c.req.param('u');
    const negado = await soQuemEscala(c, u);
    if (negado) return negado;
    const vinculoId = c.req.param('vinculoId');
    const hoje = hojeRecife();
    const vinculo = Id.safeParse(vinculoId).success
      ? (await dep.banco.query<{ desde: string }>("select to_char(desde, 'YYYY-MM-DD') as desde from vinculo_externo where id = $1 and unidade_id = $2 and (ate is null or ate >= $3::date)", [vinculoId, u, hoje])).rows[0]
      : undefined;
    if (!vinculo) return c.json({ erro: SEM_VINCULO }, 404);
    await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      // sai hoje: o último dia dele foi ontem. Trazido hoje, nenhum dia chegou a valer, e o vínculo some (os lançamentos já feitos ficam, são das alocações)
      if (vinculo.desde >= hoje) await tx.query('delete from vinculo_externo where id = $1', [vinculoId]);
      else await tx.query('update vinculo_externo set ate = $2::date where id = $1', [vinculoId, somarDias(hoje, -1)]);
    });
    return c.body(null, 204);
  });

  return r;
}
