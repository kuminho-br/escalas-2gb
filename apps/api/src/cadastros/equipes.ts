// O cadastro das equipes (6.64): as padrão são da corporação e as unidades as herdam, como os feriados (a unidade vê as da corporação, as das unidades acima e as suas).
// O gestor cria (do tipo ADM ou Pronto), renomeia e exclui as da própria unidade; as herdadas, só quem as criou. As quatro primeiras do Pronto e a Externa são as padrão, criadas pela migração.
// A equipe do Pronto herdada a unidade desliga só para si (6.98.1): `equipe_desligada` vale para ela e para as de baixo, a partir de um mês.
import { EdicaoDeEquipe, MudancaDeLigamentoDaEquipe, mesParaData, mesPorExtenso, NovaAncora, NovaEquipe, NOME_DO_PAPEL, NovoServicoDoPapel, type AncoraDoCiclo, type Equipe, type ResultadoDaExclusaoDeEquipe } from 'contratos';
import { CICLO_MAX, conferirEquipeEJornada, normalizar } from 'dominio';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirAdministradorRaiz, exigirPapel, exigirSessao, GESTAO, papeisVigentes, podeNoAssunto, temPapel, unidadeDoRegistro, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { ancoraQueVale } from '../escala/ancora-do-ciclo.ts';
import { equipesDoCiclo } from '../escala/pre-escala.ts';
import { naArvore } from './heranca.ts';
import { rotuloDaLotacao } from './rotulo-da-lotacao.ts';
import { outroPapelDoServico, papeisDaUnidade, servicosDosPapeis } from './servico-do-papel.ts';
import { exigirSemTrava } from '../travas/travas.ts';

type Ctx = Context<AmbienteApi>;
export const MSG_NOME_REPETIDO = 'Já existe uma equipe com esse nome.';
export const MSG_SEM_EQUIPE_NA_POSICAO = 'Não há equipe nesta posição do ciclo.';
export const MSG_USADA_E_DESATIVADA = 'A equipe já foi usada; ela foi desativada em vez de apagada.';
const MSG_PADRAO = 'As equipes padrão da corporação não se excluem: só se renomeiam.';
export const MSG_SEM_POSICAO = 'Já há 8 equipes no ciclo do Pronto.';
const MSG_SERVICO_DO_PAPEL_FORA = 'Escolha um serviço ordinário e ativo desta unidade ou de uma acima dela.';
const MSG_RODIZIO_SEM_TURNOS = 'O serviço do rodízio precisa ter os turnos A e B.';
const MSG_ADMINISTRATIVO_INVALIDO = 'O Serviço Administrativo precisa ser um serviço sem escala e com o turno A.';
const MSG_RAIZ_SEM_PAPEL = 'A corporação precisa dizer qual é o serviço deste papel.';
const MSG_PADRAO_ATIVA = 'As equipes padrão da corporação não se desativam: só se renomeiam.';

const SELECT = `select e.id, e.nome, e.tipo, e.posicao_ciclo as "posicaoCiclo", e.ativa, e.unidade_id as "unidadeId", un.sigla as "unidadeSigla", un.mae_id is null as "daCorporacao", e.unidade_id <> alvo.id as herdada,
                       un.mae_id is null and (e.tipo <> 'adm' or not exists (select 1 from equipe o where o.unidade_id = e.unidade_id and o.tipo = 'adm' and o.ativa and o.id <> e.id)) as padrao,
                       (select to_char(d.desde, 'YYYY-MM') from equipe_desligada d where d.equipe_id = e.id and d.unidade_id = alvo.id and d.ate is null) as "desligadaDesde",
                       (select jsonb_build_object('unidadeSigla', du.sigla, 'desde', to_char(d.desde, 'YYYY-MM')) from equipe_desligada d join unidade du on du.id = d.unidade_id
                         where d.equipe_id = e.id and d.ate is null and du.id <> alvo.id and du.caminho @> alvo.caminho order by nlevel(du.caminho) limit 1) as "desligadaDeCima"
                  from equipe e join unidade un on un.id = e.unidade_id join unidade alvo on alvo.id = $1`;
/** Pronto pela posição, depois ADM por nome, depois a Externa. */
const ORDEM = `order by case e.tipo when 'pronto' then 0 when 'adm' then 1 else 2 end, e.posicao_ciclo, lower(e.nome)`;

/** As equipes que a unidade vê (as da corporação, as das unidades acima e as suas), ativas e desativadas, na ordem da tela. `herdada`: não é da unidade pedida. */
export async function equipesVisiveis(c: Consulta, unidadeId: string): Promise<Equipe[]> {
  return (await c.query<Equipe>(`${SELECT} where un.caminho @> alvo.caminho ${ORDEM}`, [unidadeId])).rows;
}

/**
 * A recusa de pôr esta equipe no rastreio (a ficha, a edição do período, o lote): a equipe precisa ser da unidade da lotação ou de uma acima, estar ativa e combinar com a jornada
 * (`conferirEquipeEJornada`). `null` quando pode.
 */
export async function recusaDaEquipeNoRastreio(c: Consulta, equipeId: string, unidadeId: string, jornada: 'pronto' | 'adm', desde: string): Promise<string | null> {
  const e = (
    await c.query<{ tipo: 'pronto' | 'adm' | 'externa'; ativa: boolean }>(
      'select e.tipo, e.ativa from equipe e join unidade un on un.id = e.unidade_id join unidade alvo on alvo.id = $2 where e.id = $1 and un.caminho @> alvo.caminho',
      [equipeId, unidadeId],
    )
  ).rows[0];
  if (!e) return 'Escolha uma equipe da unidade da lotação.';
  if (!e.ativa) return 'Esta equipe está desativada.';
  // desligada pela unidade da lotação (ou por uma acima) no dia em que o período começa: a equipe herdada sai do ciclo dela (6.98.1)
  const desligada = (
    await c.query(
      `select 1 from equipe_desligada d join unidade du on du.id = d.unidade_id join unidade alvo on alvo.id = $2
        where d.equipe_id = $1 and du.caminho @> alvo.caminho and d.desde <= $3::date and (d.ate is null or d.ate > $3::date)`,
      [equipeId, unidadeId, desde],
    )
  ).rows.length > 0;
  if (desligada) return 'Esta equipe está desligada nesta unidade.';
  return conferirEquipeEJornada(e.tipo, jornada);
}

async function equipeVista(c: Consulta, unidadeId: string, id: string): Promise<Equipe> {
  return (await c.query<Equipe>(`${SELECT} where e.id = $2`, [unidadeId, id])).rows[0]!;
}

/**
 * A menor posição do ciclo (de 1 a 8) que nenhuma equipe do Pronto ocupa na linha da unidade (as de cima, as dela e as de baixo), sem contar as que a unidade (ou uma acima) já desligou
 * neste mês: o desligamento marcado para depois ainda deixa a equipe na posição. `null` sem posição livre. `exceto`: uma equipe que não conta (a que vai ser religada).
 */
async function posicoesOcupadas(c: Consulta, unidadeId: string, exceto?: string): Promise<Set<number>> {
  const { rows } = await c.query<{ posicao: number }>(
    `select e.posicao_ciclo as posicao from equipe e join unidade un on un.id = e.unidade_id join unidade alvo on alvo.id = $1
      where e.tipo = 'pronto' and (un.caminho @> alvo.caminho or un.caminho <@ alvo.caminho) and e.id is distinct from $3::uuid
        and not exists (select 1 from equipe_desligada d join unidade du on du.id = d.unidade_id
                         where d.equipe_id = e.id and d.ate is null and du.caminho @> alvo.caminho and d.desde <= $2::date)`,
    [unidadeId, mesParaData(hojeRecife().slice(0, 7)), exceto ?? null],
  );
  return new Set(rows.map((r) => r.posicao));
}
async function proximaPosicaoLivre(c: Consulta, unidadeId: string): Promise<number | null> {
  const ocupadas = await posicoesOcupadas(c, unidadeId);
  for (let p = 1; p <= CICLO_MAX; p++) if (!ocupadas.has(p)) return p;
  return null;
}

/** O nome (sem diferenciar maiúsculas nem acentos) já existe entre as equipes que a unidade vê ou nas de baixo dela (para não criar um nome que já exista lá embaixo)? */
async function nomeJaExiste(c: Consulta, unidadeId: string, nome: string, exceto?: string): Promise<boolean> {
  const { rows } = await c.query<{ id: string; nome: string }>(
    `select e.id, e.nome from equipe e join unidade un on un.id = e.unidade_id join unidade alvo on alvo.id = $1 where un.caminho @> alvo.caminho or un.caminho <@ alvo.caminho`,
    [unidadeId],
  );
  const chave = normalizar(nome);
  return rows.some((r) => r.id !== exceto && normalizar(r.nome) === chave);
}

/** A âncora do ciclo como a tela das equipes a mostra, no mês atual (6.111). */
async function ancoraDaUnidade(c: Consulta, unidadeId: string): Promise<AncoraDoCiclo> {
  const hoje = hojeRecife();
  const mes = hoje.slice(0, 7);
  const propria = (
    await c.query<{ posicao: number; data: string }>("select posicao, to_char(data, 'YYYY-MM-DD') as data from ancora_do_ciclo where unidade_id = $1 order by ordem desc limit 1", [unidadeId])
  ).rows[0] ?? null;
  const { equipes } = await equipesDoCiclo(c, unidadeId, mes);
  const a = await ancoraQueVale(c, unidadeId, mes);
  const vale =
    a && 'posicao' in a
      ? { posicao: a.posicao, data: a.data, unidadeId: a.deUnidade, unidade: (await rotuloDaLotacao(c, [a.deUnidade], hoje)).get(a.deUnidade) ?? '', equipe: equipes.find((e) => e.ordem === a.posicao)?.nome ?? '' }
      : null;
  return { propria, vale, cicloDiferente: !!a && 'cicloDiferente' in a, equipes: equipes.map((e) => ({ posicao: e.ordem, nome: e.nome })) };
}

export function rotasEquipes(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/unidades/:u/equipes', '/unidades/:u/equipes/*', '/unidades/:u/ancora-do-ciclo', '/unidades/:u/servicos-dos-papeis', '/equipes/*']) r.use(caminho, sessao);

  /** A equipe e a unidade que a criou, para conferir quem pode mexer: 404 se não existe, 403 com a frase fixa se a equipe é de outra unidade. */
  async function daEquipe(c: Ctx, id: string): Promise<{ resposta: Response } | { unidadeId: string }> {
    const unidadeId = await unidadeDoRegistro(dep.banco, 'equipe', id);
    if (!unidadeId) return { resposta: c.json({ erro: 'Equipe não encontrada.' }, 404) };
    const hoje = hojeRecife();
    if (!(await temPapel(dep.banco, c.get('usuarioId'), unidadeId, GESTAO, hoje))) {
      const sigla = (await dep.banco.query<{ sigla: string }>('select sigla from unidade where id = $1', [unidadeId])).rows[0]!.sigla;
      const algum = (await papeisVigentes(dep.banco, c.get('usuarioId'), hoje)).length > 0;
      return { resposta: c.json({ erro: algum ? `Esta equipe é de ${sigla}; só quem a criou pode mudar.` : 'Esta tela é dos auxiliares administrativos e gestores.' }, 403) };
    }
    return { unidadeId };
  }

  /** null se pode ler as equipes da unidade: a soma (6.93.1), quem cuida do Pecúlio ou das Escalas dela também lê (a ficha e o lote escolhem a equipe da lotação). */
  async function exigirLeituraDasEquipes(c: Ctx, u: string): Promise<Response | null> {
    const negado = await exigirPapel(c, u, CADASTRO);
    if (!negado) return null;
    const hoje = hojeRecife();
    const pode = (await podeNoAssunto(dep.banco, c.get('usuarioId'), 'peculio', { unidadeId: u }, hoje)) || (await podeNoAssunto(dep.banco, c.get('usuarioId'), 'escalas', { unidadeId: u }, hoje));
    return pode ? null : negado;
  }

  r.get('/unidades/:u/equipes', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirLeituraDasEquipes(c, u);
    if (negado) return negado;
    return c.json(await equipesVisiveis(dep.banco, u));
  });

  /**
   * 6.300: o serviço que cumpre cada papel na unidade (o rodízio das equipes do Pronto, o Serviço Administrativo e o Serviço Operacional do Adm), com quem o define. Quem lê as equipes lê.
   */
  r.get('/unidades/:u/servicos-dos-papeis', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirLeituraDasEquipes(c, u);
    if (negado) return negado;
    return c.json(await papeisDaUnidade(dep.banco, u));
  });

  /**
   * 6.300: troca o serviço de um papel na unidade (nulo: a unidade volta a herdar o de cima). Desde a 6.310 os três se trocam (rodízio, Administrativo e Operacional); a troca não move as alocações já gravadas: a pré-escala e o rodízio usam o novo a partir da próxima geração. Só o administrador, como as outras configurações que só a corporação define, e nunca sob a trava de equipes de
   * uma unidade de cima. O serviço é um ordinário ativo que a unidade enxerga; a corporação (a raiz) sempre tem o seu.
   */
  r.put('/unidades/:u/servicos-dos-papeis', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirAdministradorRaiz(c, 'Só o administrador do sistema troca o serviço de um papel.');
    if (negado) return negado;
    const travado = await exigirSemTrava(c, u, 'equipes');
    if (travado) return travado;
    const corpo = await lerCorpo(c, NovoServicoDoPapel);
    if (!corpo.ok) return corpo.resposta;
    const { papel, servicoId } = corpo.dados;
    if (servicoId === null) {
      const raiz = (await dep.banco.query<{ mae_id: string | null }>('select mae_id from unidade where id = $1', [u])).rows[0];
      if (!raiz) return c.json({ erro: 'Unidade não encontrada.' }, 404);
      if (raiz.mae_id === null) return c.json({ erro: MSG_RAIZ_SEM_PAPEL, campos: { servicoId: MSG_RAIZ_SEM_PAPEL } }, 400);
      // voltar ao de cima: o serviço que a unidade passa a herdar também não pode ser outro papel dela
      const herdado = (await servicosDosPapeis(dep.banco, raiz.mae_id))[papel];
      const jaEOutro = herdado ? await outroPapelDoServico(dep.banco, u, papel, herdado) : null;
      if (jaEOutro) {
        const msg = `O serviço de cima, que a unidade herdaria, já é o ${NOME_DO_PAPEL[jaEOutro]} desta unidade.`;
        return c.json({ erro: msg, campos: { servicoId: msg } }, 400);
      }
      await comUsuario(dep.banco, c.get('usuarioId'), (tx) => tx.query('delete from servico_do_papel where unidade_id = $1 and papel = $2', [u, papel]));
      return c.json(await papeisDaUnidade(dep.banco, u));
    }
    const doServico = (await dep.banco.query<{ tipo: string; ativo: boolean }>('select tipo, ativo from servico where id = $1', [servicoId])).rows[0];
    if (!doServico || !(await naArvore(dep.banco, 'servico', u, [servicoId])).size || doServico.tipo !== 'ordinario' || !doServico.ativo) {
      return c.json({ erro: MSG_SERVICO_DO_PAPEL_FORA, campos: { servicoId: MSG_SERVICO_DO_PAPEL_FORA } }, 400);
    }
    // a pré-escala lança o expediente sem escala e pelo turno A: um serviço assim não serviria
    if (papel === 'administrativo') {
      const serve = (await dep.banco.query<{ sem_escala: boolean; turno_a: boolean }>("select s.sem_escala, exists (select 1 from turno t where t.servico_id = s.id and t.letra = 'A') as turno_a from servico s where s.id = $1", [servicoId])).rows[0]!;
      if (!serve.sem_escala || !serve.turno_a) return c.json({ erro: MSG_ADMINISTRATIVO_INVALIDO, campos: { servicoId: MSG_ADMINISTRATIVO_INVALIDO } }, 400);
    }
    // a pré-escala lança as equipes do Pronto nos turnos A e B: o serviço do rodízio precisa dos dois
    if (papel === 'rodizio') {
      const letras = (await dep.banco.query<{ letra: string }>("select letra from turno where servico_id = $1 and letra in ('A', 'B')", [servicoId])).rows.length;
      if (letras < 2) return c.json({ erro: MSG_RODIZIO_SEM_TURNOS, campos: { servicoId: MSG_RODIZIO_SEM_TURNOS } }, 400);
    }
    // o mesmo serviço não cumpre dois papéis (o da unidade, o das de cima, as adaptações e o das de baixo)
    const jaE = await outroPapelDoServico(dep.banco, u, papel, servicoId);
    if (jaE) {
      const msg = `Este serviço já é o ${NOME_DO_PAPEL[jaE]} desta unidade.`;
      return c.json({ erro: msg, campos: { servicoId: msg } }, 400);
    }
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
      tx.query('insert into servico_do_papel (unidade_id, papel, servico_id) values ($1, $2, $3) on conflict (unidade_id, papel) do update set servico_id = excluded.servico_id', [u, papel, servicoId]),
    );
    return c.json(await papeisDaUnidade(dep.banco, u));
  });

  /** A âncora do ciclo (6.111): quem lê as equipes lê; só o gestor marca, e não sob a trava de equipes de uma unidade de cima. */
  r.get('/unidades/:u/ancora-do-ciclo', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirLeituraDasEquipes(c, u);
    if (negado) return negado;
    return c.json(await ancoraDaUnidade(dep.banco, u));
  });

  r.put('/unidades/:u/ancora-do-ciclo', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, u, 'equipes');
    if (travado) return travado;
    const corpo = await lerCorpo(c, NovaAncora);
    if (!corpo.ok) return corpo.resposta;
    const { posicao, data } = corpo.dados;
    const { equipes } = await equipesDoCiclo(dep.banco, u, data.slice(0, 7));
    if (!equipes.some((e) => e.ordem === posicao)) return c.json({ erro: MSG_SEM_EQUIPE_NA_POSICAO, campos: { posicao: MSG_SEM_EQUIPE_NA_POSICAO } }, 400);
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) => tx.query('insert into ancora_do_ciclo (unidade_id, posicao, data, definida_por) values ($1, $2, $3::date, $4)', [u, posicao, data, c.get('usuarioId')]));
    return c.json(await ancoraDaUnidade(dep.banco, u));
  });

  r.post('/unidades/:u/equipes', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, u, 'equipes');
    if (travado) return travado;
    const corpo = await lerCorpo(c, NovaEquipe);
    if (!corpo.ok) return corpo.resposta;
    if (await nomeJaExiste(dep.banco, u, corpo.dados.nome)) return c.json({ erro: MSG_NOME_REPETIDO, campos: { nome: MSG_NOME_REPETIDO } }, 409);
    try {
      const resposta = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        // a do Pronto vai para a próxima posição livre do ciclo; sem posição livre, nada se grava
        const posicao = corpo.dados.tipo === 'pronto' ? await proximaPosicaoLivre(tx, u) : null;
        if (corpo.dados.tipo === 'pronto' && posicao === null) return null;
        const id = (await tx.query<{ id: string }>('insert into equipe (unidade_id, nome, tipo, posicao_ciclo) values ($1, $2, $3, $4) returning id', [u, corpo.dados.nome, corpo.dados.tipo, posicao])).rows[0]!.id;
        return equipeVista(tx, u, id);
      });
      return resposta ? c.json(resposta, 201) : c.json({ erro: MSG_SEM_POSICAO }, 409);
    } catch (e) {
      return respostaDoErroDoBanco(c, e, { '23505': MSG_NOME_REPETIDO });
    }
  });

  /**
   * Desligar e religar a equipe do Pronto herdada, só para a unidade (6.98.1): o gestor da unidade, a partir de um mês que não passou (como os parâmetros). `aPartirDe` é o mês; o
   * desligamento vale desde o dia 1 dele. Religar fecha o desligamento aberto no dia 1 de `aPartirDe` (se esse mês não é depois do começo dele, o desligamento é desfeito).
   */
  async function mudarLigamento(c: Ctx, ligar: boolean) {
    const u = c.req.param('u')!;
    const negado = await exigirPapel(c, u, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, u, 'equipes');
    if (travado) return travado;
    const corpo = await lerCorpo(c, MudancaDeLigamentoDaEquipe);
    if (!corpo.ok) return corpo.resposta;
    const atual = hojeRecife().slice(0, 7);
    const id = c.req.param('equipeId')!;
    const e = (await equipesVisiveis(dep.banco, u)).find((x) => x.id === id);
    if (!e) return c.json({ erro: 'Equipe não encontrada.' }, 404);
    if (e.tipo !== 'pronto') return c.json({ erro: 'Só a equipe do Pronto se desliga.' }, 400);
    if (!e.herdada) return c.json({ erro: 'Esta equipe é desta unidade: desative-a em vez de desligar.' }, 400);
    if (corpo.dados.aPartirDe < atual) return c.json({ erro: `Só dá para mudar a partir de ${mesPorExtenso(atual)}.` }, 409);
    const dia1 = mesParaData(corpo.dados.aPartirDe);
    try {
      const resposta = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        const aberta = (await tx.query<{ id: string; desde: string }>("select id, to_char(desde, 'YYYY-MM-DD') as desde from equipe_desligada where equipe_id = $1 and unidade_id = $2 and ate is null", [id, u])).rows[0];
        if (ligar) {
          if (!aberta) return 'Esta equipe não está desligada nesta unidade.';
          // outra equipe ligada pode ter ficado com a posição dela: religar poria duas na mesma posição do ciclo
          if (e.posicaoCiclo !== null && (await posicoesOcupadas(tx, u, id)).has(e.posicaoCiclo)) return `Outra equipe já ocupa a posição ${e.posicaoCiclo} do ciclo.`;
          if (dia1 <= aberta.desde) await tx.query('delete from equipe_desligada where id = $1', [aberta.id]);
          else await tx.query('update equipe_desligada set ate = $2 where id = $1', [aberta.id, dia1]);
        } else {
          if (aberta) return 'Esta equipe já está desligada nesta unidade.';
          await tx.query('insert into equipe_desligada (equipe_id, unidade_id, desde) values ($1, $2, $3)', [id, u, dia1]);
        }
        return equipeVista(tx, u, id);
      });
      return typeof resposta === 'string' ? c.json({ erro: resposta }, 409) : c.json(resposta);
    } catch (falha) {
      // duas pessoas desligando ao mesmo tempo: o índice único do desligamento aberto barra a segunda (23505), e isso é "já está desligada", e não um erro do servidor
      return respostaDoErroDoBanco(c, falha, ligar ? {} : { '23505': 'Esta equipe já está desligada nesta unidade.' });
    }
  }
  r.post('/unidades/:u/equipes/:equipeId/desligar', (c) => mudarLigamento(c, false));
  r.post('/unidades/:u/equipes/:equipeId/religar', (c) => mudarLigamento(c, true));

  /** A equipe é uma das padrão da corporação? A regra é uma só, a coluna `padrao` do SELECT: o Pronto e a Externa sempre; a ADM enquanto for a única ativa da corporação. */
  async function ehPadrao(unidadeId: string, id: string): Promise<boolean> {
    return (await equipeVista(dep.banco, unidadeId, id)).padrao;
  }

  r.patch('/equipes/:id', async (c) => {
    const id = c.req.param('id');
    const acesso = await daEquipe(c, id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'equipes');
    if (travado) return travado;
    const corpo = await lerCorpo(c, EdicaoDeEquipe);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    if (d.ativa === false && (await ehPadrao(acesso.unidadeId, id))) return c.json({ erro: MSG_PADRAO_ATIVA }, 409);
    if (d.nome !== undefined && (await nomeJaExiste(dep.banco, acesso.unidadeId, d.nome, id))) return c.json({ erro: MSG_NOME_REPETIDO, campos: { nome: MSG_NOME_REPETIDO } }, 409);
    try {
      const e = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await tx.query('update equipe set nome = coalesce($2::text, nome), ativa = coalesce($3::boolean, ativa) where id = $1', [id, d.nome ?? null, d.ativa ?? null]);
        return equipeVista(tx, acesso.unidadeId, id);
      });
      return c.json(e);
    } catch (e) {
      return respostaDoErroDoBanco(c, e, { '23505': MSG_NOME_REPETIDO });
    }
  });

  r.delete('/equipes/:id', async (c) => {
    const id = c.req.param('id');
    const acesso = await daEquipe(c, id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'equipes');
    if (travado) return travado;
    // as padrão da corporação não se excluem: o Pronto e a Externa nunca, e a ADM enquanto for a única da corporação
    if (await ehPadrao(acesso.unidadeId, id)) return c.json({ erro: MSG_PADRAO }, 409);
    const resultado = await comUsuario(dep.banco, c.get('usuarioId'), async (tx): Promise<ResultadoDaExclusaoDeEquipe> => {
      // usada: no rastreio de alguém, ou como destino de uma missão (6.102.4), que guarda a quem ela foi
      const usada = (await tx.query('select 1 from rastreio where equipe_id = $1 union all select 1 from missao where destino_equipe_id = $1 limit 1', [id])).rows.length > 0;
      if (usada) {
        await tx.query('update equipe set ativa = false where id = $1', [id]);
        return { desativada: true, aviso: MSG_USADA_E_DESATIVADA };
      }
      await tx.query('delete from equipe where id = $1', [id]);
      return { desativada: false };
    });
    return c.json(resultado);
  });

  return r;
}
