import type { ModuloNaConfiguracao } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, abrirComClient, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.244.1, Tarefa 3: Configurações › Módulos (só o administrador): a situação de cada módulo e quem testa. Dados fictícios.
const ADMIN = { ...EU_EXEMPLO, papeis: [{ papel: 'administrador' as const, unidadeId: 'raiz', unidadeSigla: 'CBMPE' }] };
const GESTOR = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] };
const LISTA: ModuloNaConfiguracao[] = [
  { modulo: 'escalas', situacao: 'publicado', liberados: [] },
  { modulo: 'peculio', situacao: 'publicado', liberados: [] },
  { modulo: 'visualizacao', situacao: 'publicado', liberados: [] },
  { modulo: 'meu-voluntariado', situacao: 'publicado', liberados: [] },
  { modulo: 'minha-ficha', situacao: 'publicado', liberados: [] },
  { modulo: 'estrutura', situacao: 'publicado', liberados: [] },
  { modulo: 'instrucoes', situacao: 'em_desenvolvimento', liberados: [{ militarId: 'm-1', posto: 'SD', nomeGuerra: 'TESTEIRO', matricula: '100777-7' }] },
  { modulo: 'ocorrencias', situacao: 'em_desenvolvimento', liberados: [] },
  { modulo: 'laboratorio', situacao: 'em_desenvolvimento', liberados: [] },
];
const NOMES = ['Confecção de escalas', 'Pecúlio Digital', 'Visualização de escalas', 'Meu voluntariado', 'Minha ficha', 'Árvore hierárquica', 'Instruções', 'Ocorrências', 'Laboratório'];

function api(extra: Parameters<typeof simularApi>[0] = {}, eu: EuDaApi = ADMIN, lista = LISTA) {
  return simularApi({ '/api/eu': { status: 200, corpo: eu }, 'GET /api/modulos': { status: 200, corpo: lista }, ...extra });
}
const abrirSecao = async () => {
  abrir('/configuracoes?aba=modulos');
  return screen.findByRole('region', { name: 'Módulos' });
};

describe('Configurações › Módulos (6.244.1)', () => {
  it('a lista traz o nome de cada módulo com o seletor Situação, e o bloco Quem testa', async () => {
    api();
    const s = await abrirSecao();
    expect(within(s).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Módulo', 'Situação']);
    const linhas = within(s).getAllByRole('row').slice(1);
    expect(linhas.map((l) => within(l).getAllByRole('cell')[0]!.textContent)).toEqual(NOMES);
    expect(within(linhas[0]!).getByRole('combobox', { name: 'Situação de Confecção de escalas' })).toHaveValue('publicado');
    expect(within(linhas[6]!).getByRole('combobox', { name: 'Situação de Instruções' })).toHaveValue('em_desenvolvimento');
    expect(within(within(linhas[0]!).getByRole('combobox')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Publicado', 'Em desenvolvimento']);
    expect(within(s).getByRole('group', { name: 'Quem testa' })).toBeInTheDocument();
  });

  it('mudar a situação manda o PUT do módulo, e a lista e o eu são lidos de novo', async () => {
    const f = api({ 'PUT /api/modulos/peculio/situacao': { status: 204 } });
    const s = await abrirSecao();
    await userEvent.selectOptions(within(s).getByRole('combobox', { name: 'Situação de Pecúlio Digital' }), 'em_desenvolvimento');
    await waitFor(() => expect(chamadasA(f, 'PUT /api/modulos/peculio/situacao')).toBe(1));
    expect(corpoEnviado(f, 'PUT /api/modulos/peculio/situacao')).toEqual({ situacao: 'em_desenvolvimento' });
    await waitFor(() => expect(chamadasA(f, 'GET /api/modulos')).toBeGreaterThan(1));
    await waitFor(() => expect(chamadasA(f, 'GET /api/eu')).toBeGreaterThan(1));
  });

  it('o seletor do Laboratório só tem Em desenvolvimento', async () => {
    api();
    const s = await abrirSecao();
    const lab = within(s).getByRole('combobox', { name: 'Situação de Laboratório' });
    expect(within(lab).getAllByRole('option').map((o) => o.textContent)).toEqual(['Em desenvolvimento']);
  });

  it('o erro da API aparece', async () => {
    api({ 'PUT /api/modulos/escalas/situacao': { status: 400, corpo: { erro: 'Não foi possível mudar.' } } });
    const s = await abrirSecao();
    await userEvent.selectOptions(within(s).getByRole('combobox', { name: 'Situação de Confecção de escalas' }), 'em_desenvolvimento');
    expect(await within(s).findByRole('alert')).toHaveTextContent('Não foi possível mudar.');
  });

  it('Quem testa: mostra quem está liberado no módulo escolhido; Liberar manda a matrícula e Tirar tira', async () => {
    const f = api({
      'POST /api/modulos/instrucoes/liberados': { status: 201, corpo: { militarId: 'm-2', posto: 'CB', nomeGuerra: 'PROVADOR', matricula: '100888-8' } },
      'DELETE /api/modulos/instrucoes/liberados/m-1': { status: 204 },
    });
    const s = await abrirSecao();
    const bloco = within(s).getByRole('group', { name: 'Quem testa' });
    // o primeiro módulo em desenvolvimento já vem escolhido
    expect(within(bloco).getByLabelText('Módulo')).toHaveValue('instrucoes');
    expect(within(bloco).getByText('SD TESTEIRO')).toBeInTheDocument();
    expect(within(bloco).getByText('100777-7')).toBeInTheDocument();
    await userEvent.type(within(bloco).getByLabelText('Matrícula'), ' 100888-8 ');
    await userEvent.click(within(bloco).getByRole('button', { name: 'Liberar' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/modulos/instrucoes/liberados')).toBe(1));
    expect(corpoEnviado(f, 'POST /api/modulos/instrucoes/liberados')).toEqual({ matricula: '100888-8' });
    await waitFor(() => expect(chamadasA(f, 'GET /api/modulos')).toBeGreaterThan(1));
    await userEvent.click(within(bloco).getByRole('button', { name: 'Tirar SD TESTEIRO' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/modulos/instrucoes/liberados/m-1')).toBe(1));
  });

  it('liberar uma matrícula sem conta ativa mostra o aviso e a liberação continua aceita; com conta ativa, sem aviso (6.244.2)', async () => {
    const AVISO = 'Esta matrícula ainda não tem conta ativa: a liberação vale quando ela entrar no sistema.';
    let contaAtiva = false;
    const f = simularApi({
      '/api/eu': { status: 200, corpo: ADMIN },
      'GET /api/modulos': { status: 200, corpo: LISTA },
      get 'POST /api/modulos/instrucoes/liberados'() {
        return { status: 201, corpo: { militarId: 'm-2', posto: 'CB', nomeGuerra: 'PROVADOR', matricula: '100888-8', contaAtiva } };
      },
    });
    const s = await abrirSecao();
    const bloco = within(s).getByRole('group', { name: 'Quem testa' });
    await userEvent.type(within(bloco).getByLabelText('Matrícula'), '100888-8');
    await userEvent.click(within(bloco).getByRole('button', { name: 'Liberar' }));
    expect(await within(bloco).findByRole('status')).toHaveTextContent(AVISO);
    expect(chamadasA(f, 'POST /api/modulos/instrucoes/liberados')).toBe(1);
    expect(within(bloco).getByLabelText('Matrícula')).toHaveValue('');
    // a conta ativa não leva aviso, e o aviso anterior sai na próxima liberação
    contaAtiva = true;
    await userEvent.type(within(bloco).getByLabelText('Matrícula'), '100889-9');
    await userEvent.click(within(bloco).getByRole('button', { name: 'Liberar' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/modulos/instrucoes/liberados')).toBe(2));
    await waitFor(() => expect(within(bloco).queryByText(AVISO)).toBeNull());
  });

  it('mudar a situação dá as outras consultas da aba como velhas: o que estava guardado volta a ser lido (6.244.2)', async () => {
    const f = api({ 'PUT /api/modulos/instrucoes/situacao': { status: 204 }, '/api/avisos-de-teste': { status: 200, corpo: [] } });
    const { queryClient } = abrirComClient('/configuracoes?aba=modulos');
    await screen.findByRole('region', { name: 'Módulos' });
    queryClient.setQueryData(['instrucoes', 'minhas'], { vigentes: [] });
    expect(queryClient.getQueryState(['instrucoes', 'minhas'])!.isInvalidated).toBe(false);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Situação de Instruções' }), 'publicado');
    await waitFor(() => expect(chamadasA(f, 'PUT /api/modulos/instrucoes/situacao')).toBe(1));
    await waitFor(() => expect(queryClient.getQueryState(['instrucoes', 'minhas'])!.isInvalidated).toBe(true));
    await waitFor(() => expect(chamadasA(f, 'GET /api/eu')).toBeGreaterThan(1));
  });

  it('liberar uma matrícula que não existe mostra o erro e mantém o que foi escrito', async () => {
    api({ 'POST /api/modulos/instrucoes/liberados': { status: 404, corpo: { erro: 'Militar não encontrado.' } } });
    const s = await abrirSecao();
    const bloco = within(s).getByRole('group', { name: 'Quem testa' });
    await userEvent.type(within(bloco).getByLabelText('Matrícula'), '000000-0');
    await userEvent.click(within(bloco).getByRole('button', { name: 'Liberar' }));
    expect(await within(bloco).findByRole('alert')).toHaveTextContent('Militar não encontrado.');
    expect(within(bloco).getByLabelText('Matrícula')).toHaveValue('000000-0');
  });

  it('trocar o módulo do bloco mostra os liberados dele; módulo publicado avisa que todos o veem', async () => {
    api();
    const s = await abrirSecao();
    const bloco = within(s).getByRole('group', { name: 'Quem testa' });
    await userEvent.selectOptions(within(bloco).getByLabelText('Módulo'), 'ocorrencias');
    expect(within(bloco).queryByText('SD TESTEIRO')).toBeNull();
    expect(within(bloco).getByText('Ninguém liberado.')).toBeInTheDocument();
    await userEvent.selectOptions(within(bloco).getByLabelText('Módulo'), 'escalas');
    expect(within(bloco).getByText(/Publicado: todos veem/)).toBeInTheDocument();
  });

  it('publicar o módulo mostrado em Quem testa não troca o módulo escolhido', async () => {
    let atual = LISTA;
    simularApi({
      '/api/eu': { status: 200, corpo: ADMIN },
      get 'GET /api/modulos'() {
        return { status: 200, corpo: atual };
      },
      'PUT /api/modulos/instrucoes/situacao': { status: 204 },
    });
    const s = await abrirSecao();
    const bloco = within(s).getByRole('group', { name: 'Quem testa' });
    expect(within(bloco).getByLabelText('Módulo')).toHaveValue('instrucoes');
    // o que o administrador publica sai da lista de em desenvolvimento, mas a escolha do bloco continua nele
    atual = LISTA.map((m) => (m.modulo === 'instrucoes' ? { ...m, situacao: 'publicado' as const } : m));
    await userEvent.selectOptions(within(s).getByRole('combobox', { name: 'Situação de Instruções' }), 'publicado');
    await waitFor(() => expect(within(s).getByRole('combobox', { name: 'Situação de Instruções' })).toHaveValue('publicado'));
    expect(within(bloco).getByLabelText('Módulo')).toHaveValue('instrucoes');
    expect(within(bloco).getByText(/Publicado: todos veem/)).toBeInTheDocument();
    expect(within(bloco).getByText('SD TESTEIRO')).toBeInTheDocument();
  });

  it('o gestor não vê a seção nem o bloco, e o endereço dela abre as preferências', async () => {
    const f = api({}, GESTOR);
    abrir('/configuracoes?aba=modulos');
    expect(await screen.findByRole('heading', { name: 'Configurações' })).toBeInTheDocument();
    await screen.findAllByText('Preferências');
    expect(screen.queryByRole('region', { name: 'Módulos' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Quem testa' })).toBeNull();
    expect(chamadasA(f, 'GET /api/modulos')).toBe(0);
  });
});
