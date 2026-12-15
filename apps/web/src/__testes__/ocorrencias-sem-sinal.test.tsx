import { focusManager } from '@tanstack/react-query';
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
  const api = apiDeOcorrencias(s, { [HORARIOS]: { status: 200, corpo: minha() }, 'DELETE /api/empenhos/e-abt101/horarios/saiu_do_local': { status: 200, corpo: minha() } }, CHEFE);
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
    await userEvent.click(within((await screen.findByText('Saiu do local às 18h52.')).closest('p')!).getByRole('button', { name: 'Desfazer' }));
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
    // a 6.212 pede a confirmação antes de assumir
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Assumir' }));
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

// ---- as telas (Task 4): a faixa, o selo "Não enviado" e a lista do que falta enviar, como no mockup aprovado ----
const naTelaGrande = () =>
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: !consulta.includes('max-width'), media: consulta, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
  }));
const item = (acao: ItemDaFila['acao'], feitoEm = quando('18h53'), extra: Partial<ItemDaFila> = {}): ItemDaFila => ({ chave: crypto.randomUUID(), feitoEm, acao, recusa: null, ...extra });
const ANDAMENTO = item({ tipo: 'andamento', ocorrenciaId: 'o-andamento', corpo: { id: 'a-pendente', quando: quando('18h49'), situacao: 'Rescaldo terminado.' } }, quando('18h49'));
const TOQUE = item({ tipo: 'horario', empenhoId: 'e-abt101', corpo: { horario: 'saiu_do_local', em: quando('18h46') } }, quando('18h46'));
const deixarGuardado = (...itens: ItemDaFila[]) => localStorage.setItem(CHAVE_DA_FILA, JSON.stringify(itens));
const abrirNoComputador = (s = servico()) => {
  naTelaGrande();
  const api = apiDeOcorrencias(s, { [HORARIOS]: { status: 200, corpo: minha() } });
  abrir('/ocorrencias');
  return api;
};

describe('as telas mostram o que falta enviar', () => {
  it('a faixa diz quantos registros estão guardados e leva à lista', async () => {
    deixarGuardado(ANDAMENTO, TOQUE);
    semSinal();
    abrirNoComputador();
    const faixa = await screen.findByText(/2 registros guardados neste aparelho\. Seguem sozinhos quando o sinal voltar\./);
    expect(faixa.closest('[role="status"]')).toHaveTextContent('Sem sinal.');
    expect(screen.getByRole('button', { name: 'Ver o que falta enviar' })).toBeInTheDocument();
  });

  it('sem nada guardado, a faixa diz que dá para continuar', async () => {
    semSinal();
    abrirNoComputador();
    expect(await screen.findByText('Você pode continuar: o que registrar fica guardado neste aparelho e segue sozinho quando o sinal voltar.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver o que falta enviar' })).not.toBeInTheDocument();
  });

  it('o cartão, o detalhe e a linha do tempo mostram "Não enviado"', async () => {
    deixarGuardado(ANDAMENTO);
    semSinal();
    abrirNoComputador();
    const cartao = await screen.findByRole('button', { name: /Incêndio em residência/ });
    expect(within(cartao).getByText('Não enviado')).toBeInTheDocument();
    // a outra ocorrência não tem nada guardado
    expect(within(screen.getByRole('button', { name: /Incêndio em vegetação/ })).queryByText('Não enviado')).not.toBeInTheDocument();
    await userEvent.click(cartao);
    const detalhe = await screen.findByRole('heading', { level: 2, name: 'Incêndio em residência' });
    expect(within(detalhe.closest('header')!).getByText('Não enviado')).toBeInTheDocument();
    const linha = screen.getByText('Rescaldo terminado.').closest('li')!;
    expect(within(linha).getByText('Não enviado')).toBeInTheDocument();
    // o andamento já gravado não leva o selo
    expect(within(screen.getByText('Fogo controlado.').closest('li')!).queryByText('Não enviado')).not.toBeInTheDocument();
  });

  it('a lista mostra a hora do toque, o que foi feito e "Tentar agora" (desligado sem sinal)', async () => {
    deixarGuardado(ANDAMENTO, TOQUE);
    semSinal();
    abrirNoComputador();
    await userEvent.click(await screen.findByRole('button', { name: 'Ver o que falta enviar' }));
    const janela = await screen.findByRole('dialog', { name: '2 para enviar' });
    expect(janela).toHaveTextContent('Guardados neste aparelho. Seguem sozinhos, na ordem, quando o sinal voltar. Não feche o aplicativo antes disso.');
    const linhas = within(janela).getAllByRole('listitem');
    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toHaveTextContent('18h49');
    expect(linhas[0]).toHaveTextContent('Andamento na ocorrência Incêndio em residência, Caruaru');
    expect(linhas[0]).toHaveTextContent('Esperando sinal');
    expect(linhas[1]).toHaveTextContent('18h46');
    expect(linhas[1]).toHaveTextContent('ABT 101: "Saiu do local" na ocorrência Incêndio em residência, Caruaru');
    expect(janela).toHaveTextContent('Cada registro leva a hora do toque, e não a hora do envio.');
    expect(within(janela).getByRole('button', { name: 'Tentar agora' })).toBeDisabled();
  });

  it('a recusa fica em "Não entraram", com a frase da API, e "Tirar da lista" a remove', async () => {
    deixarGuardado({ ...ANDAMENTO, recusa: 'Reabra a ocorrência para atualizar o andamento.' });
    abrirNoComputador();
    await userEvent.click(await screen.findByRole('button', { name: 'Ver o que falta enviar' }));
    const janela = await screen.findByRole('dialog');
    expect(within(janela).getByRole('heading', { name: 'Não entraram' })).toBeInTheDocument();
    expect(janela).toHaveTextContent('Reabra a ocorrência para atualizar o andamento.');
    expect(janela).toHaveTextContent('Andamento na ocorrência Incêndio em residência, Caruaru');
    await userEvent.click(within(janela).getByRole('button', { name: /Tirar da lista/ }));
    await waitFor(() => expect(guardados()).toHaveLength(0));
    // sem nada mais a dizer do sinal, a faixa e a lista se vão
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('o celular do chefe mostra "2 para enviar" e depois "Tudo enviado"', async () => {
    const api = abrirNoCelular();
    await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    expect(await screen.findByText('Tudo enviado')).toBeInTheDocument();
    semSinal();
    await tocar('Saiu do local 18h52');
    await tocar('Chegou no zero 18h52');
    expect(await screen.findByRole('button', { name: '2 para enviar' })).toBeInTheDocument();
    expect(screen.getByText(/2 registros guardados neste aparelho/)).toBeInTheDocument();
    comSinal();
    await waitFor(() => expect(posts(api.f)).toHaveLength(2));
    await waitFor(() => expect(guardados()).toHaveLength(0));
    expect(await screen.findByText('Tudo enviado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /para enviar/ })).not.toBeInTheDocument();
  });

  it('sem sinal, a faixa substitui o aviso de tela velha', async () => {
    deixarGuardado(TOQUE);
    // o envio falha por conexão: sem sinal, mesmo com o navegador dizendo que está online
    naTelaGrande();
    const api = apiDeOcorrencias(servico(), { [HORARIOS]: 'rede' });
    abrir('/ocorrencias');
    await screen.findByText(/Sem sinal\./);
    api.rotas['GET /api/ocorrencias/servico'] = 'rede';
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(chamadasA(api.f, 'GET /api/ocorrencias/servico')).toBeGreaterThan(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/Não deu para atualizar agora/)).not.toBeInTheDocument();
    expect(screen.getByText(/Sem sinal\./)).toBeInTheDocument();
    focusManager.setFocused(undefined);
  });
});

describe('o que a revisão pediu', () => {
  const EM_VOO = 'fila-sem-sinal:u1:em-voo';
  const emVoo = (): ItemDaFila[] => JSON.parse(localStorage.getItem(EM_VOO) ?? '[]');

  it('desfazer um toque que já está saindo não o tira da fila: o desfazer vai atrás dele', async () => {
    const api = abrirNoCelular();
    await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    let solta!: () => void;
    const presa = new Promise<void>((r) => (solta = r));
    const inicial = api.f.getMockImplementation()!;
    vi.stubGlobal('fetch', vi.fn(async (e: RequestInfo | URL, init?: RequestInit) => {
      if (String(e).includes('/horarios') && init?.method === 'POST') await presa;
      return inicial(e, init);
    }));
    semSinal();
    await tocar('Saiu do local 18h52');
    await waitFor(() => expect(guardados()).toHaveLength(1));
    comSinal();
    // o toque está saindo (a resposta demora): o "Desfazer" não pode apagar o item da lista
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.filter(([, i]) => i?.method === 'POST')).toHaveLength(1));
    await userEvent.click(within((await screen.findByText('Saiu do local às 18h52.')).closest('p')!).getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(guardados().map((i) => i.acao.tipo)).toEqual(['horario', 'desfazer']));
    solta();
    await waitFor(() => expect(guardados()).toHaveLength(0));
    const chamadas = vi.mocked(fetch).mock.calls.filter(([, i]) => i?.method === 'POST' || i?.method === 'DELETE').map(([, i]) => i!.method);
    expect(chamadas).toEqual(['POST', 'DELETE']);
  });

  it('a ação enviada na hora fica guardada enquanto espera a resposta, e sai de lá quando ela chega', async () => {
    const api = abrirNoCelular();
    await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    let solta!: () => void;
    const presa = new Promise<void>((r) => (solta = r));
    const inicial = api.f.getMockImplementation()!;
    vi.stubGlobal('fetch', vi.fn(async (e: RequestInfo | URL, init?: RequestInit) => {
      if (String(e).includes('/horarios') && init?.method === 'POST') await presa;
      return inicial(e, init);
    }));
    await tocar('Saiu do local 18h52');
    await waitFor(() => expect(emVoo()).toHaveLength(1));
    expect(emVoo()[0]).toMatchObject({ acao: { tipo: 'horario', corpo: { horario: 'saiu_do_local' } } });
    // a fila (o que vai ser reenviado) ainda não tem nada: só o que está no ar
    expect(guardados()).toHaveLength(0);
    solta();
    await waitFor(() => expect(emVoo()).toHaveLength(0));
  });

  it('o que estava no ar quando o aplicativo fechou volta para a fila, com a mesma chave, e segue', async () => {
    const perdido = item({ tipo: 'horario', empenhoId: 'e-abt101', corpo: { horario: 'saiu_do_local', em: quando('18h46') } }, quando('18h46'));
    localStorage.setItem(EM_VOO, JSON.stringify([perdido]));
    const api = abrirNoCelular();
    await waitFor(() => expect(posts(api.f)).toHaveLength(1));
    expect(posts(api.f)[0]!.chave).toBe(perdido.chave);
    await waitFor(() => expect(emVoo()).toHaveLength(0));
    expect(guardados()).toHaveLength(0);
  });

  it('um item que o servidor devolve sempre com erro vai para "Não entraram" depois de três tentativas, e os seguintes seguem', async () => {
    deixarGuardado(TOQUE, ANDAMENTO);
    naTelaGrande();
    const api = apiDeOcorrencias(servico(), { [HORARIOS]: { status: 500, corpo: { erro: 'Erro interno.' } }, 'POST /api/ocorrencias/o-andamento/andamentos': { status: 200, corpo: minha() } });
    abrir('/ocorrencias');
    for (let i = 0; i < 3; i++) {
      await waitFor(() => expect(posts(api.f)).toHaveLength(i + 1));
      await waitFor(() => expect(guardados()[0]!.falhas).toBe(i + 1));
      comSinal();
    }
    await waitFor(() => expect(guardados().filter((x) => x.recusa)).toHaveLength(1));
    expect(guardados().find((x) => x.recusa)!.recusa).toMatch(/não conseguiu gravar/);
    // o seguinte (o andamento) foi enviado depois que o primeiro saiu do caminho
    await waitFor(() => expect(guardados().filter((x) => !x.recusa)).toHaveLength(0));
  });

  it('o item guardado há mais de 7 dias não é enviado: vai para "Não entraram" (a chave do servidor já foi apagada)', async () => {
    const velho = item({ tipo: 'horario', empenhoId: 'e-abt101', corpo: { horario: 'saiu_do_local', em: quando('18h46') } }, new Date(Date.now() - 8 * 86_400_000).toISOString());
    deixarGuardado(velho);
    const api = abrirNoCelular();
    await waitFor(() => expect(guardados()[0]?.recusa).toMatch(/mais de 7 dias/));
    expect(posts(api.f)).toHaveLength(0);
  });

  it('os "Tirar da lista" dizem qual registro tiram', async () => {
    deixarGuardado({ ...ANDAMENTO, recusa: 'Reabra a ocorrência para atualizar o andamento.' });
    abrirNoComputador();
    await userEvent.click(await screen.findByRole('button', { name: 'Ver o que falta enviar' }));
    expect(within(await screen.findByRole('dialog')).getByRole('button', { name: /Tirar da lista: Andamento na ocorrência Incêndio em residência, Caruaru/ })).toBeInTheDocument();
  });
});
