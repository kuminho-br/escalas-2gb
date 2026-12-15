import type { ModuloEmEvidencia } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { guardarUnidade } from '@/lib/unidade-de-trabalho';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.183, Tarefa 5: "Módulos em evidência" nas Configurações do Sistema. Dados fictícios: o gestor do 2º GB, trabalhando na 1ª SB.
fixarHoje('2026-12-14');
const GB = { id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null };
const GESTOR = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-gb', unidadeSigla: '2º GB' }], unidades: [GB, ...EU_EXEMPLO.unidades] };
const ROTA = '/api/unidades/u-1sb/evidencias';
const propria = (modulo: ModuloEmEvidencia['modulo'], ate = '2026-12-20'): ModuloEmEvidencia => ({ id: `ev-${modulo}`, modulo, ate, postoPor: '1º SGT NOGUEIRA', daUnidade: { id: 'u-1sb', sigla: '1ª SB' }, podeTirar: true });
const decima = (modulo: ModuloEmEvidencia['modulo'], ate = '2026-12-17'): ModuloEmEvidencia => ({ id: `ev-${modulo}-gb`, modulo, ate, postoPor: 'CAP MOURA', daUnidade: { id: 'u-gb', sigla: '2º GB' }, podeTirar: false });

function api(lista: ModuloEmEvidencia[], extra: Parameters<typeof simularApi>[0] = {}, eu = GESTOR) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET ${ROTA}`]: { status: 200, corpo: lista },
    ...extra,
  });
}
const abrirSecao = async () => {
  guardarUnidade('u-1sb');
  abrir('/configuracoes?aba=evidencias');
  return screen.findByRole('region', { name: 'Módulos em evidência' });
};

describe('Módulos em evidência (6.183)', () => {
  it('a tabela: Módulo, Até e Quem pôs; o que veio de cima fica apagado, com "Do 2º GB: só lá dá para tirar", e sem botão', async () => {
    api([propria('peculio', '2026-12-20'), decima('publicacoes', '2026-12-17')]);
    const s = await abrirSecao();
    expect(within(s).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Módulo', 'Até', 'Quem pôs', 'Ação']);
    const linhas = within(s).getAllByRole('row').slice(1);
    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toHaveTextContent('Pecúlio Digital');
    expect(linhas[0]).toHaveTextContent('20/12/2026');
    expect(linhas[0]).toHaveTextContent('1º SGT NOGUEIRA');
    expect(within(linhas[0]!).getByRole('button', { name: 'Tirar da evidência' })).toBeInTheDocument();
    expect(linhas[1]).toHaveTextContent('Publicações');
    expect(linhas[1]).toHaveTextContent('Do 2º GB: só lá dá para tirar');
    expect(linhas[1]).toHaveTextContent('17/12/2026');
    expect(within(linhas[1]!).queryByRole('button')).toBeNull();
    expect(linhas[1]).toHaveClass('text-apagado');
  });

  it('pôr em evidência: o formulário Módulo e Até manda o POST; o já em evidência não está na lista', async () => {
    const f = api([propria('peculio')], { [`POST ${ROTA}`]: { status: 201, corpo: [] } });
    const s = await abrirSecao();
    await userEvent.click(within(s).getByRole('button', { name: 'Pôr em evidência' }));
    const modulo = within(s).getByLabelText('Módulo');
    expect(within(modulo).queryByRole('option', { name: 'Pecúlio Digital' })).toBeNull();
    expect(within(modulo).getByRole('option', { name: 'Missões' })).toBeInTheDocument();
    expect(within(modulo).getByRole('option', { name: 'Publicações' })).toBeInTheDocument();
    // a data mínima é hoje
    expect(within(s).getByLabelText('Até')).toHaveAttribute('min', '2026-12-14');
    await userEvent.selectOptions(modulo, 'missoes');
    await userEvent.type(within(s).getByLabelText('Até'), '2026-12-18');
    await userEvent.click(within(s).getAllByRole('button', { name: 'Pôr em evidência' }).at(-1)!);
    await waitFor(() => expect(chamadasA(f, `POST ${ROTA}`)).toBe(1));
    expect(corpoEnviado(f, `POST ${ROTA}`)).toEqual({ modulo: 'missoes', ate: '2026-12-18' });
    // a lista é lida de novo depois de gravar
    await waitFor(() => expect(chamadasA(f, `GET ${ROTA}`)).toBeGreaterThan(1));
  });

  it('Tirar da evidência chama o DELETE com o id; o botão só existe no que é da própria unidade', async () => {
    const f = api([propria('instrucoes')], { 'DELETE /api/unidades/u-1sb/evidencias/ev-instrucoes': { status: 204 } });
    const s = await abrirSecao();
    await userEvent.click(within(s).getByRole('button', { name: 'Tirar da evidência' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/unidades/u-1sb/evidencias/ev-instrucoes')).toBe(1));
  });

  it('o erro da API aparece, e o formulário fica aberto', async () => {
    api([], { [`POST ${ROTA}`]: { status: 400, corpo: { erro: 'O "até" não pode ser antes de hoje.' } } });
    const s = await abrirSecao();
    await userEvent.click(within(s).getByRole('button', { name: 'Pôr em evidência' }));
    await userEvent.type(within(s).getByLabelText('Até'), '2026-12-20');
    await userEvent.click(within(s).getAllByRole('button', { name: 'Pôr em evidência' }).at(-1)!);
    expect(await within(s).findByRole('alert')).toHaveTextContent('O "até" não pode ser antes de hoje.');
    expect(within(s).getByLabelText('Até')).toBeInTheDocument();
  });

  it('sem nenhum, diz que não há módulo em evidência; Cancelar fecha o formulário', async () => {
    api([]);
    const s = await abrirSecao();
    expect(within(s).getByText('Nenhum módulo em evidência.')).toBeInTheDocument();
    await userEvent.click(within(s).getByRole('button', { name: 'Pôr em evidência' }));
    expect(within(s).getByLabelText('Módulo')).toBeInTheDocument();
    await userEvent.click(within(s).getByRole('button', { name: 'Cancelar' }));
    expect(within(s).queryByLabelText('Módulo')).toBeNull();
  });
});
