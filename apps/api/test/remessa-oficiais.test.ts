// 6.273, Task 3: a remessa da escala dos oficiais encerra o mês; em retificação o saldo é refeito antes; desfazer reabre e remessar de novo não duplica o saldo. Cenário fictício (D7); o relógio fica em 8/12/2026.
import type { EscalaDosOficiais, OficialNoSaldo } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { comUsuario } from '../src/banco/banco.ts';
import { desfazerRemessa, remessar } from '../src/escala/remessa.ts';
import { escalaDaRodada, type RodadaDeTeste } from './apoio-oficiais.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje('2026-12-08');

let api: ApiDeTeste;
let rodada: RodadaDeTeste;
const ids: Record<string, string> = {};
const quadro: Record<string, string> = {};
let cap: string;
const secao = () => `/api/unidades/${api.ids.secao}`;
const rota = (mes: string, resto = '') => `${secao()}/oficiais/${mes}${resto}`;
const doGestor = (metodo: string, caminho: string, corpo?: unknown) => api.pedir('gestorGb', metodo, caminho, corpo);
const ler = async (mes: string): Promise<EscalaDosOficiais> => (await doGestor('GET', rota(mes))).json();
const abrir = async (mes: string, nomes: string[]) => {
  expect((await doGestor('PUT', rota(mes, '/participantes'), { militarIds: nomes.map((n) => ids[n]) })).status).toBe(200);
  expect((await doGestor('POST', rota(mes, '/abrir'))).status).toBe(200);
};
const lancar = async (mes: string, dia: number, letra: 'A' | 'B', nome: string) =>
  expect((await doGestor('POST', rota(mes, '/lancamentos'), { dia: `${mes}-${String(dia).padStart(2, '0')}`, letra, servico: 'saldo', militarId: ids[nome] })).status).toBe(200);
const estado = (mes: string, qual: 'previa' | 'publicar' | 'republicar') => doGestor('POST', `/api/escalas/${rodada.escalaId}/mes/${mes}/${qual}`);
const publicar = async (mes: string) => expect((await estado(mes, 'publicar')).status).toBe(200);
const saldos = async (tipo: 'mes' | 'entrada') =>
  (await api.banco.query<{ militar: string; valor: string; mes: string }>(
    `select m.nome_guerra as militar, s.valor::text as valor, to_char(o.mes, 'YYYY-MM') as mes from oficiais_saldo s join militar m on m.id = s.militar_id join oficiais_mes o on o.id = s.mes_id where s.tipo = $1 order by o.mes, m.nome_guerra`,
    [tipo],
  )).rows.map((r) => [r.mes, r.militar, Number(r.valor)]);
const motivos = async (mes: string) => (await api.banco.query<{ motivo: string }>("select mm.motivo from oficiais_memorial mm join oficiais_mes o on o.id = mm.mes_id where o.mes = ($1 || '-01')::date order by mm.criado_em", [mes])).rows.map((r) => r.motivo);
const cotas = async (mes: string) => (await ler(mes)).oficiais.filter((o) => o.cota !== null).map((o) => [o.nomeGuerra, o.cota]);

beforeAll(async () => {
  api = await montarApi();
  rodada = await escalaDaRodada(api.banco, api.ids.secao);
  for (const q of (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from quadro')).rows) quadro[q.sigla] = q.id;
  cap = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'CAP'")).rows[0]!.id;
  for (const [i, nome] of ['ALVES', 'BRITO', 'CASTRO'].entries()) {
    ids[nome] = await inserir(api.banco, 'militar', { matricula: `10195${i}-${i}`, posto_grad_id: cap, nome_guerra: nome, antiguidade: i + 1 });
    await inserir(api.banco, 'rastreio', { militar_id: ids[nome], unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-12-01', quadro_id: quadro.QOC });
  }
});
beforeEach(async () => {
  await api.banco.exec(
    'delete from registro_de_alteracao; delete from escala_remessa; delete from escala_estado; delete from oficiais_cobertura; delete from oficiais_saldo; delete from oficiais_memorial; delete from oficiais_cota; delete from oficiais_participante; delete from dia_vermelho; delete from alocacao; delete from oficiais_mes; delete from afastamento',
  );
});
afterAll(async () => {
  await api.fechar();
});


// o mês de janeiro de 2027 já terminou em 5/2/2027
const DEPOIS = new Date('2027-02-05T12:00:00Z');
const remessarMes = (mes: string) =>
  comUsuario(api.banco, api.usuarios.gestorGb, (tx) => remessar(tx, { escalaId: rodada.escalaId, unidadeId: api.ids.secao, mes, usuarioId: api.usuarios.gestorGb, sei: null, agora: DEPOIS }));
const desfazerMes = (mes: string) =>
  comUsuario(api.banco, api.usuarios.admin, (tx) => desfazerRemessa(tx, { escalaId: rodada.escalaId, unidadeId: api.ids.secao, mes, usuarioId: api.usuarios.admin, justificativa: 'Faltava lançar um turno do dia 31' }));
const encerrada = async (mes: string) => (await api.banco.query<{ e: string | null }>("select encerrada_em::text as e from oficiais_mes where escala_id = $1 and mes = ($2 || '-01')::date", [rodada.escalaId, mes])).rows[0]!.e;
const quantosSaldosDoMes = async () => Number((await api.banco.query<{ n: string }>("select count(*) as n from oficiais_saldo where tipo = 'mes'")).rows[0]!.n);

describe('a remessa da escala dos oficiais (6.273)', () => {
  it('remessar encerra o mês dos oficiais', async () => {
    await abrir('2027-01', ['ALVES', 'BRITO']);
    await lancar('2027-01', 5, 'A', 'ALVES');
    await publicar('2027-01');
    expect(await encerrada('2027-01')).toBeNull();
    expect(await remessarMes('2027-01')).toBe('remessou');
    expect(await encerrada('2027-01')).not.toBeNull();
    // repetir não faz nada
    expect(await remessarMes('2027-01')).toBe('ja-estava');
  });

  it('em retificação, o saldo é refeito antes de encerrar, e um segundo clique não refaz nem duplica', async () => {
    await abrir('2027-01', ['ALVES', 'BRITO']);
    await lancar('2027-01', 5, 'A', 'ALVES');
    await publicar('2027-01');
    const publicado = await saldos('mes');
    await lancar('2027-01', 6, 'A', 'BRITO');
    // em retificação o saldo é o da última publicação
    expect(await saldos('mes')).toEqual(publicado);
    expect(await remessarMes('2027-01')).toBe('remessou');
    const refeito = await saldos('mes');
    expect(refeito).not.toEqual(publicado);
    expect(refeito.find((x) => x[1] === 'BRITO')![2]).not.toBe(publicado.find((x) => x[1] === 'BRITO')![2]);
    expect(await encerrada('2027-01')).not.toBeNull();
    expect((await motivos('2027-01')).at(-1)).toBe('Republicou a escala');
    expect(await remessarMes('2027-01')).toBe('ja-estava');
    expect(await saldos('mes')).toEqual(refeito);
  });

  it('desfazer reabre o mês, e remessar de novo não duplica o saldo', async () => {
    await abrir('2027-01', ['ALVES', 'BRITO']);
    await lancar('2027-01', 5, 'A', 'ALVES');
    await publicar('2027-01');
    await remessarMes('2027-01');
    const antes = await quantosSaldosDoMes();
    await desfazerMes('2027-01');
    expect(await encerrada('2027-01')).toBeNull();
    expect((await api.banco.query<{ estado: string }>("select estado from escala_estado where escala_id = $1 and mes = '2027-01-01'", [rodada.escalaId])).rows[0]!.estado).toBe('publicada');
    // corrige, republica pela retificação e remessa de novo
    await lancar('2027-01', 7, 'A', 'BRITO');
    expect((await estado('2027-01', 'republicar')).status).toBe(200);
    expect(await remessarMes('2027-01')).toBe('remessou');
    expect(await encerrada('2027-01')).not.toBeNull();
    expect(await quantosSaldosDoMes()).toBe(antes);
    expect((await saldos('mes')).filter((x) => x[1] === 'BRITO')).toHaveLength(1);
  });
});
