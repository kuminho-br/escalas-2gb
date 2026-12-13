import { MSG_BLOCO_DE_PJES, MSG_DESCANSO_DO_PJES, type Candidatos } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.108 (RN-24 refeita): depois de um PJES, o Pronto, o Saldo e os outros ordinários só começam 12h ou mais depois do fim dele; outro PJES vem colado, num bloco de no máximo 24h, ou só
// depois de 12h. A regra é fixa: o parâmetro "Permitir PJES antes do Pronto ou do Saldo?" saiu. Cenário fictício: na 1ª SB, o JES (PJES, 08h às 20h), o JES Noite (PJES, 20h às 08h),
// o Pronto (08h às 20h) e a Madrugada (ordinário, 02h às 08h), numa escala só; na 2ª SB, um JES dela.
let api: ApiDeTeste;
let escalaId: string;
let escalaDaOutra: string;
const servico: Record<string, { id: string; turno: string }> = {};
const militar: Record<string, string> = {};
const secao = () => `/api/unidades/${api.ids.secao}`;
const proximoMes = (mes: string) => {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
};
const mes = proximoMes(hojeRecife().slice(0, 7));
const seguinte = proximoMes(mes);
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const ultimoDoMes = (() => {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return dia(new Date(Date.UTC(a, m, 0)).getUTCDate());
})();

const criarMilitar = async (nome: string, n: number) => {
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `108${700 + n}-${n}`, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: true, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
};
const alocar = (nome: string, servicoNome: string, data: string, escala = escalaId) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]!.turno, data, origem: 'manual' });
const escalar = (nome: string, servicoNome: string, data: string) =>
  api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar[nome], data, turnoId: servico[servicoNome]!.turno, guarnicaoId: null, funcaoId: null });
const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;

beforeAll(async () => {
  api = await montarApi();
  for (const [nome, tipo, inicio, fim] of [['JES', 'pjes', '08:00', '20:00'], ['JES Noite', 'pjes', '20:00', '08:00'], ['Pronto', 'ordinario', '08:00', '20:00'], ['Madrugada', 'ordinario', '02:00', '08:00']] as const) {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B' });
    servico[nome] = { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio, fim }) };
  }
  escalaId = ((await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: ['JES', 'JES Noite', 'Pronto', 'Madrugada'].map((n) => servico[n]!.id) })).status).toBe(200);
  // o PJES só se escala com cota
  for (const m of [mes, seguinte]) {
    for (const n of ['JES', 'JES Noite']) expect((await api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes: m, servicoId: servico[n]!.id, quantidade: 30, prioridade: 1 })).status).toBe(201);
  }
  // a 2ª SB, ao lado, com um JES dela (o choque olha todas as unidades, RN-23)
  const outra = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  const id = await inserir(api.banco, 'servico', { unidade_id: outra, nome: 'JES', tipo: 'pjes', cor: '#2F8F5B' });
  servico['JES da 2ª SB'] = { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '08:00', fim: '20:00' }) };
  escalaDaOutra = ((await (await api.pedir('admin', 'POST', `/api/unidades/${outra}/escalas`, { nome: 'Extra 2ª SB' })).json()) as { id: string }).id;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escalaDaOutra}/servicos`, { servicoIds: [id] })).status).toBe(200);
  for (const [nome, n] of [['ALFA', 1], ['BRAVO', 2], ['CHARLIE', 3], ['DELTA', 4], ['ECHO', 5], ['FOXTROT', 6], ['GOLF', 7]] as const) await criarMilitar(nome, n);
});
afterAll(async () => {
  await api.fechar();
});

const grade = async () => (await api.pedir('escalante', 'GET', `${secao()}/grade/${mes}`)).json() as Promise<{ grupos: { linhas: { militarId: string; paresDeChoque: { de: string; ate: string }[]; choques: string[] }[] }[] }>;
const linhaDe = async (nome: string) => (await grade()).grupos.flatMap((g) => g.linhas).find((l) => l.militarId === militar[nome])!;

describe('o descanso depois do PJES (6.108)', () => {
  it('Pronto às 02h depois do JES até as 20h da véspera: recusado, com a frase do descanso, e nada é gravado', async () => {
    await alocar('ALFA', 'JES', dia(5));
    const r = await escalar('ALFA', 'Madrugada', dia(6));
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe(MSG_DESCANSO_DO_PJES);
    expect((await api.banco.query('select 1 from alocacao where militar_id = $1 and data = $2::date', [militar.ALFA, dia(6)])).rows).toHaveLength(0);
  });

  it('o Pronto às 08h do dia seguinte (12h depois do JES): aceito', async () => {
    expect((await escalar('ALFA', 'Pronto', dia(6))).status).toBe(201);
  });

  it('JES colado em JES (bloco de 24h): aceito; o terceiro colado (36h): recusado, com a frase do bloco (Review Focus 1)', async () => {
    await alocar('BRAVO', 'JES', dia(8));
    const segundo = await escalar('BRAVO', 'JES Noite', dia(8));
    expect(segundo.status, JSON.stringify(await segundo.clone().json())).toBe(201);
    const terceiro = await escalar('BRAVO', 'JES', dia(9));
    expect(terceiro.status).toBe(409);
    expect(await erro(terceiro)).toBe(MSG_BLOCO_DE_PJES);
  });

  it('o JES posto antes de um par já colado (o bloco passa de 24h) também é recusado, com a frase do bloco', async () => {
    await alocar('GOLF', 'JES Noite', dia(24));
    await alocar('GOLF', 'JES', dia(25));
    const r = await escalar('GOLF', 'JES', dia(24));
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe(MSG_BLOCO_DE_PJES);
  });

  it('a lista "Escolher militar" da Madrugada põe quem tirou JES na véspera entre os em choque, com o descanso', async () => {
    await alocar('CHARLIE', 'JES', dia(10));
    const r = await api.pedir('escalante', 'GET', `/api/escalas/${escalaId}/mes/${mes}/candidatos?data=${dia(11)}&inicio=02:00&fim=08:00`);
    expect(r.status).toBe(200);
    const c = (await r.json()) as Candidatos;
    expect(c.aptos.map((x) => x.militarId)).not.toContain(militar.CHARLIE);
    const ele = c.emChoque.find((x) => x.militarId === militar.CHARLIE)!;
    expect(ele.servicos.map((s) => s.choque)).toEqual([expect.objectContaining({ tipo: 'alocacao', servico: 'JES', data: dia(10), descanso: 'descanso' })]);
  });

  it('na troca de militar, quem só tem o descanso curto aparece em "Em choque", com o descanso, e não conta mais como "de fora" (6.174.1)', async () => {
    // a vaga é a Madrugada do dia 11; quem está nela é DELTA. CHARLIE tem o JES do dia 10, que termina às 20h
    const incumbente = await alocar('DELTA', 'Madrugada', dia(11));
    const r = await api.pedir('escalante', 'GET', `/api/alocacoes/${incumbente}/trocas`);
    expect(r.status).toBe(200);
    const trocas = (await r.json()) as { livres: { fora: { motivo: string; quantidade: number }[]; emChoque: { nomeGuerra: string; servicos: { choque: unknown }[] }[] } };
    const charlie = trocas.livres.emChoque.find((c) => c.nomeGuerra === 'CHARLIE')!;
    expect(charlie.servicos.map((s) => s.choque)).toEqual([expect.objectContaining({ tipo: 'alocacao', servico: 'JES', descanso: 'descanso' })]);
    expect(trocas.livres.fora.map((f) => f.motivo)).not.toContain(MSG_DESCANSO_DO_PJES);
  });

  it('o dado já gravado que fere a regra fica em vermelho na Grade, nos dois dias', async () => {
    await alocar('ECHO', 'JES', dia(14));
    await alocar('ECHO', 'Madrugada', dia(15));
    const linha = await linhaDe('ECHO');
    expect(linha.paresDeChoque).toContainEqual({ de: dia(14), ate: dia(15) });
    expect(linha.choques).toEqual(expect.arrayContaining([dia(14), dia(15)]));
  });

  it('o painel do dia diz o descanso curto, com os dois serviços', async () => {
    const r = await api.pedir('escalante', 'GET', `${secao()}/grade/${mes}/militares/${militar.ECHO}/dias/${dia(15)}`);
    expect(r.status).toBe(200);
    const painel = (await r.json()) as { choques: string[] };
    expect(painel.choques).toHaveLength(1);
    expect(painel.choques[0]).toMatch(/^Menos de 12h de descanso depois do PJES: JES A \(.*\) do dia [\d/]+ e Madrugada A \(.*\)$/);
  });

  it('o JES lançado na 2ª SB também conta (Review Focus 2)', async () => {
    await alocar('FOXTROT', 'JES da 2ª SB', dia(17), escalaDaOutra);
    const r = await escalar('FOXTROT', 'Madrugada', dia(18));
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe(MSG_DESCANSO_DO_PJES);
  });

  it('a virada do mês: o JES Noite do último dia e o Pronto das 08h do dia 1º: recusado (Review Focus 4)', async () => {
    await alocar('FOXTROT', 'JES Noite', ultimoDoMes);
    const r = await escalar('FOXTROT', 'Pronto', `${seguinte}-01`);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe(MSG_DESCANSO_DO_PJES);
  });
});

describe('o parâmetro saiu (6.108)', () => {
  it('Regras do processo não oferecem mais "Permitir PJES antes do Pronto ou do Saldo?", e gravá-lo é recusado', async () => {
    const r = await api.pedir('escalante', 'GET', `${secao()}/parametros?mes=${mes}`);
    expect(((await r.json()) as { chave: string }[]).map((p) => p.chave)).not.toContain('PERMITIR_PJES_ANTES_DO_PRONTO');
    expect((await api.pedir('admin', 'POST', `${secao()}/parametros`, { chave: 'PERMITIR_PJES_ANTES_DO_PRONTO', valor: 'true', vigencia: mes })).status).toBeGreaterThanOrEqual(400);
  });

  it('o valor "Sim" já gravado no banco não libera nada: a regra é fixa', async () => {
    await api.banco.query("insert into parametro (unidade_id, chave, valor, vigencia_desde) values ($1, 'PERMITIR_PJES_ANTES_DO_PRONTO', 'true', $2::date)", [api.ids.secao, `${mes}-01`]);
    await alocar('ALFA', 'JES', dia(20));
    const r = await escalar('ALFA', 'Madrugada', dia(21));
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe(MSG_DESCANSO_DO_PJES);
  });
});
