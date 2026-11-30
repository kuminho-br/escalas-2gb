// As competências da unidade (6.93): o assunto de que ela cuida (Pecúlio, Escalas ou Instrução) e o alcance (a própria árvore ou uma unidade fixa). A competência vale para a unidade e as de baixo;
// a mais próxima em vigor vence, sem somar. Quem tem nível de acesso na unidade recebe o assunto (`podeNoAssunto`, em acesso.ts). Quem muda as competências de uma unidade é o administrador ou
// quem tem nível de gestão numa unidade ACIMA dela: ninguém se dá alcance a si mesmo, e o gestor só aponta uma unidade fixa que ele mesmo alcança.
import { AlteracaoDeCompetencia, NOME_DO_ASSUNTO, NovaCompetencia, type Alcance, type Assunto, type CompetenciaDaUnidade } from 'contratos';
import { Hono } from 'hono';
import { ehAdministrador, exigirPapel, exigirSessao, GESTAO, temPapel, temPapelAcima, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MSG_SEM_ACIMA = 'Só o administrador e quem tem nível de gestão numa unidade acima mudam as competências desta unidade.';
const MSG_FORA_DO_ALCANCE = 'Escolha uma unidade que você mesmo alcança.';
const MSG_NAO_ENCONTRADA = 'Competência não encontrada.';
const MSG_SEM_UNIDADE = 'Escolha a unidade do alcance.';
const msgSobreposta = (assunto: Assunto) => `Esta unidade já tem uma competência de ${NOME_DO_ASSUNTO[assunto]} nesse período.`;

const VIGENTE_EM = (c: string, h: string) => `${c}.desde <= ${h}::date and (${c}.ate is null or ${c}.ate >= ${h}::date)`;

export type CompetenciaEmVigor = { alcance: Alcance; alcanceUnidadeId: string | null; daUnidadeId: string };

/** A competência do assunto que vale para a unidade em `hoje`: a da própria unidade ou a da mais próxima acima. null se nenhuma está em vigor. */
export async function competenciaEmVigor(c: Consulta, unidadeId: string, assunto: Assunto, hoje: string): Promise<CompetenciaEmVigor | null> {
  const { rows } = await c.query<{ alcance: Alcance; alcance_unidade_id: string | null; da_unidade_id: string }>(
    `select k.alcance, k.alcance_unidade_id, k.unidade_id as da_unidade_id
       from competencia k join unidade a on a.id = k.unidade_id join unidade u on u.id = $1
      where a.caminho @> u.caminho and k.assunto = $2 and ${VIGENTE_EM('k', '$3')}
      order by nlevel(a.caminho) desc limit 1`,
    [unidadeId, assunto, hoje],
  );
  const k = rows[0];
  return k ? { alcance: k.alcance, alcanceUnidadeId: k.alcance_unidade_id, daUnidadeId: k.da_unidade_id } : null;
}

/** A unidade cuja árvore é o alcance do assunto para `unidadeId`: ela mesma (própria árvore) ou a unidade fixa. null se nenhuma competência está em vigor. */
export async function alcanceDe(c: Consulta, unidadeId: string, assunto: Assunto, hoje: string): Promise<string | null> {
  const k = await competenciaEmVigor(c, unidadeId, assunto, hoje);
  if (!k) return null;
  return k.alcance === 'propria_arvore' ? unidadeId : k.alcanceUnidadeId;
}

/** A unidade que a seção assessora: a primeira acima cujo tipo aparece na lotação (pula a divisão). null na raiz. */
export async function unidadeAssessorada(c: Consulta, unidadeId: string): Promise<string | null> {
  const { rows } = await c.query<{ id: string }>(
    `select a.id from unidade a join unidade u on u.id = $1 left join tipo_unidade t on t.codigo = a.tipo
      where a.caminho @> u.caminho and a.id <> u.id and coalesce(t.aparece_na_lotacao, true) order by nlevel(a.caminho) desc limit 1`,
    [unidadeId],
  );
  return rows[0]?.id ?? null;
}

type Linha = {
  id: string; assunto: Assunto; alcance: Alcance; alcance_unidade_id: string | null; alcance_sigla: string | null; desde: string; ate: string | null;
  da_unidade_id: string; da_unidade_sigla: string; propria: boolean; nivel: number; em_vigor: boolean;
};

/** As competências da unidade: todas as próprias e as de cima que estão em vigor, cada uma dizendo se é a que vale (a mais próxima em vigor do assunto). */
export async function competenciasDaUnidade(c: Consulta, unidadeId: string, hoje: string): Promise<CompetenciaDaUnidade[]> {
  const { rows } = await c.query<Linha>(
    `select k.id, k.assunto, k.alcance, k.alcance_unidade_id, al.sigla as alcance_sigla, to_char(k.desde, 'YYYY-MM-DD') as desde, to_char(k.ate, 'YYYY-MM-DD') as ate,
            k.unidade_id as da_unidade_id, da.sigla as da_unidade_sigla, (k.unidade_id = u.id) as propria, nlevel(da.caminho)::int as nivel, ${VIGENTE_EM('k', '$2')} as em_vigor
       from competencia k join unidade da on da.id = k.unidade_id join unidade u on u.id = $1 left join unidade al on al.id = k.alcance_unidade_id
      where da.caminho @> u.caminho and (k.unidade_id = u.id or ${VIGENTE_EM('k', '$2')})`,
    [unidadeId, hoje],
  );
  const valem = new Set<string>();
  for (const assunto of new Set(rows.map((r) => r.assunto))) {
    const doAssunto = rows.filter((r) => r.assunto === assunto && r.em_vigor);
    const maisPerto = doAssunto.reduce<Linha | undefined>((m, r) => (!m || r.nivel > m.nivel ? r : m), undefined);
    if (maisPerto) valem.add(maisPerto.id);
  }
  const ordem = ['peculio', 'escalas', 'instrucao'];
  return rows
    .sort((a, b) => Number(b.propria) - Number(a.propria) || b.nivel - a.nivel || ordem.indexOf(a.assunto) - ordem.indexOf(b.assunto) || b.desde.localeCompare(a.desde))
    .map((r) => ({
      id: r.id, assunto: r.assunto, alcance: r.alcance, alcanceUnidadeId: r.alcance_unidade_id, alcanceSigla: r.alcance_sigla, desde: r.desde, ate: r.ate,
      daUnidadeId: r.da_unidade_id, daUnidadeSigla: r.da_unidade_sigla, propria: r.propria, valeAqui: valem.has(r.id),
    }));
}

type Dados = { unidade_id: string; assunto: Assunto; alcance: Alcance; alcance_unidade_id: string | null; desde: string; ate: string | null };
const doId = async (c: Consulta, id: string): Promise<(Dados & { id: string }) | undefined> =>
  UUID.test(id)
    ? (await c.query<Dados & { id: string }>("select id, unidade_id, assunto, alcance, alcance_unidade_id, to_char(desde, 'YYYY-MM-DD') as desde, to_char(ate, 'YYYY-MM-DD') as ate from competencia where id = $1", [id])).rows[0]
    : undefined;

const sobreposta = async (c: Consulta, d: Pick<Dados, 'unidade_id' | 'assunto' | 'desde' | 'ate'>, menosId: string | null): Promise<boolean> =>
  (await c.query(
    `select 1 from competencia where unidade_id = $1 and assunto = $2 and id::text is distinct from $5 and daterange(desde, ate, '[]') && daterange($3::date, $4::date, '[]')`,
    [d.unidade_id, d.assunto, d.desde, d.ate, menosId],
  )).rows.length > 0;

export function rotasCompetencias(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/unidades/:u/competencias', '/competencias/:id']) r.use(caminho, sessao);

  /** O administrador, ou quem tem nível de gestão numa unidade acima desta: quem pode mudar as competências dela. */
  const podeMudar = async (c: Consulta, usuarioId: string, unidadeId: string, hoje: string) => (await ehAdministrador(c, usuarioId, hoje)) || (await temPapelAcima(c, usuarioId, unidadeId, GESTAO, hoje));
  /** O alcance fixo tem de existir e estar ao alcance de quem o aponta. Devolve a resposta de erro. */
  const conferirAlvo = async (c: Parameters<typeof exigirPapel>[0], alvoId: string, hoje: string) => {
    const banco = c.get('banco');
    if (!UUID.test(alvoId) || !(await banco.query('select 1 from unidade where id = $1', [alvoId])).rows.length) return c.json({ erro: MSG_SEM_UNIDADE, campos: { alcanceUnidadeId: MSG_SEM_UNIDADE } }, 400);
    const uid = c.get('usuarioId');
    if ((await ehAdministrador(banco, uid, hoje)) || (await temPapel(banco, uid, alvoId, GESTAO, hoje))) return null;
    return c.json({ erro: MSG_FORA_DO_ALCANCE, campos: { alcanceUnidadeId: MSG_FORA_DO_ALCANCE } }, 403);
  };

  r.get('/unidades/:u/competencias', async (c) => {
    const unidadeId = c.req.param('u');
    const negado = await exigirPapel(c, unidadeId, ['escalante', 'gestor', 'gestor_lateral', 'administrador']);
    if (negado) return negado;
    return c.json(await competenciasDaUnidade(c.get('banco'), unidadeId, hojeRecife()));
  });

  r.post('/unidades/:u/competencias', async (c) => {
    const unidadeId = c.req.param('u');
    const banco = c.get('banco');
    const hoje = hojeRecife();
    const negado = await exigirPapel(c, unidadeId, ['escalante', 'gestor', 'gestor_lateral', 'administrador']);
    if (negado) return negado;
    if (!(await podeMudar(banco, c.get('usuarioId'), unidadeId, hoje))) return c.json({ erro: MSG_SEM_ACIMA }, 403);
    const corpo = await lerCorpo(c, NovaCompetencia);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const alcance: Alcance = d.alcance ?? 'unidade_fixa';
    const alvo = alcance === 'propria_arvore' ? null : (d.alcanceUnidadeId ?? (await unidadeAssessorada(banco, unidadeId)));
    if (alcance === 'unidade_fixa' && !alvo) return c.json({ erro: MSG_SEM_UNIDADE, campos: { alcanceUnidadeId: MSG_SEM_UNIDADE } }, 400);
    if (alvo) {
      const fora = await conferirAlvo(c, alvo, hoje);
      if (fora) return fora;
    }
    const novo: Dados = { unidade_id: unidadeId, assunto: d.assunto, alcance, alcance_unidade_id: alvo, desde: d.desde, ate: d.ate ?? null };
    const id = await comUsuario(banco, c.get('usuarioId'), async (tx) => {
      // a trava no cadastro põe em fila dois pedidos da mesma unidade
      await tx.query('lock table competencia in share row exclusive mode');
      if (await sobreposta(tx, novo, null)) return null;
      return (await tx.query<{ id: string }>(
        'insert into competencia (unidade_id, assunto, alcance, alcance_unidade_id, desde, ate) values ($1, $2, $3, $4, $5, $6) returning id',
        [novo.unidade_id, novo.assunto, novo.alcance, novo.alcance_unidade_id, novo.desde, novo.ate],
      )).rows[0]!.id;
    });
    if (!id) return c.json({ erro: msgSobreposta(d.assunto) }, 409);
    return c.json((await competenciasDaUnidade(banco, unidadeId, hoje)).find((k) => k.id === id), 201);
  });

  r.patch('/competencias/:id', async (c) => {
    const banco = c.get('banco');
    const hoje = hojeRecife();
    const atual = await doId(banco, c.req.param('id'));
    if (!atual) return c.json({ erro: MSG_NAO_ENCONTRADA }, 404);
    if (!(await podeMudar(banco, c.get('usuarioId'), atual.unidade_id, hoje))) return c.json({ erro: MSG_SEM_ACIMA }, 403);
    const corpo = await lerCorpo(c, AlteracaoDeCompetencia);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const alcance: Alcance = d.alcance ?? atual.alcance;
    let alvo: string | null = null;
    if (alcance === 'propria_arvore') {
      if (d.alcanceUnidadeId) return c.json({ erro: 'A própria árvore não tem unidade fixa.', campos: { alcanceUnidadeId: 'A própria árvore não tem unidade fixa.' } }, 400);
    } else {
      alvo = d.alcanceUnidadeId ?? atual.alcance_unidade_id ?? (await unidadeAssessorada(banco, atual.unidade_id));
      if (!alvo) return c.json({ erro: MSG_SEM_UNIDADE, campos: { alcanceUnidadeId: MSG_SEM_UNIDADE } }, 400);
      // só se confere o alvo quando ele muda: o que já está gravado não trava uma edição das datas
      if (alvo !== atual.alcance_unidade_id) {
        const fora = await conferirAlvo(c, alvo, hoje);
        if (fora) return fora;
      }
    }
    const novo: Dados = { ...atual, alcance, alcance_unidade_id: alvo, desde: d.desde ?? atual.desde, ate: d.ate !== undefined ? d.ate : atual.ate };
    if (novo.ate !== null && novo.ate < novo.desde) return c.json({ erro: 'O fim não pode ser antes do início.', campos: { ate: 'O fim não pode ser antes do início.' } }, 400);
    const gravou = await comUsuario(banco, c.get('usuarioId'), async (tx) => {
      await tx.query('lock table competencia in share row exclusive mode');
      if (await sobreposta(tx, novo, atual.id)) return false;
      await tx.query('update competencia set alcance = $2, alcance_unidade_id = $3, desde = $4, ate = $5 where id = $1', [atual.id, novo.alcance, novo.alcance_unidade_id, novo.desde, novo.ate]);
      return true;
    });
    if (!gravou) return c.json({ erro: msgSobreposta(atual.assunto) }, 409);
    return c.json((await competenciasDaUnidade(banco, atual.unidade_id, hoje)).find((k) => k.id === atual.id));
  });

  r.delete('/competencias/:id', async (c) => {
    const banco = c.get('banco');
    const atual = await doId(banco, c.req.param('id'));
    if (!atual) return c.json({ erro: MSG_NAO_ENCONTRADA }, 404);
    if (!(await podeMudar(banco, c.get('usuarioId'), atual.unidade_id, hojeRecife()))) return c.json({ erro: MSG_SEM_ACIMA }, 403);
    await comUsuario(banco, c.get('usuarioId'), (tx) => tx.query('delete from competencia where id = $1', [atual.id]));
    return c.body(null, 204);
  });

  return r;
}
