import type { ListaDeTroca, MinhaPermuta, OpcoesDaPermuta, Permuta } from 'contratos';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.325, os acertos da 6.324 (M1 a M4, M6 e M7): o desfazer com acúmulo e a chave desligada depois, os avisos sem repetição, o mural sem serviço que já passou, a permuta entre seções nas listas das duas
// seções, o rótulo das permutas entre serviços diferentes e os testes que faltavam. Cenário fictício (D7), dezembro de 2026 (o relógio fica em 8/12), 1ª SB e 2ª SB sob o 2º GB: o Pronto é um só, do 2º GB
// (A 08–20, B 20–08), e cada seção tem a escala dela, publicada.
fixarHoje('2026-12-08');

let api: ApiDeTeste;
let outra: string;
let guarnicao: string;
let funcao: string;
const servico: { id: string; a: string; b: string } = { id: '', a: '', b: '' };
const escala: Record<string, string> = {};
const militar: Record<string, string> = {};
const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;
const SECOES = 'PERMUTA_SECOES_DIFERENTES';
const ACUMULO = 'PERMUTA_COM_ACUMULO';

const montarSecao = async (nome: string, unidade: string) => {
  escala[nome] = ((await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/escalas`, { nome: `Ordinário ${nome}` })).json()) as { id: string }).id;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala[nome]}/servicos`, { servicoIds: [servico.id] })).status).toBe(200);
  await inserir(api.banco, 'escala_estado', { escala_id: escala[nome], mes: '2026-12-01', estado: 'publicada' });
};
let seq = 0;
async function criar(nome: string, unidade: string) {
  seq++;
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `109${800 + seq}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: unidade, jornada: 'pronto', desde: '2026-10-01' });
}
const alocar = (nome: string, secao: string, unidade: string, data: string, letra: 'a' | 'b' = 'a') =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala[secao], unidade_id: unidade, servico_id: servico.id, turno_id: servico[letra], data, origem: 'manual' });
const registrar = (a: string, b: string, extra: object = {}, quem: Quem = 'gestorGb') => api.pedir(quem, 'POST', '/api/permutas', { alocacaoA: a, alocacaoB: b, motivo: 'Troca combinada entre os dois', ...extra });
const decidir = (id: string, acao: 'autorizar' | 'recusar' | 'desfazer', corpo: object = {}, quem: Quem = 'gestorGb') => api.pedir(quem, 'POST', `/api/permutas/${id}/${acao}`, corpo);
const donoDe = async (id: string) => (await api.banco.query<{ militar_id: string }>('select militar_id from alocacao where id = $1', [id])).rows[0]!.militar_id;
const chaves: { unidade: string; chave: string }[] = [];
const mudar = async (unidade: string, chave: string, valor: 'true' | 'false') => {
  chaves.push({ unidade, chave });
  expect((await api.pedir('admin', 'POST', `/api/unidades/${unidade}/parametros`, { chave, valor, vigencia: '2026-12' })).status).toBe(201);
};
const ligar = (unidade: string, chave: string) => mudar(unidade, chave, 'true');
const comAcumulo = (alocacaoId: string) => api.banco.query('insert into alocacao_acumulo (alocacao_id, modelo_id, funcao_id) values ($1, $2, $3)', [alocacaoId, guarnicao, funcao]);

beforeAll(async () => {
  api = await montarApi();
  outra = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  servico.id = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  servico.a = await inserir(api.banco, 'turno', { servico_id: servico.id, letra: 'A', inicio: '08:00', fim: '20:00' });
  servico.b = await inserir(api.banco, 'turno', { servico_id: servico.id, letra: 'B', inicio: '20:00', fim: '08:00' });
  guarnicao = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: api.ids.secao, nome: 'ABT' });
  funcao = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Auxiliar' });
  await montarSecao('secao', api.ids.secao);
  await montarSecao('outra', outra);
  await montarSecao('gb', api.ids.gb);
});
afterEach(async () => {
  for (const c of chaves) await api.banco.query('delete from parametro where unidade_id = $1 and chave = $2', [c.unidade, c.chave]);
  chaves.length = 0;
  await api.banco.exec('delete from resposta_a_oferta; delete from oferta_de_permuta; delete from alocacao_acumulo; delete from permuta_item; delete from permuta; delete from alocacao');
});
afterAll(async () => {
  await api.fechar();
});

describe('M1: o desfazer com acúmulo e a chave desligada depois da autorização', () => {
  it('desligada no dia do desfazer, recusa com a frase dos acúmulos (e não com "Alguém mexeu…"); ligada, desfaz e o acúmulo volta com o serviço', async () => {
    await criar('AC1', api.ids.secao);
    await criar('AC2', api.ids.secao);
    const a1 = await alocar('AC1', 'secao', api.ids.secao, dia(14));
    const a2 = await alocar('AC2', 'secao', api.ids.secao, dia(15));
    await comAcumulo(a1);
    await ligar(api.ids.secao, ACUMULO);
    const r = await registrar(a1, a2, { comoGestor: 'autorizar' });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    const p = (await r.json()) as Permuta;
    expect(await donoDe(a1)).toBe(militar.AC2);
    // a unidade desliga a chave depois da autorização
    await mudar(api.ids.secao, ACUMULO, 'false');
    const frase = 'Tire os acúmulos na escala antes de desfazer.';
    const conferido = (await (await api.pedir('gestorGb', 'POST', `/api/permutas/${p.id}/desfazer/conferir`, {})).json()) as { pode: boolean; motivo: string | null };
    expect(conferido).toEqual({ pode: false, motivo: frase });
    const recusado = await decidir(p.id, 'desfazer');
    expect(recusado.status).toBe(409);
    expect(await erro(recusado)).toBe(frase);
    expect(await donoDe(a1)).toBe(militar.AC2);
    // com a chave ligada no dia, desfaz, e o acúmulo continua no serviço
    await mudar(api.ids.secao, ACUMULO, 'true');
    const feito = await decidir(p.id, 'desfazer');
    expect(feito.status, JSON.stringify(await feito.clone().json())).toBe(200);
    expect(await donoDe(a1)).toBe(militar.AC1);
    expect((await api.banco.query('select 1 from alocacao_acumulo where alocacao_id = $1', [a1])).rows).toHaveLength(1);
  });

  it('quem mexeu num dos serviços depois da permuta continua recebendo "Alguém mexeu…", com a chave ligada ou não', async () => {
    await criar('MX1', api.ids.secao);
    await criar('MX2', api.ids.secao);
    await criar('MX3', api.ids.secao);
    const a1 = await alocar('MX1', 'secao', api.ids.secao, dia(14));
    const a2 = await alocar('MX2', 'secao', api.ids.secao, dia(15));
    const p = (await (await registrar(a1, a2, { comoGestor: 'autorizar' })).json()) as Permuta;
    // o gestor passa o serviço para um terceiro
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [a1, militar.MX3]);
    const recusado = await decidir(p.id, 'desfazer');
    expect(recusado.status).toBe(409);
    expect(await erro(recusado)).toBe('Alguém mexeu num dos dois serviços depois da permuta. Não dá para desfazer.');
  });
});

describe('M2: os avisos de uma permuta não se repetem', () => {
  it('os dois serviços já passados no mesmo dia: o aviso aparece uma vez, no registro, na lista do militar e no texto guardado', async () => {
    const antonio = await entrarComo(api, { matricula: '101541-2', nome: 'ANTONIO' });
    militar.ANTONIO = antonio.militarId;
    await inserir(api.banco, 'rastreio', { militar_id: antonio.militarId, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-10-01' });
    await criar('COLEGA', api.ids.secao);
    const minha = await alocar('ANTONIO', 'secao', api.ids.secao, dia(1), 'a');
    const dele = await alocar('COLEGA', 'secao', api.ids.secao, dia(1), 'b');
    await ligar(api.ids.secao, 'PERMUTA_PEDIDO_SERVICO_PASSADO');
    const aviso = 'O serviço de 01/12/2026 já passou.';
    // a lista de quem pode trocar
    const lista = (await (await antonio.pedir('GET', `/api/permutas/opcoes/${minha}/lista`)).json()) as ListaDeTroca;
    expect(lista.servicos.find((s) => s.alocacaoId === dele)!.avisos).toEqual([aviso]);
    // o pedido
    const r = await antonio.pedir('POST', '/api/minhas-permutas', { minhaAlocacao: minha, alocacaoDoColega: dele, motivo: 'Consulta médica' });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    const p = (await r.json()) as MinhaPermuta;
    expect(p.avisos).toEqual([aviso]);
    expect((await api.banco.query<{ aviso: string }>('select aviso from permuta where id = $1', [p.id])).rows[0]!.aviso).toBe(aviso);
    const minhas = (await (await antonio.pedir('GET', '/api/minhas-permutas?mes=2026-12')).json()) as MinhaPermuta[];
    expect(minhas.find((x) => x.id === p.id)!.avisos).toEqual([aviso]);
  });
});

describe('M3: o mural não leva serviço que já passou', () => {
  it('publicar um serviço passado é recusado, com a chave do serviço passado ligada ou não; o de depois de hoje publica', async () => {
    const antonio = await entrarComo(api, { matricula: '101542-3', nome: 'ANTONIA' });
    militar.ANTONIA = antonio.militarId;
    await inserir(api.banco, 'rastreio', { militar_id: antonio.militarId, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-10-01' });
    const passado = await alocar('ANTONIA', 'secao', api.ids.secao, dia(3));
    const futuro = await alocar('ANTONIA', 'secao', api.ids.secao, dia(20));
    const publicar = (alocacaoId: string) => antonio.pedir('POST', '/api/minhas-permutas/mural', { alocacaoId, motivo: 'Compromisso de família' });
    const frase = 'Serviço que já passou não vai ao mural.';
    const sem = await publicar(passado);
    expect([sem.status, await erro(sem)]).toEqual([409, frase]);
    await ligar(api.ids.secao, 'PERMUTA_PEDIDO_SERVICO_PASSADO');
    const com = await publicar(passado);
    expect([com.status, await erro(com)]).toEqual([409, frase]);
    expect((await publicar(futuro)).status).toBe(201);
  });
});

describe('M4: a permuta entre seções aparece nas listas das duas seções', () => {
  it('a seção e a 2ª SB a veem (e a unidade de cima, uma vez só); só a gestão de cima decide', async () => {
    await criar('SC1', api.ids.secao);
    await criar('OT1', outra);
    await criar('DENTRO1', api.ids.secao);
    await criar('DENTRO2', api.ids.secao);
    const a1 = await alocar('SC1', 'secao', api.ids.secao, dia(10));
    const a2 = await alocar('OT1', 'outra', outra, dia(11));
    await ligar(api.ids.gb, SECOES);
    const r = await registrar(a1, a2);
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    const p = (await r.json()) as Permuta;
    // uma permuta só da 1ª SB não aparece na lista da 2ª SB
    const dentro = (await (await registrar(await alocar('DENTRO1', 'secao', api.ids.secao, dia(12)), await alocar('DENTRO2', 'secao', api.ids.secao, dia(13)))).json()) as Permuta;
    const ids = async (unidade: string, quem: Quem) => ((await (await api.pedir(quem, 'GET', `/api/unidades/${unidade}/permutas?mes=2026-12`)).json()) as Permuta[]).map((x) => x.id);
    expect((await ids(api.ids.secao, 'escalante')).sort()).toEqual([p.id, dentro.id].sort());
    expect(await ids(outra, 'gestorGb')).toEqual([p.id]);
    expect(await ids(api.ids.gb, 'gestorGb')).toEqual([p.id]);
    // o escalante da seção vê, mas só o gestor da unidade da permuta (a de cima) autoriza e recusa
    expect((await decidir(p.id, 'autorizar', {}, 'escalante')).status).toBe(403);
    expect((await decidir(p.id, 'recusar', { motivo: 'Não vai dar' }, 'escalante')).status).toBe(403);
    const autorizada = await decidir(p.id, 'autorizar');
    expect(autorizada.status, JSON.stringify(await autorizada.clone().json())).toBe(200);
    expect(await donoDe(a1)).toBe(militar.OT1);
    expect((await decidir(p.id, 'desfazer', {}, 'escalante')).status).toBe(403);
    // autorizada, continua nas listas das duas seções
    expect((await ids(api.ids.secao, 'escalante')).includes(p.id)).toBe(true);
    expect(await ids(outra, 'gestorGb')).toEqual([p.id]);
  });
});

describe('M6: o rótulo das permutas entre serviços diferentes', () => {
  it('a chave tem o rótulo e a descrição novos, e o padrão de sempre (desligada)', async () => {
    const r = await api.pedir('admin', 'GET', `/api/unidades/${api.ids.secao}/parametros`);
    expect(r.status).toBe(200);
    const p = ((await r.json()) as { chave: string; rotulo: string; descricao: string; valor: boolean; origem: string }[]).find((x) => x.chave === 'PERMUTA_SERVICOS_DIFERENTES')!;
    expect(p.rotulo).toBe('Permitir permutas entre serviços diferentes?');
    expect(p.descricao).toBe('Desligado, só se troca o mesmo serviço (um Pronto por outro Pronto). Ligado, também se troca, por exemplo, um JES por um Pronto. A duração segue a regra das durações diferentes.');
    expect([p.valor, p.origem]).toEqual([false, 'padrao']);
  });
});

describe('M7: o escalante da unidade de cima, sem a gestão dela', () => {
  it('não registra nem confere entre seções (403), e abre as opções com "Unidades subordinadas" só com a própria seção (200)', async () => {
    await criar('E1', api.ids.secao);
    await criar('E2', outra);
    const a1 = await alocar('E1', 'secao', api.ids.secao, dia(21));
    const a2 = await alocar('E2', 'outra', outra, dia(22));
    await ligar(api.ids.gb, SECOES);
    const cima = await entrarComo(api, { matricula: '101543-4', nome: 'ESCALANTEGB', nivel: { papel: 'escalante', unidadeId: api.ids.gb } });
    const corpo = { alocacaoA: a1, alocacaoB: a2, motivo: 'Troca combinada entre as seções' };
    expect((await cima.pedir('POST', '/api/permutas', corpo)).status).toBe(403);
    expect((await cima.pedir('POST', '/api/permutas', { ...corpo, comoGestor: 'so-registrar' })).status).toBe(403);
    expect((await cima.pedir('POST', '/api/permutas/conferir', { alocacaoA: a1, alocacaoB: a2 })).status).toBe(403);
    expect(await donoDe(a1)).toBe(militar.E1);
    // as opções: a Grade manda a unidade de cima; sem a gestão dela, ela é ignorada, e a lista é a da seção (o uso de hoje)
    const opcoes = await cima.pedir('GET', `/api/permutas/opcoes?alocacaoId=${a1}&unidade=${api.ids.gb}`);
    expect(opcoes.status, await opcoes.clone().text()).toBe(200);
    expect(((await opcoes.json()) as OpcoesDaPermuta).some((o) => o.alocacaoId === a2)).toBe(false);
  });
});
