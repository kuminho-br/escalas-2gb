// As rotas das instruções (6.88): o cronograma e o material (a gestão da unidade), o depósito de arquivos, a leitura (cada militar, ou a gestão por ele) e a função do adjunto de dia.
import { AlteracaoDaInstrucao, ConfigDoAdjuntoNova, Data, Id, LeituraPorOutro, MaterialNovo, MesDasFotos, NovaInstrucao, NovoRegistroDoAdjunto } from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, GESTAO, podeNoAssunto, temPapel, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { diaDeServicoDe, noDiaDeServico } from '../escala/dia-de-servico.ts';
import { adjuntoEscalado, deServicoNoDia, gravarAplicacao, lerAplicacao, MSG_SO_NO_PROPRIO_DIA, podeRegistrar, RecusaDoAdjuntoQueSaiu } from './aplicacao.ts';
import { apagarFotos, apagarFotosDoMes, ehSictDe, fotoDaUnidade, guardarFoto, mesesComFoto, MSG_FOTO_NAO_ENCONTRADA, podeApagarFoto } from './fotos.ts';
import { painelDaSemana } from './painel.ts';
import { apagarArquivo, guardarArquivo, lerArquivo, RecusaDoArquivo, TAMANHO_MAXIMO, MSG_ARQUIVO_GRANDE, responderArquivo, CACHE_DO_ARQUIVO } from './arquivos.ts';
import { cadeiaDaUnidade, configDoAdjunto, instrucoesDaUnidade, lerInstrucao, lotacaoVigente, militarVeAUnidade, minhasInstrucoes, unidadeDaInstrucao, vigentesNaUnidade } from './cronograma.ts';
import { exigirSemTrava } from '../travas/travas.ts';

const MSG_NAO_E_MILITAR = 'Esta conta não é de um militar.';
const MSG_INSTRUCAO_NAO_ENCONTRADA = 'Instrução não encontrada.';
const MSG_FIM_ANTES = 'A instrução não pode terminar antes de começar.';
const MSG_COM_REGISTROS = 'Esta instrução já tem leituras ou registros do adjunto. Não dá para apagar.';

export function rotasInstrucoes(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/instrucoes', '/instrucoes/*', '/materiais/*', '/arquivos/*', '/minhas-instrucoes', '/unidades/:u/instrucoes', '/unidades/:u/instrucoes/*', '/unidades/:u/aplicacao', '/unidades/:u/aplicacao/*']) r.use(caminho, sessao);

  const militarDaConta = async (c: Context<AmbienteApi>): Promise<string | null> => (await dep.banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1 and ativo', [c.get('usuarioId')])).rows[0]?.militar_id ?? null;
  /** A unidade da instrução (404 se o id não é de uma). */
  const daInstrucao = async (c: Context<AmbienteApi>): Promise<{ id: string; unidadeId: string } | Response> => {
    const id = c.req.param('id') ?? '';
    const unidadeId = Id.safeParse(id).success ? await unidadeDaInstrucao(dep.banco, id) : null;
    return unidadeId ? { id, unidadeId } : c.json({ erro: MSG_INSTRUCAO_NAO_ENCONTRADA }, 404);
  };

  // ---- o cronograma ----
  r.get('/unidades/:u/instrucoes', async (c) => {
    const unidadeId = c.req.param('u');
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const data = { test: (s: string) => Data.safeParse(s).success };
    const de = c.req.query('de');
    const ate = c.req.query('ate');
    if ((de && !data.test(de)) || (ate && !data.test(ate))) return c.json({ erro: 'Período inválido.' }, 400);
    return c.json(await instrucoesDaUnidade(dep.banco, unidadeId, de ?? null, ate ?? null));
  });

  r.post('/unidades/:u/instrucoes', async (c) => {
    const unidadeId = c.req.param('u');
    const negado = await exigirPapel(c, unidadeId, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, unidadeId, 'cronograma');
    if (travado) return travado;
    const corpo = await lerCorpo(c, NovaInstrucao);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    if (d.fim < d.inicio) return c.json({ erro: MSG_FIM_ANTES, campos: { fim: MSG_FIM_ANTES } }, 400);
    const id = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) =>
      (await tx.query<{ id: string }>('insert into instrucao (unidade_id, titulo, objetivo, inicio, fim, quem_ministra, cadastrada_por) values ($1, $2, $3, $4, $5, $6, $7) returning id', [unidadeId, d.titulo, d.objetivo, d.inicio, d.fim, d.quemMinistra, c.get('usuarioId')])).rows[0]!.id,
    );
    return c.json(await lerInstrucao(dep.banco, id), 201);
  });

  r.patch('/instrucoes/:id', async (c) => {
    const i = await daInstrucao(c);
    if (i instanceof Response) return i;
    const negado = await exigirPapel(c, i.unidadeId, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, i.unidadeId, 'cronograma');
    if (travado) return travado;
    const corpo = await lerCorpo(c, AlteracaoDaInstrucao);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const atual = (await lerInstrucao(dep.banco, i.id))!;
    if ((d.fim ?? atual.fim) < (d.inicio ?? atual.inicio)) return c.json({ erro: MSG_FIM_ANTES, campos: { fim: MSG_FIM_ANTES } }, 400);
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
      tx.query('update instrucao set titulo = coalesce($2, titulo), objetivo = coalesce($3, objetivo), inicio = coalesce($4::date, inicio), fim = coalesce($5::date, fim), quem_ministra = coalesce($6, quem_ministra) where id = $1', [i.id, d.titulo ?? null, d.objetivo ?? null, d.inicio ?? null, d.fim ?? null, d.quemMinistra ?? null]),
    );
    return c.json(await lerInstrucao(dep.banco, i.id));
  });

  r.delete('/instrucoes/:id', async (c) => {
    const i = await daInstrucao(c);
    if (i instanceof Response) return i;
    const negado = await exigirPapel(c, i.unidadeId, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, i.unidadeId, 'cronograma');
    if (travado) return travado;
    // uma instrução com leitura ou registro do adjunto fica: apagar levaria o histórico junto
    const registros = (await dep.banco.query('select 1 from instrucao_leitura where instrucao_id = $1 union all select 1 from instrucao_aplicacao where instrucao_id = $1 limit 1', [i.id])).rows.length;
    if (registros) return c.json({ erro: MSG_COM_REGISTROS }, 409);
    await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      const arquivos = (await tx.query<{ arquivo_id: string }>('select arquivo_id from instrucao_material where instrucao_id = $1 and arquivo_id is not null', [i.id])).rows;
      await tx.query('delete from instrucao where id = $1', [i.id]);
      for (const a of arquivos) await apagarArquivo(tx, a.arquivo_id);
    });
    return c.json({ id: i.id });
  });

  // ---- o material: um link (JSON) ou um arquivo (multipart, campo `arquivo`) ----
  r.post('/instrucoes/:id/materiais', async (c) => {
    const i = await daInstrucao(c);
    if (i instanceof Response) return i;
    const negado = await exigirPapel(c, i.unidadeId, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, i.unidadeId, 'cronograma');
    if (travado) return travado;
    const usuarioId = c.get('usuarioId');
    const proximaOrdem = async (tx: Banco | Parameters<Parameters<typeof comUsuario>[2]>[0]) => (await tx.query<{ n: number }>('select coalesce(max(ordem), 0)::int + 1 as n from instrucao_material where instrucao_id = $1', [i.id])).rows[0]!.n;
    try {
      if ((c.req.header('content-type') ?? '').startsWith('multipart/form-data')) {
        const form = await c.req.parseBody().catch(() => null);
        const arquivo = form?.arquivo;
        const titulo = typeof form?.titulo === 'string' ? form.titulo.trim() : '';
        if (!(arquivo instanceof File)) return c.json({ erro: 'Escolha o arquivo do material.' }, 400);
        if (!titulo) return c.json({ erro: 'Informe o título do material.', campos: { titulo: 'Informe o título do material.' } }, 400);
        if (arquivo.size > TAMANHO_MAXIMO) return c.json({ erro: MSG_ARQUIVO_GRANDE }, 400);
        const conteudo = new Uint8Array(await arquivo.arrayBuffer());
        await comUsuario(dep.banco, usuarioId, async (tx) => {
          const g = await guardarArquivo(tx, i.unidadeId, usuarioId, { nome: arquivo.name, tipo: arquivo.type, conteudo });
          await tx.query('insert into instrucao_material (instrucao_id, titulo, arquivo_id, ordem) values ($1, $2, $3, $4)', [i.id, titulo.slice(0, 200), g.id, await proximaOrdem(tx)]);
        });
      } else {
        const corpo = await lerCorpo(c, MaterialNovo);
        if (!corpo.ok) return corpo.resposta;
        const d = corpo.dados;
        if ('arquivoId' in d) {
          const doDeposito = await lerArquivo(dep.banco, d.arquivoId);
          // a foto de um registro não vira material (tirar o material apagaria o arquivo dela)
          if (!doDeposito || doDeposito.unidadeId !== i.unidadeId || (await dep.banco.query('select 1 from instrucao_foto where arquivo_id = $1', [d.arquivoId])).rows.length) return c.json({ erro: 'Arquivo não encontrado.' }, 400);
        }
        await comUsuario(dep.banco, usuarioId, async (tx) => {
          await tx.query('insert into instrucao_material (instrucao_id, titulo, link, arquivo_id, ordem) values ($1, $2, $3, $4, $5)', [i.id, d.titulo, 'link' in d ? d.link : null, 'arquivoId' in d ? d.arquivoId : null, await proximaOrdem(tx)]);
        });
      }
    } catch (e) {
      if (e instanceof RecusaDoArquivo) return c.json({ erro: e.message }, 400);
      throw e;
    }
    return c.json(await lerInstrucao(dep.banco, i.id), 201);
  });

  /** Tirar o material: sai o material e o arquivo dele; as leituras da instrução ficam. */
  r.delete('/materiais/:id', async (c) => {
    const id = c.req.param('id') ?? '';
    const m = Id.safeParse(id).success ? (await dep.banco.query<{ instrucao_id: string; unidade_id: string; arquivo_id: string | null }>('select m.instrucao_id, i.unidade_id, m.arquivo_id from instrucao_material m join instrucao i on i.id = m.instrucao_id where m.id = $1', [id])).rows[0] : undefined;
    if (!m) return c.json({ erro: 'Material não encontrado.' }, 404);
    const negado = await exigirPapel(c, m.unidade_id, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, m.unidade_id, 'cronograma');
    if (travado) return travado;
    await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      await tx.query('delete from instrucao_material where id = $1', [id]);
      // o arquivo sai junto, a menos que outro material o use
      if (m.arquivo_id && !(await tx.query('select 1 from instrucao_material where arquivo_id = $1 limit 1', [m.arquivo_id])).rows.length) await apagarArquivo(tx, m.arquivo_id);
    });
    return c.json(await lerInstrucao(dep.banco, m.instrucao_id));
  });

  // ---- o depósito: baixar um arquivo. Vê quem tem nível de acesso na unidade (ou acima) e quem é lotado nela ou numa de baixo ----
  r.get('/arquivos/:id', async (c) => {
    const id = c.req.param('id') ?? '';
    // a capa e o anexo de uma publicação (6.102.5) só saem pela rota dela: assim a retirada vale também para o arquivo; a foto de um registro (6.204), também só pela dela, que tem outro alcance
    const a = Id.safeParse(id).success && !(await dep.banco.query('select 1 from publicacao where capa_id = $1 or anexo_arquivo_id = $1 union all select 1 from instrucao_foto where arquivo_id = $1', [id])).rows.length ? await lerArquivo(dep.banco, id) : null;
    if (!a) return c.json({ erro: 'Arquivo não encontrado.' }, 404);
    const hoje = hojeRecife();
    const militarId = await militarDaConta(c);
    const pode = (await temPapel(dep.banco, c.get('usuarioId'), a.unidadeId, CADASTRO, hoje)) || (!!militarId && (await militarVeAUnidade(dep.banco, militarId, a.unidadeId, hoje)));
    if (!pode) return c.json({ erro: 'Você não tem acesso a este arquivo.' }, 403);
    // 6.213: o arquivo de um material não muda (trocar é arquivo novo): uma hora no navegador e, passada ela, 304 sem ler o conteúdo
    return (await responderArquivo(dep.banco, c.req.raw, a, CACHE_DO_ARQUIVO)) ?? c.json({ erro: 'Arquivo não encontrado.' }, 404);
  });

  // ---- o que o militar vê e a leitura ----
  r.get('/minhas-instrucoes', async (c) => {
    const militarId = await militarDaConta(c);
    if (!militarId) return c.json({ vigentes: [], proximas: [], naoLidas: 0, registrarHoje: null, deServicoHoje: null });
    const hoje = hojeRecife();
    // o registro segue o dia de serviço (6.204): antes das 8h, quem está de serviço é o de ontem, e é o dia dele que se registra
    const diaDoRegistro = diaDeServicoDe();
    const minhas = await minhasInstrucoes(dep.banco, militarId, hoje);
    // o adjunto de dia escalado hoje na unidade da lotação dele, com instrução vigente: o cartão leva ao registro do dia (e volta ao normal quando o registro é enviado)
    const lotacao = await lotacaoVigente(dep.banco, militarId, hoje);
    // quem está de serviço hoje na unidade da lotação (o adjunto ou quem o substitui) acha o registro no menu (6.117)
    if (lotacao && (await deServicoNoDia(dep.banco, lotacao, diaDoRegistro)).some((p) => p.militarId === militarId)) minhas.deServicoHoje = { unidadeId: lotacao };
    if (lotacao && (await adjuntoEscalado(dep.banco, lotacao, diaDoRegistro))?.militarId === militarId) {
      const vigentes = await vigentesNaUnidade(dep.banco, lotacao, diaDoRegistro);
      if (vigentes.length) {
        const enviado = (await dep.banco.query('select 1 from instrucao_aplicacao where unidade_id = $1 and data = $2::date and instrucao_id = any($3::uuid[])', [lotacao, diaDoRegistro, vigentes.map((i) => i.id)])).rows.length > 0;
        minhas.registrarHoje = { unidadeId: lotacao, data: diaDoRegistro, enviado };
      }
    }
    return c.json(minhas);
  });

  /** "Li o material" e "Desfazer": do próprio militar, só em instrução da unidade dele (ou de cima). */
  const leituraDoProprio = (marcar: boolean) => async (c: Context<AmbienteApi>) => {
    const militarId = await militarDaConta(c);
    if (!militarId) return c.json({ erro: MSG_NAO_E_MILITAR }, 404);
    const i = await daInstrucao(c);
    if (i instanceof Response) return i;
    if (!(await militarVeAUnidade(dep.banco, militarId, i.unidadeId, hojeRecife()))) return c.json({ erro: 'Esta instrução não é da sua unidade.' }, 403);
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
      marcar
        ? tx.query('insert into instrucao_leitura (instrucao_id, militar_id, registrada_por, pelo_proprio) values ($1, $2, $3, true) on conflict (instrucao_id, militar_id) do nothing', [i.id, militarId, c.get('usuarioId')])
        : tx.query('delete from instrucao_leitura where instrucao_id = $1 and militar_id = $2', [i.id, militarId]),
    );
    return c.json(await lerInstrucao(dep.banco, i.id, militarId));
  };
  r.post('/instrucoes/:id/leitura', leituraDoProprio(true));
  r.delete('/instrucoes/:id/leitura', leituraDoProprio(false));

  /** "Registrar a leitura" por quem ainda não criou o acesso: a gestão da unidade da instrução, para um militar lotado nela ou abaixo. */
  r.post('/instrucoes/:id/leituras', async (c) => {
    const i = await daInstrucao(c);
    if (i instanceof Response) return i;
    const negado = await exigirPapel(c, i.unidadeId, GESTAO);
    if (negado) return negado;
    const corpo = await lerCorpo(c, LeituraPorOutro);
    if (!corpo.ok) return corpo.resposta;
    const hoje = hojeRecife();
    if (!(await militarVeAUnidade(dep.banco, corpo.dados.militarId, i.unidadeId, hoje))) return c.json({ erro: 'Este militar não é da unidade da instrução.', campos: { militarId: 'Este militar não é da unidade da instrução.' } }, 400);
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
      tx.query('insert into instrucao_leitura (instrucao_id, militar_id, registrada_por, pelo_proprio) values ($1, $2, $3, false) on conflict (instrucao_id, militar_id) do nothing', [i.id, corpo.dados.militarId, c.get('usuarioId')]),
    );
    return c.json(await lerInstrucao(dep.banco, i.id));
  });

  // ---- o registro do adjunto de dia: quem estava de serviço na unidade naquele dia (ou o gestor) ----
  // a data precisa existir no calendário (2026-13-45 não passa)
  const DATA = { test: (s: string) => Data.safeParse(s).success };
  r.get('/unidades/:u/aplicacao', async (c) => {
    const unidadeId = c.req.param('u');
    const data = c.req.query('data') ?? diaDeServicoDe();
    const horario = c.req.query('horario') || null;
    const instrucaoId = c.req.query('instrucaoId') || null;
    if (!DATA.test(data) || (horario && !/^([01]\d|2[0-3]):[0-5]\d$/.test(horario)) || (instrucaoId && !Id.safeParse(instrucaoId).success)) return c.json({ erro: 'Data, horário ou instrução inválidos.' }, 400);
    const existe = Id.safeParse(unidadeId).success && (await dep.banco.query('select 1 from unidade where id = $1', [unidadeId])).rows.length > 0;
    if (!existe) return c.json({ erro: 'Unidade não encontrada.' }, 404);
    if (!(await podeRegistrar(dep.banco, unidadeId, data, c.get('usuarioId')))) return c.json({ erro: 'Só quem estava de serviço nesta unidade no dia, ou o gestor, registra a instrução.' }, 403);
    return c.json(await lerAplicacao(dep.banco, { unidadeId, data, horario, instrucaoId, usuarioId: c.get('usuarioId') }));
  });
  r.put('/unidades/:u/aplicacao', async (c) => {
    const unidadeId = c.req.param('u');
    const existe = Id.safeParse(unidadeId).success && (await dep.banco.query('select 1 from unidade where id = $1', [unidadeId])).rows.length > 0;
    if (!existe) return c.json({ erro: 'Unidade não encontrada.' }, 404);
    // a permissão vem antes da validação do corpo (quem não pode não fica sabendo do formato); o dia do pedido, se houver, é o que conta
    const pedido = (await c.req.raw.clone().json().catch(() => null)) as { data?: unknown } | null;
    const diaDoPedido = typeof pedido?.data === 'string' && DATA.test(pedido.data) ? pedido.data : diaDeServicoDe();
    if (!(await podeRegistrar(dep.banco, unidadeId, diaDoPedido, c.get('usuarioId')))) return c.json({ erro: 'Só quem estava de serviço nesta unidade no dia, ou o gestor, registra a instrução.' }, 403);
    const corpo = await lerCorpo(c, NovoRegistroDoAdjunto);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const gestor = await temPapel(dep.banco, c.get('usuarioId'), unidadeId, GESTAO, hojeRecife());
    try {
      await comUsuario(dep.banco, c.get('usuarioId'), (tx) => gravarAplicacao(tx, unidadeId, c.get('usuarioId'), d, gestor));
    } catch (e) {
      if (e instanceof RecusaDoAdjuntoQueSaiu) return c.json({ erro: e.message, campos: { adjuntoId: e.message } }, 400);
      if (e instanceof Recusa) return c.json({ erro: e.message }, e.message.startsWith('O registro só pode') ? 409 : 400);
      throw e;
    }
    return c.json(await lerAplicacao(dep.banco, { unidadeId, data: d.data, horario: null, instrucaoId: d.instrucaoId, usuarioId: c.get('usuarioId') }));
  });

  // ---- as fotos do registro (6.204): sobem uma a uma, antes do envio dele ----
  const unidadeDoCaminho = async (c: Context<AmbienteApi>): Promise<string | null> => {
    const u = c.req.param('u') ?? '';
    return Id.safeParse(u).success && (await dep.banco.query('select 1 from unidade where id = $1', [u])).rows.length > 0 ? u : null;
  };
  r.post('/unidades/:u/aplicacao/fotos', async (c) => {
    const unidadeId = await unidadeDoCaminho(c);
    if (!unidadeId) return c.json({ erro: 'Unidade não encontrada.' }, 404);
    const form = await c.req.parseBody().catch(() => null);
    const data = typeof form?.data === 'string' && DATA.test(form.data) ? form.data : diaDeServicoDe();
    const usuarioId = c.get('usuarioId');
    if (!(await podeRegistrar(dep.banco, unidadeId, data, usuarioId))) return c.json({ erro: 'Só quem estava de serviço nesta unidade no dia, ou o gestor, registra a instrução.' }, 403);
    if (!noDiaDeServico(data) && !(await temPapel(dep.banco, usuarioId, unidadeId, GESTAO, hojeRecife()))) return c.json({ erro: MSG_SO_NO_PROPRIO_DIA }, 400);
    const arquivo = form?.arquivo;
    if (!(arquivo instanceof File)) return c.json({ erro: 'Escolha a foto.' }, 400);
    if (arquivo.size > TAMANHO_MAXIMO) return c.json({ erro: MSG_ARQUIVO_GRANDE }, 400);
    const conteudo = new Uint8Array(await arquivo.arrayBuffer());
    try {
      const id = await comUsuario(dep.banco, usuarioId, (tx) => guardarFoto(tx, unidadeId, usuarioId, { nome: arquivo.name, tipo: arquivo.type, conteudo }));
      return c.json({ id }, 201);
    } catch (e) {
      if (e instanceof RecusaDoArquivo) return c.json({ erro: e.message }, 400);
      throw e;
    }
  });
  /** Ver a foto: quem registra aquele dia, quem apaga e quem tem nível de acesso na unidade. */
  r.get('/unidades/:u/aplicacao/fotos/:id', async (c) => {
    const unidadeId = await unidadeDoCaminho(c);
    const id = c.req.param('id') ?? '';
    const foto = unidadeId && Id.safeParse(id).success ? await fotoDaUnidade(dep.banco, unidadeId, id) : null;
    if (!unidadeId || !foto) return c.json({ erro: MSG_FOTO_NAO_ENCONTRADA }, 404);
    const usuarioId = c.get('usuarioId');
    const pode = (await podeRegistrar(dep.banco, unidadeId, foto.data, usuarioId)) || (await temPapel(dep.banco, usuarioId, unidadeId, CADASTRO, hojeRecife())) || (await ehSictDe(dep.banco, usuarioId, unidadeId));
    if (!pode) return c.json({ erro: 'Você não tem acesso a esta foto.' }, 403);
    const a = foto.arquivoId ? await lerArquivo(dep.banco, foto.arquivoId) : null;
    return (a ? await responderArquivo(dep.banco, c.req.raw, a, CACHE_DO_ARQUIVO, 'inline') : null) ?? c.json({ erro: MSG_FOTO_NAO_ENCONTRADA }, 404);
  });
  r.delete('/unidades/:u/aplicacao/fotos/:id', async (c) => {
    const unidadeId = await unidadeDoCaminho(c);
    const id = c.req.param('id') ?? '';
    const foto = unidadeId && Id.safeParse(id).success ? await fotoDaUnidade(dep.banco, unidadeId, id) : null;
    if (!unidadeId || !foto?.arquivoId) return c.json({ erro: MSG_FOTO_NAO_ENCONTRADA }, 404);
    if (!(await podeApagarFoto(dep.banco, c.get('usuarioId'), unidadeId))) return c.json({ erro: 'Só o gestor da unidade ou a SICT apaga uma foto.' }, 403);
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) => apagarFotos(tx, c.get('usuarioId'), [id]));
    return c.json({ id });
  });

  /** O zeramento do mês (6.204): a conta por mês e o apagar, só para a SICT. */
  r.get('/unidades/:u/instrucoes/fotos', async (c) => {
    const unidadeId = await unidadeDoCaminho(c);
    if (!unidadeId) return c.json({ erro: 'Unidade não encontrada.' }, 404);
    if (!(await ehSictDe(dep.banco, c.get('usuarioId'), unidadeId))) return c.json({ erro: 'Só a SICT apaga as fotos do mês.' }, 403);
    return c.json(await mesesComFoto(dep.banco, c.get('usuarioId'), unidadeId));
  });
  r.post('/unidades/:u/instrucoes/fotos/apagar-mes', async (c) => {
    const unidadeId = await unidadeDoCaminho(c);
    if (!unidadeId) return c.json({ erro: 'Unidade não encontrada.' }, 404);
    if (!(await ehSictDe(dep.banco, c.get('usuarioId'), unidadeId))) return c.json({ erro: 'Só a SICT apaga as fotos do mês.' }, 403);
    const corpo = await lerCorpo(c, MesDasFotos);
    if (!corpo.ok) return corpo.resposta;
    const apagadas = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => apagarFotosDoMes(tx, c.get('usuarioId'), unidadeId, corpo.dados.mes));
    return c.json({ apagadas });
  });

  // ---- o painel da semana: só lê ----
  r.get('/unidades/:u/instrucoes/painel', async (c) => {
    const unidadeId = c.req.param('u');
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    // quem lê o painel cuida da Instrução da unidade (a competência); gerir as instruções (criar, o cronograma, a configuração) continua sendo da linha
    if (!(await podeNoAssunto(dep.banco, c.get('usuarioId'), 'instrucao', { unidadeId }, hojeRecife()))) return c.json({ erro: 'Você não cuida da Instrução desta unidade.' }, 403);
    const semana = c.req.query('semana') ?? hojeRecife();
    if (!DATA.test(semana)) return c.json({ erro: 'Semana inválida.' }, 400);
    return c.json(await painelDaSemana(dep.banco, unidadeId, semana));
  });

  // ---- a função do adjunto de dia, por unidade (herdada da de cima) ----
  r.get('/unidades/:u/instrucoes/config', async (c) => {
    const negado = await exigirPapel(c, c.req.param('u'), GESTAO);
    if (negado) return negado;
    return c.json(await configDoAdjunto(dep.banco, c.req.param('u')));
  });
  r.put('/unidades/:u/instrucoes/config', async (c) => {
    const unidadeId = c.req.param('u');
    const negado = await exigirPapel(c, unidadeId, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, unidadeId, 'cronograma');
    if (travado) return travado;
    const corpo = await lerCorpo(c, ConfigDoAdjuntoNova);
    if (!corpo.ok) return corpo.resposta;
    const funcaoId = corpo.dados.funcaoAdjuntoId;
    if (funcaoId) {
      // a função é da unidade ou de uma de cima (as funções são herdadas)
      const dona = (await dep.banco.query<{ unidade_id: string }>('select unidade_id from funcao where id = $1', [funcaoId])).rows[0]?.unidade_id;
      if (!dona || !(await cadeiaDaUnidade(dep.banco, unidadeId)).some((u) => u.id === dona)) return c.json({ erro: 'Escolha uma função desta unidade ou de uma unidade de cima.', campos: { funcaoAdjuntoId: 'Escolha uma função desta unidade ou de uma unidade de cima.' } }, 400);
    }
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
      tx.query('insert into instrucao_config (unidade_id, funcao_adjunto_id) values ($1, $2) on conflict (unidade_id) do update set funcao_adjunto_id = excluded.funcao_adjunto_id', [unidadeId, funcaoId]),
    );
    return c.json(await configDoAdjunto(dep.banco, unidadeId));
  });

  return r;
}
