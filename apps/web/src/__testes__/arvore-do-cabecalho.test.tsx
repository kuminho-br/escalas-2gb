import type { UnidadeDaConsulta, UnidadeDeTrabalho } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { montarArvore, ramoDe } from '@/lib/arvore-de-unidades';
import { guardarUnidade, guardarUnidadeDeConsulta, lerUnidadeGuardada } from '@/lib/unidade-de-trabalho';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.80, Task 2: o botão da árvore no cabeçalho mostra só a unidade de trabalho e as de baixo (sem a raiz). Hierarquia fictícia: CBMPE / DGO / DInter/1 / 2º GB / 1ª SB e 2ª SB.
const U = (id: string, sigla: string, mae: string | null, tipo: string, caminho: string[]): UnidadeDeTrabalho => ({ id, sigla, nivel: caminho.length - 1, tipo, caminho, maeId: mae });
const CAM = ['CBMPE', 'DGO', 'DInter/1'];
const GB = U('u-gb', '2º GB', 'u-dinter', 'grupamento', [...CAM, '2º GB']);
const SB1 = U('u-1sb', '1ª SB', 'u-gb', 'secao', [...GB.caminho, '1ª SB']);
const SB2 = U('u-2sb', '2ª SB', 'u-gb', 'secao', [...GB.caminho, '2ª SB']);
const GB4 = U('u-gb4', '4º GB', 'u-dinter', 'grupamento', [...CAM, '4º GB']);
const SB4A = U('u-4sb-a', '3ª SB', 'u-gb4', 'secao', [...GB4.caminho, '3ª SB']);
const c = (id: string, sigla: string, mae: string | null, nivel: number, tipoNome: string): UnidadeDaConsulta => ({ id, sigla, nivel, maeId: mae, tipoNome });
const CORPORACAO: UnidadeDaConsulta[] = [
  c('u-cbmpe', 'CBMPE', null, 0, 'Corporação'), c('u-dgo', 'DGO', 'u-cbmpe', 1, 'Diretoria'), c('u-dinter', 'DInter/1', 'u-dgo', 2, 'Diretoria regional'),
  c('u-gb', '2º GB', 'u-dinter', 3, 'Grupamento'), c('u-1sb', '1ª SB', 'u-gb', 4, 'Seção'), c('u-2sb', '2ª SB', 'u-gb', 4, 'Seção'),
  c('u-gb4', '4º GB', 'u-dinter', 3, 'Grupamento'), c('u-4sb-a', '3ª SB', 'u-gb4', 4, 'Seção'),
];
const GESTOR: EuDaApi = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor', unidadeId: 'u-gb', unidadeSigla: '2º GB' }], unidades: [GB, SB1, SB2] };
/** O gestor do 2º GB que também consulta o 4º GB e a seção dele. */
const COM_CONSULTA: EuDaApi = { ...GESTOR, unidadesSoConsulta: [GB4, SB4A] };
const LISTAS = Object.fromEntries(['u-gb', 'u-1sb', 'u-2sb', 'u-gb4', 'u-4sb-a'].map((id) => [`GET /api/unidades/${id}/militares`, { status: 200, corpo: [] }]));
const api = (eu: EuDaApi) => simularApi({ '/api/eu': { status: 200, corpo: eu }, 'GET /api/consulta/unidades': { status: 200, corpo: CORPORACAO }, ...LISTAS });

afterEach(() => {
  localStorage.clear();
  guardarUnidadeDeConsulta(null);
  vi.restoreAllMocks();
});

const nav = async () => screen.findByRole('navigation', { name: 'Unidade de trabalho' });
const abrirArvore = async () => {
  const n = await nav();
  await waitFor(() => expect(within(n).getByRole('button', { name: 'Ver esta unidade e as de baixo' })).toBeInTheDocument());
  await userEvent.click(within(n).getByRole('button', { name: 'Ver esta unidade e as de baixo' }));
};
const nomesDaArvore = (arvore: HTMLElement) => within(arvore).getAllByRole('treeitem').map((i) => i.getAttribute('aria-label') ?? i.textContent);

describe('ramoDe', () => {
  const arvore = montarArvore([GB, SB1, SB2], CORPORACAO);
  it('ramoDe devolve o nó e os de baixo, e [] quando não acha', () => {
    const ramo = ramoDe(arvore, 'u-gb');
    expect(ramo).toHaveLength(1);
    expect(ramo[0]!.sigla).toBe('2º GB');
    expect(ramo[0]!.filhos.map((f) => f.sigla)).toEqual(['1ª SB', '2ª SB']);
    // o ramo começa no nível 0, para a árvore não aparecer recuada
    expect([ramo[0]!.nivel, ramo[0]!.filhos[0]!.nivel]).toEqual([0, 1]);
    expect(ramoDe(arvore, 'u-1sb').map((n) => n.filhos.length)).toEqual([0]);
    expect(ramoDe(arvore, 'u-nao-existe')).toEqual([]);
    expect(ramoDe([], 'u-gb')).toEqual([]);
  });
});

describe('a árvore do cabeçalho a partir da unidade (6.80)', () => {
  it('o botão diz "Ver esta unidade e as de baixo" (nome, dica e texto no celular)', async () => {
    guardarUnidade('u-gb');
    api(GESTOR);
    abrir('/militares');
    const n = await nav();
    const botao = await within(n).findByRole('button', { name: 'Ver esta unidade e as de baixo' });
    expect(botao).toHaveAttribute('title', 'Ver esta unidade e as de baixo');
    expect(botao).toHaveTextContent('Ver esta unidade e as de baixo');
    expect(within(n).queryByRole('button', { name: 'Ver todas as unidades' })).toBeNull();
  });

  it('o botão mostra só a unidade de trabalho e as de baixo, sem a raiz', async () => {
    guardarUnidade('u-gb');
    api(GESTOR);
    abrir('/militares');
    await abrirArvore();
    const arvore = await screen.findByRole('tree', { name: 'Unidade de trabalho' });
    expect(nomesDaArvore(arvore).map((x) => x!.replace(/\s+/g, ' ').trim())).toEqual([expect.stringMatching(/^2º GB/), expect.stringMatching(/^1ª SB/), expect.stringMatching(/^2ª SB/)]);
    // a raiz do ramo é o primeiro nível, sem recuo
    expect(within(arvore).getByRole('treeitem', { name: /^2º GB/ })).toHaveAttribute('aria-level', '1');
    for (const fora of ['CBMPE', 'DGO', 'DInter/1', '4º GB']) expect(within(arvore).queryByText(fora), fora).toBeNull();
  });

  it('unidade sem as de baixo mostra só ela, e o botão continua lá', async () => {
    guardarUnidade('u-1sb');
    api(GESTOR);
    abrir('/militares');
    await abrirArvore();
    const arvore = await screen.findByRole('tree', { name: 'Unidade de trabalho' });
    expect(within(arvore).getAllByRole('treeitem')).toHaveLength(1);
    expect(within(arvore).getByRole('treeitem', { name: /^1ª SB/ })).toBeInTheDocument();
  });

  it('na unidade só de consulta, o ramo vem no grupo "Só consulta"', async () => {
    guardarUnidadeDeConsulta('u-gb4');
    api(COM_CONSULTA);
    abrir('/militares');
    await abrirArvore();
    expect(await screen.findByRole('tree', { name: 'Só consulta' })).toBeInTheDocument();
    expect(screen.queryByRole('tree', { name: 'Unidade de trabalho' })).toBeNull();
    const arvore = screen.getByRole('tree', { name: 'Só consulta' });
    expect(within(arvore).getAllByRole('treeitem')).toHaveLength(2);
    expect(within(arvore).getByRole('treeitem', { name: /^4º GB/ })).toBeInTheDocument();
    expect(within(arvore).getByRole('treeitem', { name: /^3ª SB/ })).toBeInTheDocument();
  });

  it('trocar de unidade pela árvore reabre a árvore já no ramo da unidade nova', async () => {
    guardarUnidade('u-gb');
    api(GESTOR);
    abrir('/militares');
    await abrirArvore();
    const arvore = await screen.findByRole('tree', { name: 'Unidade de trabalho' });
    await userEvent.click(within(arvore).getByRole('treeitem', { name: /^2ª SB/ }));
    await waitFor(() => expect(lerUnidadeGuardada()).toBe('u-2sb'));
    await waitFor(() => expect(screen.queryByRole('tree')).toBeNull());
    await abrirArvore();
    const nova = await screen.findByRole('tree', { name: 'Unidade de trabalho' });
    expect(within(nova).getAllByRole('treeitem')).toHaveLength(1);
    expect(within(nova).getByRole('treeitem', { name: /^2ª SB/ })).toBeInTheDocument();
  });
});
