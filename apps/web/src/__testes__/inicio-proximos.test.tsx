import { screen, waitFor, within } from '@testing-library/react';
import type { MeuServico } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.55 e 6.102.1: os próximos serviços na tela inicial, numa faixa logo abaixo do alto. Nomes e datas fictícios.
const transicao = vi.hoisted(() => ({ atual: { fase: 'parada', entrando: false, cartoes: true } as { fase: string; entrando: boolean; cartoes: boolean } }));
vi.mock('@/lib/transicao-login/armazem', async (importar) => ({ ...(await importar<typeof import('@/lib/transicao-login/armazem')>()), useTransicao: () => transicao.atual }));

const ROTA = 'GET /api/eu/proximos-servicos';
const servico = (data: string, extra: Partial<MeuServico> = {}): MeuServico => ({
  alocacaoId: `a-${data}-${extra.inicio ?? '07:00'}`, data, inicio: '07:00', fim: '19:00', servico: 'Pronto', cor: '#2F8F5B', turno: 'B', escala: 'Ordinário', unidadeSigla: '1ª SB', unidadeId: 'u-1sb', estado: 'publicada', emRetificacao: false, dosOficiais: false,
  guarnicao: 'ABT', funcao: 'Combatente', composicao: [
    { patente: 'SD', nomeGuerra: 'ANDRADE', funcao: 'Combatente', eu: true },
    { patente: '3º SGT', nomeGuerra: 'COLEGA', funcao: 'Motorista', eu: false },
  ], ...extra,
});
const abrirComServicos = async (servicos: MeuServico[]) => {
  simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA]: { status: 200, corpo: { servicos } } });
  abrir('/');
  return screen.findByRole('heading', { level: 1 });
};

describe('os próximos serviços na tela inicial', () => {
  afterEach(() => {
    transicao.atual = { fase: 'parada', entrando: false, cartoes: true };
  });

  it('os cartões ficam fora da foto, logo abaixo do alto e antes dos módulos', async () => {
    const titulo = await abrirComServicos([servico('2026-11-26'), servico('2026-11-27', { inicio: '19:00', fim: '07:00', turno: 'A' })]);
    const faixa = titulo.closest<HTMLElement>('[data-faixa-boas-vindas]')!;
    const area = await screen.findByRole('region', { name: 'Seus próximos serviços' });
    expect(within(within(area).getByRole('list')).getAllByRole('listitem')).toHaveLength(2);
    expect(faixa.contains(area)).toBe(false);
    expect(faixa.compareDocumentPosition(area) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(area.compareDocumentPosition(screen.getByRole('navigation', { name: 'Módulos' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('sem serviço, a faixa diz que não há nenhum marcado', async () => {
    await abrirComServicos([]);
    expect(await screen.findByText('Nenhum serviço marcado para você.')).toBeInTheDocument();
  });

  it('conta que não é de militar (404): nada da área aparece, sem mensagem, e o resto da tela segue igual', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA]: { status: 404, corpo: { erro: 'Esta conta não é de um militar.' } } });
    abrir('/');
    const titulo = await screen.findByRole('heading', { level: 1 });
    await screen.findByRole('navigation', { name: 'Módulos' });
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText('Seus próximos serviços')).toBeNull();
    expect(screen.queryByText('Nenhum serviço marcado para você.')).toBeNull();
    expect(titulo).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('erro da API: nada da área aparece, e a tela inicial não quebra', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA]: { status: 500, corpo: { erro: 'falhou' } } });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    await screen.findByRole('navigation', { name: 'Módulos' });
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText('Seus próximos serviços')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('falha de rede: o mesmo, nada aparece', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA]: 'rede' });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText('Seus próximos serviços')).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Módulos' })).toBeInTheDocument();
  });

  it('na chegada pela animação do login, os cartões entram no afastamento, depois da saudação (o data-chegada dos cartões)', async () => {
    transicao.atual = { fase: 'afastando', entrando: false, cartoes: false };
    const titulo = await abrirComServicos([servico('2026-11-26')]);
    const area = await screen.findByRole('region', { name: 'Seus próximos serviços' });
    expect(titulo.closest('[data-chegada]')).toHaveAttribute('data-chegada', 'escondida');
    expect(area.closest('[data-chegada]')).toHaveAttribute('data-chegada', 'escondida');
    expect(area.closest('[data-chegada]')).not.toBe(titulo.closest('[data-chegada]'));
  });
});
