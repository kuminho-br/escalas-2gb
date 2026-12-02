import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { SCHEMA_ESPELHO } from '../src/laboratorio/constantes.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { bancoComEspelho } from './apoio-api.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.98.3, Tarefa 1: a unidade nas tabelas do mês. Migra até a 0065, lança dados de duas unidades nas quatro tabelas, aplica a 0066 e confere que cada linha recebeu a dona da escala (e a contagem por
// unidade não mudou). Dados fictícios (D7). `escala_previa` não existe mais (a 0046 a fundiu em `escala_estado`): são quatro tabelas.
const TABELAS = ['alocacao', 'remocao', 'escala_estado', 'dia_vermelho'] as const;
async function migrarAte(banco: Banco, limite: string) {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta);
}
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0066_unidade_nas_tabelas_do_mes.sql'), 'utf8');

let banco: Banco;
let sb1: string;
let sb2: string;
let filha: string;
let escala1: string;
let escala2: string;
let servico1: string;
let turno1: string;
let militar: string;
let usuario: string;
let antes: Record<string, { sb1: number; sb2: number }>;
let auditoriaAntes: number;
const auditoriaDasTabelas = async () => (await banco.query<{ n: number }>("select count(*)::int as n from auditoria where tabela = any($1)", [[...TABELAS]])).rows[0]!.n;
const contar = async (tabela: string, unidade: string) => (await banco.query<{ n: number }>(`select count(*)::int as n from ${tabela} x join escala e on e.id = x.escala_id where e.unidade_id = $1`, [unidade])).rows[0]!.n;

beforeAll(async () => {
  banco = await bancoPglite();
  await migrarAte(banco, '0066');
  sb1 = (await banco.query<{ id: string }>("select id from unidade where sigla = '1ª SB'")).rows[0]!.id;
  sb2 = (await banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
  filha = await inserir(banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'FILHA66', nome: 'Filha da 1ª SB (teste)', mae_id: sb1, desde: '2026-01-01' });
  const sd = (await banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar = await inserir(banco, 'militar', { matricula: '100660-1', posto_grad_id: sd, nome_guerra: 'M66' });
  const outro = await inserir(banco, 'militar', { matricula: '100661-2', posto_grad_id: sd, nome_guerra: 'M66B' });
  usuario = await inserir(banco, 'usuario', { nome: 'Fulano M66', email: 'm66@exemplo.test', militar_id: militar });
  const escala = (unidade: string, nome: string) => inserir(banco, 'escala', { unidade_id: unidade, nome, titulo: nome, militares_doc: 'todos', dias_doc: 'todos' });
  escala1 = await escala(sb1, 'Ordinário 1');
  escala2 = await escala(sb2, 'Ordinário 2');
  servico1 = await inserir(banco, 'servico', { unidade_id: sb1, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  const servico2 = await inserir(banco, 'servico', { unidade_id: sb2, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  turno1 = await inserir(banco, 'turno', { servico_id: servico1, letra: 'A', inicio: '08:00', fim: '20:00' });
  const turno2 = await inserir(banco, 'turno', { servico_id: servico2, letra: 'A', inicio: '08:00', fim: '20:00' });
  await banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1), ($3, $4, 1)', [escala1, servico1, escala2, servico2]);
  // duas alocações na 1ª SB, uma na 2ª SB; uma remoção na 1ª SB e uma na 2ª SB
  for (const dia of ['2026-12-01', '2026-12-02']) await inserir(banco, 'alocacao', { militar_id: militar, escala_id: escala1, servico_id: servico1, turno_id: turno1, data: dia, origem: 'manual' });
  await inserir(banco, 'alocacao', { militar_id: outro, escala_id: escala2, servico_id: servico2, turno_id: turno2, data: '2026-12-01', origem: 'manual' });
  await inserir(banco, 'remocao', { militar_id: outro, escala_id: escala1, servico_id: servico1, turno_id: turno1, data: '2026-12-03' });
  await inserir(banco, 'remocao', { militar_id: militar, escala_id: escala2, servico_id: servico2, turno_id: turno2, data: '2026-12-03' });
  // o expediente do Adm fica sem escala (6.40): a unidade dele é a do serviço
  const exp = await inserir(banco, 'servico', { unidade_id: sb1, nome: 'Expediente', tipo: 'ordinario', cor: '#999999' });
  const turnoExp = await inserir(banco, 'turno', { servico_id: exp, letra: 'A', inicio: '08:00', fim: '16:00' });
  await inserir(banco, 'alocacao', { militar_id: outro, escala_id: null, servico_id: exp, turno_id: turnoExp, data: '2026-12-04', origem: 'pre_escala' });
  await inserir(banco, 'escala_estado', { escala_id: escala1, mes: '2026-12-01', estado: 'previa', mudou_por: usuario });
  await inserir(banco, 'escala_estado', { escala_id: escala2, mes: '2026-12-01', estado: 'publicada', mudou_por: usuario });
  await inserir(banco, 'dia_vermelho', { escala_id: escala1, dia: '2026-12-25' });
  await inserir(banco, 'dia_vermelho', { escala_id: escala2, dia: '2026-12-25' });
  await inserir(banco, 'dia_vermelho', { escala_id: escala2, dia: '2026-12-26' });
  antes = {};
  for (const t of TABELAS.filter((t) => t !== 'alocacao')) antes[t] = { sb1: await contar(t, sb1), sb2: await contar(t, sb2) };
  antes.alocacao = { sb1: await contar('alocacao', sb1), sb2: await contar('alocacao', sb2) };
  auditoriaAntes = await auditoriaDasTabelas();
  await migrarAte(banco, '9999');
});
afterAll(async () => {
  await banco.fechar();
});

const daUnidade = async (tabela: string, unidade: string) => (await banco.query<{ n: number }>(`select count(*)::int as n from ${tabela} where unidade_id = $1`, [unidade])).rows[0]!.n;

describe('a migração 0066 (unidade nas tabelas do mês)', () => {
  it('preenche a unidade com a dona da escala, nas quatro tabelas, e a contagem por unidade não muda', async () => {
    for (const t of TABELAS) {
      expect(await daUnidade(t, sb1), t).toBe(t === 'alocacao' ? antes[t]!.sb1 + 1 : antes[t]!.sb1); // a alocação do expediente (sem escala) ganhou a unidade do serviço
      expect(await daUnidade(t, sb2), t).toBe(antes[t]!.sb2);
      expect((await banco.query(`select 1 from ${t} where unidade_id is null`)).rows, t).toHaveLength(0);
    }
    // 4 + 2 + 2 + 3 = 11 linhas preenchidas no total (alocação: 2 + 1 + 1 do expediente; remoção: 1 + 1; estado: 1 + 1; dia vermelho: 1 + 2)
    const total = await Promise.all(TABELAS.map(async (t) => (await banco.query<{ n: number }>(`select count(*)::int as n from ${t}`)).rows[0]!.n));
    expect(total).toEqual([4, 2, 2, 3]);
  });

  it('preencher a coluna não acende a auditoria nem refaz a conferência das alocações: o histórico fica como estava', async () => {
    expect(await auditoriaDasTabelas()).toBe(auditoriaAntes);
  });

  it('o expediente sem escala recebe a unidade do serviço dele', async () => {
    const { rows } = await banco.query<{ unidade_id: string }>("select unidade_id from alocacao where escala_id is null");
    expect(rows).toEqual([{ unidade_id: sb1 }]);
  });

  it('rodar de novo não muda nada: a mesma contagem e nenhum erro', async () => {
    await banco.exec(sql());
    await banco.exec(sql());
    for (const t of TABELAS) expect(await daUnidade(t, sb2), t).toBe(antes[t]!.sb2);
    expect(sql()).not.toMatch(/public\./);
  });

  it('gravar sem a unidade preenche com a dona da escala', async () => {
    const id = await inserir(banco, 'alocacao', { militar_id: militar, escala_id: escala2, servico_id: (await banco.query<{ servico_id: string }>('select servico_id from escala_servico where escala_id = $1', [escala2])).rows[0]!.servico_id, turno_id: (await banco.query<{ id: string }>('select t.id from turno t join escala_servico es on es.servico_id = t.servico_id where es.escala_id = $1', [escala2])).rows[0]!.id, data: '2026-12-10', origem: 'manual' });
    expect((await banco.query<{ unidade_id: string }>('select unidade_id from alocacao where id = $1', [id])).rows[0]!.unidade_id).toBe(sb2);
    await inserir(banco, 'dia_vermelho', { escala_id: escala1, dia: '2026-12-31' });
    expect((await banco.query<{ unidade_id: string }>("select unidade_id from dia_vermelho where escala_id = $1 and dia = '2026-12-31'", [escala1])).rows[0]!.unidade_id).toBe(sb1);
  });

  it('a unidade de outro ramo é recusada, com a frase fixa', async () => {
    await expect(inserir(banco, 'dia_vermelho', { escala_id: escala1, unidade_id: sb2, dia: '2026-12-30' })).rejects.toThrow('A unidade precisa ser a dona da escala ou uma de baixo dela.');
    await expect(inserir(banco, 'escala_estado', { escala_id: escala1, unidade_id: sb2, mes: '2027-01-01', estado: 'previa' })).rejects.toThrow('A unidade precisa ser a dona da escala ou uma de baixo dela.');
  });

  it('a unidade de baixo da dona é aceita', async () => {
    await inserir(banco, 'dia_vermelho', { escala_id: escala1, unidade_id: filha, dia: '2026-12-29' });
    expect(await daUnidade('dia_vermelho', filha)).toBe(1);
  });

  it('o estado da escala aceita duas unidades no mesmo mês, e o dia vermelho também', async () => {
    await inserir(banco, 'escala_estado', { escala_id: escala1, unidade_id: filha, mes: '2026-12-01', estado: 'publicada' });
    const { rows } = await banco.query<{ estado: string }>("select estado from escala_estado where escala_id = $1 and mes = '2026-12-01' order by estado", [escala1]);
    expect(rows.map((r) => r.estado)).toEqual(['previa', 'publicada']);
    await inserir(banco, 'dia_vermelho', { escala_id: escala1, unidade_id: filha, dia: '2026-12-25' });
    // e a mesma unidade não repete o mesmo mês
    await expect(inserir(banco, 'escala_estado', { escala_id: escala1, unidade_id: sb1, mes: '2026-12-01', estado: 'publicada' })).rejects.toThrow();
  });

  it('a alocação do mesmo turno do mesmo militar continua única entre unidades', async () => {
    const serv = (await banco.query<{ servico_id: string }>('select servico_id from escala_servico where escala_id = $1', [escala1])).rows[0]!.servico_id;
    await expect(inserir(banco, 'alocacao', { militar_id: militar, escala_id: escala1, unidade_id: filha, servico_id: serv, turno_id: turno1, data: '2026-12-01', origem: 'manual' })).rejects.toThrow();
  });
});

describe('a migração 0066 no espelho do Laboratório', () => {
  it('as quatro tabelas do espelho ganham a coluna e o gatilho', async () => {
    const espelho = await bancoComEspelho();
    try {
      for (const t of TABELAS) {
        const { rows } = await espelho.query(`select 1 from information_schema.columns where table_schema = '${SCHEMA_ESPELHO}' and table_name = '${t}' and column_name = 'unidade_id'`);
        expect(rows, t).toHaveLength(1);
      }
      const gatilhos = await espelho.query(`select 1 from pg_trigger g join pg_class c on c.oid = g.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = '${SCHEMA_ESPELHO}' and g.tgname = 'unidade_do_mes'`);
      expect(gatilhos.rows).toHaveLength(4);
    } finally {
      await espelho.fechar();
    }
  });
});
