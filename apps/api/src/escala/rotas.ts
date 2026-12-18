// Escala do mês: leitura (aqui) e, nas tarefas seguintes, candidatos, escalar e remover.
import { DesfazerEscalada, DesfazerResolucao, Data, Hora, Id, Justificativa, Mes, NovaAlocacao, NovaAlocacaoSemEscala, type AlocacaoSemEscalaCriada, NovaPreEscala, NovosPadroes, Movimentos, NovoAcumulo, OrdemDeEscalacaoEntrada, Troca, mesPorExtenso } from 'contratos';
import { z } from 'zod';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, GESTAO, temPapel, unidadeDoRegistro, type AmbienteApi } from '../acesso.ts';
import { exigirLeituraDaEscala } from '../visao/leitura.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { mesPassado } from '../cadastros/guarnicoes.ts';
import { agoraRecife, hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { acumular, desfazerEscalada, desfazerRemocao, desfazerResolucao, devolverRemocao, escalar, escalarResolvendo, escalarSemEscala, MSG_ESCALA_MUDOU, moverNoTurno, NAO_DA_PARA_DESFAZER, Proibida, Recusa, remover, tirarAcumulo, UsaEscala, voltarAoTurno } from './alocacoes.ts';
import { avaliarCandidatos } from './elegibilidade.ts';
import { mapaDoLote } from './lote.ts';
import { montarEscalaDoMes } from './leitura.ts';
import { avisoDoAdjunto } from './adjunto-do-dia.ts';
import { unidadeDoMes } from './unidade-do-mes.ts';
import { comPassado, justificativaDoCorpo, lerRemocaoParaORegistro, registrarPermissao, respostaDoPassado, semOsQueJaComecaram, tocadoDaAlocacao, tocadoDaRemocao, tocadoDoAcumulo, type RemocaoParaORegistro, type Tocado } from './passado.ts';
import { marcarRetificacao, mudarEstado, MSG_SO_GESTOR_MONTA_OFICIAIS, MSG_SO_GESTOR_PUBLICA } from './estado.ts';
import { registrarMudanca } from '../cadastros/mudanca.ts';
import { gravarOrdem, ordemDoMes } from './ordem-do-mes.ts';
import { gravarPadroes, PadraoInvalido, padroesDoMes } from './funcoes-padrao.ts';
import { EM_PERMUTA_OU_NO_MURAL, planejarPreEscala, PreEscalaInvalida } from './pre-escala.ts';
import { previaDoZerar, zerar } from './zerar.ts';
import { NaoEncontrada, opcoesDeTroca, trocar } from './trocar.ts';

export const MSG_RODADA = 'Esta escala é uma rodada de cotas: os lançamentos dela são feitos em Oficiais.';
const ConsultaDeCandidatos = z.object({ data: Data, inicio: Hora, fim: Hora, guarnicaoId: Id.optional(), funcaoId: Id.optional() });

export function rotasEscalaDoMes(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/escalas/:id/mes/*', '/escalas/:id/alocacoes', '/alocacoes/*', '/remocoes/*', '/resolucoes/*', '/acumulos/*', '/escalas/:id/ordem/*', '/unidades/:u/alocacoes-sem-escala']) r.use(caminho, sessao);

  r.get('/escalas/:id/mes/:mes', async (c) => {
    const id = c.req.param('id');
    const doMes = await unidadeDoMes(c, dep.banco, id);
    if (doMes instanceof Response) return doMes;
    const unidadeId = doMes.unidadeId;
    const negado = await exigirLeituraDaEscala(c, unidadeId);
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    return c.json(await montarEscalaDoMes(dep.banco, id, mes, c.get('usuarioId'), unidadeId));
  });

  /** A escala de rodada de cotas (a dos oficiais) só se lança em Oficiais: a pré-escala, o escalar, o remover e o trocar das praças não mexem nela. */
  const daRodada = async (escalaId: string) => (await dep.banco.query('select 1 from escala where id = $1 and distribuicao <> $2', [escalaId, 'pre_escala'])).rows.length > 0;

  /**
   * As passagens de estado da escala no mês (7.3.1): lançar a prévia (escalante, gestor ou administrador da unidade), publicar e republicar (só gestor ou
   * administrador). Repetir a mesma passagem não é erro; a que volta ou pula a regra é 409 com a frase fixa. Devolve a escala do mês, já com o estado novo.
   */
  for (const [caminho, para] of [['previa', 'previa'], ['publicar', 'publicada'], ['republicar', 'republicar']] as const) {
    r.post(`/escalas/:id/mes/:mes/${caminho}`, async (c) => {
      const id = c.req.param('id');
      const doMes = await unidadeDoMes(c, dep.banco, id);
      if (doMes instanceof Response) return doMes;
      const unidadeId = doMes.unidadeId;
      const negado = await exigirPapel(c, unidadeId, CADASTRO);
      if (negado) return negado;
      // publicar e republicar são do gestor: o escalante (que tem o cadastro) recebe a frase de quem publica; na escala dos oficiais, que só o gestor monta, a prévia também é dele (6.141)
      const rodada = await daRodada(id);
      if ((para !== 'previa' || rodada) && !(await temPapel(dep.banco, c.get('usuarioId'), unidadeId, GESTAO, hojeRecife()))) return c.json({ erro: rodada ? MSG_SO_GESTOR_MONTA_OFICIAIS : MSG_SO_GESTOR_PUBLICA }, 403);
      const mes = c.req.param('mes');
      if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
      try {
        await comUsuario(dep.banco, c.get('usuarioId'), (tx) => mudarEstado(tx, id, mes, para, c.get('usuarioId'), unidadeId));
      } catch (e) {
        if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
        return respostaDoErroDoBanco(c, e);
      }
      return c.json(await montarEscalaDoMes(dep.banco, id, mes, c.get('usuarioId'), unidadeId));
    });
  }

  /**
   * As funções padrão do Pronto no mês (6.182): a guarnição e a função em que a pré-escala põe cada militar nos turnos A e B. Quem pode é quem pode gerar a pré-escala (CADASTRO); só nas escalas com pré-escala
   * (a dos oficiais, de rodada de cotas, é 409). O GET lê (os gravados, os do mês anterior ou só a sugestão do adjunto) e nunca grava; o PUT recebe a lista completa e substitui o mês, numa transação.
   */
  const daFuncaoPadrao = async (c: Context<AmbienteApi>) => {
    const id = c.req.param('id')!;
    const doMes = await unidadeDoMes(c, dep.banco, id);
    if (doMes instanceof Response) return doMes;
    const negado = await exigirPapel(c, doMes.unidadeId, CADASTRO);
    if (negado) return negado;
    const mes = c.req.param('mes')!;
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    if (await daRodada(id)) return c.json({ erro: 'Esta escala é uma rodada de cotas: ela é montada em Oficiais, e não tem funções padrão.' }, 409);
    return { id, unidadeId: doMes.unidadeId, mes };
  };
  r.get('/escalas/:id/mes/:mes/funcoes-padrao', async (c) => {
    const d = await daFuncaoPadrao(c);
    if (d instanceof Response) return d;
    return c.json(await padroesDoMes(dep.banco, d.id, d.unidadeId, d.mes));
  });
  r.put('/escalas/:id/mes/:mes/funcoes-padrao', async (c) => {
    const d = await daFuncaoPadrao(c);
    if (d instanceof Response) return d;
    const corpo = await lerCorpo(c, NovosPadroes);
    if (!corpo.ok) return corpo.resposta;
    try {
      await comUsuario(dep.banco, c.get('usuarioId'), (tx) => gravarPadroes(tx, c.get('usuarioId'), d.id, d.unidadeId, d.mes, corpo.dados));
    } catch (e) {
      if (e instanceof PadraoInvalido) return c.json({ erro: e.message, campos: e.campos }, 400);
      return respostaDoErroDoBanco(c, e);
    }
    return c.json(await padroesDoMes(dep.banco, d.id, d.unidadeId, d.mes));
  });

  /**
   * O "Zerar escala" (6.182): o que o Zerar faria no mês (GET) e o Zerar (POST, numa transação, com a trava da pré-escala). Quem pode é quem gera a pré-escala (CADASTRO); só nas escalas com pré-escala.
   * Fora das condições (o mês já começou, a escala já tem prévia, nada para zerar) o POST responde 409 com o motivo.
   */
  r.get('/escalas/:id/mes/:mes/zerar', async (c) => {
    const d = await daFuncaoPadrao(c);
    if (d instanceof Response) return d;
    return c.json(await previaDoZerar(dep.banco, d.id, d.unidadeId, d.mes));
  });
  r.post('/escalas/:id/mes/:mes/zerar', async (c) => {
    const d = await daFuncaoPadrao(c);
    if (d instanceof Response) return d;
    try {
      const { sairam } = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => zerar(tx, d.id, d.unidadeId, d.mes));
      return c.json({ escala: await montarEscalaDoMes(dep.banco, d.id, d.mes, c.get('usuarioId'), d.unidadeId), sairam });
    } catch (e) {
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      return respostaDoErroDoBanco(c, e);
    }
  });

  /** A prévia da pré-escala do Pronto: o que a gravação criaria, o que ficaria de fora e a equipe do dia 1 (a escolhida em `?equipe=` ou a detectada). */
  r.get('/escalas/:id/mes/:mes/pre-escala', async (c) => {
    const id = c.req.param('id');
    const doMes = await unidadeDoMes(c, dep.banco, id);
    if (doMes instanceof Response) return doMes;
    const unidadeId = doMes.unidadeId;
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const equipe = c.req.query('equipe');
    if (equipe !== undefined && !Id.safeParse(equipe).success) return c.json({ erro: 'Equipe inválida.', campos: { equipe: 'Equipe inválida.' } }, 400);
    try {
      const agora = agoraRecife();
      const plano = await planejarPreEscala(dep.banco, id, mes, equipe ?? null, unidadeId, agora);
      // fora do rascunho, o que já começou não é preenchido (o POST não os grava): a prévia conta só o que será gravado
      const { novas } = await semOsQueJaComecaram(dep.banco, c.get('usuarioId'), id, mes, plano.novas, unidadeId, agora);
      plano.previa.entramNoTurno = novas.filter((n) => n.escalaId !== null).length;
      plano.previa.entramNoExpediente = novas.filter((n) => n.escalaId === null).length;
      plano.previa.acumulos = (await semOsQueJaComecaram(dep.banco, c.get('usuarioId'), id, mes, plano.acumulos, unidadeId, agora)).novas.length;
      return c.json(plano.previa);
    } catch (e) {
      if (e instanceof PreEscalaInvalida) return c.json({ erro: e.message, campos: { equipe: e.message } }, 400);
      if (e instanceof Proibida) return c.json({ erro: e.message }, 403);
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      throw e;
    }
  });

  /**
   * Grava a pré-escala do Pronto. Calcula de novo dentro da transação, com trava por escala e mês (a escala pode ter mudado desde a
   * prévia e dois cliques ao mesmo tempo não duplicam): só entra o que ainda cabe, e quem já estava escalado não é mexido.
   */
  r.post('/escalas/:id/mes/:mes/pre-escala', async (c) => {
    const id = c.req.param('id');
    const doMes = await unidadeDoMes(c, dep.banco, id);
    if (doMes instanceof Response) return doMes;
    const unidadeId = doMes.unidadeId;
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const corpo = await lerCorpo(c, NovaPreEscala);
    if (!corpo.ok) return corpo.resposta;
    // a escala de rodada de cotas (a dos oficiais) não tem pré-escala: ela é montada em Oficiais
    const jeito = (await dep.banco.query<{ distribuicao: string }>('select distribuicao from escala where id = $1', [id])).rows[0]!.distribuicao;
    if (jeito !== 'pre_escala') return c.json({ erro: 'Esta escala é uma rodada de cotas: ela é montada em Oficiais, e não tem pré-escala.' }, 409);
    try {
      const gravadas = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`pre-escala|${id}|${mes}`]);
        const agora = agoraRecife();
        const planejada = await planejarPreEscala(tx, id, mes, corpo.dados.equipeDia1Id, unidadeId, agora);
        if (planejada.conflito) throw new Recusa(planejada.conflito);
        // fora do rascunho, o que já começou não é preenchido (e não deixa registro); a escala publicada que recebe o preenchimento entra em retificação
        const { novas, retificar } = await semOsQueJaComecaram(tx, c.get('usuarioId'), id, mes, planejada.novas, unidadeId, agora);
        // 6.163: a vaga do adjunto de dia dada a quem a pré-escala já tinha posto no turno: só a guarnição e a função mudam (e só se ele continua sem elas); o que já começou fica como está
        const { novas: atualizar, retificar: retificarDoAdjunto } = await semOsQueJaComecaram(tx, c.get('usuarioId'), id, mes, planejada.atualizar, unidadeId, agora);
        const atualizadas = atualizar.length
          ? (
              await tx.query<{ id: string }>(
                `update alocacao a set guarnicao_id = x.g, funcao_id = x.f
                   from unnest($1::uuid[], $2::uuid[], $3::uuid[]) as x(id, g, f)
                  where a.id = x.id and a.guarnicao_id is null and a.funcao_id is null and a.origem = 'pre_escala'
                  returning a.id`,
                [atualizar.map((x) => x.alocacaoId), atualizar.map((x) => x.guarnicaoId), atualizar.map((x) => x.funcaoId)],
              )
            ).rows.length
          : 0;
        const { novas: acumulos, retificar: retificarDoAcumulo } = await semOsQueJaComecaram(tx, c.get('usuarioId'), id, mes, planejada.acumulos, unidadeId, agora);
        // 6.193: o titular afastado sai e a reserva muda de vaga, só no que a pré-escala pôs e ainda não começou (o plano já filtra o começado, também no rascunho)
        const { novas: saem, retificar: retificarDaSaida } = await semOsQueJaComecaram(tx, c.get('usuarioId'), id, mes, planejada.saem, unidadeId, agora);
        const { novas: movem, retificar: retificarDaMovida } = await semOsQueJaComecaram(tx, c.get('usuarioId'), id, mes, planejada.movem, unidadeId, agora);
        // só sai o que continua como o plano viu (militar e vaga); se algo mudou no meio, a transação inteira é desfeita
        const sairam = saem.length
          ? (
              await tx.query<{ id: string }>(
                `delete from alocacao a using unnest($1::uuid[], $2::uuid[], $3::uuid[], $4::uuid[]) as x(id, m, g, f)
                  where a.id = x.id and a.militar_id = x.m and a.guarnicao_id is not distinct from x.g and a.funcao_id is not distinct from x.f and a.origem = 'pre_escala' and not ${EM_PERMUTA_OU_NO_MURAL}
                  returning a.id`,
                [saem.map((x) => x.alocacaoId), saem.map((x) => x.militarId), saem.map((x) => x.g), saem.map((x) => x.f)],
              )
            ).rows.length
          : 0;
        if (sairam !== saem.length) throw new Recusa(MSG_ESCALA_MUDOU);
        let movidas = 0;
        for (const x of movem) {
          const mudou = await tx.query<{ id: string }>(
            `update alocacao a set guarnicao_id = $4, funcao_id = $5
              where a.id = $1 and a.guarnicao_id = $2 and a.funcao_id = $3 and a.origem = 'pre_escala' and not ${EM_PERMUTA_OU_NO_MURAL} returning a.id`,
            [x.alocacaoId, x.de.guarnicaoId, x.de.funcaoId, x.para.guarnicaoId, x.para.funcaoId],
          );
          if (!mudou.rows.length) throw new Recusa(MSG_ESCALA_MUDOU);
          // os acúmulos dela eram da vaga que deixou: na do titular, como na geração de primeira, ela não acumula
          await tx.query("delete from alocacao_acumulo where alocacao_id = $1 and guarnicao_id::text || '|' || funcao_id::text = any($2::text[])", [x.alocacaoId, x.acumulos]);
          movidas++;
        }
        // a escala publicada que recebe o preenchimento (novas, a vaga do adjunto ou um acúmulo) entra em retificação: as três listas são a mesma escala do mês
        const aRetificar = [retificar, retificarDoAdjunto, retificarDoAcumulo, retificarDaSaida, retificarDaMovida].find((l) => l.length) ?? [];
        const { rows } = !novas.length ? { rows: [] } : await tx.query<{ id: string }>(
          `insert into alocacao (militar_id, escala_id, unidade_id, servico_id, turno_id, data, guarnicao_id, funcao_id, origem)
           select x.m, x.e, $8::uuid, x.s, x.t, x.d, x.g, x.f, 'pre_escala'
             from unnest($1::uuid[], $2::uuid[], $3::uuid[], $4::date[], $5::uuid[], $6::uuid[], $7::uuid[]) as x(m, s, t, d, g, f, e)
           on conflict do nothing returning id`,
          // o expediente do Adm (6.40) não tem escala: `escalaId` nulo
          [novas.map((n) => n.militarId), novas.map((n) => n.servicoId), novas.map((n) => n.turnoId), novas.map((n) => n.data), novas.map((n) => n.guarnicaoId), novas.map((n) => n.funcaoId), novas.map((n) => (n.escalaId === null ? null : id)), unidadeId],
        );
        // 6.192: o acúmulo entra na alocação que a pré-escala pôs na vaga principal do padrão (a de agora ou a de antes); o que já existe não se repete
        const acumuladas = acumulos.length
          ? (
              await tx.query<{ id: string }>(
                `insert into alocacao_acumulo (alocacao_id, guarnicao_id, funcao_id)
                 select a.id, x.g, x.f from unnest($1::uuid[], $2::date[], $3::uuid[], $4::uuid[], $5::uuid[], $6::uuid[], $7::uuid[]) as x(m, d, t, g, f, pg, pf)
                   join alocacao a on a.militar_id = x.m and a.data = x.d and a.turno_id = x.t and a.guarnicao_id = x.pg and a.funcao_id = x.pf
                  where a.escala_id = $8 and a.unidade_id = $9 and a.origem = 'pre_escala'
                 on conflict do nothing returning id`,
                [acumulos.map((a) => a.militarId), acumulos.map((a) => a.data), acumulos.map((a) => a.turnoId), acumulos.map((a) => a.guarnicaoId), acumulos.map((a) => a.funcaoId), acumulos.map((a) => a.principal.guarnicaoId), acumulos.map((a) => a.principal.funcaoId), id, unidadeId],
              )
            ).rows.length
          : 0;
        // o titular só sai com a reserva de fato na vaga dele (movida, lançada agora ou já acumulando)
        if (saem.length) {
          const semReserva = await tx.query(
            `select 1 from unnest($1::uuid[], $2::date[], $3::uuid[], $4::uuid[], $5::uuid[]) as x(m, d, t, g, f)
              where not exists (select 1 from alocacao a where a.escala_id = $6 and a.militar_id = x.m and a.data = x.d and a.turno_id = x.t
                and ((a.guarnicao_id = x.g and a.funcao_id = x.f) or exists (select 1 from alocacao_acumulo c where c.alocacao_id = a.id and c.guarnicao_id = x.g and c.funcao_id = x.f))) limit 1`,
            [saem.map((x) => x.reserva.militarId), saem.map((x) => x.data), saem.map((x) => x.turnoId), saem.map((x) => x.reserva.guarnicaoId), saem.map((x) => x.reserva.funcaoId), id],
          );
          if (semReserva.rows.length) throw new Recusa(MSG_ESCALA_MUDOU);
        }
        if (rows.length || atualizadas || acumuladas || sairam || movidas) await marcarRetificacao(tx, aRetificar);
        return { gravadas: rows.length + atualizadas + movidas, acumulos: acumuladas };
      });
      return c.json({ escala: await montarEscalaDoMes(dep.banco, id, mes, c.get('usuarioId'), unidadeId), ...gravadas }, 201);
    } catch (e) {
      if (e instanceof PreEscalaInvalida) return c.json({ erro: e.message, campos: { equipeDia1Id: e.message } }, 400);
      if (e instanceof Proibida) return c.json({ erro: e.message }, 403);
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      return respostaDoErroDoBanco(c, e);
    }
  });

  /** Quem pode ocupar a vaga (dia, faixa, guarnição e função) e quantos ficaram de fora e por quê. */
  r.get('/escalas/:id/mes/:mes/candidatos', async (c) => {
    const id = c.req.param('id');
    const doMes = await unidadeDoMes(c, dep.banco, id);
    if (doMes instanceof Response) return doMes;
    const unidadeId = doMes.unidadeId;
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const q = ConsultaDeCandidatos.safeParse(c.req.query());
    if (!q.success) {
      const campos: Record<string, string> = {};
      for (const p of q.error.issues) campos[p.path.join('.')] ??= p.message;
      return c.json({ erro: 'Confira os campos destacados.', campos }, 400);
    }
    const { data, inicio, fim, guarnicaoId, funcaoId } = q.data;
    if (data.slice(0, 7) !== mes) return c.json({ erro: 'A data precisa ser do mês da escala.', campos: { data: 'Use um dia de ' + mes + '.' } }, 400);
    const existe = (
      await dep.banco.query(
        `select 1 from servicos_da_escala($1, $4, $5::date) es join turno t on t.servico_id = es.servico_id
          where t.inicio = $2::time and t.fim = $3::time limit 1`,
        [id, inicio, fim, unidadeId, data],
      )
    ).rows.length;
    if (!existe) return c.json({ erro: 'Esta faixa não existe nesta escala.' }, 400);
    return c.json(await avaliarCandidatos(dep.banco, { escalaId: id, unidadeId, data, inicio, fim, guarnicaoId: guarnicaoId ?? null, funcaoId: funcaoId ?? null }, { usuarioId: c.get('usuarioId'), hoje: hojeRecife() }));
  });

  const daRodadaDaAlocacao = async (alocacaoId: string) =>
    (await dep.banco.query('select 1 from alocacao a join escala e on e.id = a.escala_id where a.id = $1 and e.distribuicao <> $2', [alocacaoId, 'pre_escala'])).rows.length > 0;

  /** Escalar um militar numa vaga; devolve a escala do mês para a tela trocar o que tem. */
  r.post('/escalas/:id/alocacoes', async (c) => {
    const id = c.req.param('id');
    const doMes = await unidadeDoMes(c, dep.banco, id);
    if (doMes instanceof Response) return doMes;
    const unidadeId = doMes.unidadeId;
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    if (await daRodada(id)) return c.json({ erro: MSG_RODADA }, 409);
    const corpo = await lerCorpo(c, NovaAlocacao);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    if (Boolean(d.guarnicaoId) !== Boolean(d.funcaoId)) {
      const campo = d.guarnicaoId ? 'funcaoId' : 'guarnicaoId';
      const texto = d.guarnicaoId ? 'Escolha a função da guarnição.' : 'Escolha a guarnição da função.';
      return c.json({ erro: texto, campos: { [campo]: texto } }, 400);
    }
    try {
      const { resolverChoque, justificativa, ...vaga } = d;
      // 6.163 (RN-139): depois de gravar, o aviso de quem é mais antigo que o adjunto de dia (não trava; vai na resposta dos dois caminhos)
      const avisoDoDia = async () => {
        const aviso = await avisoDoAdjunto(dep.banco, unidadeId, vaga.data, vaga.militarId, vaga.turnoId);
        return aviso ? { aviso } : {};
      };
      // os turnos que a mudança toca: o da vaga e, se tira o militar de outro serviço, o de lá
      const tocar = async (tx: Consulta): Promise<Tocado[]> => [{ escalaId: id, unidadeId, data: vaga.data, turnoId: vaga.turnoId }, ...(resolverChoque && 'alocacaoId' in resolverChoque ? await tocadoDaAlocacao(tx, resolverChoque.alocacaoId) : [])];
      if (resolverChoque) {
        // tirar de lá e escalar aqui (6.38): as duas coisas na mesma transação; uma recusa desfaz as duas
        const feito = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => comPassado(tx, c.get('usuarioId'), tocar, justificativa, () => escalarResolvendo(tx, id, vaga, resolverChoque, c.get('usuarioId'), hojeRecife(), unidadeId)));
        return c.json({ ...(await montarEscalaDoMes(dep.banco, id, feito.mes, c.get('usuarioId'), unidadeId)), desfazer: feito.desfazer, ...(await avisoDoDia()) }, 201);
      }
      const { mes, movida } = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => comPassado(tx, c.get('usuarioId'), tocar, justificativa, () => escalar(tx, id, vaga, unidadeId)));
      // o id da alocação criada ou movida (6.84): o histórico do lote desfaz por ele, e `movida` diz como (6.198)
      const criada = (await dep.banco.query<{ id: string }>('select id from alocacao where militar_id = $1 and data = $2::date and turno_id = $3', [vaga.militarId, vaga.data, vaga.turnoId])).rows[0];
      return c.json({ ...(await montarEscalaDoMes(dep.banco, id, mes, c.get('usuarioId'), unidadeId)), ...(criada ? { alocacaoId: criada.id } : {}), movida, ...(await avisoDoDia()) }, 201);
    } catch (e) {
      const p = respostaDoPassado(c, e);
      if (p) return p;
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      if (e instanceof Proibida) return c.json({ erro: e.message }, 403);
      return respostaDoErroDoBanco(c, e);
    }
  });

  /**
   * 6.106: lança um serviço marcado "Não usa escala nem guarnição", direto no dia (o painel da Grade; o expediente tirado volta por aqui). Como o expediente da pré-escala, o lançado sem escala não
   * entra na trava do passado, que é das escalas.
   */
  r.post('/unidades/:u/alocacoes-sem-escala', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    const corpo = await lerCorpo(c, NovaAlocacaoSemEscala);
    if (!corpo.ok) return corpo.resposta;
    try {
      const alocacaoId = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => escalarSemEscala(tx, corpo.dados, u));
      // 6.163.1 (RN-139): o aviso de quem é mais antigo que o adjunto de dia, como no lançamento com escala; o expediente que volta por esta rota não avisa
      const aviso = await avisoDoAdjunto(dep.banco, u, corpo.dados.data, corpo.dados.militarId, corpo.dados.turnoId);
      return c.json({ alocacaoId, ...(aviso ? { aviso } : {}) } satisfies AlocacaoSemEscalaCriada, 201);
    } catch (e) {
      if (e instanceof UsaEscala) return c.json({ erro: e.message }, 400);
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      return respostaDoErroDoBanco(c, e);
    }
  });

  /**
   * Dar função arrastando (6.76): de um a quatro movimentos (no mesmo turno; o trecho de quem emenda turnos, 6.97, tem turnos diferentes), numa transação só; o Desfazer manda os mesmos movimentos invertidos. 409 com a frase de posição
   * quando a escala mudou desde que a tela leu; a escala da rodada recusa como o trocar e o remover. Devolve a escala e o mês.
   */
  r.post('/alocacoes/movimentos', async (c) => {
    const corpo = await lerCorpo(c, Movimentos);
    if (!corpo.ok) return corpo.resposta;
    const { movimentos, justificativa } = corpo.dados;
    // o pedido pode ter turnos diferentes (o trecho que emenda, 6.97): o nível de cadastro e a rodada valem para CADA alocação, na unidade dela
    for (const { alocacaoId } of movimentos) {
      const unidadeId = await unidadeDoRegistro(dep.banco, 'alocacao', alocacaoId);
      // a que já não existe tem a mesma frase de quando a escala mudou
      if (!unidadeId) return c.json({ erro: MSG_ESCALA_MUDOU }, 409);
      const negado = await exigirPapel(c, unidadeId, CADASTRO);
      if (negado) return negado;
      if (await daRodadaDaAlocacao(alocacaoId)) return c.json({ erro: MSG_RODADA }, 409);
    }
    try {
      // cada movimento toca o turno da sua alocação (o mesmo turno, sem repetir)
      const tocar = async (t: Consulta): Promise<Tocado[]> => {
        const todos = (await Promise.all(movimentos.map((m) => tocadoDaAlocacao(t, m.alocacaoId)))).flat();
        return todos.filter((x, i) => todos.findIndex((y) => y.escalaId === x.escalaId && y.data === x.data && y.turnoId === x.turnoId) === i);
      };
      const { escalaId, mes } = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => comPassado(tx, c.get('usuarioId'), tocar, justificativa, () => moverNoTurno(tx, movimentos)));
      return c.json({ escalaId, mes });
    } catch (e) {
      const p = respostaDoPassado(c, e);
      if (p) return p;
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      return respostaDoErroDoBanco(c, e);
    }
  });

  /** "Desfazer" o movimento do turno para a vaga (6.40): a alocação volta ao turno sem guarnição; 409 se a escala mudou desde então. */
  r.post('/alocacoes/:id/voltar-ao-turno', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'alocacao', id);
    // a que já não existe tem a mesma frase de quando a escala mudou
    if (!unidadeId) return c.json({ erro: NAO_DA_PARA_DESFAZER }, 409);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const corpo = await lerCorpo(c, z.object({ guarnicaoId: Id, funcaoId: Id, justificativa: Justificativa }));
    if (!corpo.ok) return corpo.resposta;
    try {
      const { escalaId, mes } = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => comPassado(tx, c.get('usuarioId'), (t) => tocadoDaAlocacao(t, id), corpo.dados.justificativa, () => voltarAoTurno(tx, id, corpo.dados)));
      return c.json(await montarEscalaDoMes(dep.banco, escalaId, mes, c.get('usuarioId'), unidadeId));
    } catch (e) {
      const p = respostaDoPassado(c, e);
      if (p) return p;
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      return respostaDoErroDoBanco(c, e);
    }
  });

  /** "Desfazer" a resolução do choque: tira o serviço novo e devolve o de lá; 409 se a escala mudou desde então. */
  r.post('/resolucoes/desfazer', async (c) => {
    const corpo = await lerCorpo(c, DesfazerResolucao);
    if (!corpo.ok) return corpo.resposta;
    const unidadeId = await unidadeDoRegistro(dep.banco, 'alocacao', corpo.dados.alocacaoId);
    // a alocação que já não existe: a mesma frase de quando a escala mudou (ninguém precisa saber se foi apagada ou nunca existiu)
    if (!unidadeId) return c.json({ erro: NAO_DA_PARA_DESFAZER }, 409);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    // 6.98.4: a remoção que volta pode ser de outra unidade (a resolução tirou de uma unidade abaixo): quem desfaz precisa do nível de acesso nela também
    if (corpo.dados.remocaoId) {
      const daRemocao = await unidadeDoRegistro(dep.banco, 'remocao', corpo.dados.remocaoId);
      if (!daRemocao) return c.json({ erro: NAO_DA_PARA_DESFAZER }, 409);
      const semNivel = await exigirPapel(c, daRemocao, CADASTRO);
      if (semNivel) return semNivel;
    }
    try {
      const { escalaId, mes } = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => comPassado(tx, c.get('usuarioId'), async (t) => [...(await tocadoDaAlocacao(t, corpo.dados.alocacaoId)), ...(corpo.dados.remocaoId ? await tocadoDaRemocao(t, corpo.dados.remocaoId) : [])], corpo.dados.justificativa, () => desfazerResolucao(tx, corpo.dados)));
      return c.json(await montarEscalaDoMes(dep.banco, escalaId, mes, c.get('usuarioId'), unidadeId));
    } catch (e) {
      const p = respostaDoPassado(c, e);
      if (p) return p;
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      return respostaDoErroDoBanco(c, e);
    }
  });

  /** Remover tira o militar e guarda a remoção na mesma transação. */
  r.delete('/alocacoes/:id', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'alocacao', id);
    if (!unidadeId) return c.json({ erro: 'Alocação não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    if (await daRodadaDaAlocacao(id)) return c.json({ erro: MSG_RODADA }, 409);
    const justificativa = await justificativaDoCorpo(c);
    try {
      const { escalaId, mes, remocaoId } = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => comPassado(tx, c.get('usuarioId'), (t) => tocadoDaAlocacao(t, id), justificativa, () => remover(tx, id, c.get('usuarioId'))));
      // a escala do mês e o id da remoção: o aviso da tela usa o id para o "Desfazer"
      // o expediente lançado pela pré-escala não é de nenhuma escala (6.40): só o id da remoção
      if (escalaId === null) return c.json({ escalaId: null, remocaoId });
      return c.json({ ...(await montarEscalaDoMes(dep.banco, escalaId, mes, c.get('usuarioId'), unidadeId)), remocaoId });
    } catch (e) {
      const p = respostaDoPassado(c, e);
      if (p) return p;
      throw e;
    }
  });

  /** O mapa do lote da Grade (6.84): o estado de cada célula (militar e dia) para o turno escolhido. Quem escala lê. */
  r.get('/escalas/:id/mes/:mes/lote', async (c) => {
    const id = c.req.param('id');
    const doMes = await unidadeDoMes(c, dep.banco, id);
    if (doMes instanceof Response) return doMes;
    const unidadeId = doMes.unidadeId;
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    if (await daRodada(id)) return c.json({ erro: MSG_RODADA }, 409);
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const q = z.object({ turnoId: Id, guarnicaoId: Id.optional(), funcaoId: Id.optional() }).safeParse(c.req.query());
    if (!q.success) return c.json({ erro: 'Escolha o turno.', campos: { turnoId: 'Escolha o turno.' } }, 400);
    const { turnoId, guarnicaoId, funcaoId } = q.data;
    // a vaga (6.187) é o par guarnição e função: os dois ou nenhum
    if (Boolean(guarnicaoId) !== Boolean(funcaoId)) return c.json({ erro: 'Escolha a vaga: a guarnição e a função.' }, 400);
    const vaga = guarnicaoId && funcaoId ? { guarnicaoId, funcaoId } : undefined;
    const mapa = await mapaDoLote(dep.banco, id, mes, turnoId, unidadeId, { vaga, usuarioId: c.get('usuarioId') });
    if (!mapa) return c.json({ erro: vaga ? 'Esta vaga não faz parte deste turno neste mês.' : 'Este turno não faz parte desta escala.' }, 404);
    return c.json(mapa);
  });

  /** "Desfazer" uma escalada do lote (6.84): apaga a alocação sem a marca de remoção; 409 se a vaga mudou, se há acúmulo ou se a origem não é manual. */
  r.post('/alocacoes/:id/desfazer-escalada', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'alocacao', id);
    if (!unidadeId) return c.json({ erro: 'Alocação não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    if (await daRodadaDaAlocacao(id)) return c.json({ erro: MSG_RODADA }, 409);
    const corpo = await lerCorpo(c, DesfazerEscalada);
    if (!corpo.ok) return corpo.resposta;
    try {
      const { escalaId, mes } = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => comPassado(tx, c.get('usuarioId'), (t) => tocadoDaAlocacao(t, id), corpo.dados.justificativa, () => desfazerEscalada(tx, id, corpo.dados)));
      return c.json({ escalaId, mes });
    } catch (e) {
      const p = respostaDoPassado(c, e);
      if (p) return p;
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      return respostaDoErroDoBanco(c, e);
    }
  });

  /** "Desfazer" a remoção: devolve o militar à mesma vaga e tira a marca de removido; 409 se a escala mudou desde então. */
  r.post('/remocoes/:id/desfazer', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'remocao', id);
    if (!unidadeId) return c.json({ erro: 'Remoção não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const justificativa = await justificativaDoCorpo(c);
    try {
      const { escalaId, mes, alocacaoId } = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => comPassado(tx, c.get('usuarioId'), (t) => tocadoDaRemocao(t, id), justificativa, () => devolverRemocao(tx, id)));
      // a alocação volta com outro id: o lote da Grade guarda o novo para desfazer a escalada que veio antes da remoção (6.146)
      if (escalaId === null) return c.json({ escalaId: null, alocacaoId });
      return c.json({ ...(await montarEscalaDoMes(dep.banco, escalaId, mes, c.get('usuarioId'), unidadeId)), alocacaoId });
    } catch (e) {
      const p = respostaDoPassado(c, e);
      if (p) return p;
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      return respostaDoErroDoBanco(c, e);
    }
  });

  r.delete('/remocoes/:id', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'remocao', id);
    if (!unidadeId) return c.json({ erro: 'Remoção não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const justificativa = await justificativaDoCorpo(c);
    try {
      // "Permitir de novo" no passado: a remoção é lida antes de sumir, para o registro dizer quem voltou a poder ser escalado
      let permitida: RemocaoParaORegistro | null = null;
      const { escalaId, mes } = await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
        comPassado(
          tx, c.get('usuarioId'),
          async (t) => {
            permitida = await lerRemocaoParaORegistro(t, id);
            return tocadoDaRemocao(t, id);
          },
          justificativa, () => desfazerRemocao(tx, id), undefined,
          async (t, registro) => { if (permitida) await registrarPermissao(t, c.get('usuarioId'), registro.justificativa, permitida); },
        ),
      );
      if (escalaId === null) return c.json({ escalaId: null });
      return c.json(await montarEscalaDoMes(dep.banco, escalaId, mes, c.get('usuarioId'), unidadeId));
    } catch (e) {
      const p = respostaDoPassado(c, e);
      if (p) return p;
      throw e;
    }
  });

  /** Quem pode ocupar a vaga de uma alocação (livres) e quem já está escalado no mesmo dia (para trocar de lugar). */
  r.get('/alocacoes/:id/trocas', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'alocacao', id);
    if (!unidadeId) return c.json({ erro: 'Alocação não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const opcoes = await opcoesDeTroca(dep.banco, id, { usuarioId: c.get('usuarioId'), hoje: hojeRecife() });
    if (!opcoes) return c.json({ erro: 'Alocação não encontrada.' }, 404);
    return c.json(opcoes);
  });

  /** Troca a alocação: por um militar livre ou de lugar com quem já está escalado (entre dois ordinários, é uma permuta). */
  r.post('/alocacoes/:id/trocar', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'alocacao', id);
    if (!unidadeId) return c.json({ erro: 'Alocação não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    if (await daRodadaDaAlocacao(id)) return c.json({ erro: MSG_RODADA }, 409);
    const corpo = await lerCorpo(c, Troca);
    if (!corpo.ok) return corpo.resposta;
    try {
      const troca = corpo.dados;
      // a troca toca a alocação, e o turno escolhido (o militar livre entra nele), a alocação com quem ela troca de lugar ou a de quem acumula a vaga
      const tocar = async (t: Consulta): Promise<Tocado[]> => {
        const a = await tocadoDaAlocacao(t, id);
        if ('comAlocacaoId' in troca) return [...a, ...(await tocadoDaAlocacao(t, troca.comAlocacaoId))];
        // 6.174.1: quem acumula a vaga fica no turno dele (a faixa é a mesma): é a alocação dele que muda
        if ('acumularEm' in troca) return [...a, ...(await tocadoDaAlocacao(t, troca.acumularEm))];
        // mudar de função fica no mesmo turno: só a própria alocação é tocada
        if ('paraVaga' in troca) return a;
        const daVaga = [...a, ...a.map((x) => ({ ...x, turnoId: troca.turnoId }))];
        // 6.174.1: tirar o escolhido do serviço de lá toca o turno de lá
        return troca.resolverChoque && 'alocacaoId' in troca.resolverChoque ? [...daVaga, ...(await tocadoDaAlocacao(t, troca.resolverChoque.alocacaoId))] : daVaga;
      };
      const escalas = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => comPassado(tx, c.get('usuarioId'), tocar, troca.justificativa, () => trocar(tx, id, troca, c.get('usuarioId'), hojeRecife())));
      return c.json({ escalas });
    } catch (e) {
      const p = respostaDoPassado(c, e);
      if (p) return p;
      if (e instanceof NaoEncontrada) return c.json({ erro: 'Alocação não encontrada.' }, 404);
      // 6.174.1: tirar o escolhido de lá sem poder lá (outra unidade, ou a de cima) é a `Proibida` do `escalarResolvendo`: `respostaDoPassado` acima já a responde com 403 e a frase
      // na troca, a recusa diz também qual militar impede (`militarId`): a Grade marca a linha dele no diálogo
      if (e instanceof Recusa) return c.json({ erro: e.message, ...(e.militarId ? { militarId: e.militarId } : {}) }, 409);
      return respostaDoErroDoBanco(c, e);
    }
  });

  /** O militar de uma alocação acumula mais uma vaga da mesma faixa; devolve a escala do mês. */
  r.post('/alocacoes/:id/acumulos', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'alocacao', id);
    if (!unidadeId) return c.json({ erro: 'Alocação não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    if (await daRodadaDaAlocacao(id)) return c.json({ erro: MSG_RODADA }, 409);
    const corpo = await lerCorpo(c, NovoAcumulo);
    if (!corpo.ok) return corpo.resposta;
    try {
      const { escalaId, mes } = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => comPassado(tx, c.get('usuarioId'), (t) => tocadoDaAlocacao(t, id), corpo.dados.justificativa, () => acumular(tx, id, corpo.dados)));
      return c.json(await montarEscalaDoMes(dep.banco, escalaId, mes, c.get('usuarioId'), unidadeId), 201);
    } catch (e) {
      const p = respostaDoPassado(c, e);
      if (p) return p;
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      return respostaDoErroDoBanco(c, e);
    }
  });

  /** Tira só a vaga acumulada (o militar continua na vaga original; não há remoção). */
  r.delete('/acumulos/:id', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'acumulo', id);
    if (!unidadeId) return c.json({ erro: 'Acúmulo não encontrado.' }, 404);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const justificativa = await justificativaDoCorpo(c);
    try {
      const { escalaId, mes } = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => comPassado(tx, c.get('usuarioId'), (t) => tocadoDoAcumulo(t, id), justificativa, () => tirarAcumulo(tx, id)));
      return c.json(await montarEscalaDoMes(dep.banco, escalaId, mes, c.get('usuarioId'), unidadeId));
    } catch (e) {
      const p = respostaDoPassado(c, e);
      if (p) return p;
      throw e;
    }
  });

  /** A ordem de escalação em vigor no mês, com as vagas da escala e a vez de cada uma. */
  r.get('/escalas/:id/ordem/:mes', async (c) => {
    const id = c.req.param('id');
    const doMes = await unidadeDoMes(c, dep.banco, id);
    if (doMes instanceof Response) return doMes;
    const unidadeId = doMes.unidadeId;
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    return c.json(await ordemDoMes(dep.banco, id, mes, unidadeId));
  });

  /** Grava a ordem a partir do mês (substitui a do mesmo mês); a vez de cada vaga é a posição na lista. */
  r.put('/escalas/:id/ordem/:mes', async (c) => {
    const id = c.req.param('id');
    // 6.98.4: a ordem é configuração da escala (por vigência), e não dado do mês: só a dona grava; a unidade de baixo lê a da dona
    const unidadeId = await unidadeDoRegistro(dep.banco, 'escala', id);
    if (!unidadeId) return c.json({ erro: 'Escala não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const corpo = await lerCorpo(c, OrdemDeEscalacaoEntrada);
    if (!corpo.ok) return corpo.resposta;
    const passado = mesPassado(c, mes);
    if (passado) return passado;
    const existentes = new Set((await ordemDoMes(dep.banco, id, mes, unidadeId)).vagas.map((v) => `${v.guarnicaoId}|${v.funcaoId}|${v.vaga}`));
    const campos: Record<string, string> = {};
    corpo.dados.itens.forEach((it, i) => {
      if (!existentes.has(`${it.guarnicaoId}|${it.funcaoId}|${it.vaga}`)) campos[`itens.${i}`] = `Esta vaga não existe nesta escala em ${mesPorExtenso(mes)}.`;
    });
    if (Object.keys(campos).length) return c.json({ erro: 'Confira os campos destacados.', campos }, 400);
    try {
      await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await gravarOrdem(tx, id, mes, corpo.dados.itens);
        // 6.98.7: quem adaptou esta escala é avisado
        await registrarMudanca(tx, 'escala', id, `a ordem de ${mesPorExtenso(mes)}`, c.get('usuarioId'));
      });
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
    return c.json(await ordemDoMes(dep.banco, id, mes, unidadeId));
  });

  return r;
}
