import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { migrar, PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { bancoDeTesteAte, inserir } from './banco-teste.ts';

// 6.268.1, Task 1: o bloco "No ESE" por unidade (`guarnicao_ese` e `guarnicao_ese_funcao`): a cópia das marcas de hoje, os gatilhos, o check e a prova de que o código de antes segue
// funcionando com a migração aplicada (ela é aplicada ANTES do deploy). Árvore da carga base: CBMPE > 2º GB > 1ª SB. Dados fictícios.
let banco: Banco;
let gb: string;
let sb1: string;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0131_ese_por_unidade.sql'), 'utf8');
const id = async (q: string, p: unknown[] = []) => (await banco.query<{ id: string }>(q, p)).rows[0]!.id;
const item = (tipo: string, nome: string, pai?: string) =>
  id(`select i.id from ese_item i where i.tipo = $1 and i.nome = $2 ${pai ? 'and i.pai_id = $3' : ''} order by i.ordem limit 1`, pai ? [tipo, nome, pai] : [tipo, nome]);
const guarnicao = (unidade: string, nome: string, extra: Record<string, unknown> = {}) => inserir(banco, 'guarnicao', { unidade_id: unidade, nome, ...extra });
const funcao = (unidade: string, nome: string) => inserir(banco, 'funcao', { unidade_id: unidade, nome });
const limpar = async () => {
  await banco.query('delete from guarnicao_ese');
};
let incendio: string;
let salvamento: string;
let utIncendio: string;
let utSalvamento: string;
let motorista: string;
let chefeInc: string;
let socorristaSalv: string;

beforeAll(async () => {
  banco = await bancoDeTesteAte('0137'); // 9.1.1: o banco de antes da 0137: o arquivo da 0131 fala das tabelas `guarnicao*`, que a 0137 renomeou
  gb = await id("select id from unidade where sigla = '2º GB'");
  sb1 = await id("select id from unidade where sigla = '1ª SB' and mae_id = $1", [gb]);
  incendio = await item('grupo', 'INCÊNDIO');
  salvamento = await item('grupo', 'SALVAMENTO');
  utIncendio = await item('lancamento', 'UNIDADE TÁTICA DE INCÊNDIO', incendio);
  utSalvamento = await item('lancamento', 'UNIDADE TÁTICA DE SALVAMENTO', salvamento);
  motorista = await item('funcao', 'MOTORISTA', utIncendio);
  chefeInc = await item('funcao', 'CHEFE DE GRUPO', utIncendio);
  socorristaSalv = await item('funcao', 'SOCORRISTA', utSalvamento);
});
afterAll(async () => {
  await banco.fechar();
});

describe('a migração 0131: a cópia das marcas de hoje', () => {
  it('a guarnição com lançamento e duas funções marcadas vira um bloco normal da dona, com duas linhas simples', async () => {
    const g = await guarnicao(sb1, 'ABT cópia', { ese_lancamento_id: utIncendio });
    const fMot = await funcao(sb1, 'Motorista cópia');
    const fChe = await funcao(sb1, 'Chefe cópia');
    await banco.query('insert into guarnicao_funcao_ese (guarnicao_id, funcao_id, ese_funcao_id) values ($1, $2, $3), ($1, $4, $5)', [g, fMot, motorista, fChe, chefeInc]);
    await limpar();
    await banco.exec(sql());
    const blocos = (await banco.query<{ unidade_id: string; modo: string; lancamento_id: string }>('select unidade_id, modo, lancamento_id from guarnicao_ese where guarnicao_id = $1', [g])).rows;
    expect(blocos).toEqual([{ unidade_id: sb1, modo: 'normal', lancamento_id: utIncendio }]);
    const linhas = (await banco.query<{ funcao_id: string; acumuladas: string[]; ese_funcao_id: string }>(
      'select f.funcao_id, f.acumuladas, f.ese_funcao_id from guarnicao_ese_funcao f join guarnicao_ese b on b.id = f.guarnicao_ese_id where b.guarnicao_id = $1 order by f.ese_funcao_id', [g])).rows;
    expect(linhas).toHaveLength(2);
    expect(linhas.every((l) => l.acumuladas.length === 0)).toBe(true);
    expect(linhas.map((l) => l.ese_funcao_id).sort()).toEqual([motorista, chefeInc].sort());
  });

  it('a marca guardada de outro lançamento não é copiada, e a guarnição sem lançamento não vira bloco', async () => {
    const g = await guarnicao(sb1, 'ABT guardada', { ese_lancamento_id: utIncendio });
    const sem = await guarnicao(sb1, 'ACO sem lançamento');
    const fMot = await funcao(sb1, 'Motorista guardada');
    const fSoc = await funcao(sb1, 'Socorrista guardada');
    await banco.query('insert into guarnicao_funcao_ese (guarnicao_id, funcao_id, ese_funcao_id) values ($1, $2, $3), ($1, $4, $5)', [g, fMot, motorista, fSoc, chefeInc]);
    // o lançamento troca para o de salvamento: as duas linhas ficam guardadas, de outro lançamento
    await banco.query('update guarnicao set ese_lancamento_id = $2 where id = $1', [g, utSalvamento]);
    await banco.query('insert into guarnicao_funcao_ese (guarnicao_id, funcao_id, ese_funcao_id) values ($1, $2, $3)', [g, await funcao(sb1, 'Socorrista de salvamento'), socorristaSalv]);
    await limpar();
    await banco.exec(sql());
    const linhas = (await banco.query<{ ese_funcao_id: string }>('select f.ese_funcao_id from guarnicao_ese_funcao f join guarnicao_ese b on b.id = f.guarnicao_ese_id where b.guarnicao_id = $1', [g])).rows;
    expect(linhas.map((l) => l.ese_funcao_id)).toEqual([socorristaSalv]);
    expect((await banco.query('select 1 from guarnicao_ese where guarnicao_id = $1', [sem])).rows).toHaveLength(0);
  });

  it('rodar o arquivo de novo não duplica nada', async () => {
    const antes = (await banco.query<{ n: number }>('select (select count(*) from guarnicao_ese)::int + (select count(*) from guarnicao_ese_funcao)::int as n')).rows[0]!.n;
    expect(antes).toBeGreaterThan(0);
    await banco.exec(sql());
    await banco.exec(sql());
    const depois = (await banco.query<{ n: number }>('select (select count(*) from guarnicao_ese)::int + (select count(*) from guarnicao_ese_funcao)::int as n')).rows[0]!.n;
    expect(depois).toBe(antes);
  });
});

describe('a migração 0131: os gatilhos e o check', () => {
  it('o gatilho recusa um lançamento de outro tipo e uma função do ESE de outro lançamento', async () => {
    const g = await guarnicao(sb1, 'ABT gatilho');
    await expect(inserir(banco, 'guarnicao_ese', { guarnicao_id: g, unidade_id: sb1, modo: 'normal', lancamento_id: incendio })).rejects.toThrow(/não é do tipo certo/);
    const bloco = await inserir(banco, 'guarnicao_ese', { guarnicao_id: g, unidade_id: sb1, modo: 'normal', lancamento_id: utIncendio });
    const f = await funcao(sb1, 'Função gatilho');
    await expect(inserir(banco, 'guarnicao_ese_funcao', { guarnicao_ese_id: bloco, funcao_id: f, ese_funcao_id: socorristaSalv })).rejects.toThrow(/não pertence ao lançamento/);
    await expect(inserir(banco, 'guarnicao_ese_funcao', { guarnicao_ese_id: bloco, funcao_id: f, ese_funcao_id: utIncendio })).rejects.toThrow(/não é do tipo certo/);
    await inserir(banco, 'guarnicao_ese_funcao', { guarnicao_ese_id: bloco, funcao_id: f, ese_funcao_id: motorista });
  });

  it('o bloco sem lançamento (segue o de cima) aceita função do ESE, e o modo só pode ser normal ou acumulada', async () => {
    const g = await guarnicao(sb1, 'ABT sem lançamento');
    const bloco = await inserir(banco, 'guarnicao_ese', { guarnicao_id: g, unidade_id: sb1, modo: 'normal' });
    await inserir(banco, 'guarnicao_ese_funcao', { guarnicao_ese_id: bloco, funcao_id: await funcao(sb1, 'Função do bloco sem lançamento'), ese_funcao_id: motorista });
    await expect(inserir(banco, 'guarnicao_ese', { guarnicao_id: g, unidade_id: sb1, modo: 'outro' })).rejects.toThrow(/violates check constraint/);
    await expect(inserir(banco, 'guarnicao_ese', { guarnicao_id: g, unidade_id: sb1, modo: 'normal' })).rejects.toThrow(/duplicate key|unique/);
  });

  it('o check recusa acumuladas fora de ordem ou repetida, e a unicidade vale por combinação', async () => {
    const g = await guarnicao(sb1, 'ABT combinação');
    const bloco = await inserir(banco, 'guarnicao_ese', { guarnicao_id: g, unidade_id: sb1, modo: 'normal', lancamento_id: utIncendio });
    const principal = await funcao(sb1, 'Chefe combinação');
    const [a, b] = [await funcao(sb1, 'Acumulada A'), await funcao(sb1, 'Acumulada B')].sort();
    const grava = (acumuladas: string[]) => banco.query('insert into guarnicao_ese_funcao (guarnicao_ese_id, funcao_id, acumuladas, ese_funcao_id) values ($1, $2, $3::uuid[], $4)', [bloco, principal, acumuladas, motorista]);
    await expect(grava([b!, a!])).rejects.toThrow(/guarnicao_ese_funcao_acumuladas_em_ordem/);
    await expect(grava([a!, a!])).rejects.toThrow(/guarnicao_ese_funcao_acumuladas_em_ordem/);
    await grava([]);
    await grava([a!]);
    await grava([a!, b!]);
    await expect(grava([a!, b!])).rejects.toThrow(/duplicate key|unique/);
    await expect(grava([])).rejects.toThrow(/duplicate key|unique/);
  });
});

describe('a migração 0131 é só aditiva: o código de antes segue funcionando com ela aplicada', () => {
  it('as gravações do código de antes (as colunas e a tabela antigas) passam, e as tabelas novas não as atrapalham', async () => {
    const g = await guarnicao(sb1, 'ABT de antes');
    const f = await funcao(sb1, 'Função de antes');
    await banco.query('update guarnicao set ese_lancamento_id = $2 where id = $1', [g, utIncendio]);
    await banco.query('insert into guarnicao_funcao_ese (guarnicao_id, funcao_id, ese_funcao_id) values ($1, $2, $3)', [g, f, motorista]);
    // a leitura da exportação de antes (a junção pelas colunas antigas) continua dando o que sempre deu
    const lido = (await banco.query<{ lancamento: string; funcao_ese: string }>(
      `select lan.nome as lancamento, fu.nome as funcao_ese from guarnicao g
         join ese_item lan on lan.id = g.ese_lancamento_id
         left join guarnicao_funcao_ese gf on gf.guarnicao_id = g.id and gf.funcao_id = $2
         left join ese_item fu on fu.id = gf.ese_funcao_id and fu.pai_id = g.ese_lancamento_id
        where g.id = $1`, [g, f])).rows[0]!;
    expect(lido).toEqual({ lancamento: 'UNIDADE TÁTICA DE INCÊNDIO', funcao_ese: 'MOTORISTA' });
    await banco.query('update guarnicao set ese_lancamento_id = null where id = $1', [g]);
    await banco.query('delete from guarnicao_funcao_ese where guarnicao_id = $1', [g]);
  });

  it('desfazer uma adaptação com o código de antes (apaga as filhas e a guarnição) não esbarra nos blocos novos', async () => {
    const g = await guarnicao(sb1, 'ABT adaptada desfeita', { ese_lancamento_id: utIncendio });
    const bloco = await inserir(banco, 'guarnicao_ese', { guarnicao_id: g, unidade_id: sb1, modo: 'normal', lancamento_id: utIncendio });
    await inserir(banco, 'guarnicao_ese_funcao', { guarnicao_ese_id: bloco, funcao_id: await funcao(sb1, 'Função da adaptada'), ese_funcao_id: motorista });
    // os passos do `apagar` de adaptacao.ts, como eram antes desta entrega
    await banco.query('delete from guarnicao_funcao_ese where guarnicao_id = $1', [g]);
    await banco.query('delete from composicao where guarnicao_versao_id in (select id from guarnicao_versao where guarnicao_id = $1)', [g]);
    await banco.query('delete from guarnicao_versao where guarnicao_id = $1', [g]);
    await banco.query('delete from guarnicao where id = $1', [g]);
    expect((await banco.query('select 1 from guarnicao_ese where guarnicao_id = $1', [g])).rows).toHaveLength(0);
    expect((await banco.query('select 1 from guarnicao_ese_funcao where guarnicao_ese_id = $1', [bloco])).rows).toHaveLength(0);
  });
});

describe('a migração 0131 vale no esquema do Laboratório', () => {
  it('espelhoComOsBlocos: no esquema do Laboratório, o gatilho e o check valem e a cópia roda', async () => {
    // 9.1.1: o real e o espelho de antes da 0137 (o arquivo da 0131 fala das tabelas `guarnicao*`, que a 0137 renomeou)
    const b = await bancoPglite();
    const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
    for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < '0137')) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
    await migrar(b, pasta);
    try {
      await b.transacao(async (tx) => {
        await tx.exec('set local search_path to laboratorio, public');
        const sb = (await tx.query<{ id: string }>("select id from unidade where sigla = '1ª SB'")).rows[0]!.id;
        const lanc = (await tx.query<{ id: string }>("select id from ese_item where tipo = 'lancamento' and nome = 'UNIDADE TÁTICA DE INCÊNDIO' limit 1")).rows[0]!.id;
        const grupo = (await tx.query<{ id: string }>("select id from ese_item where tipo = 'grupo' and nome = 'INCÊNDIO' limit 1")).rows[0]!.id;
        const g = (await tx.query<{ id: string }>("insert into guarnicao (unidade_id, nome, ese_lancamento_id) values ($1, 'ABT do espelho', $2) returning id", [sb, lanc])).rows[0]!.id;
        await tx.exec(readFileSync(join(PASTA_MIGRACOES, '0131_ese_por_unidade.sql'), 'utf8'));
        expect((await tx.query('select 1 from guarnicao_ese where guarnicao_id = $1 and unidade_id = $2 and modo = $3', [g, sb, 'normal'])).rows).toHaveLength(1);
        await tx.exec('savepoint tipo');
        await expect(tx.query("insert into guarnicao_ese (guarnicao_id, unidade_id, modo, lancamento_id) values ($1, $2, 'acumulada', $3)", [g, sb, grupo])).rejects.toThrow(/não é do tipo certo/);
        await tx.exec('rollback to savepoint tipo');
        const bloco = (await tx.query<{ id: string }>("insert into guarnicao_ese (guarnicao_id, unidade_id, modo, lancamento_id) values ($1, $2, 'acumulada', $3) returning id", [g, sb, lanc])).rows[0]!.id;
        const f = (await tx.query<{ id: string }>("insert into funcao (unidade_id, nome) values ($1, 'Função do espelho 0131') returning id", [sb])).rows[0]!.id;
        const esef = (await tx.query<{ id: string }>("select id from ese_item where tipo = 'funcao' and pai_id = $1 limit 1", [lanc])).rows[0]!.id;
        await tx.exec('savepoint ordem');
        await expect(tx.query("insert into guarnicao_ese_funcao (guarnicao_ese_id, funcao_id, acumuladas, ese_funcao_id) values ($1, $2, array['ffffffff-ffff-4fff-8fff-ffffffffffff','00000000-0000-4000-8000-000000000001']::uuid[], $3)", [bloco, f, esef])).rejects.toThrow(/guarnicao_ese_funcao_acumuladas_em_ordem/);
        await tx.exec('rollback to savepoint ordem');
      });
    } finally {
      await b.fechar();
    }
  }, 120_000);
});
