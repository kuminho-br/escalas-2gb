import { somarMeses } from 'contratos';
import { diasDoMes } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { equipeDoDia1, planejarPreEscala } from '../src/escala/pre-escala.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir } from './banco-teste.ts';

// Cenário fictício (D7): seção com 4 equipes do ciclo, Pronto A (08h–20h) e B (20h–08h), guarnições ABT (Motorista CNH D 1–1,
// Combatente 1–2) e AR (Chefe 1–1) nas duas faixas, e a ordem Motorista ABT → Chefe AR → Combatente ABT 1 → Combatente ABT 2.
// ALFA: A1 (CNH B), A2 (CNH E) e A3, nesta antiguidade. BRAVO: 5 sem CNH D. CHARLIE: ninguém. DELTA: D1 e D2.
let api: ApiDeTeste;
let escala: string;
let escalaSoNoA: string;
let escalaSemPronto: string;
let pronto: string;
let turnoA: string;
let turnoB: string;
let abt: string;
let ar: string;
let motorista: string;
let combatente: string;
let chefe: string;
const equipe: Record<string, string> = {};
const militar: Record<string, string> = {};
const atual = hojeRecife().slice(0, 7);
const mes = somarMeses(atual, 1);
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const A = { inicio: '08:00', fim: '20:00' };
const B = { inicio: '20:00', fim: '08:00' };

let seq = 0;
async function criarMilitar(nome: string, daEquipe: string, antiguidade: number, cnh: string[] = []) {
  seq++;
  militar[nome] = await inserir(api.banco, 'militar', {
    matricula: `10${String(5000 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, motorista: cnh.length > 0, cnh, voluntario_pjes: false, antiguidade,
  });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, equipe_id: equipe[daEquipe], jornada: 'pronto', desde: `${atual}-01` });
}
let posto: string;
const nomeDe = (id: string) => Object.entries(militar).find(([, v]) => v === id)![0];
const noTurno = (novas: { data: string; turnoId: string; militarId: string; guarnicaoId: string | null; funcaoId: string | null }[], d: number, turnoId: string) =>
  Object.fromEntries(novas.filter((x) => x.data === dia(d) && x.turnoId === turnoId).map((x) => [nomeDe(x.militarId), x]));

beforeAll(async () => {
  api = await montarApi();
  posto = await inserir(api.banco, 'posto_grad', { sigla: 'SD-PE', nome: 'Soldado PE', ordem: 940 });
  for (const [i, nome] of ['Alfa', 'Bravo', 'Charlie', 'Delta'].entries()) equipe[nome] = await equipePadrao(api.banco, nome);
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  chefe = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Chefe' });
  const s = (await (await api.pedir('escalante', 'POST', `${secao()}/servicos`, { nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()) as { id: string };
  pronto = s.id;
  turnoA = (await (await api.pedir('escalante', 'POST', `/api/servicos/${pronto}/turnos`, { letra: 'A', ...A })).json()).turnos[0].id;
  turnoB = (await (await api.pedir('escalante', 'POST', `/api/servicos/${pronto}/turnos`, { letra: 'B', ...B })).json()).turnos.find((t: { letra: string }) => t.letra === 'B').id;
  const guarnicao = async (nome: string, prioridade: number, composicao: unknown[]) =>
    (await (await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, { nome, vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade, ativa: true, composicao } })).json()).id as string;
  abt = await guarnicao('ABT', 1, [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: 'D' }, { funcaoId: combatente, minimo: 1, maximo: 2, cnhExigida: null }]);
  ar = await guarnicao('AR', 2, [{ funcaoId: chefe, minimo: 1, maximo: 1, cnhExigida: null }]);
  const novaEscala = async (nome: string, servicoIds: string[]) => {
    const id = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome })).json()).id as string;
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${id}/servicos`, { servicoIds })).status).toBe(200);
    return id;
  };
  escala = await novaEscala('Ordinário', [pronto]);
  escalaSoNoA = await novaEscala('Ordinário curto', [pronto]);
  escalaSemPronto = await novaEscala('Sem Pronto', []);
  const vinculos = (id: string, itens: unknown[]) => api.pedir('escalante', 'PUT', `/api/escalas/${id}/vinculos/${mes}`, { itens });
  expect((await vinculos(escala, [{ guarnicaoId: abt, ...A }, { guarnicaoId: abt, ...B }, { guarnicaoId: ar, ...A }, { guarnicaoId: ar, ...B }])).status).toBe(200);
  expect((await vinculos(escalaSoNoA, [{ guarnicaoId: abt, ...A }, { guarnicaoId: abt, ...B }, { guarnicaoId: ar, ...A }])).status).toBe(200);
  const ordem = [[abt, motorista, 1], [ar, chefe, 1], [abt, combatente, 1], [abt, combatente, 2]] as const;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/ordem/${mes}`, { itens: ordem.map(([guarnicaoId, funcaoId, vaga]) => ({ guarnicaoId, funcaoId, vaga })) })).status).toBe(200);
  await criarMilitar('A1', 'Alfa', 1, ['B']);
  await criarMilitar('A2', 'Alfa', 2, ['E']);
  await criarMilitar('A3', 'Alfa', 3);
  for (const [i, nome] of ['B1', 'B2', 'B3', 'B4', 'B5'].entries()) await criarMilitar(nome, 'Bravo', 10 + i);
  await criarMilitar('D1', 'Delta', 20);
  await criarMilitar('D2', 'Delta', 21);
});
afterAll(async () => {
  await api.fechar();
});

describe('a equipe do dia 1', () => {
  it('sem Pronto no mês anterior não dá para saber: sem equipe e com o motivo; a prévia pede a escolha (Review Focus 2)', async () => {
    expect(await equipeDoDia1(api.banco, api.ids.secao, mes)).toEqual({ equipeId: null, motivo: 'sem Pronto turno A no mês anterior' });
    const { previa, novas } = await planejarPreEscala(api.banco, escala, mes, null, api.ids.secao);
    expect(previa.equipeUsada).toBeNull();
    expect(previa.entramNoTurno).toBe(0);
    expect(previa.entramNoExpediente).toBe(0);
    expect(novas).toEqual([]);
    expect(previa.avisos).toContain('Escolha a equipe do dia 1.');
    expect(previa.equipes.map((e) => e.nome)).toEqual(['Alfa', 'Bravo', 'Charlie', 'Delta']);
  });

  it('com o Pronto A da BRAVO nos últimos dias do mês anterior, o dia 1 é da CHARLIE', async () => {
    const ultimo = diasDoMes(atual).at(-1)!;
    const quatroAntes = diasDoMes(atual).at(-5)!;
    for (const d of [ultimo, quatroAntes]) {
      await inserir(api.banco, 'alocacao', { militar_id: militar.B1, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: d, origem: 'manual' });
    }
    expect(await equipeDoDia1(api.banco, api.ids.secao, mes)).toEqual({ equipeId: equipe.Charlie, motivo: '' });
    const { previa } = await planejarPreEscala(api.banco, escala, mes, null, api.ids.secao);
    expect(previa.equipeDetectada).toEqual({ equipeId: equipe.Charlie, motivo: '' });
    expect(previa.equipeUsada).toEqual({ id: equipe.Charlie, nome: 'Charlie' });
  });

  it('uma equipe que não é do ciclo desta seção é recusada', async () => {
    await expect(planejarPreEscala(api.banco, escala, mes, '00000000-0000-0000-0000-000000000000', api.ids.secao)).rejects.toThrow(/equipe/i);
  });
});

describe('quem entra em cada turno (equipe do dia 1 = ALFA: dias 1, 5, 9… ALFA; 2, 6… BRAVO; 3, 7… CHARLIE; 4, 8… DELTA)', () => {
  it('6.40: a equipe do dia entra no turno do Pronto sem guarnição e sem função, nos dois turnos; a prévia conta os que entram no turno', async () => {
    const { novas, previa } = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao);
    for (const t of [turnoA, turnoB]) {
      const dia1 = noTurno(novas, 1, t);
      expect(Object.keys(dia1).sort()).toEqual(['A1', 'A2', 'A3']);
      for (const x of Object.values(dia1)) expect(x).toMatchObject({ guarnicaoId: null, funcaoId: null });
    }
    // cinco militares da BRAVO no dia 2, todos sem guarnição (a pré-escala não preenche vagas)
    expect(Object.keys(noTurno(novas, 2, turnoA))).toHaveLength(5);
    expect(novas.every((n) => n.guarnicaoId === null && n.funcaoId === null)).toBe(true);
    expect(previa.entramNoTurno).toBe(novas.filter((n) => n.servicoId === pronto).length);
    expect('vazias' in previa).toBe(false);
    expect('semGuarnicao' in previa).toBe(false);
  });

  it('a antiguidade decide a ordem em que entram; quem não tem a CNH da vaga entra igual (a vaga é do escalante)', async () => {
    const { novas } = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao);
    const ordem = novas.filter((x) => x.data === dia(1) && x.turnoId === turnoA).map((x) => nomeDe(x.militarId));
    expect(ordem).toEqual(['A1', 'A2', 'A3']);
  });

  it('o dia de uma equipe sem ninguém não gera nada, e a prévia avisa', async () => {
    const { novas, previa } = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao);
    expect(novas.filter((x) => x.data === dia(3) && x.servicoId === pronto)).toEqual([]);
    expect(previa.avisos).toContain('A equipe Charlie não tem militares do Pronto na seção; nenhum serviço foi gerado para os dias dela.');
  });

  it('o afastado fica de fora só nos dias do afastamento; nos outros dias a equipe dele entra (Review Focus 3)', async () => {
    const tipo = (await api.banco.query<{ id: string }>('select id from tipo_afastamento limit 1')).rows[0]!.id;
    expect((await api.pedir('gestorGb', 'POST', `/api/militares/${militar.D2}/afastamentos`, { tipoAfastamentoId: tipo, inicio: dia(8), fim: dia(12) })).status).toBe(201);
    const { novas } = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao);
    expect(noTurno(novas, 4, turnoA)).toHaveProperty('D2');
    expect(noTurno(novas, 8, turnoA)).not.toHaveProperty('D2');
    expect(noTurno(novas, 8, turnoA)).toHaveProperty('D1');
    expect(noTurno(novas, 12, turnoA)).not.toHaveProperty('D2');
    expect(noTurno(novas, 16, turnoA)).toHaveProperty('D2');
  });

  it('uma escala sem o serviço Pronto não tem o que gerar, e a prévia avisa', async () => {
    const { novas, previa } = await planejarPreEscala(api.banco, escalaSemPronto, mes, equipe.Alfa!, api.ids.secao);
    expect(novas).toEqual([]);
    expect(previa.entramNoTurno).toBe(0);
    expect(previa.avisos).toContain('Esta escala não tem o serviço Pronto: não há o que gerar.');
  });
});

describe('gerar de novo (Review Focus 1)', () => {
  it('quem já está escalado à mão (com guarnição, no turno) não é mexido nem duplicado', async () => {
    await inserir(api.banco, 'alocacao', { militar_id: militar.A3, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: dia(1), guarnicao_id: abt, funcao_id: combatente, origem: 'manual' });
    const { novas } = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao);
    const a = noTurno(novas, 1, turnoA);
    expect(a).not.toHaveProperty('A3');
    expect(Object.keys(a).sort()).toEqual(['A1', 'A2']);
    // no turno B do mesmo dia ninguém estava escalado: A3 entra normalmente
    expect(noTurno(novas, 1, turnoB)).toHaveProperty('A3');
  });

  it('quem já está no turno sem guarnição (de uma pré-escala anterior) também não é duplicado', async () => {
    await inserir(api.banco, 'alocacao', { militar_id: militar.B2, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: dia(2), origem: 'manual' });
    const { novas } = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao);
    expect(noTurno(novas, 2, turnoA)).not.toHaveProperty('B2');
    expect(noTurno(novas, 2, turnoA)).toHaveProperty('B1');
  });

  it('o removido não volta ao dia e turno de onde saiu', async () => {
    await inserir(api.banco, 'remocao', { militar_id: militar.A1, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: dia(5) });
    const { novas, previa } = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao);
    const a = noTurno(novas, 5, turnoA);
    expect(a).not.toHaveProperty('A1');
    expect(a).toHaveProperty('A2');
    expect(noTurno(novas, 5, turnoB)).toHaveProperty('A1');
    expect(previa.removidosQueNaoVoltam).toBe(1);
  });
});

describe('remoção em outra escala com o mesmo Pronto (achado da revisão final)', () => {
  it('quem foi removido do Pronto numa escala também não volta pela outra que usa o mesmo Pronto: a remoção vale para militar, dia, serviço e turno', async () => {
    await inserir(api.banco, 'remocao', { militar_id: militar.A3, escala_id: escalaSoNoA, servico_id: pronto, turno_id: turnoA, data: dia(9) });
    const { novas } = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao);
    expect(noTurno(novas, 9, turnoA)).not.toHaveProperty('A3');
    expect(noTurno(novas, 9, turnoB)).toHaveProperty('A3');
  });
});

describe('as rotas da prévia e da gravação', () => {
  const url = (id: string, m = mes) => `/api/escalas/${id}/mes/${m}/pre-escala`;
  const gravadasNoBanco = async (m: string) =>
    (await api.banco.query<{ n: number }>(`select count(*)::int as n from alocacao where origem = 'pre_escala' and data >= $1::date and data < ($1::date + interval '1 month')`, [`${m}-01`])).rows[0]!.n;

  it('a prévia pela rota é a mesma do planejamento, e sem equipe escolhida usa a detectada', async () => {
    const { previa } = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao);
    const r = await api.pedir('escalante', 'GET', `${url(escala)}?equipe=${equipe.Alfa}`);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual(previa);
    // pelo mês anterior o dia 1 seria da CHARLIE, mas o Pronto já gravado à mão neste mês (A3 no dia 1, B2 no dia 2) começa com a ALFA
    const semEscolha = await (await api.pedir('escalante', 'GET', url(escala))).json();
    expect(semEscolha.equipeDetectada).toEqual({ equipeId: equipe.Charlie, motivo: '' });
    expect(semEscolha.equipeUsada).toEqual({ id: equipe.Alfa, nome: 'Alfa' });
  });

  it('equipe inválida na prévia é 400; mês inválido é 400; quem não tem papel recebe 403', async () => {
    expect((await api.pedir('escalante', 'GET', `${url(escala)}?equipe=nao-e-um-id`)).status).toBe(400);
    expect((await api.pedir('escalante', 'GET', url(escala, '2026-13'))).status).toBe(400);
    expect((await api.pedir('semPapel', 'GET', url(escala))).status).toBe(403);
    expect((await api.pedir('escalante', 'GET', url('00000000-0000-0000-0000-000000000000'))).status).toBe(404);
  });

  it('gravar cria as alocações do Pronto (origem pré-escala), todas no turno sem guarnição, e a escala do mês as mostra em "sem posto"', async () => {
    const { previa } = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao);
    const r = await api.pedir('escalante', 'POST', url(escala), { equipeDia1Id: equipe.Alfa });
    expect(r.status).toBe(201);
    const corpo = await r.json();
    expect(corpo.gravadas).toBe(previa.entramNoTurno + previa.entramNoExpediente);
    expect(await gravadasNoBanco(mes)).toBe(previa.entramNoTurno + previa.entramNoExpediente);
    const comGuarnicao = (await api.banco.query<{ n: number }>("select count(*)::int as n from alocacao where origem = 'pre_escala' and guarnicao_id is not null")).rows[0]!.n;
    expect(comGuarnicao).toBe(0);
    const dia2 = corpo.escala.dias[1].faixas.find((f: { inicio: string }) => f.inicio === '08:00');
    expect(dia2.semPosto.map((o: { nomeGuerra: string }) => o.nomeGuerra).sort()).toEqual(['B1', 'B2', 'B3', 'B4', 'B5']);
  });

  it('gravar de novo não duplica nem tira ninguém (Review Focus 1)', async () => {
    const antes = await gravadasNoBanco(mes);
    const r = await api.pedir('escalante', 'POST', url(escala), { equipeDia1Id: equipe.Alfa });
    expect(r.status).toBe(201);
    expect((await r.json()).gravadas).toBe(0);
    expect(await gravadasNoBanco(mes)).toBe(antes);
  });

  it('depois de gravar, a equipe que já está no Pronto do mês vale primeiro, e gerar com outra equipe é recusado em vez de pôr duas equipes por dia (achado da revisão final)', async () => {
    const antes = await gravadasNoBanco(mes);
    const semEscolha = await (await api.pedir('escalante', 'GET', url(escala))).json();
    expect(semEscolha.equipeNoMes).toEqual({ id: equipe.Alfa, nome: 'Alfa' });
    expect(semEscolha.equipeUsada).toEqual({ id: equipe.Alfa, nome: 'Alfa' });
    const outra = await (await api.pedir('escalante', 'GET', `${url(escala)}?equipe=${equipe.Bravo}`)).json();
    expect(outra.entramNoTurno).toBe(0);
    expect(outra.avisos).toContain('O Pronto deste mês já começa com a equipe Alfa no dia 1. Gerar com outra equipe poria duas equipes no mesmo dia.');
    const recusada = await api.pedir('escalante', 'POST', url(escala), { equipeDia1Id: equipe.Bravo });
    expect(recusada.status).toBe(409);
    expect((await recusada.json()).erro).toBe('O Pronto deste mês já começa com a equipe Alfa no dia 1. Gerar com outra equipe poria duas equipes no mesmo dia.');
    expect(await gravadasNoBanco(mes)).toBe(antes);
  });

  it('duas gravações ao mesmo tempo somam as alocações de uma só, sem erro (outro mês, mesmas regras)', async () => {
    const mes2 = somarMeses(mes, 1);
    const { previa } = await planejarPreEscala(api.banco, escala, mes2, equipe.Alfa!, api.ids.secao);
    expect(previa.entramNoTurno + previa.entramNoExpediente).toBeGreaterThan(0);
    const [x, y] = await Promise.all([1, 2].map(() => api.pedir('escalante', 'POST', url(escala, mes2), { equipeDia1Id: equipe.Alfa })));
    expect([x!.status, y!.status]).toEqual([201, 201]);
    const soma = (await x!.json()).gravadas + (await y!.json()).gravadas;
    expect(soma).toBe(previa.entramNoTurno + previa.entramNoExpediente);
    expect(await gravadasNoBanco(mes2)).toBe(previa.entramNoTurno + previa.entramNoExpediente);
  });

  it('sem equipe do dia 1 é 400 com o campo; equipe de outra seção também (Review Focus 2); sem papel é 403 e nada é gravado', async () => {
    const semCorpo = await api.pedir('escalante', 'POST', url(escala), {});
    expect(semCorpo.status).toBe(400);
    expect((await semCorpo.json()).campos).toHaveProperty('equipeDia1Id');
    const outra = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: '9ª Seção', mae_id: api.ids.gb, desde: '2026-11-01' });
    const deOutra = await inserir(api.banco, 'equipe', { unidade_id: outra, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
    const recusada = await api.pedir('escalante', 'POST', url(escala), { equipeDia1Id: deOutra });
    expect(recusada.status).toBe(400);
    expect((await recusada.json()).campos).toHaveProperty('equipeDia1Id');
    const antes = await gravadasNoBanco(mes);
    expect((await api.pedir('semPapel', 'POST', url(escala), { equipeDia1Id: equipe.Alfa })).status).toBe(403);
    expect(await gravadasNoBanco(mes)).toBe(antes);
  });
});

describe('renomear a equipe 1 não muda a pré-escala (6.64, Review Focus 2)', () => {
  it('com a posição 1 chamada "Equipe 1", a prévia e as alocações planejadas são as mesmas: o motor lê a posição, nunca o nome', async () => {
    const antes = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao);
    const nomesDeAntes = (await api.banco.query<{ id: string; nome: string }>('select id, nome from equipe where id = any($1)', [Object.values(equipe)])).rows;
    await api.banco.query("update equipe set nome = 'Equipe 1' where id = $1", [equipe.Alfa]);
    try {
      const depois = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao);
      expect(depois.novas).toEqual(antes.novas);
      expect(depois.conflito).toEqual(antes.conflito);
      // a prévia só difere no nome da equipe, que aparece escrito nos avisos e no nome da equipe do dia 1
      const trocarNome = (v: unknown) => JSON.parse(JSON.stringify(v).replaceAll('Equipe 1', 'Alfa'));
      expect(trocarNome(depois.previa)).toEqual(trocarNome(antes.previa));
    } finally {
      for (const e of nomesDeAntes) await api.banco.query('update equipe set nome = $2 where id = $1', [e.id, e.nome]);
    }
  });
});

// 6.95: o efetivo do alcance da competência Escalas não entra na pré-escala do Pronto, mesmo numa equipe de mesmo nome (Review Focus 1)
describe('o alcance fica fora da pré-escala do Pronto', () => {
  const mesSolto = somarMeses(atual, 3);
  let competencia: string;
  beforeAll(async () => {
    const da = (await api.banco.query<{ id: string }>("select id from unidade where sigla = 'DA' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
    competencia = await inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: da, desde: '2026-01-01' });
    seq++;
    militar.ALCANCE = await inserir(api.banco, 'militar', { matricula: `10${String(5000 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: 'ALCANCE', antiguidade: 0, motorista: false, cnh: [], voluntario_pjes: false });
    await inserir(api.banco, 'rastreio', { militar_id: militar.ALCANCE, unidade_id: da, equipe_id: equipe.Alfa, jornada: 'pronto', desde: `${atual}-01` });
  });
  afterAll(async () => {
    await api.banco.query('delete from competencia where id = $1', [competencia]);
  });

  it('a pré-escala do Pronto não põe o alcance', async () => {
    const { novas } = await planejarPreEscala(api.banco, escala, mesSolto, equipe.Alfa!, api.ids.secao);
    const doDia1 = novas.filter((x) => x.data === `${mesSolto}-01` && x.turnoId === turnoA).map((x) => nomeDe(x.militarId)).sort();
    expect(doDia1).toEqual(['A1', 'A2', 'A3']);
  });
});
