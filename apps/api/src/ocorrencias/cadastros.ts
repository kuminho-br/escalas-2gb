// Os cadastros do registro de ocorrências (6.210.1): a classificação e os motivos (do administrador), a área de atendimento (de quem tem nível no grupamento ou a competência) e quem despacha (os três
// caminhos; os habilitados são do gestor ou da competência).
import {
  AreaDoMunicipio, AtuaEmQualquerLugar, EdicaoGrupo, EdicaoNatureza, EdicaoSubgrupo, Id, MotivoDoCadastro, NovaNatureza, NovoDespachante, NovoGrupo, NovoSubgrupo, VirarItem,
  type AreaDeAtendimento, type ClassificacaoDasOcorrencias, type MotivoCadastrado, type QuemDespacha,
} from 'contratos';
import { diaDeServico } from 'dominio';
import { normalizar } from 'dominio';
import type { Context, Hono } from 'hono';
import { donaDaCompetencia, ehAdministrador, GESTAO, temPapel, type AmbienteApi } from '../acesso.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { grupamentoDe, instanteNaEscala, NA_ESCALA_AGORA, porNivelOuCompetencia } from './acesso.ts';

const MSG_SO_O_ADMINISTRADOR = 'Só o administrador edita as listas das ocorrências.';
const MSG_SEM_GRUPAMENTO = 'Só quem tem nível de acesso no grupamento, ou a competência Ocorrências, vê este cadastro.';
const MSG_SO_O_GESTOR = 'Só o gestor do grupamento, ou a competência Ocorrências, mantém os despachantes habilitados.';
const NAO_ENCONTRADO = 'Cadastro não encontrado.';
const MSG_SEM_GB = 'Escolha uma unidade de um grupamento.';

/** O que a pessoa escreveu como o nome da conta, o posto e o nome de guerra. */
const NOME = "po.sigla || ' ' || m.nome_guerra";

async function classificacao(c: Consulta): Promise<ClassificacaoDasOcorrencias> {
  const naturezas = (await c.query<{ id: string; nome: string; ordem_no_mapa: number }>('select id, nome, ordem_no_mapa from ocorrencia_natureza order by ordem_no_mapa, nome')).rows;
  const grupos = (await c.query<{ id: string; natureza_id: string; nome: string }>('select id, natureza_id, nome from ocorrencia_grupo order by nome')).rows;
  const subgrupos = (await c.query<{ id: string; grupo_id: string; nome: string; pede_area: boolean }>('select id, grupo_id, nome, pede_area from ocorrencia_subgrupo order by nome')).rows;
  const outros = (await c.query<{ texto: string; natureza_id: string; natureza: string; grupo_id: string; grupo: string; vezes: number }>(
    // das grafias iguais (sem caixa nem espaços), mostra a que começa com maiúscula e, entre elas, a primeira registrada
    `select (array_agg(trim(o.outro) order by substr(trim(o.outro), 1, 1) = lower(substr(trim(o.outro), 1, 1)), o.registrada_em, o.id))[1] as texto, g.natureza_id, n.nome as natureza, o.grupo_id, g.nome as grupo, count(*)::int as vezes
       from ocorrencia o join ocorrencia_grupo g on g.id = o.grupo_id join ocorrencia_natureza n on n.id = g.natureza_id
      where o.outro is not null group by o.grupo_id, lower(trim(o.outro)), g.natureza_id, n.nome, g.nome order by count(*) desc, 1`,
  )).rows;
  return {
    naturezas: naturezas.map((n) => ({
      id: n.id, nome: n.nome, ordemNoMapa: n.ordem_no_mapa,
      grupos: grupos.filter((g) => g.natureza_id === n.id).map((g) => ({ id: g.id, nome: g.nome, subgrupos: subgrupos.filter((s) => s.grupo_id === g.id).map((s) => ({ id: s.id, nome: s.nome, pedeArea: s.pede_area })) })),
    })),
    outros: outros.map((o) => ({ texto: o.texto, naturezaId: o.natureza_id, natureza: o.natureza, grupoId: o.grupo_id, grupo: o.grupo, vezes: o.vezes })),
  };
}

export function cadastrosDasOcorrencias(r: Hono<AmbienteApi>, dep: { banco: Banco; agora?: () => Date }): void {
  const agora = () => dep.agora?.() ?? new Date();
  const soAdministrador = async (c: Context<AmbienteApi>): Promise<Response | null> =>
    (await ehAdministrador(dep.banco, c.get('usuarioId'), hojeRecife(agora()))) ? null : c.json({ erro: MSG_SO_O_ADMINISTRADOR }, 403);
  const idDoCaminho = (c: Context<AmbienteApi>): string | null => {
    const v = c.req.param('id') ?? '';
    return Id.safeParse(v).success ? v : null;
  };
  const gravar = <T>(c: Context<AmbienteApi>, f: (tx: Consulta) => Promise<T>) => comUsuario(dep.banco, c.get('usuarioId'), f);
  /** O nome repetido e o item em uso vêm do banco: viram 409 com a frase. */
  const tentar = async (c: Context<AmbienteApi>, f: () => Promise<Response>): Promise<Response> => {
    try {
      return await f();
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  };

  // ---- a classificação e os motivos, do administrador ----
  r.get('/ocorrencias/cadastros/classificacao', async (c) => (await soAdministrador(c)) ?? c.json(await classificacao(dep.banco)));

  /** Criar, mudar e apagar de uma lista do administrador; o nome repetido e o item em uso saem do banco como 409. */
  const lista = <N, E>(
    caminho: string, tabela: string, novo: Parameters<typeof lerCorpo<N>>[1], edicao: Parameters<typeof lerCorpo<E>>[1],
    inserir: (tx: Consulta, d: N) => Promise<string>, atualizar: (tx: Consulta, id: string, d: E) => Promise<void>,
  ) => {
    r.post(`/ocorrencias/cadastros/${caminho}`, async (c) => {
      const negado = await soAdministrador(c);
      if (negado) return negado;
      const corpo = await lerCorpo(c, novo);
      if (!corpo.ok) return corpo.resposta;
      return tentar(c, async () => c.json({ id: await gravar(c, (tx) => inserir(tx, corpo.dados)) }, 201));
    });
    r.patch(`/ocorrencias/cadastros/${caminho}/:id`, async (c) => {
      const negado = await soAdministrador(c);
      if (negado) return negado;
      const id = idDoCaminho(c);
      if (!id || !(await dep.banco.query(`select 1 from ${tabela} where id = $1`, [id])).rows.length) return c.json({ erro: NAO_ENCONTRADO }, 404);
      const corpo = await lerCorpo(c, edicao);
      if (!corpo.ok) return corpo.resposta;
      return tentar(c, async () => {
        await gravar(c, (tx) => atualizar(tx, id, corpo.dados));
        return c.json({ id });
      });
    });
    r.delete(`/ocorrencias/cadastros/${caminho}/:id`, async (c) => {
      const negado = await soAdministrador(c);
      if (negado) return negado;
      const id = idDoCaminho(c);
      if (!id || !(await dep.banco.query(`select 1 from ${tabela} where id = $1`, [id])).rows.length) return c.json({ erro: NAO_ENCONTRADO }, 404);
      return tentar(c, async () => {
        await gravar(c, (tx) => tx.query(`delete from ${tabela} where id = $1`, [id]));
        return c.body(null, 204);
      });
    });
  };
  const um = async (tx: Consulta, sql: string, p: unknown[]) => (await tx.query<{ id: string }>(sql, p)).rows[0]!.id;
  lista('naturezas', 'ocorrencia_natureza', NovaNatureza, EdicaoNatureza,
    // a natureza nova vai para o fim da ordem do Mapa
    (tx, d) => um(tx, 'insert into ocorrencia_natureza (nome, ordem_no_mapa) select $1, coalesce(max(ordem_no_mapa), 0) + 1 from ocorrencia_natureza returning id', [d.nome]),
    async (tx, id, d) => void (await tx.query('update ocorrencia_natureza set nome = $2, ordem_no_mapa = coalesce($3, ordem_no_mapa) where id = $1', [id, d.nome, d.ordemNoMapa ?? null])));
  lista('grupos', 'ocorrencia_grupo', NovoGrupo, EdicaoGrupo,
    (tx, d) => um(tx, 'insert into ocorrencia_grupo (natureza_id, nome) values ($1, $2) returning id', [d.naturezaId, d.nome]),
    async (tx, id, d) => void (await tx.query('update ocorrencia_grupo set nome = $2 where id = $1', [id, d.nome])));
  lista('subgrupos', 'ocorrencia_subgrupo', NovoSubgrupo, EdicaoSubgrupo,
    (tx, d) => um(tx, 'insert into ocorrencia_subgrupo (grupo_id, nome, pede_area) values ($1, $2, $3) returning id', [d.grupoId, d.nome, d.pedeArea]),
    async (tx, id, d) => void (await tx.query('update ocorrencia_subgrupo set nome = $2, pede_area = $3 where id = $1', [id, d.nome, d.pedeArea])));

  r.post('/ocorrencias/cadastros/outros/virar', async (c) => {
    const negado = await soAdministrador(c);
    if (negado) return negado;
    const corpo = await lerCorpo(c, VirarItem);
    if (!corpo.ok) return corpo.resposta;
    const { grupoId, texto, pedeArea } = corpo.dados;
    if (!(await dep.banco.query('select 1 from ocorrencia_grupo where id = $1', [grupoId])).rows.length) return c.json({ erro: 'Escolha o grupo.' }, 400);
    const id = await gravar(c, async (tx) => {
      const jaTem = (await tx.query<{ id: string; nome: string }>('select id, nome from ocorrencia_subgrupo where grupo_id = $1', [grupoId])).rows.find((s) => normalizar(s.nome) === normalizar(texto));
      const subgrupo = jaTem?.id ?? (await um(tx, 'insert into ocorrencia_subgrupo (grupo_id, nome, pede_area) values ($1, $2, $3) returning id', [grupoId, texto, pedeArea]));
      await tx.query('update ocorrencia set subgrupo_id = $3, outro = null, atualizado_em = $4 where grupo_id = $1 and lower(trim(outro)) = lower($2)', [grupoId, texto, subgrupo, agora().toISOString()]);
      return subgrupo;
    });
    return c.json({ id }, 201);
  });

  r.get('/ocorrencias/cadastros/motivos', async (c) => {
    const negado = await soAdministrador(c);
    if (negado) return negado;
    const { rows } = await dep.banco.query<{ id: string; nome: string; conta_no_mapa: MotivoCadastrado['contaNoMapa']; linha_no_mapa: string | null; exige_classificacao: boolean }>('select * from ocorrencia_motivo order by nome');
    return c.json(rows.map((m): MotivoCadastrado => ({ id: m.id, nome: m.nome, contaNoMapa: m.conta_no_mapa, linhaNoMapa: m.linha_no_mapa, exigeClassificacao: m.exige_classificacao })));
  });
  lista('motivos', 'ocorrencia_motivo', MotivoDoCadastro, MotivoDoCadastro,
    (tx, d) => um(tx, 'insert into ocorrencia_motivo (nome, conta_no_mapa, linha_no_mapa, exige_classificacao) values ($1, $2, $3, $4) returning id', [d.nome, d.contaNoMapa, d.linhaNoMapa, d.exigeClassificacao]),
    async (tx, id, d) => void (await tx.query('update ocorrencia_motivo set nome = $2, conta_no_mapa = $3, linha_no_mapa = $4, exige_classificacao = $5 where id = $1', [id, d.nome, d.contaNoMapa, d.linhaNoMapa, d.exigeClassificacao])));

  // ---- o que é do grupamento ----
  /** O grupamento da unidade do caminho (404 se ela não existe). */
  const grupamento = async (c: Context<AmbienteApi>): Promise<string | null> => {
    const u = c.req.param('u') ?? '';
    return Id.safeParse(u).success && (await dep.banco.query('select 1 from unidade where id = $1', [u])).rows.length ? grupamentoDe(dep.banco, u) : null;
  };
  const vendo = async (c: Context<AmbienteApi>): Promise<string | Response> => {
    const gb = await grupamento(c);
    if (!gb) return c.json({ erro: MSG_SEM_GB }, 404);
    return (await porNivelOuCompetencia(dep.banco, c.get('usuarioId'), gb, agora())) ? gb : c.json({ erro: MSG_SEM_GRUPAMENTO }, 403);
  };
  const mantemHabilitados = async (usuarioId: string, gb: string): Promise<boolean> => {
    const hoje = hojeRecife(agora());
    return (await ehAdministrador(dep.banco, usuarioId, hoje)) || (await temPapel(dep.banco, usuarioId, gb, GESTAO, hoje)) || (await donaDaCompetencia(dep.banco, usuarioId, 'ocorrencias', gb, hoje)) !== null;
  };
  /** As SBs do grupamento. */
  const secoesDe = async (gb: string) =>
    (await dep.banco.query<{ id: string; sigla: string; atua: boolean }>(
      'select u.id, u.sigla, u.atua_em_qualquer_lugar as atua from unidade u join unidade g on g.caminho @> u.caminho join tipo_unidade t on t.codigo = u.tipo where g.id = $1 and t.atende_ocorrencias and u.ate is null order by u.sigla',
      [gb],
    )).rows;

  /** O grupamento e as unidades de baixo (as em vigor), para a árvore da escolha. */
  const arvoreDe = async (gb: string) =>
    (await dep.banco.query<{ id: string; sigla: string; mae_id: string | null }>(
      'select u.id, u.sigla, case when u.id = $1 then null else u.mae_id end as mae_id from unidade u join unidade g on g.caminho @> u.caminho where g.id = $1 and u.ate is null order by nlevel(u.caminho), u.sigla',
      [gb],
    )).rows.map((u) => ({ id: u.id, sigla: u.sigla, maeId: u.mae_id }));

  r.get('/unidades/:u/ocorrencias/area', async (c) => {
    const gb = await vendo(c);
    if (gb instanceof Response) return gb;
    const municipios = (await dep.banco.query<{ codigo_ibge: string; nome: string; unidade_id: string | null }>(
      'select m.codigo_ibge, m.nome, a.unidade_id from municipio m left join ocorrencia_area_de_atendimento a on a.codigo_ibge = m.codigo_ibge order by m.nome',
    )).rows;
    const resposta: AreaDeAtendimento = {
      municipios: municipios.map((m) => ({ codigoIbge: m.codigo_ibge, nome: m.nome, unidadeId: m.unidade_id })),
      unidades: (await secoesDe(gb)).map((u) => ({ id: u.id, sigla: u.sigla, atuaEmQualquerLugar: u.atua })),
      arvore: await arvoreDe(gb),
    };
    return c.json(resposta);
  });

  r.put('/unidades/:u/ocorrencias/area/:codigo', async (c) => {
    const gb = await vendo(c);
    if (gb instanceof Response) return gb;
    const corpo = await lerCorpo(c, AreaDoMunicipio);
    if (!corpo.ok) return corpo.resposta;
    const codigo = c.req.param('codigo');
    if (!(await dep.banco.query('select 1 from municipio where codigo_ibge = $1', [codigo])).rows.length) return c.json({ erro: 'Município não encontrado.' }, 404);
    const secoes = new Set((await secoesDe(gb)).map((u) => u.id));
    const atual = (await dep.banco.query<{ unidade_id: string }>('select unidade_id from ocorrencia_area_de_atendimento where codigo_ibge = $1', [codigo])).rows[0]?.unidade_id;
    if (atual && !secoes.has(atual)) return c.json({ erro: 'Este município é atendido por outro grupamento.' }, 409);
    const { unidadeId } = corpo.dados;
    if (unidadeId && !secoes.has(unidadeId)) return c.json({ erro: 'Escolha uma SB deste grupamento.' }, 400);
    await gravar(c, (tx) =>
      unidadeId
        ? tx.query('insert into ocorrencia_area_de_atendimento (codigo_ibge, unidade_id) values ($1, $2) on conflict (codigo_ibge) do update set unidade_id = excluded.unidade_id', [codigo, unidadeId])
        : tx.query('delete from ocorrencia_area_de_atendimento where codigo_ibge = $1', [codigo]),
    );
    return c.json({ codigoIbge: codigo });
  });

  r.put('/unidades/:u/ocorrencias/em-qualquer-lugar', async (c) => {
    const gb = await vendo(c);
    if (gb instanceof Response) return gb;
    const corpo = await lerCorpo(c, AtuaEmQualquerLugar);
    if (!corpo.ok) return corpo.resposta;
    const { unidadeId, atua } = corpo.dados;
    if (!(await secoesDe(gb)).some((u) => u.id === unidadeId)) return c.json({ erro: 'Escolha uma SB deste grupamento.' }, 400);
    await gravar(c, (tx) => tx.query('update unidade set atua_em_qualquer_lugar = $2 where id = $1', [unidadeId, atua]));
    return c.json({ unidadeId });
  });

  r.get('/unidades/:u/ocorrencias/despacho', async (c) => {
    const gb = await vendo(c);
    if (gb instanceof Response) return gb;
    const doGrupamento = 'exists (select 1 from unidade g where g.id = $3 and g.caminho @> un.caminho)';
    const pelaEscala = (await dep.banco.query<{ militar_id: string; nome: string; sigla: string; funcao: string; inicio: string; fim: string }>(
      `select distinct s.militar_id, ${NOME} as nome, un.sigla, f.nome as funcao, to_char(s.inicio, 'HH24:MI') as inicio, to_char(s.fim, 'HH24:MI') as fim from ${NA_ESCALA_AGORA} s
         join funcao f on f.id = s.funcao_id join militar m on m.id = s.militar_id join posto_grad po on po.id = m.posto_grad_id join unidade un on un.id = s.unidade_id
        where f.despacha_ocorrencias and ${doGrupamento} order by 2`,
      [...instanteNaEscala(agora()), gb],
    )).rows;
    const assumiram = (await dep.banco.query<{ militar_id: string; nome: string; sigla: string; fazendo: string | null; assumido_em: Date | string }>(
      `select d.militar_id, ${NOME} as nome, coalesce(un.sigla, '') as sigla, d.assumido_em,
              (select concat_ws(', ', f.nome, g.nome) from ${NA_ESCALA_AGORA.replaceAll('$1', '$3').replaceAll('$2::time', '$4::time')} s left join funcao f on f.id = s.funcao_id left join modelo_guarnicao g on g.id = s.modelo_id where s.militar_id = m.id limit 1) as fazendo
         from despacho_assumido d
         join militar m on m.id = d.militar_id join posto_grad po on po.id = m.posto_grad_id
         left join lateral (select r.unidade_id from rastreio r where r.militar_id = m.id and r.desde <= $2::date and (r.ate is null or r.ate >= $2::date) order by r.desde desc limit 1) l on true
         left join unidade un on un.id = l.unidade_id
        where d.unidade_id = $1 and d.dia_de_servico = $2::date order by d.assumido_em`,
      [gb, diaDeServico(agora()), ...instanteNaEscala(agora())],
    )).rows;
    const habilitados = (await dep.banco.query<{ id: string; militar_id: string; nome: string; matricula: string; sigla: string; incluido_por: string | null; incluido_em: Date | string }>(
      `select h.id, h.militar_id, m.matricula, ${NOME} as nome, coalesce(un.sigla, '') as sigla, coalesce(pi.sigla || ' ' || mi.nome_guerra, us.nome) as incluido_por, h.incluido_em
         from despachante_habilitado h join militar m on m.id = h.militar_id join posto_grad po on po.id = m.posto_grad_id
         left join lateral (select r.unidade_id from rastreio r where r.militar_id = m.id and r.desde <= $2::date and (r.ate is null or r.ate >= $2::date) order by r.desde desc limit 1) l on true
         left join unidade un on un.id = l.unidade_id
         left join usuario us on us.id = h.incluido_por left join militar mi on mi.id = us.militar_id left join posto_grad pi on pi.id = mi.posto_grad_id
        where h.unidade_id = $1 and h.tirado_em is null order by 4`,
      [gb, hojeRecife(agora())],
    )).rows;
    const iso = (v: Date | string) => new Date(v).toISOString();
    const resposta: QuemDespacha = {
      podeEditar: await mantemHabilitados(c.get('usuarioId'), gb),
      pelaEscala: pelaEscala.map((x) => ({ militarId: x.militar_id, nome: x.nome, unidadeSigla: x.sigla, funcao: x.funcao, inicio: x.inicio, fim: x.fim })),
      assumiram: assumiram.map((x) => ({ militarId: x.militar_id, nome: x.nome, unidadeSigla: x.sigla, fazendo: x.fazendo || null, assumidoEm: iso(x.assumido_em) })),
      habilitados: habilitados.map((x) => ({ id: x.id, militarId: x.militar_id, nome: x.nome, matricula: x.matricula, unidadeSigla: x.sigla, incluidoPor: x.incluido_por, incluidoEm: iso(x.incluido_em) })),
    };
    return c.json(resposta);
  });

  r.post('/unidades/:u/ocorrencias/despachantes', async (c) => {
    const gb = await grupamento(c);
    if (!gb) return c.json({ erro: MSG_SEM_GB }, 404);
    if (!(await mantemHabilitados(c.get('usuarioId'), gb))) return c.json({ erro: MSG_SO_O_GESTOR }, 403);
    const corpo = await lerCorpo(c, NovoDespachante);
    if (!corpo.ok) return corpo.resposta;
    const { militarId } = corpo.dados;
    if (!(await dep.banco.query('select 1 from militar where id = $1', [militarId])).rows.length) return c.json({ erro: 'Militar não encontrado.' }, 400);
    if ((await dep.banco.query('select 1 from despachante_habilitado where unidade_id = $1 and militar_id = $2 and tirado_em is null', [gb, militarId])).rows.length) return c.json({ erro: 'Este militar já está habilitado.' }, 409);
    const id = await gravar(c, (tx) => um(tx, 'insert into despachante_habilitado (unidade_id, militar_id, incluido_por, incluido_em) values ($1, $2, $3, $4) returning id', [gb, militarId, c.get('usuarioId'), agora().toISOString()]));
    return c.json({ id }, 201);
  });

  r.delete('/unidades/:u/ocorrencias/despachantes/:id', async (c) => {
    const gb = await grupamento(c);
    if (!gb) return c.json({ erro: MSG_SEM_GB }, 404);
    if (!(await mantemHabilitados(c.get('usuarioId'), gb))) return c.json({ erro: MSG_SO_O_GESTOR }, 403);
    const id = idDoCaminho(c);
    const tirado = id
      ? await gravar(c, async (tx) => (await tx.query('update despachante_habilitado set tirado_em = $3, tirado_por = $4 where id = $1 and unidade_id = $2 and tirado_em is null returning id', [id, gb, agora().toISOString(), c.get('usuarioId')])).rows.length > 0)
      : false;
    return tirado ? c.body(null, 204) : c.json({ erro: NAO_ENCONTRADO }, 404);
  });
}
