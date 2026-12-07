import type { MeuPedidoDaFicha } from 'contratos';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// 6.116 e 6.127: o aviso na tela inicial "Sua atualização da ficha foi analisada." fica até o último "Ciente" nos campos decididos (abrir "Minha ficha" não o tira mais). Nomes fictícios.
const transicao = vi.hoisted(() => ({ atual: { fase: 'parada', entrando: false, cartoes: true } as { fase: string; entrando: boolean; cartoes: boolean } }));
vi.mock('@/lib/transicao-login/armazem', async (importar) => ({ ...(await importar<typeof import('@/lib/transicao-login/armazem')>()), useTransicao: () => transicao.atual }));

const PEDIDO: MeuPedidoDaFicha = {
  secoesEditaveis: ['identificacao', 'contato', 'dados_pessoais', 'habilitacoes'],
  aguardando: null,
  ultimo: { id: 'p0', situacao: 'concluido', pedidoEm: '2026-12-01', concluidoEm: '2026-12-03', campos: [{ id: 'c1', secao: 'contato', campo: 'telefone', pedido: '(81) 92222-2222', atual: '(81) 92222-2222', noPedido: null, situacao: 'aprovado', motivo: null, decididoEm: '2026-12-03', emAnalise: null, cienteEm: null }] },
  analisadoNaoVisto: true,
};
const FICHA = {
  postoGrad: 'SD', nomeGuerra: 'ANDRADE', nomeCompleto: 'João da Silva Andrade', matricula: '100001-1', telefone: null, email: null, sexo: null, nascimento: null, cpf: null, rgFuncional: null,
  endereco: { cep: null, logradouro: null, numero: null, complemento: null, bairro: null, cidade: null, uf: null }, comportamento: null, comportamentoBoletim: null, situacao: null,
  motorista: false, cnh: [], cnhPorHierarquia: [], voluntarioPjes: false, funcao: null, abonoPermanencia: false,
};

afterEach(() => {
  transicao.atual = { fase: 'parada', entrando: false, cartoes: true };
});

describe('o aviso da ficha analisada na tela inicial', () => {
  it('com o resultado ainda não visto, a tela inicial diz "Sua atualização da ficha foi analisada." e leva à Minha ficha', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/eu/ficha/pedido': { status: 200, corpo: PEDIDO } });
    abrir('/');
    const aviso = await screen.findByText(/Sua atualização da ficha foi analisada\./);
    expect(aviso.closest('p')).toHaveAttribute('role', 'status');
    expect(screen.getByRole('link', { name: 'Ver em Minha ficha' })).toHaveAttribute('href', '/minha-ficha');
  });

  it('sem resultado novo (ou sem pedido), não há aviso', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/eu/ficha/pedido': { status: 200, corpo: { ...PEDIDO, analisadoNaoVisto: false } } });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() => expect(screen.queryByText(/Sua atualização da ficha foi analisada/)).toBeNull());
  });

  it('conta sem militar (a API responde 404): nada aparece e a tela inicial segue', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/eu/ficha/pedido': { status: 404, corpo: { erro: 'Esta conta não é de um militar.' } } });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText(/Sua atualização da ficha foi analisada/)).toBeNull();
  });

  it('o aviso NÃO some só por abrir "Minha ficha" (nenhuma chamada de "visto"), e some depois do último "Ciente"', async () => {
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/eu/ficha/pedido': { status: 200, corpo: PEDIDO },
      'GET /api/eu/ficha': { status: 200, corpo: FICHA },
      'POST /api/eu/ficha/pedido/campos/c1/ciente': { status: 204 },
    });
    // depois do "Ciente" no único campo decidido, o servidor devolve o pedido sem o aviso
    const padrao = f.getMockImplementation()!;
    let ciente = false;
    f.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      if ((init?.method ?? 'GET') === 'POST' && url.includes('/c1/ciente')) ciente = true;
      if (ciente && (init?.method ?? 'GET') === 'GET' && new URL(url, 'http://localhost').pathname === '/api/eu/ficha/pedido') {
        const depois: MeuPedidoDaFicha = { ...PEDIDO, analisadoNaoVisto: false, ultimo: { ...PEDIDO.ultimo!, campos: [{ ...PEDIDO.ultimo!.campos[0]!, cienteEm: '2026-12-06' }] } };
        return new Response(JSON.stringify(depois), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return padrao(entrada, init);
    });
    const roteador = abrir('/');
    await userEvent.click(await screen.findByRole('link', { name: 'Ver em Minha ficha' }));
    await screen.findByRole('heading', { level: 1, name: 'Minha ficha' });
    await screen.findByRole('region', { name: 'Seu pedido' });
    expect(chamadasA(f, 'POST /api/eu/ficha/pedido/visto')).toBe(0);
    // volta à tela inicial sem dar ciente: o aviso continua lá
    await act(() => roteador.navigate({ to: '/' }));
    await screen.findByRole('navigation', { name: 'Módulos' });
    expect(await screen.findByText(/Sua atualização da ficha foi analisada\./)).toBeInTheDocument();
    // dá o "Ciente" no campo e volta: o aviso saiu
    await userEvent.click(screen.getByRole('link', { name: 'Ver em Minha ficha' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ciente: Telefone aprovado' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/eu/ficha/pedido/campos/c1/ciente')).toBe(1));
    await act(() => roteador.navigate({ to: '/' }));
    await screen.findByRole('navigation', { name: 'Módulos' });
    await waitFor(() => expect(screen.queryByText(/Sua atualização da ficha foi analisada/)).toBeNull());
  });

  it('com campos decididos ainda sem "Ciente" (analisadoNaoVisto), o aviso fica; com todos já com ciente, não há aviso', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/eu/ficha/pedido': { status: 200, corpo: PEDIDO } });
    abrir('/');
    expect(await screen.findByText(/Sua atualização da ficha foi analisada\./)).toBeInTheDocument();
    cleanup();
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/eu/ficha/pedido': { status: 200, corpo: { ...PEDIDO, analisadoNaoVisto: false } } });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() => expect(screen.queryByText(/Sua atualização da ficha foi analisada/)).toBeNull());
  });
});
