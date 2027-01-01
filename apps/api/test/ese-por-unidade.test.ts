import type { BlocosDoEse, ItemDoEse } from 'contratos';
import { MSG_COMBINACAO_SEM_ACUMULADA, MSG_FUNCAO_DE_OUTRO_LANCAMENTO, MSG_FUNCAO_FORA_DA_GUARNICAO, MSG_GUARNICAO_SEM_LANCAMENTO, MSG_ITEM_DE_OUTRO_TIPO } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.268.1: o bloco "No ESE" de cada unidade na guarnição: o que a unidade marca, o que ela herda da de cima, quem altera e a adaptação. Cenário fictício (D7): CBMPE › 2º GB › 1ª SB e 2ª SB;
// as guarnições são do 2º GB (ou do CBMPE) e a 1ª SB marca o bloco dela nelas. Nenhum dado pessoal.
let api: ApiDeTeste;
let cbmpe: string;
let outraSecao: string;
let motorista: string;
let chefe: string;
let acumulada: string;
let itensDoEse: ItemDoEse[];
let escalanteDaOutra: Pessoa;
const atual = hojeRecife().slice(0, 7);
let seq = 0;

const item = (tipo: string, nome: string, pai?: string): ItemDoEse => {
  const achado = itensDoEse.find((i) => i.tipo === tipo && i.nome === nome && (pai === undefined || i.paiId === pai));
  if (!achado) throw new Error(`Item do ESE não encontrado: ${tipo} ${nome}`);
  return achado;
};
const lanc = (grupo: string, nome: string) => item('lancamento', nome, item('grupo', grupo).id);
const funcaoDe = (grupo: string, lancamento: string, nome: string) => item('funcao', nome, lanc(grupo, lancamento).id);
let X: ItemDoEse; // UNIDADE TÁTICA DE INCÊNDIO
let Y: ItemDoEse; // UNIDADE TÁTICA DE SALVAMENTO (grupo SALVAMENTO)
let Z: ItemDoEse; // UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR
let xMotorista: ItemDoEse;
let xChefe: ItemDoEse;
let xCombinada: ItemDoEse;

/** Uma guarnição nova do 2º GB (ou da unidade pedida), com a composição motorista + chefe. */
async function novaGuarnicao(nome: string, unidade = api.ids.gb, funcoesDela = [motorista, chefe]): Promise<string> {
  const composicao = funcoesDela.map((funcaoId) => ({ funcaoId, minimo: 1, maximo: 1, cnhExigida: null }));
  const r = await api.pedir('admin', 'POST', `/api/unidades/${unidade}/guarnicoes`, { nome: `${nome} ${++seq}`, vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao } });
  expect(r.status).toBe(201);
  return ((await r.json()) as { id: string }).id;
}
type Quem = 'admin' | 'escalante' | 'gestorGb' | 'semPapel';
const ler = async (g: string, unidade: string, quem: Quem = 'escalante'): Promise<BlocosDoEse> => {
  const r = await api.pedir(quem, 'GET', `/api/guarnicoes/${g}/ese?unidade=${unidade}`);
  expect(r.status).toBe(200);
  return r.json();
};
const lancar = (g: string, modo: 'normal' | 'acumulada', unidade: string, lancamentoId: string | null, quem: Quem = 'escalante') =>
  api.pedir(quem, 'PUT', `/api/guarnicoes/${g}/ese/${modo}?unidade=${unidade}`, { lancamentoId });
const funcoes = (g: string, modo: 'normal' | 'acumulada', unidade: string, itens: { funcaoId: string; acumuladas?: string[]; eseFuncaoId: string | null }[], quem: Quem = 'escalante') =>
  api.pedir(quem, 'PUT', `/api/guarnicoes/${g}/ese/${modo}/funcoes?unidade=${unidade}`, { itens: itens.map((i) => ({ acumuladas: [], ...i })) });
const corpo = async (r: Response) => (await r.json()) as { erro?: string };

beforeAll(async () => {
  api = await montarApi();
  cbmpe = (await api.banco.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Motorista' });
  chefe = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Chefe' });
  acumulada = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Socorrista da 1ª SB' });
  itensDoEse = await (await api.pedir('admin', 'GET', '/api/ese/itens')).json();
  X = lanc('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO');
  Y = lanc('SALVAMENTO', 'UNIDADE TÁTICA DE SALVAMENTO');
  Z = lanc('ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR');
  xMotorista = funcaoDe('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA');
  xChefe = funcaoDe('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'CHEFE DE GRUPO');
  xCombinada = funcaoDe('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA / CHEFE');
  escalanteDaOutra = await entrarComo(api, { matricula: '107801-1', nome: 'ESCALANTEDAOUTRA', nivel: { papel: 'escalante', unidadeId: outraSecao } });
});
afterAll(async () => {
  await api.fechar();
});

/** O 2º GB marca o lançamento X e MOTORISTA no modo normal. */
async function gbMarca(g: string) {
  expect((await lancar(g, 'normal', api.ids.gb, X.id, 'admin')).status).toBe(200);
  expect((await funcoes(g, 'normal', api.ids.gb, [{ funcaoId: motorista, eseFuncaoId: xMotorista.id }], 'admin')).status).toBe(200);
}

describe('o que vale para a unidade', () => {
  it('secaoHerdaOBlocoDeCima: o 2º GB marca o lançamento e a função, e a 1ª SB os lê com "de: 2º GB"', async () => {
    const g = await novaGuarnicao('ABT herda');
    await gbMarca(g);
    const b = await ler(g, api.ids.secao);
    expect(b.normal).toEqual({ lancamentoId: X.id, lancamentoDe: '2º GB', funcoes: [{ funcaoId: motorista, acumuladas: [], eseFuncaoId: xMotorista.id, de: '2º GB' }] });
    expect(b.acumulada).toEqual({ lancamentoId: null, lancamentoDe: null, funcoes: [] });
    // `cima`: o que valeria sem as marcas da 1ª SB (a tela sabe o que há para seguir)
    expect(b.cima).toEqual({ normal: b.normal, acumulada: b.acumulada });
    // quem lê da dona vê o bloco como próprio
    expect((await ler(g, api.ids.gb, 'admin')).normal).toEqual({ lancamentoId: X.id, lancamentoDe: null, funcoes: [{ funcaoId: motorista, acumuladas: [], eseFuncaoId: xMotorista.id, de: null }] });
  });

  it('secaoMarcaOProprio: a 1ª SB marca o lançamento Y; as funções que o 2º GB marcou para X não aparecem', async () => {
    const g = await novaGuarnicao('ABT próprio');
    await gbMarca(g);
    expect((await lancar(g, 'normal', api.ids.secao, Y.id)).status).toBe(200);
    expect((await ler(g, api.ids.secao)).normal).toEqual({ lancamentoId: Y.id, lancamentoDe: null, funcoes: [] });
    // o que valeria sem a marca dela continua à vista, para "Seguir a de cima"
    expect((await ler(g, api.ids.secao)).cima!.normal).toEqual({ lancamentoId: X.id, lancamentoDe: '2º GB', funcoes: [{ funcaoId: motorista, acumuladas: [], eseFuncaoId: xMotorista.id, de: '2º GB' }] });
    // o 2º GB não muda
    expect((await ler(g, api.ids.gb, 'admin')).normal.lancamentoId).toBe(X.id);
  });

  it('mesmoLancamentoHerdaAsFuncoes: a 1ª SB marca o mesmo lançamento X e só CHEFE; MOTORISTA continua vindo do 2º GB', async () => {
    const g = await novaGuarnicao('ABT mesmo');
    await gbMarca(g);
    expect((await lancar(g, 'normal', api.ids.secao, X.id)).status).toBe(200);
    expect((await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: chefe, eseFuncaoId: xChefe.id }])).status).toBe(200);
    const b = (await ler(g, api.ids.secao)).normal;
    expect(b.lancamentoDe).toBeNull();
    expect(b.funcoes).toEqual(
      expect.arrayContaining([
        { funcaoId: motorista, acumuladas: [], eseFuncaoId: xMotorista.id, de: '2º GB' },
        { funcaoId: chefe, acumuladas: [], eseFuncaoId: xChefe.id, de: null },
      ]),
    );
    expect(b.funcoes).toHaveLength(2);
  });

  it('a função da própria unidade vence a de cima para a mesma chave', async () => {
    const g = await novaGuarnicao('ABT vence');
    await gbMarca(g);
    expect((await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: motorista, eseFuncaoId: xCombinada.id }])).status).toBe(200);
    expect((await ler(g, api.ids.secao)).normal.funcoes).toEqual([{ funcaoId: motorista, acumuladas: [], eseFuncaoId: xCombinada.id, de: null }]);
  });

  it('combinacao: a 1ª SB grava CHEFE + [MOTORISTA] e o GET a devolve, com as acumuladas na ordem do banco e sem repetição', async () => {
    const g = await novaGuarnicao('ABT combinação');
    await lancar(g, 'normal', api.ids.secao, X.id);
    const [a, b] = [motorista, acumulada].sort();
    const r = await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: chefe, acumuladas: [b!, a!, a!], eseFuncaoId: xCombinada.id }]);
    expect(r.status).toBe(200);
    const lido = (await ler(g, api.ids.secao)).normal;
    expect(lido.funcoes).toEqual([{ funcaoId: chefe, acumuladas: [a, b], eseFuncaoId: xCombinada.id, de: null }]);
    // a combinação e a marca simples da mesma função convivem
    await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: chefe, eseFuncaoId: xChefe.id }]);
    expect((await ler(g, api.ids.secao)).normal.funcoes).toHaveLength(2);
  });

  it('combinacaoRecusada: a função principal dentro de acumuladas dá 400 com o texto exato', async () => {
    const g = await novaGuarnicao('ABT combinação recusada');
    await lancar(g, 'normal', api.ids.secao, X.id);
    const r = await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: chefe, acumuladas: [chefe, motorista], eseFuncaoId: xCombinada.id }]);
    expect(r.status).toBe(400);
    expect((await corpo(r)).erro).toBe(MSG_COMBINACAO_SEM_ACUMULADA);
    expect(MSG_COMBINACAO_SEM_ACUMULADA).toBe('Escolha ao menos uma função acumulada diferente da principal.');
    expect((await ler(g, api.ids.secao)).normal.funcoes).toEqual([]);
  });

  it('os ids em maiúscula valem como os em minúscula: a principal em maiúscula entre as acumuladas é recusada e a repetida vira uma só', async () => {
    const g = await novaGuarnicao('ABT maiúscula');
    await lancar(g, 'normal', api.ids.secao, X.id);
    const recusada = await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: chefe, acumuladas: [chefe.toUpperCase()], eseFuncaoId: xCombinada.id }]);
    expect(recusada.status).toBe(400);
    expect((await corpo(recusada)).erro).toBe(MSG_COMBINACAO_SEM_ACUMULADA);
    const r = await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: chefe, acumuladas: [motorista.toUpperCase(), motorista], eseFuncaoId: xCombinada.id }]);
    expect(r.status).toBe(200);
    expect((await ler(g, api.ids.secao)).normal.funcoes).toEqual([{ funcaoId: chefe, acumuladas: [motorista], eseFuncaoId: xCombinada.id, de: null }]);
  });

  it('acumuladaSeparada: o bloco acumulado da 1ª SB com o lançamento Z não muda o normal', async () => {
    const g = await novaGuarnicao('ABT acumulada');
    await gbMarca(g);
    expect((await lancar(g, 'acumulada', api.ids.secao, Z.id)).status).toBe(200);
    const b = await ler(g, api.ids.secao);
    expect(b.acumulada).toEqual({ lancamentoId: Z.id, lancamentoDe: null, funcoes: [] });
    expect(b.normal.lancamentoId).toBe(X.id);
    expect(b.normal.funcoes).toHaveLength(1);
  });

  it('voltarASeguir: lancamentoId nulo apaga o bloco da 1ª SB naquele modo, e o GET volta a mostrar o de cima', async () => {
    const g = await novaGuarnicao('ABT voltar');
    await gbMarca(g);
    await lancar(g, 'normal', api.ids.secao, Y.id);
    const ySoc = funcaoDe('SALVAMENTO', 'UNIDADE TÁTICA DE SALVAMENTO', 'MOTORISTA');
    await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: motorista, eseFuncaoId: ySoc.id }]);
    expect((await ler(g, api.ids.secao)).normal.lancamentoId).toBe(Y.id);
    expect((await lancar(g, 'normal', api.ids.secao, null)).status).toBe(200);
    expect((await ler(g, api.ids.secao)).normal).toEqual({ lancamentoId: X.id, lancamentoDe: '2º GB', funcoes: [{ funcaoId: motorista, acumuladas: [], eseFuncaoId: xMotorista.id, de: '2º GB' }] });
    expect((await api.banco.query('select 1 from modelo_guarnicao_ese where modelo_id = $1 and unidade_id = $2', [g, api.ids.secao])).rows).toHaveLength(0);
  });

  it('apagar uma chave (eseFuncaoId nulo) só apaga a linha da unidade, e o que é de cima volta a valer', async () => {
    const g = await novaGuarnicao('ABT chave');
    await gbMarca(g);
    await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: motorista, eseFuncaoId: xCombinada.id }]);
    expect((await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: motorista, eseFuncaoId: null }])).status).toBe(200);
    expect((await ler(g, api.ids.secao)).normal.funcoes).toEqual([{ funcaoId: motorista, acumuladas: [], eseFuncaoId: xMotorista.id, de: '2º GB' }]);
  });

  it('a guarnição de duas unidades acima: a mais próxima vence o lançamento, e as funções vêm de quem marcou o mesmo lançamento', async () => {
    const motoristaCbmpe = await inserir(api.banco, 'funcao', { unidade_id: cbmpe, nome: 'Motorista do CBMPE' });
    const chefeCbmpe = await inserir(api.banco, 'funcao', { unidade_id: cbmpe, nome: 'Chefe do CBMPE' });
    const g = await novaGuarnicao('ABT do CBMPE', cbmpe, [motoristaCbmpe, chefeCbmpe]);
    // o CBMPE marca primeiro o lançamento Y com uma função e depois troca para X (a função de Y fica guardada e não vale) e marca outra para X; o 2º GB só marca o lançamento X (sem função); a 1ª SB herda
    expect((await lancar(g, 'normal', cbmpe, Y.id, 'admin')).status).toBe(200);
    expect((await funcoes(g, 'normal', cbmpe, [{ funcaoId: motoristaCbmpe, eseFuncaoId: funcaoDe('SALVAMENTO', 'UNIDADE TÁTICA DE SALVAMENTO', 'MOTORISTA').id }], 'admin')).status).toBe(200);
    expect((await lancar(g, 'normal', cbmpe, X.id, 'admin')).status).toBe(200);
    expect((await funcoes(g, 'normal', cbmpe, [{ funcaoId: chefeCbmpe, eseFuncaoId: xChefe.id }], 'admin')).status).toBe(200);
    expect((await lancar(g, 'normal', api.ids.gb, X.id, 'admin')).status).toBe(200);
    const b = (await ler(g, api.ids.secao)).normal;
    expect(b.lancamentoId).toBe(X.id);
    expect(b.lancamentoDe).toBe('2º GB');
    expect(b.funcoes).toEqual([{ funcaoId: chefeCbmpe, acumuladas: [], eseFuncaoId: xChefe.id, de: 'CBMPE' }]);
    // o 2º GB troca para Y: a função de X, feita pelo CBMPE, deixa de valer
    expect((await lancar(g, 'normal', api.ids.gb, Y.id, 'admin')).status).toBe(200);
    expect((await ler(g, api.ids.secao)).normal).toEqual({ lancamentoId: Y.id, lancamentoDe: '2º GB', funcoes: [] });
  });

  it('trocarOProprioLancamento: as linhas da unidade ficam guardadas e deixam de valer; voltando ao lançamento, valem de novo', async () => {
    const g = await novaGuarnicao('ABT troca');
    await lancar(g, 'normal', api.ids.secao, X.id);
    await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: motorista, eseFuncaoId: xMotorista.id }]);
    await lancar(g, 'normal', api.ids.secao, Y.id);
    expect((await ler(g, api.ids.secao)).normal).toEqual({ lancamentoId: Y.id, lancamentoDe: null, funcoes: [] });
    expect((await api.banco.query('select 1 from modelo_guarnicao_ese_funcao f join modelo_guarnicao_ese b on b.id = f.modelo_ese_id where b.modelo_id = $1', [g])).rows).toHaveLength(1);
    await lancar(g, 'normal', api.ids.secao, X.id);
    expect((await ler(g, api.ids.secao)).normal.funcoes).toHaveLength(1);
  });

  it('a função do ESE da 1ª SB, com o lançamento herdado, vale: o bloco dela guarda a função e segue o lançamento de cima', async () => {
    const g = await novaGuarnicao('ABT só função');
    await gbMarca(g);
    expect((await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: chefe, eseFuncaoId: xChefe.id }])).status).toBe(200);
    const b = (await ler(g, api.ids.secao)).normal;
    expect(b.lancamentoDe).toBe('2º GB');
    expect(b.funcoes.map((f) => [f.funcaoId, f.de]).sort()).toEqual([[chefe, null], [motorista, '2º GB']].sort());
    // o 2º GB muda o lançamento: a função da 1ª SB, que era de X, deixa de valer
    await lancar(g, 'normal', api.ids.gb, Y.id, 'admin');
    expect((await ler(g, api.ids.secao)).normal.funcoes).toEqual([]);
  });
});

describe('as recusas', () => {
  it('item de outro tipo, função de outro lançamento, função sem lançamento e função fora da composição', async () => {
    const g = await novaGuarnicao('ABT recusas');
    const semLancamento = await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: motorista, eseFuncaoId: xMotorista.id }]);
    expect(semLancamento.status).toBe(409);
    expect((await corpo(semLancamento)).erro).toBe(MSG_GUARNICAO_SEM_LANCAMENTO);
    const grupo = item('grupo', 'INCÊNDIO');
    const outroTipo = await lancar(g, 'normal', api.ids.secao, grupo.id);
    expect(outroTipo.status).toBe(400);
    expect((await corpo(outroTipo)).erro).toBe(MSG_ITEM_DE_OUTRO_TIPO);
    await lancar(g, 'normal', api.ids.secao, X.id);
    const deOutro = await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: motorista, eseFuncaoId: funcaoDe('SALVAMENTO', 'UNIDADE TÁTICA DE SALVAMENTO', 'MOTORISTA').id }]);
    expect(deOutro.status).toBe(400);
    expect((await corpo(deOutro)).erro).toBe(MSG_FUNCAO_DE_OUTRO_LANCAMENTO);
    const fora = await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: acumulada, eseFuncaoId: xMotorista.id }]);
    expect(fora.status).toBe(400);
    expect((await corpo(fora)).erro).toBe(MSG_FUNCAO_FORA_DA_GUARNICAO);
    expect((await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: motorista, eseFuncaoId: '00000000-0000-4000-8000-000000000000' }])).status).toBe(400);
  });

  it('o item desativado não se escolhe, mas o que já estava marcado continua', async () => {
    const g = await novaGuarnicao('ABT desativado');
    const criado = await (await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'lancamento', nome: 'LANÇAMENTO DESATIVADO 268', paiId: item('grupo', 'INCÊNDIO').id })).json() as ItemDoEse;
    expect((await lancar(g, 'normal', api.ids.secao, criado.id)).status).toBe(200);
    expect((await api.pedir('admin', 'PATCH', `/api/ese/itens/${criado.id}`, { ativo: false })).status).toBe(200);
    expect((await lancar(g, 'normal', api.ids.secao, criado.id)).status).toBe(200);
    const outra = await novaGuarnicao('ABT desativado 2');
    expect((await lancar(outra, 'normal', api.ids.secao, criado.id)).status).toBe(400);
  });
});

describe('quem altera', () => {
  it('quemAltera: o escalante da 1ª SB grava o bloco da 1ª SB numa guarnição do 2º GB; o de outra seção, o gestor de cima sem papel na unidade e o militar comum não', async () => {
    const g = await novaGuarnicao('ABT quem');
    expect((await lancar(g, 'normal', api.ids.secao, X.id)).status).toBe(200);
    expect((await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: motorista, eseFuncaoId: xMotorista.id }])).status).toBe(200);
    // de outra seção: 403 (no bloco dela e no da 1ª SB)
    expect((await escalanteDaOutra.pedir('PUT', `/api/guarnicoes/${g}/ese/normal?unidade=${api.ids.secao}`, { lancamentoId: Y.id })).status).toBe(403);
    expect((await escalanteDaOutra.pedir('GET', `/api/guarnicoes/${g}/ese?unidade=${api.ids.secao}`)).status).toBe(403);
    expect((await lancar(g, 'normal', api.ids.secao, Y.id, 'semPapel')).status).toBe(403);
    // o escalante da 1ª SB não grava o bloco do 2º GB (a dona)
    expect((await lancar(g, 'normal', api.ids.gb, Y.id)).status).toBe(403);
    // o gestor do 2º GB, com nível acima, grava o bloco da 1ª SB
    expect((await lancar(g, 'acumulada', api.ids.secao, Z.id, 'gestorGb')).status).toBe(200);
  });

  it('a unidade de outro ramo (a guarnição não desce até ela) dá 404 com a frase do cadastro fora; guarnição inexistente também', async () => {
    const g = await novaGuarnicao('ABT ramo', api.ids.secao);
    const r = await escalanteDaOutra.pedir('PUT', `/api/guarnicoes/${g}/ese/normal?unidade=${outraSecao}`, { lancamentoId: X.id });
    expect(r.status).toBe(404);
    expect((await corpo(r)).erro).toBe('Este cadastro não é desta unidade nem de uma acima dela.');
    expect((await api.pedir('escalante', 'GET', `/api/guarnicoes/00000000-0000-4000-8000-000000000000/ese`)).status).toBe(404);
    expect((await api.pedir('escalante', 'PUT', `/api/guarnicoes/${g}/ese/normal?unidade=not-a-uuid`, { lancamentoId: X.id })).status).toBe(400);
  });

  it('gestorDeCimaVeOBlocoDaDona: quem lê de uma unidade acima da dona (o gestor do 2º GB numa guarnição da 1ª SB) recebe o bloco da dona, e o que ele grava é o bloco dela (6.268.2, regra 7)', async () => {
    const g = await novaGuarnicao('ABT de cima', api.ids.secao);
    expect((await lancar(g, 'normal', api.ids.secao, X.id)).status).toBe(200);
    expect((await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: motorista, eseFuncaoId: xMotorista.id }])).status).toBe(200);
    // lê com a unidade dele (2º GB, acima da dona): 200, e o bloco é o da 1ª SB
    const lido = await ler(g, api.ids.gb, 'gestorGb');
    expect(lido.normal.lancamentoId).toBe(X.id);
    expect(lido.normal.funcoes).toMatchObject([{ funcaoId: motorista, eseFuncaoId: xMotorista.id, de: null }]);
    // grava com a unidade dele: vira o bloco da 1ª SB (a dona)
    expect((await lancar(g, 'acumulada', api.ids.gb, Z.id, 'gestorGb')).status).toBe(200);
    expect((await ler(g, api.ids.secao)).acumulada.lancamentoId).toBe(Z.id);
    // o bloco do 2º GB não foi criado
    expect((await api.banco.query('select 1 from modelo_guarnicao_ese where modelo_id = $1 and unidade_id = $2', [g, api.ids.gb])).rows).toHaveLength(0);
    // quem não cuida da dona continua com 403, e sem acesso nenhum, também
    expect((await lancar(g, 'normal', api.ids.gb, Y.id, 'semPapel')).status).toBe(403);
  });

  it('a trava do assunto escalas de cima responde 409 na 1ª SB, e a trava de guarnições não vale para o bloco do ESE', async () => {
    const g = await novaGuarnicao('ABT trava');
    const travar = (assunto: string) => api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/travas`, { assunto });
    expect((await travar('guarnicoes')).status).toBe(201);
    try {
      expect((await lancar(g, 'normal', api.ids.secao, X.id)).status).toBe(200);
    } finally {
      expect((await api.pedir('admin', 'DELETE', `/api/unidades/${api.ids.gb}/travas/guarnicoes`)).status).toBe(200);
    }
    expect((await travar('escalas')).status).toBe(201);
    try {
      const r = await lancar(g, 'normal', api.ids.secao, Y.id);
      expect(r.status).toBe(409);
      expect((await corpo(r)).erro).toBe('Travado por 2º GB.');
      expect((await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: motorista, eseFuncaoId: xMotorista.id }])).status).toBe(409);
    } finally {
      expect((await api.pedir('admin', 'DELETE', `/api/unidades/${api.ids.gb}/travas/escalas`)).status).toBe(200);
    }
    expect((await lancar(g, 'normal', api.ids.secao, Y.id)).status).toBe(200);
  });

  it('as rotas antigas saíram, e a ficha não traz mais o lançamento nem as funções do ESE', async () => {
    const g = await novaGuarnicao('ABT ficha');
    await gbMarca(g);
    expect((await api.pedir('admin', 'PUT', `/api/guarnicoes/${g}/ese`, { itemId: X.id })).status).toBe(404);
    expect((await api.pedir('admin', 'PUT', `/api/guarnicoes/${g}/funcoes-ese`, { funcoes: [] })).status).toBe(404);
    const ficha = (await (await api.pedir('admin', 'GET', `/api/guarnicoes/${g}`)).json()) as Record<string, unknown>;
    expect('eseLancamentoId' in ficha).toBe(false);
    expect('funcoesEse' in ficha).toBe(false);
  });
});

describe('a adaptação', () => {
  it('adaptacaoCopiaOQueVale: adaptar "ABT" na 1ª SB leva para a cópia os dois modos resolvidos para a 1ª SB, e a origem não vale mais para a cópia', async () => {
    const g = await novaGuarnicao('ABT adaptar');
    await gbMarca(g);
    // a 1ª SB tem o bloco acumulado dela e a combinação; o normal ela herda
    await lancar(g, 'acumulada', api.ids.secao, Z.id);
    await lancar(g, 'normal', api.ids.secao, X.id);
    await funcoes(g, 'normal', api.ids.secao, [{ funcaoId: chefe, acumuladas: [motorista], eseFuncaoId: xCombinada.id }]);
    const prox = `${atual.slice(0, 4)}-${String((Number(atual.slice(5)) % 12) + 1).padStart(2, '0')}`;
    const desde = Number(atual.slice(5)) === 12 ? `${Number(atual.slice(0, 4)) + 1}-01` : prox;
    const r = await api.pedir('escalante', 'POST', `/api/guarnicoes/${g}/adaptar`, { unidadeId: api.ids.secao, desde });
    expect(r.status).toBe(201);
    const copia = ((await r.json()) as { id: string }).id;
    const doBanco = (await api.banco.query<{ unidade_id: string; modo: string; lancamento_id: string | null }>('select unidade_id, modo, lancamento_id from modelo_guarnicao_ese where modelo_id = $1 order by modo', [copia])).rows;
    expect(doBanco).toEqual([
      { unidade_id: api.ids.secao, modo: 'acumulada', lancamento_id: Z.id },
      { unidade_id: api.ids.secao, modo: 'normal', lancamento_id: X.id },
    ]);
    const b = (await ler(copia, api.ids.secao)).normal;
    expect(b.lancamentoDe).toBeNull();
    // a função da 1ª SB (a combinação) e a do 2º GB (MOTORISTA), resolvidas, viram marcas da cópia
    expect(b.funcoes.map((f) => f.de)).toEqual([null, null]);
    expect(b.funcoes).toEqual(expect.arrayContaining([
      { funcaoId: chefe, acumuladas: [motorista], eseFuncaoId: xCombinada.id, de: null },
      { funcaoId: motorista, acumuladas: [], eseFuncaoId: xMotorista.id, de: null },
    ]));
    // depois da adaptação a cópia é outra guarnição: mudar o bloco da origem não a muda
    await lancar(g, 'normal', api.ids.gb, Y.id, 'admin');
    expect((await ler(copia, api.ids.secao)).normal.lancamentoId).toBe(X.id);
  });

  it('a adaptação de uma guarnição sem marca no ESE não cria bloco', async () => {
    const g = await novaGuarnicao('ABT adaptar sem marca');
    const desde = Number(atual.slice(5)) === 12 ? `${Number(atual.slice(0, 4)) + 1}-01` : `${atual.slice(0, 4)}-${String(Number(atual.slice(5)) + 1).padStart(2, '0')}`;
    const r = await api.pedir('escalante', 'POST', `/api/guarnicoes/${g}/adaptar`, { unidadeId: api.ids.secao, desde });
    expect(r.status).toBe(201);
    const copia = ((await r.json()) as { id: string }).id;
    expect((await api.banco.query('select 1 from modelo_guarnicao_ese where modelo_id = $1', [copia])).rows).toHaveLength(0);
  });
});
