// O Mapa de Ocorrências (6.210.3): os três estados da prancha (antes de abrir, aberto, limite do dia atingido), mais o "sem chave", que é o normal até a unidade criar a conta do Google Cloud.
// Nenhum teste chama o Google: o `google.maps` é de mentira, e a chave é só uma palavra fictícia.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { limiteDoDiaAtingido, registrarLimiteDoDia } from '@/lib/google-maps';
import { abrir } from './apoio';
import { googleDeMentira } from './apoio-google';
import { ACIONADA, apiDeOcorrencias, EM_ANDAMENTO, FINALIZADA, noDiaDoServico, servico } from './apoio-ocorrencias';

noDiaDoServico();

const scripts = () => document.querySelectorAll('script[src*="googleapis"]');
const COM_LOCAL = { ...EM_ANDAMENTO, latitude: -8.2835, longitude: -35.9761 };
const FINALIZADA_COM_LOCAL = { ...FINALIZADA, latitude: -8.4, longitude: -35.7 };
const DADOS = () => servico({ ocorrencias: [ACIONADA, COM_LOCAL, FINALIZADA_COM_LOCAL] });

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  delete (window as unknown as { google?: unknown }).google;
  scripts().forEach((s) => s.remove());
  localStorage.clear();
  vi.unstubAllEnvs();
});

describe('o menu', () => {
  it('o módulo tem o item "Mapa", depois das guarnições, que leva à tela do mapa', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_KEY', '');
    apiDeOcorrencias(DADOS());
    abrir('/ocorrencias');
    const menu = await screen.findByRole('navigation', { name: 'Navegação principal' });
    const itens = within(menu).getAllByRole('link').map((a) => a.textContent);
    expect(itens.indexOf('Mapa')).toBe(itens.indexOf('Guarnições do dia') + 1);
    await userEvent.click(within(menu).getByRole('link', { name: 'Mapa' }));
    expect(await screen.findByRole('heading', { name: 'Mapa', level: 1 })).toBeInTheDocument();
  });
});

describe('sem a chave do Google', () => {
  it('o estado "sem mapa": a tela explica, o serviço segue, e nada vai ao Google', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_KEY', '');
    apiDeOcorrencias(DADOS());
    abrir('/ocorrencias/mapa');
    expect(await screen.findByText('O mapa ainda não está ligado')).toBeInTheDocument();
    expect(screen.getByText(/use o endereço escrito e o "Traçar rota"/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abrir o mapa' })).not.toBeInTheDocument();
    expect(scripts()).toHaveLength(0);
  });
});

describe('com a chave', () => {
  beforeEach(() => vi.stubEnv('VITE_GOOGLE_MAPS_KEY', 'chave-ficticia-de-teste'));

  it('antes de abrir: nada carrega; "Abrir o mapa" é que pede o Google (Review Focus 2)', async () => {
    const google = googleDeMentira();
    apiDeOcorrencias(DADOS());
    abrir('/ocorrencias/mapa');
    expect(await screen.findByText('O mapa abre quando você pedir')).toBeInTheDocument();
    expect(google.mapas).toHaveLength(0);
    expect(scripts()).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Abrir o mapa' }));
    await waitFor(() => expect(google.mapas).toHaveLength(1));
    google.remover();
  });

  it('abrir a tela do serviço não carrega o Google', async () => {
    apiDeOcorrencias(DADOS());
    abrir('/ocorrencias');
    await screen.findByRole('button', { name: 'Nova ocorrência' });
    expect(scripts()).toHaveLength(0);
  });

  it('aberto: um ponto para cada ocorrência com local, na cor do estado; as sem local ficam de fora e a tela avisa', async () => {
    const google = googleDeMentira();
    apiDeOcorrencias(DADOS());
    abrir('/ocorrencias/mapa');
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir o mapa' }));
    await waitFor(() => expect(google.marcadores).toHaveLength(2));
    expect(google.marcadores.map((m) => m.elemento?.dataset.estado).sort()).toEqual(['em_andamento', 'finalizada']);
    expect(google.marcadores.find((m) => m.elemento?.dataset.estado === 'em_andamento')?.position).toEqual({ lat: -8.2835, lng: -35.9761 });
    expect(google.marcadores.every((m) => m.titulo && m.titulo.length > 0)).toBe(true);
    expect(await screen.findByText('1 ocorrência sem local marcado: ela não aparece no mapa. Cole as coordenadas no acionamento para marcar.')).toBeInTheDocument();
    // a legenda: os três estados
    const legenda = screen.getByRole('list', { name: 'Estados no mapa' });
    expect(within(legenda).getAllByRole('listitem').map((i) => i.textContent)).toEqual(['Acionada', 'Em andamento', 'Finalizada']);
    google.remover();
  });

  it('o clique num ponto abre o detalhe ao lado, o mesmo da lista, sem os botões; fechar volta ao mapa', async () => {
    const google = googleDeMentira();
    apiDeOcorrencias(DADOS());
    abrir('/ocorrencias/mapa');
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir o mapa' }));
    await waitFor(() => expect(google.marcadores).toHaveLength(2));
    expect(screen.queryByRole('complementary', { name: 'Detalhe da ocorrência' })).not.toBeInTheDocument();
    act(() => google.clicarNoMarcador(google.marcadores.find((m) => m.elemento?.dataset.estado === 'em_andamento')!));
    const detalhe = await screen.findByRole('complementary', { name: 'Detalhe da ocorrência' });
    expect(within(detalhe).getByText(/Rua do Sossego, 48/)).toBeInTheDocument();
    expect(within(detalhe).queryByRole('button', { name: 'Atualizar andamento' })).not.toBeInTheDocument();
    expect(within(detalhe).queryByRole('button', { name: 'Finalizar' })).not.toBeInTheDocument();
    expect(within(detalhe).queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    // o "Traçar rota" segue: abre o aplicativo de mapas, sem gastar a cota
    expect(within(detalhe).getByRole('link', { name: 'Traçar rota' })).toHaveAttribute('href', expect.stringContaining('-8.2835%2C-35.9761'));
    await userEvent.click(within(detalhe).getByRole('button', { name: 'Fechar o detalhe' }));
    expect(screen.queryByRole('complementary', { name: 'Detalhe da ocorrência' })).not.toBeInTheDocument();
    google.remover();
  });

  it('o limite do dia atingido (o estado da prancha): o mapa volta amanhã, sem chamar o Google, e a tela segue', async () => {
    registrarLimiteDoDia();
    apiDeOcorrencias(DADOS());
    abrir('/ocorrencias/mapa');
    expect(await screen.findByText('O mapa volta amanhã')).toBeInTheDocument();
    expect(screen.getByText(/O Google recusou o mapa hoje/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abrir o mapa' })).not.toBeInTheDocument();
    expect(scripts()).toHaveLength(0);
  });

  it('o limite do dia deixa tentar de novo (a chave pode ter sido corrigida): apaga a marca e pede o mapa', async () => {
    registrarLimiteDoDia();
    apiDeOcorrencias(DADOS());
    abrir('/ocorrencias/mapa');
    await screen.findByText('O mapa volta amanhã');
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(limiteDoDiaAtingido()).toBe(false);
    expect(await screen.findByRole('button', { name: 'Abrir o mapa' })).toBeInTheDocument();
  });

  it('o limite que chega com o mapa aberto (o Google recusa a cota) troca a tela pelo estado do limite', async () => {
    const google = googleDeMentira();
    apiDeOcorrencias(DADOS());
    abrir('/ocorrencias/mapa');
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir o mapa' }));
    await waitFor(() => expect(google.mapas).toHaveLength(1));
    act(() => registrarLimiteDoDia());
    expect(await screen.findByText('O mapa volta amanhã')).toBeInTheDocument();
    expect(limiteDoDiaAtingido()).toBe(true);
    google.remover();
  });

  it('o script que não carrega: avisa e deixa tentar de novo', async () => {
    apiDeOcorrencias(DADOS());
    abrir('/ocorrencias/mapa');
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir o mapa' }));
    await waitFor(() => expect(scripts()).toHaveLength(1));
    act(() => scripts()[0]!.dispatchEvent(new Event('error')));
    expect(await screen.findByText('Não deu para carregar o mapa')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(scripts()).toHaveLength(1));
  });
});

describe('o "Traçar rota" (Review Focus 1)', () => {
  it('sem coordenadas, leva o endereço escrito, com a cidade, ao aplicativo de mapas do aparelho', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_KEY', '');
    apiDeOcorrencias(servico());
    abrir('/ocorrencias');
    await userEvent.click(await screen.findByRole('button', { name: /Incêndio em residência/ }));
    const detalhe = await screen.findByRole('complementary', { name: 'Detalhe da ocorrência' });
    const rota = within(detalhe).getByRole('link', { name: 'Traçar rota' });
    expect(rota).toHaveAttribute('target', '_blank');
    const url = new URL(rota.getAttribute('href')!);
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/dir/');
    expect(url.searchParams.get('destination')).toBe('Rua do Sossego, 48, Caruaru, PE');
    expect(scripts()).toHaveLength(0);
  });
});
