import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { lerPlanilha } from '../src/importacao/planilha.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir, ligarNomeUnicoNaLinha } from './banco-teste.ts';

// 6.306.2: mover a unidade (trocar a `mae_id`) confere o nome único de serviço, escala, guarnição, função e equipe na nova linha da árvore (a unidade movida e as de baixo contra o destino e as de cima).
// A 6.306 (migração 0130) já conferia ao criar, renomear e trocar a dona do item; mover muda a linha da subárvore sem tocar nos itens. Dados fictícios (D7). Cada teste monta o seu ramo, com siglas próprias.
let api: ApiDeTeste;

beforeAll(async () => {
  api = await montarApi();
  await ligarNomeUnicoNaLinha(api.banco);
}, 120000);
afterAll(async () => {
  await api.fechar();
});

type Cadastro = 'servico' | 'escala' | 'modelo_guarnicao' | 'funcao' | 'equipe';
const NOME_DO_CADASTRO: Record<Cadastro, string> = { servico: 'serviço', escala: 'escala', modelo_guarnicao: 'guarnição', funcao: 'função', equipe: 'equipe' };
const semear = (cadastro: Cadastro, unidade: string, nome: string, extra: Record<string, unknown> = {}) => {
  const base: Record<Cadastro, Record<string, unknown>> = {
    servico: { tipo: 'ordinario', cor: '#2F8F5B' },
    escala: { titulo: 'X', militares_doc: 'todos', dias_doc: 'todos' },
    modelo_guarnicao: {},
    funcao: {},
    equipe: { tipo: 'adm' },
  };
  return inserir(api.banco, cadastro, { unidade_id: unidade, nome, ...base[cadastro], ...extra });
};

let seq = 0;
/** Um ramo novo: A (destino) e B, irmãs debaixo da raiz, e M debaixo de B (a que se move para A). Com `abaixoDeM`, também uma unidade debaixo de M. */
async function ramo(abaixoDeM = false) {
  const n = ++seq;
  const unidade = (sigla: string, mae: string, tipo = 'secao') => inserir(api.banco, 'unidade', { tipo, sigla, nome: `Unidade ${sigla}`, mae_id: mae, desde: '2020-01-01' });
  const a = await unidade(`A${n}`, api.ids.raiz, 'grupamento');
  const b = await unidade(`B${n}`, api.ids.raiz, 'grupamento');
  const m = await unidade(`M${n}`, b);
  const sob = abaixoDeM ? await unidade(`S${n}`, m) : null;
  return { a, b, m, sob, siglas: { a: `A${n}`, m: `M${n}`, sob: `S${n}` } };
}
const mover = (id: string, maeId: string) => api.pedir('admin', 'PATCH', `/api/unidades/${id}`, { maeId });
const maeDe = async (id: string) => (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [id])).rows[0]!.mae_id;
type Recusa = { erro: string; campos?: { maeId?: string }; nomesRepetidos?: { cadastro: Cadastro; nome: string; unidadeDeBaixo: string; unidadeDeCima: string }[] };
const recusa = async (r: Response) => {
  expect(r.status, await r.clone().text()).toBe(409);
  return (await r.json()) as Recusa;
};

describe('mover confere o nome na nova linha (6.306.2)', () => {
  it('moverRecusaNomeRepetido: o serviço da movida repete o do destino: 409 com o texto do 1 repetido e a lista, e a unidade fica onde estava', async () => {
    const t = await ramo();
    await semear('servico', t.a, 'PE Seguro');
    await semear('servico', t.m, 'PE Seguro');
    const corpo = await recusa(await mover(t.m, t.a));
    const texto = `Não dá para mover: "PE Seguro" (serviço) de ${t.siglas.m} já existe em ${t.siglas.a}. Troque o nome antes de mover.`;
    expect(corpo.erro).toBe(texto);
    expect(corpo.campos).toEqual({ maeId: texto });
    expect(corpo.nomesRepetidos).toEqual([{ cadastro: 'servico', nome: 'PE Seguro', unidadeDeBaixo: t.siglas.m, unidadeDeCima: t.siglas.a }]);
    expect(await maeDe(t.m)).toBe(t.b);
  });

  it('moverConfereAbaixoDaMovida: o nome repetido está numa unidade abaixo da movida: a recusa também sai', async () => {
    const t = await ramo(true);
    await semear('escala', t.a, 'Ordinário Dividido');
    await semear('escala', t.sob!, 'Ordinário Dividido');
    const corpo = await recusa(await mover(t.m, t.a));
    expect(corpo.nomesRepetidos).toEqual([{ cadastro: 'escala', nome: 'Ordinário Dividido', unidadeDeBaixo: t.siglas.sob, unidadeDeCima: t.siglas.a }]);
    expect(await maeDe(t.m)).toBe(t.b);
  });

  it('moverConfereAsDeCimaDoDestino: o nome está numa unidade acima do destino (e fora da linha da movida): recusa', async () => {
    const t = await ramo();
    // um GB entre a raiz e o destino, com o nome: ele está na linha do destino, não na da movida
    const gb = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: `G${seq}`, nome: `Unidade G${seq}`, mae_id: api.ids.raiz, desde: '2020-01-01' });
    const fundo = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: `F${seq}`, nome: `Unidade F${seq}`, mae_id: gb, desde: '2020-01-01' });
    const nome = `Alto Comum ${seq}`;
    await semear('funcao', gb, nome);
    await semear('funcao', t.m, nome);
    const corpo = await recusa(await mover(t.m, fundo));
    expect(corpo.nomesRepetidos).toEqual([{ cadastro: 'funcao', nome, unidadeDeBaixo: t.siglas.m, unidadeDeCima: `G${seq}` }]);
    expect(await maeDe(t.m)).toBe(t.b);
  });

  it('moverConfereOsCinco: um repetido em cada cadastro: o texto do plural e os 5, em ordem de cadastro', async () => {
    const t = await ramo();
    for (const cad of Object.keys(NOME_DO_CADASTRO) as Cadastro[]) {
      await semear(cad, t.a, `Cinco ${cad}`);
      await semear(cad, t.m, `Cinco ${cad}`);
    }
    const corpo = await recusa(await mover(t.m, t.a));
    expect(corpo.erro).toBe('Não dá para mover: 5 nomes já existem na nova linha da árvore. Troque os nomes antes de mover.');
    expect(corpo.nomesRepetidos!.map((x) => [x.cadastro, x.nome])).toEqual([
      ['servico', 'Cinco servico'],
      ['escala', 'Cinco escala'],
      ['modelo_guarnicao', 'Cinco modelo_guarnicao'],
      ['funcao', 'Cinco funcao'],
      ['equipe', 'Cinco equipe'],
    ]);
  });

  it('moverSemRepetidoPassa: nomes diferentes: o mover grava como hoje', async () => {
    const t = await ramo();
    await semear('servico', t.a, 'Só do destino');
    await semear('servico', t.m, 'Só da movida');
    expect((await mover(t.m, t.a)).status).toBe(200);
    expect(await maeDe(t.m)).toBe(t.a);
  });

  it('moverComMuitosItens: uma subárvore com 300 itens e um destino com 300 itens, sem repetidos, confere e move em menos de 2 s', async () => {
    const t = await ramo();
    for (const [unidade, prefixo] of [[t.m, 'Da movida'], [t.a, 'Do destino']] as const) {
      await api.banco.query("insert into modelo_guarnicao (unidade_id, nome) select $1, $2 || ' ' || g from generate_series(1, 300) g", [unidade, prefixo]);
    }
    const inicio = performance.now();
    const r = await mover(t.m, t.a);
    const ms = performance.now() - inicio;
    expect(r.status, await r.clone().text()).toBe(200);
    expect(ms).toBeLessThan(2000);
    expect(await maeDe(t.m)).toBe(t.a);
  });

  it('moverUnidadeSemItens: a unidade e as de baixo sem nenhum item (nem o destino): o mover grava, sem erro', async () => {
    const t = await ramo(true);
    expect((await mover(t.m, t.a)).status).toBe(200);
    expect(await maeDe(t.m)).toBe(t.a);
  });

  it('moverConfereCaixaEEspaco: "pe seguro " contra "PE Seguro" também é recusado', async () => {
    const t = await ramo();
    await semear('modelo_guarnicao', t.a, 'PE Seguro');
    await semear('modelo_guarnicao', t.m, '  pe seguro ');
    const corpo = await recusa(await mover(t.m, t.a));
    expect(corpo.nomesRepetidos).toHaveLength(1);
    expect(corpo.nomesRepetidos![0]).toMatchObject({ cadastro: 'modelo_guarnicao', nome: '  pe seguro ' });
  });

  it('desativadoConta: o item do destino está desativado e a recusa sai mesmo assim', async () => {
    const t = await ramo();
    await semear('servico', t.a, 'Desligado', { ativo: false });
    await semear('servico', t.m, 'Desligado');
    await recusa(await mover(t.m, t.a));
    expect(await maeDe(t.m)).toBe(t.b);
  });

  it('renomearUnidadeNaoConfere: com nomes repetidos entre a movida e o destino, trocar a sigla (ou mandar o mesmo lugar) grava', async () => {
    const t = await ramo();
    await semear('servico', t.a, 'Repetido Parado');
    await semear('servico', t.m, 'Repetido Parado');
    expect((await api.pedir('admin', 'PATCH', `/api/unidades/${t.m}`, { sigla: `${t.siglas.m}X` })).status).toBe(200);
    expect((await mover(t.m, t.b)).status).toBe(200);
    expect(await maeDe(t.m)).toBe(t.b);
  });

  it('maisDeVinteTrazOTotalEPara20: 22 repetidos: o texto conta os 22 e a lista vai até 20, em ordem de nome', async () => {
    const t = await ramo();
    for (let i = 1; i <= 22; i++) {
      const nome = `Muito ${String(i).padStart(2, '0')}`;
      await semear('servico', t.a, nome);
      await semear('servico', t.m, nome);
    }
    const corpo = await recusa(await mover(t.m, t.a));
    expect(corpo.erro).toBe('Não dá para mover: 22 nomes já existem na nova linha da árvore. Troque os nomes antes de mover.');
    expect(corpo.nomesRepetidos).toHaveLength(20);
    expect(corpo.nomesRepetidos![0]!.nome).toBe('Muito 01');
    expect(corpo.nomesRepetidos![19]!.nome).toBe('Muito 20');
  });

  it('subirUmNivelNaoDaFalsoPositivo: subir da B para a raiz com itens só na movida (e na B) passa; o item da movida não repete com ele mesmo', async () => {
    const t = await ramo();
    await semear('servico', t.m, 'Só da movida de novo');
    await semear('servico', t.b, 'Da B');
    expect((await mover(t.m, api.ids.raiz)).status).toBe(200);
    expect(await maeDe(t.m)).toBe(api.ids.raiz);
  });
});

describe('a carga da planilha da Estrutura (6.306.2)', () => {
  const COLUNAS = ['SIGLA', 'NOME', 'TIPO', 'CAMINHO MÍNIMO', 'DESDE', 'ATÉ', 'CEP', 'LOGRADOURO', 'NÚMERO', 'COMPLEMENTO', 'BAIRRO', 'CIDADE', 'UF'];
  const baixada = async (): Promise<string[][]> => {
    const r = await api.pedir('admin', 'GET', '/api/estrutura/planilha');
    return (await lerPlanilha(await r.arrayBuffer())).ESTRUTURA!.linhas.map((l) => l.celulas.slice(0, COLUNAS.length));
  };
  async function enviar(linhas: string[][], caminho: 'planilha' | 'planilha/previa') {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('ESTRUTURA');
    ws.addRow(COLUNAS);
    for (const l of linhas) ws.addRow(l);
    const f = new FormData();
    f.append('arquivo', new File([(await wb.xlsx.writeBuffer()) as BlobPart], 'estrutura.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    return api.pedir('admin', 'POST', `/api/estrutura/${caminho}`, f);
  }

  it('cargaDaEstruturaRecusaALinha: a planilha que move a unidade para onde o nome se repete volta com a linha com problema e o texto exato; nada é gravado', async () => {
    const t = await ramo();
    await semear('servico', t.a, 'Nome da Carga');
    await semear('servico', t.m, 'Nome da Carga');
    const linhas = await baixada();
    const i = linhas.findIndex((l) => l[0] === t.siglas.m);
    expect(i).toBeGreaterThanOrEqual(0);
    const caminhoDeA = linhas.find((l) => l[0] === t.siglas.a)![3]!;
    const movida = linhas.map((l, k) => (k === i ? l.map((v, c) => (COLUNAS[c] === 'CAMINHO MÍNIMO' ? `${t.siglas.m} / ${caminhoDeA}` : v)) : l));
    const texto = `Não dá para mover: "Nome da Carga" (serviço) de ${t.siglas.m} já existe em ${t.siglas.a}. Troque o nome antes de mover.`;
    const previa = (await (await enviar(movida, 'planilha/previa')).json()) as { linhas: { sigla: string; erro: string | null }[] };
    expect(previa.linhas.find((l) => l.sigla === t.siglas.m)!.erro).toBe(texto);
    const gravada = await enviar(movida, 'planilha');
    expect(gravada.status).not.toBe(200);
    expect(await maeDe(t.m)).toBe(t.b);
  });
});
