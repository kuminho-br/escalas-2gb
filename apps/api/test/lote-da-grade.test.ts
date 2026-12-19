import { mesPorExtenso, MSG_DESCANSO_DO_PJES, type GradeDoMes, type MapaDoLote, type PainelDoDia } from 'contratos';
import { diasDoMes } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Consulta } from '../src/banco/banco.ts';
import { fraseDaRecusa } from '../src/cadastros/cota-do-servico.ts';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { mapaDoLote, marcarTravasDoRemover } from '../src/escala/lote.ts';
import { montarGradeDoMes } from '../src/grade/grade.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.147 (item 91): a emenda proibida tem frase própria (o horário só encosta)
const DESCANSO_DO_PJES = MSG_DESCANSO_DO_PJES;

// 6.84, Tarefa 1: o mapa do lote (as células livres e travadas de um serviço e turno no mês) e o desfazer da escalada. Cenário fictício (D7): uma seção com o JES (PJES) e o Pronto
// (ordinário), turnos A (7h às 19h) e B (19h às 7h), numa escala só, com o modelo ABT (Motorista e Chefe, que pede CNH D) vinculado à faixa das 7h às 19h.
let api: ApiDeTeste;
let escalaId: string;
let abt: string;
let motorista: string;
let chefe: string;
const servico: Record<string, { id: string; A: string; B: string }> = {};
const militar: Record<string, string> = {};
const secao = () => `/api/unidades/${api.ids.secao}`;
const proximoMes = (mes: string) => {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
};
const mes = proximoMes(hojeRecife().slice(0, 7));
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;

const criarMilitar = async (nome: string, n: number, extra: Record<string, unknown> = {}) => {
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `100${950 + n}-${n}`, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: true, de_teste: true, ...extra });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
};
const alocar = (nome: string, servicoNome: string, turno: 'A' | 'B', data: string, extra: Record<string, unknown> = {}) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escalaId, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]![turno], data, origem: 'manual', ...extra });
const disponivel = (nome: string, data: string) => inserir(api.banco, 'disponibilidade', { militar_id: militar[nome], data, inicio_min: 420, fim_min: 1140, origem: 'manual' });
const mapa = async (servicoNome: string, turno: 'A' | 'B', quem: 'escalante' | 'semPapel' = 'escalante') => {
  const r = await api.pedir(quem, 'GET', `/api/escalas/${escalaId}/mes/${mes}/lote?turnoId=${servico[servicoNome]![turno]}`);
  return { status: r.status, corpo: (await r.json()) as MapaDoLote };
};
const celula = (m: MapaDoLote, nome: string, data: string) => m.celulas.find((c) => c.militarId === militar[nome] && c.data === data);
const criarCota = async (quantidade: number) => {
  const r = await api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes, servicoId: servico.JES!.id, quantidade, prioridade: 1 });
  expect(r.status).toBe(201);
};
const escalar = (nome: string, servicoNome: string, turno: 'A' | 'B', data: string, vaga: { guarnicaoId: string; funcaoId: string } | null = null) =>
  api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar[nome], data, turnoId: servico[servicoNome]![turno], guarnicaoId: vaga?.guarnicaoId ?? null, funcaoId: vaga?.funcaoId ?? null });
const desfazer = (alocacaoId: string, vaga: { guarnicaoId: string | null; funcaoId: string | null }) => api.pedir('escalante', 'POST', `/api/alocacoes/${alocacaoId}/desfazer-escalada`, vaga);
const limparAlocacoes = () => api.banco.query('delete from alocacao where escala_id = $1', [escalaId]);
const existe = async (id: string) => (await api.banco.query('select 1 from alocacao where id = $1', [id])).rows.length === 1;

beforeAll(async () => {
  api = await montarApi();
  for (const [nome, tipo] of [['JES', 'pjes'], ['Pronto', 'ordinario']] as const) {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B', considera_voluntariado: tipo !== 'ordinario' }); // 6.174: o JES considera o voluntariado, o Pronto não
    servico[nome] = { id, A: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '07:00', fim: '19:00' }), B: await inserir(api.banco, 'turno', { servico_id: id, letra: 'B', inicio: '19:00', fim: '07:00' }) };
  }
  escalaId = ((await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: [servico.JES!.id, servico.Pronto!.id] })).status).toBe(200);
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  chefe = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Chefe' });
  const modelo = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: mes, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: 3, cnhExigida: null }, { funcaoId: chefe, minimo: 1, maximo: 1, cnhExigida: 'D' }] },
  });
  abt = ((await modelo.json()) as { id: string }).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/vinculos/${mes}`, { itens: [{ guarnicaoId: abt, inicio: '07:00', fim: '19:00' }] })).status).toBe(200);
  await criarMilitar('ALFA', 1);
  await criarMilitar('BRAVO', 2, { voluntario_pjes: false });
  await criarMilitar('CHARLIE', 3);
  await criarMilitar('DELTA', 4);
  await criarMilitar('ECHO', 5);
  const tipo = (await api.banco.query<{ id: string }>('select id from tipo_afastamento where ativo limit 1')).rows[0]!.id;
  await inserir(api.banco, 'afastamento', { militar_id: militar.CHARLIE, tipo_afastamento_id: tipo, inicio: dia(2), fim: dia(3) });
});
afterAll(async () => {
  await api.fechar();
});

describe('o mapa do lote (GET /escalas/:id/mes/:mes/lote)', () => {
  it('o mapa trava o afastado, o que já está no turno, o sem voluntário PJES e o sem voluntariado', async () => {
    await criarCota(20);
    await disponivel('ALFA', dia(5));
    await disponivel('ALFA', dia(6));
    await alocar('ALFA', 'JES', 'A', dia(6));
    await disponivel('CHARLIE', dia(2));
    const { status, corpo } = await mapa('JES', 'A');
    expect(status).toBe(200);
    expect(corpo.servico).toBe('JES');
    expect(corpo.cota).toMatchObject({ quantidade: 20, usadas: 1 });
    // uma célula por militar da seção e por dia do mês
    expect(corpo.celulas).toHaveLength(5 * diasDoMes(mes).length);
    expect(celula(corpo, 'ALFA', dia(5))!.motivo).toBeNull();
    expect(celula(corpo, 'ALFA', dia(6))!.motivo).toBe('Já está neste turno.');
    expect(celula(corpo, 'BRAVO', dia(5))!.motivo).toBe('Não é voluntário PJES');
    expect(celula(corpo, 'CHARLIE', dia(2))!.motivo).toBe('Afastado');
    expect(celula(corpo, 'DELTA', dia(5))!.motivo).toBe('Não marcou voluntariado neste horário');
    // quem não tem nada contra: a célula livre de um dia com voluntariado marcado é a única livre do dia
    expect(corpo.celulas.filter((c) => c.data === dia(5) && c.motivo === null).map((c) => c.militarId)).toEqual([militar.ALFA]);
  });

  it('com a cota esgotada, toda célula livre trava com a frase da cota', async () => {
    await api.banco.query('delete from cota where unidade_id = $1', [api.ids.secao]);
    await api.banco.query('delete from alocacao where escala_id = $1', [escalaId]);
    await criarCota(1);
    await alocar('DELTA', 'JES', 'A', dia(8));
    await disponivel('ALFA', dia(9));
    const { corpo } = await mapa('JES', 'A');
    // 6.279: o mapa traz a frase da cota esgotada (a mesma da recusa ao escalar), para a tela travar as livres sozinha quando a cota acabar
    expect(corpo.cota).toEqual({ quantidade: 1, usadas: 1, fraseEsgotada: fraseDaRecusa('esgotada', { nomeDoServico: 'JES', data: dia(1) }) });
    expect(celula(corpo, 'ALFA', dia(9))!.motivo).toBe(`A cota de JES em ${mesPorExtenso(mes)} acabou. Para escalar mais, aumente a cota na tela Cotas.`);
    // quem já tinha outro motivo continua com o dele
    expect(celula(corpo, 'BRAVO', dia(9))!.motivo).toBe('Não é voluntário PJES');
    expect(corpo.celulas.every((c) => c.motivo !== null)).toBe(true);
  });

  it('o Pronto, que é ordinário, não depende da cota: sem cota nenhuma, a célula do Pronto fica livre', async () => {
    await api.banco.query('delete from cota where unidade_id = $1', [api.ids.secao]);
    await api.banco.query('delete from alocacao where escala_id = $1', [escalaId]);
    const { corpo } = await mapa('Pronto', 'A');
    expect(corpo.cota).toBeNull();
    expect(celula(corpo, 'ECHO', dia(10))!.motivo).toBeNull();
  });

  it('o PJES antes do Pronto trava a célula do Pronto (6.83; o descanso depois do PJES, 6.108)', async () => {
    await api.banco.query('delete from alocacao where escala_id = $1', [escalaId]);
    // o JES da noite do dia 10 termina às 7h do dia 11, quando o Pronto A começa
    await alocar('ECHO', 'JES', 'B', dia(10));
    const { corpo } = await mapa('Pronto', 'A');
    expect(celula(corpo, 'ECHO', dia(11))!.motivo).toBe(DESCANSO_DO_PJES);
    // o inverso é permitido: o Pronto da noite do dia 20 e o JES das 7h do dia 21 não travam o JES
    await alocar('ECHO', 'Pronto', 'B', dia(20));
    await disponivel('ECHO', dia(21));
    await criarCota(20);
    const jes = await mapa('JES', 'A');
    expect(celula(jes.corpo, 'ECHO', dia(21))!.motivo).toBeNull();
    await api.banco.query('delete from cota where unidade_id = $1', [api.ids.secao]);
  });

  it('o mapa só vale para quem escala (403), e o turno de outra escala é 404', async () => {
    expect((await mapa('JES', 'A', 'semPapel')).status).toBe(403);
    const r = await api.pedir('escalante', 'GET', `/api/escalas/${escalaId}/mes/${mes}/lote?turnoId=00000000-0000-4000-8000-000000000999`);
    expect(r.status).toBe(404);
  });
});

describe('desfazer a escalada (POST /alocacoes/:id/desfazer-escalada)', () => {
  beforeAll(async () => {
    await api.banco.query('delete from alocacao where escala_id = $1', [escalaId]);
  });

  it('desfazer a escalada apaga sem marca de remoção; a pré-escala poderia escalar de novo', async () => {
    const r = await escalar('ECHO', 'Pronto', 'A', dia(12));
    expect(r.status).toBe(201);
    const { alocacaoId } = (await r.json()) as { alocacaoId: string };
    expect(await existe(alocacaoId)).toBe(true);
    const d = await desfazer(alocacaoId, { guarnicaoId: null, funcaoId: null });
    expect(d.status).toBe(200);
    expect(await existe(alocacaoId)).toBe(false);
    expect((await api.banco.query('select 1 from remocao where militar_id = $1 and data = $2::date', [militar.ECHO, dia(12)])).rows).toHaveLength(0);
    // sem a marca, escalar de novo (como a pré-escala faria) funciona
    expect((await escalar('ECHO', 'Pronto', 'A', dia(12))).status).toBe(201);
  });

  it('desfazer a escalada que mudou de vaga é 409 e nada muda', async () => {
    const r = await escalar('ECHO', 'Pronto', 'A', dia(13), { guarnicaoId: abt, funcaoId: motorista });
    expect(r.status).toBe(201);
    const { alocacaoId } = (await r.json()) as { alocacaoId: string };
    // a tela diz outra vaga (a do clique era a do Motorista; aqui a alocação foi movida para "sem função")
    await api.banco.query('update alocacao set guarnicao_id = null, funcao_id = null where id = $1', [alocacaoId]);
    const d = await desfazer(alocacaoId, { guarnicaoId: abt, funcaoId: motorista });
    expect(d.status).toBe(409);
    expect((await d.json()).erro).toBe('A escala mudou desde então. Não dá mais para desfazer.');
    expect(await existe(alocacaoId)).toBe(true);
  });

  it('com acúmulo, com a origem que não é manual ou que já sumiu, também é 409', async () => {
    const comAcumulo = (await (await escalar('ECHO', 'Pronto', 'A', dia(14), { guarnicaoId: abt, funcaoId: motorista })).json()) as { alocacaoId: string };
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: comAcumulo.alocacaoId, guarnicao_id: abt, funcao_id: chefe });
    expect((await desfazer(comAcumulo.alocacaoId, { guarnicaoId: abt, funcaoId: motorista })).status).toBe(409);
    expect(await existe(comAcumulo.alocacaoId)).toBe(true);
    const daPreEscala = await alocar('ALFA', 'Pronto', 'A', dia(15), { origem: 'pre_escala' });
    expect((await desfazer(daPreEscala, { guarnicaoId: null, funcaoId: null })).status).toBe(409);
    expect(await existe(daPreEscala)).toBe(true);
    expect((await desfazer('00000000-0000-4000-8000-000000000999', { guarnicaoId: null, funcaoId: null })).status).toBe(404);
  });

  it('quem não escala é 403', async () => {
    const id = await alocar('ALFA', 'Pronto', 'A', dia(16));
    const r = await api.pedir('semPapel', 'POST', `/api/alocacoes/${id}/desfazer-escalada`, { guarnicaoId: null, funcaoId: null });
    expect(r.status).toBe(403);
    expect(await existe(id)).toBe(true);
  });
});

describe('as vagas do dia para o menu do lote (o painel do dia, filtrado pelo turno)', () => {
  it('trazem "Sem função" e só as vagas em que ele cabe (sem CNH D, o Chefe fica de fora)', async () => {
    await api.banco.query('delete from alocacao where escala_id = $1', [escalaId]);
    const r = await api.pedir('escalante', 'GET', `${secao()}/grade/${mes}/militares/${militar.ECHO}/dias/${dia(18)}`);
    expect(r.status).toBe(200);
    const painel = (await r.json()) as PainelDoDia;
    const doTurno = painel.opcoes.filter((o) => o.escalaId === escalaId && o.servicos.some((s) => s.turnoId === servico.Pronto!.A));
    const funcoes = doTurno.map((o) => o.funcao);
    expect(funcoes).toContain(null);
    expect(funcoes).toContain('Motorista');
    expect(funcoes).not.toContain('Chefe');
    // o turno B (outra faixa) não traz a vaga do modelo, que está vinculado às 7h às 19h
    const doB = painel.opcoes.filter((o) => o.servicos.some((s) => s.turnoId === servico.Pronto!.B));
    expect(doB.map((o) => o.funcao)).toEqual([null]);
  });
});

// 6.103: o mapa lê o mês uma vez. A prova é que sai igual, célula a célula, ao que cada dia daria sozinho, inclusive nas pontas do mês
describe('o mapa do lote lendo o mês uma vez (6.103)', () => {
  const ultimo = diasDoMes(mes).at(-1)!;
  const antes = somarDias(dia(1), -1);
  const depois = somarDias(ultimo, 1);
  const turnosDoMapa = () => [servico.JES!.A, servico.JES!.B, servico.Pronto!.A, servico.Pronto!.B];

  beforeAll(async () => {
    await api.banco.query('delete from cota where unidade_id = $1', [api.ids.secao]);
    await inserir(api.banco, 'cota', { mes: `${mes}-01`, unidade_id: api.ids.secao, servico_id: servico.JES!.id, quantidade: 100, prioridade: 1 });
    const de = async (sigla: string) => (await api.banco.query<{ id: string }>('select id from unidade where sigla = $1 and mae_id = $2', [sigla, api.ids.gb])).rows[0]!.id;
    const [sb2, da] = [await de('2ª SB'), await de('DA')];
    const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const novo = async (nome: string, n: number, ...periodos: { unidade: string; desde?: string; ate?: string | null }[]) => {
      militar[nome] = await inserir(api.banco, 'militar', { matricula: `100${960 + n}-${n}`, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: true, de_teste: true });
      for (const p of periodos) await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: p.unidade, jornada: 'pronto', desde: p.desde ?? '2026-01-01', ate: p.ate ?? null, situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
    };
    for (const [nome, n] of [['FOXTROT', 1], ['GOLF', 2], ['HOTEL', 3], ['INDIA', 4]] as const) await novo(nome, n, { unidade: api.ids.secao });
    await novo('JULIET', 5, { unidade: sb2 });
    await novo('KILO', 6, { unidade: da });
    await novo('LIMA', 7, { unidade: api.ids.secao, ate: dia(10) }, { unidade: sb2, desde: dia(11) });
    // as pontas: o JES que passa da meia-noite no último dia do mês anterior, o Pronto no 1º do mês seguinte, o afastamento sobre o dia 1 e o voluntariado do último dia ao seguinte
    await alocar('FOXTROT', 'JES', 'B', antes);
    await alocar('GOLF', 'Pronto', 'A', depois);
    const tipo = (await api.banco.query<{ id: string }>('select id from tipo_afastamento where ativo limit 1')).rows[0]!.id;
    await inserir(api.banco, 'afastamento', { militar_id: militar.HOTEL, tipo_afastamento_id: tipo, inicio: antes, fim: dia(1) });
    await inserir(api.banco, 'disponibilidade', { militar_id: militar.INDIA, data: ultimo, inicio_min: 1140, fim_min: 1440, origem: 'manual' });
    await inserir(api.banco, 'disponibilidade', { militar_id: militar.INDIA, data: depois, inicio_min: 0, fim_min: 420, origem: 'manual' });
    // o trazido por uma parte do mês e o efetivo do alcance com a competência que acaba no meio dele
    await inserir(api.banco, 'vinculo_externo', { militar_id: militar.JULIET, unidade_id: api.ids.secao, desde: dia(10), ate: dia(20) });
    await inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: da, desde: '2026-01-01', ate: dia(15) });
    // um serviço em outra unidade (o choque olha todas), com o mesmo nome de um daqui
    const deLa = await inserir(api.banco, 'servico', { unidade_id: sb2, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
    const turnoDeLa = await inserir(api.banco, 'turno', { servico_id: deLa, letra: 'A', inicio: '07:00', fim: '19:00' });
    const escalaDeLa = (await (await api.pedir('admin', 'POST', `/api/unidades/${sb2}/escalas`, { nome: 'Ordinário 2ª SB' })).json()).id as string;
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escalaDeLa, deLa]);
    for (const d of [dia(1), dia(7), ultimo]) await inserir(api.banco, 'alocacao', { militar_id: militar.INDIA, escala_id: escalaDeLa, servico_id: deLa, turno_id: turnoDeLa, data: d, origem: 'manual' });
  });

  const doMapa = async (turnoId: string, opcoes: { semLeiturasDoMes?: boolean } = {}) => (await mapaDoLote(api.banco, escalaId, mes, turnoId, api.ids.secao, opcoes))!;

  it('o mapa do lote sai igual, célula a célula, ao que cada dia daria sozinho', async () => {
    for (const turnoId of turnosDoMapa()) {
      const rapido = await doMapa(turnoId);
      expect(rapido).toEqual(await doMapa(turnoId, { semLeiturasDoMes: true }));
    }
    // o cenário mexe mesmo nas pontas: o afastado no dia 1, a emenda vinda do mês anterior e a que vai para o seguinte, e o voluntariado que passa do último dia
    const jesB = await doMapa(servico.JES!.B);
    expect(celula(jesB, 'HOTEL', dia(1))!.motivo).toBe('Afastado');
    expect(celula(jesB, 'GOLF', ultimo)!.motivo).toBe(DESCANSO_DO_PJES);
    expect(celula(jesB, 'INDIA', ultimo)!.motivo).toBeNull();
    expect(celula(await doMapa(servico.Pronto!.A), 'FOXTROT', dia(1))!.motivo).toBe(DESCANSO_DO_PJES);
  });

  // 6.178.1: a trava da sobra que o mês seguinte já usou lê a cota do mês seguinte uma vez só, e não por dia: +3 consultas fixas (eram 12)
  // 6.187: as vagas do serviço (as guarnições na ordem dos cards) são lidas uma vez: +14 fixas
  it('o mapa do lote faz no máximo 2 × dias + 29 consultas', async () => {
    let n = 0;
    const contador = { query: (sql: string, params?: unknown[]) => { n++; return api.banco.query(sql, params); }, exec: (sql: string) => api.banco.exec(sql) } as Consulta;
    expect(await mapaDoLote(contador, escalaId, mes, servico.JES!.A, api.ids.secao)).not.toBeNull();
    expect(n).toBeLessThanOrEqual(2 * diasDoMes(mes).length + 29);
  });
});


// 6.187 (item 198): o motivo que sobra sem o voluntariado, as vagas do serviço e o mapa visto numa vaga. Fica no fim do arquivo: refaz as alocações e os vínculos.
describe('o mapa do lote com a vaga e sem o voluntariado (6.187)', () => {
  let aph: string;
  const SEM = 'Não marcou voluntariado neste horário';
  const limpar = async () => {
    await api.banco.query('delete from alocacao where escala_id = $1', [escalaId]);
    await api.banco.query('delete from cota where unidade_id = $1', [api.ids.secao]);
  };
  const naVaga = async (servicoNome: string, turno: 'A' | 'B', guarnicaoId: string, funcaoId: string) => {
    const r = await api.pedir('escalante', 'GET', `/api/escalas/${escalaId}/mes/${mes}/lote?turnoId=${servico[servicoNome]![turno]}&guarnicaoId=${guarnicaoId}&funcaoId=${funcaoId}`);
    return { status: r.status, corpo: (await r.json()) as MapaDoLote };
  };
  beforeAll(async () => {
    await limpar();
    await criarMilitar('JULIET', 10, { matricula: '100981-1', motorista: true, cnh: ['D'] });
    await criarMilitar('KILO', 11, { matricula: '100982-2', motorista: false, cnh: ['D'] });
  });

  it('a célula travada só pelo voluntariado diz o que sobra sem ele: livre, ou a frase da cota; a de outro motivo não traz o campo (Review Focus 1)', async () => {
    await criarCota(20);
    const livre = (await mapa('JES', 'A')).corpo;
    expect(celula(livre, 'DELTA', dia(22))).toEqual({ militarId: militar.DELTA, data: dia(22), motivo: SEM, motivoSemVoluntariado: null });
    expect(celula(livre, 'BRAVO', dia(22))).toEqual({ militarId: militar.BRAVO, data: dia(22), motivo: 'Não é voluntário PJES' });
    await limpar();
    await criarCota(1);
    await alocar('ECHO', 'JES', 'A', dia(8));
    const esgotada = (await mapa('JES', 'A')).corpo;
    expect(celula(esgotada, 'DELTA', dia(22))!.motivo).toBe(SEM);
    expect(celula(esgotada, 'DELTA', dia(22))!.motivoSemVoluntariado).toBe(`A cota de JES em ${mesPorExtenso(mes)} acabou. Para escalar mais, aumente a cota na tela Cotas.`);
    await limpar();
  });

  it('o mapa traz as vagas do serviço no turno, na ordem da composição; o turno sem guarnição não tem vaga', async () => {
    const a = (await mapa('Pronto', 'A')).corpo;
    expect(a.vagas).toEqual([{ guarnicaoId: abt, funcaoId: motorista, rotulo: 'Motorista, ABT' }, { guarnicaoId: abt, funcaoId: chefe, rotulo: 'Chefe, ABT' }]);
    expect((await mapa('Pronto', 'B')).corpo.vagas).toEqual([]);
  });

  it('numa vaga, quem não tem a CNH que ela pede trava com "pede CNH D", e o de fora do quadro com a frase dele', async () => {
    const { status, corpo } = await naVaga('Pronto', 'A', abt, chefe);
    expect(status).toBe(200);
    expect(celula(corpo, 'ECHO', dia(12))!.motivo).toBe('pede CNH D');
    expect(celula(corpo, 'KILO', dia(12))!.motivo).toBe('Fora do quadro de motoristas');
    expect(celula(corpo, 'JULIET', dia(12))!.motivo).toBeNull();
    // sem vaga, a CNH não entra
    expect(celula((await mapa('Pronto', 'A')).corpo, 'ECHO', dia(12))!.motivo).toBeNull();
  });

  it('a vaga com o máximo de gente trava o dia; abaixo do máximo, não; o acúmulo conta (Review Focus 2)', async () => {
    await limpar();
    const vagaDe = (funcaoId: string) => ({ guarnicao_id: abt, funcao_id: funcaoId });
    // Chefe (máximo 1) ocupado no dia 12 pelo turno que se mapeia
    await alocar('JULIET', 'Pronto', 'A', dia(12), vagaDe(chefe));
    // Motorista (máximo 3): duas pessoas no dia 13, três no dia 14
    for (const nome of ['ALFA', 'DELTA']) await alocar(nome, 'Pronto', 'A', dia(13), vagaDe(motorista));
    for (const nome of ['ALFA', 'DELTA', 'ECHO']) await alocar(nome, 'Pronto', 'A', dia(14), vagaDe(motorista));
    // o acúmulo do Chefe no dia 15
    const doMotorista = await alocar('ALFA', 'Pronto', 'A', dia(15), vagaDe(motorista));
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: doMotorista, guarnicao_id: abt, funcao_id: chefe });
    const doChefe = (await naVaga('Pronto', 'A', abt, chefe)).corpo;
    expect(celula(doChefe, 'KILO', dia(12))!.motivo).toBe('Fora do quadro de motoristas');
    expect(celula(doChefe, 'BRAVO', dia(12))!.motivo).toBe('pede CNH D');
    expect(celula(doChefe, 'JULIET', dia(12))!.motivo).toBe('Já está neste turno.');
    expect(celula(doChefe, 'JULIET', dia(16))!.motivo).toBeNull();
    expect(celula(doChefe, 'JULIET', dia(15))!.motivo).toBe('Chefe, ABT já preenchido');
    const doMot = (await naVaga('Pronto', 'A', abt, motorista)).corpo;
    expect(celula(doMot, 'BRAVO', dia(13))!.motivo).toBeNull();
    expect(celula(doMot, 'BRAVO', dia(14))!.motivo).toBe('Motorista, ABT já preenchido');
  });

  // 6.279: o mapa com vaga traz o máximo da função e quantos ocupam a vaga em cada dia, para a tela acertar a vaga cheia sem reler o mapa
  it('com vaga, o mapa traz o máximo da função e quantos ocupam a vaga em cada dia; sem vaga, não traz', async () => {
    await limpar();
    await alocar('JULIET', 'Pronto', 'A', dia(5), { guarnicao_id: abt, funcao_id: chefe });
    await alocar('ALFA', 'Pronto', 'A', dia(6), { guarnicao_id: abt, funcao_id: motorista });
    await alocar('DELTA', 'Pronto', 'A', dia(6), { guarnicao_id: abt, funcao_id: motorista });
    const doChefe = (await naVaga('Pronto', 'A', abt, chefe)).corpo;
    expect(doChefe.vaga).toEqual({ maximo: 1, ocupados: { [dia(5)]: 1 } });
    const doMotorista = (await naVaga('Pronto', 'A', abt, motorista)).corpo;
    expect(doMotorista.vaga).toEqual({ maximo: 3, ocupados: { [dia(6)]: 2 } });
    const semVaga = (await api.pedir('escalante', 'GET', `/api/escalas/${escalaId}/mes/${mes}/lote?turnoId=${servico.Pronto!.A}`)).json();
    expect((await semVaga).vaga).toBeUndefined();
  });

  it('a vaga cheia continua travada para quem só não marcou o voluntariado (Review Focus 5)', async () => {
    await limpar();
    await criarCota(20);
    await alocar('JULIET', 'Pronto', 'A', dia(17), { guarnicao_id: abt, funcao_id: chefe });
    await criarMilitar('LIMA', 12, { matricula: '100983-3', motorista: true, cnh: ['D'] });
    const corpo = (await naVaga('JES', 'A', abt, chefe)).corpo;
    expect(celula(corpo, 'LIMA', dia(17))).toEqual({ militarId: militar.LIMA, data: dia(17), motivo: SEM, motivoSemVoluntariado: 'Chefe, ABT já preenchido' });
  });

  it('quem está noutro serviço na mesma hora, sem guarnição, continua travado na vaga (a alocação não se move de um serviço para outro)', async () => {
    await limpar();
    await criarCota(20);
    await disponivel('ALFA', dia(24));
    await alocar('ALFA', 'JES', 'A', dia(24));
    expect(celula((await naVaga('Pronto', 'A', abt, motorista)).corpo, 'ALFA', dia(24))!.motivo).toBe('Já escalado neste horário');
  });

  it('a função sem limite nunca fica preenchida; a vaga precisa dos dois ids e ser deste turno', async () => {
    await limpar();
    const r = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
      nome: 'APH', vigencia: mes, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: null, cnhExigida: null }] },
    });
    aph = ((await r.json()) as { id: string }).id;
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/vinculos/${mes}`, { itens: [{ guarnicaoId: abt, inicio: '07:00', fim: '19:00' }, { guarnicaoId: aph, inicio: '07:00', fim: '19:00' }] })).status).toBe(200);
    for (const nome of ['ALFA', 'DELTA', 'ECHO']) await alocar(nome, 'Pronto', 'A', dia(19), { guarnicao_id: aph, funcao_id: motorista });
    const corpo = (await naVaga('Pronto', 'A', aph, motorista)).corpo;
    expect(celula(corpo, 'BRAVO', dia(19))!.motivo).toBeNull();
    expect(corpo.vagas.map((v) => v.rotulo)).toContain('Motorista, APH');
    const so = async (q: string) => (await api.pedir('escalante', 'GET', `/api/escalas/${escalaId}/mes/${mes}/lote?turnoId=${servico.Pronto!.A}&${q}`)).status;
    expect(await so(`guarnicaoId=${abt}`)).toBe(400);
    expect(await so(`funcaoId=${chefe}`)).toBe(400);
    expect(await so(`guarnicaoId=${aph}&funcaoId=${chefe}`)).toBe(404);
    // a guarnição não está no turno B
    expect((await naVaga('Pronto', 'B', abt, chefe)).status).toBe(404);
  });
});

// 6.196 (item 199): quem está no turno sem guarnição (a pré-escala o pôs ali, 6.40) vai para a vaga com o clique do lote. Fica no fim do arquivo: refaz as alocações e os vínculos.
describe('o lote move para a vaga quem está no turno sem guarnição (6.196)', () => {
  const SEM = 'Não marcou voluntariado neste horário';
  const NO_TURNO = 'Já está neste turno.';
  const motorABT = () => ({ guarnicaoId: abt, funcaoId: motorista });
  const chefeABT = () => ({ guarnicaoId: abt, funcaoId: chefe });
  const rotulada = { motorista: () => ({ ...motorABT(), rotulo: 'Motorista, ABT' }), chefe: () => ({ ...chefeABT(), rotulo: 'Chefe, ABT' }) };
  const limpar = async () => {
    await api.banco.query('delete from alocacao where escala_id = $1', [escalaId]);
    await api.banco.query('delete from cota where unidade_id = $1', [api.ids.secao]);
  };
  const naVaga = async (servicoNome: string, vaga: { guarnicaoId: string; funcaoId: string }) =>
    (await (await api.pedir('escalante', 'GET', `/api/escalas/${escalaId}/mes/${mes}/lote?turnoId=${servico[servicoNome]!.A}&guarnicaoId=${vaga.guarnicaoId}&funcaoId=${vaga.funcaoId}`)).json()) as MapaDoLote;
  const solto = (nome: string, servicoNome: string, data: string) => alocar(nome, servicoNome, 'A', data, { origem: 'pre_escala' });
  const vagaDa = async (alocacaoId: string) => (await api.banco.query<{ guarnicao_id: string | null; funcao_id: string | null }>('select guarnicao_id, funcao_id from alocacao where id = $1', [alocacaoId])).rows[0]!;

  beforeAll(async () => {
    await limpar();
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/vinculos/${mes}`, { itens: [{ guarnicaoId: abt, inicio: '07:00', fim: '19:00' }] })).status).toBe(200);
  });

  it('com a vaga, quem está no turno sem guarnição fica livre e marcado para mover; o clique move a mesma alocação e o "voltar ao turno" a devolve (Review Focus 3)', async () => {
    const id = await solto('ALFA', 'Pronto', dia(6));
    const mapaDaVaga = await naVaga('Pronto', motorABT());
    expect(celula(mapaDaVaga, 'ALFA', dia(6))).toEqual({ militarId: militar.ALFA, data: dia(6), motivo: null, moverAlocacaoId: id });
    // quem não está no turno não ganha a marca
    expect(celula(mapaDaVaga, 'ECHO', dia(6))).toEqual({ militarId: militar.ECHO, data: dia(6), motivo: null });
    const r = await escalar('ALFA', 'Pronto', 'A', dia(6), motorABT());
    expect(r.status).toBe(201);
    expect(await r.json()).toMatchObject({ alocacaoId: id, movida: true });
    expect(await vagaDa(id)).toEqual({ guarnicao_id: abt, funcao_id: motorista });
    // agora ele tem função no turno: continua travado
    expect(celula(await naVaga('Pronto', motorABT()), 'ALFA', dia(6))!.motivo).toBe(NO_TURNO);
    expect((await api.pedir('escalante', 'POST', `/api/alocacoes/${id}/voltar-ao-turno`, motorABT())).status).toBe(200);
    expect(await vagaDa(id)).toEqual({ guarnicao_id: null, funcao_id: null });
  });

  // 6.198: quem decide se criou ou moveu é a gravação, e não o mapa que a tela leu antes (outra pessoa pode ter posto o militar no turno nesse meio tempo)
  it('a resposta diz se moveu: a escalada nova vem com `movida: false`; a que achou o militar no turno sem função, com `movida: true` e o mesmo id', async () => {
    await limpar();
    const nova = (await (await escalar('ALFA', 'Pronto', 'A', dia(20))).json()) as { alocacaoId: string; movida: boolean };
    expect(nova.movida).toBe(false);
    const moveu = await (await escalar('ALFA', 'Pronto', 'A', dia(20), motorABT())).json();
    expect(moveu).toMatchObject({ alocacaoId: nova.alocacaoId, movida: true });
    const direto = await (await escalar('ALFA', 'Pronto', 'A', dia(21), motorABT())).json();
    expect(direto).toMatchObject({ movida: false });
  });

  it('mover não gasta cota: com a cota esgotada, quem já está no turno segue livre para a vaga e a conta não muda', async () => {
    await limpar();
    await criarCota(1);
    await disponivel('ECHO', dia(7));
    const id = await solto('ECHO', 'JES', dia(7));
    const mapaDaVaga = await naVaga('JES', motorABT());
    expect(mapaDaVaga.cota).toMatchObject({ quantidade: 1, usadas: 1 });
    expect(celula(mapaDaVaga, 'ECHO', dia(7))).toEqual({ militarId: militar.ECHO, data: dia(7), motivo: null, moverAlocacaoId: id });
    expect(celula(mapaDaVaga, 'ALFA', dia(5))!.motivo).toBe(`A cota de JES em ${mesPorExtenso(mes)} acabou. Para escalar mais, aumente a cota na tela Cotas.`);
    expect((await escalar('ECHO', 'JES', 'A', dia(7), motorABT())).status).toBe(201);
    expect((await naVaga('JES', motorABT())).cota).toMatchObject({ quantidade: 1, usadas: 1 });
  });

  it('a CNH e a vaga cheia continuam travando quem está no turno, com o motivo delas', async () => {
    await limpar();
    await solto('DELTA', 'Pronto', dia(8));
    await solto('LIMA', 'Pronto', dia(8));
    await alocar('JULIET', 'Pronto', 'A', dia(8), { guarnicao_id: abt, funcao_id: chefe });
    const doChefe = await naVaga('Pronto', chefeABT());
    expect(celula(doChefe, 'DELTA', dia(8))!.motivo).toBe('pede CNH D');
    expect(celula(doChefe, 'LIMA', dia(8))!.motivo).toBe('Chefe, ABT já preenchido');
    expect(celula(doChefe, 'JULIET', dia(8))!.motivo).toBe(NO_TURNO);
  });

  it('só o voluntariado trava o movimento: diz o que sobra sem ele', async () => {
    await limpar();
    await criarCota(20);
    const id = await solto('DELTA', 'JES', dia(9));
    expect(celula(await naVaga('JES', motorABT()), 'DELTA', dia(9))).toEqual({ militarId: militar.DELTA, data: dia(9), motivo: SEM, motivoSemVoluntariado: null, moverAlocacaoId: id });
    expect(celula((await mapa('JES', 'A')).corpo, 'DELTA', dia(9))!.aoEscolher).toEqual({ motivo: SEM, motivoSemVoluntariado: null, vagas: [rotulada.motorista()] });
  });

  it('sem a vaga no pedido continua "Já está neste turno.", e vêm as vagas do dia em que ele cabe, para o "escolher a cada clique"', async () => {
    await limpar();
    const semCnh = await solto('ALFA', 'Pronto', dia(10));
    await solto('LIMA', 'Pronto', dia(10));
    const semLugar = await solto('ALFA', 'Pronto', dia(11));
    // no dia 11 o Motorista (máximo 3) está cheio: ALFA, sem CNH D, não cabe em vaga nenhuma
    for (const nome of ['BRAVO', 'DELTA', 'ECHO']) await alocar(nome, 'Pronto', 'A', dia(11), { guarnicao_id: abt, funcao_id: motorista });
    const corpo = (await mapa('Pronto', 'A')).corpo;
    expect(celula(corpo, 'ALFA', dia(10))).toEqual({ militarId: militar.ALFA, data: dia(10), motivo: NO_TURNO, moverAlocacaoId: semCnh, aoEscolher: { motivo: null, vagas: [rotulada.motorista()] } });
    expect(celula(corpo, 'LIMA', dia(10))!.aoEscolher!.vagas).toEqual([rotulada.motorista(), rotulada.chefe()]);
    // 6.198: sem vaga em que caiba, o "escolher a cada clique" diz o motivo de verdade; o "sem função" continua "Já está neste turno."
    expect(celula(corpo, 'ALFA', dia(11))).toEqual({ militarId: militar.ALFA, data: dia(11), motivo: NO_TURNO, moverAlocacaoId: semLugar, aoEscolher: { motivo: 'Motorista, ABT já preenchido', vagas: [] } });
    // quem tem função no turno não se move
    expect(celula(corpo, 'BRAVO', dia(11))).toEqual({ militarId: militar.BRAVO, data: dia(11), motivo: NO_TURNO });
  });

  it('o turno sem vaga nenhuma não tem movimento', async () => {
    await limpar();
    await alocar('ALFA', 'Pronto', 'B', dia(12), { origem: 'pre_escala' });
    expect(celula((await mapa('Pronto', 'B')).corpo, 'ALFA', dia(12))).toEqual({ militarId: militar.ALFA, data: dia(12), motivo: NO_TURNO });
  });

  const vagasCheias = async (data: string) => {
    for (const nome of ['BRAVO', 'DELTA', 'ECHO']) await alocar(nome, 'Pronto', 'A', data, { guarnicao_id: abt, funcao_id: motorista });
  };

  it('o afastado no dia continua travado para mover, com o motivo, nos dois jeitos de escolher a vaga (6.198)', async () => {
    await limpar();
    const id = await solto('CHARLIE', 'Pronto', dia(2)); // afastado nos dias 2 e 3
    expect(celula(await naVaga('Pronto', motorABT()), 'CHARLIE', dia(2))!.motivo).toBe('Afastado');
    expect(celula((await mapa('Pronto', 'A')).corpo, 'CHARLIE', dia(2))!.aoEscolher).toEqual({ motivo: 'Afastado', vagas: [] });
    const r = await escalar('CHARLIE', 'Pronto', 'A', dia(2), motorABT());
    expect(r.status).toBe(409);
    expect(await vagaDa(id)).toEqual({ guarnicao_id: null, funcao_id: null });
  });

  it('quem tem choque no dia continua travado para mover, com o motivo, com vaga em que caiba ou sem nenhuma (6.198)', async () => {
    await limpar();
    // um serviço do meio do dia, que cruza o Pronto das 7h às 19h sem ser o mesmo horário
    const meioDoDia = await inserir(api.banco, 'turno', { servico_id: servico.JES!.id, letra: 'C', inicio: '12:00', fim: '18:00' });
    const noMeio = (data: string) => inserir(api.banco, 'alocacao', { militar_id: militar.ALFA, escala_id: escalaId, servico_id: servico.JES!.id, turno_id: meioDoDia, data, origem: 'manual' });
    const id = await solto('ALFA', 'Pronto', dia(14));
    await noMeio(dia(14));
    await solto('ALFA', 'Pronto', dia(15));
    await noMeio(dia(15));
    await vagasCheias(dia(15));
    expect(celula(await naVaga('Pronto', motorABT()), 'ALFA', dia(14))!.motivo).toBe('Choque de horário');
    const corpo = (await mapa('Pronto', 'A')).corpo;
    expect(celula(corpo, 'ALFA', dia(14))!.aoEscolher).toEqual({ motivo: 'Choque de horário', vagas: [rotulada.motorista()] });
    expect(celula(corpo, 'ALFA', dia(15))!.aoEscolher).toEqual({ motivo: 'Choque de horário', vagas: [] });
    expect((await escalar('ALFA', 'Pronto', 'A', dia(14), motorABT())).status).toBe(409);
    expect(await vagaDa(id)).toEqual({ guarnicao_id: null, funcao_id: null });
  });

  it('sem vaga em que caiba, "Ignorar voluntariado" não destrava: o que sobra sem ele é o motivo das vagas (6.198)', async () => {
    await limpar();
    await criarCota(20);
    await solto('ALFA', 'JES', dia(16)); // sem voluntariado no dia e sem CNH D
    for (const nome of ['BRAVO', 'DELTA', 'ECHO']) await alocar(nome, 'JES', 'A', dia(16), { guarnicao_id: abt, funcao_id: motorista });
    expect(celula((await mapa('JES', 'A')).corpo, 'ALFA', dia(16))!.aoEscolher).toEqual({ motivo: SEM, motivoSemVoluntariado: 'Motorista, ABT já preenchido', vagas: [] });
  });

  // muda o vínculo do mês: fica por último
  it('quando toda vaga pede CNH, quem não tem lê "pede CNH D" (ou que está fora do quadro); a vaga cheia de quem tem vale mais (6.198)', async () => {
    await limpar();
    const r = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
      nome: 'UR', vigencia: mes, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: chefe, minimo: 1, maximo: 1, cnhExigida: 'D' }] },
    });
    const ur = ((await r.json()) as { id: string }).id;
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/vinculos/${mes}`, { itens: [{ guarnicaoId: ur, inicio: '07:00', fim: '19:00' }] })).status).toBe(200);
    for (const nome of ['ALFA', 'KILO', 'LIMA']) await solto(nome, 'Pronto', dia(18));
    const corpo = (await mapa('Pronto', 'A')).corpo;
    expect(celula(corpo, 'ALFA', dia(18))!.aoEscolher).toEqual({ motivo: 'pede CNH D', vagas: [] });
    expect(celula(corpo, 'KILO', dia(18))!.aoEscolher).toEqual({ motivo: 'Fora do quadro de motoristas', vagas: [] });
    expect(celula(corpo, 'LIMA', dia(18))!.aoEscolher!.vagas.map((v) => v.rotulo)).toEqual(['Chefe, UR']);
    await alocar('JULIET', 'Pronto', 'A', dia(18), { guarnicao_id: ur, funcao_id: chefe });
    expect(celula((await mapa('Pronto', 'A')).corpo, 'LIMA', dia(18))!.aoEscolher).toEqual({ motivo: 'Chefe, UR já preenchido', vagas: [] });
  });
});

// 6.203 (item 93): o lote não manda justificativa, então o clique num turno que já começou é recusado fora do rascunho; o mapa passa a travar a célula antes do clique
describe('o turno que já começou (6.203)', () => {
  const COMECOU = 'Turno que já começou: use o painel do dia.';
  const SO_ADMINISTRADOR = 'Esta escala já foi remessada. Só o administrador altera.';
  const DIGA_O_MOTIVO = 'Diga o motivo da alteração (pelo menos 10 letras).';
  // meio-dia do dia 10: o turno das 7h já começou, o das 19h ainda não
  const agora = { dia: dia(10), minutos: 12 * 60 };
  const doPronto = async (turno: 'A' | 'B', vaga?: { guarnicaoId: string; funcaoId: string }) => (await mapaDoLote(api.banco, escalaId, mes, servico.Pronto![turno], api.ids.secao, { agora, vaga }))!;
  const estado = async (e: 'previa' | 'publicada' | 'retificada' | 'remessada' | null) => {
    await api.banco.query('delete from escala_estado where escala_id = $1', [escalaId]);
    if (e) await api.banco.query('insert into escala_estado (escala_id, unidade_id, mes, estado) values ($1, $2, $3::date, $4)', [escalaId, api.ids.secao, `${mes}-01`, e]);
  };
  beforeAll(async () => {
    await api.banco.query('delete from alocacao where escala_id = $1', [escalaId]);
    // o teste de antes trocou o vínculo do mês: volta o ABT
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/vinculos/${mes}`, { itens: [{ guarnicaoId: abt, inicio: '07:00', fim: '19:00' }] })).status).toBe(200);
  });
  afterAll(async () => {
    await estado(null);
  });

  it('em rascunho nada trava: o clique aceita o que já começou', async () => {
    await estado(null);
    expect(celula(await doPronto('A'), 'ECHO', dia(9))!.motivo).toBeNull();
  });

  it.each(['previa', 'publicada', 'retificada', 'remessada'] as const)('com a escala em %s, o que já começou trava com a frase, para todos, e o que não começou segue', async (e) => {
    await estado(e);
    // na remessada, o que não começou também trava, com a frase da remessa (6.206)
    const semComecar = e === 'remessada' ? SO_ADMINISTRADOR : null;
    const a = await doPronto('A');
    expect(a.celulas.filter((c) => c.data <= dia(10)).every((c) => c.motivo === COMECOU)).toBe(true);
    expect(celula(a, 'ECHO', dia(11))!.motivo).toBe(semComecar);
    const b = await doPronto('B');
    expect(celula(b, 'ECHO', dia(9))!.motivo).toBe(COMECOU);
    expect(celula(b, 'ECHO', dia(10))!.motivo).toBe(semComecar);
  });

  it('quem está no turno sem guarnição não é oferecido para uma vaga no que já começou (com vaga e em "escolher a cada clique")', async () => {
    await estado('publicada');
    await alocar('ECHO', 'Pronto', 'A', dia(10));
    await alocar('ECHO', 'Pronto', 'A', dia(12));
    const vaga = { guarnicaoId: abt, funcaoId: motorista };
    expect(celula(await doPronto('A', vaga), 'ECHO', dia(10))).toEqual({ militarId: militar.ECHO, data: dia(10), motivo: COMECOU });
    expect(celula(await doPronto('A'), 'ECHO', dia(10))).toEqual({ militarId: militar.ECHO, data: dia(10), motivo: COMECOU });
    expect(celula(await doPronto('A', vaga), 'ECHO', dia(12))!.moverAlocacaoId).toEqual(expect.any(String));
  });

  // 6.206: na escala remessada, o que não começou também é recusado no clique; o mapa diz a frase que o servidor daria a quem clica
  it.each([['escalante', 403, SO_ADMINISTRADOR], ['admin', 400, DIGA_O_MOTIVO]] as const)('remessada: para o %s, o turno futuro trava com a frase que o clique daria (%i)', async (quem, status, frase) => {
    await limparAlocacoes();
    await estado('remessada');
    await alocar('ECHO', 'Pronto', 'A', dia(12));
    for (const q of ['', `&guarnicaoId=${abt}&funcaoId=${motorista}`]) {
      const r = await api.pedir(quem, 'GET', `/api/escalas/${escalaId}/mes/${mes}/lote?turnoId=${servico.Pronto!.A}${q}`);
      expect(r.status).toBe(200);
      const corpo = (await r.json()) as MapaDoLote;
      expect(corpo.celulas.length).toBeGreaterThan(0);
      expect(corpo.celulas.filter((c) => c.motivo !== frase)).toEqual([]);
      // quem está no turno sem guarnição também não é oferecido para a vaga
      expect(celula(corpo, 'ECHO', dia(12))).toEqual({ militarId: militar.ECHO, data: dia(12), motivo: frase });
    }
    const clique = await api.pedir(quem, 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar.DELTA, data: dia(12), turnoId: servico.Pronto!.A, guarnicaoId: null, funcaoId: null });
    expect(clique.status).toBe(status);
    expect(((await clique.json()) as { erro: string }).erro).toBe(frase);
  });

  // 6.206: o Remover do lote não tem mapa: a Grade diz, em cada serviço, por que o clique seria recusado
  describe('o Remover (6.206)', () => {
    const blocoDe = (g: GradeDoMes, id: string) => g.grupos.flatMap((x) => x.linhas).flatMap((l) => Object.values(l.dias).flat()).find((b) => b.alocacaoId === id)!;
    const ids: Record<string, string> = {};
    const marcada = async (quem: 'escalante' | 'admin' = 'escalante') => marcarTravasDoRemover(api.banco, api.usuarios[quem], await montarGradeDoMes(api.banco, api.ids.secao, mes), agora);
    const travas = (g: GradeDoMes) => Object.fromEntries(Object.entries(ids).map(([nome, id]) => [nome, blocoDe(g, id).travaNoLote ?? null]));
    beforeAll(async () => {
      await limparAlocacoes();
      ids.ontem = await alocar('ECHO', 'Pronto', 'A', dia(9));
      ids.hojeA = await alocar('DELTA', 'Pronto', 'A', dia(10));
      ids.hojeB = await alocar('ALFA', 'Pronto', 'B', dia(10));
      ids.depois = await alocar('ECHO', 'Pronto', 'A', dia(11));
      // o serviço "Não usa escala nem guarnição" (6.106): sem escala, fora da trava do passado
      const solto = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Sobreaviso', tipo: 'ordinario', cor: '#2F8F5B', sem_escala: true });
      const turnoSolto = await inserir(api.banco, 'turno', { servico_id: solto, letra: 'A', inicio: '07:00', fim: '19:00' });
      ids.semEscala = await inserir(api.banco, 'alocacao', { militar_id: militar.DELTA, escala_id: null, servico_id: solto, turno_id: turnoSolto, data: dia(3), origem: 'manual' });
    });
    afterAll(async () => {
      await api.banco.query('delete from alocacao where id = $1', [ids.semEscala]);
    });

    it('em rascunho nenhum serviço trava', async () => {
      await estado(null);
      expect(travas(await marcada())).toEqual({ ontem: null, hojeA: null, hojeB: null, depois: null, semEscala: null });
    });

    it.each(['previa', 'publicada', 'retificada'] as const)('em %s trava o que já começou; o que não começou e o serviço sem escala seguem', async (e) => {
      await estado(e);
      expect(travas(await marcada())).toEqual({ ontem: COMECOU, hojeA: COMECOU, hojeB: null, depois: null, semEscala: null });
    });

    it.each([['escalante', 403, SO_ADMINISTRADOR], ['admin', 400, DIGA_O_MOTIVO]] as const)('remessada: para o %s, o futuro trava com a frase que o Remover daria (%i)', async (quem, status, frase) => {
      await estado('remessada');
      expect(travas(await marcada(quem))).toEqual({ ontem: COMECOU, hojeA: COMECOU, hojeB: frase, depois: frase, semEscala: null });
      // a rota da Grade manda a marca (o mês do teste ainda não começou)
      const grade = (await (await api.pedir(quem, 'GET', `${secao()}/grade/${mes}`)).json()) as GradeDoMes;
      expect(blocoDe(grade, ids.depois!).travaNoLote).toBe(frase);
      const clique = await api.pedir(quem, 'DELETE', `/api/alocacoes/${ids.depois}`);
      expect(clique.status).toBe(status);
      expect(((await clique.json()) as { erro: string }).erro).toBe(frase);
    });
  });
});
