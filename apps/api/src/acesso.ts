// Quem está logado e o que pode fazer (adendo do design, "Atores").
// Papéis valem para a unidade e as de baixo. Sem papel vigente, o usuário é militar comum:
// entra no site, mas não vê cadastros.
import { ASSUNTOS, MSG_SEM_PECULIO, type Assunto } from 'contratos';
import type { Context, MiddlewareHandler } from 'hono';
import type { Auth } from './auth.ts';
import type { Banco, Consulta } from './banco/banco.ts';
import { hojeRecife } from './datas.ts';
import { MSG_CRIE_A_SENHA, MSG_SENHA_VENCIDA } from './usuarios/mensagens.ts';

export type Papel = 'administrador' | 'gestor' | 'escalante';

export type AmbienteApi = { Variables: { usuarioId: string; banco: Banco } };

export const CADASTRO: Papel[] = ['escalante', 'gestor', 'administrador'];
/** Quem edita como gestor. */
export const GESTAO: Papel[] = ['gestor', 'administrador'];

const VIGENTE = 'pu.desde <= $2 and (pu.ate is null or pu.ate >= $2)';

/** Papéis vigentes na data, com a unidade de cada um. */
export async function papeisVigentes(c: Consulta, usuarioId: string, hoje: string) {
  const { rows } = await c.query<{ papel: Papel; unidade_id: string; sigla: string }>(
    `select pu.papel, pu.unidade_id, un.sigla
       from papel_usuario pu join unidade un on un.id = pu.unidade_id
      where pu.usuario_id = $1 and ${VIGENTE}
      order by pu.papel, un.sigla`,
    [usuarioId, hoje],
  );
  return rows;
}

/** Tem um dos papéis, vigente na data, na unidade ou numa acima dela? */
export async function temPapel(c: Consulta, usuarioId: string, unidadeId: string, papeis: Papel[], hoje: string): Promise<boolean> {
  const { rows } = await c.query<{ ok: boolean }>(
    `select exists (
       select 1
         from papel_usuario pu
         join unidade a on a.id = pu.unidade_id
         join unidade u on u.id = $3
        where pu.usuario_id = $1 and ${VIGENTE} and pu.papel = any($4) and a.caminho @> u.caminho
     ) as ok`,
    [usuarioId, hoje, unidadeId, papeis],
  );
  return rows[0]!.ok;
}

/** Tem o nível de gestor TITULAR (o que não é delegação, 6.100), vigente na data, na unidade ou numa acima dela? Só o titular dá, delega e encerra o nível de gestor. */
export async function temPapelTitular(c: Consulta, usuarioId: string, unidadeId: string, hoje: string): Promise<boolean> {
  const { rows } = await c.query<{ ok: boolean }>(
    `select exists (
       select 1
         from papel_usuario pu
         join unidade a on a.id = pu.unidade_id
         join unidade u on u.id = $3
        where pu.usuario_id = $1 and ${VIGENTE} and pu.papel = 'gestor' and pu.delegado_de is null and a.caminho @> u.caminho
     ) as ok`,
    [usuarioId, hoje, unidadeId],
  );
  return rows[0]!.ok;
}

/**
 * Tem um dos papéis, vigente na data, numa unidade ACIMA da unidade (a mãe ou mais alta), nunca nela própria? É o "nível de acesso de cima"
 * que dá a posse dos blocos do Pecúlio da ficha do militar (o escalante da seção não é dono do que é da seção de pessoal).
 */
export async function temPapelAcima(c: Consulta, usuarioId: string, unidadeId: string, papeis: Papel[], hoje: string): Promise<boolean> {
  const { rows } = await c.query<{ ok: boolean }>(
    `select exists (
       select 1
         from papel_usuario pu
         join unidade a on a.id = pu.unidade_id
         join unidade u on u.id = $3
        where pu.usuario_id = $1 and ${VIGENTE} and pu.papel = any($4) and a.caminho @> u.caminho and a.id <> u.id
     ) as ok`,
    [usuarioId, hoje, unidadeId, papeis],
  );
  return rows[0]!.ok;
}

/** A unidade em que o militar está lotado hoje: a do período que cobre hoje; sem ele, a do mais recente. null se nunca teve lotação. */
export async function unidadeAtualDoMilitar(c: Consulta, militarId: string, hoje: string): Promise<string | null> {
  const { rows } = await c.query<{ unidade_id: string }>(
    `select unidade_id from rastreio where militar_id = $1
      order by (desde <= $2::date and (ate is null or ate >= $2::date)) desc, desde desc limit 1`,
    [militarId, hoje],
  );
  return rows[0]?.unidade_id ?? null;
}

const VIGENTE_K = 'k.desde <= $3::date and (k.ate is null or k.ate >= $3::date)';

/**
 * A função de acesso por assunto (6.93.1): a SOMA de dois poderes. Diz sim ao administrador e a quem:
 *  - tem nível de acesso (`CADASTRO`) vigente na unidade do alvo ou numa acima dela (a hierarquia: vale em todos os assuntos, sem competência); ou
 *  - tem nível numa unidade N e existe uma competência vigente do assunto cuja unidade (a dona) é N ou está abaixo de N e cujo alcance cobre o alvo: a própria unidade do alcance e, se a
 *    competência inclui as de baixo, as que estão abaixo dela. O poder da competência sobe e não desce (6.104): quem só tem nível abaixo da dona não a recebe. E sobe só até o teto
 *    (6.121, `poderDaCompetenciaChega`).
 * O alvo é uma unidade ou um militar (vale a unidade da lotação dele hoje; sem lotação, só o administrador). Nenhum poder reduz o outro, e as competências também se somam entre si.
 * O que é da linha de comando (dar nível de acesso, mexer na estrutura e nas competências) segue com o papel (`temPapel`, `temPapelAcima`).
 */
/**
 * O trecho SQL que diz se o poder da competência chega à unidade `n` (6.121, item 137): ele sobe a partir da dona `uk` e para na unidade do alcance `al`, se ela é a dona ou está acima dela; na
 * própria dona, se o alcance está abaixo; senão, no ancestral comum mais próximo das duas (o `lca` do ltree não conta o caminho inteiro de nenhuma: por isso os dois `when` vêm antes dele).
 * Acima do teto, a posição já dá o poder. Os argumentos são os apelidos SQL das três unidades.
 */
export function poderDaCompetenciaChega(n: string, uk: string, al: string): string {
  return `${n}.caminho @> ${uk}.caminho and (case when ${al}.caminho @> ${uk}.caminho then ${al}.caminho
     when ${uk}.caminho @> ${al}.caminho then ${uk}.caminho else lca(${al}.caminho, ${uk}.caminho) end) @> ${n}.caminho`;
}

/** `papeis`: os níveis de acesso que valem na pergunta (os de cadastro, por padrão; a trava do tema pergunta só pela gestão). */
export async function podeNoAssunto(c: Consulta, usuarioId: string, assunto: Assunto, alvo: { militarId: string } | { unidadeId: string }, hoje: string, papeis: Papel[] = CADASTRO): Promise<boolean> {
  if (await ehAdministrador(c, usuarioId, hoje)) return true;
  const unidadeAlvo = 'militarId' in alvo ? (UUID.test(alvo.militarId) ? await unidadeAtualDoMilitar(c, alvo.militarId, hoje) : null) : alvo.unidadeId;
  if (!unidadeAlvo || !UUID.test(unidadeAlvo)) return false;
  const { rows } = await c.query<{ ok: boolean }>(
    `select exists (
       select 1
         from papel_usuario pu join unidade n on n.id = pu.unidade_id, unidade t
        where pu.usuario_id = $1 and ${VIGENTE} and pu.papel = any($4) and t.id = $5
          and (
            n.caminho @> t.caminho
            or exists (
              select 1 from competencia k join unidade uk on uk.id = k.unidade_id join unidade al on al.id = k.alcance_unidade_id
               where k.assunto = $6 and ${VIGENTE_K} and ${poderDaCompetenciaChega('n', 'uk', 'al')}
                 and (case when k.inclui_abaixo then al.caminho @> t.caminho else al.id = t.id end)
            )
          )
     ) as ok`,
    [usuarioId, hoje, hoje, papeis, unidadeAlvo, assunto],
  );
  return rows[0]!.ok;
}

/** Um alcance da pessoa num assunto: a unidade, se vale também para as de baixo e de que poder vem. */
export type AlcanceDaPessoa = { unidadeId: string; incluiAbaixo: boolean; origem: 'hierarquia' | 'competencia' };

/**
 * Todos os alcances da pessoa num assunto (6.93.1): cada unidade em que ela tem nível (a hierarquia, com as de baixo) e cada competência vigente do assunto que ela recebe (a unidade fixa e a marca
 * das de baixo). Sem repetir. O `/api/eu` e as telas usam esta lista; `podeNoAssunto` é a pergunta sobre um alvo.
 */
export async function alcancesDe(c: Consulta, usuarioId: string, assunto: Assunto, hoje: string): Promise<AlcanceDaPessoa[]> {
  const { rows } = await c.query<{ unidade_id: string; inclui_abaixo: boolean; origem: 'hierarquia' | 'competencia' }>(
    `select distinct n.id as unidade_id, true as inclui_abaixo, 'hierarquia' as origem
       from papel_usuario pu join unidade n on n.id = pu.unidade_id
      where pu.usuario_id = $1 and ${VIGENTE} and pu.papel = any($4)
     union
     select distinct k.alcance_unidade_id, k.inclui_abaixo, 'competencia'
       from papel_usuario pu join unidade n on n.id = pu.unidade_id
       join competencia k on k.assunto = $5 and ${VIGENTE_K} join unidade uk on uk.id = k.unidade_id join unidade al on al.id = k.alcance_unidade_id and ${poderDaCompetenciaChega('n', 'uk', 'al')}
      where pu.usuario_id = $1 and ${VIGENTE} and pu.papel = any($4)`,
    [usuarioId, hoje, hoje, CADASTRO, assunto],
  );
  return rows.map((r) => ({ unidadeId: r.unidade_id, incluiAbaixo: r.inclui_abaixo, origem: r.origem }));
}

/** A sigla da unidade dona da competência que dá à pessoa o assunto sobre a unidade do alvo (a mais de baixo, se há mais de uma); null se nenhuma. Os níveis são os de cadastro. */
export async function donaDaCompetencia(c: Consulta, usuarioId: string, assunto: Assunto, unidadeAlvo: string, hoje: string): Promise<string | null> {
  const { rows } = await c.query<{ sigla: string }>(
    `select uk.sigla
       from papel_usuario pu join unidade n on n.id = pu.unidade_id
       join competencia k on k.assunto = $6 and ${VIGENTE_K} join unidade uk on uk.id = k.unidade_id join unidade al on al.id = k.alcance_unidade_id and ${poderDaCompetenciaChega('n', 'uk', 'al')}
       join unidade t on t.id = $5 and (case when k.inclui_abaixo then al.caminho @> t.caminho else al.id = t.id end)
      where pu.usuario_id = $1 and ${VIGENTE} and pu.papel = any($4)
      order by nlevel(uk.caminho) desc, uk.sigla limit 1`,
    [usuarioId, hoje, hoje, CADASTRO, unidadeAlvo, assunto],
  );
  return rows[0]?.sigla ?? null;
}

/**
 * O alcance de quem cadastra missão (6.102.4, e publicação na 6.102.5): a soma da hierarquia e das competências vigentes em qualquer assunto, uma linha por unidade (com as de baixo, se algum poder
 * as incluir). Vazio para quem não tem nível de acesso; o administrador alcança a raiz com tudo abaixo.
 */
export async function alcanceDeCadastro(c: Consulta, usuarioId: string, hoje: string): Promise<AlcanceDaPessoa[]> {
  if (await ehAdministrador(c, usuarioId, hoje)) {
    const raiz = (await c.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
    return [{ unidadeId: raiz, incluiAbaixo: true, origem: 'hierarquia' }];
  }
  const porUnidade = new Map<string, AlcanceDaPessoa>();
  for (const assunto of ASSUNTOS) {
    for (const a of await alcancesDe(c, usuarioId, assunto, hoje)) {
      const ja = porUnidade.get(a.unidadeId);
      if (!ja) porUnidade.set(a.unidadeId, a);
      else porUnidade.set(a.unidadeId, { unidadeId: a.unidadeId, incluiAbaixo: ja.incluiAbaixo || a.incluiAbaixo, origem: ja.origem === 'hierarquia' || a.origem === 'hierarquia' ? 'hierarquia' : 'competencia' });
    }
  }
  return [...porUnidade.values()];
}

/** Dos militares dados, os que estão fora do alcance de quem cadastra, pela lotação de hoje (sem lotação hoje, fora; o administrador alcança todos). Na ordem recebida. */
export async function militaresForaDoAlcance(c: Consulta, usuarioId: string, militarIds: string[], hoje: string): Promise<string[]> {
  if (!militarIds.length || (await ehAdministrador(c, usuarioId, hoje))) return [];
  const alcance = await alcanceDeCadastro(c, usuarioId, hoje);
  const { rows } = await c.query<{ id: string }>(
    `select x.id from unnest($1::uuid[]) with ordinality as x(id, n)
      where not exists (
        select 1 from rastreio r join unidade t on t.id = r.unidade_id join unnest($3::uuid[], $4::boolean[]) as a(unidade, abaixo) on true join unidade n on n.id = a.unidade
         where r.militar_id = x.id and r.desde <= $2::date and (r.ate is null or r.ate >= $2::date) and (case when a.abaixo then n.caminho @> t.caminho else n.id = t.id end)
      )
      order by x.n`,
    [militarIds, hoje, alcance.map((a) => a.unidadeId), alcance.map((a) => a.incluiAbaixo)],
  );
  return rows.map((r) => r.id);
}

/** 403 com a frase fixa para quem não cuida do Pecúlio da unidade (a importação do Pecúlio). null se pode. */
export async function exigirPeculioDaUnidade(c: Context<AmbienteApi>, unidadeId: string): Promise<Response | null> {
  if (await podeNoAssunto(c.get('banco'), c.get('usuarioId'), 'peculio', { unidadeId }, hojeRecife())) return null;
  return c.json({ erro: MSG_SEM_PECULIO }, 403);
}

/** O resultado de conferir a sessão: a conta, ou a recusa com o status e a frase. */
export type SessaoConferida = { ok: true; usuarioId: string } | { ok: false; status: 401 | 403; erro: string };

/** Confere a sessão do pedido: a conta existe e está ativa e, com a senha provisória, só a tela de criar a senha abre. Não mexe no contexto. */
export async function conferirSessao(banco: Banco, auth: Auth, headers: Headers): Promise<SessaoConferida> {
  const sessao = await auth.api.getSession({ headers });
  if (!sessao) return { ok: false, status: 401, erro: 'Entre no sistema para continuar.' };
  // usuário desativado perde o acesso na hora: a sessão já aberta não vale (o gancho do login só barra sessão nova)
  const u = (await banco.query<{ ativo: boolean; provisoria: boolean; vencida: boolean }>(
    'select ativo, senha_provisoria_ate is not null as provisoria, coalesce(senha_provisoria_ate < now(), false) as vencida from usuario where id = $1',
    [sessao.user.id],
  )).rows[0];
  if (!u?.ativo) return { ok: false, status: 401, erro: 'Entre no sistema para continuar.' };
  // com a senha provisória, a pessoa só chega à tela de criar a senha (as rotas de /api/eu): o resto espera a troca
  if (u.provisoria) return { ok: false, status: 403, erro: u.vencida ? MSG_SENHA_VENCIDA : MSG_CRIE_A_SENHA };
  return { ok: true, usuarioId: sessao.user.id };
}

/** Exige sessão; põe o usuário e o banco no contexto. */
export function exigirSessao(banco: Banco, auth: Auth): MiddlewareHandler<AmbienteApi> {
  return async (c, next) => {
    // vários conjuntos de rotas montam este conferidor no mesmo caminho: quem já passou por ele não confere a sessão de novo
    if (c.get('usuarioId')) return next();
    const r = await conferirSessao(banco, auth, c.req.raw.headers);
    if (!r.ok) return c.json({ erro: r.erro }, r.status);
    c.set('usuarioId', r.usuarioId);
    c.set('banco', banco);
    await next();
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * null se pode; senão o que recusar: 404 (a unidade não existe) ou 403 (sem papel nela), com a frase. Uma regra só, para a rota (`exigirPapel`) e para quem não é rota (a carga da planilha da Estrutura, 6.124).
 */
export async function recusaDePapel(c: Consulta, usuarioId: string, unidadeId: string, papeis: Papel[], hoje: string): Promise<{ status: 403 | 404; erro: string } | null> {
  const unidade = UUID.test(unidadeId) ? (await c.query<{ sigla: string }>('select sigla from unidade where id = $1', [unidadeId])).rows[0] : undefined;
  if (!unidade) return { status: 404, erro: 'Unidade não encontrada.' };
  if (await temPapel(c, usuarioId, unidadeId, papeis, hoje)) return null;
  const algum = await papeisVigentes(c, usuarioId, hoje);
  return { status: 403, erro: algum.length ? `Você não tem permissão nos cadastros de ${unidade.sigla}.` : 'Esta tela é dos auxiliares administrativos e gestores.' };
}

/** null se pode; senão a resposta de erro (404 unidade inexistente, 403 sem papel). */
export async function exigirPapel(c: Context<AmbienteApi>, unidadeId: string, papeis: Papel[]): Promise<Response | null> {
  const recusa = await recusaDePapel(c.get('banco'), c.get('usuarioId'), unidadeId, papeis, hojeRecife());
  return recusa ? c.json({ erro: recusa.erro }, recusa.status) : null;
}

/** Qualquer papel vigente (escalante, gestor ou administrador); o militar comum recebe 403. */
export async function exigirAlgumPapel(c: Context<AmbienteApi>): Promise<Response | null> {
  const papeis = await papeisVigentes(c.get('banco'), c.get('usuarioId'), hojeRecife());
  return papeis.length ? null : c.json({ erro: 'Esta tela é dos auxiliares administrativos e gestores.' }, 403);
}

/** É o administrador do sistema (o nível de administrador vigente, que só existe na raiz)? */
export async function ehAdministrador(c: Consulta, usuarioId: string, hoje: string): Promise<boolean> {
  const raiz = (await c.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
  return temPapel(c, usuarioId, raiz, ['administrador'], hoje);
}

/** Catálogos do sistema: só o administrador (que só existe na raiz). */
export async function exigirAdministradorRaiz(c: Context<AmbienteApi>, erro = 'Só o administrador do sistema altera esta lista.'): Promise<Response | null> {
  if (await ehAdministrador(c.get('banco'), c.get('usuarioId'), hojeRecife())) return null;
  return c.json({ erro }, 403);
}

type TabelaComUnidade = 'militar' | 'afastamento' | 'funcao' | 'modelo_guarnicao' | 'servico' | 'turno' | 'escala' | 'feriado' | 'cota' | 'equipe' | 'alocacao' | 'remocao' | 'acumulo' | 'permuta';

const SQL_UNIDADE: Record<TabelaComUnidade, string> = {
  militar: 'select unidade_id from rastreio where militar_id = $1 order by desde desc limit 1',
  afastamento:
    'select l.unidade_id from afastamento a join rastreio l on l.militar_id = a.militar_id where a.id = $1 order by l.desde desc limit 1',
  funcao: 'select unidade_id from funcao where id = $1',
  modelo_guarnicao: 'select unidade_id from modelo_guarnicao where id = $1',
  servico: 'select unidade_id from servico where id = $1',
  // o turno é cadastro: a unidade é a dona do serviço
  turno: 'select s.unidade_id from turno t join servico s on s.id = t.servico_id where t.id = $1',
  escala: 'select unidade_id from escala where id = $1',
  feriado: 'select unidade_id from feriado where id = $1',
  cota: 'select unidade_id from cota where id = $1',
  equipe: 'select unidade_id from equipe where id = $1',
  // 6.98.3: a alocação e a remoção guardam a unidade em que foram lançadas (a do expediente do Adm, sem escala, é a do serviço)
  permuta: 'select unidade_id from permuta where id = $1',
  alocacao: 'select unidade_id from alocacao where id = $1',
  remocao: 'select unidade_id from remocao where id = $1',
  acumulo:
    'select a.unidade_id from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id where x.id = $1',
};

/** Unidade dona de um registro (para conferir o papel); null se não existe. */
export async function unidadeDoRegistro(c: Consulta, tabela: TabelaComUnidade, id: string): Promise<string | null> {
  if (!UUID.test(id)) return null;
  const { rows } = await c.query<{ unidade_id: string }>(SQL_UNIDADE[tabela], [id]);
  return rows[0]?.unidade_id ?? null;
}
