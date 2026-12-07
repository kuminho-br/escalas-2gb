import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { caminhoMinimoDas } from '../src/cadastros/caminho-minimo.ts';
import { rotuloDaLotacao } from '../src/cadastros/rotulo-da-lotacao.ts';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.124, Task 2: o caminho mínimo da unidade, a posição como a planilha e a tela a escrevem. Dados fictícios (D7).
let api: ApiDeTeste;
const hoje = hojeRecife();
const u: Record<string, string> = {};
const caminho = async (id: string) => (await caminhoMinimoDas(api.banco, [id], hoje)).get(id);

beforeAll(async () => {
  api = await montarApi();
  const nova = async (chave: string, tipo: string, sigla: string, mae: string) => {
    u[chave] = await inserir(api.banco, 'unidade', { tipo, sigla, nome: `${sigla} de teste`, mae_id: mae, desde: '2020-01-01' });
  };
  // o caminho interno 2º GB > DivOp > 1ª SB (a "1ª SB" do cadastro de teste), mais uma divisão com seções administrativas, e um 3º GB irmão do 2º GB
  await nova('divop', 'divisao', 'DivOpX', api.ids.gb);
  await nova('sb9', 'secao', '9ª SB', u.divop!);
  await nova('dx', 'divisao', 'DX', api.ids.gb);
  await nova('spz', 'secao_administrativa', 'SPZ', u.dx!);
  await nova('spq', 'secao_administrativa', 'SPQ', u.dx!);
  const mae = (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [api.ids.gb])).rows[0]!.mae_id;
  await nova('gb3', 'grupamento', '3º GB', mae);
  await nova('dz', 'divisao', 'DZ', u.gb3!);
  await nova('spq3', 'secao_administrativa', 'SPQ', u.dz!);
}, 120000);
afterAll(async () => {
  await api.fechar();
});

describe('o caminho mínimo (6.124)', () => {
  it('o exemplo do envio: a seção debaixo da divisão sai "1ª SB / 2º GB", e a divisão não aparece', async () => {
    expect(await caminho(api.ids.secao)).toBe('1ª SB / 2º GB');
    expect(await caminho(u.sb9!)).toBe('9ª SB / 2º GB');
  });

  it('inclui sempre a própria unidade: a seção administrativa, a divisão, o grupamento e a raiz saem pela sigla', async () => {
    expect(await caminho(u.spz!)).toBe('SPZ');
    expect(await caminho(u.dx!)).toBe('DX');
    expect(await caminho(api.ids.gb)).toBe('2º GB');
    expect(await caminho(api.ids.raiz)).toBe('CBMPE');
  });

  it('Review Focus 2: duas unidades com a mesma sigla em grupamentos diferentes crescem para cima, e não se confundem', async () => {
    const c = await caminhoMinimoDas(api.banco, [u.spq!, u.spq3!], hoje);
    expect(c.get(u.spq!)).toBe('SPQ / 2º GB');
    expect(c.get(u.spq3!)).toBe('SPQ / 3º GB');
  });

  it('é o rótulo da lotação, sem regra copiada: o mesmo texto para qualquer unidade', async () => {
    const todas = (await api.banco.query<{ id: string }>('select id from unidade where ate is null')).rows.map((x) => x.id);
    const minimo = await caminhoMinimoDas(api.banco, todas, hoje);
    const rotulo = await rotuloDaLotacao(api.banco, todas, hoje);
    expect([...minimo]).toEqual([...rotulo]);
  });

  it('cada unidade em vigor tem um caminho mínimo só dela (a planilha aponta uma unidade e não outra)', async () => {
    const todas = (await api.banco.query<{ id: string }>('select id from unidade where ate is null')).rows.map((x) => x.id);
    const minimo = await caminhoMinimoDas(api.banco, todas, hoje);
    expect(minimo.size).toBe(todas.length);
    const textos = [...minimo.values()].map((t) => t.toLowerCase());
    expect(new Set(textos).size).toBe(textos.length);
  });

  it('a unidade que não existe fica fora, e a lista vazia não erra', async () => {
    expect((await caminhoMinimoDas(api.banco, [], hoje)).size).toBe(0);
    expect((await caminhoMinimoDas(api.banco, [null], hoje)).size).toBe(0);
    expect((await caminhoMinimoDas(api.banco, ['00000000-0000-0000-0000-000000000000'], hoje)).size).toBe(0);
  });
});
