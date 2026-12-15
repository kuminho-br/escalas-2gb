// As rotas do registro de ocorrências (6.210.1): o serviço do dia, o ciclo, as guarnições e o despacho. Toda rota passa pelo "quem vê" e pelo "quem edita" (o estado das vítimas é dado de saúde).
import {
  AlteracaoDaOcorrencia, BaixaDaGuarnicao, CABECALHO_DA_CHAVE, Data, FinalizacaoDaOcorrencia, Id, MilitaresDoEmpenho, MSG_SO_QUEM_DESPACHA, NovaOcorrencia, NovoAndamento, NovoEmpenho, NovoHorario, VoltaDaGuarnicao,
  type CatalogosDeOcorrencias, type SemMudanca, type ServicoDeOcorrencias,
} from 'contratos';
import { createHash } from 'node:crypto';
import { diaDeServico } from 'dominio';
import { Hono, type Context } from 'hono';
import { routePath } from 'hono/route';
import { exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { lerCorpo } from '../erros.ts';
import { grupamentoDe, leituraDa, pessoaNoInstante, type Pessoa } from './acesso.ts';
import { cadastrosDasOcorrencias } from './cadastros.ts';
import * as ciclo from './ciclo.ts';
import { consultasDasOcorrencias } from './consultas.ts';
import { candidatasDoDia, marcaDoDia } from './marca.ts';
import { mensagemDa } from './mensagem.ts';
import { CHAVE_VALIDA, chaveDoPedido, JaFeito, MSG_CHAVE_INVALIDA, repetirSeJaFeito, reservarChave } from './repeticao.ts';
import { baixar, conferirBaixa, painel, voltar } from './painel.ts';

const MSG_SO_EM_SERVICO = 'Só quem está de serviço assume o despacho.';

/** O que a tela diz de quem a abre. */
function euDe(p: Pessoa): ServicoDeOcorrencias['eu'] {
  return {
    despacha: p.despacho.despacha, por: p.despacho.por, podeAssumir: !p.despacho.despacha && p.emServico.length > 0,
    unidadeSugeridaId: (p.emServico.find((s) => s.despacha) ?? p.emServico[0])?.unidadeId ?? null,
  };
}

async function servicoDoDia(c: Consulta, p: Pessoa, dia: string, marca: string): Promise<ServicoDeOcorrencias> {
  // no dia que está correndo continuam na tela as abertas de antes e toda ocorrência com guarnição ainda fora, para alguém poder marcar (o mesmo critério da marca)
  const candidatas = await ciclo.linhas(c, candidatasDoDia(dia, p.agora), [dia]);
  const visiveis: ciclo.Linha[] = [];
  for (const l of candidatas) if (await leituraDa(c, p, ciclo.noAcesso(l))) visiveis.push(l);
  const ocorrencias = await ciclo.montar(c, p, visiveis);
  const guarnicoes = await painel(c, p);
  // a versão sai do conteúdo: muda com qualquer coisa que mude na tela (a escala e a baixa também), e não depende do relógio de quem gravou
  const eu = euDe(p);
  const versao = createHash('sha1').update(JSON.stringify([ocorrencias, guarnicoes, eu])).digest('base64url');
  return { dia, ocorrencias, guarnicoes, versao, marca, eu };
}

async function catalogos(c: Consulta): Promise<CatalogosDeOcorrencias> {
  const naturezas = (await c.query<{ id: string; nome: string }>('select id, nome from ocorrencia_natureza order by ordem_no_mapa, nome')).rows;
  const grupos = (await c.query<{ id: string; natureza_id: string; nome: string }>('select id, natureza_id, nome from ocorrencia_grupo order by nome')).rows;
  const subgrupos = (await c.query<{ id: string; grupo_id: string; nome: string; pede_area: boolean }>('select id, grupo_id, nome, pede_area from ocorrencia_subgrupo order by nome')).rows;
  const motivos = (await c.query<{ id: string; nome: string; conta_no_mapa: CatalogosDeOcorrencias['motivos'][number]['contaNoMapa']; exige_classificacao: boolean }>('select id, nome, conta_no_mapa, exige_classificacao from ocorrencia_motivo order by nome')).rows;
  const municipios = (await c.query<{ codigo_ibge: string; nome: string; unidade_id: string | null }>(
    'select m.codigo_ibge, m.nome, a.unidade_id from municipio m left join ocorrencia_area_de_atendimento a on a.codigo_ibge = m.codigo_ibge order by m.nome',
  )).rows;
  const unidades = (await c.query<{ id: string; sigla: string; atua: boolean }>(
    `select u.id, u.sigla, u.atua_em_qualquer_lugar as atua from unidade u
      where u.ate is null and exists (select 1 from tipo_unidade t where t.codigo = u.tipo and t.atende_ocorrencias)
        and exists (select 1 from unidade gb join tipo_unidade t on t.codigo = gb.tipo where t.reune_ocorrencias and gb.caminho @> u.caminho)
      order by u.sigla`,
  )).rows;
  // o grupamento (que reúne as ocorrências) e as unidades de baixo, em vigor; a mãe que ficou fora da árvore vira "sem mãe"
  const dentro = (await c.query<{ id: string; sigla: string; mae_id: string | null }>(
    `select u.id, u.sigla, u.mae_id from unidade u
      where u.ate is null and exists (select 1 from unidade gb join tipo_unidade t on t.codigo = gb.tipo where t.reune_ocorrencias and gb.caminho @> u.caminho)
      order by nlevel(u.caminho), u.sigla`,
  )).rows;
  const ids = new Set(dentro.map((u) => u.id));
  return {
    naturezas: naturezas.map((n) => ({
      ...n,
      grupos: grupos.filter((g) => g.natureza_id === n.id).map((g) => ({ id: g.id, nome: g.nome, subgrupos: subgrupos.filter((s) => s.grupo_id === g.id).map((s) => ({ id: s.id, nome: s.nome, pedeArea: s.pede_area })) })),
    })),
    motivos: motivos.map((m) => ({ id: m.id, nome: m.nome, contaNoMapa: m.conta_no_mapa, exigeClassificacao: m.exige_classificacao })),
    municipios: municipios.map((m) => ({ codigoIbge: m.codigo_ibge, nome: m.nome, unidadeId: m.unidade_id })),
    unidades: unidades.map((u) => ({ id: u.id, sigla: u.sigla, atuaEmQualquerLugar: u.atua })),
    arvore: dentro.map((u) => ({ id: u.id, sigla: u.sigla, maeId: u.mae_id && ids.has(u.mae_id) ? u.mae_id : null })),
  };
}

export function rotasOcorrencias(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/ocorrencias', '/ocorrencias/*', '/empenhos/*', '/guarnicoes/:id/baixa', '/guarnicoes/:id/voltou', '/unidades/:u/ocorrencias/*']) r.use(caminho, sessao);
  // a fila sem sinal (6.210.5): a repetição de um envio já gravado responde 200, sem gravar de novo. Ficam fora o "Assumir o despacho" e o ajuste de quem estava na guarnição (dependem do servidor na hora)
  const repete = repetirSeJaFeito();
  r.post('/ocorrencias', repete);
  r.patch('/ocorrencias/:id', repete);
  for (const fim of ['andamentos', 'finalizar', 'reabrir', 'empenhos']) r.post(`/ocorrencias/:id/${fim}`, repete);
  r.post('/empenhos/:id/horarios', repete);
  r.delete('/empenhos/:id/horarios/:horario', repete);
  r.post('/guarnicoes/:id/baixa', repete);
  r.post('/guarnicoes/:id/voltou', repete);
  cadastrosDasOcorrencias(r, dep);
  consultasDasOcorrencias(r, dep);

  const agora = () => dep.agora?.() ?? new Date();
  const pessoa = (c: Context<AmbienteApi>, banco: Consulta = dep.banco) => pessoaNoInstante(banco, c.get('usuarioId'), agora());
  /** O id do caminho, ou 404. */
  const id = (c: Context<AmbienteApi>, oQue = ciclo.MSG_NAO_ENCONTRADA): string => {
    const v = c.req.param('id') ?? '';
    if (!Id.safeParse(v).success) throw new ciclo.Falha(oQue, 404);
    return v;
  };
  /** Roda a ação numa transação com quem grava; a `Falha` vira a resposta com a frase e o status dela. */
  const responder = async (c: Context<AmbienteApi>, f: () => Promise<Response>): Promise<Response> => {
    try {
      return await f();
    } catch (e) {
      // dois envios da mesma chave ao mesmo tempo: o outro gravou, este só confirma
      if (e instanceof JaFeito) return c.json({ repetido: true }, 200);
      if (e instanceof ciclo.Falha) return c.json({ erro: e.message }, e.status);
      // dois toques ao mesmo tempo (ou a fila repetindo um envio): o banco guarda um só
      if ((e as { code?: string } | null)?.code === '23505') return c.json({ erro: 'Isso acabou de ser registrado. Confira a tela e tente de novo.' }, 409);
      throw e;
    }
  };
  const gravar = <T>(c: Context<AmbienteApi>, f: (tx: Consulta, p: Pessoa) => Promise<T>): Promise<T> =>
    comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      // a chave do pedido (a fila sem sinal) é reservada na mesma transação: a recusa a desfaz junto
      const chave = chaveDoPedido(c.req.header(CABECALHO_DA_CHAVE));
      if (chave && !CHAVE_VALIDA.test(chave)) throw new ciclo.Falha(MSG_CHAVE_INVALIDA, 400);
      if (chave) await reservarChave(tx, chave, c.get('usuarioId'), routePath(c), agora());
      return f(tx, await pessoa(c, tx));
    });

  r.get('/ocorrencias/catalogos', async (c) => c.json(await catalogos(dep.banco)));

  r.get('/ocorrencias/servico', (c) =>
    responder(c, async () => {
      const dia = c.req.query('dia') ?? diaDeServico(agora());
      if (!Data.safeParse(dia).success) return c.json({ erro: 'Dia inválido.' }, 400);
      // a marca vem antes de tudo: igual à da tela, nada mudou e a resposta é só isso (a marca da resposta cheia também sai antes da leitura, para uma gravação no meio aparecer na releitura seguinte)
      const marca = await marcaDoDia(dep.banco, dia, agora(), c.get('usuarioId'));
      if (c.req.query('marca') === marca) return c.json({ semMudanca: true, marca } satisfies SemMudanca);
      return c.json(await servicoDoDia(dep.banco, await pessoa(c), dia, marca));
    }),
  );

  r.post('/ocorrencias/despacho/assumir', (c) =>
    responder(c, async () => {
      const eu = await gravar(c, async (tx, p) => {
        if (!p.militarId || !p.emServico.length) throw new ciclo.Falha(MSG_SO_EM_SERVICO, 403);
        let gb: string | null = null;
        for (const s of p.emServico) gb ??= await grupamentoDe(tx, s.unidadeId);
        if (!gb) throw new ciclo.Falha('O despacho se assume de serviço numa unidade de um grupamento.', 403);
        await tx.query('insert into despacho_assumido (militar_id, unidade_id, dia_de_servico, assumido_em) values ($1, $2, $3, $4) on conflict (militar_id, unidade_id, dia_de_servico) do nothing', [
          p.militarId, gb, diaDeServico(p.agora), p.agora.toISOString(),
        ]);
        return euDe(await pessoa(c, tx));
      });
      return c.json(eu);
    }),
  );

  r.post('/ocorrencias', (c) =>
    responder(c, async () => {
      // quem não despacha recebe 403 antes de o corpo ser lido
      if (!(await pessoa(c)).despacho.despacha) return c.json({ erro: MSG_SO_QUEM_DESPACHA }, 403);
      const corpo = await lerCorpo(c, NovaOcorrencia);
      if (!corpo.ok) return corpo.resposta;
      const feita = await gravar(c, async (tx, p) => ciclo.lerOcorrencia(tx, p, await ciclo.acionar(tx, p, corpo.dados)));
      return c.json(feita, 201);
    }),
  );

  /** As ações sobre uma ocorrência: conferem que a pessoa a vê, leem o corpo, gravam e devolvem a ocorrência. */
  const naOcorrencia = <T>(caminho: 'patch' | 'post', rota: string, esquema: Parameters<typeof lerCorpo<T>>[1] | null, acao: (tx: Consulta, p: Pessoa, ocorrenciaId: string, dados: T) => Promise<void>, status: 200 | 201 = 200) =>
    r[caminho](rota, (c) =>
      responder(c, async () => {
        const ocorrenciaId = id(c);
        await ciclo.ocorrenciaVista(dep.banco, await pessoa(c), ocorrenciaId);
        let dados = undefined as T;
        if (esquema) {
          const corpo = await lerCorpo(c, esquema);
          if (!corpo.ok) return corpo.resposta;
          dados = corpo.dados;
        }
        return c.json(await gravar(c, async (tx, p) => {
          await acao(tx, p, ocorrenciaId, dados);
          return ciclo.lerOcorrencia(tx, p, ocorrenciaId);
        }), status);
      }),
    );
  naOcorrencia('patch', '/ocorrencias/:id', AlteracaoDaOcorrencia, ciclo.alterar);
  naOcorrencia('post', '/ocorrencias/:id/andamentos', NovoAndamento, ciclo.registrarAndamento);
  naOcorrencia('post', '/ocorrencias/:id/finalizar', FinalizacaoDaOcorrencia, ciclo.finalizar);
  naOcorrencia('post', '/ocorrencias/:id/reabrir', null, ciclo.reabrir);
  naOcorrencia('post', '/ocorrencias/:id/empenhos', NovoEmpenho, ciclo.empenhar, 201);

  r.get('/ocorrencias/:id/mensagem', (c) =>
    responder(c, async () => {
      const p = await pessoa(c);
      const ocorrenciaId = id(c);
      const l = await ciclo.ocorrenciaVista(dep.banco, p, ocorrenciaId);
      if (l.estado === 'finalizada' && l.conta_no_mapa === 'nao_conta') return c.json({ erro: 'Ocorrência anulada não gera mensagem.' }, 409);
      return c.json({ texto: mensagemDa(await ciclo.lerOcorrencia(dep.banco, p, ocorrenciaId)) });
    }),
  );

  /** As ações sobre um empenho: devolvem a ocorrência dele. */
  const noEmpenho = <T>(metodo: 'post' | 'put', rota: string, esquema: Parameters<typeof lerCorpo<T>>[1], acao: (tx: Consulta, p: Pessoa, empenhoId: string, dados: T) => Promise<string>) =>
    r[metodo](rota, (c) =>
      responder(c, async () => {
        const empenhoId = id(c, 'Empenho não encontrado.');
        // a permissão antes do formato: quem não vê a ocorrência do empenho não passa daqui
        const de = (await dep.banco.query<{ ocorrencia_id: string }>('select ocorrencia_id from ocorrencia_empenho where id = $1', [empenhoId])).rows[0];
        if (!de) return c.json({ erro: 'Empenho não encontrado.' }, 404);
        await ciclo.ocorrenciaVista(dep.banco, await pessoa(c), de.ocorrencia_id);
        const corpo = await lerCorpo(c, esquema);
        if (!corpo.ok) return corpo.resposta;
        return c.json(await gravar(c, async (tx, p) => ciclo.lerOcorrencia(tx, p, await acao(tx, p, empenhoId, corpo.dados))));
      }),
    );
  noEmpenho('post', '/empenhos/:id/horarios', NovoHorario, ciclo.registrarHorario);
  noEmpenho('put', '/empenhos/:id/militares', MilitaresDoEmpenho, ciclo.ajustarMilitares);
  r.delete('/empenhos/:id/horarios/:horario', (c) =>
    responder(c, async () => {
      const empenhoId = id(c, 'Empenho não encontrado.');
      return c.json(await gravar(c, async (tx, p) => ciclo.lerOcorrencia(tx, p, await ciclo.desfazerHorario(tx, p, empenhoId, c.req.param('horario') ?? ''))));
    }),
  );

  r.post('/guarnicoes/:id/baixa', (c) =>
    responder(c, async () => {
      const guarnicaoId = id(c, 'Guarnição não encontrada.');
      // a permissão antes do formato (a ação a repete, dentro da transação)
      await conferirBaixa(dep.banco, await pessoa(c), guarnicaoId);
      const corpo = await lerCorpo(c, BaixaDaGuarnicao);
      if (!corpo.ok) return corpo.resposta;
      await gravar(c, (tx, p) => baixar(tx, p, guarnicaoId, corpo.dados));
      return c.json({ id: guarnicaoId });
    }),
  );
  r.post('/guarnicoes/:id/voltou', (c) =>
    responder(c, async () => {
      const guarnicaoId = id(c, 'Guarnição não encontrada.');
      // o corpo é opcional: a fila sem sinal manda a hora do toque
      const volta = VoltaDaGuarnicao.safeParse(await c.req.json().catch(() => ({})));
      if (!volta.success) return c.json({ erro: volta.error.issues[0]?.message ?? 'Hora inválida.' }, 400);
      await gravar(c, (tx, p) => voltar(tx, p, guarnicaoId, volta.data.em));
      return c.json({ id: guarnicaoId });
    }),
  );

  return r;
}
