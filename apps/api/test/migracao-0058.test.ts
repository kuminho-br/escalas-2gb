import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.81, Tarefa 2: a auditoria dos dias da cota guarda a unidade (o dia não tem `unidade_id`: a função acha pela `cota_id`). Dados fictícios (D7).
let api: ApiDeTeste;
let cotaId: string;

beforeAll(async () => {
  api = await montarApi();
  const servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'JES', tipo: 'pjes', cor: '#2F8F5B' });
  const r = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/cotas`, { mes: '2031-03', servicoId: servico, quantidade: 4, prioridade: 1 });
  expect(r.status).toBe(201);
  cotaId = ((await r.json()) as { id: string }).id;
});
afterAll(async () => {
  await api.fechar();
});

const auditoriaDe = async (tabela: string) =>
  (await api.banco.query<{ unidade_id: string | null; acao: string }>('select unidade_id, acao from auditoria where tabela = $1 order by id', [tabela])).rows;

describe('a migração 0058 (auditoria da cota_dia)', () => {
  it('a 0058 roda duas vezes no mesmo banco', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0058_auditoria_da_cota_dia.sql'), 'utf8');
    await api.banco.exec(sql);
    await api.banco.exec(sql);
  });

  it('gravar um dia da cota registra a auditoria com a unidade da cota', async () => {
    const r = await api.pedir('escalante', 'PUT', `/api/cotas/${cotaId}/dias`, { dias: [{ data: '2031-03-10', minimo: 2, maximo: null }] });
    expect(r.status).toBe(200);
    const linhas = await auditoriaDe('cota_dia');
    expect(linhas.length).toBeGreaterThan(0);
    expect(linhas.every((l) => l.unidade_id === api.ids.secao)).toBe(true);
    // trocar a lista (apagar e gravar) também leva a unidade
    expect((await api.pedir('escalante', 'PUT', `/api/cotas/${cotaId}/dias`, { dias: [] })).status).toBe(200);
    expect((await auditoriaDe('cota_dia')).filter((l) => l.acao === 'delete').every((l) => l.unidade_id === api.ids.secao)).toBe(true);
  });

  it('a auditoria das outras tabelas não muda: a cota e o serviço seguem com a unidade pelo unidade_id', async () => {
    for (const tabela of ['cota', 'servico']) {
      const linhas = await auditoriaDe(tabela);
      expect(linhas.length, tabela).toBeGreaterThan(0);
      expect(linhas.every((l) => l.unidade_id === api.ids.secao), tabela).toBe(true);
    }
  });
});
