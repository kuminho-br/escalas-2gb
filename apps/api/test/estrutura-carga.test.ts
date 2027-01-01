import type { PreviaDaEstrutura } from 'contratos';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { lerPlanilha } from '../src/importacao/planilha.ts';
import { inserir } from './banco-teste.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';

// 6.124, Task 4: a carga da planilha da Estrutura, com prévia e erro linha a linha, tudo ou nada, pelas mesmas operações da tela. Dados fictícios (D7).
let api: ApiDeTeste;
let da: string;
let divOp: string;
let spz: string;
const COLUNAS = ['SIGLA', 'NOME', 'TIPO', 'CAMINHO MÍNIMO', 'DESDE', 'ATÉ', 'CEP', 'LOGRADOURO', 'NÚMERO', 'COMPLEMENTO', 'BAIRRO', 'CIDADE', 'UF'];
type Celulas = string[];
const MES = hojeRecife().slice(0, 7); // o mês de hoje em Recife (o da API), e não o do UTC do computador, que já é o seguinte na última noite do mês (9.4.4)

/** Uma linha da planilha: as quatro primeiras colunas e, se precisar, as outras pelo nome. */
const linha = (sigla: string, nome: string, tipo: string, caminho: string, extra: Partial<Record<(typeof COLUNAS)[number], string>> = {}): Celulas =>
  COLUNAS.map((c, i) => [sigla, nome, tipo, caminho][i] ?? extra[c] ?? '');

async function xlsx(linhas: Celulas[], cabecalho: string[] = COLUNAS, aba = 'ESTRUTURA'): Promise<File> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(aba);
  ws.addRow(cabecalho);
  for (const l of linhas) ws.addRow(l);
  return new File([(await wb.xlsx.writeBuffer()) as BlobPart], 'estrutura.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const corpo = (arquivo: File | null) => {
  const f = new FormData();
  if (arquivo) f.append('arquivo', arquivo);
  return f;
};
const previa = (linhas: Celulas[], quem: Quem = 'admin') => xlsx(linhas).then((a) => api.pedir(quem, 'POST', '/api/estrutura/planilha/previa', corpo(a)));
const gravar = (linhas: Celulas[], quem: Quem = 'admin') => xlsx(linhas).then((a) => api.pedir(quem, 'POST', '/api/estrutura/planilha', corpo(a)));
const lerPrevia = async (r: Response) => {
  expect(r.status, await r.clone().text()).toBe(200);
  return (await r.json()) as PreviaDaEstrutura;
};
/** A planilha que o sistema baixa hoje (admin), como linhas de texto: o ponto de partida de cada teste. */
const baixada = async (quem: Quem = 'admin'): Promise<Celulas[]> => {
  const r = await api.pedir(quem, 'GET', '/api/estrutura/planilha');
  const aba = (await lerPlanilha(await r.arrayBuffer())).ESTRUTURA!;
  return aba.linhas.map((l) => l.celulas.slice(0, COLUNAS.length));
};
const daSigla = (linhas: Celulas[], sigla: string) => linhas.findIndex((l) => l[0] === sigla);
const foto = async () => (await api.banco.query<{ id: string; sigla: string; nome: string; tipo: string; mae_id: string | null; ate: string | null; cep: string | null }>('select id, sigla, nome, tipo, mae_id, ate::text as ate, cep from unidade order by id')).rows;
const maeDe = async (id: string) => (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [id])).rows[0]!.mae_id;
const poe = (linhas: Celulas[], sigla: string, mudanca: Partial<Record<(typeof COLUNAS)[number], string>>) => {
  const i = daSigla(linhas, sigla);
  expect(i, sigla).toBeGreaterThanOrEqual(0);
  const nova = [...linhas];
  nova[i] = nova[i]!.map((v, k) => mudanca[COLUNAS[k]!] ?? v);
  return nova;
};

beforeAll(async () => {
  api = await montarApi();
  ({ da, divOp } = await divisoesDoGb(api));
  spz = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPZ', nome: 'Seção de Pessoal Z', mae_id: da, desde: '2026-02-01' });
}, 120000);
afterAll(async () => {
  await api.fechar();
});

describe('a carga da planilha: sem mexer em nada, nada muda (6.124)', () => {
  it('a planilha baixada e carregada de volta: toda linha está igual, a prévia não tem erro e a gravação não muda nenhuma unidade', async () => {
    const linhas = await baixada();
    const p = await lerPrevia(await previa(linhas));
    expect(p.podeGravar).toBe(true);
    expect(p.resumo).toMatchObject({ novas: 0, mudadas: 0, movidas: 0, extintas: 0, comErro: 0, iguais: linhas.length });
    for (const l of p.linhas) expect(l.acoes, l.sigla).toEqual([]);
    const antes = await foto();
    const r = await gravar(linhas);
    expect(r.status, await r.clone().text()).toBe(200);
    expect(((await r.json()) as { gravadas: number }).gravadas).toBe(0);
    expect(await foto()).toEqual(antes);
  });
});

describe('unidade nova (6.124)', () => {
  it('a linha de uma sigla que não existe cria a unidade debaixo da unidade nomeada; a prévia não grava, e a gravação grava', async () => {
    const linhas = [...(await baixada()), linha('SPW', 'Seção de Pessoal W', 'Seção administrativa', 'SPW / DA', { DESDE: `${MES.slice(5)}/${MES.slice(0, 4)}` })];
    const antes = (await foto()).length;
    const p = await lerPrevia(await previa(linhas));
    const nova = p.linhas.find((l) => l.sigla === 'SPW')!;
    expect(nova).toMatchObject({ acoes: ['nova'], erro: null });
    expect(nova.mudancas[0]).toBe('Nova, debaixo de DA');
    expect(p.resumo.novas).toBe(1);
    expect((await foto()).length).toBe(antes);
    const r = await gravar(linhas);
    expect(r.status, await r.clone().text()).toBe(200);
    const criada = (await api.banco.query<{ id: string; nome: string; tipo: string; mae_id: string; desde: string }>("select id, nome, tipo, mae_id, to_char(desde, 'YYYY-MM') as desde from unidade where sigla = 'SPW'")).rows;
    expect(criada).toHaveLength(1);
    expect(criada[0]).toMatchObject({ nome: 'Seção de Pessoal W', tipo: 'secao_administrativa', mae_id: da, desde: MES });
    // a auditoria sabe quem foi
    const aud = (await api.banco.query<{ usuario_id: string }>("select usuario_id from auditoria where tabela = 'unidade' and registro_id = $1 and acao = 'insert'", [criada[0]!.id])).rows;
    expect(aud[0]!.usuario_id).toBe(api.usuarios.admin);
  });

  it('uma unidade nova debaixo de outra nova da mesma planilha: a de cima é criada antes', async () => {
    const linhas = [
      ...(await baixada()),
      linha('SPY', 'Subseção Y', 'Seção administrativa', 'SPY / SPX9'),
      linha('SPX9', 'Seção X9', 'Seção administrativa', 'SPX9 / DA'),
    ];
    const r = await gravar(linhas);
    expect(r.status, await r.clone().text()).toBe(200);
    const x9 = (await api.banco.query<{ id: string; mae_id: string }>("select id, mae_id from unidade where sigla = 'SPX9'")).rows[0]!;
    expect(x9.mae_id).toBe(da);
    expect(await maeDe((await api.banco.query<{ id: string }>("select id from unidade where sigla = 'SPY'")).rows[0]!.id)).toBe(x9.id);
  });

  it('o endereço da linha nova vai para a unidade (cidade e UF obrigatórias), e o CEP aceita hífen', async () => {
    const linhas = [...(await baixada()), linha('SPE', 'Seção do endereço', 'Seção administrativa', 'SPE / DA', { CEP: '50030-230', LOGRADOURO: 'Rua Fictícia', NÚMERO: '10', CIDADE: 'Recife', UF: 'PE' })];
    expect((await gravar(linhas)).status).toBe(200);
    expect((await api.banco.query<{ cep: string; cidade: string; uf: string }>("select cep, cidade, uf from unidade where sigla = 'SPE'")).rows[0]).toEqual({ cep: '50030230', cidade: 'Recife', uf: 'PE' });
    // sem a cidade, o erro é da linha
    const sem = [...(await baixada()), linha('SPF', 'Sem cidade', 'Seção administrativa', 'SPF / DA', { LOGRADOURO: 'Rua Fictícia' })];
    const p = await lerPrevia(await previa(sem));
    expect(p.linhas.find((l) => l.sigla === 'SPF')!.erro).toBe('Endereço: com o endereço próprio, a cidade e a UF são obrigatórias.');
  });
});

describe('mover (Review Focus 3)', () => {
  it('a linha que muda o caminho mínimo de uma unidade que existe é "mover": a prévia lista o efeito, a unidade não é apagada e o militar lotado continua nela', async () => {
    const militar = await inserir(api.banco, 'militar', { matricula: '101701-1', posto_grad_id: (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id, nome_guerra: 'LOTADO' });
    await inserir(api.banco, 'rastreio', { militar_id: militar, unidade_id: spz, jornada: 'adm', desde: '2026-01-01' });
    const linhas = poe(await baixada(), 'SPZ', { 'CAMINHO MÍNIMO': 'SPZ / DivOp' });
    const p = await lerPrevia(await previa(linhas));
    const mover = p.linhas.find((l) => l.sigla === 'SPZ')!;
    expect(mover.acoes).toEqual(['mover']);
    expect(mover.erro).toBeNull();
    expect(mover.mudancas[0]).toMatch(/^Posição: SPZ → SPZ \/ DivOp$/);
    // o efeito é o da tela: quem passa a alcançar, quem deixa de alcançar, a herança e as irmãs
    expect(mover.efeito).toEqual(expect.objectContaining({ passamAAlcancar: expect.any(Array), deixamDeAlcancar: expect.any(Array), deixaDeHerdar: expect.any(Array), passaAHerdar: expect.any(Array), irmasNovas: expect.any(Array) }));
    expect(p.resumo.movidas).toBe(1);
    expect(await maeDe(spz)).toBe(da);
    expect((await gravar(linhas)).status).toBe(200);
    expect(await maeDe(spz)).toBe(divOp);
    // a mesma unidade (mesmo id), e o militar segue lotado nela
    expect((await api.banco.query('select 1 from rastreio where militar_id = $1 and unidade_id = $2', [militar, spz])).rows).toHaveLength(1);
    expect((await api.banco.query('select 1 from unidade where id = $1', [spz])).rows).toHaveLength(1);
  });

  it('mover para uma unidade que não achou, ou que existe em mais de um lugar, é erro da linha (Review Focus 2)', async () => {
    const dois = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPQ', nome: 'SPQ da DA', mae_id: da, desde: '2026-02-01' });
    const mae3 = (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [api.ids.gb])).rows[0]!.mae_id;
    const gb3 = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: '3º GB', nome: '3º Grupamento', mae_id: mae3, desde: '2020-01-01' });
    const dz = await inserir(api.banco, 'unidade', { tipo: 'divisao', sigla: 'DZ', nome: 'Divisão Z', mae_id: gb3, desde: '2020-01-01' });
    await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPQ', nome: 'SPQ da DZ', mae_id: dz, desde: '2026-02-01' });
    void dois;
    const base = await baixada();
    // "SPQ" sozinha, no lugar de "SPQ / 2º GB" ou "SPQ / 3º GB": não aponta uma unidade só
    const ambigua = await lerPrevia(await previa([...base, linha('NOVA1', 'Nova', 'Seção administrativa', 'NOVA1 / SPQ')]));
    expect(ambigua.linhas.find((l) => l.sigla === 'NOVA1')!.erro).toMatch(/^"SPQ" existe em mais de um lugar\. Escreva o caminho que a separa das outras/);
    const inexistente = await lerPrevia(await previa([...base, linha('NOVA2', 'Nova', 'Seção administrativa', 'NOVA2 / Lugar nenhum')]));
    expect(inexistente.linhas.find((l) => l.sigla === 'NOVA2')!.erro).toMatch(/^Não achei a unidade de cima "Lugar nenhum"/);
    // o caminho que separa (o que a planilha baixada escreve) aponta uma só
    const certa = base.find((l) => l[0] === 'SPQ' && l[3]!.includes('3º GB'))!;
    const bom = await lerPrevia(await previa([...base, linha('NOVA3', 'Nova', 'Seção administrativa', `NOVA3 / ${certa[3]}`)]));
    expect(bom.linhas.find((l) => l.sigla === 'NOVA3')!.erro).toBeNull();
  });
});

describe('erro de linha: tudo ou nada (Review Focus 4)', () => {
  it('ATÉ antes de DESDE, sigla repetida entre irmãs e TIPO que não existe são erros da linha, e nada da planilha é gravado', async () => {
    await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SDUP', nome: 'Seção que já existe na DA', mae_id: da, desde: '2026-02-01' });
    const base = await baixada();
    const linhas = [
      ...base,
      linha('OKK', 'Uma unidade boa', 'Seção administrativa', 'OKK / DA'),
      linha('ATE1', 'Termina antes de começar', 'Seção administrativa', 'ATE1 / DA', { DESDE: '06/2027', ATÉ: '31/05/2027' }),
      linha('SDUP', 'Outra SDUP debaixo da mesma DA', 'Seção administrativa', 'SDUP / DA'),
      linha('TIP1', 'Tipo que não existe', 'Tipo inventado', 'TIP1 / DA'),
    ];
    const p = await lerPrevia(await previa(linhas));
    const erro = (sigla: string) => p.linhas.find((l) => l.sigla === sigla && l.erro)?.erro;
    expect(erro('ATE1')).toBe('O último dia (ATÉ) não pode ser antes do início (DESDE).');
    expect(erro('SDUP')).toBe('Já existe SDUP abaixo de DA.');
    expect(erro('TIP1')).toMatch(/^O tipo "Tipo inventado" não existe\. Use um destes:/);
    expect(p.linhas.find((l) => l.sigla === 'OKK')!.erro).toBeNull();
    expect(p.podeGravar).toBe(false);
    expect(p.resumo.comErro).toBe(3);
    // gravar: 409 com a mesma prévia, e a unidade boa também não entra
    const antes = await foto();
    const r = await gravar(linhas);
    expect(r.status).toBe(409);
    const corpoDoErro = (await r.json()) as { erro: string; previa: PreviaDaEstrutura };
    expect(corpoDoErro.erro).toBe('A planilha tem linhas com erro. Nada foi gravado: corrija e carregue de novo.');
    expect(corpoDoErro.previa.resumo.comErro).toBe(3);
    expect(await foto()).toEqual(antes);
  });

  it('as colunas que faltam e a falta de dado: o erro diz o que preencher', async () => {
    const p = await lerPrevia(await previa([...(await baixada()), linha('', 'Sem sigla', 'Seção administrativa', 'X / DA'), linha('SEMNOME', '', 'Seção administrativa', 'SEMNOME / DA'), linha('SEMLUGAR', 'Sem lugar', 'Seção administrativa', 'SEMLUGAR')]));
    const erros = p.linhas.filter((l) => l.erro).map((l) => l.erro);
    expect(erros).toEqual(['Falta preencher SIGLA.', 'Falta preencher NOME.', 'Diga onde a unidade fica: SEMLUGAR / unidade de cima.']);
  });

  it('o início de uma unidade que já existe não muda pela planilha', async () => {
    const p = await lerPrevia(await previa(poe(await baixada(), 'SPZ', { DESDE: '03/2026' })));
    expect(p.linhas.find((l) => l.sigla === 'SPZ')!.erro).toBe('O início (DESDE) de uma unidade que já existe não muda pela planilha.');
  });
});

describe('mudar nome, tipo e endereço de uma unidade que existe', () => {
  it('o nome, o tipo e o endereço novos são "mudar", com o que muda por escrito, e a gravação aplica', async () => {
    const id = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPM', nome: 'Seção de Material', mae_id: da, desde: '2026-02-01' });
    const linhas = poe(await baixada(), 'SPM', { NOME: 'Seção de Material e Patrimônio', TIPO: 'Seção de Bombeiros', CEP: '50030-230', CIDADE: 'Recife', UF: 'PE' });
    const p = await lerPrevia(await previa(linhas));
    const l = p.linhas.find((x) => x.sigla === 'SPM')!;
    expect(l.acoes).toEqual(['mudar']);
    expect(l.mudancas).toEqual(expect.arrayContaining(['Nome: Seção de Material → Seção de Material e Patrimônio', 'Tipo: Seção administrativa → Seção de Bombeiros']));
    expect(l.mudancas.some((m) => m.startsWith('Endereço: '))).toBe(true);
    expect((await gravar(linhas)).status).toBe(200);
    expect((await api.banco.query<{ nome: string; tipo: string; cep: string }>('select nome, tipo, cep from unidade where id = $1', [id])).rows[0]).toEqual({ nome: 'Seção de Material e Patrimônio', tipo: 'secao', cep: '50030230' });
    // endereço vazio na planilha: tira o endereço próprio
    const tirar = poe(await baixada(), 'SPM', { CEP: '', CIDADE: '', UF: '' });
    const pt = await lerPrevia(await previa(tirar));
    expect(pt.linhas.find((x) => x.sigla === 'SPM')!.mudancas).toEqual(['Endereço: tira o endereço próprio (passa a valer o da unidade de cima)']);
    expect((await gravar(tirar)).status).toBe(200);
    expect((await api.banco.query<{ cep: string | null }>('select cep from unidade where id = $1', [id])).rows[0]!.cep).toBeNull();
  });
});

describe('extinguir pela planilha (Review Focus 5)', () => {
  it('ATÉ preenchido numa unidade com a árvore de baixo ativa: a prévia avisa com a frase da tela, e nada é gravado', async () => {
    const mae = await inserir(api.banco, 'unidade', { tipo: 'divisao', sigla: 'DX5', nome: 'Divisão X5', mae_id: api.ids.gb, desde: '2026-02-01' });
    const filha = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SX5', nome: 'Seção X5', mae_id: mae, desde: '2026-02-01' });
    const linhas = poe(await baixada(), 'DX5', { ATÉ: '31/12/2027' });
    const p = await lerPrevia(await previa(linhas));
    const l = p.linhas.find((x) => x.sigla === 'DX5')!;
    expect(l.erro).toBe('Antes de extinguir, mova a unidade de baixo.');
    expect(l.avisos).toEqual(['Antes de extinguir, mova a unidade de baixo.']);
    expect(p.podeGravar).toBe(false);
    expect((await gravar(linhas)).status).toBe(409);
    expect((await api.banco.query<{ ate: string | null }>('select ate::text as ate from unidade where id = $1', [mae])).rows[0]!.ate).toBeNull();
    // extinguir a de cima e as de baixo na mesma planilha: as de baixo saem primeiro, e a de cima passa
    const todas = poe(poe(await baixada(), 'DX5', { ATÉ: '31/12/2027' }), 'SX5', { ATÉ: '31/12/2027' });
    const pt = await lerPrevia(await previa(todas));
    expect(pt.podeGravar, JSON.stringify(pt.linhas.filter((x) => x.erro))).toBe(true);
    expect(pt.resumo.extintas).toBe(2);
    expect((await gravar(todas)).status).toBe(200);
    for (const id of [mae, filha]) expect((await api.banco.query<{ ate: string }>('select ate::text as ate from unidade where id = $1', [id])).rows[0]!.ate).toBe('2027-12-31');
  });

  it('a unidade extinta continua no banco (com o histórico), e tirar o ATÉ de quem já tem não se faz pela planilha', async () => {
    const id = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SFUT', nome: 'Extinção marcada', mae_id: da, desde: '2026-02-01', ate: '2099-12-31' });
    const base = await baixada();
    expect((await lerPrevia(await previa(base))).podeGravar).toBe(true);
    const p = await lerPrevia(await previa(poe(base, 'SFUT', { ATÉ: '' })));
    expect(p.linhas.find((x) => x.sigla === 'SFUT')!.erro).toBe('Tirar a data de extinção (ATÉ) de uma unidade não se faz pela planilha.');
    expect((await api.banco.query('select 1 from unidade where id = $1', [id])).rows).toHaveLength(1);
  });
});

describe('o poder de cada linha é o da tela', () => {
  it('o escalante da 1ª SB (sem poder de gestão) vê a prévia, mas toda linha que cria ou move recebe o erro de poder da tela, e nada é gravado', async () => {
    const sb = api.ids.secao;
    await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPV', nome: 'Seção para mover sem poder', mae_id: sb, desde: '2026-02-01' });
    await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPV2', nome: 'Seção de destino', mae_id: sb, desde: '2026-02-01' });
    const linhas = [...poe(await baixada('escalante'), 'SPV', { 'CAMINHO MÍNIMO': 'SPV / SPV2' }), linha('FORA', 'Fora do poder', 'Seção administrativa', 'FORA / SPV2')];
    const p = await previa(linhas, 'escalante');
    expect(p.status).toBe(200);
    const prev = (await p.json()) as PreviaDaEstrutura;
    expect(prev.podeGravar).toBe(false);
    for (const sigla of ['SPV', 'FORA']) expect(prev.linhas.find((l) => l.sigla === sigla)!.erro, sigla).toMatch(/^Você não tem (nível de acesso|permissão)/);
    const antes = await foto();
    expect((await gravar(linhas, 'escalante')).status).toBe(409);
    expect(await foto()).toEqual(antes);
  });

  it('quem não tem nível em unidade nenhuma recebe 403 na prévia e na carga', async () => {
    expect((await previa(await baixada(), 'semPapel')).status).toBe(403);
    expect((await gravar(await baixada(), 'semPapel')).status).toBe(403);
  });
});

describe('o arquivo', () => {
  it('sem arquivo, sem a aba ESTRUTURA ou sem uma coluna do cabeçalho: 400 com a frase', async () => {
    const sem = await api.pedir('admin', 'POST', '/api/estrutura/planilha/previa', corpo(null));
    expect(sem.status).toBe(400);
    expect(((await sem.json()) as { erro: string }).erro).toBe('Escolha o arquivo .xlsx da planilha.');
    const outraAba = await api.pedir('admin', 'POST', '/api/estrutura/planilha/previa', corpo(await xlsx([], COLUNAS, 'OUTRA')));
    expect(outraAba.status).toBe(400);
    expect(((await outraAba.json()) as { erro: string }).erro).toMatch(/^A planilha não tem a aba "ESTRUTURA"/);
    const semColuna = await api.pedir('admin', 'POST', '/api/estrutura/planilha/previa', corpo(await xlsx([], COLUNAS.filter((c) => c !== 'TIPO'))));
    expect(semColuna.status).toBe(400);
    expect(((await semColuna.json()) as { erro: string }).erro).toMatch(/^A planilha não tem a coluna "TIPO"/);
    const lixo = await api.pedir('admin', 'POST', '/api/estrutura/planilha/previa', corpo(new File(['isto não é uma planilha'], 'x.xlsx')));
    expect(lixo.status).toBe(400);
    expect(((await lixo.json()) as { erro: string }).erro).toMatch(/^Não foi possível ler o arquivo/);
  });
});

describe('Final (revisão): a planilha só enxerga a árvore de quem carrega, e não mostra o que a tela esconderia', () => {
  /** A planilha que o gestor do 2º GB baixa: só a árvore dele. */
  const baixadaDoGestor = async (): Promise<Celulas[]> => {
    const r = await api.pedir('gestorGb', 'GET', '/api/estrutura/planilha');
    const aba = (await lerPlanilha(await r.arrayBuffer())).ESTRUTURA!;
    return aba.linhas.map((l) => l.celulas.slice(0, COLUNAS.length));
  };
  const comOutroGrupamento = async () => {
    const mae = (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [api.ids.gb])).rows[0]!.mae_id;
    const ja = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '7º GB'")).rows[0]?.id;
    const gb7 = ja ?? (await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: '7º GB', nome: '7º Grupamento', mae_id: mae, desde: '2020-01-01' }));
    return { gb7 };
  };

  it('Importante 1 (mover): a sigla repetida em outra árvore não faz a linha virar "nova": a unidade da árvore da pessoa é a que muda de posição', async () => {
    const { gb7 } = await comOutroGrupamento();
    const minha = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'DUPL', nome: 'DUPL do 2º GB', mae_id: da, desde: '2026-02-01' });
    await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'DUPL', nome: 'DUPL do 7º GB', mae_id: gb7, desde: '2026-02-01' });
    const base = await baixadaDoGestor();
    const doGestor = base.find((l) => l[0] === 'DUPL')!;
    expect(doGestor[1]).toBe('DUPL do 2º GB');
    const linhas = poe(base, 'DUPL', { 'CAMINHO MÍNIMO': 'DUPL / DivOp' });
    const p = await lerPrevia(await previa(linhas, 'gestorGb'));
    const l = p.linhas.find((x) => x.sigla === 'DUPL')!;
    expect(l.erro).toBeNull();
    expect(l.acoes).toEqual(['mover']);
    expect((await gravar(linhas, 'gestorGb')).status).toBe(200);
    expect(await maeDe(minha)).toBe(divOp);
    expect((await api.banco.query("select 1 from unidade where sigla = 'DUPL'")).rows).toHaveLength(2);
  });

  it('Importante 1 (criar): uma sigla que só existe em outra árvore não faz a linha virar "mover" da unidade dos outros: é unidade nova', async () => {
    const { gb7 } = await comOutroGrupamento();
    await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SOLTA7', nome: 'Só existe no 7º GB', mae_id: gb7, desde: '2026-02-01' });
    const linhas = [...(await baixadaDoGestor()), linha('SOLTA7', 'Criada pelo gestor do 2º GB', 'Seção administrativa', 'SOLTA7 / DA')];
    const p = await lerPrevia(await previa(linhas, 'gestorGb'));
    const l = p.linhas.find((x) => x.sigla === 'SOLTA7')!;
    expect(l.erro).toBeNull();
    expect(l.acoes).toEqual(['nova']);
    expect((await gravar(linhas, 'gestorGb')).status).toBe(200);
    expect((await api.banco.query("select 1 from unidade where sigla = 'SOLTA7'")).rows).toHaveLength(2);
  });

  it('Importante 2: a linha que a tela recusaria (sem poder de gestão) não mostra o efeito de mover: ninguém vê quem alcança a unidade', async () => {
    const sb = api.ids.secao;
    await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPEF', nome: 'Seção do efeito', mae_id: sb, desde: '2026-02-01' });
    await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPEF2', nome: 'Destino do efeito', mae_id: sb, desde: '2026-02-01' });
    const mudar = (base: Celulas[]) => poe(base, 'SPEF', { 'CAMINHO MÍNIMO': 'SPEF / SPEF2' });
    const p = await lerPrevia(await previa(mudar(await baixada('escalante')), 'escalante'));
    const l = p.linhas.find((x) => x.sigla === 'SPEF')!;
    expect(l.erro).toMatch(/^Você não tem (nível de acesso|permissão)/);
    expect(l.efeito).toBeNull();
    // e quem tem poder (o gestor do 2º GB, de cima) vê o mesmo efeito da tela
    const ok = await lerPrevia(await previa(mudar(await baixada('gestorGb')), 'gestorGb'));
    expect(ok.linhas.find((x) => x.sigla === 'SPEF')!.efeito).not.toBeNull();
  });

  it('Importante 3: a ajuda do modelo avisa que a sigla nova cria outra unidade (renomear a sigla é da tela)', async () => {
    const r = await api.pedir('admin', 'GET', '/api/estrutura/planilha/modelo');
    const ajuda = (await lerPlanilha(await r.arrayBuffer())).AJUDA!;
    const sigla = ajuda.linhas.find((l) => l.celulas[0] === 'SIGLA')!;
    expect(sigla.celulas[2]).toMatch(/Renomear/);
    expect(sigla.celulas[2]).toMatch(/cria outra unidade/);
  });

  it('Importante 4: o nome e a sigla de uma unidade que já existe passam pelos limites da tela (até 80 e 20 caracteres)', async () => {
    await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPLIM', nome: 'Seção do limite', mae_id: da, desde: '2026-02-01' });
    const longo = await lerPrevia(await previa(poe(await baixada(), 'SPLIM', { NOME: 'x'.repeat(200) })));
    expect(longo.linhas.find((l) => l.sigla === 'SPLIM')!.erro).toBe('Use no máximo 80 caracteres.');
    expect(longo.podeGravar).toBe(false);
  });

  it('Importante 5: os erros de linha falam em "posição", e não em "caminho mínimo" (só o nome da coluna do arquivo aparece)', async () => {
    const p = await lerPrevia(await previa([...(await baixada()), linha('NP1', 'Sem pai', 'Seção administrativa', 'NP1 / Lugar nenhum'), linha('NP2', 'Sigla errada', 'Seção administrativa', 'OUTRA / DA'), linha('NP3', 'Sem lugar', 'Seção administrativa', 'NP3')]));
    const erros = p.linhas.filter((l) => l.erro).map((l) => l.erro!);
    expect(erros).toHaveLength(3);
    for (const e of erros) expect(e.replace('(coluna CAMINHO MÍNIMO)', '')).not.toMatch(/caminho mínimo/i);
  });
});
