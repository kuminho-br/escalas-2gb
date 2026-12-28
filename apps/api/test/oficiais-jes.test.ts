import { mesPorExtenso, type EscalaDosOficiais } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { escalaDaRodada, type RodadaDeTeste } from './apoio-oficiais.ts';

// Entrega 6.29, Task 1: JES para todos os elegíveis da escala dos oficiais e a cota de JES do mês. Dados fictícios (D7): oficiais 9907xx-x.
let api: ApiDeTeste;
let rodada: RodadaDeTeste;
let outraEscala: string;
const posto: Record<string, string> = {};
const quadro: Record<string, string> = {};
const ids: Record<string, string> = {};
let seq = 0;

async function oficial(nome: string, antiguidade: number, voluntarioPjes: boolean) {
  seq++;
  const id = await inserir(api.banco, 'militar', { matricula: `1007${String(10 + seq).padStart(2, '0')}-${seq % 10}`, posto_grad_id: posto.CAP, nome_guerra: nome.toUpperCase(), antiguidade, voluntario_pjes: voluntarioPjes });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.gb, jornada: 'pronto', desde: '2026-12-01', quadro_id: quadro.QOC });
  ids[nome] = id;
}
const rota = (mes: string, resto = '') => `/api/unidades/${api.ids.gb}/oficiais/${mes}${resto}`;
const ler = async (mes: string): Promise<EscalaDosOficiais> => (await api.pedir('gestorGb', 'GET', rota(mes))).json();
const abrir = async (mes: string) => {
  const e = await ler(mes);
  await api.pedir('gestorGb', 'PUT', rota(mes, '/participantes'), { militarIds: e.oficiais.map((o) => o.militarId) });
  return api.pedir('gestorGb', 'POST', rota(mes, '/abrir'));
};
const lancarJes = (mes: string, dia: string, letra: string, nome: string) => api.pedir('gestorGb', 'POST', rota(mes, '/lancamentos'), { dia, letra, servico: 'jes', militarId: ids[nome] });
// `acumula` desligada nas cotas que só servem de pano de fundo: a que acumula deixaria a sobra no mês seguinte (6.178) e mudaria o total dos testes dele
const cotaDeJes = (mes: string, quantidade: number, prioridade = 1, acumula = true) =>
  inserir(api.banco, 'cota', { mes: `${mes}-01`, unidade_id: api.ids.gb, servico_id: rodada.jes, quantidade, prioridade, acumula });

beforeAll(async () => {
  api = await montarApi();
  for (const p of (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from posto_grad')).rows) posto[p.sigla] = p.id;
  for (const q of (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from quadro')).rows) quadro[q.sigla] = q.id;
  await oficial('a', 1, false); // nenhum é voluntário PJES no cadastro: na escala dos oficiais, todos podem
  await oficial('b', 2, false);
  rodada = await escalaDaRodada(api.banco, api.ids.gb, 'Oficiais de operações', { semCota: true });
  // outra escala da unidade que também usa o serviço JES
  outraEscala = await inserir(api.banco, 'escala', { unidade_id: api.ids.gb, nome: 'Operações comuns', titulo: 'OPERAÇÕES', militares_doc: 'escalados', dias_doc: 'todos' });
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [outraEscala, rodada.jes]);
});
afterAll(async () => {
  await api.fechar();
});

describe('JES para todo elegível', () => {
  it('quem não é voluntário PJES no cadastro recebe JES na escala dos oficiais (201/200, sem a recusa de antes)', async () => {
    await cotaDeJes('2027-06', 15);
    expect((await abrir('2027-06')).status).toBe(200);
    const r = await lancarJes('2027-06', '2027-06-02', 'A', 'a');
    expect(r.status).toBe(200);
    const e: EscalaDosOficiais = await r.json();
    expect(e.turnos.find((t) => t.dia === '2027-06-02' && t.letra === 'A')).toMatchObject({ servico: 'jes', militarId: ids.a });
  });
});

describe('a cota de JES do mês', () => {
  it('sem cota cadastrada no mês vale cota zero (6.72.1): lançar JES é 409 com a frase e nada é gravado', async () => {
    expect((await abrir('2027-09')).status).toBe(200);
    const r = await lancarJes('2027-09', '2027-09-02', 'A', 'a');
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(`Não há cota de JES em ${mesPorExtenso('2027-09')}. Cadastre na tela Cotas.`);
    expect((await ler('2027-09')).lancadosAntes[0]).toMatchObject({ cota: null, usados: 0, usadaPeloSeguinte: 0 });
  });

  it('com cota cadastrada: a cota é a do serviço JES da unidade no mês, e os usados contam os JES de todas as escalas da unidade', async () => {
    // uma cota de outro mês não entra
    await cotaDeJes('2027-07', 99, 1, false);
    // um JES lançado em outra escala da unidade no mesmo mês (Review Focus 3)
    const turnoDoJes = rodada.jesA;
    await inserir(api.banco, 'alocacao', { militar_id: ids.b, escala_id: outraEscala, servico_id: rodada.jes, turno_id: turnoDoJes, data: '2027-06-10', origem: 'manual' });
    // e um em outro mês, que não conta
    await inserir(api.banco, 'alocacao', { militar_id: ids.b, escala_id: outraEscala, servico_id: rodada.jes, turno_id: turnoDoJes, data: '2027-07-10', origem: 'manual' });
    const e = await ler('2027-06');
    expect(e.lancadosAntes[0]).toMatchObject({ cota: 15, usados: 2, usadaPeloSeguinte: 0 });
  });

  it('com a cota acabada, o próximo JES é 409 com a frase da cota; trocar o nome de um lugar já tomado passa, e o total não muda (6.72.1)', async () => {
    await cotaDeJes('2027-08', 1);
    expect((await abrir('2027-08')).status).toBe(200);
    expect((await lancarJes('2027-08', '2027-08-02', 'A', 'a')).status).toBe(200);
    const recusado = await lancarJes('2027-08', '2027-08-03', 'A', 'b');
    expect(recusado.status).toBe(409);
    expect((await recusado.json()).erro).toBe(`A cota de JES em ${mesPorExtenso('2027-08')} acabou. Para escalar mais, aumente a cota na tela Cotas.`);
    expect((await lancarJes('2027-08', '2027-08-02', 'A', 'b')).status).toBe(200);
    expect((await ler('2027-08')).lancadosAntes[0]).toMatchObject({ cota: 1, usados: 1, usadaPeloSeguinte: 0 });
  });
});

// 6.178: a cota de JES da escala dos oficiais é o total disponível: a recebida mais a sobra do mês anterior
describe('a cota de JES com a sobra do mês anterior (6.178)', () => {
  const jesNoMes = async (mes: string, n: number) => {
    for (let k = 0; k < n; k++) {
      await inserir(api.banco, 'alocacao', { militar_id: k % 2 ? ids.a : ids.b, escala_id: outraEscala, servico_id: rodada.jes, turno_id: rodada.jesA, data: `${mes}-${String(k + 1).padStart(2, '0')}`, origem: 'manual' });
    }
  };

  it('com 10 recebidas e 2 de sobra, a cota é 12; sem cota no mês e com a sobra, a cota é a sobra, e não "sem cota"', async () => {
    await cotaDeJes('2027-10', 10);
    await jesNoMes('2027-10', 8);
    await cotaDeJes('2027-11', 10);
    await jesNoMes('2027-11', 3);
    expect((await abrir('2027-11')).status).toBe(200);
    expect((await ler('2027-11')).lancadosAntes[0]).toMatchObject({ cota: 12, usados: 3, usadaPeloSeguinte: 0 });
    // dezembro não tem cota; novembro gastou as 2 de outubro e 1 das próprias 10: deixou 9 (6.200)
    expect((await abrir('2027-12')).status).toBe(200);
    expect((await ler('2027-12')).lancadosAntes[0]).toMatchObject({ cota: 9, usados: 0, usadaPeloSeguinte: 0 });
  });
});

