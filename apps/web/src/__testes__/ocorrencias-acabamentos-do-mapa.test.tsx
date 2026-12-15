// 6.217, Task 1: os menores da 6.210.3 (o mapa e o endereço). O Google é de mentira; nenhuma chave de verdade.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { foraDePernambuco } from '@/lib/coordenadas';
import { abrir, chamadasA, corpoEnviado } from './apoio';
import { googleDeMentira } from './apoio-google';
import { ACIONADA, apiDeOcorrencias, EM_ANDAMENTO, FINALIZADA, noDiaDoServico, ocorrencia, servico } from './apoio-ocorrencias';

noDiaDoServico();

const FORA = 'Essas coordenadas ficam fora de Pernambuco. Confira se a latitude e a longitude não estão trocadas.';
const NOVA = ocorrencia({ id: 'o-nova', natureza: { id: 'n-aph', nome: 'Atendimento pré-hospitalar' } });
afterEach(() => {
  delete (window as unknown as { google?: unknown }).google;
  document.querySelectorAll('script[src*="googleapis"]').forEach((s) => s.remove());
  localStorage.clear();
  vi.unstubAllEnvs();
});

async function abrirNova() {
  const api = apiDeOcorrencias(servico(), { 'POST /api/ocorrencias': { status: 201, corpo: NOVA } });
  abrir('/ocorrencias');
  await userEvent.click(await screen.findByRole('button', { name: 'Nova ocorrência' }));
  const janela = await screen.findByRole('dialog', { name: 'Nova ocorrência' });
  await userEvent.click(within(within(janela).getByRole('group', { name: /^Natureza/ })).getByRole('radio', { name: 'Atendimento pré-hospitalar' }));
  await userEvent.selectOptions(within(janela).getByLabelText('Cidade'), 'Caruaru');
  return { ...api, janela };
}
const registrar = (janela: HTMLElement) => userEvent.click(within(janela).getByRole('button', { name: 'Registrar e empenhar' }));

describe('foraDePernambuco', () => {
  it('é verdadeiro fora da caixa do estado (o continente e Fernando de Noronha), falso dentro dela', () => {
    expect(foraDePernambuco(-34.9, -8.05)).toBe(true); // trocadas
    expect(foraDePernambuco(-23.55, -46.63)).toBe(true);
    expect(foraDePernambuco(0, 0)).toBe(true);
    expect(foraDePernambuco(-8.28, -35.97)).toBe(false); // Caruaru
    expect(foraDePernambuco(-3.85, -32.42)).toBe(false); // Fernando de Noronha
    expect(foraDePernambuco(-10, -42)).toBe(false);
    expect(foraDePernambuco(-3, -32)).toBe(false);
    expect(foraDePernambuco(-10.01, -35)).toBe(true);
  });
});

describe('as coordenadas no formulário', () => {
  it('trocadas: avisa (sem bloquear) e salva', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_KEY', '');
    const { f, janela } = await abrirNova();
    await userEvent.type(within(janela).getByLabelText('Coordenadas (opcional)'), '-34.9, -8.05');
    const aviso = await within(janela).findByText(FORA);
    expect(aviso.closest('[aria-live]')).toHaveAttribute('aria-live', 'polite');
    await registrar(janela);
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias')).toBe(1));
    expect(corpoEnviado(f, 'POST /api/ocorrencias')).toMatchObject({ latitude: -34.9, longitude: -8.05 });
  });

  it.each([['Caruaru', '-8.28, -35.97'], ['Fernando de Noronha', '-3.85, -32.42']])('%s: sem aviso', async (_, texto) => {
    vi.stubEnv('VITE_GOOGLE_MAPS_KEY', '');
    const { janela } = await abrirNova();
    await userEvent.type(within(janela).getByLabelText('Coordenadas (opcional)'), texto);
    expect(await within(janela).findByText(/Local marcado:/)).toBeInTheDocument();
    expect(within(janela).queryByText(FORA)).not.toBeInTheDocument();
  });

  it('o erro das coordenadas está ligado ao campo, que fica marcado como inválido', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_KEY', '');
    const { janela } = await abrirNova();
    const campo = within(janela).getByLabelText('Coordenadas (opcional)');
    expect(campo).not.toHaveAttribute('aria-invalid', 'true');
    await userEvent.type(campo, 'abc');
    const erro = await within(janela).findByText(/Não reconheci como coordenadas/);
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(campo.getAttribute('aria-describedby')).toContain(erro.id);
    expect(erro.id).not.toBe('');
  });
});

describe('as sugestões do endereço', () => {
  const comSugestoes = async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_KEY', 'chave-ficticia-de-teste');
    const google = googleDeMentira({ sugestoes: ['Rua das Acácias, Boa Vista, Caruaru'] });
    const api = await abrirNova();
    const campo = within(api.janela).getByLabelText('Endereço (opcional)');
    await userEvent.type(campo, 'Rua das Ac');
    await within(api.janela).findByRole('listbox', { name: 'Sugestões de endereço' });
    return { google, campo, ...api };
  };

  it('Esc fecha a lista, deixa o foco no campo e não fecha a janela', async () => {
    const { google, campo, janela } = await comSugestoes();
    expect(campo).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(janela).queryByRole('listbox')).not.toBeInTheDocument());
    expect(campo).toHaveFocus();
    expect(screen.getByRole('dialog', { name: 'Nova ocorrência' })).toBeInTheDocument();
    google.remover();
  });

  it('sair do campo (Tab) fecha a lista, e digitar de novo a reabre', async () => {
    const { google, campo, janela } = await comSugestoes();
    await userEvent.tab();
    await waitFor(() => expect(within(janela).queryByRole('listbox')).not.toBeInTheDocument());
    campo.focus();
    await userEvent.type(campo, 'c');
    expect(await within(janela).findByRole('listbox', { name: 'Sugestões de endereço' })).toBeInTheDocument();
    google.remover();
  });
});

describe('"Marcar no mapa"', () => {
  const abrirOMapa = async (opcoes: Parameters<typeof googleDeMentira>[0] = {}) => {
    vi.stubEnv('VITE_GOOGLE_MAPS_KEY', 'chave-ficticia-de-teste');
    const google = googleDeMentira(opcoes);
    const api = await abrirNova();
    await userEvent.click(within(api.janela).getByRole('button', { name: 'Marcar no mapa' }));
    const mapa = await within(api.janela).findByRole('region', { name: 'Mapa para marcar o local' });
    return { google, mapa, ...api };
  };

  it('"Usar o centro do mapa" marca o ponto no centro, pelo teclado, e "Usar este ponto" preenche as coordenadas como o clique', async () => {
    const { google, mapa, janela } = await abrirOMapa();
    await waitFor(() => expect(google.mapas).toHaveLength(1));
    const botao = within(mapa).getByRole('button', { name: 'Usar o centro do mapa' });
    botao.focus();
    await userEvent.keyboard('{Enter}');
    expect(google.marcadores).toHaveLength(1);
    expect(google.marcadores[0]!.position).toEqual({ lat: -8.28, lng: -35.07 });
    await userEvent.click(within(mapa).getByRole('button', { name: 'Usar este ponto' }));
    expect(within(janela).getByLabelText('Coordenadas (opcional)')).toHaveValue('-8.28000, -35.07000');
    google.remover();
  });

  it('o mapa do formulário é "cooperative" (a rolagem da janela não fica presa no mapa)', async () => {
    const { google } = await abrirOMapa();
    await waitFor(() => expect(google.mapas).toHaveLength(1));
    expect(google.mapas[0]!.opcoes.gestureHandling).toBe('cooperative');
    google.remover();
  });

  it('com o Google já carregado e a biblioteca do mapa falhando, "Tentar de novo" cria o mapa (a caixa nunca fica vazia)', async () => {
    const { google, mapa } = await abrirOMapa({ falhasDoImportDoMapa: 1 });
    expect(await within(mapa).findByText('Não deu para carregar o mapa')).toBeInTheDocument();
    expect(google.mapas).toHaveLength(0);
    await userEvent.click(within(mapa).getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(google.mapas).toHaveLength(1));
    expect(within(mapa).queryByText('Não deu para carregar o mapa')).not.toBeInTheDocument();
    expect(within(mapa).getByLabelText('Mapa')).toBeVisible();
    google.remover();
  });
});

describe('o Mapa de Ocorrências', () => {
  it('a anulada tem o ponto em cinza (como na lista), e a finalizada comum não', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_KEY', 'chave-ficticia-de-teste');
    const anulada = { ...FINALIZADA, id: 'o-anulada', latitude: -8.4, longitude: -35.7, encerramento: { ...FINALIZADA.encerramento!, motivo: { id: 'm-anulada', nome: 'Anulada', contaNoMapa: 'nao_conta' as const } } };
    const atendida = { ...FINALIZADA, id: 'o-atendida', latitude: -8.5, longitude: -35.6 };
    const google = googleDeMentira();
    apiDeOcorrencias(servico({ ocorrencias: [ACIONADA, { ...EM_ANDAMENTO, latitude: -8.28, longitude: -35.97 }, anulada, atendida] }));
    abrir('/ocorrencias/mapa');
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir o mapa' }));
    await waitFor(() => expect(google.marcadores).toHaveLength(3));
    const porId = (lat: number) => google.marcadores.find((m) => m.position?.lat === lat)!.elemento!;
    expect(porId(-8.4).dataset.anulada).toBeDefined();
    expect(porId(-8.5).dataset.anulada).toBeUndefined();
    google.remover();
  });

  it('o pino tem a área de toque de 44 × 44 px (o desenho continua com 26 px) e o cinza da anulada', () => {
    const css = readFileSync(join(process.cwd(), 'src', 'estilo.css'), 'utf8');
    expect(css).toMatch(/\.pino-de-ocorrencia::before\s*\{[^}]*inset:\s*-9px/);
    expect(css).toMatch(/\.pino-de-ocorrencia\s*\{[^}]*width:\s*26px/);
    expect(css).toMatch(/\.pino-de-ocorrencia\[data-anulada\]\s*\{[^}]*--cor-do-pino:\s*var\(--color-encaixe\)/);
  });
});
