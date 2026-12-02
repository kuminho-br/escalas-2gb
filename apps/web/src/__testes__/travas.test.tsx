import { ASSUNTOS_DA_CONFIGURACAO, type TravaDoAssunto } from 'contratos';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { AvisoDeTrava } from '@/componentes/AvisoDeTrava';
import { esquecerUnidadeDaAba, guardarUnidade } from '@/lib/unidade-de-trabalho';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.98.2, Tarefa 4: a aba Travas das Configurações e o aviso "Travado por" nas telas. Dados fictícios.
const GESTOR: EuDaApi = {
  ...EU_EXEMPLO,
  papeis: [{ papel: 'gestor', unidadeId: 'u-gb', unidadeSigla: '2º GB' }],
  unidades: [{ id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null }, ...EU_EXEMPLO.unidades],
};
const AUXILIAR: EuDaApi = { ...GESTOR, papeis: [{ papel: 'escalante', unidadeId: 'u-gb', unidadeSigla: '2º GB' }] };
const ROTA = 'GET /api/unidades/u-gb/travas';
const livre = (podeTravar: boolean): TravaDoAssunto[] => ASSUNTOS_DA_CONFIGURACAO.map((assunto) => ({ assunto, travadoPor: null, travaPropria: false, podeTravar }));
const com = (l: TravaDoAssunto[], assunto: string, mudanca: Partial<TravaDoAssunto>) => l.map((t) => (t.assunto === assunto ? { ...t, ...mudanca } : t));

beforeEach(() => guardarUnidade('u-gb'));
afterAll(() => esquecerUnidadeDaAba());

function api(eu: EuDaApi, travas: TravaDoAssunto[], extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({ '/api/eu': { status: 200, corpo: eu }, [ROTA]: { status: 200, corpo: travas }, ...extra });
}
const interruptor = (assunto: string) => screen.getByRole('checkbox', { name: `Travar ${assunto} para as unidades de baixo` });

describe('a aba Travas das Configurações (6.98.2)', () => {
  it('lista os doze assuntos em dois blocos, com a explicação no topo', async () => {
    api(GESTOR, livre(true));
    abrir('/configuracoes?aba=travas');
    const desce = await screen.findByRole('region', { name: 'Desce para as unidades de baixo' });
    const lanca = screen.getByRole('region', { name: 'Cada unidade lança o seu' });
    expect(screen.getByText(/A trava impede as unidades de baixo de mudar o assunto/)).toBeInTheDocument();
    expect(within(desce).getAllByRole('listitem')).toHaveLength(9);
    expect(within(lanca).getAllByRole('listitem').map((l) => within(l).getByText(/^(Cotas|Voluntariado|Cronograma de instruções)$/).textContent)).toEqual(['Cotas', 'Voluntariado', 'Cronograma de instruções']);
  });

  it('o gestor trava Serviços e turnos na aba Travas: o POST leva o assunto', async () => {
    const f = api(GESTOR, livre(true), { 'POST /api/unidades/u-gb/travas': { status: 201, corpo: { id: 't1', assunto: 'servicos' } } });
    abrir('/configuracoes?aba=travas');
    await screen.findByRole('region', { name: 'Desce para as unidades de baixo' });
    await userEvent.click(interruptor('Serviços e turnos'));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-gb/travas')).toEqual({ assunto: 'servicos' }));
    await waitFor(() => expect(chamadasA(f, ROTA)).toBe(2));
  });

  it('a trava própria aparece marcada e destrava pelo DELETE', async () => {
    const f = api(GESTOR, com(livre(true), 'equipes', { travaPropria: true }), { 'DELETE /api/unidades/u-gb/travas/equipes': { status: 200, corpo: { assunto: 'equipes' } } });
    abrir('/configuracoes?aba=travas');
    await screen.findByRole('region', { name: 'Desce para as unidades de baixo' });
    expect(interruptor('Equipes')).toBeChecked();
    await userEvent.click(interruptor('Equipes'));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/unidades/u-gb/travas/equipes')).toBe(1));
  });

  it('o assunto travado de cima aparece com "Travado por" e o interruptor desabilitado', async () => {
    api(GESTOR, com(livre(true), 'servicos', { travadoPor: { unidadeId: 'u-cbmpe', rotulo: 'CBMPE' } }));
    abrir('/configuracoes?aba=travas');
    await screen.findByRole('region', { name: 'Desce para as unidades de baixo' });
    expect(screen.getByText('Travado por CBMPE')).toBeInTheDocument();
    expect(interruptor('Serviços e turnos')).toBeDisabled();
    expect(interruptor('Equipes')).toBeEnabled();
  });

  it('o auxiliar vê as travas sem poder mudar', async () => {
    api(AUXILIAR, livre(false));
    abrir('/configuracoes?aba=travas');
    await screen.findByRole('region', { name: 'Desce para as unidades de baixo' });
    for (const c of screen.getAllByRole('checkbox')) expect(c).toBeDisabled();
  });

  it('a frase de erro da API aparece (a trava repetida)', async () => {
    api(GESTOR, livre(true), { 'POST /api/unidades/u-gb/travas': { status: 409, corpo: { erro: 'Este assunto já está travado nesta unidade.' } } });
    abrir('/configuracoes?aba=travas');
    await screen.findByRole('region', { name: 'Desce para as unidades de baixo' });
    await userEvent.click(interruptor('Feriados'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Este assunto já está travado nesta unidade.');
  });
});

describe('o aviso "Travado por" (6.98.2)', () => {
  const montar = (travas: TravaDoAssunto[]) => {
    api(GESTOR, travas);
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AvisoDeTrava assunto="servicos" unidadeId="u-gb" /></QueryClientProvider>);
  };

  it('mostra quem travou e quem muda o assunto', async () => {
    montar(com(livre(true), 'servicos', { travadoPor: { unidadeId: 'u-cbmpe', rotulo: 'CBMPE' } }));
    expect(await screen.findByRole('status')).toHaveTextContent('Travado por CBMPE. Só CBMPE muda este assunto.');
  });

  it('sem trava, não mostra nada', async () => {
    montar(livre(true));
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(screen.queryByRole('status')).toBeNull();
  });
});
