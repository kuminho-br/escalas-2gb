import { mesPorExtenso, type Cota } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.81, Tarefa 1: o "Desfazer" que põe um serviço de volta confere a cota (antes passava dela: 11 de 10). Cenário fictício (D7): uma seção com JES (PJES) e Pronto
// (ordinário) numa escala só, o modelo ABT vinculado à faixa 08h–20h, e três militares voluntários PJES. Tudo no mês seguinte, para não cair no passado.
let api: ApiDeTeste;
let escalaId: string;
let abt: string;
let funcao: string;
const servico: Record<string, { id: string; turno: string }> = {};
const militar: Record<string, string> = {};
const secao = () => `/api/unidades/${api.ids.secao}`;
const proximoMes = (mes: string) => {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
};
const mes = proximoMes(hojeRecife().slice(0, 7));
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const FRASE = `Não dá para desfazer: a cota de JES em ${mesPorExtenso(mes)} acabou.`;

const alocar = (nome: string, servicoNome: string, data: string, guarnicaoId: string | null = null) =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome], escala_id: escalaId, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]!.turno, data,
    guarnicao_id: guarnicaoId, funcao_id: guarnicaoId ? funcao : null, origem: 'manual',
  });
const criarCota = async (quantidade: number): Promise<Cota> => {
  const r = await api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes, servicoId: servico.JES!.id, quantidade, prioridade: 1 });
  expect(r.status).toBe(201);
  return r.json();
};
const remover = async (alocacaoId: string): Promise<string> => {
  const r = await api.pedir('escalante', 'DELETE', `/api/alocacoes/${alocacaoId}`);
  expect(r.status).toBe(200);
  return ((await r.json()) as { remocaoId: string }).remocaoId;
};
const desfazerRemocao = (remocaoId: string) => api.pedir('escalante', 'POST', `/api/remocoes/${remocaoId}/desfazer`);
const alocacoesDe = async (nome: string, data: string) => (await api.banco.query('select 1 from alocacao where militar_id = $1 and data = $2::date', [militar[nome], data])).rows.length;
const remocoesDe = async (nome: string, data: string) => (await api.banco.query('select 1 from remocao where militar_id = $1 and data = $2::date', [militar[nome], data])).rows.length;

beforeAll(async () => {
  api = await montarApi();
  funcao = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  for (const [nome, tipo] of [['Pronto', 'ordinario'], ['JES', 'pjes']] as const) {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B' });
    // o Pronto começa uma hora antes do JES: bate com ele sem ser o mesmo horário (o mesmo horário é "já escalado", e não choque)
    servico[nome] = { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: nome === 'Pronto' ? '07:00' : '08:00', fim: nome === 'Pronto' ? '19:00' : '20:00' }) };
  }
  escalaId = ((await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: [servico.Pronto!.id, servico.JES!.id] })).status).toBe(200);
  const modelo = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: mes, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: funcao, minimo: 1, maximo: 5, cnhExigida: null }] },
  });
  abt = ((await modelo.json()) as { id: string }).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/vinculos/${mes}`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }] })).status).toBe(200);
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  for (const [i, nome] of ['ALFA', 'BRAVO', 'CHARLIE'].entries()) {
    militar[nome] = await inserir(api.banco, 'militar', { matricula: `100${850 + i}-${i}`, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: true, de_teste: true });
    await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
  }
});
beforeEach(async () => {
  // cada teste parte de um mês sem nada escalado, removido nem cadastrado de cota
  await api.banco.query('delete from alocacao where escala_id = $1', [escalaId]);
  await api.banco.query('delete from remocao where escala_id = $1', [escalaId]);
  await api.banco.query('delete from cota where unidade_id = $1', [api.ids.secao]);
  await api.banco.query('delete from meta_dia where unidade_id = $1', [api.ids.secao]);
});
afterAll(async () => {
  await api.fechar();
});

describe('o "Desfazer" da remoção confere a cota', () => {
  it('remover e desfazer com a cota livre volta o serviço', async () => {
    await criarCota(2);
    const remocaoId = await remover(await alocar('ALFA', 'JES', dia(5)));
    expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
    const r = await desfazerRemocao(remocaoId);
    expect(r.status).toBe(200);
    expect(await alocacoesDe('ALFA', dia(5))).toBe(1);
    expect(await remocoesDe('ALFA', dia(5))).toBe(0);
  });

  it('remover, outro militar ocupa a cota, desfazer é recusado com "Não dá para desfazer: a cota de JES em dezembro de 2026 acabou." (mês por extenso)', async () => {
    await criarCota(1);
    const remocaoId = await remover(await alocar('ALFA', 'JES', dia(5)));
    await alocar('BRAVO', 'JES', dia(6));
    const r = await desfazerRemocao(remocaoId);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(FRASE);
    // nada mudou: o militar continua fora, e a remoção continua lá para quem aumentar a cota e tentar de novo
    expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
    expect(await remocoesDe('ALFA', dia(5))).toBe(1);
  });

  it('o dia com máximo também recusa o Desfazer', async () => {
    const cota = await criarCota(5);
    expect((await api.pedir('escalante', 'PUT', `/api/cotas/${cota.id}/dias`, { dias: [{ data: dia(5), minimo: 1, maximo: 1 }] })).status).toBe(200);
    const remocaoId = await remover(await alocar('ALFA', 'JES', dia(5)));
    await alocar('BRAVO', 'JES', dia(5));
    const r = await desfazerRemocao(remocaoId);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(FRASE);
    expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
  });

  it('ordinário: desfazer não confere cota', async () => {
    // o Pronto não tem cota cadastrada, e o Desfazer funciona como antes
    const remocaoId = await remover(await alocar('ALFA', 'Pronto', dia(5)));
    const r = await desfazerRemocao(remocaoId);
    expect(r.status).toBe(200);
    expect(await alocacoesDe('ALFA', dia(5))).toBe(1);
  });
});

describe('o "Desfazer" da resolução de choque confere a cota', () => {
  it('tirar o JES de lá para escalar o Pronto e desfazer, com a cota do JES ocupada por outro, é recusado e nada muda', async () => {
    await criarCota(1);
    const jes = await alocar('ALFA', 'JES', dia(5));
    // o Pronto bate com o JES: o escalante pede "tirar de lá e escalar aqui"
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar.ALFA, data: dia(5), turnoId: servico.Pronto!.turno, guarnicaoId: null, funcaoId: null, resolverChoque: { alocacaoId: jes } });
    expect(r.status).toBe(201);
    const feito = (await r.json()) as { desfazer: unknown };
    await alocar('BRAVO', 'JES', dia(6));
    const d = await api.pedir('escalante', 'POST', '/api/resolucoes/desfazer', feito.desfazer);
    expect(d.status).toBe(409);
    expect((await d.json()).erro).toBe(FRASE);
    // nada mudou: o Pronto continua, e o JES continua fora
    const servicosDe = (await api.banco.query<{ servico_id: string }>('select servico_id from alocacao where militar_id = $1 and data = $2::date', [militar.ALFA, dia(5)])).rows.map((x) => x.servico_id);
    expect(servicosDe).toEqual([servico.Pronto!.id]);
  });
});

describe('o "Desfazer" da desativação confere a cota', () => {
  const gravarDia = (data: string) => api.pedir('escalante', 'PUT', `${secao()}/meta-do-dia/${data}`, { guarnicoes: [abt] });
  const desativar = (data: string) => api.pedir('escalante', 'POST', `${secao()}/meta-do-dia/${data}/desativar`, { guarnicaoId: abt });
  const desfazer = (data: string, corpo: unknown) => api.pedir('escalante', 'POST', `${secao()}/meta-do-dia/${data}/desfazer-desativacao`, corpo);

  it('desfazer a desativação com a cota livre devolve o militar à guarnição', async () => {
    await criarCota(2);
    expect((await gravarDia(dia(5))).status).toBe(200);
    await alocar('ALFA', 'JES', dia(5), abt);
    const c = (await (await desativar(dia(5))).json()) as { desfazer: { alocacoes: unknown[] } };
    expect(c.desfazer.alocacoes).toHaveLength(1);
    expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
    const r = await desfazer(dia(5), c.desfazer);
    expect(r.status).toBe(200);
    expect(await alocacoesDe('ALFA', dia(5))).toBe(1);
  });

  it('desativação com dois militares e cota para um só: o Desfazer recusa e não volta nenhum dos dois', async () => {
    await criarCota(2);
    expect((await gravarDia(dia(5))).status).toBe(200);
    await alocar('ALFA', 'JES', dia(5), abt);
    await alocar('BRAVO', 'JES', dia(5), abt);
    const c = (await (await desativar(dia(5))).json()) as { desfazer: { alocacoes: unknown[] } };
    expect(c.desfazer.alocacoes).toHaveLength(2);
    // enquanto isso, outro militar ocupou uma das duas vagas da cota
    await alocar('CHARLIE', 'JES', dia(6));
    const r = await desfazer(dia(5), c.desfazer);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(FRASE);
    expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
    expect(await alocacoesDe('BRAVO', dia(5))).toBe(0);
    expect((await (await api.pedir('escalante', 'GET', `${secao()}/meta-do-dia/${dia(5)}`)).json()).guarnicoes).toEqual([]);
  });

  it('desfazer a desativação de uma guarnição que passaria da cota é recusado', async () => {
    await criarCota(1);
    expect((await gravarDia(dia(5))).status).toBe(200);
    await alocar('ALFA', 'JES', dia(5), abt);
    const c = (await (await desativar(dia(5))).json()) as { desfazer: { alocacoes: unknown[] } };
    expect(c.desfazer.alocacoes).toHaveLength(1);
    // enquanto isso, outro militar ocupou a cota inteira
    await alocar('BRAVO', 'JES', dia(6));
    const r = await desfazer(dia(5), c.desfazer);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(FRASE);
    // nada voltou: nem o militar, nem a guarnição na meta do dia
    expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
    expect((await (await api.pedir('escalante', 'GET', `${secao()}/meta-do-dia/${dia(5)}`)).json()).guarnicoes).toEqual([]);
  });
});
