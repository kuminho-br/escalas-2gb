import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { entrarNoModo, sairDoModo } from '@/laboratorio/modo';
import { guardarNoAparelho, ligarSomEVibracao, sincronizarSomEVibracao, somEVibracaoLigados } from '@/lib/sensacao';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.102.9, Tarefa 1: "Som e vibração" na conta. O aparelho (localStorage) é só o espelho; ao entrar vale o da conta; quem tinha ligado no aparelho tem a escolha gravada na conta uma vez.
const PUT = 'PUT /api/eu/preferencias';
const ESPELHO = 'som-e-vibracao';
const MARCA = 'som-e-vibracao-migrado';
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
  it('Review Focus 2: a conta ligada liga o aparelho, sem pedido e sem o usuário ligar de novo', async () => {
    const f = simularApi({ [PUT]: { status: 204 } });
    expect(ligadoNoAparelho()).toBe(false);
    expect(await sincronizarSomEVibracao(true)).toBe(true);
    expect(ligadoNoAparelho()).toBe(true);
    expect(chamadasA(f, PUT)).toBe(0);
    expect(localStorage.getItem(MARCA)).toBe('1');
  });

  it('Review Focus 1: a conta desligada, num aparelho sem nada, fica desligada e nada é gravado', async () => {
    const f = simularApi({ [PUT]: { status: 204 } });
    expect(await sincronizarSomEVibracao(false)).toBe(false);
    expect(ligadoNoAparelho()).toBe(false);
    expect(chamadasA(f, PUT)).toBe(0);
  });

  it('a migração: aparelho ligado e conta desligada grava "ligado" na conta uma vez, e o aparelho segue ligado', async () => {
    const f = simularApi({ [PUT]: { status: 204 } });
    guardarNoAparelho(true);
    expect(await sincronizarSomEVibracao(false)).toBe(true);
    expect(corpoEnviado(f, PUT)).toEqual({ somEVibracao: true });
    expect(ligadoNoAparelho()).toBe(true);
    expect(localStorage.getItem(MARCA)).toBe('1');
    // a entrada seguinte, já com a conta ligada: nada mais é gravado
    expect(await sincronizarSomEVibracao(true)).toBe(true);
    expect(chamadasA(f, PUT)).toBe(1);
  });

  it('depois da migração vale o da conta: se ela foi desligada em outro aparelho, este desliga', async () => {
    const f = simularApi({ [PUT]: { status: 204 } });
    localStorage.setItem(MARCA, '1');
    guardarNoAparelho(true);
    expect(await sincronizarSomEVibracao(false)).toBe(false);
    expect(ligadoNoAparelho()).toBe(false);
    expect(chamadasA(f, PUT)).toBe(0);
  });

  it('se a migração falha, não marca (tenta de novo na entrada seguinte) e o aparelho segue ligado', async () => {
    simularApi({ [PUT]: 'rede' });
    guardarNoAparelho(true);
    await expect(sincronizarSomEVibracao(false)).resolves.toBeUndefined();
    expect(localStorage.getItem(MARCA)).toBeNull();
    expect(ligadoNoAparelho()).toBe(true);
    const f = simularApi({ [PUT]: { status: 204 } });
    expect(await sincronizarSomEVibracao(false)).toBe(true);
    expect(chamadasA(f, PUT)).toBe(1);
    expect(localStorage.getItem(MARCA)).toBe('1');
  });

  it('a resposta antiga do servidor, sem o campo, não muda nada', async () => {
    const f = simularApi({ [PUT]: { status: 204 } });
    guardarNoAparelho(true);
    expect(await sincronizarSomEVibracao(undefined)).toBeUndefined();
    expect(ligadoNoAparelho()).toBe(true);
    expect(localStorage.getItem(MARCA)).toBeNull();
    expect(chamadasA(f, PUT)).toBe(0);
  });

  it('no Laboratório (os dados do espelho de teste) nada é sincronizado nem gravado', async () => {
    const f = simularApi({ [PUT]: { status: 204 } });
    entrarNoModo();
    guardarNoAparelho(true);
    expect(await sincronizarSomEVibracao(false)).toBeUndefined();
    expect(ligadoNoAparelho()).toBe(true);
    expect(chamadasA(f, PUT)).toBe(0);
  });

  it('com o armazenamento bloqueado nada quebra', async () => {
    simularApi({ [PUT]: { status: 204 } });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    await expect(sincronizarSomEVibracao(true)).resolves.not.toThrow();
  });
});

describe('ao entrar no sistema', () => {
  const abrirComConta = (somEVibracao: boolean | undefined, rotas: Parameters<typeof simularApi>[0] = {}) => {
    const f = simularApi({ '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, ...(somEVibracao === undefined ? {} : { somEVibracao }) } }, [PUT]: { status: 204 }, ...rotas });
    abrir('/');
    return f;
  };

  it('Review Focus 2: a conta ligada num aparelho novo liga o aparelho', async () => {
    abrirComConta(true);
    await waitFor(() => expect(ligadoNoAparelho()).toBe(true));
  });

  it('a migração acontece uma vez: reabrir o sistema não grava de novo', async () => {
    guardarNoAparelho(true);
    const f = abrirComConta(false);
    await waitFor(() => expect(chamadasA(f, PUT)).toBe(1));
    expect(corpoEnviado(f, PUT)).toEqual({ somEVibracao: true });
    await waitFor(() => expect(localStorage.getItem(MARCA)).toBe('1'));
    cleanup();
    // a conta já vem ligada do servidor, como viria na segunda entrada
    const g = abrirComConta(true);
    await screen.findByRole('heading', { level: 1 });
    expect(chamadasA(g, PUT)).toBe(0);
    expect(ligadoNoAparelho()).toBe(true);
  });

  it('a conta desligada, num aparelho que nunca ligou, não liga nada', async () => {
    const f = abrirComConta(false);
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() => expect(localStorage.getItem(MARCA)).toBe('1'));
    expect(ligadoNoAparelho()).toBe(false);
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
