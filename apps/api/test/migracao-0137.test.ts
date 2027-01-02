import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { estruturaDoSchema, PASTA_MIGRACOES, SCHEMA_ESPELHO } from '../src/banco/migrar.ts';
import { bancoComEspelho } from './apoio-api.ts';
import { bancoDeTesteAte, inserir, ligarNomeUnicoNaLinha, desligarNomeUnicoNaLinha } from './banco-teste.ts';

// 9.1.1: o modelo de guarnição com o nome dele no banco (migração 0137, NÃO aditiva). O banco parte da 0136, recebe dados fictícios com os nomes de antes, aplica a 0137 e confere: nada ficou com o nome
// antigo (a não ser o que o inventário manda ficar), as linhas e as chaves são as mesmas, as funções e os gatilhos que guardavam o nome funcionam, a auditoria acha a unidade, o histórico foi renomeado e o
// espelho recebe o mesmo. Árvore da carga base: CBMPE > 2º GB > 1ª SB. Dados fictícios.
let banco: Banco;
let gb: string;
let sb1: string;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0137_modelo_guarnicao.sql'), 'utf8');
const id = async (q: string, p: unknown[] = []) => (await banco.query<{ id: string }>(q, p)).rows[0]!.id;
const item = (tipo: string, nome: string, pai?: string) =>
  id(`select i.id from ese_item i where i.tipo = $1 and i.nome = $2 ${pai ? 'and i.pai_id = $3' : ''} order by i.ordem limit 1`, pai ? [tipo, nome, pai] : [tipo, nome]);

// os nomes de antes e os de depois, por identificador inteiro (tabelas e colunas)
const NOMES: Record<string, string> = {
  guarnicao: 'modelo_guarnicao',
  guarnicao_versao: 'modelo_guarnicao_versao',
  escala_guarnicao: 'escala_modelo_guarnicao',
  guarnicao_ese: 'modelo_guarnicao_ese',
  guarnicao_ese_funcao: 'modelo_guarnicao_ese_funcao',
  guarnicao_funcao_ese: 'modelo_guarnicao_funcao_ese',
  guarnicao_id: 'modelo_id',
  guarnicao_versao_id: 'modelo_versao_id',
  guarnicao_ese_id: 'modelo_ese_id',
  guarnicao_original_id: 'modelo_original_id',
  guarnicao_depois_id: 'modelo_depois_id',
};
const TABELAS_DO_MODELO = ['guarnicao', 'guarnicao_versao', 'escala_guarnicao', 'guarnicao_ese', 'guarnicao_ese_funcao', 'guarnicao_funcao_ese'];
const comNomeNovo = (texto: string) => texto.replace(/\b[a-z_]+\b/g, (w) => NOMES[w] ?? w);

/** Tudo o que o catálogo diz de chaves e índices, sem o nome de cada restrição e de cada índice (os nomes mudam de propósito; o que elas fazem, não). */
const chaves = async (): Promise<string[]> => {
  const k = await banco.query<{ v: string }>(
    `select c.relname || ' ' || k.contype::text || ' ' || pg_get_constraintdef(k.oid) as v
       from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and k.contype in ('p', 'f', 'u', 'c')`,
  );
  const i = await banco.query<{ v: string }>(`select tablename || ' i ' || regexp_replace(indexdef, 'INDEX \\S+ ON public\\.', 'INDEX ON ') as v from pg_indexes where schemaname = 'public'`);
  return [...k.rows, ...i.rows].map((r) => r.v).sort();
};
const contagens = async (): Promise<Record<string, number>> => {
  const tabelas = (await banco.query<{ t: string }>("select tablename as t from pg_tables where schemaname = 'public' order by 1")).rows.map((r) => r.t);
  const saida: Record<string, number> = {};
  for (const t of tabelas) saida[t] = Number((await banco.query<{ n: string }>(`select count(*) as n from ${t}`)).rows[0]!.n);
  return saida;
};

let antes: { contagens: Record<string, number>; chaves: string[] };
let modelo: string;
let outroModelo: string;
let versao: string;
let funcaoMotorista: string;
let baixa: string;
let remocaoCom: string;
let remocaoSem: string;
let funcaoEseMotorista: string;
let funcaoEseOutra: string;
let lancamentoIncendio: string;
let lancamentoSalvamento: string;
let auditoriaDoModeloAntes: { id: string; depois: Record<string, unknown> };
let auditoriaDaRemocaoAntes: number;

beforeAll(async () => {
  banco = await bancoDeTesteAte('0137');
  gb = await id("select id from unidade where sigla = '2º GB'");
  sb1 = await id("select id from unidade where sigla = '1ª SB' and mae_id = $1", [gb]);
  const incendio = await item('grupo', 'INCÊNDIO');
  const salvamento = await item('grupo', 'SALVAMENTO');
  lancamentoIncendio = await item('lancamento', 'UNIDADE TÁTICA DE INCÊNDIO', incendio);
  lancamentoSalvamento = await item('lancamento', 'UNIDADE TÁTICA DE SALVAMENTO', salvamento);
  funcaoEseMotorista = await item('funcao', 'MOTORISTA', lancamentoIncendio);
  funcaoEseOutra = await item('funcao', 'SOCORRISTA', lancamentoSalvamento);

  // o modelo, a versão, a composição, o ESE, o bloco do ESE, a baixa (com os nomes de antes)
  modelo = await inserir(banco, 'guarnicao', { unidade_id: sb1, nome: 'ABT migração 0137', ese_lancamento_id: lancamentoIncendio });
  outroModelo = await inserir(banco, 'guarnicao', { unidade_id: sb1, nome: 'APH migração 0137' });
  versao = await inserir(banco, 'guarnicao_versao', { guarnicao_id: modelo, vigencia_desde: '2027-01-01' });
  funcaoMotorista = await inserir(banco, 'funcao', { unidade_id: sb1, nome: 'Motorista migração 0137' });
  await inserir(banco, 'composicao', { guarnicao_versao_id: versao, funcao_id: funcaoMotorista, minimo: 1 });
  await banco.query('insert into guarnicao_funcao_ese (guarnicao_id, funcao_id, ese_funcao_id) values ($1, $2, $3)', [modelo, funcaoMotorista, funcaoEseMotorista]);
  const bloco = await inserir(banco, 'guarnicao_ese', { guarnicao_id: modelo, unidade_id: sb1, modo: 'normal', lancamento_id: lancamentoIncendio });
  await banco.query('insert into guarnicao_ese_funcao (guarnicao_ese_id, funcao_id, ese_funcao_id) values ($1, $2, $3)', [bloco, funcaoMotorista, funcaoEseMotorista]);
  baixa = await inserir(banco, 'guarnicao_baixa', { guarnicao_id: outroModelo, motivo: 'Baixa de teste da 0137' });

  // as remoções: com a vaga e dois acúmulos guardados no jsonb (a chave guarnicaoId é a do MODELO), e uma sem acúmulo. Ligadas a linhas que não existem de propósito (só o jsonb e a coluna importam aqui):
  // o `session_replication_role = replica` desliga as chaves e os gatilhos desta sessão, e volta ao normal em seguida
  const fantasma = () => '00000000-0000-4000-8000-' + String(Math.floor(Math.random() * 1e12)).padStart(12, '0');
  await banco.exec('set session_replication_role = replica');
  const acumulos = JSON.stringify([{ guarnicaoId: outroModelo, funcaoId: funcaoMotorista, extra: 'fica' }, { guarnicaoId: modelo, funcaoId: funcaoMotorista }]);
  remocaoCom = await id(
    `insert into remocao (militar_id, escala_id, unidade_id, servico_id, turno_id, data, guarnicao_id, funcao_id, acumulos) values ($1, $2, $3, $4, $5, '2027-01-12', $6, $7, $8::jsonb) returning id`,
    [fantasma(), fantasma(), sb1, fantasma(), fantasma(), modelo, funcaoMotorista, acumulos],
  );
  remocaoSem = await id(`insert into remocao (militar_id, escala_id, unidade_id, servico_id, turno_id, data, guarnicao_id) values ($1, $2, $3, $4, $5, '2027-01-13', $6) returning id`, [fantasma(), fantasma(), sb1, fantasma(), fantasma(), modelo]);
  await banco.exec('set session_replication_role = origin');

  // um registro da auditoria com o nome de antes, para ver o histórico renomeado
  auditoriaDoModeloAntes = (await banco.query<{ id: string; depois: Record<string, unknown> }>("select id::text as id, depois from auditoria where tabela = 'guarnicao' and registro_id = $1 and acao = 'insert'", [modelo])).rows[0]!;
  auditoriaDaRemocaoAntes = Number((await banco.query<{ n: string }>("select count(*) as n from auditoria where tabela = 'remocao'")).rows[0]!.n);
  antes = { contagens: await contagens(), chaves: await chaves() };
  await banco.exec(sql());
}, 120000);
afterAll(async () => {
  await banco.fechar();
});

describe('a migração 0137: nada com o nome antigo', () => {
  it('as tabelas, as colunas, as restrições, os índices, os gatilhos e as funções só têm o nome antigo onde o inventário manda ficar', async () => {
    const velho = "(?<!modelo_)guarnicao";
    const lista = async (q: string) => (await banco.query<{ v: string }>(q)).rows.map((r) => r.v);
    expect(await lista(`select c.relname as v from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'i', 'S', 'v') and c.relname ~* '${velho}' order by 1`)).toEqual([
      'guarnicao_baixa',
      'guarnicao_baixa_aberta',
      'guarnicao_baixa_pkey',
    ]);
    expect(await lista(`select table_name || '.' || column_name as v from information_schema.columns where table_schema = 'public' and column_name ~* '${velho}' order by 1`)).toEqual(['funcao.chefe_da_guarnicao']);
    // as restrições "não nulo" só ganharam nome no Postgres 18; as outras, em qualquer versão
    expect(await lista(`select k.conname as v from pg_constraint k join pg_namespace n on n.oid = k.connamespace where n.nspname = 'public' and k.contype <> 'n' and k.conname ~* '${velho}' and k.conname !~ '^guarnicao_baixa' order by 1`)).toEqual([]);
    expect(await lista(`select k.conname as v from pg_constraint k join pg_namespace n on n.oid = k.connamespace where n.nspname = 'public' and k.contype = 'n' and k.conname ~* '${velho}' and k.conname !~ '^guarnicao_baixa' order by 1`)).toEqual(['funcao_chefe_da_guarnicao_not_null']);
    expect(await lista(`select t.tgname as v from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and not t.tgisinternal and t.tgname ~* '${velho}'`)).toEqual([]);
    expect(await lista(`select p.proname as v from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname ~* '${velho}' or p.prosrc ~* '${velho}') and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`)).toEqual([]);
  });

  it('as colunas que apontam para o modelo têm o nome novo, e a baixa mantém a tabela', async () => {
    const colunas = (await banco.query<{ v: string }>("select table_name || '.' || column_name as v from information_schema.columns where table_schema = 'public' and column_name ~ '^modelo_' order by 1")).rows.map((r) => r.v);
    for (const c of [
      'alocacao.modelo_id', 'alocacao_acumulo.modelo_id', 'alocacao_acumulo_retirado.modelo_id', 'composicao.modelo_versao_id', 'escala_modelo_guarnicao.modelo_id', 'funcao_padrao.modelo_id', 'funcao_padrao_acumulo.modelo_id',
      'guarnicao_baixa.modelo_id', 'meta_dia_item.modelo_id', 'meta_padrao_item.modelo_id', 'modelo_guarnicao_ese.modelo_id', 'modelo_guarnicao_ese_funcao.modelo_ese_id', 'modelo_guarnicao_funcao_ese.modelo_id',
      'modelo_guarnicao_versao.modelo_id', 'ocorrencia_empenho.modelo_id', 'ordem_escala_item.modelo_id', 'permuta_item.modelo_depois_id', 'permuta_item.modelo_original_id', 'remocao.modelo_id',
    ]) expect(colunas).toContain(c);
    expect((await banco.query('select 1 from guarnicao_baixa where modelo_id = $1', [outroModelo])).rows).toHaveLength(1);
  });
});

describe('a migração 0137: as linhas e as chaves ficam', () => {
  it('toda tabela tem as mesmas linhas de antes (as renomeadas, com o nome novo)', async () => {
    const depois = await contagens();
    const esperado = Object.fromEntries(Object.entries(antes.contagens).map(([t, n]) => [NOMES[t] ?? t, n]));
    expect(depois).toEqual(esperado);
    expect(antes.contagens.guarnicao).toBeGreaterThanOrEqual(2);
    expect(depois.modelo_guarnicao).toBe(antes.contagens.guarnicao);
    expect(TABELAS_DO_MODELO.every((t) => !(t in depois))).toBe(true);
  });

  it('as chaves primárias, estrangeiras, únicas, as checagens e os índices são os mesmos, só com os nomes novos', async () => {
    const depois = await chaves();
    expect(depois).toEqual(antes.chaves.map(comNomeNovo).sort());
  });

  it('as linhas seguem ligadas pelas chaves novas', async () => {
    expect((await banco.query('select 1 from modelo_guarnicao_versao v join modelo_guarnicao m on m.id = v.modelo_id where v.id = $1 and m.id = $2', [versao, modelo])).rows).toHaveLength(1);
    expect((await banco.query('select 1 from composicao c join modelo_guarnicao_versao v on v.id = c.modelo_versao_id where v.id = $1', [versao])).rows).toHaveLength(1);
    expect((await banco.query('select 1 from modelo_guarnicao_ese_funcao f join modelo_guarnicao_ese b on b.id = f.modelo_ese_id where b.modelo_id = $1', [modelo])).rows).toHaveLength(1);
    expect((await banco.query('select 1 from modelo_guarnicao_funcao_ese where modelo_id = $1', [modelo])).rows).toHaveLength(1);
    expect((await banco.query('select 1 from remocao where id = $1 and modelo_id = $2', [remocaoCom, modelo])).rows).toHaveLength(1);
  });
});

describe('a migração 0137: as funções e os gatilhos que guardavam o nome seguem funcionando', () => {
  it('o nome único na linha recusa o nome repetido num modelo (o gatilho passa o nome novo da tabela)', async () => {
    await ligarNomeUnicoNaLinha(banco);
    try {
      await expect(inserir(banco, 'modelo_guarnicao', { unidade_id: sb1, nome: 'abt MIGRAÇÃO 0137' })).rejects.toThrow(/Já existe "ABT migração 0137" em .*, na mesma linha da árvore/);
      // na unidade de cima, na mesma linha: também
      await expect(inserir(banco, 'modelo_guarnicao', { unidade_id: gb, nome: 'ABT migração 0137' })).rejects.toThrow(/mesma linha da árvore/);
      const livre = await inserir(banco, 'modelo_guarnicao', { unidade_id: sb1, nome: 'ACO migração 0137' });
      await banco.query('delete from modelo_guarnicao where id = $1', [livre]);
    } finally {
      await desligarNomeUnicoNaLinha(banco);
    }
  });

  it('o gatilho do lançamento do ESE no modelo dispara (recusa um item que não é lançamento)', async () => {
    await expect(banco.query('update modelo_guarnicao set ese_lancamento_id = $2 where id = $1', [modelo, funcaoEseMotorista])).rejects.toThrow('O item do ESE não é do tipo certo para este campo.');
    await banco.query('update modelo_guarnicao set ese_lancamento_id = $2 where id = $1', [modelo, lancamentoIncendio]);
  });

  it('o bloco do ESE do modelo: o lançamento tem de ser lançamento, e a função tem de ser filha do lançamento do bloco', async () => {
    await expect(banco.query('insert into modelo_guarnicao_ese (modelo_id, unidade_id, modo, lancamento_id) values ($1, $2, $3, $4)', [outroModelo, sb1, 'normal', funcaoEseMotorista])).rejects.toThrow('O item do ESE não é do tipo certo para este campo.');
    const bloco = await id('select id from modelo_guarnicao_ese where modelo_id = $1', [modelo]);
    await expect(banco.query('insert into modelo_guarnicao_ese_funcao (modelo_ese_id, funcao_id, ese_funcao_id) values ($1, $2, $3)', [bloco, funcaoMotorista, funcaoEseOutra])).rejects.toThrow('Esta função do ESE não pertence ao lançamento da guarnição.');
  });

  it('a marca de função do ESE do modelo: a função tem de ser do lançamento do modelo', async () => {
    const outra = await inserir(banco, 'funcao', { unidade_id: sb1, nome: 'Socorrista migração 0137' });
    await expect(banco.query('insert into modelo_guarnicao_funcao_ese (modelo_id, funcao_id, ese_funcao_id) values ($1, $2, $3)', [modelo, outra, funcaoEseOutra])).rejects.toThrow('Esta função do ESE não pertence ao lançamento da guarnição.');
    await expect(banco.query('insert into modelo_guarnicao_funcao_ese (modelo_id, funcao_id, ese_funcao_id) values ($1, $2, $3)', [modelo, outra, lancamentoSalvamento])).rejects.toThrow('O item do ESE não é do tipo certo para este campo.');
  });

  it('o modelo que vale no mês (modelo_em_vigor), o mês com dados e a cópia com dados leem as tabelas novas', async () => {
    expect(await id("select modelo_em_vigor($1, $2, '2027-01-01'::date) as id", [modelo, sb1])).toBe(modelo);
    const q = async (f: string) => (await banco.query<{ v: boolean }>(f, [modelo, sb1])).rows[0]!.v;
    expect(await q("select mes_com_dados('guarnicoes', $1, $2, '2027-01-01'::date, false) as v")).toBe(true); // a remoção de 12/01 é deste modelo
    expect(await q("select mes_com_dados('guarnicoes', $1, $2, '2027-02-01'::date, false) as v")).toBe(false);
    expect(await q("select copia_com_dados('guarnicoes', $1, $2, '2027-01-01'::date) as v")).toBe(false);
  });
});

describe('a migração 0137: a auditoria', () => {
  it('uma mudança no modelo grava a tabela com o nome novo e a UNIDADE do modelo', async () => {
    const m = await inserir(banco, 'modelo_guarnicao', { unidade_id: sb1, nome: 'Auditoria modelo 0137' });
    await banco.query("update modelo_guarnicao set nome = 'Auditoria modelo 0137 (2)' where id = $1", [m]);
    const linhas = (await banco.query<{ tabela: string; unidade_id: string | null; acao: string }>('select tabela, unidade_id, acao from auditoria where registro_id = $1 order by id', [m])).rows;
    expect(linhas).toEqual([
      { tabela: 'modelo_guarnicao', unidade_id: sb1, acao: 'insert' },
      { tabela: 'modelo_guarnicao', unidade_id: sb1, acao: 'update' },
    ]);
  });

  it('a unidade vem pelo modelo (modelo_id) e pela versão do modelo (modelo_versao_id): versão, composição, marca de função e baixa', async () => {
    const m = await inserir(banco, 'modelo_guarnicao', { unidade_id: sb1, nome: 'Auditoria unidade 0137' });
    const v = await inserir(banco, 'modelo_guarnicao_versao', { modelo_id: m, vigencia_desde: '2027-02-01' });
    const c = await inserir(banco, 'composicao', { modelo_versao_id: v, funcao_id: funcaoMotorista, minimo: 1 });
    const b = await inserir(banco, 'guarnicao_baixa', { modelo_id: m, motivo: 'Auditoria da baixa 0137' });
    const unidadeDe = async (tabela: string, registro: string) => (await banco.query<{ unidade_id: string | null }>('select unidade_id from auditoria where tabela = $1 and registro_id = $2 and acao = $3', [tabela, registro, 'insert'])).rows[0]?.unidade_id;
    expect(await unidadeDe('modelo_guarnicao_versao', v)).toBe(sb1);
    expect(await unidadeDe('composicao', c)).toBe(sb1);
    expect(await unidadeDe('guarnicao_baixa', b)).toBe(sb1);
  });

  it('o histórico de antes ganha o nome novo da tabela, com o `depois` como estava (guarnicao_id é o modelo); a baixa fica como era; nada com o nome antigo', async () => {
    const velhas = (await banco.query<{ tabela: string }>("select distinct tabela from auditoria where tabela in ('guarnicao', 'guarnicao_versao', 'escala_guarnicao', 'guarnicao_ese', 'guarnicao_ese_funcao', 'guarnicao_funcao_ese')")).rows;
    expect(velhas).toEqual([]);
    const nova = (await banco.query<{ tabela: string; depois: Record<string, unknown> }>('select tabela, depois from auditoria where id = $1', [auditoriaDoModeloAntes.id])).rows[0]!;
    expect(nova.tabela).toBe('modelo_guarnicao');
    expect(nova.depois).toEqual(auditoriaDoModeloAntes.depois);
    expect(Number((await banco.query<{ n: string }>("select count(*) as n from auditoria where tabela = 'guarnicao_baixa' and registro_id = $1", [baixa])).rows[0]!.n)).toBe(1);
  });

  it('a auditoria continua só de acréscimo: o gatilho foi religado', async () => {
    await expect(banco.query("update auditoria set tabela = 'x' where id = $1", [auditoriaDoModeloAntes.id])).rejects.toThrow('A auditoria é só de acréscimo');
    expect((await banco.query<{ tgenabled: string }>("select tgenabled from pg_trigger where tgname = 'auditoria_sem_alteracao'")).rows[0]!.tgenabled).toBe('O');
  });
});

describe('a migração 0137: remocao.acumulos', () => {
  it('a chave guarnicaoId (o id do modelo) vira modeloId em todos os elementos, na mesma ordem e com o resto como estava', async () => {
    const r = (await banco.query<{ acumulos: unknown[] }>('select acumulos from remocao where id = $1', [remocaoCom])).rows[0]!;
    expect(r.acumulos).toEqual([
      { modeloId: outroModelo, funcaoId: funcaoMotorista, extra: 'fica' },
      { modeloId: modelo, funcaoId: funcaoMotorista },
    ]);
  });

  it('a remoção sem acúmulo segue com a lista vazia, e a troca não gravou nada na auditoria da remoção', async () => {
    expect((await banco.query<{ acumulos: unknown[] }>('select acumulos from remocao where id = $1', [remocaoSem])).rows[0]!.acumulos).toEqual([]);
    expect(Number((await banco.query<{ n: string }>("select count(*) as n from auditoria where tabela = 'remocao'")).rows[0]!.n)).toBe(auditoriaDaRemocaoAntes);
    expect((await banco.query<{ tgenabled: string }>("select t.tgenabled from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relname = 'remocao' and t.tgname = 'auditoria_registro'")).rows[0]!.tgenabled).toBe('O');
  });
});

describe('a migração 0137: o espelho do Laboratório recebe a mesma troca', () => {
  it('o espelho tem as tabelas, as colunas e as funções novas, nada com o nome antigo, e a estrutura dele é a do real', async () => {
    const b = await bancoComEspelho();
    try {
      const tabelas = (await b.query<{ t: string }>('select tablename as t from pg_tables where schemaname = $1 order by 1', [SCHEMA_ESPELHO])).rows.map((r) => r.t);
      expect(tabelas).toContain('modelo_guarnicao');
      expect(tabelas).toContain('guarnicao_baixa');
      // a 0138 (9.1.2) recriou `guarnicao` com outro sentido (a guarnição, e não o modelo): as outras cinco seguem sem o nome antigo
      for (const t of TABELAS_DO_MODELO.filter((x) => x !== 'guarnicao')) expect(tabelas).not.toContain(t);
      const funcoes = (await b.query<{ f: string }>('select p.proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = $1 and p.proname in ($2, $3)', [SCHEMA_ESPELHO, 'modelo_em_vigor', 'guarnicao_em_vigor'])).rows.map((r) => r.f);
      expect(funcoes).toEqual(['modelo_em_vigor']);
      expect(await estruturaDoSchema(b, SCHEMA_ESPELHO)).toEqual(await estruturaDoSchema(b, 'public'));
    } finally {
      await b.fechar();
    }
  }, 180000);
});
