// 6.140.1: o pedido do militar. As listas só trazem o que passa na conferência completa; a lista do caminho 2A diz o militar de cada serviço (ou por que não há nenhum); o aceite do outro militar é
// sempre exigido; os serviços da escala dos oficiais não entram em permuta. Cenário fictício, dezembro de 2026 (o relógio fica em 8/12).
import type { ListaDeTroca, MinhaPermuta, OpcoesDoPedido } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { servicosQuePodemTrocar } from '../src/permutas/permutas.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje('2026-12-08');

let api: ApiDeTeste;
let escala: string;
let dosOficiais: string;
let abt: string;
let combatente: string;
let peixoto: Pessoa;
let ramalho: Pessoa;
const servico: Record<string, { id: string; a: string; b?: string }> = {};
const militar: Record<string, string> = {};
const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;
const MSG_OFICIAIS = 'Os serviços da escala dos oficiais não entram em permuta.';

const servicoComTurnos = async (nome: string, tipo: string, turnos: [string, string, string][]) => {
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B' });
  const ids: Record<string, string> = {};
  for (const [letra, inicio, fim] of turnos) ids[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
  servico[nome] = { id, a: ids.a!, b: ids.b };
};
const alocar = (nome: string, servicoNome: string, letra: 'a' | 'b', data: string, escalaId = escala) =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome], escala_id: escalaId, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]![letra]!, data,
    guarnicao_id: escalaId === escala ? abt : null, funcao_id: escalaId === escala ? combatente : null, origem: 'manual',
  });
const limpar = () => api.banco.exec('delete from permuta_item; delete from permuta; delete from alocacao');
const lista = async (quem: Pessoa, alocacaoId: string): Promise<ListaDeTroca> => {
  const r = await quem.pedir('GET', `/api/permutas/opcoes/${alocacaoId}/lista`);
  expect(r.status, await r.clone().text()).toBe(200);
  return r.json();
};
const opcoes = async (quem: Pessoa, alocacaoId: string, militarId?: string): Promise<OpcoesDoPedido> =>
  (await quem.pedir('GET', `/api/minhas-permutas/opcoes?alocacaoId=${alocacaoId}${militarId ? `&militarId=${militarId}` : ''}`)).json();
const pedir = (quem: Pessoa, minha: string, dele: string) => quem.pedir('POST', '/api/minhas-permutas', { minhaAlocacao: minha, alocacaoDoColega: dele, motivo: 'Consulta médica' });
const parametro = async (chave: string, valor: 'true' | 'false') => expect((await api.pedir('admin', 'POST', `${secao()}/parametros`, { chave, valor, vigencia: '2026-12' })).status).toBe(201);

const criarMilitar = async (nome: string, matricula: string) => {
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const id = await inserir(api.banco, 'militar', { matricula, posto_grad_id: sd, nome_guerra: nome, motorista: false, cnh: [], voluntario_pjes: false });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-10-01' });
  militar[nome] = id;
  return id;
};

beforeAll(async () => {
  api = await montarApi();
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  await servicoComTurnos('Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  await servicoComTurnos('JES', 'pjes', [['A', '08:00', '20:00']]);
  await servicoComTurnos('Bioma', 'diaria', [['A', '08:00', '16:00']]);
  const g = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: '2026-11', versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: combatente, minimo: 1, maximo: 40, cnhExigida: null }] },
  });
  abt = (await g.json()).id;
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.Pronto!.id, servico.JES!.id, servico.Bioma!.id] })).status).toBe(200);
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/2026-12`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }, { guarnicaoId: abt, inicio: '20:00', fim: '08:00' }, { guarnicaoId: abt, inicio: '08:00', fim: '16:00' }] })).status).toBe(200);
  dosOficiais = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Dos oficiais' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${dosOficiais}/servicos`, { servicoIds: [servico.JES!.id] })).status).toBe(200);
  await api.banco.query("update escala set distribuicao = 'rodada_de_cotas' where id = $1", [dosOficiais]);
  for (const e of [escala, dosOficiais]) await inserir(api.banco, 'escala_estado', { escala_id: e, mes: '2026-12-01', estado: 'publicada' });
  peixoto = await entrarComo(api, { matricula: '101510-1', nome: 'PEIXOTO' });
  ramalho = await entrarComo(api, { matricula: '101511-2', nome: 'RAMALHO' });
  militar.PEIXOTO = peixoto.militarId;
  militar.RAMALHO = ramalho.militarId;
  for (const id of [peixoto.militarId, ramalho.militarId]) await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-10-01' });
  await api.banco.query('update militar set voluntario_pjes = true where id = any($1::uuid[])', [[peixoto.militarId, ramalho.militarId]]);
  await criarMilitar('LIMA', '101512-3');
  await criarMilitar('COSTA', '101513-4');
});
afterAll(async () => {
  await api.fechar();
});

describe('as listas só com o que passa na conferência completa', () => {
  it('quem só tem serviços do mesmo tipo em choque com os meus não aparece (Review Focus 1)', async () => {
    await limpar();
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(10));
    // o LIMA tem um Pronto A no dia 12, mas eu já estou no JES desse dia, no mesmo horário: não posso assumir o dele
    await alocar('LIMA', 'Pronto', 'a', dia(12));
    await alocar('PEIXOTO', 'JES', 'a', dia(12));
    const boa = await alocar('COSTA', 'Pronto', 'a', dia(14));
    const o = await opcoes(peixoto, minha);
    expect(o.militares.map((m) => m.nome)).toEqual(['SD COSTA']);
    expect((await opcoes(peixoto, minha, militar.COSTA)).servicos!.map((s) => s.alocacaoId)).toEqual([boa]);
    expect((await opcoes(peixoto, minha, militar.LIMA)).servicos).toEqual([]);
  });

  it('a lista traz o militar de cada serviço, em ordem de dia, e sem "porquê"', async () => {
    await limpar();
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(10));
    const c = await alocar('COSTA', 'Pronto', 'a', dia(20));
    const l = await alocar('LIMA', 'Pronto', 'b', dia(15));
    const r = await lista(peixoto, minha);
    expect(r.porQueNenhum).toBeNull();
    expect(r.servicos.map((s) => [s.alocacaoId, s.militar.nome, s.militar.id, s.data, s.letra, s.vaga])).toEqual([
      [l, 'SD LIMA', militar.LIMA, dia(15), 'B', 'Combatente da ABT'],
      [c, 'SD COSTA', militar.COSTA, dia(20), 'A', 'Combatente da ABT'],
    ]);
  });

  it('cada serviço diz a cor do cadastro: na lista e nas duas pontas de Minhas permutas', async () => {
    await limpar();
    await api.banco.query("update servico set cor = '#6E56A8' where id = $1", [servico.JES!.id]);
    const minha = await alocar('PEIXOTO', 'JES', 'a', dia(10));
    // o RAMALHO é voluntário de PJES, como o JES exige
    const dele = await alocar('RAMALHO', 'JES', 'a', dia(20));
    expect((await lista(peixoto, minha)).servicos.map((s) => s.cor)).toEqual(['#6E56A8']);
    expect((await pedir(peixoto, minha, dele)).status).toBe(201);
    const minhas = (await (await peixoto.pedir('GET', '/api/minhas-permutas')).json()) as MinhaPermuta[];
    expect(minhas[0]!.itens.map((i) => i.cor)).toEqual(['#6E56A8', '#6E56A8']);
    await api.banco.query("update servico set cor = '#2F8F5B' where id = $1", [servico.JES!.id]);
  });

  it('sem nenhum serviço que sirva, diz o que entra (conforme os parâmetros da unidade)', async () => {
    await limpar();
    const minha = await alocar('PEIXOTO', 'Bioma', 'a', dia(26));
    await alocar('COSTA', 'Pronto', 'a', dia(20));
    const r = await lista(peixoto, minha);
    expect(r.servicos).toEqual([]);
    expect(r.porQueNenhum).toEqual(['serviços iguais', 'de mesma duração', 'na mesma função', 'em escala em prévia ou publicada', 'de hoje em diante', 'de quem não está noutra permuta']);
    await parametro('PERMUTA_SERVICOS_DIFERENTES', 'true');
    await parametro('PERMUTA_FUNCOES_DIFERENTES', 'true');
    expect((await lista(peixoto, minha)).porQueNenhum).toEqual(['serviços de mesma duração', 'em escala em prévia ou publicada', 'de hoje em diante', 'de quem não está noutra permuta']);
    await parametro('PERMUTA_SERVICOS_DIFERENTES', 'false');
    await parametro('PERMUTA_FUNCOES_DIFERENTES', 'false');
  });

  it('a lista é do dono do serviço: 403 para outro militar, 404 para o que não existe', async () => {
    await limpar();
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(10));
    expect((await ramalho.pedir('GET', `/api/permutas/opcoes/${minha}/lista`)).status).toBe(403);
    expect((await peixoto.pedir('GET', '/api/permutas/opcoes/00000000-0000-4000-8000-000000000000/lista')).status).toBe(404);
    expect((await peixoto.pedir('GET', '/api/permutas/opcoes/x/lista')).status).toBe(404);
  });
});

// a lista lê o mês de uma vez; a conferência da janela pergunta ao banco a cada par. As duas têm de responder o mesmo
describe('a lista confere o mesmo que a conferência par a par', () => {
  it('com choque no mesmo dia e nos vizinhos, afastamento, PJES sem voluntariado e a diária única', async () => {
    await limpar();
    await parametro('PERMUTA_SERVICOS_DIFERENTES', 'true');
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(15));
    // os meus outros: um Pronto B no dia 19 (vizinho do A do dia 20) e um JES no dia 22
    await alocar('PEIXOTO', 'Pronto', 'b', dia(19));
    await alocar('PEIXOTO', 'JES', 'a', dia(22));
    const tipo = (await api.banco.query<{ id: string }>('select id from tipo_afastamento limit 1')).rows[0]!.id;
    // o LIMA está afastado no meu dia (não pode assumir o meu); o COSTA, num dia em que ele oferece
    await inserir(api.banco, 'afastamento', { militar_id: militar.LIMA, tipo_afastamento_id: tipo, inicio: dia(15), fim: dia(15) });
    await inserir(api.banco, 'afastamento', { militar_id: militar.COSTA, tipo_afastamento_id: tipo, inicio: dia(24), fim: dia(24) });
    const criados = [
      await alocar('LIMA', 'Pronto', 'a', dia(17)),
      await alocar('COSTA', 'Pronto', 'a', dia(20)),
      await alocar('COSTA', 'Pronto', 'a', dia(22)),
      await alocar('COSTA', 'Pronto', 'a', dia(24)),
      await alocar('RAMALHO', 'Pronto', 'b', dia(14)),
      await alocar('RAMALHO', 'Pronto', 'a', dia(16)),
      await alocar('RAMALHO', 'JES', 'a', dia(21)),
      await alocar('COSTA', 'Pronto', 'b', dia(15)),
      await alocar('LIMA', 'JES', 'a', dia(27)),
    ];
    const daLista = new Set((await lista(peixoto, minha)).servicos.map((x) => x.alocacaoId));
    const umAUm = new Set<string>();
    for (const outra of criados) {
      const r = await api.pedir('escalante', 'POST', '/api/permutas/conferir', { alocacaoA: minha, alocacaoB: outra });
      if (((await r.json()) as { pode: boolean }).pode) umAUm.add(outra);
    }
    expect([...daLista].sort()).toEqual([...umAUm].sort());
    // o cenário tem os dois lados: quem passa e quem não passa
    expect(daLista.size).toBeGreaterThan(0);
    expect(daLista.size).toBeLessThan(criados.length);
    await parametro('PERMUTA_SERVICOS_DIFERENTES', 'false');
  });
});

describe('o aceite do outro militar é sempre exigido', () => {
  it('com PERMUTA_PRECISA_ACEITE desligado, o pedido do militar ainda espera o aceite; o registro pela Grade vai direto ao gestor (Review Focus 2)', async () => {
    await limpar();
    await parametro('PERMUTA_SERVICOS_DIFERENTES', 'false');
    // o valor antigo continua no banco: não vale mais para o pedido do militar
    await api.banco.query("insert into parametro (unidade_id, chave, valor, vigencia_desde) values ($1, 'PERMUTA_PRECISA_ACEITE', 'false', '2026-12-01')", [api.ids.secao]);
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(10));
    const dele = await alocar('RAMALHO', 'Pronto', 'a', dia(12));
    const p = (await (await pedir(peixoto, minha, dele)).json()) as MinhaPermuta;
    expect(p.situacao).toBe('aguardando_aceite');
    const outra = await alocar('LIMA', 'Pronto', 'a', dia(14));
    const mais = await alocar('COSTA', 'Pronto', 'a', dia(16));
    const grade = await api.pedir('escalante', 'POST', '/api/permutas', { alocacaoA: outra, alocacaoB: mais, motivo: 'Combinado no quartel' });
    expect(grade.status, await grade.clone().text()).toBe(201);
    expect(((await grade.json()) as { situacao: string }).situacao).toBe('aguardando_aprovacao');
  });

  it('o parâmetro de aceite não aparece mais em Regras do processo, nem se grava', async () => {
    const r = await api.pedir('admin', 'GET', `${secao()}/parametros`);
    expect(((await r.json()) as { chave: string }[]).map((p) => p.chave)).not.toContain('PERMUTA_PRECISA_ACEITE');
    expect((await api.pedir('admin', 'POST', `${secao()}/parametros`, { chave: 'PERMUTA_PRECISA_ACEITE', valor: 'false', vigencia: '2026-12' })).status).toBeGreaterThanOrEqual(400);
  });
});

describe('os serviços da escala dos oficiais não entram em permuta', () => {
  it('nem o meu, nem o do outro; a lista não os traz, e a Grade também recusa', async () => {
    await limpar();
    const meuDeOficial = await alocar('PEIXOTO', 'JES', 'a', dia(10), dosOficiais);
    const meu = await alocar('PEIXOTO', 'JES', 'a', dia(12));
    const deOficial = await alocar('RAMALHO', 'JES', 'a', dia(14), dosOficiais);
    expect(await erro(await peixoto.pedir('GET', `/api/permutas/opcoes/${meuDeOficial}/lista`))).toBe(MSG_OFICIAIS);
    expect((await lista(peixoto, meu)).servicos).toEqual([]);
    const pedido = await pedir(peixoto, meu, deOficial);
    expect([pedido.status, await erro(pedido)]).toEqual([409, MSG_OFICIAIS]);
    const grade = await api.pedir('escalante', 'POST', '/api/permutas', { alocacaoA: meu, alocacaoB: deOficial, motivo: 'Combinado' });
    expect([grade.status, await erro(grade)]).toEqual([409, MSG_OFICIAIS]);
  });
});

describe('a Minha escala diz qual serviço é da escala dos oficiais (não tem o botão "Permuta")', () => {
  it('o campo dosOficiais vem em cada serviço', async () => {
    await limpar();
    const normal = await alocar('PEIXOTO', 'Pronto', 'a', dia(10));
    const oficial = await alocar('PEIXOTO', 'JES', 'a', dia(12), dosOficiais);
    const r = (await (await peixoto.pedir('GET', '/api/eu/escala/2026-12')).json()) as { servicos: { alocacaoId: string; dosOficiais: boolean }[] };
    expect(r.servicos.map((x) => [x.alocacaoId, x.dosOficiais])).toEqual([[normal, false], [oficial, true]]);
  });
});

describe('o tempo da lista numa unidade grande (Review Focus 5)', () => {
  it('com 60 militares e o mês inteiro, a lista responde em menos de 2 s', async () => {
    await limpar();
    const ids: string[] = [];
    for (let i = 0; i < 58; i++) ids.push(await criarMilitar(`GRANDE${i}`, `10${String(1600 + i)}-${i % 10}`));
    // 8 no A e 7 no B por dia, rodando pelos 60 (PEIXOTO e RAMALHO inclusive): cada um com uns 7 serviços no mês
    const todos = [peixoto.militarId, ramalho.militarId, ...ids];
    let vez = 0;
    for (let d = 1; d <= 31; d++) {
      for (const [letra, quantos] of [['a', 8], ['b', 7]] as const) {
        for (let k = 0; k < quantos; k++) {
          await inserir(api.banco, 'alocacao', { militar_id: todos[vez++ % todos.length], escala_id: escala, servico_id: servico.Pronto!.id, turno_id: servico.Pronto![letra]!, data: dia(d), guarnicao_id: abt, funcao_id: combatente, origem: 'manual' });
        }
      }
    }
    const minha = (await api.banco.query<{ id: string }>('select a.id from alocacao a where a.militar_id = $1 and a.data > $2::date order by a.data limit 1', [peixoto.militarId, dia(8)])).rows[0]!.id;
    const inicio = performance.now();
    const r = await lista(peixoto, minha);
    const ms = performance.now() - inicio;
    console.log(`lista da permuta: ${r.servicos.length} serviços em ${ms.toFixed(0)} ms`);
    expect(r.servicos.length).toBeGreaterThan(100);
    expect(ms).toBeLessThan(2000);
    // o banco de teste responde quase de graça; no Postgres de verdade cada ida custa, e é a quantidade de idas que decide o tempo da janela
    let idas = 0;
    const contando = { exec: (sql: string) => api.banco.exec(sql), query: <T>(sql: string, params?: unknown[]) => (idas++, api.banco.query<T>(sql, params)) };
    expect((await servicosQuePodemTrocar(contando, minha, hojeRecife())).servicos).toHaveLength(r.servicos.length);
    console.log(`lista da permuta: ${idas} idas ao banco`);
    expect(idas).toBeLessThan(250);
  }, 120_000);
});
