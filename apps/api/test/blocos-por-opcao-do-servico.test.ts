import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { blocosDaSecao } from '../src/voluntariado/leitura.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.174, Tarefa 1: os blocos do dia no voluntariado vêm dos horários dos serviços ativos que consideram o voluntariado, nas escalas ativas marcadas no painel. Dados fictícios (D7).
let api: ApiDeTeste;
const mes = hojeRecife().slice(0, 7);
const secao = () => `/api/unidades/${api.ids.secao}`;
const MIN = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
let seq = 0;
const ok = async (r: Response) => {
  expect(r.status).toBeLessThan(300);
  return (await r.json()) as { id: string };
};
async function servico(nome: string, tipo: string, inicio: string, fim: string, considera: boolean): Promise<string> {
  const { id } = await ok(await api.pedir('escalante', 'POST', `${secao()}/servicos`, { nome, tipo, operacao: null, rotuloImpressao: null, cor: '#2F8F5B', consideraVoluntariado: considera }));
  await ok(await api.pedir('escalante', 'POST', `/api/servicos/${id}/turnos`, { letra: 'A', inicio, fim }));
  return id;
}
async function escala(servicos: string[], monta = true): Promise<string> {
  const { id } = await ok(await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: `Escala de blocos ${++seq}` }));
  await ok(await api.pedir('escalante', 'PUT', `/api/escalas/${id}/servicos`, { servicoIds: servicos }));
  if (!monta) await api.banco.query('update escala set monta_blocos_voluntariado = false where id = $1', [id]);
  return id;
}
/** Os horários (em minutos) em que o dia é cortado em blocos. */
const cortes = async () => {
  const blocos = await blocosDaSecao(api.banco, api.ids.secao, mes);
  return new Set(blocos.flatMap((b) => [b.inicio, b.fim]).filter((m) => m > 0 && m < 1440));
};

beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

describe('os blocos do dia pela opção "Considera o voluntariado" (6.174)', () => {
  it('um ordinário com a opção ligada, numa escala marcada no painel, corta o dia nos horários dele', async () => {
    const saldo = await servico('Saldo B1', 'ordinario', '06:00', '10:00', true);
    await escala([saldo]);
    const c = await cortes();
    expect([c.has(MIN('06:00')), c.has(MIN('10:00'))]).toEqual([true, true]);
  });

  it('uma diária com a opção desligada não corta, mesmo numa escala marcada', async () => {
    const diaria = await servico('Diária B2', 'diaria', '12:00', '14:00', false);
    await escala([diaria]);
    const c = await cortes();
    expect([c.has(MIN('12:00')), c.has(MIN('14:00'))]).toEqual([false, false]);
  });

  it('um serviço ligado numa escala desmarcada no painel não corta (decisão C)', async () => {
    const jes = await servico('JES B3', 'pjes', '15:00', '17:00', true);
    const desmarcada = await escala([jes], false);
    const c = await cortes();
    expect([c.has(MIN('15:00')), c.has(MIN('17:00'))]).toEqual([false, false]);
    // marcar a escala no painel faz cortar
    await api.banco.query('update escala set monta_blocos_voluntariado = true where id = $1', [desmarcada]);
    const marcado = await cortes();
    expect([marcado.has(MIN('15:00')), marcado.has(MIN('17:00'))]).toEqual([true, true]);
  });

  it('Review Focus 5: desligar a opção vale na hora: os horários do serviço saem dos blocos; ligar, voltam', async () => {
    const id = await servico('Saldo B4', 'ordinario', '21:00', '23:00', true);
    await escala([id]);
    expect((await cortes()).has(MIN('21:00'))).toBe(true);
    const dados = { nome: 'Saldo B4', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' };
    await ok(await api.pedir('escalante', 'PATCH', `/api/servicos/${id}`, { ...dados, consideraVoluntariado: false }));
    const desligado = await cortes();
    expect([desligado.has(MIN('21:00')), desligado.has(MIN('23:00'))]).toEqual([false, false]);
    await ok(await api.pedir('escalante', 'PATCH', `/api/servicos/${id}`, { ...dados, consideraVoluntariado: true }));
    expect((await cortes()).has(MIN('21:00'))).toBe(true);
  });

  it('o serviço desativado não corta, mesmo ligado', async () => {
    const id = await servico('Saldo B5', 'ordinario', '04:00', '05:00', true);
    await escala([id]);
    expect((await cortes()).has(MIN('04:00'))).toBe(true);
    await ok(await api.pedir('escalante', 'POST', `/api/servicos/${id}/situacao`, { ativo: false }));
    expect((await cortes()).has(MIN('04:00'))).toBe(false);
  });
});
