import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { entrarNoModo, sairDoModo } from '@/laboratorio/modo';
import { guardarNoAparelho, ligarSomEVibracao, sincronizarSomEVibracao, somEVibracaoLigados } from '@/lib/sensacao';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.102.9, Tarefa 1: "Som e vibração" na conta. O aparelho (localStorage) é só o espelho; ao entrar vale o da conta, e o aparelho não passa o "ligado" dele para ela (6.196).
const PUT = 'PUT /api/eu/preferencias';
const ESPELHO = 'som-e-vibracao';
const ligadoNoAparelho = () => localStorage.getItem(ESPELHO) === '1';

beforeEach(() => {
  localStorage.clear();
  sairDoModo();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sairDoModo();
});

describe('ligarSomEVibracao: o aparelho e a conta', () => {
  it('liga o espelho do aparelho e grava na conta; desligar tira dos dois', async () => {
    const f = simularApi({ [PUT]: { status: 204 } });
    await ligarSomEVibracao(true);
    expect(somEVibracaoLigados()).toBe(true);
    expect(corpoEnviado(f, PUT)).toEqual({ somEVibracao: true });
    await ligarSomEVibracao(false);
    expect(somEVibracaoLigados()).toBe(false);
    expect(corpoEnviado(f, PUT)).toEqual({ somEVibracao: false });
    expect(chamadasA(f, PUT)).toBe(2);
  });

  it('devolve a promessa do pedido: recusado ou sem rede, ela falha (quem chama desfaz a chave)', async () => {
    simularApi({ [PUT]: { status: 500, corpo: { erro: 'Fora do ar.' } } });
    await expect(ligarSomEVibracao(true)).rejects.toThrow('Fora do ar.');
    simularApi({ [PUT]: 'rede' });
    await expect(ligarSomEVibracao(true)).rejects.toThrow();
  });
});

describe('sincronizarSomEVibracao: ao entrar vale o da conta', () => {
  it('Review Focus 2: a conta ligada liga o aparelho, sem pedido e sem o usuário ligar de novo', () => {
    const f = simularApi({ [PUT]: { status: 204 } });
    expect(ligadoNoAparelho()).toBe(false);
    sincronizarSomEVibracao(true);
    expect(ligadoNoAparelho()).toBe(true);
    expect(chamadasA(f, PUT)).toBe(0);
  });

  it('6.196: um aparelho com o som ligado não passa o "ligado" para a conta desligada; é o aparelho que desliga', () => {
    const f = simularApi({ [PUT]: { status: 204 } });
    guardarNoAparelho(true);
    sincronizarSomEVibracao(false);
    expect(ligadoNoAparelho()).toBe(false);
    expect(chamadasA(f, PUT)).toBe(0);
  });

  it('a resposta antiga do servidor, sem o campo, não muda nada', () => {
    const f = simularApi({ [PUT]: { status: 204 } });
    guardarNoAparelho(true);
    sincronizarSomEVibracao(undefined);
    expect(ligadoNoAparelho()).toBe(true);
    expect(chamadasA(f, PUT)).toBe(0);
  });

  it('no Laboratório (os dados do espelho de teste) nada é sincronizado nem gravado', () => {
    const f = simularApi({ [PUT]: { status: 204 } });
    entrarNoModo();
    guardarNoAparelho(true);
    sincronizarSomEVibracao(false);
    expect(ligadoNoAparelho()).toBe(true);
    expect(chamadasA(f, PUT)).toBe(0);
  });

  it('com o armazenamento bloqueado nada quebra', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    expect(() => sincronizarSomEVibracao(true)).not.toThrow();
  });
});

describe('ao entrar no sistema', () => {
  const abrirComConta = (somEVibracao: boolean) => {
    const f = simularApi({ '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, somEVibracao } }, [PUT]: { status: 204 } });
    abrir('/');
    return f;
  };

  it('Review Focus 2: a conta ligada num aparelho novo liga o aparelho', async () => {
    abrirComConta(true);
    await waitFor(() => expect(ligadoNoAparelho()).toBe(true));
  });

  it('6.196: quem entra num aparelho com o som ligado e a conta desligada continua com a conta desligada, e o aparelho passa a seguir a conta', async () => {
    guardarNoAparelho(true);
    const f = abrirComConta(false);
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() => expect(ligadoNoAparelho()).toBe(false));
    expect(chamadasA(f, PUT)).toBe(0);
  });
});

describe('a chave nas Preferências', () => {
  const abrirPreferencias = async (rotas: Parameters<typeof simularApi>[0] = {}, somEVibracao = false) => {
    const f = simularApi({ '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, somEVibracao } }, [PUT]: { status: 204 }, ...rotas });
    abrir('/configuracoes');
    const chave = await screen.findByRole('checkbox', { name: 'Som e vibração' });
    return { f, chave };
  };

  it('o texto diz que a escolha vale em todos os aparelhos em que a pessoa entrar', async () => {
    await abrirPreferencias();
    expect(screen.getByText('Vale em todos os aparelhos em que você entrar.')).toBeInTheDocument();
    expect(screen.queryByText('Vale para este aparelho.')).toBeNull();
  });

  it('ligar grava na conta e liga o aparelho; desligar grava o contrário', async () => {
    const { f, chave } = await abrirPreferencias();
    expect(chave).not.toBeChecked();
    await userEvent.click(chave);
    await waitFor(() => expect(corpoEnviado(f, PUT)).toEqual({ somEVibracao: true }));
    expect(chave).toBeChecked();
    expect(ligadoNoAparelho()).toBe(true);
    await userEvent.click(chave);
    await waitFor(() => expect(corpoEnviado(f, PUT)).toEqual({ somEVibracao: false }));
    expect(chave).not.toBeChecked();
    expect(ligadoNoAparelho()).toBe(false);
  });

  it('Review Focus 3: se a gravação é recusada, a chave volta para onde estava e o aviso de erro aparece', async () => {
    const { chave } = await abrirPreferencias({ [PUT]: { status: 500, corpo: { erro: 'Fora do ar.' } } });
    await userEvent.click(chave);
    expect(await screen.findByText('Fora do ar.')).toBeInTheDocument();
    await waitFor(() => expect(chave).not.toBeChecked());
    expect(ligadoNoAparelho()).toBe(false);
  });

  it('Review Focus 3: sem rede, desligar volta a chave para ligada', async () => {
    const { chave } = await abrirPreferencias({}, true);
    await waitFor(() => expect(chave).toBeChecked());
    simularApi({ '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, somEVibracao: true } }, [PUT]: 'rede' });
    await userEvent.click(chave);
    expect(await screen.findByText(/Sem conexão/)).toBeInTheDocument();
    await waitFor(() => expect(chave).toBeChecked());
    expect(ligadoNoAparelho()).toBe(true);
  });

  it('mostra o que a conta tem: ligada na conta, a chave vem ligada neste aparelho', async () => {
    const { chave } = await abrirPreferencias({}, true);
    await waitFor(() => expect(chave).toBeChecked());
  });
});
