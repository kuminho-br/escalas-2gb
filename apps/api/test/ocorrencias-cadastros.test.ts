import type { AreaDeAtendimento, ClassificacaoDasOcorrencias, QuemDespacha } from 'contratos';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { entrarComo, type Pessoa } from './apoio-api.ts';
import { cenarioDeOcorrencias, type CenarioDeOcorrencias } from './apoio-ocorrencias.ts';
import { inserir } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.210.1, Task 5: os cadastros das ocorrências (a classificação, os motivos, os municípios, a área de atendimento, quem despacha, as marcas da função e o telefone funcional). Dados fictícios.
fixarHoje('2027-03-10');
let c: CenarioDeOcorrencias;
let chefeDoGb: Pessoa;
const BASE = '/api/ocorrencias/cadastros';
const admin = (metodo: string, caminho: string, corpo?: unknown) => c.api.pedir('admin', metodo, caminho, corpo);
const ler = async <T>(r: Response, status = 200): Promise<T> => {
  expect(r.status, JSON.stringify(await r.clone().json())).toBe(status);
  return (await r.json()) as T;
};
const erro = async (r: Response, status: number) => (await ler<{ erro: string }>(r, status)).erro;
const planilha = async (aba: string, linhas: string[][]) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(aba);
  for (const l of linhas) ws.addRow(l);
  const f = new FormData();
  f.append('arquivo', new File([new Uint8Array(await wb.xlsx.writeBuffer())], 'p.xlsx'));
  return f;
};

beforeAll(async () => {
  c = await cenarioDeOcorrencias();
  // um escalante do 2º GB: tem nível, e não é gestor
  chefeDoGb = await entrarComo(c.api, { matricula: '100968-9', nome: 'AUXGB', nivel: { papel: 'escalante', unidadeId: c.api.ids.gb } });
});
afterAll(async () => {
  await c.api.fechar();
});

describe('a classificação e os motivos: só o administrador', () => {
  it('os outros recebem 403 na leitura e na gravação', async () => {
    for (const caminho of [`${BASE}/classificacao`, `${BASE}/motivos`]) expect((await c.api.pedir('gestorGb', 'GET', caminho)).status, caminho).toBe(403);
    expect((await c.api.pedir('gestorGb', 'POST', `${BASE}/naturezas`, { nome: 'X' })).status).toBe(403);
  });

  it('cria, renomeia e apaga o que não está em uso; o nome repetido é recusado', async () => {
    const n = await ler<{ id: string }>(await admin('POST', `${BASE}/naturezas`, { nome: 'Salvamento' }), 201);
    const g = await ler<{ id: string }>(await admin('POST', `${BASE}/grupos`, { naturezaId: n.id, nome: 'Animal' }), 201);
    const s = await ler<{ id: string }>(await admin('POST', `${BASE}/subgrupos`, { grupoId: g.id, nome: 'Cão preso', pedeArea: false }), 201);
    expect((await admin('POST', `${BASE}/naturezas`, { nome: 'Salvamento' })).status).toBe(409);
    await ler(await admin('PATCH', `${BASE}/subgrupos/${s.id}`, { nome: 'Cão preso em buraco', pedeArea: true }));
    const k = await ler<ClassificacaoDasOcorrencias>(await admin('GET', `${BASE}/classificacao`));
    const salvamento = k.naturezas.find((x) => x.id === n.id)!;
    expect(salvamento.grupos[0]!.subgrupos).toEqual([{ id: s.id, nome: 'Cão preso em buraco', pedeArea: true }]);
    // a natureza nova vai para o fim da ordem do Mapa
    expect(k.naturezas.at(-1)!.id).toBe(n.id);
    expect((await admin('DELETE', `${BASE}/naturezas/${n.id}`)).status).toBe(409);
    for (const caminho of [`subgrupos/${s.id}`, `grupos/${g.id}`, `naturezas/${n.id}`]) expect((await admin('DELETE', `${BASE}/${caminho}`)).status, caminho).toBe(204);
  });

  it('o "Outro" aparece com quantas vezes, e "virar item" cria o subgrupo e leva as ocorrências', async () => {
    const acionar = (outro: string) => c.p.desp.pedir('POST', '/api/ocorrencias', { unidadeId: c.ids.sb, codigoIbge: '2600001', naturezaId: c.ids.natureza, grupoId: c.ids.grupo, outro });
    for (const t of ['Poste caído', 'poste caído ']) expect((await acionar(t)).status).toBe(201);
    const k = await ler<ClassificacaoDasOcorrencias>(await admin('GET', `${BASE}/classificacao`));
    expect(k.outros).toEqual([{ texto: 'Poste caído', naturezaId: c.ids.natureza, natureza: 'Incêndio', grupoId: c.ids.grupo, grupo: 'Em vegetação', vezes: 2 }]);
    const novo = await ler<{ id: string }>(await admin('POST', `${BASE}/outros/virar`, { grupoId: c.ids.grupo, texto: 'Poste caído', pedeArea: false }), 201);
    expect((await c.api.banco.query('select 1 from ocorrencia where subgrupo_id = $1 and outro is null', [novo.id])).rows).toHaveLength(2);
    expect((await ler<ClassificacaoDasOcorrencias>(await admin('GET', `${BASE}/classificacao`))).outros).toEqual([]);
  });

  it('o motivo de linha própria pede o nome da linha; o usado não se apaga', async () => {
    expect((await admin('POST', `${BASE}/motivos`, { nome: 'Falso alarme', contaNoMapa: 'linha_propria', linhaNoMapa: null, exigeClassificacao: false })).status).toBe(400);
    const m = await ler<{ id: string }>(await admin('POST', `${BASE}/motivos`, { nome: 'Falso alarme', contaNoMapa: 'linha_propria', linhaNoMapa: 'Falso alarme', exigeClassificacao: false }), 201);
    await ler(await admin('PATCH', `${BASE}/motivos/${m.id}`, { nome: 'Alarme falso', contaNoMapa: 'nao_conta', linhaNoMapa: null, exigeClassificacao: false }));
    expect((await admin('DELETE', `${BASE}/motivos/${m.id}`)).status).toBe(204);
  });
});

describe('as planilhas da classificação e dos municípios', () => {
  const caminho = (cadastro: string, confirmar = false) => `/api/unidades/${c.api.ids.raiz}/importacao/${cadastro}${confirmar ? '?confirmar=1' : ''}`;

  it('a classificação entra com prévia e erro linha a linha, sem repetir o que já existe', async () => {
    const linhas = [['NATUREZA', 'GRUPO', 'SUBGRUPO', 'PEDE_AREA'], ['incêndio', 'Em vegetação', 'Em canavial', 'SIM'], ['Produtos perigosos', 'Vazamento', '', ''], ['', 'Solto', 'x', ''], ['Salvamento', '', 'Sem grupo', ''], ['Salvamento', 'Altura', 'Em poço', 'talvez']];
    const previa = await ler<{ novos: { descricao: string }[]; problemas: { linha: number; mensagem: string }[] }>(await admin('POST', caminho('ocorrencias-classificacao'), await planilha('CLASSIFICACAO', linhas)));
    expect(previa.problemas.map((p) => p.linha)).toEqual([4, 5, 6]);
    expect(previa.novos.map((n) => n.descricao)).toEqual(['Em canavial (Incêndio › Em vegetação)', 'Natureza Produtos perigosos', 'Grupo Vazamento (Produtos perigosos)']);
    expect((await c.api.pedir('gestorGb', 'POST', caminho('ocorrencias-classificacao'), await planilha('CLASSIFICACAO', linhas))).status).toBe(403);
    await ler(await admin('POST', caminho('ocorrencias-classificacao', true), await planilha('CLASSIFICACAO', linhas.slice(0, 3))));
    expect((await c.api.banco.query<{ pede_area: boolean }>("select pede_area from ocorrencia_subgrupo where nome = 'Em canavial'")).rows).toEqual([{ pede_area: true }]);
    expect((await c.api.banco.query("select 1 from ocorrencia_natureza where nome = 'Incêndio'")).rows).toHaveLength(1);
  });

  it('os municípios entram pelo código do IBGE', async () => {
    const linhas = [['CODIGO_IBGE', 'MUNICIPIO'], ['2600001', 'Vila Fictícia do Norte'], ['2600002', 'Porto Inventado'], ['123', 'Curto'], ['2600002', 'Repetido']];
    const previa = await ler<{ novos: unknown[]; alterados: unknown[]; problemas: { linha: number }[] }>(await admin('POST', caminho('municipios'), await planilha('MUNICIPIOS', linhas)));
    expect([previa.novos.length, previa.alterados.length, previa.problemas.map((p) => p.linha)]).toEqual([1, 1, [4, 5]]);
    await ler(await admin('POST', caminho('municipios', true), await planilha('MUNICIPIOS', linhas.slice(0, 3))));
    expect((await c.api.banco.query<{ nome: string }>('select nome from municipio order by codigo_ibge')).rows.map((r) => r.nome).slice(0, 2)).toEqual(['Vila Fictícia do Norte', 'Porto Inventado']);
  });
});

describe('a área de atendimento (quem tem nível no 2º GB ou a competência)', () => {
  const area = () => `/api/unidades/${c.api.ids.gb}/ocorrencias/area`;

  it('uma SB por município, e a marca de atuar em qualquer lugar', async () => {
    expect((await c.p.desp.pedir('GET', area())).status).toBe(403);
    const outra = await inserir(c.api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: 'Mergulho fictício', mae_id: c.api.ids.gb, desde: '2026-01-01' });
    await ler(await chefeDoGb.pedir('PUT', `${area()}/2600001`, { unidadeId: outra }));
    await ler(await chefeDoGb.pedir('PUT', `/api/unidades/${c.api.ids.gb}/ocorrencias/em-qualquer-lugar`, { unidadeId: outra, atua: true }));
    const a = await ler<AreaDeAtendimento>(await chefeDoGb.pedir('GET', area()));
    expect(a.municipios.find((m) => m.codigoIbge === '2600001')!.unidadeId).toBe(outra);
    expect(a.unidades.find((u) => u.id === outra)!.atuaEmQualquerLugar).toBe(true);
    // a árvore para a escolha da SB: o grupamento, as unidades de baixo e a mãe de cada uma (o tipo não entra na regra)
    expect(a.arvore.find((u) => u.id === outra)).toEqual({ id: outra, sigla: '8ª SB', maeId: c.api.ids.gb });
    expect(a.arvore.find((u) => u.id === c.api.ids.gb)).toMatchObject({ sigla: '2º GB' });
    expect(a.arvore.every((u) => a.arvore.some((x) => x.id === u.maeId) || u.id === c.api.ids.gb)).toBe(true);
    await ler(await chefeDoGb.pedir('PUT', `${area()}/2600001`, { unidadeId: null }));
    expect((await ler<AreaDeAtendimento>(await chefeDoGb.pedir('GET', area()))).municipios.find((m) => m.codigoIbge === '2600001')!.unidadeId).toBeNull();
    expect((await chefeDoGb.pedir('PUT', `${area()}/2600001`, { unidadeId: c.api.ids.gb })).status).toBe(400);
  });
});

describe('quem despacha', () => {
  const tela = () => `/api/unidades/${c.ids.sb}/ocorrencias/despacho`;
  const habilitados = () => `/api/unidades/${c.api.ids.gb}/ocorrencias/despachantes`;

  it('mostra os três caminhos; só o gestor mantém os habilitados', async () => {
    expect((await c.p.desp.pedir('GET', tela())).status).toBe(403);
    await c.p.aux.pedir('POST', '/api/ocorrencias/despacho/assumir');
    // o escalante vê a tela e não inclui
    expect((await ler<QuemDespacha>(await chefeDoGb.pedir('GET', tela()))).podeEditar).toBe(false);
    expect((await chefeDoGb.pedir('POST', habilitados(), { militarId: c.p.nada.militarId })).status).toBe(403);
    await ler(await c.api.pedir('gestorGb', 'POST', habilitados(), { militarId: c.p.nada.militarId }), 201);
    expect((await c.api.pedir('gestorGb', 'POST', habilitados(), { militarId: c.p.nada.militarId })).status).toBe(409);
    const t = await ler<QuemDespacha>(await c.api.pedir('gestorGb', 'GET', tela()));
    expect(t.podeEditar).toBe(true);
    expect(t.pelaEscala.map((x) => x.nome)).toEqual(['SD DESP']);
    expect(t.pelaEscala[0]).toMatchObject({ funcao: 'Despachante 1', inicio: '08:00', fim: '08:00' });
    expect(t.assumiram.map((x) => [x.nome, x.fazendo])).toEqual([['SD AUX', 'Auxiliar, ABT']]);
    expect(t.habilitados.map((x) => [x.nome, x.matricula])).toEqual([['SD NADA', '100965-6']]);
    expect((await c.api.pedir('gestorGb', 'DELETE', `${habilitados()}/${t.habilitados[0]!.id}`)).status).toBe(204);
    expect((await ler<QuemDespacha>(await c.api.pedir('gestorGb', 'GET', tela()))).habilitados).toEqual([]);
    await c.api.banco.query('delete from despacho_assumido');
  });
});

describe('as marcas da função e o telefone funcional', () => {
  it('a função ganha as duas marcas pela edição dela, e a lista as traz', async () => {
    const id = c.ids.funcaoAux;
    await ler(await admin('PATCH', `/api/funcoes/${id}`, { nome: 'Auxiliar', despachaOcorrencias: true }));
    const lista = await ler<{ id: string; despachaOcorrencias: boolean; chefeDaGuarnicao: boolean }[]>(await admin('GET', `/api/unidades/${c.ids.sb}/funcoes`));
    expect(lista.find((f) => f.id === id)).toMatchObject({ despachaOcorrencias: true, chefeDaGuarnicao: false });
    // sem dizer a marca, ela fica como está
    await ler(await admin('PATCH', `/api/funcoes/${id}`, { nome: 'Auxiliar' }));
    expect((await c.api.banco.query('select despacha_ocorrencias from funcao where id = $1', [id])).rows[0]).toEqual({ despacha_ocorrencias: true });
    await c.api.banco.query('update funcao set despacha_ocorrencias = false where id = $1', [id]);
  });

  it('a marca que dá o despacho é do gestor; a de chefe segue o cadastro da função', async () => {
    const id = c.ids.funcaoAux;
    const marcar = (quem: 'escalante' | 'gestorGb', d: object) => c.api.pedir(quem, 'PATCH', `/api/funcoes/${id}`, { nome: 'Auxiliar', ...d });
    expect(await erro(await marcar('escalante', { despachaOcorrencias: true }), 403)).toBe('Só o gestor marca a função que despacha ocorrências.');
    await ler(await marcar('escalante', { chefeDaGuarnicao: true }));
    // mandar a marca como está não pede o gestor
    await ler(await marcar('escalante', { despachaOcorrencias: false }));
    await ler(await marcar('gestorGb', { despachaOcorrencias: true }));
    await c.api.banco.query('update funcao set despacha_ocorrencias = false, chefe_da_guarnicao = false where id = $1', [id]);
  });

  it('o telefone funcional é do modelo da guarnição, e uma versão gravada sem ele não o apaga', async () => {
    const versao = { viatura: 'ABT-01', tipoViatura: 'ABT', prioridade: null, ativa: true, composicao: [] };
    await ler(await admin('PUT', `/api/guarnicoes/${c.ids.abt}/versoes/2027-01`, { ...versao, telefoneFuncional: '(81) 91111-1111' }));
    await ler(await admin('PUT', `/api/guarnicoes/${c.ids.abt}/versoes/2027-01`, versao));
    expect((await c.api.banco.query("select telefone_funcional from modelo_guarnicao_versao where modelo_id = $1 and vigencia_desde = '2027-01-01'", [c.ids.abt])).rows[0]).toEqual({ telefone_funcional: '(81) 91111-1111' });
  });
});
