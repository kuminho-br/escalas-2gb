import type { MarcasDeNota } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { noPedido } from '../src/banco/medidor.ts';
import { inserir } from './banco-teste.ts';
import { criarMilitar, divisoesDoGb, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15');

// 6.237, Task 1: as marcas de nota (a bolinha da Grade e das listas): a contagem das notas abertas e a primeira, só para quem vê as notas pelas Escalas. Cenário fictício (D7), relógio de 2027.
let api: ApiDeTeste;
const relogio = new Date('2027-03-10T15:00:00Z');
let quirino: string;
let barreto: string;
let contaDeQuirino: Pessoa;
let dina: Pessoa;
const SUMIDO = '00000000-0000-4000-8000-00000000abcd';

const nota = (militarId: string, d: { texto: string; prazo?: string | null; modulo?: 'peculio' | 'escalas'; criadaEm?: string; encerrada?: boolean }) =>
  inserir(api.banco, 'nota_do_militar', {
    militar_id: militarId, texto: d.texto, prazo: d.prazo ?? null, modulo: d.modulo ?? 'escalas', criada_em: d.criadaEm ?? '2027-03-01T12:00:00Z', encerrada_em: d.encerrada ? '2027-03-05T12:00:00Z' : null,
  });
const pedir = async (quem: 'admin' | 'escalante' | 'semPapel', ids: unknown[]) => api.pedir(quem, 'POST', '/api/notas/marcas', { militarIds: ids });
const marcas = async (quem: 'admin' | 'escalante' | 'semPapel', ids: string[]) => {
  const r = await pedir(quem, ids);
  expect(r.status, await r.clone().text()).toBe(200);
  return (await r.json()) as MarcasDeNota;
};

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, freioDasMarcasMs: 0, agora: () => relogio }));
  quirino = await criarMilitar(api, { matricula: '100840-1', email: null, unidadeId: api.ids.secao });
  barreto = await criarMilitar(api, { matricula: '100841-2', email: null, unidadeId: api.ids.secao });
  // a conta ligada a QUIRINO, com poder de Escalas na unidade: as notas sobre ele não são dele
  contaDeQuirino = await entrarComo(api, { matricula: '100842-3', nome: 'QUIRINO', posto: 'CB', nivel: { papel: 'escalante', unidadeId: api.ids.secao } });
  await api.banco.query('delete from rastreio where militar_id = $1', [contaDeQuirino.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: contaDeQuirino.militarId, unidade_id: api.ids.secao, jornada: 'adm', desde: '2020-01-01' });
  // a competência de Escalas da divisão de operações sobre a 1ª SB: quem tem nível só na divisão vê pela competência
  const { divOp } = await divisoesDoGb(api);
  await inserir(api.banco, 'competencia', { unidade_id: divOp, assunto: 'escalas', alcance_unidade_id: api.ids.secao, inclui_abaixo: false, desde: '2026-01-01' });
  dina = await entrarComo(api, { matricula: '100843-4', nome: 'DINA', posto: 'CB', nivel: { papel: 'escalante', unidadeId: divOp } });
  await api.banco.query('delete from rastreio where militar_id = $1', [dina.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: dina.militarId, unidade_id: divOp, jornada: 'adm', desde: '2020-01-01' });
}, 120000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  await api.banco.exec('delete from nota_lembrete; delete from nota_do_militar');
});

describe('as marcas de nota (6.237)', () => {
  it('traz a contagem e a primeira nota aberta', async () => {
    await nota(quirino, { texto: 'Sem prazo, a mais velha', criadaEm: '2027-02-01T12:00:00Z' });
    await nota(quirino, { texto: 'Entregar a CNH', prazo: '2027-12-20' });
    await nota(quirino, { texto: 'Renovar o cadastro', prazo: '2028-04-01' });
    await nota(quirino, { texto: 'Sem prazo, a mais nova', criadaEm: '2027-03-09T12:00:00Z' });
    await nota(quirino, { texto: 'Já encerrada', prazo: '2027-03-11', encerrada: true });
    expect(await marcas('escalante', [quirino])).toEqual({ [quirino]: { abertas: 4, primeira: 'Entregar a CNH', prazo: '2027-12-20' } });
  });

  it('sem prazo, a primeira é a mais nova', async () => {
    await nota(quirino, { texto: 'A mais velha', criadaEm: '2027-02-01T12:00:00Z' });
    await nota(quirino, { texto: 'A mais nova', criadaEm: '2027-03-09T12:00:00Z' });
    expect(await marcas('escalante', [quirino])).toEqual({ [quirino]: { abertas: 2, primeira: 'A mais nova', prazo: null } });
  });

  it('quem não tem nota aberta não vem', async () => {
    await nota(barreto, { texto: 'Já encerrada', encerrada: true });
    await nota(quirino, { texto: 'Aberta' });
    const r = await marcas('escalante', [quirino, barreto]);
    expect(Object.keys(r)).toEqual([quirino]);
  });

  // 6.248 (item 223): só a nota das Escalas dá a marca; a do Pecúlio fica no quadro da ficha
  it('nota do Pecúlio não marca', async () => {
    await nota(barreto, { texto: 'Pedir a certidão', modulo: 'peculio' });
    expect(await marcas('escalante', [barreto])).toEqual({});
  });

  it('escalas e Pecúlio juntas: conta só as das Escalas, e a primeira é das Escalas', async () => {
    // a do Pecúlio é a de prazo mais perto (a primeira de hoje, se contasse): não entra
    await nota(barreto, { texto: 'Pedir a certidão', modulo: 'peculio', prazo: '2027-03-01' });
    await nota(barreto, { texto: 'Escalar na reserva', prazo: '2027-04-01' });
    await nota(barreto, { texto: 'Outra das Escalas' });
    expect(await marcas('escalante', [barreto])).toEqual({ [barreto]: { abertas: 2, primeira: 'Escalar na reserva', prazo: '2027-04-01' } });
  });

  it('a nota de prazo vencido continua aberta e traz o prazo', async () => {
    await nota(barreto, { texto: 'Atrasada', prazo: '2027-03-01' });
    expect(await marcas('escalante', [barreto])).toEqual({ [barreto]: { abertas: 1, primeira: 'Atrasada', prazo: '2027-03-01' } });
  });

  it('o próprio militar não se vê', async () => {
    await nota(contaDeQuirino.militarId, { texto: 'Sobre quem pergunta' });
    await nota(barreto, { texto: 'Sobre o colega' });
    const r = await (await contaDeQuirino.pedir('POST', '/api/notas/marcas', { militarIds: [contaDeQuirino.militarId, barreto] })).json();
    expect(Object.keys(r as object)).toEqual([barreto]);
  });

  it('quem só consulta, sem nível de acesso, não vê', async () => {
    await nota(quirino, { texto: 'Aberta' });
    expect(await marcas('semPapel', [quirino])).toEqual({});
  });

  it('a competência de Escalas vê, sem nível na unidade do militar', async () => {
    await nota(quirino, { texto: 'Aberta' });
    const r = (await (await dina.pedir('POST', '/api/notas/marcas', { militarIds: [quirino] })).json()) as MarcasDeNota;
    expect(r[quirino]).toMatchObject({ abertas: 1, primeira: 'Aberta' });
  });

  it('o administrador vê', async () => {
    await nota(quirino, { texto: 'Aberta' });
    expect(Object.keys(await marcas('admin', [quirino]))).toEqual([quirino]);
  });

  it('ids desconhecidos e repetidos não quebram', async () => {
    await nota(quirino, { texto: 'Aberta' });
    const r = await marcas('escalante', [quirino, quirino, SUMIDO]);
    expect(Object.keys(r)).toEqual([quirino]);
    expect(r[quirino]!.abertas).toBe(1);
  });

  it('lista vazia', async () => {
    expect(await marcas('escalante', [])).toEqual({});
  });

  it('mais de 2000 ids dá 400', async () => {
    const ids = Array.from({ length: 2001 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`);
    expect((await pedir('escalante', ids)).status).toBe(400);
    expect((await pedir('escalante', ids.slice(0, 2000))).status).toBe(200);
  });

  it('id que não é id dá 400, e o corpo errado também', async () => {
    expect((await pedir('escalante', ['não-é-id'])).status).toBe(400);
    expect((await api.pedir('escalante', 'POST', '/api/notas/marcas', { outra: 1 })).status).toBe(400);
  });

  it('sem sessão dá 401', async () => {
    const r = await api.app.request('http://localhost:8787/api/notas/marcas', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:8787' }, body: JSON.stringify({ militarIds: [] }) });
    expect(r.status).toBe(401);
  });

  it('sem nota, uma consulta só (a Grade manda centenas de ids)', async () => {
    await api.banco.query(
      `insert into militar (matricula, posto_grad_id, nome_guerra, antiguidade, de_teste)
       select '2' || lpad(g::text, 5, '0') || '-' || (g % 10), (select id from posto_grad where sigla = 'SD'), 'GRADE' || g, g, true from generate_series(1, 300) g`,
    );
    const ids = (await api.banco.query<{ id: string }>("select id from militar where nome_guerra like 'GRADE%'")).rows.map((r) => r.id);
    expect(ids).toHaveLength(300);
    const sessao = (await noPedido(() => api.pedir('escalante', 'GET', '/api/notas/nao-existe'))).medida;
    const { resultado, medida } = await noPedido(() => pedir('escalante', ids));
    expect(resultado.status).toBe(200);
    expect(await resultado.json()).toEqual({});
    expect(medida.consultas - sessao.consultas).toBeLessThanOrEqual(1 + 0);
    expect(medida.linhas).toBeLessThanOrEqual(sessao.linhas + 1);
  });
});
