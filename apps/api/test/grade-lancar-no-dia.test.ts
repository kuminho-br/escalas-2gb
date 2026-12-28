import type { AlocacoesDoDiaCriadas, FalhaDoDia, LinhaDaGrade, RecusaDoDia } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.261: o "Escalar" de uma aba do painel do dia lança várias alocações do mesmo militar no mesmo dia, tudo ou nada. Cenário fictício, dezembro de 2026 (hoje é 05/12): uma seção com a escala Ordinário
// (Pronto A 08–20 e B 20–08, JES PJES A 08–20, Saldo A 08–20, a diária Bioma A 08–16 e Cursinho B 16–20 diária) e a guarnição ABT (Motorista e Combatente), vinculada às faixas do Pronto.
fixarHoje('2026-12-05');
const MES = '2026-12';
const DIA = `${MES}-20`;
let api: ApiDeTeste;
let escala: string;
let abt: string;
let motorista: string;
let combatente: string;
const servico: Record<string, { id: string; a: string; b?: string }> = {};
const militar: Record<string, string> = {};
const secao = () => `/api/unidades/${api.ids.secao}`;
const rota = (quem: string, data = DIA, unidade = api.ids.secao) => `/api/unidades/${unidade}/grade/${data.slice(0, 7)}/militares/${militar[quem]}/dias/${data}/alocacoes`;
type Item = { escalaId?: string | null; turno: string; guarnicaoId?: string | null; funcaoId?: string | null; unidadeId?: string };
/** O item do pedido pelo serviço e a letra do turno. */
const item = (nome: string, letra: 'a' | 'b' = 'a', extra: Partial<Item> = {}) => ({ escalaId: escala, turnoId: servico[nome]![letra]!, guarnicaoId: null, funcaoId: null, ...extra });
const lancar = (quem: string, itens: ReturnType<typeof item>[], extra: Record<string, unknown> = {}, papel: 'escalante' | 'semPapel' = 'escalante', data = DIA) =>
  api.pedir(papel, 'POST', rota(quem, data), { itens, ...extra });
const doBanco = async (quem: string, data = DIA) =>
  (await api.banco.query<{ servico: string; letra: string }>(
    'select s.nome as servico, t.letra from alocacao a join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id where a.militar_id = $1 and a.data = $2::date order by t.inicio', [militar[quem], data],
  )).rows.map((r) => `${r.servico} ${r.letra}`);
const servicoComTurnos = async (nome: string, tipo: string, turnos: [string, string, string][]) => {
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B', considera_voluntariado: false });
  const ids: Record<string, string> = {};
  for (const [letra, inicio, fim] of turnos) ids[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
  servico[nome] = { id, a: ids.a!, b: ids.b };
};
let seq = 0;
async function criar(nome: string) {
  seq++;
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const id = await inserir(api.banco, 'militar', { matricula: `10${String(7000 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, voluntario_pjes: true, de_teste: true });
  militar[nome] = id;
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-11-01' });
}

beforeAll(async () => {
  api = await montarApi();
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  await servicoComTurnos('Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  await servicoComTurnos('JES', 'pjes', [['A', '08:00', '20:00']]);
  await servicoComTurnos('Saldo', 'ordinario', [['A', '08:00', '20:00']]);
  await servicoComTurnos('Bioma', 'diaria', [['A', '08:00', '16:00']]);
  await servicoComTurnos('Cursinho', 'diaria', [['A', '16:00', '20:00']]);
  for (const nome of ['JES', 'Bioma', 'Cursinho']) await inserir(api.banco, 'cota', { mes: `${MES}-01`, unidade_id: api.ids.secao, servico_id: servico[nome]!.id, quantidade: 80, prioridade: 1 });
  const g = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: MES,
    versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: null }, { funcaoId: combatente, minimo: 1, maximo: 2, cnhExigida: null }] },
  });
  abt = (await g.json()).id;
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: ['Pronto', 'JES', 'Saldo', 'Bioma', 'Cursinho'].map((n) => servico[n]!.id) })).status).toBe(200);
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/${MES}`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }, { guarnicaoId: abt, inicio: '20:00', fim: '08:00' }] })).status).toBe(200);
  for (const nome of ['UNO', 'DOIS', 'TRES', 'QUATRO', 'CINCO', 'SEIS', 'SETE', 'OITO', 'NOVE']) await criar(nome);
});
beforeEach(async () => {
  await api.banco.query('delete from alocacao');
  await api.banco.query('delete from remocao');
});
afterAll(async () => {
  await api.fechar();
});

describe('lançar várias alocações do dia, tudo ou nada (6.261)', () => {
  it('dois itens bons gravam os dois, e a resposta traz os ids e as linhas da Grade do militar', async () => {
    const r = await lancar('UNO', [item('Bioma'), item('Pronto', 'b')]);
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    const corpo = (await r.json()) as AlocacoesDoDiaCriadas;
    expect(corpo.alocacoes).toHaveLength(2);
    expect(await doBanco('UNO')).toEqual(['Bioma A', 'Pronto B']);
    const linhas = corpo.linhas.grupos.flatMap((g) => g.linhas) as LinhaDaGrade[];
    expect(linhas.map((l) => l.militarId)).toEqual([militar.UNO]);
    expect(Object.values(linhas[0]!.dias[DIA] ? { [DIA]: linhas[0]!.dias[DIA] } : {}).flat().map((b) => b.servico.nome).sort()).toEqual(['Bioma', 'Pronto']);
  });

  it('o choque entre dois itens do pedido dá 409 com a frase dos dois, e nada fica gravado', async () => {
    const r = await lancar('DOIS', [item('JES'), item('Saldo')]);
    expect(r.status).toBe(409);
    const corpo = (await r.json()) as RecusaDoDia;
    expect(corpo.erro).toBe('Nada foi lançado: confira o que falhou.');
    expect(corpo.falhas).toHaveLength(1);
    expect(corpo.falhas[0]).toMatchObject({ indice: 1, servico: 'Saldo', faixa: '8h às 20h' });
    // a frase diz os dois serviços e as faixas
    expect(corpo.falhas[0]!.motivo).toBe('JES 8h às 20h com Saldo 8h às 20h no mesmo dia');
    expect(await doBanco('DOIS')).toEqual([]);
  });

  it('o choque entre faixas diferentes que se cruzam também diz os dois serviços: Pronto 8h às 20h com Cursinho 16h às 20h', async () => {
    const r = await lancar('DOIS', [item('Pronto'), item('Cursinho')]);
    expect(r.status).toBe(409);
    const corpo = (await r.json()) as RecusaDoDia;
    expect(corpo.falhas).toHaveLength(1);
    expect(corpo.falhas[0]).toMatchObject({ indice: 1, servico: 'Cursinho', faixa: '16h às 20h', motivo: 'Pronto 8h às 20h com Cursinho 16h às 20h no mesmo dia' });
    expect(await doBanco('DOIS')).toEqual([]);
  });

  it('a falha no último de três itens desfaz os anteriores: os dois primeiros não ficam gravados', async () => {
    const r = await lancar('TRES', [item('Bioma'), item('Pronto', 'b'), item('Pronto', 'b')]);
    expect(r.status).toBe(409);
    const corpo = (await r.json()) as RecusaDoDia;
    expect(corpo.falhas.map((f) => f.indice)).toEqual([2]);
    expect(await doBanco('TRES')).toEqual([]);
    // os dois primeiros sozinhos passam: a falha era só a do terceiro
    expect((await lancar('TRES', [item('Bioma'), item('Pronto', 'b')])).status).toBe(201);
  });

  it('o mesmo item duas vezes: a repetição falha e nada fica gravado', async () => {
    const r = await lancar('QUATRO', [item('Bioma'), item('Bioma')]);
    expect(r.status).toBe(409);
    expect(((await r.json()) as RecusaDoDia).falhas.map((f: FalhaDoDia) => f.indice)).toEqual([1]);
    expect(await doBanco('QUATRO')).toEqual([]);
  });

  it('a Diária, RN-36: uma diária já gravada mais uma nova no mesmo dia dá a falha, e a que já estava fica', async () => {
    expect((await lancar('CINCO', [item('Bioma')])).status).toBe(201);
    const r = await lancar('CINCO', [item('Cursinho')]);
    expect(r.status).toBe(409);
    const corpo = (await r.json()) as RecusaDoDia;
    expect(corpo.falhas).toHaveLength(1);
    expect(corpo.falhas[0]).toMatchObject({ indice: 0, servico: 'Cursinho', faixa: '16h às 20h' });
    expect(await doBanco('CINCO')).toEqual(['Bioma A']);
  });

  it('a escala da rodada de cotas recusa, como o lançamento de hoje', async () => {
    await api.banco.query("update escala set distribuicao = 'rodada_de_cotas' where id = $1", [escala]);
    try {
      const r = await lancar('SEIS', [item('Bioma')]);
      expect(r.status).toBe(409);
      expect(((await r.json()) as { erro: string }).erro).toBe('Esta escala é uma rodada de cotas: os lançamentos dela são feitos em Oficiais.');
    } finally {
      await api.banco.query("update escala set distribuicao = 'pre_escala' where id = $1", [escala]);
    }
    expect(await doBanco('SEIS')).toEqual([]);
  });

  it('o item com vaga: Combatente da ABT no Pronto A é gravado na vaga', async () => {
    const r = await lancar('SETE', [item('Pronto', 'a', { guarnicaoId: abt, funcaoId: combatente })]);
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    const { rows } = await api.banco.query<{ guarnicao_id: string; funcao_id: string }>('select guarnicao_id, funcao_id from alocacao where militar_id = $1', [militar.SETE]);
    expect(rows).toEqual([{ guarnicao_id: abt, funcao_id: combatente }]);
  });

  it('o passado numa escala publicada: o escalante recebe 403; o gestor sem justificativa, 400 no campo; com justificativa, passa', async () => {
    const antes = `${MES}-02`;
    await api.banco.query("insert into escala_estado (escala_id, unidade_id, mes, estado) values ($1, $2, $3::date, 'publicada')", [escala, api.ids.secao, `${MES}-01`]);
    try {
      const escalante = await lancar('OITO', [item('Bioma')], {}, 'escalante', antes);
      expect(escalante.status).toBe(403);
      const semMotivo = await api.pedir('gestorGb', 'POST', rota('OITO', antes), { itens: [item('Bioma')] });
      expect(semMotivo.status).toBe(400);
      expect(((await semMotivo.json()) as { campos: Record<string, string> }).campos).toHaveProperty('justificativa');
      expect(await doBanco('OITO', antes)).toEqual([]);
      const comMotivo = await api.pedir('gestorGb', 'POST', rota('OITO', antes), { itens: [item('Bioma')], justificativa: 'Correção combinada com o militar' });
      expect(comMotivo.status, JSON.stringify(await comMotivo.clone().json())).toBe(201);
      expect(await doBanco('OITO', antes)).toEqual(['Bioma A']);
    } finally {
      await api.banco.query('delete from alocacao where militar_id = $1', [militar.OITO]);
      await api.banco.query('delete from registro_de_alteracao');
      await api.banco.query('delete from escala_estado where escala_id = $1', [escala]);
    }
  });

  it('sem permissão, 403, e nada é gravado', async () => {
    const r = await lancar('NOVE', [item('Bioma')], {}, 'semPapel');
    expect(r.status).toBe(403);
    expect(await doBanco('NOVE')).toEqual([]);
  });

  it('mais de 8 itens dá 400; sem itens também', async () => {
    expect((await lancar('UNO', Array.from({ length: 9 }, () => item('Bioma')))).status).toBe(400);
    expect((await lancar('UNO', [])).status).toBe(400);
  });

  it('guarnição sem função (ou o contrário) dá 400 e nada é gravado', async () => {
    const r = await lancar('UNO', [item('Pronto', 'a', { guarnicaoId: abt, funcaoId: null })]);
    expect(r.status).toBe(400);
    expect(await doBanco('UNO')).toEqual([]);
  });

  it('o militar inexistente: 404', async () => {
    const r = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/grade/${MES}/militares/00000000-0000-4000-8000-000000000000/dias/${DIA}/alocacoes`, { itens: [item('Bioma')] });
    expect(r.status).toBe(404);
  });
});

describe('o tipo do serviço nas opções do painel do dia (6.261)', () => {
  it('cada serviço da opção traz o tipo, para a tela esconder o "+ turno" na diária (RN-36)', async () => {
    const r = await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/grade/${MES}/militares/${militar.UNO}/dias/${DIA}`);
    const painel = (await r.json()) as { opcoes: { servicos: { nome: string; tipo?: string }[] }[] };
    const tipos = new Map(painel.opcoes.flatMap((o) => o.servicos.map((s) => [s.nome, s.tipo] as const)));
    expect(tipos.get('Bioma')).toBe('diaria');
    expect(tipos.get('Pronto')).toBe('ordinario');
    expect(tipos.get('JES')).toBe('pjes');
  });
});

describe('o tráfego do lançamento de vários', () => {
  const medir = async (quem: string, itens: ReturnType<typeof item>[]) => {
    const { resultado, medida } = await noPedido(() => lancar(quem, itens));
    expect(resultado.status, JSON.stringify(await resultado.clone().json())).toBe(201);
    await api.banco.query('delete from alocacao where militar_id = $1', [militar[quem]]);
    return medida;
  };

  it('cresce por item e não por militar da unidade: 2 itens leem no máximo 2 vezes o que 1 item lê, e 40 militares a mais na unidade não mudam as consultas nem passam de 500 linhas lidas', async () => {
    const um = await medir('UNO', [item('Bioma')]);
    const dois = await medir('DOIS', [item('Bioma'), item('Pronto', 'b')]);
    expect(dois.consultas).toBeLessThanOrEqual(um.consultas * 2);
    for (let k = 0; k < 40; k++) await criar(`EXTRA${k}`);
    const comMais = await medir('UNO', [item('Bioma')]);
    expect(comMais.consultas).toBe(um.consultas);
    expect(comMais.linhas).toBeLessThan(500);
  });
});
