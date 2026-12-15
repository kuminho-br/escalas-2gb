import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CABECALHO_DA_CHAVE, type HorarioDaGuarnicao, type Ocorrencia, type ServicoDeOcorrencias } from 'contratos';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { navegador, pedir } from '@/api/cliente';
import type { ItemDaFila } from '@/lib/fila-sem-sinal';
import { abrir, chamadasA } from './apoio';
import { ABT101, ACIONADA, apiDeOcorrencias, DE_SERVICO, EM_ANDAMENTO, empenho, FINALIZADA, GUARNICOES, noCelular, noDiaDoServico, PODE_NADA, quando, servico, SOLDADO } from './apoio-ocorrencias';

// 6.210.5, Task 3: o envio da fila sem sinal. O chefe da ABT 101 toca os horários; sem sinal, o toque fica guardado no aparelho, com a hora do toque, e segue na ordem, com a chave, quando o sinal volta.
noDiaDoServico();

const CHEFE = { ...SOLDADO, militar: { matricula: '100003-3', postoGrad: '2º SGT', nomeGuerra: 'BARRETO' } };
const PODE_DA_GUARNICAO: Ocorrencia['pode'] = { ...PODE_NADA, andamento: true, encerramento: true, anular: true };
const HORARIOS = 'POST /api/empenhos/e-abt101/horarios';
const CHAVE_DA_FILA = 'fila-sem-sinal:u1';

function minha(tempos: Partial<Record<HorarioDaGuarnicao, string>> = { saiu_do_quartel: quando('17h36'), chegou_ao_local: quando('17h51') }): Ocorrencia {
  return { ...EM_ANDAMENTO, pode: PODE_DA_GUARNICAO, empenhos: [empenho('e-abt101', ABT101, quando('17h34'), tempos), { ...EM_ANDAMENTO.empenhos[1]!, podeMarcar: false, podeAjustar: false }] };
}
const doChefe = (o: Ocorrencia = minha()): ServicoDeOcorrencias =>
  servico({ eu: DE_SERVICO, ocorrencias: [{ ...ACIONADA, pode: PODE_NADA }, o, { ...FINALIZADA, pode: PODE_NADA }], guarnicoes: GUARNICOES.map((g) => ({ ...g, podeBaixar: g.id === ABT101.id })) });

let onLine = true;
let espiaDoSinal: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  localStorage.clear();
  onLine = true;
  espiaDoSinal = vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => onLine);
});
afterEach(() => {
  // o TanStack Query guarda o "sem rede" de uma vez para o processo todo (ele ouve estes eventos): sem avisar que voltou, o teste seguinte nasce pausado
  onLine = true;
  window.dispatchEvent(new Event('online'));
  espiaDoSinal.mockRestore();
  localStorage.clear();
});

const semSinal = () => {
  onLine = false;
  window.dispatchEvent(new Event('offline'));
};
const comSinal = () =>
  act(() => {
    onLine = true;
    window.dispatchEvent(new Event('online'));
  });
function abrirNoCelular(s = doChefe()) {
  noCelular();
  const api = apiDeOcorrencias(s, { [HORARIOS]: { status: 200, corpo: minha() } }, CHEFE);
  abrir('/ocorrencias');
  return api;
}
const guardados = (): ItemDaFila[] => JSON.parse(localStorage.getItem(CHAVE_DA_FILA) ?? '[]');
const posts = (f: ReturnType<typeof apiDeOcorrencias>['f']) =>
  f.mock.calls
    .filter(([, init]) => (init?.method ?? 'GET') === 'POST' && String((init as RequestInit).body).includes('horario'))
    .map(([, init]) => ({ corpo: JSON.parse(String((init as RequestInit).body)) as { horario: string; em: string }, chave: ((init as RequestInit).headers as Record<string, string>)[CABECALHO_DA_CHAVE] }));
// depois de um toque o botão seguinte fica desligado uns 2 s (o toque duplo não o grava também): espera ele ligar
const tocar = async (nome: string) => {
  const botao = await screen.findByRole('button', { name: nome });
  await waitFor(() => expect(botao).toBeEnabled(), { timeout: 4000 });
  await userEvent.click(botao);
};
/** O fetch com uma resposta trocada para os pedidos que casam; os outros seguem pela API de mentira. */
function trocarResposta(f: ReturnType<typeof apiDeOcorrencias>['f'], quando_: (init: RequestInit | undefined, n: number) => Response | 'rede' | null) {
  let n = 0;
  const inicial = f.getMockImplementation()!;
  vi.stubGlobal('fetch', vi.fn(async (e: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof e === 'string' ? e : e instanceof URL ? e.href : e.url;
    if (new URL(url, 'http://localhost').pathname === '/api/empenhos/e-abt101/horarios' && (init?.method ?? 'GET') === 'POST') {
      const r = quando_(init, ++n);
      if (r === 'rede') throw new TypeError('Failed to fetch');
      if (r) return r;
    }
    return inicial(e, init);
  }));
  return () => n;
}
const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });

describe('sem sinal, o registro continua', () => {
  it('o toque fica guardado com a hora do toque, aparece na tela e não vai ao servidor', async () => {
    const api = abrirNoCelular();
    await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    semSinal();
    await tocar('Saiu do local 18h52');
    await waitFor(() => expect(guardados()).toHaveLength(1));
    expect(guardados()[0]).toMatchObject({ recusa: null, acao: { tipo: 'horario', empenhoId: 'e-abt101', corpo: { horario: 'saiu_do_local', em: new Date(quando('18h52')).toISOString() } } });
    expect(chamadasA(api.f, HORARIOS)).toBe(0);
    // a tela mostra o toque (o servidor mais o que falta enviar) e o botão seguinte
    expect(await screen.findByRole('button', { name: 'Chegou no zero 18h52' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Horários da ABT 101' })).toHaveTextContent('Saiu do local 18h52');
  });

  it('quando o sinal volta, os itens seguem na ordem e com a chave; a fila esvazia e o aviso diz que está tudo enviado', async () => {
    const api = abrirNoCelular();
    await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    semSinal();
    await tocar('Saiu do local 18h52');
    await tocar('Chegou no zero 18h52');
    await waitFor(() => expect(guardados()).toHaveLength(2));
    const chaves = guardados().map((i) => i.chave);
    comSinal();
    await waitFor(() => expect(posts(api.f)).toHaveLength(2));
    expect(posts(api.f).map((p) => p.corpo.horario)).toEqual(['saiu_do_local', 'chegou_no_zero']);
    expect(posts(api.f).map((p) => p.chave)).toEqual(chaves);
    await waitFor(() => expect(guardados()).toHaveLength(0));
    expect(await screen.findByText('Tudo enviado.')).toBeInTheDocument();
  });

  it('com a fila cheia, a ação feita com sinal vai atrás dos itens, e nada passa na frente', async () => {
    const api = abrirNoCelular();
    await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    // o primeiro envio demora; o segundo toque é feito com sinal e tem de esperar atrás do primeiro
    let solta!: () => void;
    const presa = new Promise<void>((r) => (solta = r));
    const inicial = api.f.getMockImplementation()!;
    let n = 0;
    vi.stubGlobal('fetch', vi.fn(async (e: RequestInfo | URL, init?: RequestInit) => {
      if (String(e).includes('/horarios') && init?.method === 'POST' && ++n === 1) await presa;
      return inicial(e, init);
    }));
    semSinal();
    await tocar('Saiu do local 18h52');
    await waitFor(() => expect(guardados()).toHaveLength(1));
    onLine = true;
    await tocar('Chegou no zero 18h52');
    await waitFor(() => expect(guardados()).toHaveLength(2));
    expect(n).toBeLessThanOrEqual(1);
    solta();
    await waitFor(() => expect(guardados()).toHaveLength(0));
    expect(vi.mocked(fetch).mock.calls.filter(([, i]) => i?.method === 'POST').map(([, i]) => JSON.parse(String(i!.body)).horario)).toEqual(['saiu_do_local', 'chegou_no_zero']);
  });

  it('a resposta perdida (o prazo estourou) volta para a fila com a MESMA chave', async () => {
    const api = abrirNoCelular();
    await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    const chamadas = trocarResposta(api.f, (_, n) => (n === 1 ? 'rede' : null));
    await tocar('Saiu do local 18h52');
    await waitFor(() => expect(guardados()).toHaveLength(1));
    const chave = guardados()[0]!.chave;
    expect(chamadas()).toBe(1);
    await tocar('Chegou no zero 18h52');
    // sem sinal (o último envio falhou por conexão): o toque seguinte só se guarda
    expect(chamadas()).toBe(1);
    expect(guardados().map((i) => i.acao.tipo)).toEqual(['horario', 'horario']);
    comSinal();
    await waitFor(() => expect(guardados()).toHaveLength(0));
    const enviados = vi.mocked(fetch).mock.calls.filter(([, i]) => i?.method === 'POST').map(([, i]) => (i!.headers as Record<string, string>)[CABECALHO_DA_CHAVE]);
    expect(enviados[0]).toBe(chave);
  });

  it('a recusa na chegada vai para "Não entraram", com a frase, e os seguintes continuam saindo', async () => {
    const api = abrirNoCelular();
    await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    semSinal();
    await tocar('Saiu do local 18h52');
    await tocar('Chegou no zero 18h52');
    await waitFor(() => expect(guardados()).toHaveLength(2));
    trocarResposta(api.f, (_, n) => (n === 1 ? json(409, { erro: 'Este horário já foi registrado.' }) : null));
    comSinal();
    await waitFor(() => expect(guardados().filter((i) => !i.recusa)).toHaveLength(0));
    const recusados = guardados().filter((i) => i.recusa);
    expect(recusados).toHaveLength(1);
    expect(recusados[0]).toMatchObject({ recusa: 'Este horário já foi registrado.', acao: { corpo: { horario: 'saiu_do_local' } } });
    expect(vi.mocked(fetch).mock.calls.filter(([, i]) => i?.method === 'POST')).toHaveLength(2);
  });

  it('o 401 para o envio e não apaga a fila; depois de entrar de novo, ela segue', async () => {
    const ir = vi.spyOn(navegador, 'ir').mockImplementation(() => {});
    const api = abrirNoCelular();
    await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    semSinal();
    await tocar('Saiu do local 18h52');
    await waitFor(() => expect(guardados()).toHaveLength(1));
    trocarResposta(api.f, () => json(401, { erro: 'Entre no sistema para continuar.' }));
    comSinal();
    await waitFor(() => expect(ir).toHaveBeenCalledWith(expect.stringContaining('/entrar?sessao=terminou')));
    expect(guardados()).toHaveLength(1);
    expect(guardados()[0]!.recusa).toBeNull();
  });

  it('outra pessoa no mesmo aparelho nunca envia a fila de quem saiu', async () => {
    const dela: ItemDaFila = { chave: '0f8b1c1e-6c1a-4a7e-9d2b-1a2b3c4d5e6f', feitoEm: quando('18h40'), recusa: null, acao: { tipo: 'horario', empenhoId: 'e-abt101', corpo: { horario: 'saiu_do_local', em: quando('18h40') } } };
    localStorage.setItem('fila-sem-sinal:outra-pessoa', JSON.stringify([dela]));
    const api = abrirNoCelular();
    await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    comSinal();
    await new Promise((r) => setTimeout(r, 100));
    expect(chamadasA(api.f, HORARIOS)).toBe(0);
    expect(JSON.parse(localStorage.getItem('fila-sem-sinal:outra-pessoa')!)).toHaveLength(1);
  });

  it('desfazer um toque guardado tira o item, sem chamar a API', async () => {
    const api = abrirNoCelular();
    await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    semSinal();
    await tocar('Saiu do local 18h52');
    await waitFor(() => expect(guardados()).toHaveLength(1));
    await userEvent.click(within(await screen.findByRole('status')).getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(guardados()).toHaveLength(0));
    expect(chamadasA(api.f, HORARIOS)).toBe(0);
    expect(chamadasA(api.f, 'DELETE /api/empenhos/e-abt101/horarios/saiu_do_local')).toBe(0);
    expect(await screen.findByRole('button', { name: 'Saiu do local 18h52' })).toBeInTheDocument();
  });

  it('com sinal e a fila vazia, o pedido sai na hora e leva a chave', async () => {
    const api = abrirNoCelular();
    await tocar('Saiu do local 18h52');
    await waitFor(() => expect(posts(api.f)).toHaveLength(1));
    expect(posts(api.f)[0]!.chave).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(guardados()).toHaveLength(0);
  });
});

describe('o que não entra na fila', () => {
  it('"Assumir o despacho" sem sinal avisa, e não grava', async () => {
    const api = apiDeOcorrencias(servico({ eu: DE_SERVICO }), { 'POST /api/ocorrencias/despacho/assumir': { status: 200, corpo: DE_SERVICO } });
    abrir('/ocorrencias');
    const botao = await screen.findByRole('button', { name: 'Assumir o despacho' });
    semSinal();
    await userEvent.click(botao);
    expect(await screen.findByText('Sem sinal. Tente de novo quando o sinal voltar.')).toBeInTheDocument();
    expect(chamadasA(api.f, 'POST /api/ocorrencias/despacho/assumir')).toBe(0);
    expect(guardados()).toHaveLength(0);
  });
});

describe('o prazo do envio', () => {
  it('sem resposta no prazo, o pedido falha como a falta de conexão (status 0), e leva os cabeçalhos pedidos', async () => {
    let cabecalhos: unknown;
    vi.stubGlobal('fetch', (_: unknown, init: RequestInit) => {
      cabecalhos = init.headers;
      return new Promise((_ok, rej) => init.signal!.addEventListener('abort', () => rej(new DOMException('tempo', 'TimeoutError'))));
    });
    await expect(pedir('POST', '/api/x', {}, { prazoMs: 30, cabecalhos: { [CABECALHO_DA_CHAVE]: 'k' } })).rejects.toMatchObject({ status: 0 });
    expect(cabecalhos).toEqual({ 'Content-Type': 'application/json', [CABECALHO_DA_CHAVE]: 'k' });
  });
});
