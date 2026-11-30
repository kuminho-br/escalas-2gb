// Quem está logado e o que pode fazer (adendo do design, "Atores").
// Papéis valem para a unidade e as de baixo. Sem papel vigente, o usuário é militar comum:
// entra no site, mas não vê cadastros.
import { MSG_SEM_PECULIO, type Assunto } from 'contratos';
import type { Context, MiddlewareHandler } from 'hono';
import type { Auth } from './auth.ts';
import type { Banco, Consulta } from './banco/banco.ts';
import { alcanceDe } from './cadastros/competencia-em-vigor.ts';
import { hojeRecife } from './datas.ts';
import { MSG_CRIE_A_SENHA, MSG_SENHA_VENCIDA } from './usuarios/mensagens.ts';

export type Papel = 'administrador' | 'gestor' | 'gestor_lateral' | 'escalante';

export type AmbienteApi = { Variables: { usuarioId: string; banco: Banco } };

export const CADASTRO: Papel[] = ['escalante', 'gestor', 'gestor_lateral', 'administrador'];
/** Quem edita como gestor: o quinto nível (`gestor_lateral`) edita como gestor na sua unidade e nas de baixo; as irmãs ele só vê. */
export const GESTAO: Papel[] = ['gestor', 'gestor_lateral', 'administrador'];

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

/**
 * A função de acesso por assunto (6.93): a linha (o nível de acesso numa unidade) somada à competência (o assunto e o alcance). Diz sim ao administrador e a quem tem nível de acesso
 * (`CADASTRO`) numa unidade U em que o assunto está em vigor (a competência de U ou a da mais próxima acima) e o alvo está na árvore do alcance dela. O alvo é uma unidade ou um militar
 * (vale a unidade da lotação dele hoje; sem lotação, só o administrador). Substitui o "nível de acesso acima da lotação" do Pecúlio: a posição na árvore não decide mais, a competência decide.
 * O que é da linha (gerir as escalas, as guarnições e a meta da unidade, dar nível de acesso) continua com o papel (`temPapel`, `temPapelAcima`).
 */
export async function podeNoAssunto(c: Consulta, usuarioId: string, assunto: Assunto, alvo: { militarId: string } | { unidadeId: string }, hoje: string): Promise<boolean> {
  if (await ehAdministrador(c, usuarioId, hoje)) return true;
  const unidadeAlvo = 'militarId' in alvo ? (UUID.test(alvo.militarId) ? await unidadeAtualDoMilitar(c, alvo.militarId, hoje) : null) : alvo.unidadeId;
  if (!unidadeAlvo) return false;
  const doNivel = new Set((await papeisVigentes(c, usuarioId, hoje)).filter((p) => CADASTRO.includes(p.papel)).map((p) => p.unidade_id));
  for (const unidadeId of doNivel) {
    const alcance = await alcanceDe(c, unidadeId, assunto, hoje);
    if (!alcance) continue;
    const { rows } = await c.query<{ ok: boolean }>('select a.caminho @> t.caminho as ok from unidade a, unidade t where a.id = $1 and t.id = $2', [alcance, unidadeAlvo]);
    if (rows[0]?.ok) return true;
  }
  return false;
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

/** null se pode; senão a resposta de erro (404 unidade inexistente, 403 sem papel). */
export async function exigirPapel(c: Context<AmbienteApi>, unidadeId: string, papeis: Papel[]): Promise<Response | null> {
  const banco = c.get('banco');
  const usuarioId = c.get('usuarioId');
  const unidade = UUID.test(unidadeId)
    ? (await banco.query<{ sigla: string }>('select sigla from unidade where id = $1', [unidadeId])).rows[0]
    : undefined;
  if (!unidade) return c.json({ erro: 'Unidade não encontrada.' }, 404);
  const hoje = hojeRecife();
  if (await temPapel(banco, usuarioId, unidadeId, papeis, hoje)) return null;
  const algum = await papeisVigentes(banco, usuarioId, hoje);
  const erro = algum.length ? `Você não tem permissão nos cadastros de ${unidade.sigla}.` : 'Esta tela é dos auxiliares administrativos e gestores.';
  return c.json({ erro }, 403);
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

type TabelaComUnidade = 'militar' | 'afastamento' | 'funcao' | 'guarnicao' | 'servico' | 'turno' | 'escala' | 'feriado' | 'cota' | 'equipe' | 'alocacao' | 'remocao' | 'acumulo' | 'permuta';

const SQL_UNIDADE: Record<TabelaComUnidade, string> = {
  militar: 'select unidade_id from rastreio where militar_id = $1 order by desde desc limit 1',
  afastamento:
    'select l.unidade_id from afastamento a join rastreio l on l.militar_id = a.militar_id where a.id = $1 order by l.desde desc limit 1',
  funcao: 'select unidade_id from funcao where id = $1',
  guarnicao: 'select unidade_id from guarnicao where id = $1',
  servico: 'select unidade_id from servico where id = $1',
  turno: 'select s.unidade_id from turno t join servico s on s.id = t.servico_id where t.id = $1',
  escala: 'select unidade_id from escala where id = $1',
  feriado: 'select unidade_id from feriado where id = $1',
  cota: 'select unidade_id from cota where id = $1',
  equipe: 'select unidade_id from equipe where id = $1',
  // o serviço é da unidade (e a alocação do expediente do Adm não tem escala, 6.40): a unidade vem do serviço
  permuta: 'select unidade_id from permuta where id = $1',
  alocacao: 'select s.unidade_id from alocacao a join servico s on s.id = a.servico_id where a.id = $1',
  remocao: 'select s.unidade_id from remocao r join servico s on s.id = r.servico_id where r.id = $1',
  acumulo:
    'select s.unidade_id from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id join servico s on s.id = a.servico_id where x.id = $1',
};

/** Unidade dona de um registro (para conferir o papel); null se não existe. */
export async function unidadeDoRegistro(c: Consulta, tabela: TabelaComUnidade, id: string): Promise<string | null> {
  if (!UUID.test(id)) return null;
  const { rows } = await c.query<{ unidade_id: string }>(SQL_UNIDADE[tabela], [id]);
  return rows[0]?.unidade_id ?? null;
}
