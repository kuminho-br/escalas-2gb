import type { OpcoesDaPermuta } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.85.1, Task 2: as opções de troca de um serviço para a Grade (cada serviço do mês, com o motivo de quem não pode). Cenário fictício (D7), dezembro de 2026: escala Ordinário com Pronto (A 08–20, B 20–08),
// JES (A 08–20), Bioma (diária, A 08–16) e Expediente (A 08–14, sem escala); guarnição ABT com Motorista e Combatente.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

let api: ApiDeTeste;
let escala: string;
let abt: string;
let combatente: string;
let motorista: string;
const servico: Record<string, { id: string; a: string; b?: string }> = {};
const militar: Record<string, string> = {};
const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;

const servicoComTurnos = async (nome: string, tipo: string, turnos: [string, string, string][]) => {
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B' });
  const ids: Record<string, string> = {};
  for (const [letra, inicio, fim] of turnos) ids[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
  servico[nome] = { id, a: ids.a!, b: ids.b };
};
const alocar = (nome: string, servicoNome: string, letra: 'a' | 'b', data: string, funcao: string | null = combatente, escalaId: string | null = escala) =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome], escala_id: escalaId, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]![letra]!, data,
    guarnicao_id: escalaId && funcao ? abt : null, funcao_id: escalaId ? funcao : null, origem: 'manual',
  });
const opcoes = (id: string, quem: 'escalante' | 'semPapel' | 'gestorGb' = 'escalante') => api.pedir(quem, 'GET', `/api/permutas/opcoes?alocacaoId=${id}`);
const lista = async (id: string) => {
  const r = await opcoes(id);
  expect(r.status).toBe(200);
  return (await r.json()) as OpcoesDaPermuta;
};
const motivoDe = (l: OpcoesDaPermuta, id: string) => {
  const x = l.find((o) => o.alocacaoId === id);
  expect(x, `a alocação ${id} devia estar na lista`).toBeDefined();
  return x!.motivo;
};
const ligar = async (chave: string) => expect((await api.pedir('admin', 'POST', `${secao()}/parametros`, { chave, valor: 'true', vigencia: '2026-12' })).status).toBe(201);

beforeAll(async () => {
  api = await montarApi();
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  await servicoComTurnos('Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  await servicoComTurnos('JES', 'pjes', [['A', '08:00', '20:00']]);
  await servicoComTurnos('Bioma', 'diaria', [['A', '08:00', '16:00']]);
  await servicoComTurnos('Expediente', 'ordinario', [['A', '08:00', '14:00']]);
  const g = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: '2026-11',
    versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: 'D' }, { funcaoId: combatente, minimo: 1, maximo: 3, cnhExigida: null }] },
  });
  abt = (await g.json()).id;
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.Pronto!.id, servico.JES!.id, servico.Bioma!.id] })).status).toBe(200);
  const alfa = await inserir(api.banco, 'equipe', { unidade_id: api.ids.secao, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  for (const [k, n] of ['A', 'B', 'C', 'D', 'E'].entries()) {
    militar[n] = await inserir(api.banco, 'militar', { matricula: `10098${k}-${k + 1}`, posto_grad_id: sd, nome_guerra: n, motorista: false, cnh: [], voluntario_pjes: true });
    await inserir(api.banco, 'rastreio', { militar_id: militar[n], unidade_id: api.ids.secao, equipe_id: alfa, jornada: 'pronto', desde: '2026-10-01' });
  }
});
afterAll(async () => {
  await api.fechar();
});

describe('as opções de troca de um serviço', () => {
  it('mesmo serviço e duração acendem; serviço diferente vem com "Serviço diferente." quando o parâmetro está desligado', async () => {
    const escolhido = await alocar('A', 'Pronto', 'a', dia(3));
    const igual = await alocar('B', 'Pronto', 'a', dia(4));
    const noturno = await alocar('C', 'Pronto', 'b', dia(5));
    const jes = await alocar('D', 'JES', 'a', dia(6));
    const l = await lista(escolhido);
    expect(motivoDe(l, igual)).toBeNull();
    expect(motivoDe(l, noturno)).toBeNull();
    expect(motivoDe(l, jes)).toBe('Serviço diferente.');
    // o próprio serviço não vem na lista
    expect(l.find((o) => o.alocacaoId === escolhido)).toBeUndefined();
  });

  it('com o parâmetro de serviços ligado, serviço diferente de mesma duração acende; duração diferente nunca', async () => {
    const escolhido = await alocar('A', 'Pronto', 'a', dia(8));
    const jes = await alocar('D', 'JES', 'a', dia(9));
    const curta = await alocar('E', 'Bioma', 'a', dia(10));
    await ligar('PERMUTA_SERVICOS_DIFERENTES');
    const l = await lista(escolhido);
    expect(motivoDe(l, jes)).toBeNull();
    expect(motivoDe(l, curta)).toBe('Duração diferente.');
  });

  it('função diferente segue o parâmetro de funções', async () => {
    const escolhido = await alocar('A', 'Pronto', 'a', dia(12));
    const semFuncao = await alocar('B', 'Pronto', 'a', dia(13), null);
    const outraFuncao = await alocar('C', 'Pronto', 'a', dia(14), motorista);
    expect(motivoDe(await lista(escolhido), semFuncao)).toBe('Função diferente.');
    expect(motivoDe(await lista(escolhido), outraFuncao)).toBe('Função diferente.');
    await ligar('PERMUTA_FUNCOES_DIFERENTES');
    const l = await lista(escolhido);
    expect(motivoDe(l, semFuncao)).toBeNull();
    expect(motivoDe(l, outraFuncao)).toBeNull();
  });

  it('quem já está numa permuta vem com "Já está numa permuta."; o acúmulo vem com "Tem acúmulo."', async () => {
    const escolhido = await alocar('A', 'Pronto', 'a', dia(16));
    const ocupada = await alocar('B', 'Pronto', 'a', dia(17));
    const par = await alocar('C', 'Pronto', 'a', dia(18));
    const comAcumulo = await alocar('D', 'Pronto', 'a', dia(19));
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: comAcumulo, guarnicao_id: abt, funcao_id: motorista });
    expect((await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: ocupada, alocacaoB: par, motivo: 'Troca combinada' })).status).toBe(201);
    const l = await lista(escolhido);
    expect(motivoDe(l, ocupada)).toBe('Já está numa permuta.');
    expect(motivoDe(l, par)).toBe('Já está numa permuta.');
    expect(motivoDe(l, comAcumulo)).toBe('Tem acúmulo.');
  });

  it('o mesmo militar vem com "O mesmo militar."', async () => {
    const escolhido = await alocar('A', 'Pronto', 'a', dia(21));
    const dele = await alocar('A', 'Pronto', 'b', dia(22));
    expect(motivoDe(await lista(escolhido), dele)).toBe('O mesmo militar.');
  });

  it('só traz as alocações das escalas da unidade, no mês do serviço escolhido', async () => {
    const escolhido = await alocar('A', 'Pronto', 'a', dia(23));
    const doMes = await alocar('B', 'Pronto', 'a', dia(24));
    const deOutroMes = await alocar('B', 'Pronto', 'a', '2027-01-05');
    const l = await lista(escolhido);
    expect(l.map((o) => o.alocacaoId)).toContain(doMes);
    expect(l.map((o) => o.alocacaoId)).not.toContain(deOutroMes);
  });

  it('o expediente escolhido dá 409; o serviço que está numa permuta ou tem acúmulo também, com o motivo', async () => {
    const exp = await alocar('A', 'Expediente', 'a', dia(25), null, null);
    const r = await opcoes(exp);
    expect(r.status).toBe(409);
    expect(((await r.json()) as { erro: string }).erro).toBe('Expediente não entra em permuta.');
    const a = await alocar('A', 'Pronto', 'a', dia(26));
    const b = await alocar('B', 'Pronto', 'a', dia(27));
    expect((await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: a, alocacaoB: b, motivo: 'Troca combinada' })).status).toBe(201);
    const presa = await opcoes(a);
    expect(presa.status).toBe(409);
    expect(((await presa.json()) as { erro: string }).erro).toBe('Já está numa permuta.');
    const c = await alocar('C', 'Pronto', 'a', dia(28));
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: c, guarnicao_id: abt, funcao_id: motorista });
    const acum = await opcoes(c);
    expect(acum.status).toBe(409);
    expect(((await acum.json()) as { erro: string }).erro).toBe('Tem acúmulo.');
  });

  it('só quem escala na unidade consulta: 403 para quem não tem nível; id inválido ou que não existe', async () => {
    const escolhido = await alocar('A', 'Pronto', 'a', dia(29));
    expect((await opcoes(escolhido, 'semPapel')).status).toBe(403);
    expect((await opcoes('x')).status).toBe(400);
    expect((await opcoes('00000000-0000-4000-8000-000000000000')).status).toBe(404);
  });
});
