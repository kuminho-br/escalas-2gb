// A enquete dos destaques (6.122): GET /enquetes/minha (a da conta, com o próprio voto e a participação), GET /enquetes/:id/candidatos (sem a própria pessoa), POST /enquetes/:id/voto (as escolhas,
// de uma vez), e para os oficiais GET /enquetes/:id/acompanhamento, GET /enquetes/:id/relatorio (o PDF, 6.233) e POST /enquetes/:id/visto, e para o administrador o cadastro (GET e POST /enquetes, PUT /enquetes/:id para editar e DELETE
// /enquetes/:id para excluir). Montadas só no sistema real (`comContas`): no Laboratório não existem.
import { EditarEnquete, MarcarVisto, MSG_SO_TITULO_E_PRAZO, NovaEnquete, NovoVoto, type CandidatosDaEnquete } from 'contratos';
import { Hono, type Context } from 'hono';
import { ehAdministrador, exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';
import { acompanhamento, listaDoCadastro, marcarVisto, minhaEnquete } from './apuracao.ts';
import { pdfDoRelatorio } from './relatorio.ts';
import { antiguidadeDe, candidatos, categoriasDa, ehOficialDa, enquetePorId, militarDaConta, pessoas, porAntiguidade, votantes, type LinhaDaEnquete } from './quem.ts';

const NAO_ACHADA = 'Enquete não encontrada.';
const DE_OUTRA = 'Esta votação não é da sua unidade.';
const FECHADA = 'A votação não está aberta.';
const JA_VOTOU = 'Você já votou.';
const EM_CADA = 'Escolha um militar em cada categoria.';
const NAO_PODE = 'Este militar não pode ser votado nesta categoria.';
const SO_OFICIAIS = 'Só os oficiais acompanham a votação.';
const VOTE_PRIMEIRO = 'Vote primeiro para acompanhar a votação.';
const SO_ADMIN = 'Só o administrador cadastra enquetes.';
const TERMINOU = 'A votação já terminou.';
const MUDOU = 'A enquete mudou. Abra a votação de novo.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `agora`: o relógio (os testes o trocam). */
export function rotasEnquete(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/enquetes', exigirSessao(dep.banco, dep.auth));
  r.use('/enquetes/*', exigirSessao(dep.banco, dep.auth));
  const agora = () => dep.agora?.() ?? new Date();
  const hoje = () => hojeRecife(agora());

  /** A enquete do endereço e o militar da conta, se ele é votante dela (404 se não existe, 403 se não é da unidade dele). */
  async function comoVotante(c: Context<AmbienteApi>, id: string): Promise<{ resposta: Response } | { enquete: LinhaDaEnquete; militarId: string; dia: string; quando: Date }> {
    const enquete = UUID.test(id) ? await enquetePorId(dep.banco, id) : null;
    if (!enquete) return { resposta: c.json({ erro: NAO_ACHADA }, 404) };
    const quando = agora();
    const dia = hojeRecife(quando);
    const eu = await militarDaConta(dep.banco, c.get('usuarioId'));
    if (!eu || !(await votantes(dep.banco, enquete, dia)).some((v) => v.militarId === eu.id)) return { resposta: c.json({ erro: DE_OUTRA }, 403) };
    return { enquete, militarId: eu.id, dia, quando };
  }
  const aberta = (e: LinhaDaEnquete, quando: Date) => e.abreEm <= quando && quando < e.fechaEm;

  /** As categorias com os candidatos de hoje, sem a própria pessoa. */
  async function listas(enquete: LinhaDaEnquete, militarId: string, dia: string) {
    const out: { categoriaId: string; jornada: string; ids: string[]; foraDaLista: boolean }[] = [];
    for (const categoria of await categoriasDa(dep.banco, enquete.id)) {
      const todos = (await candidatos(dep.banco, enquete, categoria, dia)).map((x) => x.militarId);
      out.push({ categoriaId: categoria.id, jornada: categoria.jornada, ids: todos.filter((x) => x !== militarId), foraDaLista: todos.includes(militarId) });
    }
    return out;
  }

  /** A enquete do endereço, se a conta é de um oficial dela (404 se não existe, 403 para os outros). */
  async function comoOficial(c: Context<AmbienteApi>, id: string): Promise<{ resposta: Response } | { enquete: LinhaDaEnquete; dia: string }> {
    const enquete = UUID.test(id) ? await enquetePorId(dep.banco, id) : null;
    if (!enquete) return { resposta: c.json({ erro: NAO_ACHADA }, 404) };
    const dia = hoje();
    if (!(await ehOficialDa(dep.banco, enquete, c.get('usuarioId'), dia))) return { resposta: c.json({ erro: SO_OFICIAIS }, 403) };
    // com a opção de os oficiais votarem (6.123), o oficial só acompanha depois de votar, ou com a enquete encerrada (não há mais voto a esperar)
    if (enquete.oficiaisVotam && agora() < enquete.fechaEm) {
      const eu = await militarDaConta(dep.banco, c.get('usuarioId'));
      const votou = eu && (await dep.banco.query('select 1 from enquete_voto where enquete_id = $1 and votante_id = $2', [enquete.id, eu.id])).rows.length > 0;
      if (!votou) return { resposta: c.json({ erro: VOTE_PRIMEIRO }, 403) };
    }
    return { enquete, dia };
  }

  r.get('/enquetes/:id/acompanhamento', async (c) => {
    const acesso = await comoOficial(c, c.req.param('id'));
    if ('resposta' in acesso) return acesso.resposta;
    return c.json(await acompanhamento(dep.banco, acesso.enquete, c.get('usuarioId'), acesso.dia));
  });

  // 6.233: o relatório em PDF, só para quem vê o acompanhamento (a mesma conferência dele: 404, 403 para quem não é oficial e para o oficial que ainda não votou); não é guardado
  r.get('/enquetes/:id/relatorio', async (c) => {
    const acesso = await comoOficial(c, c.req.param('id'));
    if ('resposta' in acesso) return acesso.resposta;
    const { pdf, nome } = await pdfDoRelatorio(dep.banco, acesso.enquete, c.get('usuarioId'), acesso.dia, agora());
    return c.body(Buffer.from(pdf), 200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${nome}"` });
  });

  r.post('/enquetes/:id/visto', async (c) => {
    const acesso = await comoOficial(c, c.req.param('id'));
    if ('resposta' in acesso) return acesso.resposta;
    const corpo = await lerCorpo(c, MarcarVisto);
    if (!corpo.ok) return corpo.resposta;
    await marcarVisto(dep.banco, acesso.enquete.id, c.get('usuarioId'), corpo.dados.ateOrdem);
    return c.body(null, 204);
  });

  /** 403 para quem não é o administrador do sistema. */
  const soAdmin = async (c: Context<AmbienteApi>) => ((await ehAdministrador(dep.banco, c.get('usuarioId'), hoje())) ? null : c.json({ erro: SO_ADMIN }, 403));

  r.get('/enquetes', async (c) => (await soAdmin(c)) ?? c.json(await listaDoCadastro(dep.banco, hoje())));

  r.post('/enquetes', async (c) => {
    const recusa = await soAdmin(c);
    if (recusa) return recusa;
    const corpo = await lerCorpo(c, NovaEnquete);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const unidade = (await dep.banco.query<{ extinta: boolean }>('select (ate is not null and ate < $2::date) as extinta from unidade where id = $1', [d.unidadeId, hoje()])).rows[0];
    if (!unidade) return c.json({ erro: 'Unidade não encontrada.' }, 404);
    if (unidade.extinta) return c.json({ erro: 'Esta unidade não existe mais.' }, 400);
    const usuarioId = c.get('usuarioId');
    const id = await comUsuario(dep.banco, usuarioId, async (tx) => {
      const nova = (
        await tx.query<{ id: string }>('insert into enquete (titulo, unidade_id, abre_em, fecha_em, oficiais_votam, criada_por) values ($1, $2, $3::timestamptz, $4::timestamptz, $5, $6) returning id', [d.titulo, d.unidadeId, d.abreEm, d.fechaEm, d.oficiaisVotam, usuarioId])
      ).rows[0]!.id;
      for (const [i, k] of d.categorias.entries()) await tx.query('insert into enquete_categoria (enquete_id, nome, ordem, jornada, arte) values ($1, $2, $3, $4, $5)', [nova, k.nome, i + 1, k.jornada, k.arte]);
      return nova;
    });
    return c.json({ id }, 201);
  });

  // a exclusão apaga tudo, inclusive os votos confirmados (6.123, decisão do usuário): só o administrador, a qualquer momento. O voto continua imutável fora daqui: a marca da transação libera só os
  // votos desta enquete para o DELETE (a função `enquete_voto_imutavel`), e a auditoria registra as linhas apagadas como em qualquer DELETE. As categorias e as marcas de visto saem em cascata
  r.delete('/enquetes/:id', async (c) => {
    const recusa = await soAdmin(c);
    if (recusa) return recusa;
    const id = c.req.param('id');
    if (!UUID.test(id) || !(await enquetePorId(dep.banco, id))) return c.json({ erro: NAO_ACHADA }, 404);
    const existia = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      // trava a linha primeiro: um voto que já passou pela chave estrangeira e ainda não confirmou termina antes, e o `delete` dos votos abaixo já o vê (sem isso, ele sobraria e a exclusão cairia em 500)
      if (!(await tx.query('select 1 from enquete where id = $1 for update', [id])).rows.length) return false;
      await tx.query("select set_config('escalas.excluir_enquete', $1, true)", [id]);
      await tx.query('delete from enquete_voto where enquete_id = $1', [id]);
      await tx.query('delete from enquete where id = $1', [id]);
      return true;
    });
    if (!existia) return c.json({ erro: NAO_ACHADA }, 404);
    return c.body(null, 204);
  });

  // a edição geral (6.123): sem voto, tudo muda (as duas categorias são trocadas no lugar, pela ordem, e mantêm os ids); com algum voto, só o título e o prazo, e a unidade, as categorias e
  // `oficiaisVotam` têm de vir como estão (409). A linha da enquete fica travada (`for update`) até o fim: um voto em trânsito termina antes (e a conferência dos votos abaixo já o vê), e o que
  // chega no meio espera, na transação do próprio voto, que lê a enquete de novo (`for share`) e recusa se ela mudou. A terminada não se edita (só se exclui).
  r.put('/enquetes/:id', async (c) => {
    const recusa = await soAdmin(c);
    if (recusa) return recusa;
    const id = c.req.param('id');
    const enquete = UUID.test(id) ? await enquetePorId(dep.banco, id) : null;
    if (!enquete) return c.json({ erro: NAO_ACHADA }, 404);
    if (agora() >= enquete.fechaEm) return c.json({ erro: TERMINOU }, 409);
    const corpo = await lerCorpo(c, EditarEnquete);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    if (d.unidadeId !== enquete.unidadeId) {
      const unidade = (await dep.banco.query<{ extinta: boolean }>('select (ate is not null and ate < $2::date) as extinta from unidade where id = $1', [d.unidadeId, hoje()])).rows[0];
      if (!unidade) return c.json({ erro: 'Unidade não encontrada.' }, 404);
      if (unidade.extinta) return c.json({ erro: 'Esta unidade não existe mais.' }, 400);
    }
    const resultado = await comUsuario(dep.banco, c.get('usuarioId'), async (tx): Promise<'ok' | 'sumiu' | 'terminou' | 'com-votos'> => {
      const atual = (await tx.query<{ unidade_id: string; oficiais_votam: boolean; fecha_em: string }>('select unidade_id, oficiais_votam, fecha_em from enquete where id = $1 for update', [id])).rows[0];
      if (!atual) return 'sumiu';
      if (agora() >= new Date(atual.fecha_em)) return 'terminou';
      const comVotos = (await tx.query('select 1 from enquete_voto where enquete_id = $1 limit 1', [id])).rows.length > 0;
      if (comVotos) {
        const guardadas = (await tx.query<{ nome: string; jornada: string; arte: string }>('select nome, jornada, arte from enquete_categoria where enquete_id = $1 order by ordem', [id])).rows;
        const igual = atual.unidade_id === d.unidadeId && atual.oficiais_votam === d.oficiaisVotam && guardadas.length === d.categorias.length && guardadas.every((k, i) => k.nome === d.categorias[i]!.nome && k.jornada === d.categorias[i]!.jornada && k.arte === d.categorias[i]!.arte);
        if (!igual) return 'com-votos';
        await tx.query('update enquete set titulo = $2, abre_em = $3::timestamptz, fecha_em = $4::timestamptz where id = $1', [id, d.titulo, d.abreEm, d.fechaEm]);
        return 'ok';
      }
      await tx.query('update enquete set titulo = $2, unidade_id = $3, abre_em = $4::timestamptz, fecha_em = $5::timestamptz, oficiais_votam = $6 where id = $1', [id, d.titulo, d.unidadeId, d.abreEm, d.fechaEm, d.oficiaisVotam]);
      for (const [i, k] of d.categorias.entries()) await tx.query('update enquete_categoria set nome = $3, jornada = $4, arte = $5 where enquete_id = $1 and ordem = $2', [id, i + 1, k.nome, k.jornada, k.arte]);
      return 'ok';
    });
    if (resultado === 'sumiu') return c.json({ erro: NAO_ACHADA }, 404);
    if (resultado === 'terminou') return c.json({ erro: TERMINOU }, 409);
    if (resultado === 'com-votos') return c.json({ erro: MSG_SO_TITULO_E_PRAZO }, 409);
    return c.json((await listaDoCadastro(dep.banco, hoje(), id))[0]);
  });

  r.get('/enquetes/minha', async (c) => c.json(await minhaEnquete(dep.banco, c.get('usuarioId'), agora(), hoje())));

  r.get('/enquetes/:id/candidatos', async (c) => {
    const acesso = await comoVotante(c, c.req.param('id'));
    if ('resposta' in acesso) return acesso.resposta;
    if (!aberta(acesso.enquete, acesso.quando)) return c.json({ erro: FECHADA }, 409);
    const das = await listas(acesso.enquete, acesso.militarId, acesso.dia);
    const quem = await pessoas(dep.banco, das.flatMap((x) => x.ids), acesso.dia);
    // 6.137 (item 151): em ordem de antiguidade, e não alfabética; a apuração não muda (a ordem dos votos não conta)
    const ordem = porAntiguidade(await antiguidadeDe(dep.banco, das.flatMap((x) => x.ids)));
    const resposta: CandidatosDaEnquete = das.map((x) => ({ categoriaId: x.categoriaId, candidatos: x.ids.map((id) => quem.get(id)!).sort(ordem), foraDaLista: x.foraDaLista }));
    return c.json(resposta);
  });

  r.post('/enquetes/:id/voto', async (c) => {
    const acesso = await comoVotante(c, c.req.param('id'));
    if ('resposta' in acesso) return acesso.resposta;
    const { enquete, militarId, dia, quando } = acesso;
    if (!aberta(enquete, quando)) return c.json({ erro: FECHADA }, 409);
    const corpo = await lerCorpo(c, NovoVoto);
    if (!corpo.ok) return corpo.resposta;
    if ((await dep.banco.query('select 1 from enquete_voto where enquete_id = $1 and votante_id = $2', [enquete.id, militarId])).rows.length) return c.json({ erro: JA_VOTOU }, 409);
    const das = await listas(enquete, militarId, dia);
    // uma escolha, e só uma, em cada categoria que tem alguém para escolher
    const pedidas = das.filter((x) => x.ids.length);
    const { votos } = corpo.dados;
    if (votos.length !== pedidas.length || !pedidas.every((x) => votos.some((v) => v.categoriaId === x.categoriaId))) return c.json({ erro: EM_CADA }, 400);
    if (!votos.every((v) => pedidas.find((x) => x.categoriaId === v.categoriaId)!.ids.includes(v.votadoId))) return c.json({ erro: NAO_PODE }, 400);
    try {
      const resultado = await comUsuario(dep.banco, c.get('usuarioId'), async (tx): Promise<'ok' | 'sumiu' | 'fechada' | 'mudou'> => {
        // a enquete trava aqui até o fim do voto (`for share`): uma exclusão ou edição que chegue no meio espera este voto, e o voto que chegue no meio dela espera e só então confere (6.123, revisão). As
        // conferências lá de cima foram feitas antes de a transação abrir; a enquete que mudou nesse intervalo não pode receber um voto conferido pelo que ela era
        const atual = (await tx.query<{ abre_em: Date; fecha_em: Date; unidade_id: string; oficiais_votam: boolean }>('select abre_em, fecha_em, unidade_id, oficiais_votam from enquete where id = $1 for share', [enquete.id])).rows[0];
        if (!atual) return 'sumiu';
        if (!aberta({ ...enquete, abreEm: new Date(atual.abre_em), fechaEm: new Date(atual.fecha_em) }, quando)) return 'fechada';
        const jornadas = new Map((await tx.query<{ id: string; jornada: string }>('select id, jornada from enquete_categoria where enquete_id = $1', [enquete.id])).rows.map((k) => [k.id, k.jornada]));
        if (atual.unidade_id !== enquete.unidadeId || atual.oficiais_votam !== enquete.oficiaisVotam || jornadas.size !== das.length || !das.every((x) => jornadas.get(x.categoriaId) === x.jornada)) return 'mudou';
        for (const v of votos) {
          await tx.query('insert into enquete_voto (enquete_id, categoria_id, votante_id, votado_id, votado_em) values ($1, $2, $3, $4, $5::timestamptz)', [enquete.id, v.categoriaId, militarId, v.votadoId, quando.toISOString()]);
        }
        return 'ok';
      });
      if (resultado === 'sumiu') return c.json({ erro: NAO_ACHADA }, 404);
      if (resultado === 'fechada') return c.json({ erro: FECHADA }, 409);
      if (resultado === 'mudou') return c.json({ erro: MUDOU }, 409);
    } catch (e) {
      // o voto no outro aparelho chegou primeiro: a regra de unicidade do banco decide
      if ((e as { code?: string }).code === '23505') return c.json({ erro: JA_VOTOU }, 409);
      // a enquete foi excluída entre a conferência e a gravação (6.123): é como se o voto chegasse depois
      if ((e as { code?: string }).code === '23503') return c.json({ erro: NAO_ACHADA }, 404);
      throw e;
    }
    return c.json(await minhaEnquete(dep.banco, c.get('usuarioId'), quando, dia), 201);
  });

  return r;
}
