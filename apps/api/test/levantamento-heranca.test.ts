import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { argumentosDoLevantamento, gravarLevantamento, SAIDA_PADRAO } from '../src/heranca/executar.ts';
import { emLeitura, levantarHeranca, levantarEmLeitura, type Levantamento } from '../src/heranca/levantamento.ts';
import { relatorioDoLevantamento, TABELA } from '../src/heranca/relatorio.ts';
import { bancoComEspelho } from './apoio-api.ts';
import { bancoDeTeste, desligarNomeUnicoNaLinha, inserir } from './banco-teste.ts';

// 6.299 (etapa 0 da herança): o levantamento só de leitura. Árvore fictícia: CBMPE > 2º GB > 1ª SB e 2ª SB (a carga base). Nomes e matrículas fictícios (100xxxx).
let banco: Banco;
let cbmpe: string;
let sb1: string;
let sb2: string;
let l: Levantamento;
const id = async (sql: string, p: unknown[] = []) => (await banco.query<{ id: string }>(sql, p)).rows[0]!.id;
const servico = (unidade: string, nome: string, tipo: string, extra: Record<string, unknown> = {}) => inserir(banco, 'servico', { unidade_id: unidade, nome, tipo, cor: '#2F8F5B', ...extra });
const turno = (servicoId: string, letra: string, inicio: string, fim: string) => inserir(banco, 'turno', { servico_id: servicoId, letra, inicio, fim });
const escala = (unidade: string, nome: string, extra: Record<string, unknown> = {}) => inserir(banco, 'escala', { unidade_id: unidade, nome, titulo: nome.toUpperCase(), militares_doc: 'todos', dias_doc: 'todos', ...extra });
const doRotulo = <T extends { unidade: string }>(linhas: T[], unidade: string) => linhas.filter((x) => x.unidade === unidade);

beforeAll(async () => {
  banco = await bancoDeTeste();
  cbmpe = await id('select id from unidade where mae_id is null');
  const gb = await id("select id from unidade where sigla = '2º GB'");
  sb1 = await id("select id from unidade where sigla = '1ª SB' and mae_id = $1", [gb]);
  sb2 = await id("select id from unidade where sigla = '2ª SB' and mae_id = $1", [gb]);
  const sd = await id("select id from posto_grad where sigla = 'SD'");
  const militar = await inserir(banco, 'militar', { matricula: '100901-1', posto_grad_id: sd, nome_guerra: 'LEVANTA', de_teste: true, voluntario_pjes: true });
  const usuario = await inserir(banco, 'usuario', { nome: 'Fulano Levanta', email: 'levanta@exemplo.test', militar_id: militar });

  // a corporação: o Saldo (o serviço do papel operacional; 6.307.3: o "fixo" é o serviço que cumpre um papel), o JES (PJES, sem papel) e o Bioma (diária), com os horários do CBMPE
  const saldo = await servico(cbmpe, 'Saldo', 'ordinario');
  await turno(saldo, 'A', '08:00', '20:00');
  await turno(saldo, 'B', '20:00', '08:00');
  const jes = await servico(cbmpe, 'JES', 'pjes');
  await turno(jes, 'A', '08:00', '20:00');
  const bioma = await servico(cbmpe, 'Bioma', 'diaria');
  const ordinario = await escala(cbmpe, 'Ordinário');
  const abt = await inserir(banco, 'modelo_guarnicao', { unidade_id: cbmpe, nome: 'ABT' });

  // a 1ª SB: cópia do Saldo (o turno B com outro horário), cópia do JES (2 cotas) e as três adaptações (serviço desativado, escala e guarnição)
  const saldo1 = await servico(sb1, 'Saldo', 'ordinario');
  const saldo1A = await turno(saldo1, 'A', '08:00', '20:00');
  await turno(saldo1, 'B', '19:00', '07:00');
  const jes1 = await servico(sb1, 'JES', 'pjes');
  await turno(jes1, 'A', '08:00', '20:00');
  await inserir(banco, 'cota', { mes: '2027-01-01', unidade_id: sb1, servico_id: jes1, quantidade: 5, prioridade: 1 });
  await inserir(banco, 'cota', { mes: '2027-02-01', unidade_id: sb1, servico_id: jes1, quantidade: 5, prioridade: 1 });
  const bioma1 = await servico(sb1, 'Bioma', 'diaria', { adapta_id: bioma, adaptacao_desde: '2027-01-01', ativo: false });
  const bioma1A = await turno(bioma1, 'A', '08:00', '20:00');
  const ordinario1 = await escala(sb1, 'Ordinário', { adapta_id: ordinario, adaptacao_desde: '2027-01-01' });
  const abt1 = await inserir(banco, 'modelo_guarnicao', { unidade_id: sb1, nome: 'ABT', adapta_id: abt, adaptacao_desde: '2027-03-01', adaptacao_ate: '2027-05-01' });
  await inserir(banco, 'modelo_guarnicao_versao', { modelo_id: abt1, vigencia_desde: '2026-11-01', ativa: true });
  await banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [ordinario1, bioma1]);
  const plantao = await escala(sb1, 'Plantão');
  await banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [plantao, saldo1]);
  const alocar = (escalaId: string, servicoId: string, turnoId: string, dia: string, modeloId: string | null = null) =>
    inserir(banco, 'alocacao', { militar_id: militar, escala_id: escalaId, unidade_id: sb1, servico_id: servicoId, turno_id: turnoId, data: dia, modelo_id: modeloId, origem: 'manual' });
  // 3 alocações do Saldo (2 delas na guarnição adaptada) e 5 da escala adaptada (no Bioma adaptado)
  await alocar(plantao, saldo1, saldo1A, '2027-01-05', abt1);
  await alocar(plantao, saldo1, saldo1A, '2027-01-06', abt1);
  await alocar(plantao, saldo1, saldo1A, '2027-01-07');
  for (const d of ['01', '02', '03', '04', '05']) await alocar(ordinario1, bioma1, bioma1A, `2027-02-${d}`);

  // a 2ª SB: "Saldo" e "saldo " (o mesmo nome, só por maiúsculas e espaço) e uma unidade sem nada a levantar (a de fora, abaixo)
  await servico(sb2, 'Saldo', 'ordinario');
  await servico(sb2, 'saldo ', 'ordinario', { ativo: false });
  // a escala e a guarnição adaptadas e desativadas (a guarnição pela versão vigente; a versão de um mês futuro ainda não conta)
  const operacoes = await escala(cbmpe, 'Operações');
  await escala(sb2, 'Operações', { adapta_id: operacoes, adaptacao_desde: '2027-01-01', ativa: false });
  const resgate = await inserir(banco, 'modelo_guarnicao', { unidade_id: cbmpe, nome: 'Resgate' });
  const resgate2 = await inserir(banco, 'modelo_guarnicao', { unidade_id: sb2, nome: 'Resgate', adapta_id: resgate, adaptacao_desde: '2027-01-01' });
  await inserir(banco, 'modelo_guarnicao_versao', { modelo_id: resgate2, vigencia_desde: '2026-11-01', ativa: false });
  await inserir(banco, 'modelo_guarnicao_versao', { modelo_id: resgate2, vigencia_desde: '2099-01-01', ativa: true });
  await servico(sb2, 'Praia', 'diaria');
  await servico(sb2, 'praia ', 'diaria');

  // uma trava de item ativa e uma já retirada
  await inserir(banco, 'trava', { assunto: 'servicos', unidade_id: cbmpe, item_id: bioma, marcada_por: usuario });
  await inserir(banco, 'trava', { assunto: 'servicos', unidade_id: cbmpe, item_id: jes, marcada_por: usuario, retirada_por: usuario, retirada_em: '2026-12-20T12:00:00-03:00' });

  l = await levantarEmLeitura(banco);
});
afterAll(async () => {
  await banco.fechar();
});

describe('levantarHeranca: as cópias dos serviços fixos', () => {
  it('uma por cópia fora do CBMPE, com o que está preso a ela e os turnos; o fixo do próprio CBMPE não entra', () => {
    expect(l.copiasDosFixos.some((c) => c.unidade === 'CBMPE')).toBe(false);
    const da1 = doRotulo(l.copiasDosFixos, '1ª SB');
    // o JES não cumpre papel: a cópia dele não é "de fixo" (6.307.3) e só aparece como nome repetido; a cópia desativada, sem papel, também não entra
    expect(da1.map((c) => [c.servico, c.cotas, c.alocacoes, c.escalas, c.ativo])).toEqual([['Saldo', 0, 3, 1, true]]);
    expect(doRotulo(l.copiasDosFixos, '2ª SB').map((c) => [c.servico, c.ativo])).toEqual([['Saldo', true]]);
  });

  it('o turno de horário diferente do CBMPE vem marcado, com o horário de lá; o igual, não', () => {
    const saldo = doRotulo(l.copiasDosFixos, '1ª SB').find((c) => c.servico === 'Saldo')!;
    expect(saldo.turnos).toEqual([
      { letra: 'A', inicio: '08:00', fim: '20:00', igualAoDoCbmpe: true, noCbmpe: { inicio: '08:00', fim: '20:00' } },
      { letra: 'B', inicio: '19:00', fim: '07:00', igualAoDoCbmpe: false, noCbmpe: { inicio: '20:00', fim: '08:00' } },
    ]);
  });

  it('a unidade sem cópia nenhuma nem adaptação não aparece em parte alguma; a 2ª SB, que só tem nomes repetidos, também não tem cópia com dados', () => {
    expect(new Set(l.adaptacoes.map((a) => a.unidade))).toEqual(new Set(['1ª SB', '2ª SB']));
    expect(doRotulo(l.copiasDosFixos, '2º GB')).toEqual([]);
    expect(new Set([...l.copiasDosFixos, ...l.adaptacoes, ...l.nomesRepetidos].map((x) => x.unidade))).toEqual(new Set(['1ª SB', '2ª SB']));
  });
});

describe('levantarHeranca: as adaptações', () => {
  it('serviço, escala e guarnição, com o original, a vigência e o uso; o desativado entra marcado', () => {
    const porTipo = (t: string) => l.adaptacoes.find((a) => a.tipo === t && a.unidade === '1ª SB')!;
    expect(porTipo('servico')).toMatchObject({ unidade: '1ª SB', nome: 'Bioma', original: 'Bioma', unidadeDoOriginal: 'CBMPE', desde: '2027-01-01', ate: null, uso: 5, ativo: false });
    expect(porTipo('escala')).toMatchObject({ unidade: '1ª SB', nome: 'Ordinário', original: 'Ordinário', desde: '2027-01-01', ate: null, uso: 5, ativo: true });
    expect(porTipo('modelo_guarnicao')).toMatchObject({ unidade: '1ª SB', nome: 'ABT', original: 'ABT', desde: '2027-03-01', ate: '2027-05-01', uso: 2, ativo: true });
    expect(l.adaptacoes).toHaveLength(5);
  });

  it('a escala e a guarnição desativadas entram marcadas (a guarnição, pela versão vigente de hoje: a de mês futuro não conta)', () => {
    expect(l.adaptacoes.find((a) => a.tipo === 'escala' && a.unidade === '2ª SB')).toMatchObject({ nome: 'Operações', ativo: false, uso: 0 });
    expect(l.adaptacoes.find((a) => a.tipo === 'modelo_guarnicao' && a.unidade === '2ª SB')).toMatchObject({ nome: 'Resgate', ativo: false });
  });
});

describe('levantarHeranca: os nomes repetidos na mesma linha', () => {
  const achar = (cadastro: string, unidade: string, nome: string) => l.nomesRepetidos.find((n) => n.cadastro === cadastro && n.unidade === unidade && n.nome.toLowerCase() === nome);

  it('"Saldo" e "saldo " na mesma unidade contam como repetidos (mesmo lower(btrim)), e mais o Saldo do CBMPE, que a unidade enxerga', () => {
    // o desativado conta
    expect(achar('servico', '2ª SB', 'saldo')).toMatchObject({ quantos: 3, naUnidade: 2, acima: 1 });
  });

  it('o nome só por maiúsculas e espaço, sem nada em cima, também', () => {
    expect(achar('servico', '2ª SB', 'praia')).toMatchObject({ quantos: 2, naUnidade: 2, acima: 0 });
  });

  it('o nome de uma unidade que repete o de uma acima conta, e quem está sozinho na linha não aparece', () => {
    expect(achar('servico', '1ª SB', 'saldo')).toMatchObject({ quantos: 2, naUnidade: 1, acima: 1 });
    expect(achar('escala', '1ª SB', 'ordinário')).toMatchObject({ quantos: 2, naUnidade: 1, acima: 1 });
    expect(l.nomesRepetidos.some((n) => n.unidade === 'CBMPE')).toBe(false);
    expect(achar('servico', '1ª SB', 'plantão')).toBeUndefined();
  });
});

describe('levantarHeranca: as travas de item', () => {
  it('só as ativas, com a unidade, o assunto, o nome do item e a data', () => {
    expect(l.travasDeItem).toEqual([{ unidade: 'CBMPE', assunto: 'servicos', item: 'Bioma', desde: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }]);
  });
});

describe('levantarHeranca: o que cada fusão reapontaria', () => {
  const registros = (cadastro: string, tabela: string) => l.reapontamentos.find((r) => r.cadastro === cadastro && r.tabela === tabela)?.registros;

  it('conta, por tabela, os registros dos serviços que seriam fundidos (as cópias e a adaptação)', () => {
    // o Saldo da 1ª SB (3) e o Bioma adaptado (5); o JES da 1ª SB (com as 2 cotas) já não é cópia de fixo, e as cotas dele não entram; os turnos da cópia e da adaptação
    expect(registros('servico', 'alocacao')).toBe(8);
    expect(registros('servico', 'cota')).toBe(0);
    expect(registros('servico', 'escala_servico')).toBe(2);
    expect(registros('servico', 'turno')).toBe(2 + 1);
  });

  it('conta os da escala e os da guarnição adaptadas', () => {
    expect(registros('escala', 'alocacao')).toBe(5);
    expect(registros('modelo_guarnicao', 'alocacao')).toBe(2);
  });

  it('a lista de tabelas vem do catálogo do banco e traz pelo menos as da spec (seção 9)', () => {
    const tabelas = (cadastro: string) => new Set(l.reapontamentos.filter((r) => r.cadastro === cadastro).map((r) => r.tabela));
    // a spec põe o oficiais_mes entre as do serviço, mas a chave dele (escala_id) é para a escala: o catálogo do banco manda
    for (const t of ['alocacao', 'cota', 'escala_servico', 'permuta_item', 'remocao', 'turno']) expect(tabelas('servico').has(t), `servico: ${t}`).toBe(true);
    for (const t of ['alocacao', 'oficiais_mes', 'escala_estado', 'escala_remessa', 'documento_gerado', 'marca_de_blocos', 'funcao_padrao']) expect(tabelas('escala').has(t), `escala: ${t}`).toBe(true);
    expect(tabelas('modelo_guarnicao').has('alocacao')).toBe(true);
  });

  it('a adaptação mesma (a chave adapta_id) não conta como registro que muda', () => {
    expect(l.reapontamentos.some((r) => r.tabela === 'servico' || r.tabela === 'escala' || r.tabela === 'modelo_guarnicao')).toBe(false);
  });
});

describe('levantarEmLeitura: só lê', () => {
  it('a transação é de leitura: um insert dentro dela falha, e nada é gravado', async () => {
    const antes = (await banco.query<{ n: number }>('select count(*)::int as n from servico')).rows[0]!.n;
    await expect(emLeitura(banco, 'public', (tx) => tx.query("insert into servico (unidade_id, nome, tipo, cor) values ($1, 'Intruso', 'ordinario', '#000000')", [sb1]))).rejects.toThrow(/read-only/);
    await expect(emLeitura(banco, 'public', (tx) => tx.exec("update servico set nome = 'Outro'"))).rejects.toThrow(/read-only/);
    expect((await banco.query<{ n: number }>('select count(*)::int as n from servico')).rows[0]!.n).toBe(antes);
  });

  it('levantarEmLeitura abre essa transação: a leitura do levantamento não grava, e o esquema que não é nome de esquema é recusado', async () => {
    const antes = (await banco.query<{ n: number }>('select count(*)::int as n from auditoria')).rows[0]!.n;
    await levantarEmLeitura(banco);
    expect((await banco.query<{ n: number }>('select count(*)::int as n from auditoria')).rows[0]!.n).toBe(antes);
    await expect(levantarEmLeitura(banco, 'public; drop table servico')).rejects.toThrow(/esquema/i);
    // o esquema que não existe não cai no real sem aviso
    await expect(levantarEmLeitura(banco, 'laboratorio2')).rejects.toThrow(/não existe/);
  });

  it('levantarHeranca recebe uma Consulta qualquer (o banco inteiro serve) e devolve o mesmo levantamento', async () => {
    expect((await levantarHeranca(banco)).adaptacoes).toEqual(l.adaptacoes);
  });
});

describe('o espelho do Laboratório', () => {
  it('com o esquema pelo parâmetro, o levantamento lê o espelho e não o real', async () => {
    const dois = await bancoComEspelho();
    try {
      // 6.306: o espelho semeado aqui repete nomes na linha (o modelo antigo), e a regra do banco recusaria
      await desligarNomeUnicoNaLinha(dois, 'laboratorio');
      const unidade = (await dois.query<{ id: string }>('select id from laboratorio.unidade where mae_id is not null limit 1')).rows[0]!.id;
      await dois.query("insert into laboratorio.servico (unidade_id, nome, tipo, cor) values ($1, 'Espelho', 'diaria', '#2F8F5B'), ($1, 'espelho ', 'diaria', '#2F8F5B')", [unidade]);
      const doEspelho = await levantarEmLeitura(dois, 'laboratorio');
      expect(doEspelho.nomesRepetidos.find((n) => n.cadastro === 'servico' && n.nome.toLowerCase() === 'espelho')).toMatchObject({ quantos: 2 });
      const doReal = await levantarEmLeitura(dois);
      expect(doReal.nomesRepetidos.some((n) => n.nome.toLowerCase() === 'espelho')).toBe(false);
    } finally {
      await dois.fechar();
    }
  }, 120_000);
});

describe('o relatório', () => {
  const texto = () => relatorioDoLevantamento(l);

  it('diz a cópia do fixo com o que está preso a ela e avisa do horário diferente, com os dois horários', () => {
    expect(texto()).toContain('Cópia do serviço Saldo na 1ª SB: 0 cotas, 3 alocações');
    expect(texto()).toContain('Cópia do serviço Saldo na 2ª SB: 0 cotas, 0 alocações, 0 escalas**');
    expect(texto()).not.toContain('Cópia do serviço JES');
    expect(texto()).toContain('horário diferente (B: 19h às 7h aqui, 20h às 8h no CBMPE)');
  });

  it('diz o nome repetido por maiúsculas e espaço, e o que repete o de cima', () => {
    expect(texto()).toContain('Saldo aparece 3 vezes na linha da 2ª SB (2 nela e 1 em unidade acima)');
    expect(texto()).toContain('Praia aparece 2 vezes na 2ª SB');
  });

  it('cada adaptação tem uma linha com "Mantém / Funde" em branco, marcada desativada quando é o caso', () => {
    const linha = texto().split('\n').find((x) => x.includes('Bioma') && x.includes('desativado'))!;
    expect(linha).toBeDefined();
    expect(linha).toMatch(/\|\s*\|?\s*$/);
    expect(texto()).toContain('Mantém / Funde');
  });

  it('abre com o resumo e a data, e não tem nome de militar nem jargão do banco', () => {
    const t = texto();
    expect(t.split('\n').slice(0, 12).join('\n')).toMatch(/Levantamento/);
    expect(t).toContain(`Gerado em ${l.geradoEm.split('-').reverse().join('/')}`);
    expect(t).not.toContain('adapta_id');
    expect(t).not.toContain('LEVANTA');
    expect(t).not.toContain('100901-1');
  });

  it('o relatório diz de onde leu, cita a unidade com a preposição certa e não lista tabela sem registro nem unidade sem nada', () => {
    const t = texto();
    expect(t).toContain('o banco real');
    expect(t).toContain('Trava do serviço Bioma, no CBMPE, desde');
    expect(t).not.toContain('2º GB');
    const fusao = t.slice(t.indexOf('## O que cada fusão mudaria'));
    expect(fusao).not.toMatch(/: 0$/m);
    expect(fusao).toContain('alocações: 8');
  });

  it('toda tabela que o catálogo traz tem nome em português no relatório (nada de nome de tabela solto)', () => {
    expect(l.reapontamentos.filter((r) => !(r.tabela in TABELA)).map((r) => r.tabela)).toEqual([]);
  });

  it('o fixo que também é adaptação aparece marcado nas duas seções', () => {
    const fixoAdaptado: Levantamento = {
      ...l, adaptacoes: [{ id: 'x', tipo: 'servico', unidade: '2ª SB', nome: 'Saldo', original: 'Saldo', unidadeDoOriginal: '2º GB', desde: '2027-01-01', ate: null, uso: 1, ativo: true }],
      copiasDosFixos: [{ unidade: '2ª SB', servico: 'Saldo', id: 'x', ativo: true, cotas: 0, alocacoes: 1, escalas: 0, turnos: [] }], nomesRepetidos: [], travasDeItem: [], reapontamentos: [],
    };
    expect(relatorioDoLevantamento(fixoAdaptado)).toContain('é também uma adaptação');
    expect(relatorioDoLevantamento(fixoAdaptado)).toContain('Original | Vigência');
  });

  it('o levantamento sem nada devolve um relatório que diz que não há o que listar, sem seções vazias', () => {
    const vazio: Levantamento = { geradoEm: '2026-12-22', esquema: 'public', copiasDosFixos: [], adaptacoes: [], nomesRepetidos: [], travasDeItem: [], reapontamentos: [] };
    const t = relatorioDoLevantamento(vazio);
    expect(t).toContain('Nada a levantar');
    expect(t).not.toContain('## Cópias');
  });
});

describe('o script (argumentos e arquivo)', () => {
  it('os argumentos: --saida e --esquema, com o padrão levantamento-heranca.md e public; o que não existe é recusado', () => {
    expect(argumentosDoLevantamento([])).toEqual({ saida: SAIDA_PADRAO, esquema: 'public' });
    expect(SAIDA_PADRAO).toBe('levantamento-heranca.md');
    expect(argumentosDoLevantamento(['--saida', 'x/meu.md', '--esquema', 'laboratorio'])).toEqual({ saida: 'x/meu.md', esquema: 'laboratorio' });
    expect(() => argumentosDoLevantamento(['--saida'])).toThrow(/Falta o valor de --saida/);
    expect(() => argumentosDoLevantamento(['--apagar'])).toThrow(/desconhecido/);
  });

  it('grava o arquivo no caminho dado, com o relatório do banco de teste, e não altera o banco', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'levantamento-'));
    try {
      const caminho = join(pasta, 'saida.md');
      const antes = (await banco.query<{ n: number }>('select (select count(*) from servico)::int + (select count(*) from cota)::int + (select count(*) from alocacao)::int as n')).rows[0]!.n;
      const levantamento = await gravarLevantamento(banco, { saida: caminho, esquema: 'public' });
      const texto = readFileSync(caminho, 'utf8');
      expect(texto).toBe(relatorioDoLevantamento(levantamento));
      expect(texto).toContain('Cópia do serviço Saldo na 1ª SB');
      expect((await banco.query<{ n: number }>('select (select count(*) from servico)::int + (select count(*) from cota)::int + (select count(*) from alocacao)::int as n')).rows[0]!.n).toBe(antes);
    } finally {
      rmSync(pasta, { recursive: true, force: true });
    }
  });
});
