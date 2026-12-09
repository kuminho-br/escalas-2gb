import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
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
