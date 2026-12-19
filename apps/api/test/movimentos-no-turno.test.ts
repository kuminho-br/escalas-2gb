import { MAX_MOVIMENTOS, MAX_TURNOS_DO_TRECHO, MSG_BLOCO_DIFERENTE, Movimentos } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.76, Task 1: POST /alocacoes/movimentos (dar função arrastando). Cenário fictício (D7), dezembro de 2026: escala Ordinário com o serviço Pronto (A 08–20, B 20–08);
// ABT (Motorista CNH D, 1 vaga; Combatente, 1 a 2 vagas) nas duas faixas e ASU (Combatente, 1 vaga) só na faixa 08–20. Cada teste usa o seu dia.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

let api: ApiDeTeste;
let escala: string;
let abt: string;
let asu: string;
let motorista: string;
let combatente: string;
let pronto: { id: string; a: string; b: string };
const militar: Record<string, string> = {};
const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;

type Vaga = { guarnicaoId: string; funcaoId: string } | null;
const abtMotorista = () => ({ guarnicaoId: abt, funcaoId: motorista });
const abtCombatente = () => ({ guarnicaoId: abt, funcaoId: combatente });
const asuCombatente = () => ({ guarnicaoId: asu, funcaoId: combatente });

const alocar = (nome: string, data: string, vaga: Vaga = null, letra: 'a' | 'b' = 'a') =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome], escala_id: escala, servico_id: pronto.id, turno_id: pronto[letra], data,
    guarnicao_id: vaga?.guarnicaoId ?? null, funcao_id: vaga?.funcaoId ?? null, origem: 'manual',
  });
const mov = (alocacaoId: string, de: Vaga, para: Vaga) => ({ alocacaoId, de, para });
const mover = (movimentos: unknown[], quem: 'escalante' | 'semPapel' = 'escalante', extra: object = {}) => api.pedir(quem, 'POST', '/api/alocacoes/movimentos', { movimentos, ...extra });
const posicao = async (id: string) => {
  const l = (await api.banco.query<{ guarnicao_id: string | null; funcao_id: string | null }>('select guarnicao_id, funcao_id from alocacao where id = $1', [id])).rows[0]!;
  return l.guarnicao_id ? { guarnicaoId: l.guarnicao_id, funcaoId: l.funcao_id } : null;
};

beforeAll(async () => {
  api = await montarApi();
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  const sid = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  pronto = {
    id: sid,
    a: await inserir(api.banco, 'turno', { servico_id: sid, letra: 'A', inicio: '08:00', fim: '20:00' }),
    b: await inserir(api.banco, 'turno', { servico_id: sid, letra: 'B', inicio: '20:00', fim: '08:00' }),
  };
  const g = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: '2026-12',
    versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: 'D' }, { funcaoId: combatente, minimo: 1, maximo: 2, cnhExigida: null }] },
  });
  abt = (await g.json()).id;
  const g2 = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ASU', vigencia: '2026-12',
    versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: combatente, minimo: 1, maximo: 1, cnhExigida: null }] },
  });
  asu = (await g2.json()).id;
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [pronto.id] })).status).toBe(200);
  const v = await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/2026-12`, {
    itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }, { guarnicaoId: abt, inicio: '20:00', fim: '08:00' }, { guarnicaoId: asu, inicio: '08:00', fim: '20:00' }],
  });
  expect(v.status).toBe(200);
  const alfa = await inserir(api.banco, 'equipe', { unidade_id: api.ids.secao, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  let seq = 0;
  for (const [nome, cnh] of [['A', ['E']], ['B', ['E']], ['C', ['E']], ['D', ['E']], ['E', ['E']], ['SEMCNH', ['B']], ['F', ['E']], ['G', ['E']]] as [string, string[]][]) {
    seq++;
    const id = await inserir(api.banco, 'militar', { matricula: `100${String(500 + seq).padStart(3, '0')}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, motorista: cnh.length > 0, cnh });
    militar[nome] = id;
    await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, equipe_id: alfa, jornada: 'pronto', desde: '2026-11-01' });
  }
});
afterAll(async () => {
  await api.fechar();
});

describe('mover no turno (6.76)', () => {
  it('do turno sem função para uma vaga vazia', async () => {
    const id = await alocar('A', dia(1));
    const r = await mover([mov(id, null, asuCombatente())]);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ escalaId: escala, mes: '2026-12' });
    expect(await posicao(id)).toEqual(asuCombatente());
  });

  it('de uma vaga para outra do mesmo turno', async () => {
    const id = await alocar('A', dia(2), asuCombatente());
    expect((await mover([mov(id, asuCombatente(), abtCombatente())])).status).toBe(200);
    expect(await posicao(id)).toEqual(abtCombatente());
  });

  it('de uma vaga de volta para sem função, no mesmo turno', async () => {
    const id = await alocar('A', dia(3), abtCombatente());
    expect((await mover([mov(id, abtCombatente(), null)])).status).toBe(200);
    expect(await posicao(id)).toBeNull();
    // o militar continua no turno: a alocação existe, com a escala e o turno de antes
    const l = (await api.banco.query<{ escala_id: string; turno_id: string }>('select escala_id, turno_id from alocacao where id = $1', [id])).rows[0]!;
    expect(l).toEqual({ escala_id: escala, turno_id: pronto.a });
  });

  it('troca dois na mesma operação, mesmo com as duas funções de máximo 1', async () => {
    const a = await alocar('A', dia(4), asuCombatente());
    const b = await alocar('B', dia(4), abtMotorista());
    const r = await mover([mov(a, asuCombatente(), abtMotorista()), mov(b, abtMotorista(), asuCombatente())]);
    expect(r.status).toBe(200);
    expect(await posicao(a)).toEqual(abtMotorista());
    expect(await posicao(b)).toEqual(asuCombatente());
  });

  it('a troca em que o outro fica sem função', async () => {
    const a = await alocar('A', dia(5));
    const b = await alocar('B', dia(5), abtMotorista());
    expect((await mover([mov(a, null, abtMotorista()), mov(b, abtMotorista(), null)])).status).toBe(200);
    expect(await posicao(a)).toEqual(abtMotorista());
    expect(await posicao(b)).toBeNull();
  });

  it('a posição mudou: 409 com a frase e nada gravado (nem o primeiro movimento)', async () => {
    const a = await alocar('A', dia(6), asuCombatente());
    const b = await alocar('B', dia(6), abtCombatente());
    // o segundo movimento diz que B estava no motorista, mas ele está no combatente
    const r = await mover([mov(a, asuCombatente(), abtMotorista()), mov(b, abtMotorista(), asuCombatente())]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('A escala mudou enquanto você mexia. A tela foi atualizada.');
    expect(await posicao(a)).toEqual(asuCombatente());
    expect(await posicao(b)).toEqual(abtCombatente());
  });

  it('a alocação que não existe mais: 409 com a mesma frase', async () => {
    const id = await alocar('A', dia(7));
    await api.banco.query('delete from alocacao where id = $1', [id]);
    const r = await mover([mov(id, null, asuCombatente())]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('A escala mudou enquanto você mexia. A tela foi atualizada.');
  });

  it('outro turno (blocos diferentes) ou outro dia: 409, e nada gravado', async () => {
    const a = await alocar('A', dia(8), asuCombatente());
    const b = await alocar('B', dia(8), abtCombatente(), 'b');
    const r = await mover([mov(a, asuCombatente(), abtCombatente()), mov(b, abtCombatente(), asuCombatente())]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(MSG_BLOCO_DIFERENTE);
    // dois militares em dias diferentes continuam com a frase de sempre
    const d1 = await alocar('D', dia(8), abtCombatente());
    const d2 = await alocar('E', dia(9), abtCombatente());
    const r0 = await mover([mov(d1, abtCombatente(), null), mov(d2, abtCombatente(), asuCombatente())]);
    expect(r0.status).toBe(409);
    expect((await r0.json()).erro).toBe('Só dá para mover dentro do mesmo turno.');
    // a guarnição que não está na faixa também é recusada (o ASU só existe das 08h às 20h)
    const c = await alocar('C', dia(8), null, 'b');
    const r2 = await mover([mov(c, null, asuCombatente())]);
    expect(r2.status).toBe(409);
    expect((await r2.json()).erro).toBe('Esta guarnição não está nesta faixa neste mês.');
    expect(await posicao(a)).toEqual(asuCombatente());
  });

  it('sem a CNH da vaga: 409 com a frase do motor', async () => {
    const id = await alocar('SEMCNH', dia(9));
    const r = await mover([mov(id, null, abtMotorista())]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toMatch(/CNH/);
    expect(await posicao(id)).toBeNull();
  });

  it('vaga já completa: 409, e nada gravado', async () => {
    await alocar('A', dia(10), asuCombatente());
    const b = await alocar('B', dia(10));
    const r = await mover([mov(b, null, asuCombatente())]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('A função Combatente já está completa nesta guarnição.');
    expect(await posicao(b)).toBeNull();
  });

  it('com acúmulo: 409 "Tire o acúmulo antes de mudar de função."', async () => {
    const id = await alocar('A', dia(11), abtMotorista());
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: id, guarnicao_id: abt, funcao_id: combatente });
    const r = await mover([mov(id, abtMotorista(), null)]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Tire o acúmulo antes de mudar de função.');
    expect(await posicao(id)).toEqual(abtMotorista());
  });

  it('a escala da rodada recusa', async () => {
    const rodada = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Rodada', titulo: 'ESCALA RODADA', militares_doc: 'escalados', dias_doc: 'com_escalados', distribuicao: 'rodada_de_cotas', monta_blocos_voluntariado: false });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [rodada, pronto.id]);
    const id = await inserir(api.banco, 'alocacao', { militar_id: militar.C, escala_id: rodada, servico_id: pronto.id, turno_id: pronto.a, data: dia(12), guarnicao_id: null, funcao_id: null, origem: 'manual' });
    const r = await mover([mov(id, null, asuCombatente())]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Esta escala é uma rodada de cotas: os lançamentos dela são feitos em Oficiais.');
  });

  it('o Desfazer é a mesma operação com os movimentos invertidos', async () => {
    const a = await alocar('A', dia(13), asuCombatente());
    const b = await alocar('B', dia(13), abtMotorista());
    const ida = [mov(a, asuCombatente(), abtMotorista()), mov(b, abtMotorista(), null)];
    expect((await mover(ida)).status).toBe(200);
    expect(await posicao(a)).toEqual(abtMotorista());
    expect(await posicao(b)).toBeNull();
    const volta = ida.map((m) => ({ alocacaoId: m.alocacaoId, de: m.para, para: m.de }));
    expect((await mover(volta)).status).toBe(200);
    expect(await posicao(a)).toEqual(asuCombatente());
    expect(await posicao(b)).toEqual(abtMotorista());
    // desfazer de novo, depois que a escala mudou, dá a frase de posição
    const r = await mover(volta);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('A escala mudou enquanto você mexia. A tela foi atualizada.');
  });

  it('de igual a para é 400; sem movimentos e mais de oito também', async () => {
    const id = await alocar('A', dia(14), asuCombatente());
    expect((await mover([mov(id, asuCombatente(), asuCombatente())])).status).toBe(400);
    expect((await mover([mov(id, null, null)])).status).toBe(400);
    expect((await mover([])).status).toBe(400);
    expect((await mover([mov(id, null, abtCombatente()), mov(id, null, abtCombatente()), mov(id, null, abtCombatente())])).status).toBe(400);
    const nove = Array.from({ length: MAX_MOVIMENTOS + 1 }, () => crypto.randomUUID());
    expect((await mover(nove.map((x) => mov(x, null, abtCombatente())))).status).toBe(400);
  });

  it('sem o papel de cadastro: 403, e nada muda', async () => {
    const id = await alocar('A', dia(15));
    expect((await mover([mov(id, null, asuCombatente())], 'semPapel')).status).toBe(403);
    expect(await posicao(id)).toBeNull();
  });
});

// 6.97: o trecho que emenda dois turnos (o militar na mesma função em A e em B) volta para "Alocados sem função": um movimento `para: null` por alocação, numa operação só.
// Os turnos podem ser de faixas diferentes (e até de dias vizinhos), desde que sejam todos do mesmo militar.
describe('mover o trecho que emenda dois turnos (6.97)', () => {
  const emendado = async (nome: string, d: number) => ({
    a: await alocar(nome, dia(d), abtCombatente(), 'a'),
    b: await alocar(nome, dia(d), abtCombatente(), 'b'),
  });

  it('tirar a função de duas alocações do mesmo militar em turnos emendados, numa operação só', async () => {
    const { a, b } = await emendado('A', 16);
    const r = await mover([mov(a, abtCombatente(), null), mov(b, abtCombatente(), null)]);
    expect(r.status).toBe(200);
    expect(await posicao(a)).toBeNull();
    expect(await posicao(b)).toBeNull();
    // o militar continua nos dois turnos, só sem função
    const n = (await api.banco.query<{ n: string }>('select count(*) as n from alocacao where id = any($1::uuid[])', [[a, b]])).rows[0]!.n;
    expect(Number(n)).toBe(2);
  });

  it('o turno B de um dia e o A do dia seguinte (a emenda passa da meia-noite) também', async () => {
    const b = await alocar('B', dia(17), abtCombatente(), 'b');
    const a = await alocar('B', dia(18), abtCombatente(), 'a');
    expect((await mover([mov(b, abtCombatente(), null), mov(a, abtCombatente(), null)])).status).toBe(200);
    expect(await posicao(a)).toBeNull();
    expect(await posicao(b)).toBeNull();
  });

  it('o Desfazer devolve os dois à vaga, cada um no seu turno', async () => {
    const { a, b } = await emendado('C', 19);
    const ida = [mov(a, abtCombatente(), null), mov(b, abtCombatente(), null)];
    expect((await mover(ida)).status).toBe(200);
    const volta = ida.map((m) => ({ alocacaoId: m.alocacaoId, de: m.para, para: m.de }));
    expect((await mover(volta)).status).toBe(200);
    expect(await posicao(a)).toEqual(abtCombatente());
    expect(await posicao(b)).toEqual(abtCombatente());
  });

  it('com algum `para` e militares diferentes em turnos diferentes, só passa se os dois ocupam o mesmo bloco (6.267): senão, MSG_BLOCO_DIFERENTE', async () => {
    const x = await alocar('D', dia(20), abtCombatente(), 'a');
    const y = await alocar('E', dia(20), abtCombatente(), 'b');
    const r = await mover([mov(x, abtCombatente(), null), mov(y, abtCombatente(), asuCombatente())]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(MSG_BLOCO_DIFERENTE);
    expect(await posicao(x)).toEqual(abtCombatente());
    // dois militares diferentes, em turnos diferentes, mesmo só tirando a função, também não
    const r2 = await mover([mov(x, abtCombatente(), null), mov(y, abtCombatente(), null)]);
    expect(r2.status).toBe(409);
    expect(await posicao(y)).toEqual(abtCombatente());
  });

  it('se um dos dois mudou no meio, 409 com a frase de sempre e nada gravado', async () => {
    const { a, b } = await emendado('F', 21);
    // alguém moveu o B para o ASU... que só existe das 08h às 20h: muda o A, que é da faixa do ASU
    await api.banco.query('update alocacao set guarnicao_id = null, funcao_id = null where id = $1', [b]);
    const r = await mover([mov(a, abtCombatente(), null), mov(b, abtCombatente(), null)]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('A escala mudou enquanto você mexia. A tela foi atualizada.');
    expect(await posicao(a)).toEqual(abtCombatente());
  });

  it('com acúmulo em uma das alocações, continua parado: "Tire o acúmulo antes de mudar de função."', async () => {
    const { a, b } = await emendado('G', 22);
    await api.banco.query('insert into alocacao_acumulo (alocacao_id, guarnicao_id, funcao_id) values ($1, $2, $3)', [a, abt, motorista]);
    const r = await mover([mov(a, abtCombatente(), null), mov(b, abtCombatente(), null)]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Tire o acúmulo antes de mudar de função.');
    expect(await posicao(b)).toEqual(abtCombatente());
  });

  // 6.99: o que volta é a escala e o mês da alocação de data mais cedo, e não da de menor id
  it('moverNoTurno devolve a escala e o mês da alocação mais cedo', async () => {
    // a de id MENOR é a mais tarde (1º de dezembro); a mais cedo é o turno B de 30 de novembro (o mês de novembro)
    const tarde = await inserir(api.banco, 'alocacao', { id: '00000000-0000-4000-8000-0000000000a1', militar_id: militar.F, escala_id: escala, servico_id: pronto.id, turno_id: pronto.a, data: '2026-12-01', guarnicao_id: abt, funcao_id: combatente, origem: 'manual' });
    const cedo = await inserir(api.banco, 'alocacao', { id: '00000000-0000-4000-8000-0000000000ff', militar_id: militar.F, escala_id: escala, servico_id: pronto.id, turno_id: pronto.b, data: '2026-11-30', guarnicao_id: abt, funcao_id: combatente, origem: 'manual' });
    const r = await mover([mov(tarde, abtCombatente(), null), mov(cedo, abtCombatente(), null)]);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ escalaId: escala, mes: '2026-11' });
  });

  // achado da revisão: a permissão e a rodada valem para TODAS as alocações do pedido, e não só para a primeira
  it('uma alocação de escala de outra unidade, do mesmo militar, no pedido: 403, e nada é movido', async () => {
    const sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
    const servicoFora = await inserir(api.banco, 'servico', { unidade_id: sb2, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
    const turnoFora = await inserir(api.banco, 'turno', { servico_id: servicoFora, letra: 'A', inicio: '20:00', fim: '08:00' });
    const escalaFora = (await (await api.pedir('admin', 'POST', `/api/unidades/${sb2}/escalas`, { nome: 'Ordinário 2ª SB' })).json()).id as string;
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escalaFora, servicoFora]);
    const daqui = await alocar('B', dia(23), abtCombatente(), 'a');
    const deFora = await inserir(api.banco, 'alocacao', { militar_id: militar.B, escala_id: escalaFora, servico_id: servicoFora, turno_id: turnoFora, data: dia(23), origem: 'manual' });
    const r = await mover([mov(daqui, abtCombatente(), null), mov(deFora, null, abtCombatente())]);
    expect(r.status).toBe(403);
    expect(await posicao(daqui)).toEqual(abtCombatente());
    expect((await api.banco.query<{ guarnicao_id: string | null }>('select guarnicao_id from alocacao where id = $1', [deFora])).rows[0]!.guarnicao_id).toBeNull();
  });
});

// 6.267: quem emenda turnos é arrastado com o bloco inteiro. A troca de dois blocos só vale quando os dois ocupam os mesmos turnos; o servidor confere cada turno.
describe('trocar dois blocos emendados iguais (6.267)', () => {
  const bloco = async (nome: string, d: number, vaga: Vaga) => ({ a: await alocar(nome, dia(d), vaga, 'a'), b: await alocar(nome, dia(d), vaga, 'b') });

  it('os dois emendam 08h–20h e 20h–08h em vagas diferentes: os 4 movimentos passam e as vagas trocam', async () => {
    const x = await bloco('A', 24, abtCombatente());
    const y = await bloco('B', 24, abtMotorista());
    const r = await mover([mov(x.a, abtCombatente(), abtMotorista()), mov(x.b, abtCombatente(), abtMotorista()), mov(y.a, abtMotorista(), abtCombatente()), mov(y.b, abtMotorista(), abtCombatente())]);
    expect(r.status).toBe(200);
    expect(await posicao(x.a)).toEqual(abtMotorista());
    expect(await posicao(x.b)).toEqual(abtMotorista());
    expect(await posicao(y.a)).toEqual(abtCombatente());
    expect(await posicao(y.b)).toEqual(abtCombatente());
  });

  it('o Desfazer (movimentos invertidos) devolve os dois blocos', async () => {
    const x = await bloco('C', 25, abtCombatente());
    const y = await bloco('D', 25, abtMotorista());
    const ida = [mov(x.a, abtCombatente(), abtMotorista()), mov(x.b, abtCombatente(), abtMotorista()), mov(y.a, abtMotorista(), abtCombatente()), mov(y.b, abtMotorista(), abtCombatente())];
    expect((await mover(ida)).status).toBe(200);
    const volta = ida.map((m) => ({ alocacaoId: m.alocacaoId, de: m.para, para: m.de }));
    expect((await mover(volta)).status).toBe(200);
    expect(await posicao(x.a)).toEqual(abtCombatente());
    expect(await posicao(y.b)).toEqual(abtMotorista());
  });

  it('blocos diferentes (um emenda, o outro só tem o 08h–20h): 409 com a frase do bloco, e nada muda', async () => {
    const x = await bloco('E', 26, abtCombatente());
    const y = await alocar('F', dia(26), abtMotorista(), 'a');
    const r = await mover([mov(x.a, abtCombatente(), abtMotorista()), mov(x.b, abtCombatente(), abtMotorista()), mov(y, abtMotorista(), abtCombatente())]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(MSG_BLOCO_DIFERENTE);
    expect(await posicao(x.a)).toEqual(abtCombatente());
    expect(await posicao(x.b)).toEqual(abtCombatente());
    expect(await posicao(y)).toEqual(abtMotorista());
  });

  it('o bloco inteiro para uma vaga vazia que só cabe em um dos turnos: a vaga cheia às 20h–08h recusa tudo, e nada fica gravado', async () => {
    const x = await bloco('G', 27, abtCombatente());
    await alocar('A', dia(27), abtMotorista(), 'b'); // o Motorista (máximo 1) já está ocupado às 20h–08h e livre às 08h–20h
    const r = await mover([mov(x.a, abtCombatente(), abtMotorista()), mov(x.b, abtCombatente(), abtMotorista())]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('A função Motorista já está completa nesta guarnição.');
    expect(await posicao(x.a)).toEqual(abtCombatente());
    expect(await posicao(x.b)).toEqual(abtCombatente());
  });

  it('um dos turnos mudou no meio (dois escalantes): 409 com a frase de posição e nada gravado', async () => {
    const x = await bloco('B', 28, abtCombatente());
    const y = await bloco('C', 28, abtMotorista());
    await api.banco.query('update alocacao set guarnicao_id = null, funcao_id = null where id = $1', [y.b]);
    const r = await mover([mov(x.a, abtCombatente(), abtMotorista()), mov(x.b, abtCombatente(), abtMotorista()), mov(y.a, abtMotorista(), abtCombatente()), mov(y.b, abtMotorista(), abtCombatente())]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('A escala mudou enquanto você mexia. A tela foi atualizada.');
    expect(await posicao(x.a)).toEqual(abtCombatente());
    expect(await posicao(y.a)).toEqual(abtMotorista());
  });

  it('o contrato aceita 8 movimentos e recusa 9; o trecho de um militar tem no máximo 4 turnos', () => {
    expect(MAX_MOVIMENTOS).toBe(8);
    expect(MAX_TURNOS_DO_TRECHO).toBe(4);
    const mv = (n: number) => Array.from({ length: n }, () => ({ alocacaoId: crypto.randomUUID(), de: null, para: { guarnicaoId: crypto.randomUUID(), funcaoId: crypto.randomUUID() } }));
    expect(Movimentos.safeParse({ movimentos: mv(8) }).success).toBe(true);
    expect(Movimentos.safeParse({ movimentos: mv(9) }).success).toBe(false);
  });
});
