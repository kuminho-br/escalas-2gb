import type { TipoDeUnidadeComUso } from 'contratos';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.92, Tarefa 1: as duas marcas do tipo de unidade ("Aparece na lotação" e "Mostra a unidade de cima") e o tipo "Seção administrativa". Dados fictícios (D7).
let api: ApiDeTeste;
beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

const tipos = async () => (await (await api.pedir('semPapel', 'GET', '/api/tipos-de-unidade')).json()) as TipoDeUnidadeComUso[];
const alterar = (id: string, corpo: unknown, quem: 'admin' | 'gestorGb' | 'escalante' = 'admin') => api.pedir(quem, 'PATCH', `/api/tipos-de-unidade/${id}`, corpo);

describe('a migração 0060 (as marcas do tipo de unidade)', () => {
  it('a 0060 roda duas vezes no mesmo banco, sem duplicar o tipo novo', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0060_marcas_do_tipo_de_unidade.sql'), 'utf8');
    await api.banco.exec(sql);
    await api.banco.exec(sql);
    expect(sql).not.toMatch(/public\./);
    expect((await tipos()).filter((t) => t.codigo === 'secao_administrativa')).toHaveLength(1);
  });

  it('Divisão não aparece na lotação; Seção de Bombeiros mostra a de cima; existe o tipo Seção administrativa', async () => {
    const todos = await tipos();
    const por = (codigo: string) => todos.find((t) => t.codigo === codigo)!;
    expect(por('divisao')).toMatchObject({ apareceNaLotacao: false, mostraUnidadeDeCima: false });
    expect(por('secao')).toMatchObject({ nome: 'Seção de Bombeiros', apareceNaLotacao: true, mostraUnidadeDeCima: true });
    expect(por('secao_administrativa')).toMatchObject({ nome: 'Seção administrativa', apareceNaLotacao: true, mostraUnidadeDeCima: false, ordem: por('secao').ordem });
    // os outros tipos ficam com o padrão: aparecem, e não mostram a de cima
    for (const c of ['corporacao', 'diretoria_geral', 'diretoria_integrada', 'grupamento']) expect(por(c), c).toMatchObject({ apareceNaLotacao: true, mostraUnidadeDeCima: false });
  });

  it('a migração não muda o tipo de nenhuma unidade (as seções administrativas o usuário cadastra)', async () => {
    const { rows } = await api.banco.query<{ tipo: string; n: number }>('select tipo, count(*)::int as n from unidade group by tipo');
    expect(rows.find((r) => r.tipo === 'secao_administrativa')).toBeUndefined();
    expect(rows.find((r) => r.tipo === 'secao')!.n).toBeGreaterThan(0);
  });

  it('o administrador muda as marcas de um tipo; o gestor e o escalante recebem 403', async () => {
    const divisao = (await tipos()).find((t) => t.codigo === 'divisao')!;
    expect((await alterar(divisao.id, { apareceNaLotacao: true }, 'gestorGb')).status).toBe(403);
    expect((await alterar(divisao.id, { mostraUnidadeDeCima: true }, 'escalante')).status).toBe(403);
    expect((await tipos()).find((t) => t.codigo === 'divisao')).toMatchObject({ apareceNaLotacao: false, mostraUnidadeDeCima: false });
    const r = await alterar(divisao.id, { apareceNaLotacao: true, mostraUnidadeDeCima: true });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ apareceNaLotacao: true, mostraUnidadeDeCima: true });
    // só uma marca por vez também vale, e o resto do tipo não muda
    const so = await alterar(divisao.id, { apareceNaLotacao: false });
    expect(await so.json()).toMatchObject({ nome: 'Divisão', apareceNaLotacao: false, mostraUnidadeDeCima: true });
    await alterar(divisao.id, { mostraUnidadeDeCima: false });
    // marca que não é sim ou não é 400
    expect((await alterar(divisao.id, { apareceNaLotacao: 'talvez' })).status).toBe(400);
  });

  it('o tipo novo nasce com o padrão (aparece, não mostra a de cima), e as marcas podem vir na criação', async () => {
    const padrao = await api.pedir('admin', 'POST', '/api/tipos-de-unidade', { nome: 'Pelotão de Teste' });
    expect(await padrao.json()).toMatchObject({ apareceNaLotacao: true, mostraUnidadeDeCima: false });
    const marcado = await api.pedir('admin', 'POST', '/api/tipos-de-unidade', { nome: 'Núcleo de Teste', apareceNaLotacao: false, mostraUnidadeDeCima: true });
    expect(await marcado.json()).toMatchObject({ apareceNaLotacao: false, mostraUnidadeDeCima: true });
  });

  it('a mudança das marcas entra na auditoria', async () => {
    const divisao = (await tipos()).find((t) => t.codigo === 'divisao')!;
    const { rows } = await api.banco.query<{ usuario_id: string | null }>(
      "select usuario_id from auditoria where tabela = 'tipo_unidade' and registro_id = $1 and acao = 'update' and usuario_id is not null order by id desc limit 1",
      [divisao.id],
    );
    // a mudança feita pela rota (PATCH do administrador, nos testes acima) grava quem a fez
    expect(rows).toHaveLength(1);
    expect(rows[0]!.usuario_id).toBe(api.usuarios.admin);
  });
});
