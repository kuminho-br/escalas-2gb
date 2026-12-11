import type { UnidadesNoMapa } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';

// 6.102.7, Tarefa 2: as unidades no mapa, para toda conta com sessão. Só entram as que têm posição; o grupamento é a unidade da pessoa, se ela tem unidades de baixo, ou a de cima.
// Dados fictícios (D7): a árvore da carga base (CBMPE > DGO > DInter/1 > 2º GB > 1ª SB, 2ª SB, DA, DivOp).
let api: ApiDeTeste;
const ids: Record<string, string> = {};
const noMapa = (unidade: string, quem: Quem = 'semPapel') => api.pedir(quem, 'GET', `/api/unidades/no-mapa?unidade=${unidade}`);
const ler = async (unidade: string, quem: Quem = 'semPapel') => (await (await noMapa(unidade, quem)).json()) as UnidadesNoMapa;
const posicionar = (sigla: string, latitude: number, longitude: number) => api.banco.query('update unidade set latitude = $2, longitude = $3 where id = $1', [ids[sigla], latitude, longitude]);

beforeAll(async () => {
  api = await montarApi();
  for (const r of (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from unidade')).rows) ids[r.sigla] = r.id;
});
afterAll(async () => {
  await api.fechar();
});

describe('as unidades no mapa (6.102.7)', () => {
  it('sem nenhuma unidade com posição (o banco de hoje), a lista vem vazia e nada quebra (Review Focus 1)', async () => {
    const r = await noMapa(api.ids.secao);
    expect(r.status).toBe(200);
    expect(((await r.json()) as UnidadesNoMapa).unidades).toEqual([]);
  });

  it('só entram as unidades com posição, com a sigla, o nome, a de cima, o endereço em linhas e a posição', async () => {
    await api.banco.query("update unidade set logradouro = 'Avenida Exemplo', numero = '100', bairro = 'Centro', cidade = 'Caruaru', uf = 'PE', cep = '55000000' where id = $1", [ids['1ª SB']]);
    await posicionar('1ª SB', -8.283271, -35.975614);
    await posicionar('2º GB', -8.28, -35.97);
    await posicionar('DInter/1', -8.0, -35.0);
    const { unidades } = await ler(api.ids.secao);
    expect(unidades.map((u) => u.sigla)).toEqual(['DInter/1', '2º GB', '1ª SB']);
    expect(unidades.find((u) => u.sigla === '1ª SB')).toEqual({
      id: ids['1ª SB'], sigla: '1ª SB', nome: '1ª Seção de Bombeiros', deCima: '2º GB', endereco: ['Avenida Exemplo, 100, Centro', 'Caruaru/PE, CEP 55000-000'], latitude: -8.283271, longitude: -35.975614,
    });
    expect(unidades.find((u) => u.sigla === '2º GB')!.endereco).toEqual([]);
  });

  it('o grupamento de quem está numa unidade sem as de baixo é a de cima, com todas as de baixo dela', async () => {
    const { grupamento } = await ler(api.ids.secao);
    expect(grupamento).toMatchObject({ id: ids['2º GB'], sigla: '2º GB' });
    // o 2º GB e todas as de baixo dele; nada de cima nem do lado
    expect(grupamento!.ids).toEqual(expect.arrayContaining([ids['2º GB'], ids['1ª SB'], ids['DA']].filter(Boolean)));
    for (const fora of ['CBMPE', 'DGO', 'DInter/1', 'DIM']) expect(grupamento!.ids).not.toContain(ids[fora]);
  });

  it('o grupamento de quem está numa unidade com as de baixo é a própria', async () => {
    const { grupamento } = await ler(api.ids.gb, 'gestorGb');
    expect(grupamento).toMatchObject({ id: ids['2º GB'], sigla: '2º GB' });
  });

  it('a unidade extinta não entra', async () => {
    // extinta desde o dia em que nasceu (o `ate` não pode vir antes do `desde`): já passou
    await api.banco.query('update unidade set ate = desde where id = $1', [ids['DInter/1']]);
    expect((await ler(api.ids.secao)).unidades.map((u) => u.sigla)).not.toContain('DInter/1');
    await api.banco.query('update unidade set ate = null where id = $1', [ids['DInter/1']]);
  });

  it('sem sessão: 401; unidade que não existe: 404', async () => {
    expect((await api.app.request(`/api/unidades/no-mapa?unidade=${api.ids.secao}`)).status).toBe(401);
    expect((await noMapa('00000000-0000-0000-0000-000000000000')).status).toBe(404);
  });
});
