import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hashPassword } from 'better-auth/crypto';
import type { AcessoDoMilitar } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { criarMilitar, montarApi, URL_BASE, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.100: o gestor delegado (RN-138). O titular dá os poderes de gestor a um auxiliar da sua unidade ou de uma de baixo, com início e fim opcional. A delegação é uma linha de `papel_usuario`
// com papel 'gestor' e `delegado_de` apontando o nível de gestor titular que a originou. Dados fictícios.
fixarHoje(); // hoje fixo: nada aqui depende do dia em que a suíte roda

let api: ApiDeTeste;
let outraSecao: string;
let seq = 0;
const hoje = hojeRecife();
const mais = (dias: number) => new Date(Date.parse(`${hoje}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
const ontem = mais(-1);

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
});
afterAll(async () => {
  await api.fechar();
});

/** Um usuário novo (com o militar que a conta pede), sem nível nenhum. */
async function novoUsuario(): Promise<string> {
  seq++;
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const militar = await inserir(api.banco, 'militar', { matricula: `100${String(700 + seq).padStart(3, '0')}-${seq % 10}`, posto_grad_id: sd, nome_guerra: `DELEGADO${seq}` });
  return inserir(api.banco, 'usuario', { nome: `Delegado ${seq}`, email: `delegado${seq}@exemplo.test`, militar_id: militar });
}
type Nivel = { usuario: string; unidade: string; papel: 'gestor' | 'escalante'; desde?: string; ate?: string | null; delegadoDe?: string | null };
const nivel = (n: Nivel) => inserir(api.banco, 'papel_usuario', { usuario_id: n.usuario, unidade_id: n.unidade, papel: n.papel, desde: n.desde ?? ontem, ate: n.ate ?? null, delegado_de: n.delegadoDe ?? null });
const linha = async (id: string) => (await api.banco.query<{ ate: string | null }>("select to_char(ate, 'YYYY-MM-DD') as ate from papel_usuario where id = $1", [id])).rows[0];
const ateDe = async (id: string) => (await linha(id))!.ate;
const encerrar = (id: string, ate: string | null) => api.banco.query('update papel_usuario set ate = $2 where id = $1', [id, ate]);

describe('o banco guarda a delegação (6.100, Task 1)', () => {
  it('delegado_de com papel escalante: o banco recusa', async () => {
    const titular = await nivel({ usuario: await novoUsuario(), unidade: api.ids.gb, papel: 'gestor' });
    await expect(nivel({ usuario: await novoUsuario(), unidade: api.ids.secao, papel: 'escalante', delegadoDe: titular })).rejects.toThrow();
  });

  it('delegado_de apontando para outra delegação: o banco recusa; para o titular, aceita', async () => {
    const titular = await nivel({ usuario: await novoUsuario(), unidade: api.ids.gb, papel: 'gestor' });
    const delegacao = await nivel({ usuario: await novoUsuario(), unidade: api.ids.secao, papel: 'gestor', delegadoDe: titular });
    expect(delegacao).toEqual(expect.any(String));
    await expect(nivel({ usuario: await novoUsuario(), unidade: api.ids.secao, papel: 'gestor', delegadoDe: delegacao })).rejects.toThrow(/titular/);
  });

  it('delegado_de apontando para um nível que não é de gestor: o banco recusa', async () => {
    const auxiliar = await nivel({ usuario: await novoUsuario(), unidade: api.ids.gb, papel: 'escalante' });
    await expect(nivel({ usuario: await novoUsuario(), unidade: api.ids.secao, papel: 'gestor', delegadoDe: auxiliar })).rejects.toThrow(/titular/);
  });

  it('origem numa unidade que não contém a da delegação: o banco recusa; na própria unidade e nas de baixo, aceita', async () => {
    const titular = await nivel({ usuario: await novoUsuario(), unidade: api.ids.secao, papel: 'gestor' });
    // a 2ª SB é irmã da 1ª SB: o gestor da 1ª SB não delega nela, nem na unidade de cima
    await expect(nivel({ usuario: await novoUsuario(), unidade: outraSecao, papel: 'gestor', delegadoDe: titular })).rejects.toThrow(/unidade/);
    await expect(nivel({ usuario: await novoUsuario(), unidade: api.ids.gb, papel: 'gestor', delegadoDe: titular })).rejects.toThrow(/unidade/);
    await nivel({ usuario: await novoUsuario(), unidade: api.ids.secao, papel: 'gestor', delegadoDe: titular });
    // o gestor do 2º GB delega na 1ª SB, que é de baixo
    const deCima = await nivel({ usuario: await novoUsuario(), unidade: api.ids.gb, papel: 'gestor' });
    await nivel({ usuario: await novoUsuario(), unidade: api.ids.secao, papel: 'gestor', delegadoDe: deCima });
  });

  it('encerrar o titular encerra a delegação no mesmo dia', async () => {
    const titular = await nivel({ usuario: await novoUsuario(), unidade: api.ids.gb, papel: 'gestor' });
    const sem = await nivel({ usuario: await novoUsuario(), unidade: api.ids.secao, papel: 'gestor', delegadoDe: titular });
    const doOutro = await nivel({ usuario: await novoUsuario(), unidade: api.ids.gb, papel: 'gestor' });
    const deOutro = await nivel({ usuario: await novoUsuario(), unidade: api.ids.secao, papel: 'gestor', delegadoDe: doOutro });
    await encerrar(titular, mais(10));
    expect(await ateDe(sem)).toBe(mais(10));
    // a delegação que nasceu de outro titular não mexe
    expect(await ateDe(deOutro)).toBeNull();
  });

  it('a delegação que ainda não começou, quando o titular acaba antes do início, deixa de existir (nunca valeu)', async () => {
    const titular = await nivel({ usuario: await novoUsuario(), unidade: api.ids.gb, papel: 'gestor' });
    const futura = await nivel({ usuario: await novoUsuario(), unidade: api.ids.secao, papel: 'gestor', desde: mais(20), delegadoDe: titular });
    const emCurso = await nivel({ usuario: await novoUsuario(), unidade: api.ids.secao, papel: 'gestor', desde: mais(5), delegadoDe: titular });
    await encerrar(titular, mais(10));
    expect(await linha(futura)).toBeUndefined();
    expect(await ateDe(emCurso)).toBe(mais(10));
  });

  it('encerrar o auxiliar do delegado encerra a delegação; com outro auxiliar que cobre a unidade, não', async () => {
    const titular = await nivel({ usuario: await novoUsuario(), unidade: api.ids.gb, papel: 'gestor' });
    // um auxiliar só: acabou o auxiliar, acabou a delegação
    const usuario = await novoUsuario();
    const auxiliar = await nivel({ usuario, unidade: api.ids.secao, papel: 'escalante' });
    const delegacao = await nivel({ usuario, unidade: api.ids.secao, papel: 'gestor', delegadoDe: titular });
    await encerrar(auxiliar, mais(3));
    expect(await ateDe(delegacao)).toBe(mais(3));

    // duas linhas de auxiliar cobrem a unidade (a própria seção e o grupamento de cima): acabar uma não acaba a delegação
    const outro = await novoUsuario();
    const daSecao = await nivel({ usuario: outro, unidade: api.ids.secao, papel: 'escalante' });
    const doGrupamento = await nivel({ usuario: outro, unidade: api.ids.gb, papel: 'escalante' });
    const delegacao2 = await nivel({ usuario: outro, unidade: api.ids.secao, papel: 'gestor', delegadoDe: titular });
    await encerrar(daSecao, mais(3));
    expect(await ateDe(delegacao2)).toBeNull();
    // a que sobra acaba no dia 7: a delegação acaba junto (o maior fim entre as duas)
    await encerrar(doGrupamento, mais(7));
    expect(await ateDe(delegacao2)).toBe(mais(7));
  });

  it('com duas linhas de auxiliar de fins diferentes, a delegação vai até o maior fim, e a ordem em que acabam não muda isso', async () => {
    const titular = await nivel({ usuario: await novoUsuario(), unidade: api.ids.gb, papel: 'gestor' });
    const usuario = await novoUsuario();
    const a = await nivel({ usuario, unidade: api.ids.secao, papel: 'escalante' });
    const b = await nivel({ usuario, unidade: api.ids.gb, papel: 'escalante' });
    const delegacao = await nivel({ usuario, unidade: api.ids.secao, papel: 'gestor', delegadoDe: titular });
    await encerrar(b, mais(9));
    // a outra linha (a) continua sem fim: a delegação segue
    expect(await ateDe(delegacao)).toBeNull();
    await encerrar(a, mais(4));
    expect(await ateDe(delegacao)).toBe(mais(9));
  });

  it('o auxiliar de outra pessoa, ou de outra unidade, não mexe na delegação', async () => {
    const titular = await nivel({ usuario: await novoUsuario(), unidade: api.ids.gb, papel: 'gestor' });
    const usuario = await novoUsuario();
    await nivel({ usuario, unidade: api.ids.secao, papel: 'escalante' });
    const delegacao = await nivel({ usuario, unidade: api.ids.secao, papel: 'gestor', delegadoDe: titular });
    // outra pessoa
    const alheio = await nivel({ usuario: await novoUsuario(), unidade: api.ids.secao, papel: 'escalante' });
    await encerrar(alheio, mais(2));
    // outra unidade, que não cobre a da delegação, da mesma pessoa
    const daOutraSecao = await nivel({ usuario, unidade: outraSecao, papel: 'escalante' });
    await encerrar(daOutraSecao, mais(2));
    expect(await ateDe(delegacao)).toBeNull();
  });

  it('a 0089 roda duas vezes no mesmo banco, sem erro e sem perder a delegação', async () => {
    const titular = await nivel({ usuario: await novoUsuario(), unidade: api.ids.gb, papel: 'gestor' });
    const delegacao = await nivel({ usuario: await novoUsuario(), unidade: api.ids.secao, papel: 'gestor', ate: mais(8), delegadoDe: titular });
    await api.banco.exec(readFileSync(join(PASTA_MIGRACOES, '0089_gestor_delegado.sql'), 'utf8'));
    expect(await ateDe(delegacao)).toBe(mais(8));
    // os dois gatilhos continuam valendo depois da segunda vez (e cada um existe uma vez só)
    await encerrar(titular, mais(3));
    expect(await ateDe(delegacao)).toBe(mais(3));
    const gatilhos = (await api.banco.query<{ n: string }>("select tgname as n from pg_trigger where tgrelid = 'papel_usuario'::regclass and tgname like 'papel_usuario_%' order by 1")).rows.map((r) => r.n);
    expect(gatilhos).toEqual(['papel_usuario_delegacao_valida', 'papel_usuario_propaga_o_fim']);
  });

  it('o gatilho não aumenta o ate de uma delegação', async () => {
    const titular = await nivel({ usuario: await novoUsuario(), unidade: api.ids.gb, papel: 'gestor' });
    const usuario = await novoUsuario();
    const auxiliar = await nivel({ usuario, unidade: api.ids.secao, papel: 'escalante' });
    const delegacao = await nivel({ usuario, unidade: api.ids.secao, papel: 'gestor', ate: mais(5), delegadoDe: titular });
    // o titular acaba depois do fim da delegação: a delegação continua no dia 5
    await encerrar(titular, mais(10));
    expect(await ateDe(delegacao)).toBe(mais(5));
    // o titular passa a ficar sem fim, e o auxiliar acaba depois: nada estica a delegação
    await encerrar(titular, null);
    await encerrar(auxiliar, mais(20));
    expect(await ateDe(delegacao)).toBe(mais(5));
  });
});


// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------
// Task 2: a API. Quem delega, quem recebe, o que o delegado faz e o que não faz.
const SENHA = 'senha-de-teste-123';
const MSG_ADMIN_DA_DIRETO = 'O administrador dá o nível de gestor direto.';
const MSG_SO_TITULAR = 'Só o gestor titular dá, delega ou encerra o nível de gestor.';
const MSG_SO_AUXILIAR = 'Só recebe a delegação quem é auxiliar administrativo nesta unidade.';
const MSG_ULTIMO = 'Você não pode encerrar o seu último nível de acesso de gestor. Peça a outro gestor ou ao administrador.';
const dataBr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

const cookieDe = (r: Response) => r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
const como = (cookie: string, metodo: string, caminho: string, corpo?: unknown) =>
  api.app.request(`${URL_BASE}${caminho}`, { method: metodo, headers: { Cookie: cookie, Origin: URL_BASE, ...(corpo === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });

type Conta = { militarId: string; usuarioId: string; cookie: string; niveis: Record<string, string> };
/** Um militar da 1ª SB com conta ativa e sessão aberta, com os níveis pedidos (cada um com um nome, para achar o id depois). */
async function comConta(niveis: Record<string, Omit<Nivel, 'usuario'>> = {}): Promise<Conta> {
  seq++;
  const email = `delegacao${seq}@bombeiros.pe.gov.br`;
  const militarId = await criarMilitar(api, { matricula: `100${String(800 + seq).padStart(3, '0')}-${seq % 10}`, email, unidadeId: api.ids.secao });
  const usuarioId = await inserir(api.banco, 'usuario', { nome: `Conta ${seq}`, email, militar_id: militarId });
  await inserir(api.banco, 'conta', { usuario_id: usuarioId, conta_id: usuarioId, provedor_id: 'credential', senha: await hashPassword(SENHA) });
  const ids: Record<string, string> = {};
  for (const [nome, n] of Object.entries(niveis)) ids[nome] = await nivel({ ...n, usuario: usuarioId });
  const entrada = await api.app.request(`${URL_BASE}/api/auth/sign-in/email`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: URL_BASE }, body: JSON.stringify({ email, password: SENHA }) });
  return { militarId, usuarioId, cookie: cookieDe(entrada), niveis: ids };
}
const acessoDe = async (cookie: string, militarId: string): Promise<AcessoDoMilitar> => (await como(cookie, 'GET', `/api/militares/${militarId}/acesso`)).json();
const delegar = (cookie: string, militarId: string, corpo: Record<string, unknown>) => como(cookie, 'POST', `/api/militares/${militarId}/delegacoes`, { unidadeId: api.ids.secao, desde: hoje, ...corpo });
const nomeDe = async (usuarioId: string) =>
  (await api.banco.query<{ n: string }>('select p.sigla || \' \' || m.nome_guerra as n from usuario u join militar m on m.id = u.militar_id join posto_grad p on p.id = m.posto_grad_id where u.id = $1', [usuarioId])).rows[0]!.n;
/** O titular de verdade: um gestor do 2º GB com conta (o `gestorGb` das personas, mas com sessão e nível à mão). */
const titular = (ate: string | null = null) => comConta({ gestor: { unidade: api.ids.gb, papel: 'gestor', ate } });
const delegadoPor = async (t: Conta, ate: string | null = null): Promise<Conta> => {
  const d = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
  const r = await delegar(t.cookie, d.militarId, { ate });
  expect(r.status).toBe(201);
  const id = (await api.banco.query<{ id: string }>("select id from papel_usuario where usuario_id = $1 and papel = 'gestor'", [d.usuarioId])).rows[0]!.id;
  d.niveis.delegacao = id;
  return d;
};

describe('delegar o nível de gestor (6.100, Task 2)', () => {
  it('o gestor titular delega a um auxiliar da unidade de baixo: 201, e o nível aparece com delegadoPor', async () => {
    const t = await titular();
    const alvo = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    const r = await delegar(t.cookie, alvo.militarId, { ate: mais(30) });
    expect(r.status).toBe(201);
    const acesso: AcessoDoMilitar = await r.json();
    const delegacao = acesso.papeis.find((p) => p.papel === 'gestor')!;
    expect(delegacao).toMatchObject({ unidadeId: api.ids.secao, desde: hoje, ate: mais(30), delegadoPor: { nome: await nomeDe(t.usuarioId) } });
    // o auxiliar continua; e a linha no banco aponta o titular
    expect(acesso.papeis.find((p) => p.papel === 'escalante')!.delegadoPor).toBeNull();
    expect((await api.banco.query<{ delegado_de: string }>('select delegado_de from papel_usuario where id = $1', [delegacao.id])).rows[0]!.delegado_de).toBe(t.niveis.gestor);
  });

  it('o gestor das personas (gestorGb) também delega a um auxiliar da 1ª SB', async () => {
    const alvo = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    const r = await api.pedir('gestorGb', 'POST', `/api/militares/${alvo.militarId}/delegacoes`, { unidadeId: api.ids.secao, desde: hoje });
    expect(r.status).toBe(201);
  });

  it('delegar a quem não é auxiliar ali: 400, "Só recebe a delegação quem é auxiliar administrativo nesta unidade."', async () => {
    const t = await titular();
    const semNivel = await comConta();
    const r = await delegar(t.cookie, semNivel.militarId, {});
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ erro: MSG_SO_AUXILIAR, campos: { unidadeId: MSG_SO_AUXILIAR } });
    // auxiliar só de outra seção (que não cobre a 1ª SB) também não recebe
    const daOutra = await comConta({ auxiliar: { unidade: outraSecao, papel: 'escalante' } });
    expect((await delegar(t.cookie, daOutra.militarId, {})).status).toBe(400);
    // e quem só tem o nível de gestor (titular de outro lugar) não é auxiliar
    const gestor = await comConta({ gestor: { unidade: api.ids.secao, papel: 'gestor' } });
    expect((await delegar(t.cookie, gestor.militarId, {})).status).toBe(400);
    expect((await api.banco.query("select 1 from papel_usuario where delegado_de is not null and usuario_id = $1", [semNivel.usuarioId])).rows).toHaveLength(0);
  });

  it('o administrador sem gestor titular não delega: 403, "O administrador dá o nível de gestor direto."', async () => {
    const alvo = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    const r = await api.pedir('admin', 'POST', `/api/militares/${alvo.militarId}/delegacoes`, { unidadeId: api.ids.secao, desde: hoje });
    expect(r.status).toBe(403);
    expect((await r.json()).erro).toBe(MSG_ADMIN_DA_DIRETO);
  });

  it('quem é só auxiliar, ou não tem nível, não delega (403)', async () => {
    const alvo = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    expect((await api.pedir('escalante', 'POST', `/api/militares/${alvo.militarId}/delegacoes`, { unidadeId: api.ids.secao, desde: hoje })).status).toBe(403);
    expect((await api.pedir('semPapel', 'POST', `/api/militares/${alvo.militarId}/delegacoes`, { unidadeId: api.ids.secao, desde: hoje })).status).toBe(403);
  });

  it('o titular só delega na sua unidade e nas de baixo: o gestor da 1ª SB não delega na 2ª SB', async () => {
    const daSecao = await comConta({ gestor: { unidade: api.ids.secao, papel: 'gestor' } });
    const alvo = await comConta({ auxiliar: { unidade: outraSecao, papel: 'escalante' } });
    const r = await delegar(daSecao.cookie, alvo.militarId, { unidadeId: outraSecao });
    // o militar é da 1ª SB (a ficha ele alcança), mas a 2ª SB não é do gestor da 1ª SB
    expect([400, 403]).toContain(r.status);
    expect((await api.banco.query('select 1 from papel_usuario where delegado_de is not null and usuario_id = $1', [alvo.usuarioId])).rows).toHaveLength(0);
  });

  it('o delegado não delega, não dá gestor e não encerra gestor: 403 com a frase', async () => {
    const t = await titular();
    const d = await delegadoPor(t);
    const alvo = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    // não delega
    const delegou = await delegar(d.cookie, alvo.militarId, {});
    expect(delegou.status).toBe(403);
    expect((await delegou.json()).erro).toBe(MSG_SO_TITULAR);
    // não dá o nível de gestor
    const deu = await como(d.cookie, 'POST', `/api/militares/${alvo.militarId}/papeis`, { papel: 'gestor', unidadeId: api.ids.secao, desde: hoje });
    expect(deu.status).toBe(403);
    expect((await deu.json()).erro).toBe(MSG_SO_TITULAR);
    // não encerra o nível de gestor de ninguém: nem o titular (que é do grupamento, fora do poder dele), nem o próprio, nem o de outro delegado
    const doTitular = await como(d.cookie, 'POST', `/api/papeis/${t.niveis.gestor}/encerrar`, { ate: mais(5) });
    expect(doTitular.status).toBe(403);
    const outroDelegado = await delegadoPor(t);
    for (const id of [d.niveis.delegacao!, outroDelegado.niveis.delegacao!]) {
      const r = await como(d.cookie, 'POST', `/api/papeis/${id}/encerrar`, { ate: mais(5) });
      expect(r.status, id).toBe(403);
      expect((await r.json()).erro).toBe(MSG_SO_TITULAR);
    }
    expect(await ateDe(outroDelegado.niveis.delegacao!)).toBeNull();
    expect(await ateDe(t.niveis.gestor!)).toBeNull();
    expect(await ateDe(d.niveis.delegacao!)).toBeNull();
    // a lista do que ele pode dar não tem o gestor, e ele não tem o que delegar
    const acesso = await acessoDe(d.cookie, alvo.militarId);
    expect(acesso.papeisQuePodeDar).toEqual(['escalante']);
    expect(acesso.podeDelegar).toBe(false);
    expect(acesso.unidadesParaDelegar).toEqual([]);
  });

  it('o delegado dá e encerra o nível de auxiliar: 201/200', async () => {
    const t = await titular();
    const d = await delegadoPor(t);
    const alvo = await comConta();
    const deu = await como(d.cookie, 'POST', `/api/militares/${alvo.militarId}/papeis`, { papel: 'escalante', unidadeId: api.ids.secao, desde: hoje });
    expect(deu.status).toBe(201);
    const auxiliar = ((await deu.json()) as AcessoDoMilitar).papeis.find((p) => p.papel === 'escalante')!;
    expect(auxiliar.podeEncerrar).toBe(true);
    const fim = await como(d.cookie, 'POST', `/api/papeis/${auxiliar.id}/encerrar`, { ate: mais(2) });
    expect(fim.status).toBe(200);
    expect(await ateDe(auxiliar.id)).toBe(mais(2));
  });

  it('o delegado faz o que o gestor faz: uma rota de gestão da unidade o aceita, e a de um auxiliar comum recusa', async () => {
    const t = await titular();
    const d = await delegadoPor(t);
    const comum = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    const corpo = { texto: 'Texto da ajuda escrito pelo delegado.' };
    expect((await como(comum.cookie, 'PUT', `/api/unidades/${api.ids.secao}/ajuda/escala-do-mes`, corpo)).status).toBe(403);
    expect((await como(d.cookie, 'PUT', `/api/unidades/${api.ids.secao}/ajuda/escala-do-mes`, corpo)).status).toBe(200);
  });

  it('ate depois do fim da origem: 400 com a data', async () => {
    const t = await titular(mais(10));
    const alvo = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    const r = await delegar(t.cookie, alvo.militarId, { ate: mais(20) });
    expect(r.status).toBe(400);
    const frase = `A delegação não pode passar do fim do seu nível de gestor (${dataBr(mais(10))}).`;
    expect(await r.json()).toMatchObject({ erro: frase, campos: { ate: frase } });
    expect((await delegar(t.cookie, alvo.militarId, { ate: mais(10) })).status).toBe(201);
  });

  it('sem ate, a delegação recebe o fim da origem (nulo, se a origem não tem fim)', async () => {
    const comFim = await titular(mais(10));
    const semFim = await titular(null);
    const a = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    const b = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    expect((await delegar(comFim.cookie, a.militarId, {})).status).toBe(201);
    expect((await delegar(semFim.cookie, b.militarId, {})).status).toBe(201);
    const ate = async (usuario: string) => (await api.banco.query<{ ate: string | null }>("select to_char(ate, 'YYYY-MM-DD') as ate from papel_usuario where usuario_id = $1 and papel = 'gestor'", [usuario])).rows[0]!.ate;
    expect(await ate(a.usuarioId)).toBe(mais(10));
    expect(await ate(b.usuarioId)).toBeNull();
  });

  it('havendo dois níveis de gestor titular que cobrem a unidade, a origem é a que dura mais (sem fim primeiro)', async () => {
    const t = await comConta({ curto: { unidade: api.ids.gb, papel: 'gestor', ate: mais(10) }, longo: { unidade: api.ids.secao, papel: 'gestor', ate: null } });
    const alvo = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    expect((await delegar(t.cookie, alvo.militarId, {})).status).toBe(201);
    const linha = (await api.banco.query<{ delegado_de: string; ate: string | null }>("select delegado_de, to_char(ate, 'YYYY-MM-DD') as ate from papel_usuario where usuario_id = $1 and papel = 'gestor'", [alvo.usuarioId])).rows[0]!;
    expect(linha.delegado_de).toBe(t.niveis.longo);
    expect(linha.ate).toBeNull();
  });

  it('o fim do auxiliar também limita a delegação nova: sem ate, ela acaba quando o auxiliar acaba', async () => {
    const t = await titular();
    const alvo = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante', ate: mais(6) } });
    expect((await delegar(t.cookie, alvo.militarId, {})).status).toBe(201);
    expect(await ateDe((await acessoDe(t.cookie, alvo.militarId)).papeis.find((p) => p.papel === 'gestor')!.id)).toBe(mais(6));
    // com um ate que passa do fim do auxiliar, também acaba no fim do auxiliar
    const outro = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante', ate: mais(6) } });
    expect((await delegar(t.cookie, outro.militarId, { ate: mais(40) })).status).toBe(201);
    expect(await ateDe((await acessoDe(t.cookie, outro.militarId)).papeis.find((p) => p.papel === 'gestor')!.id)).toBe(mais(6));
  });

  it('o início pode ser hoje ou depois, nunca antes; o fim não pode ser antes do início', async () => {
    const t = await titular();
    const alvo = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    expect((await delegar(t.cookie, alvo.militarId, { desde: ontem })).status).toBe(400);
    expect((await delegar(t.cookie, alvo.militarId, { desde: mais(5), ate: mais(3) })).status).toBe(400);
    expect((await delegar(t.cookie, alvo.militarId, { desde: mais(5) })).status).toBe(201);
  });

  it('delegação que começa no futuro: não dá poder antes do início, e aparece na ficha com a data', async () => {
    const t = await titular();
    const alvo = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    expect((await delegar(t.cookie, alvo.militarId, { desde: mais(5) })).status).toBe(201);
    const corpo = { texto: 'Texto da ajuda escrito pelo delegado.' };
    // hoje ainda é auxiliar: sem poder de gestor
    expect((await como(alvo.cookie, 'PUT', `/api/unidades/${api.ids.secao}/ajuda/escala-do-mes`, corpo)).status).toBe(403);
    const ficha = (await acessoDe(t.cookie, alvo.militarId)).papeis.find((p) => p.papel === 'gestor')!;
    expect(ficha).toMatchObject({ desde: mais(5), delegadoPor: { nome: expect.any(String) } });
  });

  it('o titular encerra a delegação; o administrador também; o delegado e o auxiliar comum não', async () => {
    const t = await titular();
    const d1 = await delegadoPor(t);
    const d2 = await delegadoPor(t);
    const comum = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    expect((await como(comum.cookie, 'POST', `/api/papeis/${d1.niveis.delegacao}/encerrar`, { ate: mais(4) })).status).toBe(403);
    expect((await como(d2.cookie, 'POST', `/api/papeis/${d1.niveis.delegacao}/encerrar`, { ate: mais(4) })).status).toBe(403);
    expect((await como(t.cookie, 'POST', `/api/papeis/${d1.niveis.delegacao}/encerrar`, { ate: mais(4) })).status).toBe(200);
    expect(await ateDe(d1.niveis.delegacao!)).toBe(mais(4));
    // o administrador encerra a delegação, mas não a cria
    expect((await api.pedir('admin', 'POST', `/api/papeis/${d2.niveis.delegacao}/encerrar`, { ate: mais(6) })).status).toBe(200);
    expect(await ateDe(d2.niveis.delegacao!)).toBe(mais(6));
    // quem olha a ficha vê o botão de encerrar na delegação só se pode: o titular vê, o delegado não
    const vistoPeloTitular = (await acessoDe(t.cookie, d2.militarId)).papeis.find((p) => p.papel === 'gestor')!;
    expect(vistoPeloTitular.podeEncerrar).toBe(true);
    const vistoPeloDelegado = (await acessoDe(d1.cookie, d2.militarId)).papeis.find((p) => p.papel === 'gestor')!;
    expect(vistoPeloDelegado.podeEncerrar).toBe(false);
  });

  it('podeDelegar e unidadesParaDelegar: o titular vê as unidades onde o militar é auxiliar e ele é titular; quem não é titular não vê nada', async () => {
    const t = await titular();
    const alvo = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    const doTitular = await acessoDe(t.cookie, alvo.militarId);
    expect(doTitular.podeDelegar).toBe(true);
    expect(doTitular.unidadesParaDelegar.map((u) => u.id)).toEqual([api.ids.secao]);
    expect(doTitular.unidadesParaDelegar[0]).toMatchObject({ sigla: expect.any(String), nivel: expect.any(Number), tipo: expect.any(String), rotulo: expect.any(String) });
    // o administrador, sem nível de gestor titular, não tem o que delegar
    const doAdmin: AcessoDoMilitar = await (await api.pedir('admin', 'GET', `/api/militares/${alvo.militarId}/acesso`)).json();
    expect(doAdmin.podeDelegar).toBe(false);
    expect(doAdmin.unidadesParaDelegar).toEqual([]);
    // um militar que não é auxiliar em lugar nenhum não recebe delegação: nada a oferecer
    const semNivel = await comConta();
    expect((await acessoDe(t.cookie, semNivel.militarId)).podeDelegar).toBe(false);
  });

  it('RN-132: o titular não encerra o próprio último nível titular, mesmo havendo um delegado na unidade, nem tendo ele próprio uma delegação', async () => {
    const t = await comConta({ gestor: { unidade: api.ids.secao, papel: 'gestor' } });
    await delegadoPor(t);
    const r = await como(t.cookie, 'POST', `/api/papeis/${t.niveis.gestor}/encerrar`, { ate: mais(3) });
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(MSG_ULTIMO);
    expect(await ateDe(t.niveis.gestor!)).toBeNull();
    // o titular que também é delegado de outro titular continua barrado: a delegação não conta como outro nível de gestor dele
    const outro = await titular();
    const duplo = await comConta({ titular: { unidade: api.ids.secao, papel: 'gestor' }, auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    expect((await delegar(outro.cookie, duplo.militarId, {})).status).toBe(201);
    const barrado = await como(duplo.cookie, 'POST', `/api/papeis/${duplo.niveis.titular}/encerrar`, { ate: mais(3) });
    expect(barrado.status).toBe(409);
    expect((await barrado.json()).erro).toBe(MSG_ULTIMO);
    // com outro nível de gestor titular, encerra
    const dois = await comConta({ a: { unidade: api.ids.secao, papel: 'gestor' }, b: { unidade: api.ids.gb, papel: 'gestor' } });
    expect((await como(dois.cookie, 'POST', `/api/papeis/${dois.niveis.a}/encerrar`, { ate: mais(3) })).status).toBe(200);
  });

  it('Review Focus 4: a unidade só com um gestor delegado é tratada como sem gestor titular: o aviso do último gestor aparece para o titular com fim marcado, e não para o delegado', async () => {
    // uma unidade nova direto abaixo da raiz: sem outro gestor acima dela
    const u = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: 'G-DELEG1', nome: 'Grupamento G-DELEG1', mae_id: api.ids.raiz, desde: '2020-01-01' });
    const titularDoGrupamento = await comConta({ gestor: { unidade: u, papel: 'gestor', ate: mais(20) } });
    const delegado = await comConta({ auxiliar: { unidade: u, papel: 'escalante' } });
    await nivel({ usuario: delegado.usuarioId, unidade: u, papel: 'gestor', delegadoDe: titularDoGrupamento.niveis.gestor });
    const ler = async (militarId: string): Promise<AcessoDoMilitar> => (await api.pedir('admin', 'GET', `/api/militares/${militarId}/acesso`)).json();
    // o delegado, que dura mais que o titular, não tira o aviso dele; e ele mesmo não é "o último gestor"
    expect((await ler(titularDoGrupamento.militarId)).papeis.find((p) => p.papel === 'gestor')!.ultimoGestorAte).toBe(mais(20));
    expect((await ler(delegado.militarId)).papeis.find((p) => p.papel === 'gestor')!.ultimoGestorAte).toBeNull();
  });

  it('encerrar o nível do titular pela API leva a delegação junto, no mesmo dia (Review Focus 1)', async () => {
    const t = await comConta({ a: { unidade: api.ids.secao, papel: 'gestor' }, b: { unidade: api.ids.gb, papel: 'gestor' } });
    const d = await delegadoPor(t);
    // a delegação nasceu do nível que dura mais (o do grupamento e o da seção sem fim empatam: a do grupamento ou a da seção); encerra os dois para valer
    const origem = (await api.banco.query<{ delegado_de: string }>('select delegado_de from papel_usuario where id = $1', [d.niveis.delegacao])).rows[0]!.delegado_de;
    const outra = origem === t.niveis.a ? t.niveis.b! : t.niveis.a!;
    expect((await como(t.cookie, 'POST', `/api/papeis/${origem}/encerrar`, { ate: mais(7) })).status).toBe(200);
    expect(await ateDe(d.niveis.delegacao!)).toBe(mais(7));
    expect(await ateDe(outra)).toBeNull();
  });
});

// A rodada de correção da revisão final.
describe('a delegação e os níveis de que ela depende (6.100, revisão)', () => {
  it('o delegado não encerra o nível de auxiliar de outro delegado (a delegação acabaria junto): 403, e o titular encerra', async () => {
    const t = await titular();
    const d1 = await delegadoPor(t);
    const d2 = await delegadoPor(t);
    const auxiliarDeD2 = (await acessoDe(t.cookie, d2.militarId)).papeis.find((p) => p.papel === 'escalante')!;
    // o botão "Encerrar" não aparece para o delegado; aparece para o titular
    expect(auxiliarDeD2.podeEncerrar).toBe(true);
    const vistoPeloDelegado = (await acessoDe(d1.cookie, d2.militarId)).papeis.find((p) => p.papel === 'escalante')!;
    expect(vistoPeloDelegado.podeEncerrar).toBe(false);
    const recusado = await como(d1.cookie, 'POST', `/api/papeis/${auxiliarDeD2.id}/encerrar`, { ate: hoje });
    expect(recusado.status).toBe(403);
    expect((await recusado.json()).erro).toBe('Esta pessoa é gestor delegado nesta unidade: só o gestor titular encerra o nível de auxiliar dela.');
    expect(await ateDe(auxiliarDeD2.id)).toBeNull();
    expect(await ateDe(d2.niveis.delegacao!)).toBeNull();
    // o titular encerra o auxiliar, e a delegação acaba junto
    expect((await como(t.cookie, 'POST', `/api/papeis/${auxiliarDeD2.id}/encerrar`, { ate: mais(3) })).status).toBe(200);
    expect(await ateDe(d2.niveis.delegacao!)).toBe(mais(3));
  });

  it('o delegado segue encerrando o nível de auxiliar de quem não tem delegação', async () => {
    const t = await titular();
    const d = await delegadoPor(t);
    const colega = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    const auxiliar = (await acessoDe(d.cookie, colega.militarId)).papeis.find((p) => p.papel === 'escalante')!;
    expect(auxiliar.podeEncerrar).toBe(true);
    expect((await como(d.cookie, 'POST', `/api/papeis/${auxiliar.id}/encerrar`, { ate: mais(2) })).status).toBe(200);
  });

  it('a delegação que já acabou não segura o nível de auxiliar: o delegado o encerra', async () => {
    const t = await titular();
    const d = await delegadoPor(t);
    const outro = await delegadoPor(t, mais(0));
    // a delegação de `outro` acaba hoje; passado o dia, só sobra o auxiliar. Aqui ela ainda vale hoje: segura. Encerrada ontem, não.
    await api.banco.query('update papel_usuario set desde = $2, ate = $3 where id = $1', [outro.niveis.delegacao, mais(-10), ontem]);
    const auxiliar = (await acessoDe(d.cookie, outro.militarId)).papeis.find((p) => p.papel === 'escalante')!;
    expect(auxiliar.podeEncerrar).toBe(true);
  });

  it('encerrar o titular com data anterior ao início de uma delegação que já começou: 400 com a data; a delegação não some', async () => {
    const t = await comConta({ gestor: { unidade: api.ids.gb, papel: 'gestor', desde: mais(-30) } });
    const d = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante', desde: mais(-30) } });
    const delegacao = await nivel({ usuario: d.usuarioId, unidade: api.ids.secao, papel: 'gestor', desde: mais(-2), delegadoDe: t.niveis.gestor });
    // quem encerra é o outro titular (o gestor do grupamento): o titular não encerra o próprio último nível (RN-132)
    const encerrarComo = (ate: string) => api.pedir('gestorGb', 'POST', `/api/papeis/${t.niveis.gestor}/encerrar`, { ate });
    const r = await encerrarComo(mais(-5));
    expect(r.status).toBe(400);
    const frase = `Há uma delegação em vigor que começou em ${dataBr(mais(-2))}. Escolha uma data a partir dela ou encerre antes a delegação.`;
    expect(await r.json()).toMatchObject({ erro: frase, campos: { ate: frase } });
    expect(await linha(delegacao)).toBeDefined();
    expect(await ateDe(t.niveis.gestor!)).toBeNull();
    // numa data a partir do início, vale: a delegação acaba no mesmo dia
    expect((await encerrarComo(mais(-1))).status).toBe(200);
    expect(await ateDe(delegacao)).toBe(mais(-1));
  });

  it('encerrar o auxiliar com data anterior ao início da delegação que já começou: 400 com a data', async () => {
    const t = await titular();
    const d = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante', desde: mais(-30) } });
    const delegacao = await nivel({ usuario: d.usuarioId, unidade: api.ids.secao, papel: 'gestor', desde: mais(-2), delegadoDe: t.niveis.gestor });
    const auxiliar = d.niveis.auxiliar!;
    const r = await como(t.cookie, 'POST', `/api/papeis/${auxiliar}/encerrar`, { ate: mais(-5) });
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toContain(dataBr(mais(-2)));
    expect(await linha(delegacao)).toBeDefined();
  });

  it('a delegação que ainda não começou, quando o titular é encerrado antes do início, deixa de existir (nunca valeu): 200', async () => {
    const t = await titular();
    const d = await comConta({ auxiliar: { unidade: api.ids.secao, papel: 'escalante' } });
    const futura = await nivel({ usuario: d.usuarioId, unidade: api.ids.secao, papel: 'gestor', desde: mais(20), delegadoDe: t.niveis.gestor });
    expect((await api.pedir('gestorGb', 'POST', `/api/papeis/${t.niveis.gestor}/encerrar`, { ate: mais(10) })).status).toBe(200);
    expect(await linha(futura)).toBeUndefined();
  });
});

