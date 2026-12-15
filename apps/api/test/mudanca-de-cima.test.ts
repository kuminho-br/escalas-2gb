import { mesPorExtenso, somarMeses } from 'contratos';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.98.7: a mudança no item de cima avisa as unidades que o adaptaram. Cenário fictício (D7): 2º GB (dona) > 1ª SB (adapta).
let api: ApiDeTeste;
let sb2: string;
let militar: string;
let auxiliarGb: Pessoa;
const atual = hojeRecife().slice(0, 7);
const prox = somarMeses(atual, 1);
let n = 0;
const linha = async <T>(sql: string, p: unknown[] = []) => (await api.banco.query<T>(sql, p)).rows;
const criar = async (caminho: string, corpo: unknown) => {
  const r = await api.pedir('admin', 'POST', caminho, corpo);
  expect(r.status, `${caminho} ${await r.clone().text()}`).toBeLessThan(300);
  return ((await r.json()) as { id: string }).id;
};
const gravar = async (metodo: string, caminho: string, corpo?: unknown, quem: 'admin' | 'gestorGb' = 'gestorGb') => {
  const r = await api.pedir(quem, metodo, caminho, corpo);
  expect(r.status, `${metodo} ${caminho} ${await r.clone().text()}`).toBeLessThan(300);
  return r.json();
};
const dados = (nome: string, extra: Record<string, unknown> = {}) => ({ nome, tipo: 'diaria', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', ...extra });
const adaptar = (tipo: string, id: string) => criar(`/api/${tipo}/${id}/adaptar`, { unidadeId: api.ids.secao, desde: prox });
/** Um serviço do GB com um turno, e a adaptação da 1ª SB. */
const servicoAdaptado = async () => {
  const nome = `Mudado ${++n}`;
  const origem = await criar(`/api/unidades/${api.ids.gb}/servicos`, dados(nome));
  await criar(`/api/servicos/${origem}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' });
  const copia = await adaptar('servicos', origem);
  const turno = (await linha<{ id: string }>('select id from turno where servico_id = $1', [origem]))[0]!.id;
  return { nome, origem, copia, turno };
};
const mudancas = (item: string) => linha<{ id: string; o_que: string[]; modo: string; unidade_id: string }>('select id, o_que, modo, unidade_id from mudanca_de_cima where item_id = $1 order by feita_em', [item]);
const avisos = (item: string) => linha<{ adaptacao_id: string; unidade_id: string; lido: boolean }>('select a.adaptacao_id, a.unidade_id, a.lido_em is not null as lido from aviso_de_mudanca a join mudanca_de_cima m on m.id = a.mudanca_id where m.item_id = $1', [item]);

beforeAll(async () => {
  api = await montarApi();
  sb2 = (await linha<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb]))[0]!.id;
  const sd = (await linha<{ id: string }>("select id from posto_grad where sigla = 'SD'"))[0]!.id;
  militar = await inserir(api.banco, 'militar', { matricula: '100871-2', posto_grad_id: sd, nome_guerra: 'M987B' });
  auxiliarGb = await entrarComo(api, { matricula: '100872-3', nome: 'AUXMC', nivel: { papel: 'escalante', unidadeId: api.ids.gb } });
});
afterAll(async () => {
  await api.fechar();
});

describe('6.98.7: registrar a mudança e avisar', () => {
  it('mudar o item sem adaptação embaixo não registra nada', async () => {
    const s = await criar(`/api/unidades/${api.ids.gb}/servicos`, dados('Sem cópia'));
    await gravar('PATCH', `/api/servicos/${s}`, dados('Sem cópia', { cor: '#000000' }));
    expect(await mudancas(s)).toEqual([]);
  });

  it('mudar os turnos do serviço avisa a 1ª SB, com o que mudou "os turnos"', async () => {
    const x = await servicoAdaptado();
    await gravar('PATCH', `/api/turnos/${x.turno}`, { letra: 'A', inicio: '07:00', fim: '19:00' });
    expect(await mudancas(x.origem)).toMatchObject([{ o_que: ['os turnos'], modo: 'avisar', unidade_id: api.ids.gb }]);
    expect(await avisos(x.origem)).toEqual([{ adaptacao_id: x.copia, unidade_id: api.ids.secao, lido: false }]);
  });

  it('gravações do mesmo dia somam numa mudança', async () => {
    const x = await servicoAdaptado();
    for (const inicio of ['06:00', '07:00', '09:00']) await gravar('PATCH', `/api/turnos/${x.turno}`, { letra: 'A', inicio, fim: '20:00' });
    await gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#111111' }));
    expect(await mudancas(x.origem)).toMatchObject([{ o_que: ['os turnos', 'os dados'] }]);
    expect(await avisos(x.origem)).toHaveLength(1);
  });

  it('aviso lido volta a não lido com nova gravação no mesmo dia', async () => {
    const x = await servicoAdaptado();
    await gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#222222' }));
    await api.banco.query('update aviso_de_mudanca set lido_em = now(), lido_por = $2 where adaptacao_id = $1', [x.copia, api.usuarios.admin]);
    await gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#333333' }));
    expect(await avisos(x.origem)).toMatchObject([{ lido: false }]);
  });

  it('mudança no dia seguinte é outra mudança', async () => {
    const x = await servicoAdaptado();
    await gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#444444' }));
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(Date.now() + 26 * 3600 * 1000));
      await gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#555555' }));
    } finally {
      vi.useRealTimers();
    }
    expect(await mudancas(x.origem)).toHaveLength(2);
  });

  it('a adaptação desfeita antes de hoje não recebe aviso', async () => {
    const x = await servicoAdaptado();
    await api.banco.query('update servico set adaptacao_desde = $2::date, adaptacao_ate = $2::date where id = $1', [x.copia, `${somarMeses(atual, -2)}-01`]);
    await gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#666666' }));
    expect(await mudancas(x.origem)).toEqual([]);
  });

  it('a gravação recusada não registra nada', async () => {
    const x = await servicoAdaptado();
    const r = await api.pedir('gestorGb', 'PATCH', `/api/turnos/${x.turno}`, { letra: 'A', inicio: 'x', fim: '20:00' });
    expect(r.status).toBe(400);
    expect(await mudancas(x.origem)).toEqual([]);
  });

  it('cada rota do serviço diz o que mudou', async () => {
    const x = await servicoAdaptado();
    const casos: [string, () => Promise<unknown>][] = [
      ['os dados', () => gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#777777' }))],
      ['a situação', () => gravar('POST', `/api/servicos/${x.origem}/situacao`, { ativo: true })],
      ['os turnos', () => gravar('POST', `/api/servicos/${x.origem}/turnos`, { letra: 'B', inicio: '20:00', fim: '08:00' })],
      ['os turnos', async () => gravar('DELETE', `/api/turnos/${(await linha<{ id: string }>("select id from turno where servico_id = $1 and letra = 'B'", [x.origem]))[0]!.id}`)],
    ];
    for (const [oQue, fazer] of casos) {
      await api.banco.query('delete from mudanca_de_cima where item_id = $1', [x.origem]);
      await fazer();
      expect(await mudancas(x.origem), oQue).toMatchObject([{ o_que: [oQue] }]);
    }
  });

  it('cada rota da guarnição e da escala diz o que mudou', async () => {
    const funcao = await criar(`/api/unidades/${api.ids.gb}/funcoes`, { nome: 'Combatente 987' });
    const versao = { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: funcao, minimo: 0, maximo: 2, cnhExigida: null }] };
    const g = await criar(`/api/unidades/${api.ids.gb}/guarnicoes`, { nome: 'ABT 987', vigencia: atual, versao });
    await adaptar('guarnicoes', g);
    const s = await criar(`/api/unidades/${api.ids.gb}/servicos`, dados('Da escala 987'));
    await criar(`/api/servicos/${s}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' });
    const e = await criar(`/api/unidades/${api.ids.gb}/escalas`, { nome: 'Rotina 987' });
    await gravar('PUT', `/api/escalas/${e}/servicos`, { servicoIds: [s] });
    await adaptar('escalas', e);
    const casos: [string, string, () => Promise<unknown>][] = [
      [g, 'os dados', () => gravar('PATCH', `/api/guarnicoes/${g}`, { nome: 'ABT 987' })],
      [g, 'a situação', () => gravar('POST', `/api/guarnicoes/${g}/situacao`, { ativa: true, aPartirDe: prox })],
      [g, `a versão de ${mesPorExtenso(prox)}`, () => gravar('PUT', `/api/guarnicoes/${g}/versoes/${prox}`, versao)],
      [e, 'os dados', () => gravar('PATCH', `/api/escalas/${e}`, { nome: 'Rotina 987', titulo: 'X', militaresDoc: 'todos', diasDoc: 'todos' })],
      [e, 'a situação', () => gravar('POST', `/api/escalas/${e}/situacao`, { ativa: true })],
      [e, 'os serviços', () => gravar('PUT', `/api/escalas/${e}/servicos`, { servicoIds: [s] })],
      [e, `os vínculos de ${mesPorExtenso(prox)}`, () => gravar('PUT', `/api/escalas/${e}/vinculos/${prox}`, { itens: [{ guarnicaoId: g, inicio: '08:00', fim: '20:00' }] })],
      [e, `a ordem de ${mesPorExtenso(prox)}`, () => gravar('PUT', `/api/escalas/${e}/ordem/${prox}`, { itens: [{ guarnicaoId: g, funcaoId: funcao, vaga: 1 }] })],
    ];
    for (const [item, oQue, fazer] of casos) {
      await api.banco.query('delete from mudanca_de_cima where item_id = $1', [item]);
      await fazer();
      expect(await mudancas(item), oQue).toMatchObject([{ o_que: [oQue] }]);
    }
  });
});

const erro = async (r: Response) => ((await r.json()) as { erro?: string }).erro;
const mudarDados = (x: { origem: string; nome: string }, cor: string) => gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor }));
const ultima = async (item: string) => (await mudancas(item)).at(-1)!.id;
const forcar = (mudancaId: string, quem: 'admin' | 'gestorGb' | 'escalante' = 'gestorGb') => api.pedir(quem, 'POST', `/api/mudancas/${mudancaId}/forcar`);
const guardas = (copia: string) => linha<{ desde: string; ate: string | null }>("select to_char(desde, 'YYYY-MM') as desde, to_char(ate, 'YYYY-MM') as ate from adaptacao_guardada where adaptacao_id = $1", [copia]);
const travasDoItem = (item: string) => linha<{ marcada_por: string }>('select marcada_por from trava where item_id = $1 and retirada_em is null', [item]);
const emVigor = async (item: string, mes: string) => (await linha<{ id: string }>('select servico_em_vigor($1, $2, $3::date) as id', [item, api.ids.secao, `${mes}-01`]))[0]!.id;
const voltar = (copia: string, desde: string) => api.pedir('escalante', 'POST', `/api/servicos/${copia}/voltar-a-usar-adaptacao`, { desde });
const ficha = async (id: string, quem: 'admin' | 'gestorGb' | 'escalante') => {
  const unidade = quem === 'escalante' ? `?unidade=${api.ids.secao}` : '';
  return (await (await api.pedir(quem, 'GET', `/api/servicos/${id}${unidade}`)).json()) as Record<string, any>;
};
const forcado = async () => {
  const x = await servicoAdaptado();
  await mudarDados(x, '#888888');
  const mudanca = await ultima(x.origem);
  expect((await forcar(mudanca)).status).toBe(200);
  return { ...x, mudanca };
};
const soltar = async (origem: string) => expect((await api.pedir('gestorGb', 'DELETE', `/api/unidades/${api.ids.gb}/travas/servicos?item=${origem}`)).status).toBe(200);

describe('6.98.7: forçar, voltar a usar e ficar ciente', () => {
  it('forçar marca a trava do item na dona e guarda as adaptações a partir do mês seguinte', async () => {
    const x = await forcado();
    expect(await travasDoItem(x.origem)).toEqual([{ marcada_por: api.usuarios.gestorGb }]);
    expect(await guardas(x.copia)).toEqual([{ desde: prox, ate: null }]);
    expect(await mudancas(x.origem)).toMatchObject([{ modo: 'forcar' }]);
    expect(await emVigor(x.origem, prox)).toBe(x.origem);
  });

  it('forçar com o tema travado na dona não cria trava do item', async () => {
    const x = await servicoAdaptado();
    await mudarDados(x, '#999999');
    expect((await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/travas`, { assunto: 'servicos' })).status).toBe(201);
    expect((await forcar(await ultima(x.origem))).status).toBe(200);
    expect(await travasDoItem(x.origem)).toEqual([]);
    expect(await guardas(x.copia)).toHaveLength(1);
    await api.banco.query('delete from trava');
  });

  it('o auxiliar avisa e não força', async () => {
    const x = await servicoAdaptado();
    const r = await auxiliarGb.pedir('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#ABABAB' }));
    expect(r.status).toBe(200);
    const mudanca = await ultima(x.origem);
    const f = await auxiliarGb.pedir('POST', `/api/mudancas/${mudanca}/forcar`);
    expect([f.status, await erro(f)]).toEqual([403, 'Só o gestor força a mudança. Ela foi avisada às unidades de baixo.']);
    expect(await avisos(x.origem)).toHaveLength(1);
  });

  it('só a última mudança se força, e forçar duas vezes é 409', async () => {
    const x = await servicoAdaptado();
    await mudarDados(x, '#010101');
    const primeira = await ultima(x.origem);
    await api.banco.query("update mudanca_de_cima set feita_em = now() - interval '2 days' where id = $1", [primeira]);
    await mudarDados(x, '#020202');
    const antiga = await forcar(primeira);
    expect([antiga.status, await erro(antiga)]).toEqual([409, 'Só a última mudança do item pode ser forçada.']);
    const nova = await ultima(x.origem);
    expect((await forcar(nova)).status).toBe(200);
    const denovo = await forcar(nova);
    expect([denovo.status, await erro(denovo)]).toEqual([409, 'Esta mudança já foi forçada.']);
    // depois de forçada, uma gravação nova no mesmo dia é outra mudança
    await mudarDados(x, '#030303');
    expect(await mudancas(x.origem)).toHaveLength(3);
    expect((await forcar('00000000-0000-0000-0000-000000000000')).status).toBe(404);
  });

  it('voltar a usar sob trava é recusado com a sigla', async () => {
    const x = await forcado();
    const r = await voltar(x.copia, prox);
    expect([r.status, await erro(r)]).toEqual([409, 'O cadastro de cima continua travado por 2º GB. Para voltar a usar a adaptação, a trava precisa sair.']);
  });

  it('sem a trava, voltar a usar a partir do mês fecha a guarda e a cópia vale de novo', async () => {
    const x = await forcado();
    await soltar(x.origem);
    expect(await emVigor(x.origem, prox)).toBe(x.origem);
    const passado = await voltar(x.copia, somarMeses(atual, -1));
    expect([passado.status, await erro(passado)]).toEqual([400, 'A adaptação volta a valer a partir deste mês ou de um mês seguinte.']);
    expect((await voltar(x.copia, somarMeses(prox, 1))).status).toBe(200);
    expect(await guardas(x.copia)).toEqual([{ desde: prox, ate: prox }]);
    expect(await emVigor(x.origem, prox)).toBe(x.origem);
    expect(await emVigor(x.origem, somarMeses(prox, 1))).toBe(x.copia);
    const semGuarda = await voltar(x.copia, prox);
    expect([semGuarda.status, await erro(semGuarda)]).toEqual([409, 'Esta adaptação não está guardada.']);
    const naoE = await api.pedir('admin', 'POST', `/api/servicos/${x.origem}/voltar-a-usar-adaptacao`, { desde: prox });
    expect([naoE.status, await erro(naoE)]).toEqual([400, 'Este cadastro não é uma adaptação.']);
  });

  it('voltar a usar antes do começo da guarda a apaga', async () => {
    const x = await forcado();
    await soltar(x.origem);
    expect((await voltar(x.copia, atual)).status).toBe(200);
    expect(await guardas(x.copia)).toEqual([]);
    expect(await emVigor(x.origem, prox)).toBe(x.copia);
  });

  it('voltar a usar com escala lançada na origem é recusado com o mês seguinte', async () => {
    const x = await forcado();
    await soltar(x.origem);
    const depois = somarMeses(prox, 1);
    const escala = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: `Lançada ${x.nome}`, titulo: 'X', militares_doc: 'todos', dias_doc: 'todos' });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, x.origem]);
    await inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: escala, unidade_id: api.ids.secao, servico_id: x.origem, turno_id: x.turno, data: `${depois}-05`, origem: 'manual' });
    const r = await voltar(x.copia, prox);
    expect([r.status, await erro(r)]).toEqual([409, `Já há escala lançada com o cadastro de cima em ${mesPorExtenso(depois)}. A adaptação pode voltar a valer a partir de ${mesPorExtenso(somarMeses(depois, 1))}.`]);
  });

  it('ciente marca o aviso como lido, e a ficha deixa de trazer a mudança', async () => {
    const x = await servicoAdaptado();
    await mudarDados(x, '#121212');
    const antes = await ficha(x.copia, 'escalante');
    expect(antes.mudancaDeCima).toMatchObject({ de: '2º GB', oQue: ['os dados'], feitaEm: hojeRecife(), forcada: false });
    for (let i = 0; i < 2; i++) expect((await api.pedir('escalante', 'POST', `/api/avisos-de-mudanca/${antes.mudancaDeCima.avisoId}/ciente`)).status).toBe(200);
    expect((await ficha(x.copia, 'escalante')).mudancaDeCima).toBeUndefined();
    expect((await api.pedir('escalante', 'POST', '/api/avisos-de-mudanca/00000000-0000-0000-0000-000000000000/ciente')).status).toBe(404);
  });

  it('desfazer apaga a guarda e os avisos da cópia', async () => {
    const x = await forcado();
    expect((await api.pedir('escalante', 'POST', `/api/servicos/${x.copia}/desfazer-adaptacao`, { desde: atual })).status).toBe(200);
    expect(await guardas(x.copia)).toEqual([]);
    expect(await linha('select 1 from aviso_de_mudanca where adaptacao_id = $1', [x.copia])).toEqual([]);
  });

  it('as unidades que adaptaram vêm na ordem dos números das siglas: a 1ª SB antes da 10ª SB (6.206)', async () => {
    const decima = await inserir(api.banco, 'unidade', { mae_id: api.ids.gb, sigla: '10ª SB', nome: '10ª Seção de Bombeiros', tipo: 'secao', desde: '2026-01-01' });
    const x = await servicoAdaptado();
    await criar(`/api/servicos/${x.origem}/adaptar`, { unidadeId: decima, desde: prox });
    expect((await ficha(x.origem, 'gestorGb')).abaixo!.unidades.map((u: { sigla: string }) => u.sigla)).toEqual(['1ª SB', '10ª SB']);
  });

  it('a ficha da dona traz as unidades que adaptaram e a última mudança; a da cópia, o aviso e a guarda', async () => {
    const x = await servicoAdaptado();
    await criar(`/api/servicos/${x.origem}/adaptar`, { unidadeId: sb2, desde: prox });
    await mudarDados(x, '#232323');
    const dona = await ficha(x.origem, 'gestorGb');
    expect(dona.abaixo).toEqual({ unidades: [{ sigla: '1ª SB', guardadaDesde: null }, { sigla: '2ª SB', guardadaDesde: null }], ultimaMudanca: { id: await ultima(x.origem), oQue: ['os dados'], feitaEm: hojeRecife(), forcada: false, podeForcar: true } });
    expect((await ficha(x.origem, 'escalante')).abaixo).toBeUndefined();
    expect((await forcar(await ultima(x.origem))).status).toBe(200);
    expect((await ficha(x.origem, 'gestorGb')).abaixo).toMatchObject({ unidades: [{ sigla: '1ª SB', guardadaDesde: prox }, { sigla: '2ª SB', guardadaDesde: prox }], ultimaMudanca: { forcada: true, podeForcar: false } });
    const copia = await ficha(x.copia, 'escalante');
    expect(copia.mudancaDeCima).toMatchObject({ forcada: true });
    expect(copia.guardadaPorMudanca).toEqual({ desde: prox, travadaPor: '2º GB', podeVoltar: false });
    await soltar(x.origem);
    expect((await ficha(x.copia, 'escalante')).guardadaPorMudanca).toEqual({ desde: prox, travadaPor: null, podeVoltar: true });
  });

  it('a lista marca a mudança por ler e a adaptação guardada no mês', async () => {
    const x = await forcado();
    const daLista = async (consulta: string) => ((await (await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/servicos${consulta}`)).json()) as Record<string, unknown>[]).find((s) => s.id === x.copia)!;
    expect((await daLista('')).mudouEmCima).toBe(true);
    expect((await daLista('')).guardadoPor ?? null).toBeNull();
    await api.banco.query('update adaptacao_guardada set desde = $2::date where adaptacao_id = $1', [x.copia, `${atual}-01`]);
    expect((await daLista('')).guardadoPor).toBe('2º GB');
  });
});

describe('6.98.7: depois de forçar', () => {
  it('a lista não marca guardado no mês lançado com a adaptação', async () => {
    const x = await forcado();
    // a guarda e a cópia valendo já neste mês
    await api.banco.query('update servico set adaptacao_desde = $2::date where id = $1', [x.copia, `${atual}-01`]);
    await api.banco.query('update adaptacao_guardada set desde = $2::date where adaptacao_id = $1', [x.copia, `${atual}-01`]);
    const naLista = async () => ((await (await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/servicos`)).json()) as Record<string, unknown>[]).find((s) => s.id === x.copia)!.guardadoPor ?? null;
    expect(await naLista()).toBe('2º GB');
    const turno = (await linha<{ id: string }>('select id from turno where servico_id = $1', [x.copia]))[0]!.id;
    const escala = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: `Do mês ${x.nome}`, titulo: 'X', militares_doc: 'todos', dias_doc: 'todos' });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, x.copia]);
    await api.banco.query('delete from adaptacao_guardada where adaptacao_id = $1', [x.copia]);
    await inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: escala, unidade_id: api.ids.secao, servico_id: x.copia, turno_id: turno, data: `${atual}-12`, origem: 'manual' });
    await inserir(api.banco, 'adaptacao_guardada', { assunto: 'servicos', adaptacao_id: x.copia, unidade_id: api.ids.secao, mudanca_id: x.mudanca, desde: `${atual}-01` });
    expect(await naLista()).toBeNull();
  });

  it('forçar uma mudança já lida volta a avisar a unidade', async () => {
    const x = await servicoAdaptado();
    await mudarDados(x, '#454545');
    await api.banco.query('update aviso_de_mudanca set lido_em = now(), lido_por = $2 where adaptacao_id = $1', [x.copia, api.usuarios.admin]);
    expect((await forcar(await ultima(x.origem))).status).toBe(200);
    expect((await ficha(x.copia, 'escalante')).mudancaDeCima).toMatchObject({ forcada: true });
  });

  it('o auxiliar da dona edita uma escala adaptada embaixo: avisa, não força, e a ficha não oferece', async () => {
    const e = await criar(`/api/unidades/${api.ids.gb}/escalas`, { nome: 'Do auxiliar 987' });
    await adaptar('escalas', e);
    expect((await auxiliarGb.pedir('PATCH', `/api/escalas/${e}`, { nome: 'Do auxiliar 987', titulo: 'OUTRO', militaresDoc: 'todos', diasDoc: 'todos' })).status).toBe(200);
    const f = await auxiliarGb.pedir('POST', `/api/mudancas/${await ultima(e)}/forcar`);
    expect([f.status, await erro(f)]).toEqual([403, 'Só o gestor força a mudança. Ela foi avisada às unidades de baixo.']);
    const dona = (await (await auxiliarGb.pedir('GET', `/api/escalas/${e}`)).json()) as { abaixo: { ultimaMudanca: { podeForcar: boolean; oQue: string[] } } };
    expect(dona.abaixo.ultimaMudanca).toMatchObject({ oQue: ['os dados'], podeForcar: false });
  });
});
