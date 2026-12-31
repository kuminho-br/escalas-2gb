import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RodapeDaUnidade } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { entrarNoModo, sairDoModo } from '@/laboratorio/modo';
import { textoDaVersao } from '@/lib/versao';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// 6.102.1, Tarefa 6: o rodapé da tela inicial. Nomes e endereços fictícios.
const EU: EuDaApi = { ...EU_EXEMPLO, usuario: { id: 'u1', nome: 'CB ALMEIDA', email: 'almeida@exemplo.test' }, militar: { matricula: '100002-2', postoGrad: 'CB', nomeGuerra: 'ALMEIDA' } };
const ROTA = 'GET /api/unidades/u-1sb/rodape';
const RODAPE: RodapeDaUnidade = {
  sigla: '1ª SB', nome: '1ª Seção de Bombeiros', daUnidade: null,
  endereco: { cep: '55000000', logradouro: 'Avenida Exemplo', numero: '100', complemento: null, bairro: 'Centro', cidade: 'Gravatá', uf: 'PE' },
};
const abrirRodape = async (rotas: Parameters<typeof simularApi>[0] = {}, eu: EuDaApi = EU) => {
  const fetchFalso = simularApi({ '/api/eu': { status: 200, corpo: eu }, [ROTA]: { status: 200, corpo: RODAPE }, 'GET /api/saude': { status: 200, corpo: { ok: true } }, ...rotas });
  const router = abrir('/');
  await screen.findByRole('heading', { level: 1 });
  const rodape = document.querySelector<HTMLElement>('[data-rodape-da-inicial]')!;
  return { fetchFalso, router, rodape };
};

afterEach(() => {
  sairDoModo();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe('o rodapé da tela inicial (6.102.1)', () => {
  it('mostra o endereço da unidade de trabalho', async () => {
    const { rodape } = await abrirRodape();
    // 9.3: o brasão fala da unidade e da Corporação; o Nexus assina numa linha própria
    expect(rodape).not.toHaveTextContent('Sistema de Gestão');
    expect(await within(rodape).findByText('1ª Seção de Bombeiros')).toBeInTheDocument();
    expect(within(rodape).getByText('Corpo de Bombeiros Militar de Pernambuco')).toBeInTheDocument();
    expect(within(rodape).getByText('NEXUS')).toBeInTheDocument();
    expect(within(rodape).getByText('Sistema Integrado de Gestão do CBMPE')).toBeInTheDocument();
    const endereco = rodape.querySelector('address')!;
    expect(endereco).toHaveTextContent('Avenida Exemplo, 100, Centro');
    expect(endereco).toHaveTextContent('Gravatá/PE, CEP 55000-000');
    expect(endereco).not.toHaveTextContent('(de');
    expect(rodape.querySelector('img')).toHaveAttribute('src', '/brasao-cbmpe.png');
    // vem depois dos módulos
    expect(screen.getByRole('navigation', { name: 'Módulos' }).compareDocumentPosition(rodape) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('o endereço de cima diz de qual unidade vem, sem os campos vazios', async () => {
    const { rodape } = await abrirRodape({ [ROTA]: { status: 200, corpo: { ...RODAPE, daUnidade: '2º GB', endereco: { cep: null, logradouro: null, numero: null, complemento: null, bairro: null, cidade: 'Caruaru', uf: 'PE' } } } });
    await waitFor(() => expect(rodape.querySelector('address')).not.toBeNull());
    expect(rodape.querySelector('address')!.textContent).toBe('Caruaru/PE (de 2º GB)');
  });

  it('sem endereço a linha some', async () => {
    const { rodape } = await abrirRodape({ [ROTA]: { status: 200, corpo: { ...RODAPE, endereco: null } } });
    await within(rodape).findByText('1ª Seção de Bombeiros');
    expect(rodape.querySelector('address')).toBeNull();
  });

  it('"Tudo funcionando" quando a saúde responde', async () => {
    const { rodape } = await abrirRodape();
    expect(await within(rodape).findByText('Tudo funcionando')).toBeInTheDocument();
    expect(rodape.querySelector('[data-luz]')!.className).toMatch(/bg-ok/);
    expect(within(rodape).getByText('Versão local')).toBeInTheDocument();
  });

  it('"Instabilidade" quando a saúde falha, sem nova tentativa', async () => {
    const { rodape, fetchFalso } = await abrirRodape({ 'GET /api/saude': { status: 503, corpo: { erro: 'O sistema está sendo atualizado.' } } });
    expect(await within(rodape).findByText('Instabilidade')).toBeInTheDocument();
    expect(rodape.querySelector('[data-luz]')!.className).toMatch(/bg-falta/);
    expect(chamadasA(fetchFalso, 'GET /api/saude')).toBe(1);
  });

  it('enquanto espera, "Verificando o sistema"', async () => {
    const { rodape } = await abrirRodape({ 'GET /api/saude': { status: 200, corpo: { ok: true }, espera: new Promise(() => {}) } });
    expect(within(rodape).getByText('Verificando o sistema')).toBeInTheDocument();
  });

  it('no Laboratório, a situação perguntada é a do sistema de verdade', async () => {
    entrarNoModo();
    const { rodape, fetchFalso } = await abrirRodape({ '/api/lab/eu': { status: 200, corpo: EU } });
    expect(await within(rodape).findByText('Tudo funcionando')).toBeInTheDocument();
    expect(chamadasA(fetchFalso, 'GET /api/lab/saude')).toBe(0);
  });

  it('o 193 é um link tel:193, em destaque, junto dos outros três', async () => {
    const { rodape } = await abrirRodape();
    const lista = within(rodape).getByRole('region', { name: 'Telefones de emergência' });
    expect(within(lista).getAllByRole('link').map((a) => [a.getAttribute('href'), a.textContent])).toEqual([['tel:193', '193Bombeiros'], ['tel:192', '192SAMU'], ['tel:190', '190Polícia Militar'], ['tel:199', '199Defesa Civil']]);
    expect(within(lista).getByText('193').className).toMatch(/text-alerta/);
    // o número é grande: o tamanho próprio não é engolido pela cor ao juntar as classes
    for (const n of ['193', '192']) expect(within(lista).getByText(n).className.split(' ')).toContain('text-placa');
    expect(within(lista).getByText('192').className).not.toMatch(/text-alerta/);
  });

  it('textoDaVersao com e sem commit', () => {
    expect(textoDaVersao({ commit: '1f6a4a6', data: '2026-12-02' })).toBe('Versão 1f6a4a6, de 02/12/2026');
    expect(textoDaVersao({ commit: null, data: '2026-12-02' })).toBe('Versão local');
  });

  it('"Você entrou como" com nível de acesso, com o nome que o resto do site dá a ele', async () => {
    const { rodape } = await abrirRodape();
    expect(within(rodape).getByText('Você entrou como CB ALMEIDA (Auxiliar administrativo, 1ª SB).')).toBeInTheDocument();
  });

  it('"Você entrou como" sem nível de acesso', async () => {
    const { rodape } = await abrirRodape({}, { ...EU, papeis: [] });
    expect(within(rodape).getByText('Você entrou como CB ALMEIDA (1ª SB).')).toBeInTheDocument();
  });

  it('Sair chama a saída', async () => {
    const { rodape, fetchFalso, router } = await abrirRodape({ '/api/auth/sign-out': { status: 200, corpo: { success: true } } });
    await userEvent.click(within(rodape).getByRole('button', { name: 'Sair' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/entrar'));
    expect(chamadasA(fetchFalso, 'POST /api/auth/sign-out')).toBe(1);
  });

  it('quando o Sair falha, a frase aparece no rodapé', async () => {
    const { rodape } = await abrirRodape({ '/api/auth/sign-out': 'rede' });
    await userEvent.click(within(rodape).getByRole('button', { name: 'Sair' }));
    expect(await within(rodape).findByRole('alert')).toHaveTextContent('Não deu para sair agora. Tente de novo.');
  });
});
