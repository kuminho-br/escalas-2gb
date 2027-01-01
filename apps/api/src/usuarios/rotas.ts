// O acesso de um militar ao sistema (fase 6): a senha provisória, desativar e a situação da conta. Quem pode: quem tem papel de cadastro
// (auxiliar administrativo, gestor ou administrador) na lotação do militar ou acima, a mesma regra do GET da ficha.
import { hashPassword } from 'better-auth/crypto';
import { EncerrarPapel, NovaDelegacao, NovoPapel, type AcessoDoMilitar, type Papel, type PapelDoMilitar, type SenhaProvisoria, type SituacaoDoAcesso } from 'contratos';
import { Hono } from 'hono';
import { ehAdministrador, exigirSessao, GESTAO, temPapel, temPapelAcima, temPapelTitular, type AmbienteApi } from '../acesso.ts';
import { ordemDaArvore } from '../arvore.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { exigirPapelNoRegistro } from '../cadastros/militares.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';
import {
  MSG_ADMIN_DA_DIRETO,
  MSG_AUXILIAR_DE_DELEGADO,
  MSG_DELEGACAO_DESDE_HOJE,
  MSG_SEM_EMAIL,
  MSG_SO_AUXILIAR_RECEBE,
  MSG_SO_TITULAR,
  MSG_ULTIMO_GESTOR,
  MSG_UNICO_ADMIN,
  msgDelegacaoComecaDepoisDoAuxiliar,
  msgDelegacaoComecaDepoisDoFim,
  msgDelegacaoJaComecou,
  msgDelegacaoPassaDoFim,
} from './mensagens.ts';
import { gerarSenhaProvisoria } from './senha-provisoria.ts';

const MSG_SO_ADMIN = 'Só o administrador dá ou encerra o nível de acesso de administrador.';
const MSG_SEM_PODER = 'Você só dá e encerra níveis de acesso na sua unidade e nas de baixo.';
const MSG_ADMIN_NA_RAIZ = 'O nível de acesso de administrador só existe na unidade raiz.';
const MSG_JA_ENCERRADO = 'Este nível de acesso já foi encerrado.';
const MSG_FIM_ANTES = 'O fim não pode ser antes do início.';
const MSG_ATE_ANTES = 'O encerramento não pode ser antes do início do nível de acesso.';
export const MSG_EMAIL_EM_USO = 'Este e-mail já é de outro militar.';
const MSG_SO_QUEM_PODE_DAR = 'Só quem pode dar o nível de acesso dessa pessoa mexe no acesso dela.';
const MSG_SO_QUEM_DA_NIVEL = 'Desativar o acesso é de quem dá o nível de acesso.';
const MSG_SEM_ACESSO = 'Este militar ainda não tem acesso ao sistema.';
const MSG_UNIDADE_EXTINTA = 'Esta unidade foi extinta.';

/**
 * O usuário do militar, criado se faltar (nome = "posto nome de guerra", e-mail = o da ficha). null se a ficha não tem e-mail: sem e-mail,
 * não há como entrar.
 */
export class EmailEmUso extends Error {}

export async function garantirUsuario(tx: Consulta, militarId: string): Promise<string | null> {
  const m = (await tx.query<{ email: string | null; nome: string }>(
    `select m.email, p.sigla || ' ' || m.nome_guerra as nome from militar m join posto_grad p on p.id = m.posto_grad_id where m.id = $1`,
    [militarId],
  )).rows[0];
  if (!m?.email) return null;
  const existente = (await tx.query<{ id: string }>('select id from usuario where militar_id = $1 for update', [militarId])).rows[0];
  if (existente) return existente.id;
  // o e-mail pode estar guardado no usuário de outro militar (o administrador de instalação, ou quem teve o acesso desativado e o e-mail apagado da ficha)
  if ((await tx.query('select 1 from usuario where lower(email) = lower($1)', [m.email])).rows.length) throw new EmailEmUso();
  return (await tx.query<{ id: string }>('insert into usuario (nome, email, militar_id) values ($1, lower($2), $3) returning id', [m.nome, m.email, militarId])).rows[0]!.id;
}

/** A situação da conta, o e-mail da ficha e os papéis do militar. As listas do que quem olha pode dar vêm da rota que as preenche. */
export async function montarAcesso(c: Consulta, militarId: string): Promise<AcessoDoMilitar> {
  const m = (await c.query<{ email: string | null; usuario_id: string | null; ativo: boolean | null; tem_senha: boolean; provisoria: boolean; prazo: Date | string | null; vencida: boolean }>(
    `select m.email, u.id as usuario_id, u.ativo,
            exists (select 1 from conta k where k.usuario_id = u.id and k.provedor_id = 'credential' and k.senha is not null) as tem_senha,
            u.senha_provisoria_ate is not null as provisoria, u.senha_provisoria_ate as prazo,
            coalesce(u.senha_provisoria_ate < now(), false) as vencida
       from militar m left join usuario u on u.militar_id = m.id
      where m.id = $1`,
    [militarId],
  )).rows[0]!;
  const situacao: SituacaoDoAcesso = !m.usuario_id || !m.tem_senha ? 'sem-acesso' : !m.ativo ? 'desativado' : m.vencida ? 'provisoria-vencida' : m.provisoria ? 'provisoria' : 'ativo';
  const linhas = m.usuario_id
    ? (await c.query<{ id: string; papel: PapelDoMilitar['papel']; unidade_id: string; sigla: string; desde: string; ate: string | null; ultimo_gestor: boolean; delegado_por: string | null }>(
        `select pu.id, pu.papel, pu.unidade_id, un.sigla, to_char(pu.desde, 'YYYY-MM-DD') as desde, to_char(pu.ate, 'YYYY-MM-DD') as ate,
                -- gestor TITULAR vigente com "até" marcado, sem outro gestor titular na unidade (ou numa acima dela) que dure mais: o último dela. O outro conta mesmo que só comece
                -- depois de hoje, desde que comece até o dia seguinte ao fim deste (sem buraco entre os dois). O delegado (6.100) não conta, nem como o último nem como o outro
                (pu.papel = 'gestor' and pu.delegado_de is null and pu.ate is not null and pu.ate >= $2::date and pu.desde <= $2::date and not exists (
                   select 1 from papel_usuario o join unidade ua on ua.id = o.unidade_id
                    where o.papel = 'gestor' and o.delegado_de is null and o.id <> pu.id and ua.caminho @> un.caminho
                      and o.desde <= pu.ate + 1 and (o.ate is null or o.ate > pu.ate))) as ultimo_gestor,
                -- 6.100: a delegação diz quem delegou (o posto e o nome de guerra do titular de origem)
                (select p.sigla || ' ' || m.nome_guerra from papel_usuario o join usuario ou on ou.id = o.usuario_id join militar m on m.id = ou.militar_id join posto_grad p on p.id = m.posto_grad_id
                  where o.id = pu.delegado_de) as delegado_por
           from papel_usuario pu join unidade un on un.id = pu.unidade_id
          where pu.usuario_id = $1 order by pu.desde desc, un.sigla, pu.papel`,
        [m.usuario_id, hojeRecife()],
      )).rows
    : [];
  // o rótulo da unidade é o mesmo da lotação do militar (6.92, as marcas do tipo)
  const rotulos = await rotuloDaLotacao(c, linhas.map((p) => p.unidade_id), hojeRecife());
  const papeis = linhas.map((p): PapelDoMilitar => ({ id: p.id, papel: p.papel, unidadeId: p.unidade_id, unidadeSigla: p.sigla, unidadeRotulo: rotulos.get(p.unidade_id) ?? p.sigla, desde: p.desde, ate: p.ate, podeEncerrar: false, ultimoGestorAte: p.ultimo_gestor ? p.ate : null, delegadoPor: p.delegado_por ? { nome: p.delegado_por } : null }));
  return { situacao, email: m.email, senhaProvisoriaAte: m.prazo ? new Date(m.prazo).toISOString() : null, papeis, podeGerarSenha: m.email !== null, podeDesativar: false, papeisQuePodeDar: [], unidadesParaPapel: [], podeDelegar: false, unidadesParaDelegar: [] };
}

/**
 * As unidades de uma lista, escritas como a lotação (as marcas do tipo, 6.92) e com a sigla da de cima. `trilha`: as siglas do alto da árvore até a unidade (9.4.6): a ordem da lista é a da árvore da tela,
 * e não a do caminho do banco, feito de ids.
 */
type UnidadeDaLista = { id: string; sigla: string; nivel: number; tipo: string; mae_id: string | null; mae_sigla: string | null; trilha: string[] };
const TRILHA_DA_UNIDADE = 'array(select a.sigla::text from unidade a where u.caminho <@ a.caminho order by nlevel(a.caminho)) as trilha';
async function comRotulo(c: Consulta, rows: UnidadeDaLista[], hoje: string): Promise<AcessoDoMilitar['unidadesParaPapel']> {
  const rotulos = await rotuloDaLotacao(c, rows.map((u) => u.id), hoje);
  return rows.map((u) => ({ id: u.id, sigla: u.sigla, nivel: Number(u.nivel), tipo: u.tipo, maeId: u.mae_id, maeSigla: u.mae_sigla, rotulo: rotulos.get(u.id) ?? u.sigla }));
}

/**
 * O que quem olha pode dar: o administrador, qualquer nível em qualquer unidade; o gestor titular, gestor e auxiliar administrativo na unidade dele e nas de baixo; o gestor delegado (6.100),
 * só o auxiliar administrativo (o nível de gestor é do titular).
 */
async function quemPodeDar(c: Consulta, usuarioId: string, hoje: string): Promise<Pick<AcessoDoMilitar, 'papeisQuePodeDar' | 'unidadesParaPapel'>> {
  const vigente = 'pu.desde <= $2 and (pu.ate is null or pu.ate >= $2)';
  const admin = (await c.query<{ ok: boolean }>(`select exists (select 1 from papel_usuario pu where pu.usuario_id = $1 and pu.papel = 'administrador' and ${vigente}) as ok`, [usuarioId, hoje])).rows[0]!.ok;
  const papeisQuePodeDar: Papel[] = [];
  let filtro = '';
  if (admin) papeisQuePodeDar.push('administrador', 'gestor', 'escalante');
  else {
    const gestor = (await c.query<{ ok: boolean }>(`select exists (select 1 from papel_usuario pu where pu.usuario_id = $1 and pu.papel = 'gestor' and ${vigente}) as ok`, [usuarioId, hoje])).rows[0]!.ok;
    if (!gestor) return { papeisQuePodeDar: [], unidadesParaPapel: [] };
    const titular = (await c.query<{ ok: boolean }>(`select exists (select 1 from papel_usuario pu where pu.usuario_id = $1 and pu.papel = 'gestor' and pu.delegado_de is null and ${vigente}) as ok`, [usuarioId, hoje])).rows[0]!.ok;
    papeisQuePodeDar.push(...(titular ? (['gestor', 'escalante'] as const) : (['escalante'] as const)));
    filtro = `and exists (select 1 from papel_usuario pu join unidade a on a.id = pu.unidade_id where pu.usuario_id = $1 and pu.papel = 'gestor' and ${vigente} and a.caminho @> u.caminho)`;
  }
  const { rows } = await c.query<UnidadeDaLista>(
    `select u.id, u.sigla, u.tipo, u.mae_id, (select m.sigla from unidade m where m.id = u.mae_id) as mae_sigla, nlevel(u.caminho) - 1 as nivel, ${TRILHA_DA_UNIDADE}
       from unidade u where (u.ate is null or u.ate >= $2::date) and $1::uuid is not null ${filtro}`,
    [usuarioId, hoje],
  );
  rows.sort((x, y) => ordemDaArvore(x.trilha, y.trilha));
  // o rótulo da unidade é o mesmo da lotação do militar (as marcas do tipo)
  return { papeisQuePodeDar, unidadesParaPapel: await comRotulo(c, rows, hoje) };
}

/**
 * Onde quem olha pode delegar o nível de gestor a este militar (6.100): as unidades que o gestor TITULAR de quem olha cobre (a dele e as de baixo) e em que o militar tem o nível de
 * auxiliar vigente. Sem titular, ou sem unidade assim, não há o que oferecer.
 */
async function quemPodeDelegar(c: Consulta, usuarioId: string, militarId: string, hoje: string): Promise<Pick<AcessoDoMilitar, 'podeDelegar' | 'unidadesParaDelegar'>> {
  const { rows } = await c.query<UnidadeDaLista>(
    `select u.id, u.sigla, u.tipo, u.mae_id, (select m.sigla from unidade m where m.id = u.mae_id) as mae_sigla, nlevel(u.caminho) - 1 as nivel, ${TRILHA_DA_UNIDADE}
       from unidade u
      where (u.ate is null or u.ate >= $3::date)
        and exists (select 1 from papel_usuario pu join unidade a on a.id = pu.unidade_id
                     where pu.usuario_id = $1 and pu.papel = 'gestor' and pu.delegado_de is null and pu.desde <= $3::date and (pu.ate is null or pu.ate >= $3::date) and a.caminho @> u.caminho)
        and exists (select 1 from papel_usuario k join usuario ku on ku.id = k.usuario_id join unidade ak on ak.id = k.unidade_id
                     where ku.militar_id = $2 and k.papel = 'escalante' and k.desde <= $3::date and (k.ate is null or k.ate >= $3::date) and ak.caminho @> u.caminho)`,
    [usuarioId, militarId, hoje],
  );
  rows.sort((x, y) => ordemDaArvore(x.trilha, y.trilha));
  return { podeDelegar: rows.length > 0, unidadesParaDelegar: await comRotulo(c, rows, hoje) };
}

/** O acesso do militar, com o que quem pede pode dar. */
async function acessoPara(c: Consulta, militarId: string, usuarioId: string): Promise<AcessoDoMilitar> {
  const acesso = await montarAcesso(c, militarId);
  // o botão acompanha a regra da rota: sem e-mail, ou sem poder sobre os papéis da pessoa, fica desligado
  const podeGerarSenha = acesso.podeGerarSenha && (await podeMexerNaConta(c, usuarioId, militarId)) === null;
  // idem "Desativar acesso" e "Encerrar": o botão só aparece para quem a rota deixaria passar
  const podeDesativar = acesso.situacao !== 'sem-acesso' && (await podeMexerNaConta(c, usuarioId, militarId, true)) === null;
  const hoje = hojeRecife();
  const papeis = await Promise.all(
    acesso.papeis.map(async (p) => {
      let podeEncerrar = (await podeNaUnidade(c, usuarioId, p.papel, p.unidadeId)) === null;
      // o nível de auxiliar de quem tem delegação a sustenta: só quem encerra a delegação o encerra (6.100)
      if (podeEncerrar && p.papel === 'escalante') podeEncerrar = (await semPoderSobreOAuxiliar(c, usuarioId, await delegacoesQueDependem(c, { id: p.id, papel: p.papel, delegadoDe: null, militarId, unidadeId: p.unidadeId }, hoje))) === null;
      return { ...p, podeEncerrar };
    }),
  );
  return { ...acesso, papeis, podeGerarSenha, podeDesativar, ...(await quemPodeDar(c, usuarioId, hojeRecife())), ...(await quemPodeDelegar(c, usuarioId, militarId, hojeRecife())) };
}

/** null se quem pede pode dar/encerrar o papel nesta unidade; senão o 403. */
async function podeNaUnidade(c: Consulta, usuarioId: string, papel: Papel, unidadeId: string): Promise<string | null> {
  const hoje = hojeRecife();
  if (papel === 'administrador') {
    const raiz = (await c.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
    return (await temPapel(c, usuarioId, raiz, ['administrador'], hoje)) ? null : MSG_SO_ADMIN;
  }
  // dar, delegar e encerrar o nível de gestor é do gestor titular (e do administrador): o delegado (6.100) não mexe no nível de gestor
  if (papel === 'gestor') {
    if ((await temPapel(c, usuarioId, unidadeId, ['administrador'], hoje)) || (await temPapelTitular(c, usuarioId, unidadeId, hoje))) return null;
    return (await temPapel(c, usuarioId, unidadeId, ['gestor'], hoje)) ? MSG_SO_TITULAR : MSG_SEM_PODER;
  }
  return (await temPapel(c, usuarioId, unidadeId, GESTAO, hoje)) ? null : MSG_SEM_PODER;
}

/**
 * As delegações (6.100) que dependem de um nível e ainda valem ou virão (as já encerradas não): as que nasceram dele, se é o nível de gestor titular; as da pessoa que o tem, se é o de auxiliar,
 * nas unidades que ele cobre. Com `desde`, para saber se alguma já começou.
 */
async function delegacoesQueDependem(c: Consulta, p: { id: string; papel: Papel; delegadoDe: string | null; militarId: string; unidadeId: string }, hoje: string): Promise<{ unidade_id: string; desde: string }[]> {
  if (p.papel === 'gestor' && p.delegadoDe === null) {
    return (await c.query<{ unidade_id: string; desde: string }>(
      `select d.unidade_id, to_char(d.desde, 'YYYY-MM-DD') as desde from papel_usuario d where d.delegado_de = $1 and (d.ate is null or d.ate >= $2::date)`,
      [p.id, hoje],
    )).rows;
  }
  if (p.papel === 'escalante') {
    return (await c.query<{ unidade_id: string; desde: string }>(
      `select d.unidade_id, to_char(d.desde, 'YYYY-MM-DD') as desde
         from papel_usuario d join usuario u on u.id = d.usuario_id join unidade ud on ud.id = d.unidade_id join unidade ua on ua.id = $2
        where u.militar_id = $1 and d.papel = 'gestor' and d.delegado_de is not null and (d.ate is null or d.ate >= $3::date) and ua.caminho @> ud.caminho`,
      [p.militarId, p.unidadeId, hoje],
    )).rows;
  }
  return [];
}

/** O nível de auxiliar que sustenta uma delegação só se encerra por quem encerra a delegação (o titular com poder na unidade dela, ou o administrador). Devolve o texto do 403, ou null. */
async function semPoderSobreOAuxiliar(c: Consulta, usuarioId: string, dependentes: { unidade_id: string }[]): Promise<string | null> {
  for (const d of dependentes) if (await podeNaUnidade(c, usuarioId, 'gestor', d.unidade_id)) return MSG_AUXILIAR_DE_DELEGADO;
  return null;
}

/** Quem dá nível de acesso ao militar: gestor ou administrador na lotação dele ou acima; sem lotação, só o administrador. */
async function daNivelDeAcesso(c: Consulta, usuarioId: string, militarId: string): Promise<boolean> {
  const hoje = hojeRecife();
  const lotacao = (
    await c.query<{ unidade_id: string }>(
      `select unidade_id from rastreio where militar_id = $1 order by (desde <= $2::date and (ate is null or ate >= $2::date)) desc, desde desc limit 1`,
      [militarId, hoje],
    )
  ).rows[0]?.unidade_id;
  if (!lotacao) return ehAdministrador(c, usuarioId, hoje);
  return temPapel(c, usuarioId, lotacao, GESTAO, hoje);
}

/**
 * Gerar a senha e desativar o acesso valem só para quem poderia dar todos os papéis da pessoa (que ainda não terminaram): senão o auxiliar
 * geraria a senha de um gestor e entraria como ele. Devolve o texto do 403, ou null.
 */
async function podeMexerNaConta(c: Consulta, usuarioId: string, militarId: string, paraDesativar = false): Promise<string | null> {
  // desativar o acesso é de quem dá o nível de acesso (gestor na lotação do militar ou acima, ou o administrador): o auxiliar só gera a senha (6.32)
  if (paraDesativar && !(await daNivelDeAcesso(c, usuarioId, militarId))) return MSG_SO_QUEM_DA_NIVEL;
  const { rows } = await c.query<{ papel: Papel; unidade_id: string; ativo: boolean }>(
    `select pu.papel, pu.unidade_id, u.ativo from papel_usuario pu join usuario u on u.id = pu.usuario_id
      where u.militar_id = $1 and (pu.ate is null or pu.ate >= $2::date)`,
    [militarId, hojeRecife()],
  );
  for (const p of rows) {
    if (!(await podeNaUnidade(c, usuarioId, p.papel, p.unidade_id))) continue;
    // a folga do auxiliar (decisão de 21/11/2026): o papel de auxiliar de um colega também passa para quem é auxiliar na unidade dele ou acima,
    // mas só enquanto a conta está ativa: gerar a senha de uma conta desativada a reativa, e isso fica para quem dá o papel.
    // Desativar de novo uma conta já desativada não muda nada, então não tem essa trava
    // (a folga vale só para gerar a senha: desativar é de quem dá o nível, e isso já passou na checagem de cima)
    if (p.papel === 'escalante' && p.ativo && !paraDesativar && (await temPapel(c, usuarioId, p.unidade_id, ['escalante'], hojeRecife()))) continue;
    return MSG_SO_QUEM_PODE_DAR;
  }
  return null;
}

export function rotasAcesso(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const { banco } = dep;
  r.use('/militares/*', exigirSessao(banco, dep.auth));
  r.use('/papeis/*', exigirSessao(banco, dep.auth));

  r.get('/militares/:id/acesso', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id);
    if (negado) return negado;
    return c.json(await acessoPara(banco, id, c.get('usuarioId')));
  });

  // gera a senha provisória (vale 7 dias, aparece só nesta resposta). Gerar de novo invalida a anterior e derruba as sessões abertas;
  // numa conta desativada, reativa.
  r.post('/militares/:id/senha-provisoria', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id);
    if (negado) return negado;
    const semPoder = await podeMexerNaConta(banco, c.get('usuarioId'), id);
    if (semPoder) return c.json({ erro: semPoder }, 403);
    const senha = gerarSenhaProvisoria();
    const hash = await hashPassword(senha);
    let validaAte: string | null;
    try {
      validaAte = await comUsuario(banco, c.get('usuarioId'), async (tx) => {
      const usuarioId = await garantirUsuario(tx, id);
      if (!usuarioId) return null;
      const conta = (await tx.query<{ id: string }>("select id from conta where usuario_id = $1 and provedor_id = 'credential'", [usuarioId])).rows[0];
      if (conta) await tx.query('update conta set senha = $2, atualizado_em = now() where id = $1', [conta.id, hash]);
      else await tx.query("insert into conta (usuario_id, conta_id, provedor_id, senha) values ($1, $2, 'credential', $3)", [usuarioId, usuarioId, hash]);
      const prazo = (await tx.query<{ ate: Date | string }>(
        "update usuario set senha_provisoria_ate = now() + interval '7 days', ativo = true, atualizado_em = now() where id = $1 returning senha_provisoria_ate as ate",
        [usuarioId],
      )).rows[0]!.ate;
      await tx.query('delete from sessao where usuario_id = $1', [usuarioId]);
      // a senha provisória nova e o código por e-mail não convivem: o código pendente deixa de valer
      await tx.query('delete from codigo_de_acesso where militar_id = $1', [id]);
      return new Date(prazo).toISOString();
      });
    } catch (e) {
      if (e instanceof EmailEmUso) return c.json({ erro: MSG_EMAIL_EM_USO, campos: { email: MSG_EMAIL_EM_USO } }, 409);
      throw e;
    }
    if (!validaAte) return c.json({ erro: MSG_SEM_EMAIL }, 400);
    // a senha não pode ficar guardada em nenhum cache
    c.header('Cache-Control', 'no-store');
    return c.json({ senha, validaAte } satisfies SenhaProvisoria, 201);
  });

  // a pessoa deixa de entrar e as sessões dela se encerram; os papéis ficam no histórico
  r.post('/militares/:id/desativar-acesso', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id);
    if (negado) return negado;
    const semPoder = await podeMexerNaConta(banco, c.get('usuarioId'), id, true);
    if (semPoder) return c.json({ erro: semPoder }, 403);
    const tinha = await comUsuario(banco, c.get('usuarioId'), async (tx) => {
      const usuario = (await tx.query<{ id: string; ativo: boolean }>('select id, ativo from usuario where militar_id = $1 for update', [id])).rows[0];
      if (!usuario) return false;
      // já desativado: nada a mudar
      if (!usuario.ativo) return true;
      await tx.query('update usuario set ativo = false, atualizado_em = now() where id = $1', [usuario.id]);
      await tx.query('delete from sessao where usuario_id = $1', [usuario.id]);
      return true;
    });
    if (!tinha) return c.json({ erro: MSG_SEM_ACESSO }, 409);
    return c.json(await acessoPara(banco, id, c.get('usuarioId')));
  });

  r.post('/militares/:id/papeis', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id);
    if (negado) return negado;
    const corpo = await lerCorpo(c, NovoPapel);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    if (d.ate && d.ate < d.desde) return c.json({ erro: MSG_FIM_ANTES, campos: { ate: MSG_FIM_ANTES } }, 400);
    const unidade = (await banco.query<{ mae_id: string | null; extinta: boolean }>('select mae_id, (ate is not null and ate < $2::date) as extinta from unidade where id = $1', [d.unidadeId, hojeRecife()])).rows[0];
    if (!unidade) return c.json({ erro: 'Unidade não encontrada.', campos: { unidadeId: 'Escolha a unidade.' } }, 400);
    const sem = await podeNaUnidade(banco, c.get('usuarioId'), d.papel, d.unidadeId);
    if (sem) return c.json({ erro: sem }, 403);
    if (unidade.extinta) return c.json({ erro: MSG_UNIDADE_EXTINTA, campos: { unidadeId: MSG_UNIDADE_EXTINTA } }, 400);
    if (d.papel === 'administrador' && unidade.mae_id !== null) return c.json({ erro: MSG_ADMIN_NA_RAIZ, campos: { unidadeId: MSG_ADMIN_NA_RAIZ } }, 400);
    let gravou: boolean;
    try {
      gravou = await comUsuario(banco, c.get('usuarioId'), async (tx) => {
        const usuarioId = await garantirUsuario(tx, id);
        if (!usuarioId) return false;
        await tx.query('insert into papel_usuario (usuario_id, unidade_id, papel, desde, ate) values ($1, $2, $3, $4, $5)', [usuarioId, d.unidadeId, d.papel, d.desde, d.ate ?? null]);
        return true;
      });
    } catch (e) {
      if (e instanceof EmailEmUso) return c.json({ erro: MSG_EMAIL_EM_USO, campos: { email: MSG_EMAIL_EM_USO } }, 409);
      throw e;
    }
    if (!gravou) return c.json({ erro: MSG_SEM_EMAIL }, 400);
    return c.json(await acessoPara(banco, id, c.get('usuarioId')), 201);
  });

  // 6.100 (RN-138): o gestor titular dá os poderes de gestor a um auxiliar administrativo da sua unidade ou de uma de baixo. A delegação é uma linha de nível de gestor que aponta o nível
  // titular de origem (o que dura mais, entre os que cobrem a unidade); o fim dela é o do que vier primeiro: o marcado, o da origem ou o do nível de auxiliar de quem recebe
  r.post('/militares/:id/delegacoes', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id);
    if (negado) return negado;
    const corpo = await lerCorpo(c, NovaDelegacao);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const quem = c.get('usuarioId');
    const hoje = hojeRecife();
    const unidade = (await banco.query<{ extinta: boolean }>('select (ate is not null and ate < $2::date) as extinta from unidade where id = $1', [d.unidadeId, hoje])).rows[0];
    if (!unidade) return c.json({ erro: 'Unidade não encontrada.', campos: { unidadeId: 'Escolha a unidade.' } }, 400);
    // quem delega: o gestor titular vigente na unidade ou numa de cima; havendo mais de um nível assim, o que dura mais (sem fim primeiro)
    const origem = (await banco.query<{ id: string; ate: string | null }>(
      `select pu.id, to_char(pu.ate, 'YYYY-MM-DD') as ate
         from papel_usuario pu join unidade a on a.id = pu.unidade_id join unidade u on u.id = $2
        where pu.usuario_id = $1 and pu.papel = 'gestor' and pu.delegado_de is null and pu.desde <= $3::date and (pu.ate is null or pu.ate >= $3::date) and a.caminho @> u.caminho
        order by pu.ate desc nulls first limit 1`,
      [quem, d.unidadeId, hoje],
    )).rows[0];
    if (!origem) {
      const motivo = (await temPapel(banco, quem, d.unidadeId, ['administrador'], hoje)) ? MSG_ADMIN_DA_DIRETO : (await temPapel(banco, quem, d.unidadeId, ['gestor'], hoje)) ? MSG_SO_TITULAR : MSG_SEM_PODER;
      return c.json({ erro: motivo }, 403);
    }
    if (unidade.extinta) return c.json({ erro: MSG_UNIDADE_EXTINTA, campos: { unidadeId: MSG_UNIDADE_EXTINTA } }, 400);
    if (d.desde < hoje) return c.json({ erro: MSG_DELEGACAO_DESDE_HOJE, campos: { desde: MSG_DELEGACAO_DESDE_HOJE } }, 400);
    if (d.ate && d.ate < d.desde) return c.json({ erro: MSG_FIM_ANTES, campos: { ate: MSG_FIM_ANTES } }, 400);
    // quem recebe: o auxiliar administrativo vigente na unidade da delegação (ou numa de cima)
    const usuarioDele = (await banco.query<{ id: string }>('select id from usuario where militar_id = $1', [id])).rows[0]?.id;
    if (!usuarioDele || !(await temPapel(banco, usuarioDele, d.unidadeId, ['escalante'], hoje))) return c.json({ erro: MSG_SO_AUXILIAR_RECEBE, campos: { unidadeId: MSG_SO_AUXILIAR_RECEBE } }, 400);
    // o fim: nunca passa do fim do nível de gestor de origem (se o pedido passa, recusa), e sem "até" herda o dele; nem passa do fim do nível de auxiliar de quem recebe (o maior fim entre os
    // níveis de auxiliar dele que cobrem a unidade), que o gatilho do banco também confere quando esse nível muda
    if (d.ate && origem.ate && d.ate > origem.ate) return c.json({ erro: msgDelegacaoPassaDoFim(origem.ate), campos: { ate: msgDelegacaoPassaDoFim(origem.ate) } }, 400);
    let ate = d.ate ?? origem.ate ?? null;
    if (origem.ate && d.desde > origem.ate) return c.json({ erro: msgDelegacaoComecaDepoisDoFim(origem.ate), campos: { desde: msgDelegacaoComecaDepoisDoFim(origem.ate) } }, 400);
    const auxiliar = (await banco.query<{ sem_fim: boolean; fim: string | null }>(
      `select bool_or(k.ate is null) as sem_fim, to_char(max(k.ate), 'YYYY-MM-DD') as fim
         from papel_usuario k join unidade ak on ak.id = k.unidade_id join unidade u on u.id = $2
        where k.usuario_id = $1 and k.papel = 'escalante' and ak.caminho @> u.caminho`,
      [usuarioDele, d.unidadeId],
    )).rows[0]!;
    if (!auxiliar.sem_fim && auxiliar.fim) {
      if (d.desde > auxiliar.fim) return c.json({ erro: msgDelegacaoComecaDepoisDoAuxiliar(auxiliar.fim), campos: { desde: msgDelegacaoComecaDepoisDoAuxiliar(auxiliar.fim) } }, 400);
      if (ate === null || ate > auxiliar.fim) ate = auxiliar.fim;
    }
    await comUsuario(banco, quem, (tx) =>
      tx.query("insert into papel_usuario (usuario_id, unidade_id, papel, desde, ate, delegado_de) values ($1, $2, 'gestor', $3, $4, $5)", [usuarioDele, d.unidadeId, d.desde, ate, origem.id]),
    );
    return c.json(await acessoPara(banco, id, quem), 201);
  });

  // fecha o período na data; o papel não é apagado
  r.post('/papeis/:id/encerrar', async (c) => {
    const papelId = c.req.param('id');
    const p = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(papelId)
      ? (await banco.query<{ usuario_id: string; militar_id: string; unidade_id: string; papel: Papel; desde: string; ate: string | null; delegado_de: string | null }>(
          `select pu.usuario_id, u.militar_id, pu.unidade_id, pu.papel, pu.delegado_de, to_char(pu.desde, 'YYYY-MM-DD') as desde, to_char(pu.ate, 'YYYY-MM-DD') as ate
             from papel_usuario pu join usuario u on u.id = pu.usuario_id where pu.id = $1`,
          [papelId],
        )).rows[0]
      : undefined;
    if (!p) return c.json({ erro: 'Nível de acesso não encontrado.' }, 404);
    const quem = c.get('usuarioId');
    const sem = await podeNaUnidade(banco, quem, p.papel, p.unidade_id);
    if (sem) return c.json({ erro: sem }, 403);
    const hoje0 = hojeRecife();
    const dependentes = await delegacoesQueDependem(banco, { id: papelId, papel: p.papel, delegadoDe: p.delegado_de, militarId: p.militar_id, unidadeId: p.unidade_id }, hoje0);
    const semAuxiliar = p.papel === 'escalante' ? await semPoderSobreOAuxiliar(banco, quem, dependentes) : null;
    if (semAuxiliar) return c.json({ erro: semAuxiliar }, 403);
    const corpo = await lerCorpo(c, EncerrarPapel);
    if (!corpo.ok) return corpo.resposta;
    // um "até" no futuro ainda deixa encerrar antes da data (o fim passa a ser o dia escolhido); um que já passou, ou que ia durar menos, não
    if (p.ate !== null && (p.ate <= hojeRecife() || corpo.dados.ate > p.ate)) return c.json({ erro: MSG_JA_ENCERRADO }, 409);
    if (corpo.dados.ate < p.desde) return c.json({ erro: MSG_ATE_ANTES, campos: { ate: MSG_ATE_ANTES } }, 400);
    // uma data anterior ao início de uma delegação que já começou deixaria o fim dela antes do início: a delegação teria de sumir (e ela já valeu). A rota recusa e diz a data
    const comecaram = dependentes.filter((d) => d.desde <= hoje0).map((d) => d.desde).sort();
    if (comecaram.length && corpo.dados.ate < comecaram[0]!) return c.json({ erro: msgDelegacaoJaComecou(comecaram[0]!), campos: { ate: msgDelegacaoJaComecou(comecaram[0]!) } }, 400);
    // ninguém encerra o próprio último nível de gestor (o administrador pode). A delegação (6.100) não conta: nem como o último nível, nem como outro nível que libere o encerramento
    if (p.usuario_id === quem && p.papel === 'gestor' && p.delegado_de === null) {
      const hoje = hojeRecife();
      const outros = (await banco.query<{ gestor: boolean; admin: boolean }>(
        `select exists (select 1 from papel_usuario where usuario_id = $1 and papel = 'gestor' and delegado_de is null and id <> $3 and desde <= $2 and (ate is null or ate >= $2)) as gestor,
                exists (select 1 from papel_usuario where usuario_id = $1 and papel = 'administrador' and desde <= $2 and (ate is null or ate >= $2)) as admin`,
        [quem, hoje, papelId],
      )).rows[0]!;
      if (!outros.gestor && !outros.admin) return c.json({ erro: MSG_ULTIMO_GESTOR }, 409);
    }
    // o administrador também não encerra o próprio último nível de administrador: o sistema não pode ficar sem um
    if (p.usuario_id === quem && p.papel === 'administrador') {
      const outro = (await banco.query<{ ok: boolean }>(
        "select exists (select 1 from papel_usuario pu join usuario u on u.id = pu.usuario_id where pu.papel = 'administrador' and pu.id <> $2 and u.ativo and pu.desde <= $1 and (pu.ate is null or pu.ate >= $1)) as ok",
        [hojeRecife(), papelId],
      )).rows[0]!.ok;
      if (!outro) return c.json({ erro: MSG_UNICO_ADMIN }, 409);
    }
    await comUsuario(banco, quem, (tx) => tx.query('update papel_usuario set ate = $2 where id = $1', [papelId, corpo.dados.ate]));
    return c.json(await acessoPara(banco, p.militar_id, quem));
  });

  return r;
}
