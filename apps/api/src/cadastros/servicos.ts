// Serviços (de onde vem a hora) e os turnos de cada um. Excluir serviço é desativar; turno se remove
// enquanto ninguém foi escalado nele.
import { candidatos, COLUNAS_DA_ADAPTACAO, encobrir, marcasDaAdaptacao, unidadeQueLe, type LinhaDaAdaptacao } from './heranca.ts';
import { DadosTurno, EdicaoServico, MSG_SO_ORDINARIO_SEM_ESCALA, NOME_DO_PAPEL, NovoServico, SituacaoServico, type LetraTurno, type PapelDoServico, type QuemTira, type Servico, type TurnoSalvo } from 'contratos';
import { duracaoMinutos, normalizar, turnosPadraoExigidos } from 'dominio';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, unidadeDoRegistro, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { exigirSemTrava, travarSeOTemaEstiver } from '../travas/travas.ts';
import { adaptacaoNaFicha } from './adaptacao.ts';
import { registrarMudanca } from './mudanca.ts';
import { nomeNaLinha, nomeNaLinhaAoRenomear, recusaDoNomeNaLinha } from './nome-na-linha.ts';
import { PAPEIS_DO_SERVICO } from './servico-do-papel.ts';

type Ctx = Context<AmbienteApi>;
const ORDEM_LETRAS: LetraTurno[] = ['A', 'B', 'C'];
const MSG_MARCA_DO_EXPEDIENTE = 'O Expediente não usa escala: a marca não sai.';

type LinhaServico = { id: string; nome: string; tipo: Servico['tipo']; operacao: string | null; rotulo_impressao: string | null; cor: string; tira_do_expediente: boolean; sem_escala: boolean; considera_voluntariado: boolean; ativo: boolean; papeis: PapelDoServico[]; administrativo: boolean; ese_categoria_id: string | null; quem_tira: QuemTira };

/** Turno como a tela mostra: duração e turnos padrão calculados pelo horário. */
export function turnoSalvo(t: { id: string; letra: LetraTurno; inicio: string; fim: string; eseTurnoId?: string | null }): TurnoSalvo {
  return { ...t, eseTurnoId: t.eseTurnoId ?? null, duracaoMinutos: duracaoMinutos(t.inicio, t.fim), turnosPadrao: turnosPadraoExigidos(t.inicio, t.fim) };
}

/**
 * Serviços pedidos (os que a unidade enxerga, ou pelos ids), com os turnos na ordem A, B, C. 6.98.5: a lista da unidade traz os dela e o que desce (`encobrir`); `vista` é a unidade de quem lê e
 * diz em `herdadoDe` a sigla da dona de cada serviço que não é dela (sem `vista`, nulo).
 */
export async function carregarServicos(c: Consulta, filtro: { unidadeId: string } | { ids: string[] }, vista?: string): Promise<Servico[]> {
  const vistos = 'unidadeId' in filtro ? encobrir(await candidatos(c, 'servico', filtro.unidadeId)) : [];
  const guardados = new Map(vistos.map((v) => [v.id, v.guardadoPor]));
  const valem = new Map(vistos.map((v) => [v.id, v.apto]));
  const ids = 'unidadeId' in filtro ? vistos.map((v) => v.id) : filtro.ids;
  const leitora = vista ?? ('unidadeId' in filtro ? filtro.unidadeId : null);
  const { rows } = await c.query<LinhaServico & LinhaDaAdaptacao & { herdado_de: string | null }>(
    `select x.id, x.nome, x.tipo, x.operacao, x.rotulo_impressao, x.cor, x.tira_do_expediente, x.sem_escala, x.considera_voluntariado, x.ativo, array(select p.papel from servico_do_papel p where p.servico_id = x.id) as papeis, exists (select 1 from servico_do_papel p where p.papel = 'administrativo' and p.servico_id = x.id) as administrativo, x.ese_categoria_id, x.quem_tira, case when $2::uuid is null or x.unidade_id = $2 then null else u.sigla end as herdado_de, ${COLUNAS_DA_ADAPTACAO('servico').colunas}
       from servico x join unidade u on u.id = x.unidade_id where x.id = any($1::uuid[])`,
    [ids, leitora],
  );
  const turnos = rows.length
    ? (
        await c.query<{ id: string; servico_id: string; letra: LetraTurno; inicio: string; fim: string; eseTurnoId: string | null }>(
          `select id, servico_id, letra, to_char(inicio, 'HH24:MI') as inicio, to_char(fim, 'HH24:MI') as fim, ese_turno_id as "eseTurnoId" from turno where servico_id = any($1)`,
          [rows.map((s) => s.id)],
        )
      ).rows
    : [];
  return rows
    .map((s) => ({
      id: s.id,
      nome: s.nome,
      tipo: s.tipo,
      operacao: s.operacao,
      rotuloImpressao: s.rotulo_impressao,
      cor: s.cor,
      tiraDoExpediente: s.tira_do_expediente,
      semEscala: s.sem_escala,
      consideraVoluntariado: s.considera_voluntariado,
      ativo: s.ativo,
      papeis: PAPEIS_DO_SERVICO.filter((p) => s.papeis.includes(p)),
      administrativo: s.administrativo,
      eseCategoriaId: s.ese_categoria_id,
      quemTira: s.quem_tira,
      herdadoDe: s.herdado_de,
      ...marcasDaAdaptacao(s, guardados.get(s.id), { vale: valem.get(s.id) }),
      turnos: turnos
        .filter((t) => t.servico_id === s.id)
        .sort((a, b) => ORDEM_LETRAS.indexOf(a.letra) - ORDEM_LETRAS.indexOf(b.letra))
        .map(({ servico_id: _s, ...t }) => turnoSalvo(t)),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

export async function carregarServico(c: Consulta, id: string): Promise<Servico> {
  return (await carregarServicos(c, { ids: [id] }))[0]!;
}

/** O serviço da unidade com o mesmo nome (sem caixa nem acento), fora o próprio. */
async function servicoComNome(c: Consulta, unidadeId: string, nome: string, exceto?: string): Promise<string | null> {
  const { rows } = await c.query<{ id: string; nome: string }>('select id, nome from servico where unidade_id = $1', [unidadeId]);
  return rows.find((s) => s.id !== exceto && normalizar(s.nome) === normalizar(nome))?.nome ?? null;
}

/**
 * 6.307.3: quem protege o serviço é o papel que ele cumpre (rodízio, administrativo ou operacional), e não o nome. Com papel, o serviço não se desativa e precisa ser do tipo Ordinário; o nome é livre.
 * 409 com a frase da tela, ou nulo se o serviço não cumpre papel.
 */
function recusaDoPapel(c: Ctx, s: Servico, quando: 'desativar' | 'tipo'): Response | null {
  const papel = s.papeis?.[0];
  if (!papel) return null;
  const quem = `O serviço "${s.nome}" é o ${NOME_DO_PAPEL[papel]} desta unidade`;
  return c.json({ erro: quando === 'desativar' ? `${quem}. Escolha outro serviço para esse papel antes de desativá-lo.` : `${quem} e precisa ser do tipo Ordinário.` }, 409);
}

/**
 * 6.307.3 (trava provisória, decisão de 27/12/2026): o serviço que está numa escala dos oficiais (`rodada_de_cotas`) não se desativa, nem muda de tipo, enquanto estiver nela: a escala acha o JES e o Saldo da rodada
 * pelo tipo e pela ordem. Vale até a ligação explícita da escala ao serviço (DOMÍNIO) e uma entrega que a troque.
 */
async function recusaDaEscalaDosOficiais(c: Ctx, banco: Consulta, s: Servico): Promise<Response | null> {
  const escala = (
    await banco.query<{ nome: string }>(
      "select e.nome from escala_servico es join escala e on e.id = es.escala_id where es.servico_id = $1 and e.distribuicao = 'rodada_de_cotas' order by e.nome limit 1",
      [s.id],
    )
  ).rows[0];
  return escala ? c.json({ erro: `O serviço "${s.nome}" está na escala dos oficiais "${escala.nome}". Tire-o dessa escala antes de desativá-lo ou de mudar o tipo.` }, 409) : null;
}

export function rotasServicos(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/unidades/:u/servicos', '/servicos/*', '/turnos/*']) r.use(caminho, sessao);

  /** Papel de cadastro na unidade do registro; 404 se ele não existe. */
  async function doRegistro(c: Ctx, tabela: 'servico' | 'turno', id: string): Promise<{ resposta: Response } | { unidadeId: string }> {
    const unidadeId = await unidadeDoRegistro(dep.banco, tabela, id);
    if (!unidadeId) return { resposta: c.json({ erro: tabela === 'servico' ? 'Serviço não encontrado.' : 'Turno não encontrado.' }, 404) };
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    return negado ? { resposta: negado } : { unidadeId };
  }

  r.get('/unidades/:u/servicos', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    return c.json(await carregarServicos(dep.banco, { unidadeId: u }));
  });

  r.post('/unidades/:u/servicos', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, u, 'servicos');
    if (travado) return travado;
    const corpo = await lerCorpo(c, NovoServico);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const igual = await servicoComNome(dep.banco, u, d.nome);
    if (igual) return c.json({ erro: `Já existe o serviço "${igual}".` }, 409);
    const naLinha = await nomeNaLinha(dep.banco, 'servico', u, d.nome);
    if (naLinha) return recusaDoNomeNaLinha(c, naLinha);
    if (d.semEscala && d.tipo !== 'ordinario') return c.json({ erro: MSG_SO_ORDINARIO_SEM_ESCALA }, 400);
    try {
      const s = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        const id = (
          await tx.query<{ id: string }>(
            'insert into servico (unidade_id, nome, tipo, operacao, rotulo_impressao, cor, tira_do_expediente, sem_escala, considera_voluntariado, quem_tira) values ($1, $2, $3, $4, $5, $6, coalesce($7, false), coalesce($8, false), coalesce($9, false), $10) returning id',
            [u, d.nome, d.tipo, d.operacao, d.rotuloImpressao, d.cor, d.tiraDoExpediente ?? null, d.semEscala ?? null, d.consideraVoluntariado ?? null, d.quemTira ?? 'ambas'],
          )
        ).rows[0]!.id;
        await travarSeOTemaEstiver(tx, 'servicos', u, id);
        return carregarServico(tx, id);
      });
      return c.json(s, 201);
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  r.get('/servicos/:id', async (c) => {
    const id = c.req.param('id');
    const donaId = await unidadeDoRegistro(dep.banco, 'servico', id);
    if (!donaId) return c.json({ erro: 'Serviço não encontrado.' }, 404);
    // 6.98.5: a ficha herdada abre só para leitura: o acesso é conferido na unidade de quem lê (`?unidade=`, a dona ou uma abaixo dela)
    const leitor = await unidadeQueLe(c, dep.banco, donaId);
    if (leitor instanceof Response) return leitor;
    const negado = await exigirPapel(c, leitor.unidadeId, CADASTRO);
    if (negado) return negado;
    return c.json({ ...(await carregarServico(dep.banco, id)), herdadoDe: leitor.herdadoDe, ...(await adaptacaoNaFicha(c, dep.banco, 'servico', id, donaId, leitor.unidadeId)) });
  });

  r.patch('/servicos/:id', async (c) => {
    const id = c.req.param('id');
    const acesso = await doRegistro(c, 'servico', id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'servicos');
    if (travado) return travado;
    const corpo = await lerCorpo(c, EdicaoServico);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const igual = await servicoComNome(dep.banco, acesso.unidadeId, d.nome, id);
    if (igual) return c.json({ erro: `Já existe o serviço "${igual}".` }, 409);
    const naLinha = await nomeNaLinhaAoRenomear(dep.banco, 'servico', id, acesso.unidadeId, d.nome);
    if (naLinha) return recusaDoNomeNaLinha(c, naLinha);
    const atual = await carregarServico(dep.banco, id);
    if (d.tipo !== atual.tipo) {
      const recusa = (d.tipo !== 'ordinario' ? recusaDoPapel(c, atual, 'tipo') : null) ?? (await recusaDaEscalaDosOficiais(c, dep.banco, atual));
      if (recusa) return recusa;
    }
    // 6.106: a pré-escala do Adm lança o Expediente sem escala: a marca dele não sai
    if (d.semEscala === false && atual.administrativo) return c.json({ erro: MSG_MARCA_DO_EXPEDIENTE }, 400);
    // vale o que fica gravado: ligar a marca num PJES ou diária e trocar o tipo de um marcado são a mesma recusa
    if ((d.semEscala ?? atual.semEscala) && d.tipo !== 'ordinario') return c.json({ erro: MSG_SO_ORDINARIO_SEM_ESCALA }, 400);
    // cota só existe para PJES e diária: virar ordinário deixaria cotas que ninguém consegue editar nem copiar
    if (d.tipo === 'ordinario') {
      const n = (await dep.banco.query<{ n: number }>('select count(*)::int as n from cota where servico_id = $1', [id])).rows[0]!.n;
      if (n > 0) {
        const [cotas, aCota] = n === 1 ? ['cota', 'a cota'] : ['cotas', 'as cotas'];
        return c.json({ erro: `O serviço "${d.nome}" tem ${n} ${cotas} de operações. Apague ${aCota} na tela de Cotas antes de mudar o tipo para Ordinário.` }, 409);
      }
    }
    try {
      const s = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await tx.query('update servico set nome = $2, tipo = $3, operacao = $4, rotulo_impressao = $5, cor = $6, tira_do_expediente = coalesce($7, tira_do_expediente), sem_escala = coalesce($8, sem_escala), considera_voluntariado = coalesce($9, considera_voluntariado), quem_tira = coalesce($10, quem_tira) where id = $1', [
          id, d.nome, d.tipo, d.operacao, d.rotuloImpressao, d.cor, d.tiraDoExpediente ?? null, d.semEscala ?? null, d.consideraVoluntariado ?? null, d.quemTira ?? null,
        ]);
        await registrarMudanca(tx, 'servico', id, 'os dados', c.get('usuarioId'));
        return carregarServico(tx, id);
      });
      return c.json(s);
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  r.post('/servicos/:id/situacao', async (c) => {
    const id = c.req.param('id');
    const acesso = await doRegistro(c, 'servico', id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'servicos');
    if (travado) return travado;
    const corpo = await lerCorpo(c, SituacaoServico);
    if (!corpo.ok) return corpo.resposta;
    const atual = await carregarServico(dep.banco, id);
    if (!corpo.dados.ativo) {
      const recusa = recusaDoPapel(c, atual, 'desativar') ?? (await recusaDaEscalaDosOficiais(c, dep.banco, atual));
      if (recusa) return recusa;
    }
    const s = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      await tx.query('update servico set ativo = $2 where id = $1', [id, corpo.dados.ativo]);
      await registrarMudanca(tx, 'servico', id, 'a situação', c.get('usuarioId'));
      return carregarServico(tx, id);
    });
    return c.json(s);
  });

  r.post('/servicos/:id/turnos', async (c) => {
    const id = c.req.param('id');
    const acesso = await doRegistro(c, 'servico', id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'servicos');
    if (travado) return travado;
    const corpo = await lerCorpo(c, DadosTurno);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    try {
      const s = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await tx.query('insert into turno (servico_id, letra, inicio, fim) values ($1, $2, $3, $4)', [id, d.letra, d.inicio, d.fim]);
        await registrarMudanca(tx, 'servico', id, 'os turnos', c.get('usuarioId'));
        return carregarServico(tx, id);
      });
      return c.json(s, 201);
    } catch (e) {
      return respostaDoErroDoBanco(c, e, { '23505': `Este serviço já tem o turno ${d.letra}.` });
    }
  });

  r.patch('/turnos/:id', async (c) => {
    const id = c.req.param('id');
    const acesso = await doRegistro(c, 'turno', id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'servicos');
    if (travado) return travado;
    const corpo = await lerCorpo(c, DadosTurno);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    // com militares escalados no turno, mudar a letra ou o horário desfaria a escala: o escalante remove antes
    const atual = (
      await dep.banco.query<{ letra: string; inicio: string; fim: string; servico: string }>(
        `select t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, s.nome as servico from turno t join servico s on s.id = t.servico_id where t.id = $1`,
        [id],
      )
    ).rows[0]!;
    if (atual.letra !== d.letra || atual.inicio !== d.inicio || atual.fim !== d.fim) {
      const n = (await dep.banco.query<{ n: number }>('select count(*)::int as n from alocacao where turno_id = $1', [id])).rows[0]!.n;
      if (n > 0) {
        // mudar a letra desfaz a escala (a letra é o que o turno é): o caminho é criar outro turno; o horário, o escalante remove antes
        if (atual.letra !== d.letra) return c.json({ erro: 'Este turno tem militares escalados. Crie outro turno.' }, 409);
        const um = n === 1;
        return c.json({ erro: `O turno ${atual.letra} de ${atual.servico} tem ${n} ${um ? 'militar escalado' : 'militares escalados'}. Remova-${um ? 'o' : 'os'} antes de mudar o horário ou a letra.` }, 409);
      }
    }
    try {
      const s = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        const servicoId = (
          await tx.query<{ servico_id: string }>('update turno set letra = $2, inicio = $3, fim = $4 where id = $1 returning servico_id', [id, d.letra, d.inicio, d.fim])
        ).rows[0]!.servico_id;
        await registrarMudanca(tx, 'servico', servicoId, 'os turnos', c.get('usuarioId'));
        return carregarServico(tx, servicoId);
      });
      return c.json(s);
    } catch (e) {
      return respostaDoErroDoBanco(c, e, { '23505': `Este serviço já tem o turno ${d.letra}.` });
    }
  });

  r.delete('/turnos/:id', async (c) => {
    const id = c.req.param('id');
    const acesso = await doRegistro(c, 'turno', id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'servicos');
    if (travado) return travado;
    const t = (
      await dep.banco.query<{ servico_id: string; letra: string; servico: string }>(
        'select t.servico_id, t.letra, s.nome as servico from turno t join servico s on s.id = t.servico_id where t.id = $1',
        [id],
      )
    ).rows[0]!;
    try {
      const s = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await tx.query('delete from turno where id = $1', [id]);
        await registrarMudanca(tx, 'servico', t.servico_id, 'os turnos', c.get('usuarioId'));
        return carregarServico(tx, t.servico_id);
      });
      return c.json(s);
    } catch (e) {
      return respostaDoErroDoBanco(c, e, {
        '23503': `O turno ${t.letra} de ${t.servico} já tem militares escalados. Ele pode mudar de horário, mas não pode ser removido.`,
      });
    }
  });

  return r;
}
