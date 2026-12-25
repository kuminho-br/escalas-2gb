import { somarMeses, type Cota, type EfetivoDoDia, type EscalaDoMes } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { horariosDaUnidade } from '../src/escala/horarios.ts';
import { planejarPreEscala } from '../src/escala/pre-escala.ts';
import { blocosDaSecao } from '../src/voluntariado/leitura.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.98.6, Tarefa 4: o mês lê o serviço e a guarnição adaptados, só a partir do mês em que valem. Cenário fictício (D7): 2º GB > 1ª SB (adapta) e 2ª SB (não). A escala é a do GB; a 1ª SB a lança.
let api: ApiDeTeste;
let sb2: string;
let escala: string;
let pronto: string;
let prontoSb: string;
let bioma: string;
let biomaSb: string;
let abt: string;
let abtSb: string;
let funcao: string;
let militar: string;
const atual = hojeRecife().slice(0, 7);
const prox = somarMeses(atual, 1);
const dia = (mes: string, n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const linha = async <T>(sql: string, p: unknown[] = []) => (await api.banco.query<T>(sql, p)).rows;
const criar = async (caminho: string, corpo: unknown) => {
  const r = await api.pedir('admin', 'POST', caminho, corpo);
  expect(r.status, `${caminho} ${await r.clone().text()}`).toBeLessThan(300);
  return ((await r.json()) as { id: string }).id;
};
const pedir = async <T>(metodo: string, caminho: string, corpo?: unknown) => {
  const r = await api.pedir('admin', metodo, caminho, corpo);
  expect(r.status, `${metodo} ${caminho} ${await r.clone().text()}`).toBeLessThan(300);
  return (await r.json()) as T;
};
const turnoDe = async (servico: string, letra: string) => (await linha<{ id: string }>('select id from turno where servico_id = $1 and letra = $2', [servico, letra]))[0]!.id;
const doMes = async (mes: string, unidade?: string) => pedir<EscalaDoMes>('GET', `/api/escalas/${escala}/mes/${mes}${unidade ? `?unidade=${unidade}` : ''}`);
const inicios = (e: EscalaDoMes) => [...new Set(e.dias[9]!.faixas.map((f) => f.inicio))].sort();
const escalar = (mes: string, d: number, turnoId: string, extra: Record<string, unknown> = {}) =>
  api.pedir('admin', 'POST', `/api/escalas/${escala}/alocacoes?unidade=${api.ids.secao}`, { militarId: militar, data: dia(mes, d), turnoId, guarnicaoId: null, funcaoId: null, ...extra });

beforeAll(async () => {
  api = await montarApi();
  sb2 = (await linha<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb]))[0]!.id;
  // 6.174: os blocos do voluntariado vêm dos serviços que consideram o voluntariado (a opção, e não o tipo)
  const servico = async (nome: string, tipo: string, turnos: [string, string, string][], consideraVoluntariado = false) => {
    const id = await criar(`/api/unidades/${api.ids.gb}/servicos`, { nome, tipo, operacao: null, rotuloImpressao: null, cor: '#2F8F5B', consideraVoluntariado });
    for (const [letra, inicio, fim] of turnos) await criar(`/api/servicos/${id}/turnos`, { letra, inicio, fim });
    return id;
  };
  pronto = await servico('Pronto', 'ordinario', [['A', '07:00', '19:00'], ['B', '19:00', '07:00']]);
  bioma = await servico('Bioma M', 'diaria', [['A', '00:00', '07:00']], true);
  funcao = await criar(`/api/unidades/${api.ids.gb}/funcoes`, { nome: 'Combatente NM' });
  abt = await criar(`/api/unidades/${api.ids.gb}/guarnicoes`, { nome: 'ABT NM', vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: funcao, minimo: 0, maximo: 3, cnhExigida: null }] } });
  escala = await criar(`/api/unidades/${api.ids.gb}/escalas`, { nome: 'Ordinário NM' });
  await pedir('PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [pronto, bioma] });
  await pedir('PUT', `/api/escalas/${escala}/vinculos/${atual}`, { itens: [{ guarnicaoId: abt, inicio: '07:00', fim: '19:00' }] });

  // a 1ª SB adapta os três a partir do mês seguinte; o Pronto dela passa o turno A para 08–20
  // 6.306: o serviço fixo (o Pronto) não se adapta mais pela rota, e a cópia ficaria com outro nome; a adaptação de antes, com o nome dele, é semeada direto, como a de uma base antiga (o assunto aqui é a leitura do mês)
  prontoSb = (await linha<{ id: string }>(
    `insert into servico (unidade_id, nome, tipo, operacao, rotulo_impressao, cor, ativo, tira_do_expediente, sem_escala, considera_voluntariado, ese_categoria_id, quem_tira, adapta_id, adaptacao_desde)
     select $2, nome, tipo, operacao, rotulo_impressao, cor, true, tira_do_expediente, sem_escala, considera_voluntariado, ese_categoria_id, quem_tira, id, $3::date from servico where id = $1 returning id`,
    [pronto, api.ids.secao, `${prox}-01`],
  ))[0]!.id;
  await api.banco.query('insert into turno (servico_id, letra, inicio, fim, ese_turno_id) select $2, letra, inicio, fim, ese_turno_id from turno where servico_id = $1', [pronto, prontoSb]);
  await pedir('PATCH', `/api/turnos/${await turnoDe(prontoSb, 'A')}`, { letra: 'A', inicio: '08:00', fim: '20:00' });
  biomaSb = (await pedir<{ id: string }>('POST', `/api/servicos/${bioma}/adaptar`, { unidadeId: api.ids.secao, desde: prox })).id;
  abtSb = (await pedir<{ id: string }>('POST', `/api/guarnicoes/${abt}/adaptar`, { unidadeId: api.ids.secao, desde: prox, nome: 'ABT da SB' })).id;

  const posto = (await linha<{ id: string }>("select id from posto_grad where sigla = 'SD'"))[0]!.id;
  militar = await inserir(api.banco, 'militar', { matricula: '100830-1', posto_grad_id: posto, nome_guerra: 'NOMES', voluntario_pjes: true, antiguidade: 900 });
  await inserir(api.banco, 'rastreio', { militar_id: militar, unidade_id: api.ids.secao, equipe_id: await equipePadrao(api.banco, 'Alfa'), jornada: 'pronto', desde: `${atual}-01` });
});
afterAll(async () => {
  await api.fechar();
});

describe('6.98.6: a escala do mês lê o que está em vigor', () => {
  // o dia 5 é do mesmo grupo do dia 1 no ciclo de quatro equipes: o lançado à mão ali não desencontra a pré-escala com a Alfa no dia 1
  it('antes do início o turno é o do GB; no mês, o adaptado, só para a 1ª SB', async () => {
    expect(inicios(await doMes(atual, api.ids.secao))).toContain('07:00');
    expect(inicios(await doMes(atual, api.ids.secao))).not.toContain('08:00');
    expect(inicios(await doMes(prox, api.ids.secao))).toEqual(['00:00', '08:00', '19:00']);
    expect(inicios(await doMes(prox, sb2))).toContain('07:00');
    expect(inicios(await doMes(prox))).toContain('07:00');
  });

  it('a guarnição adaptada entra na faixa nova do serviço, com o nome da cópia', async () => {
    const faixas = (await doMes(prox, api.ids.secao)).dias[9]!.faixas;
    expect(faixas.find((f) => f.inicio === '08:00')!.guarnicoes.map((g) => [g.guarnicaoId, g.nome])).toEqual([[abtSb, 'ABT da SB']]);
    expect((await doMes(atual, api.ids.secao)).dias[9]!.faixas.find((f) => f.inicio === '07:00')!.guarnicoes.map((g) => g.guarnicaoId)).toEqual([abt]);
  });

  it('a alocação manual aceita o turno adaptado, na vaga da guarnição adaptada, e recusa o do GB', async () => {
    const doGb = await escalar(prox, 5, await turnoDe(pronto, 'A'));
    expect([doGb.status, ((await doGb.json()) as { erro: string }).erro]).toEqual([409, 'Este turno não faz parte desta escala.']);
    const dela = await escalar(prox, 5, await turnoDe(prontoSb, 'A'), { guarnicaoId: abtSb, funcaoId: funcao });
    expect(dela.status, await dela.clone().text()).toBeLessThan(300);
    expect(await linha('select servico_id, unidade_id from alocacao where militar_id = $1 and data = $2::date', [militar, dia(prox, 5)])).toEqual([{ servico_id: prontoSb, unidade_id: api.ids.secao }]);
  });

  it('o painel do dia da Grade, a pré-escala e o efetivo do dia da 1ª SB usam o turno adaptado', async () => {
    const painel = await pedir<{ opcoes: { escalaId: string; inicio: string }[] }>('GET', `/api/unidades/${api.ids.secao}/grade/${prox}/militares/${militar}/dias/${dia(prox, 9)}`);
    expect(painel.opcoes.filter((o) => o.escalaId === escala).map((o) => o.inicio)).toContain('08:00');
    const alfa = await equipePadrao(api.banco, 'Alfa');
    const plano = await planejarPreEscala(api.banco, escala, prox, alfa, api.ids.secao);
    // as do Pronto vêm na escala (sem `escalaId` nulo, que é o do expediente)
    const doPronto = plano.novas.filter((n) => n.escalaId !== null);
    expect(doPronto.length).toBeGreaterThan(0);
    expect(doPronto.every((n) => n.servicoId === prontoSb)).toBe(true);
    const efetivo = await pedir<EfetivoDoDia>('GET', `/api/unidades/${api.ids.secao}/efetivo-do-dia/${dia(prox, 5)}`);
    expect(JSON.stringify(efetivo.guarnicoes)).toContain('ABT da SB');
    expect(JSON.stringify(efetivo.guarnicoes)).toContain('08:00');
  });

  it('os horários de choque e os blocos do voluntariado do mês também', async () => {
    expect((await horariosDaUnidade(api.banco, api.ids.secao, prox)).horarios['Pronto|A']).toMatchObject({ ini: 480 });
    expect((await horariosDaUnidade(api.banco, api.ids.secao, atual)).horarios['Pronto|A']).toMatchObject({ ini: 420 });
    await pedir('PATCH', `/api/turnos/${await turnoDe(biomaSb, 'A')}`, { letra: 'A', inicio: '00:00', fim: '06:00' });
    expect((await blocosDaSecao(api.banco, api.ids.secao, prox)).some((b) => b.fim === 360)).toBe(true);
    expect((await blocosDaSecao(api.banco, api.ids.secao, atual)).some((b) => b.fim === 360)).toBe(false);
  });

  it('a cota da 1ª SB no serviço do GB conta as alocações no adaptado', async () => {
    await pedir('POST', `/api/unidades/${api.ids.secao}/cotas`, { mes: prox, servicoId: bioma, quantidade: 1, prioridade: 1 });
    const primeira = await escalar(prox, 12, await turnoDe(biomaSb, 'A'));
    expect(primeira.status, await primeira.clone().text()).toBeLessThan(300);
    const cotas = await pedir<Cota[]>('GET', `/api/unidades/${api.ids.secao}/cotas?mes=${prox}`);
    expect(cotas.find((c) => c.servicoId === bioma)!.distribuidas).toBe(1);
    const segunda = await escalar(prox, 14, await turnoDe(biomaSb, 'A'));
    expect(((await segunda.json()) as { erro: string }).erro).toContain('acabou');
  });

  it('a meta do dia com o modelo do GB aparece como a guarnição adaptada no efetivo', async () => {
    await pedir('PUT', `/api/unidades/${api.ids.secao}/meta-do-dia/${dia(prox, 20)}`, { guarnicoes: [abt] });
    const efetivo = await pedir<EfetivoDoDia>('GET', `/api/unidades/${api.ids.secao}/efetivo-do-dia/${dia(prox, 20)}`);
    expect(efetivo.guarnicoes.map((g) => g.guarnicaoId)).toEqual([abtSb]);
    expect((await linha('select guarnicao_id from meta_dia_item i join meta_dia m on m.id = i.meta_dia_id where m.unidade_id = $1 and m.data = $2::date', [api.ids.secao, dia(prox, 20)]))).toEqual([{ guarnicao_id: abt }]);
  });

  it('com o item travado pelo GB neste mês, o seguinte volta ao turno do GB', async () => {
    const trava = await criar(`/api/unidades/${api.ids.gb}/travas`, { assunto: 'servicos', itemId: pronto });
    const meses = somarMeses(atual, 2);
    expect(inicios(await doMes(meses, api.ids.secao))).toContain('07:00');
    await api.banco.query('delete from trava where id = $1', [trava]);
    expect(inicios(await doMes(meses, api.ids.secao))).toContain('08:00');
  });
});

describe('6.98.6: a trava nunca esconde o que já foi lançado', () => {
  const doDia = async (mes: string, d: number) => JSON.stringify((await doMes(mes, api.ids.secao)).dias[d - 1]);

  it('o mês montado com a adaptação continua com ela depois da trava; o mês vazio volta ao de cima', async () => {
    const montado = somarMeses(atual, 4);
    const vazio = somarMeses(atual, 5);
    expect((await escalar(montado, 5, await turnoDe(prontoSb, 'A'))).status).toBeLessThan(300);
    const trava = await criar(`/api/unidades/${api.ids.gb}/travas`, { assunto: 'servicos', itemId: pronto });
    expect(inicios(await doMes(montado, api.ids.secao))).toContain('08:00');
    expect(await doDia(montado, 5)).toContain('NOMES');
    expect((await escalar(montado, 9, await turnoDe(prontoSb, 'A'))).status).toBeLessThan(300);
    expect(inicios(await doMes(vazio, api.ids.secao))).toContain('07:00');
    await api.banco.query('delete from trava where id = $1', [trava]);
  });

  it('o mês montado com o de cima durante a trava continua com ele depois que ela sai', async () => {
    const montado = somarMeses(atual, 6);
    const trava = await inserir(api.banco, 'trava', { assunto: 'servicos', unidade_id: api.ids.gb, item_id: pronto, marcada_por: api.usuarios.gestorGb, marcada_em: `${somarMeses(atual, -1)}-10T12:00:00-03:00` });
    expect((await escalar(montado, 5, await turnoDe(pronto, 'A'))).status).toBeLessThan(300);
    await api.banco.query('update trava set retirada_por = $2, retirada_em = now() where id = $1', [trava, api.usuarios.gestorGb]);
    expect(inicios(await doMes(montado, api.ids.secao))).toContain('07:00');
    expect(await doDia(montado, 5)).toContain('NOMES');
    expect(inicios(await doMes(somarMeses(atual, 7), api.ids.secao))).toContain('08:00');
  });
});
