import type { EscalaDosOficiais } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { escalaDaRodada, type RodadaDeTeste } from './apoio-oficiais.ts';

// 6.313.1: o papel de cada serviço na escala dos oficiais (`escala_servico.papel`): "saldo" (exatamente um) ou "lancado_antes" (um ou mais). O nome e a ordem do serviço não decidem mais nada. Dados fictícios (D7).
let api: ApiDeTeste;
let rodada: RodadaDeTeste;
let cprh: { id: string; a: string; b: string };
const posto: Record<string, string> = {};
const quadro: Record<string, string> = {};
const ids: Record<string, string> = {};
let seq = 0;

async function oficial(nome: string, antiguidade: number) {
  seq++;
  const id = await inserir(api.banco, 'militar', { matricula: `1031${String(10 + seq).padStart(2, '0')}-${seq % 10}`, posto_grad_id: posto.CAP, nome_guerra: nome.toUpperCase(), antiguidade, voluntario_pjes: false });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.gb, jornada: 'pronto', desde: '2026-12-01', quadro_id: quadro.QOC });
  ids[nome] = id;
}
const rota = (mes: string, resto = '') => `/api/unidades/${api.ids.gb}/oficiais/${mes}${resto}`;
const ler = async (mes: string): Promise<EscalaDosOficiais> => (await api.pedir('gestorGb', 'GET', rota(mes))).json();
const participantes = async (mes: string) => {
  const e = await ler(mes);
  return api.pedir('gestorGb', 'PUT', rota(mes, '/participantes'), { militarIds: e.oficiais.map((o) => o.militarId) });
};
const abrir = async (mes: string) => {
  await participantes(mes);
  return api.pedir('gestorGb', 'POST', rota(mes, '/abrir'));
};
const lancar = (mes: string, dia: string, letra: string, nome: string, servico: 'jes' | 'saldo', servicoId?: string) =>
  api.pedir('gestorGb', 'POST', rota(mes, '/lancamentos'), { dia, letra, servico, militarId: ids[nome], ...(servicoId ? { servicoId } : {}) });
const cotaDe = (mes: string, servicoId: string, quantidade: number) => inserir(api.banco, 'cota', { mes: `${mes}-01`, unidade_id: api.ids.gb, servico_id: servicoId, quantidade, prioridade: 1, acumula: false });
const papeis = async () => Object.fromEntries((await api.banco.query<{ nome: string; papel: string }>('select s.nome, es.papel from escala_servico es join servico s on s.id = es.servico_id where es.escala_id = $1', [rodada.escalaId])).rows.map((r) => [r.nome, r.papel]));

beforeAll(async () => {
  api = await montarApi();
  for (const p of (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from posto_grad')).rows) posto[p.sigla] = p.id;
  for (const q of (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from quadro')).rows) quadro[q.sigla] = q.id;
  await oficial('a', 1);
  await oficial('b', 2);
  await oficial('c', 3);
  rodada = await escalaDaRodada(api.banco, api.ids.gb, 'Oficiais de operações', { semCota: true });
  // um segundo serviço PJES lançado antes (o CPRH), com os turnos A e B, na frente do JES na ordem da escala
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome: 'CPRH', tipo: 'pjes', cor: '#B8860B' });
  cprh = { id, a: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '07:00', fim: '19:00' }), b: await inserir(api.banco, 'turno', { servico_id: id, letra: 'B', inicio: '19:00', fim: '07:00' }) };
  await api.banco.query('update escala_servico set ordem = ordem + 10 where escala_id = $1', [rodada.escalaId]);
  await api.banco.query("insert into escala_servico (escala_id, servico_id, ordem, papel) values ($1, $2, 1, 'lancado_antes')", [rodada.escalaId, cprh.id]);
});
afterAll(async () => {
  await api.fechar();
});

describe('o papel manda, e o nome e a ordem não', () => {
  it('doisPjesNaoConfundem: o CPRH e o JES são lançados antes, e o saldo é o marcado; os lugares descontam os dois', async () => {
    expect(await papeis()).toEqual({ CPRH: 'lancado_antes', JES: 'lancado_antes', Saldo: 'saldo' });
    await cotaDe('2027-03', rodada.jes, 5);
    await cotaDe('2027-03', cprh.id, 5);
    expect((await abrir('2027-03')).status).toBe(200);
    let e = await ler('2027-03');
    expect(e.servicos.saldo?.id).toBe(rodada.saldo);
    expect(e.lancadosAntes.map((x) => x.servico.nome)).toEqual(['CPRH', 'JES']);
    expect(e.lugaresDeSaldo).toBe(62);
    expect((await lancar('2027-03', '2027-03-02', 'A', 'a', 'jes', rodada.jes)).status).toBe(200);
    expect((await lancar('2027-03', '2027-03-03', 'A', 'b', 'jes', cprh.id)).status).toBe(200);
    e = await ler('2027-03');
    expect(e.lugaresDeSaldo).toBe(60);
    // o lançamento no CPRH é de lançado antes, não de saldo: o lugar do saldo no mesmo dia continua livre
    expect(e.turnos.find((t) => t.dia === '2027-03-03' && t.letra === 'A')).toMatchObject({ servico: 'jes', militarId: ids.b });
    expect(e.oficiais.find((o) => o.militarId === ids.b)).toMatchObject({ jes: 1, escolhidos: 0 });
  });

  it('nomeNaoDecide: renomear o JES para "Jornada Extra" não muda nada', async () => {
    const antes = await ler('2027-03');
    await api.banco.query("update servico set nome = 'Jornada Extra' where id = $1", [rodada.jes]);
    const depois = await ler('2027-03');
    expect(depois.lugaresDeSaldo).toBe(antes.lugaresDeSaldo);
    expect(depois.servicos.saldo?.id).toBe(antes.servicos.saldo?.id);
    expect(depois.lancadosAntes.map((x) => x.servico.id)).toEqual(antes.lancadosAntes.map((x) => x.servico.id));
    expect(depois.lancadosAntes.find((x) => x.servico.id === rodada.jes)?.servico.nome).toBe('Jornada Extra');
    expect(depois.oficiais.map((o) => [o.militarId, o.cota, o.jes])).toEqual(antes.oficiais.map((o) => [o.militarId, o.cota, o.jes]));
  });

  it('ordemNaoDecide: pôr o Saldo em primeiro na ordem da escala não muda nada', async () => {
    const antes = await ler('2027-03');
    await api.banco.query('update escala_servico set ordem = ordem + 100 where escala_id = $1', [rodada.escalaId]);
    await api.banco.query('update escala_servico set ordem = 1 where escala_id = $1 and servico_id = $2', [rodada.escalaId, rodada.saldo]);
    const depois = await ler('2027-03');
    expect(depois.servicos.saldo?.id).toBe(rodada.saldo);
    expect(depois.lugaresDeSaldo).toBe(antes.lugaresDeSaldo);
    expect(depois.lancadosAntes.map((x) => x.servico.id).sort()).toEqual([cprh.id, rodada.jes].sort());
    expect(depois.oficiais.map((o) => [o.militarId, o.cota])).toEqual(antes.oficiais.map((o) => [o.militarId, o.cota]));
  });
});

describe('a cota dos lançados antes', () => {
  it('cotaDosLancadosAntes: cada lançado antes traz a cota e os usados dele', async () => {
    const e = await ler('2027-03');
    const por = (id: string) => e.lancadosAntes.find((x) => x.servico.id === id)!;
    expect(por(rodada.jes)).toMatchObject({ cota: 5, usados: 1, usadaPeloSeguinte: 0 });
    expect(por(cprh.id)).toMatchObject({ cota: 5, usados: 1, usadaPeloSeguinte: 0 });
  });

  it('o lançado antes sem cota no mês vale cota zero: lançar nele é 409 e a lista traz cota nula', async () => {
    expect((await abrir('2027-04')).status).toBe(200);
    const e = await ler('2027-04');
    expect(e.lancadosAntes.map((x) => x.cota)).toEqual([null, null]);
    // sem escolher qual, com dois lançados antes, o pedido não diz onde lançar
    const sem = await lancar('2027-04', '2027-04-02', 'A', 'a', 'jes');
    expect(sem.status).toBe(400);
    expect((await sem.json()).erro).toBe('Escolha qual serviço lançado antes.');
    const r = await lancar('2027-04', '2027-04-02', 'A', 'a', 'jes', cprh.id);
    expect(r.status).toBe(409);
  });
});

describe('o saldo acumulado só é mostrado', () => {
  it('saldoAcumuladoNaoMudaORateio: com um saldo anterior de +3 para um oficial, as cotas do mês são as mesmas que com 0', async () => {
    expect((await abrir('2027-05')).status).toBe(200);
    const com0 = (await ler('2027-05')).oficiais.map((o) => [o.militarId, o.dias, o.cota, o.sobra, o.saldoAnterior]);
    expect(com0.every((x) => x[4] === 0)).toBe(true);
    await api.banco.query("insert into oficiais_saldo (unidade_id, militar_id, tipo, valor, motivo) values ($1, $2, 'ajuste', 3, 'teste do saldo acumulado')", [api.ids.gb, ids.a]);
    expect((await participantes('2027-05')).status).toBe(200);
    const com3 = (await ler('2027-05')).oficiais;
    expect(com3.find((o) => o.militarId === ids.a)?.saldoAnterior).toBe(3);
    expect(com3.map((o) => [o.militarId, o.dias, o.cota, o.sobra])).toEqual(com0.map((x) => x.slice(0, 4)));
  });
});
