import type { ConferenciaDaPermuta, OpcoesDaPermuta, Permuta } from 'contratos';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.324 (RN-87): a permuta entre seções. É da unidade de cima que tem as duas seções abaixo: lá se lê a chave PERMUTA_SECOES_DIFERENTES, lá fica a permuta e quem registra e autoriza é a gestão dela.
// A lotação não barra quem assume o serviço da outra seção. Cenário fictício (D7), dezembro de 2026: 2º GB com a 1ª SB e a 2ª SB, cada uma com o Pronto (A 08–20) e uma escala.
fixarHoje();

let api: ApiDeTeste;
let outra: string;
const servico: Record<string, { id: string; turno: string }> = {};
const escala: Record<string, string> = {};
const militar: Record<string, string> = {};
const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const SECOES = 'As duas alocações precisam ser da mesma seção.';

/** O Pronto é um só, do 2º GB (as seções o herdam); cada seção tem a escala dela com ele. */
const montarSecao = async (nome: string, unidade: string) => {
  if (!servico.Pronto) {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
    servico.Pronto = { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '08:00', fim: '20:00' }) };
  }
  escala[nome] = ((await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/escalas`, { nome: `Ordinário ${nome}` })).json()) as { id: string }).id;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala[nome]}/servicos`, { servicoIds: [servico.Pronto.id] })).status).toBe(200);
};
let seq = 0;
async function criar(nome: string, unidade: string) {
  seq++;
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `109${500 + seq}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: unidade, jornada: 'pronto', desde: '2026-10-01' });
}
const alocar = (nome: string, secao: string, unidade: string, data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala[secao], unidade_id: unidade, servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.turno, data, origem: 'manual' });
const registrar = (a: string, b: string, extra: object = {}, quem: Quem = 'gestorGb') => api.pedir(quem, 'POST', '/api/permutas', { alocacaoA: a, alocacaoB: b, motivo: 'Troca combinada entre as seções', ...extra });
const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;
const donoDe = async (id: string) => (await api.banco.query<{ militar_id: string }>('select militar_id from alocacao where id = $1', [id])).rows[0]!.militar_id;
const chaves: { unidade: string; chave: string }[] = [];
const ligar = async (unidade: string, chave = 'PERMUTA_SECOES_DIFERENTES') => {
  chaves.push({ unidade, chave });
  expect((await api.pedir('admin', 'POST', `/api/unidades/${unidade}/parametros`, { chave, valor: 'true', vigencia: '2026-12' })).status).toBe(201);
};
/** Dois militares, um em cada seção, com um serviço no dia dado e outro (o da outra seção) no dia seguinte. */
async function par(prefixo: string, d: number) {
  await criar(`${prefixo}1`, api.ids.secao);
  await criar(`${prefixo}2`, outra);
  return [await alocar(`${prefixo}1`, 'secao', api.ids.secao, dia(d)), await alocar(`${prefixo}2`, 'outra', outra, dia(d + 1))] as const;
}

beforeAll(async () => {
  api = await montarApi();
  outra = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  await montarSecao('secao', api.ids.secao);
  await montarSecao('outra', outra);
});
afterEach(async () => {
  for (const c of chaves) await api.banco.query('delete from parametro where unidade_id = $1 and chave = $2', [c.unidade, c.chave]);
  chaves.length = 0;
  await api.banco.exec('delete from permuta_item; delete from permuta; delete from alocacao');
});
afterAll(async () => {
  await api.fechar();
});

describe('a permuta entre seções (6.324)', () => {
  it('sem a chave: recusa com "As duas alocações precisam ser da mesma seção."', async () => {
    const [a1, a2] = await par('SEM', 3);
    const r = await registrar(a1, a2);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe(SECOES);
    const conferida = (await (await api.pedir('gestorGb', 'POST', '/api/permutas/conferir', { alocacaoA: a1, alocacaoB: a2 })).json()) as ConferenciaDaPermuta;
    expect(conferida).toMatchObject({ pode: false, recusa: SECOES });
  });

  it('a chave ligada só na seção, e não na unidade de cima, não basta (Review Focus 5)', async () => {
    const [a1, a2] = await par('SOS', 5);
    await ligar(api.ids.secao);
    await ligar(outra);
    const r = await registrar(a1, a2);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe(SECOES);
  });

  it('a chave ligada na unidade de cima: o gestor dela registra e autoriza, a permuta fica com ela e a lotação não barra', async () => {
    const [a1, a2] = await par('CIM', 7);
    await ligar(api.ids.gb);
    const conferida = (await (await api.pedir('gestorGb', 'POST', '/api/permutas/conferir', { alocacaoA: a1, alocacaoB: a2 })).json()) as ConferenciaDaPermuta;
    expect(conferida).toMatchObject({ pode: true, avisos: ['Serviços de seções diferentes (1ª SB e 2ª SB).'] });
    const r = await registrar(a1, a2, { comoGestor: 'autorizar' });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    const p = (await r.json()) as Permuta;
    expect(p).toMatchObject({ situacao: 'autorizada', numero: '1/2026', avisos: ['Serviços de seções diferentes (1ª SB e 2ª SB).'] });
    expect((await api.banco.query<{ unidade_id: string }>('select unidade_id from permuta where id = $1', [p.id])).rows[0]!.unidade_id).toBe(api.ids.gb);
    // cada militar ficou com o serviço da outra seção
    expect(await donoDe(a1)).toBe(militar.CIM2);
    expect(await donoDe(a2)).toBe(militar.CIM1);
    // a permuta é do 2º GB: a lista dele a traz, a da seção não
    const doGb = (await (await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.gb}/permutas?mes=2026-12`)).json()) as Permuta[];
    expect(doGb.map((x) => x.id)).toEqual([p.id]);
    expect(((await (await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/permutas?mes=2026-12`)).json()) as Permuta[])).toEqual([]);
    // o gestor da unidade de cima também desfaz, com a chave ainda ligada
    const desfeita = await api.pedir('gestorGb', 'POST', `/api/permutas/${p.id}/desfazer`, {});
    expect(desfeita.status, JSON.stringify(await desfeita.clone().json())).toBe(200);
    expect(await donoDe(a1)).toBe(militar.CIM1);
    expect(await donoDe(a2)).toBe(militar.CIM2);
  });

  it('a lotação deixa de barrar, mas a regra seguinte continua: o afastado que assumiria a outra seção é recusado', async () => {
    const [a1, a2] = await par('AFA', 10);
    await ligar(api.ids.gb);
    const tipo = (await api.banco.query<{ id: string }>('select id from tipo_afastamento limit 1')).rows[0]!.id;
    await inserir(api.banco, 'afastamento', { militar_id: militar.AFA2, tipo_afastamento_id: tipo, inicio: dia(10), fim: dia(10) });
    const r = await registrar(a1, a2);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Não dá para registrar: SD AFA2 está afastado nesse dia.');
  });

  it('o escalante da seção não registra nem confere entre seções: 403', async () => {
    const [a1, a2] = await par('ESC', 13);
    await ligar(api.ids.gb);
    expect((await registrar(a1, a2, {}, 'escalante')).status).toBe(403);
    expect((await registrar(a1, a2, { comoGestor: 'so-registrar' }, 'escalante')).status).toBe(403);
    expect((await api.pedir('escalante', 'POST', '/api/permutas/conferir', { alocacaoA: a1, alocacaoB: a2 })).status).toBe(403);
    expect(await donoDe(a1)).toBe(militar.ESC1);
  });

  it('o pedido do militar continua só dentro da seção, mesmo com a chave ligada na unidade de cima (G4)', async () => {
    const [, colega] = await par('MIL', 17);
    await ligar(api.ids.gb);
    // o militar da 1ª SB (com conta) pede para trocar com um serviço da 2ª SB
    const entrada = await entrarComo(api, { matricula: '101530-1', nome: 'PEDINTE' });
    await inserir(api.banco, 'rastreio', { militar_id: entrada.militarId, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-10-01' });
    militar.PEDINTE = entrada.militarId;
    const dele = await alocar('PEDINTE', 'secao', api.ids.secao, dia(19));
    const r = await entrada.pedir('POST', '/api/minhas-permutas', { minhaAlocacao: dele, alocacaoDoColega: colega, motivo: 'Consulta médica' });
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe(SECOES);
  });

  it('as opções da Grade de cima trazem os serviços das duas seções', async () => {
    const [a1, a2] = await par('OPC', 15);
    const opcoes = async (quem: Quem, url: string) => api.pedir(quem, 'GET', `/api/permutas/opcoes?alocacaoId=${a1}${url}`);
    // sem a chave, ou sem a unidade da Grade, só os serviços da própria seção
    expect(((await (await opcoes('gestorGb', `&unidade=${api.ids.gb}`)).json()) as OpcoesDaPermuta).some((o) => o.alocacaoId === a2)).toBe(false);
    await ligar(api.ids.gb);
    expect(((await (await opcoes('gestorGb', '')).json()) as OpcoesDaPermuta).some((o) => o.alocacaoId === a2)).toBe(false);
    const comChave = (await (await opcoes('gestorGb', `&unidade=${api.ids.gb}`)).json()) as OpcoesDaPermuta;
    expect(comChave.find((o) => o.alocacaoId === a2)).toEqual({ alocacaoId: a2, motivo: null });
    // quem não é gestor da unidade da Grade não vê as outras seções (o escalante da seção não tem a unidade de cima)
    expect((await opcoes('escalante', `&unidade=${api.ids.gb}`)).status).toBe(403);
    expect(((await (await opcoes('escalante', '')).json()) as OpcoesDaPermuta).some((o) => o.alocacaoId === a2)).toBe(false);
    // uma unidade que não é de cima do serviço é ignorada
    expect(((await (await opcoes('gestorGb', `&unidade=${outra}`)).json()) as OpcoesDaPermuta).some((o) => o.alocacaoId === a2)).toBe(false);
  });
});
