// 6.217, Task 2: os menores da 6.210.5 (a fila sem sinal): duas abas, o acionamento recusado, o aviso da fila, o "Sair" e o trilho. Dados fictícios.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CABECALHO_DA_CHAVE, type HorarioDaGuarnicao, type Ocorrencia, type ServicoDeOcorrencias } from 'contratos';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Fila, ProvedorDaFila, useFila } from '@/api/fila-sem-sinal';
import { MENSAGEM_PENDENTE, podeDescartar, registrarPendencia } from '@/componentes/AlteracoesPendentes';
import { ProvedorDeResposta } from '@/componentes/resposta/ProvedorDeResposta';
import type { ItemDaFila } from '@/lib/fila-sem-sinal';
import { abrir, chamadasA } from './apoio';
import { ABT101, ACIONADA, apiDeOcorrencias, DE_SERVICO, EM_ANDAMENTO, empenho, FINALIZADA, GUARNICOES, noCelular, noDiaDoServico, PODE_NADA, quando, servico, SOLDADO } from './apoio-ocorrencias';

noDiaDoServico();

const ARMAZENAMENTO = 'fila-sem-sinal:u1';
const CHEFE = { ...SOLDADO, militar: { matricula: '100003-3', postoGrad: '2º SGT', nomeGuerra: 'BARRETO' } };
const HORARIOS = 'POST /api/empenhos/e-abt101/horarios';

let onLine = true;
let espia: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  localStorage.clear();
  onLine = true;
  espia = vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => onLine);
});
afterEach(() => {
  onLine = true;
  window.dispatchEvent(new Event('online'));
  espia.mockRestore();
  localStorage.clear();
  vi.restoreAllMocks();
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
const item = (acao: ItemDaFila['acao'], feitoEm = quando('18h53')): ItemDaFila => ({ chave: crypto.randomUUID(), feitoEm, acao, recusa: null });
const toque = (empenhoId: string, h: HorarioDaGuarnicao = 'saiu_do_local') => item({ tipo: 'horario', empenhoId, corpo: { horario: h, em: quando('18h46') } }, quando('18h46'));
const guardados = (): ItemDaFila[] => JSON.parse(localStorage.getItem(ARMAZENAMENTO) ?? '[]');
const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });

// ---- 1. duas abas ----
describe('duas abas da mesma pessoa', () => {
  const maos: Record<string, Fila> = {};
  function Sonda({ nome }: { nome: string }) {
    const f = useFila();
    maos[nome] = f;
    return (
      <ul aria-label={`aba ${nome}`}>
        {f.itens.map((i) => (
          <li key={i.chave}>{i.acao.tipo === 'horario' ? i.acao.empenhoId : i.acao.tipo}</li>
        ))}
      </ul>
    );
  }
  const duasAbas = () =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ProvedorDeResposta>
          <ProvedorDaFila usuarioId="u1"><Sonda nome="A" /></ProvedorDaFila>
          <ProvedorDaFila usuarioId="u1"><Sonda nome="B" /></ProvedorDaFila>
        </ProvedorDeResposta>
      </QueryClientProvider>,
    );
  /** O que o navegador faz sozinho entre abas: avisa a outra que o armazenamento mudou. */
  const avisarAsOutras = () => act(() => void window.dispatchEvent(new StorageEvent('storage', { key: ARMAZENAMENTO })));

  it('o que uma aba guardou não some quando a outra grava, e as duas listas mostram os dois', async () => {
    semSinal();
    duasAbas();
    vi.stubGlobal('fetch', vi.fn(async () => json(200, {})));
    await act(async () => void (await maos.A!.fazer({ tipo: 'horario', empenhoId: 'e-da-aba-a', corpo: { horario: 'saiu_do_quartel', em: quando('18h40') } })));
    // sem o aviso entre abas: a B grava por cima da lista que a A deixou, e a juntada pela chave mantém o da A
    await act(async () => void (await maos.B!.fazer({ tipo: 'horario', empenhoId: 'e-da-aba-b', corpo: { horario: 'saiu_do_quartel', em: quando('18h41') } })));
    expect(guardados().map((i) => i.acao.tipo === 'horario' && i.acao.empenhoId).sort()).toEqual(['e-da-aba-a', 'e-da-aba-b']);
    avisarAsOutras();
    for (const nome of ['aba A', 'aba B']) {
      expect(within(screen.getByRole('list', { name: nome })).getAllByRole('listitem').map((l) => l.textContent).sort()).toEqual(['e-da-aba-a', 'e-da-aba-b']);
    }
  });

  it('um item enviado numa aba sai da lista nas duas', async () => {
    semSinal();
    duasAbas();
    await act(async () => void (await maos.A!.fazer({ tipo: 'horario', empenhoId: 'e-1', corpo: { horario: 'saiu_do_quartel', em: quando('18h40') } })));
    avisarAsOutras();
    expect(within(screen.getByRole('list', { name: 'aba B' })).getAllByRole('listitem')).toHaveLength(1);
    // a B envia (aqui: o item some do armazenamento, como quando a outra aba termina o envio) e avisa
    localStorage.removeItem(ARMAZENAMENTO);
    avisarAsOutras();
    expect(within(screen.getByRole('list', { name: 'aba A' })).queryAllByRole('listitem')).toHaveLength(0);
    expect(within(screen.getByRole('list', { name: 'aba B' })).queryAllByRole('listitem')).toHaveLength(0);
  });
});

// ---- 2 a 5: nas telas ----
const minha = (tempos: Partial<Record<HorarioDaGuarnicao, string>> = { saiu_do_quartel: quando('17h36'), chegou_ao_local: quando('17h51') }): Ocorrencia => ({
  ...EM_ANDAMENTO, pode: { ...PODE_NADA, andamento: true, encerramento: true, anular: true },
  empenhos: [empenho('e-abt101', ABT101, quando('17h34'), tempos), { ...EM_ANDAMENTO.empenhos[1]!, podeMarcar: false, podeAjustar: false }],
});
const doChefe = (): ServicoDeOcorrencias =>
  servico({ eu: DE_SERVICO, ocorrencias: [{ ...ACIONADA, pode: PODE_NADA }, minha(), { ...FINALIZADA, pode: PODE_NADA }], guarnicoes: GUARNICOES.map((g) => ({ ...g, podeBaixar: g.id === ABT101.id })) });
const tocar = async (nome: string) => {
  const botao = await screen.findByRole('button', { name: nome });
  await waitFor(() => expect(botao).toBeEnabled(), { timeout: 4000 });
  await userEvent.click(botao);
};

describe('o acionamento recusado na chegada', () => {
  it('os itens que dependem dele vão juntos para "Não entraram", sem envio, com a frase; os outros seguem', async () => {
    const NOVA = { id: 'n-1', unidadeId: 'u-1sb', codigoIbge: '2602803', naturezaId: 'n-inc', acionadaEm: quando('18h50') };
    const acionar = item({ tipo: 'acionar', corpo: NOVA }, quando('18h50'));
    const empenhar = item({ tipo: 'empenhar', ocorrenciaId: 'n-1', corpo: { id: 'e-novo', guarnicaoId: 'gu-abs103', empenhadaEm: quando('18h51') } }, quando('18h51'));
    const horario = item({ tipo: 'horario', empenhoId: 'e-novo', corpo: { horario: 'saiu_do_quartel', em: quando('18h52') } }, quando('18h52'));
    const andamento = item({ tipo: 'andamento', ocorrenciaId: 'n-1', corpo: { id: 'a-novo', quando: quando('18h53'), situacao: 'X' } }, quando('18h53'));
    const independente = toque('e-abt101');
    localStorage.setItem(ARMAZENAMENTO, JSON.stringify([acionar, empenhar, horario, andamento, independente]));
    noCelular();
    const api = apiDeOcorrencias(doChefe(), { 'POST /api/ocorrencias': { status: 403, corpo: { erro: 'Só quem está despachando registra ocorrências.' } }, [HORARIOS]: { status: 200, corpo: minha() } }, CHEFE);
    abrir('/ocorrencias');
    await waitFor(() => expect(guardados().filter((i) => !i.recusa)).toHaveLength(0));
    const porChave = Object.fromEntries(guardados().map((i) => [i.chave, i.recusa]));
    expect(porChave[acionar.chave]).toBe('Só quem está despachando registra ocorrências.');
    for (const dependente of [empenhar, horario, andamento]) expect(porChave[dependente.chave]).toBe('Não entrou porque a ocorrência não foi registrada.');
    // o independente foi enviado e saiu da lista
    expect(porChave[independente.chave]).toBeUndefined();
    expect(chamadasA(api.f, HORARIOS)).toBe(1);
    expect(chamadasA(api.f, 'POST /api/ocorrencias/n-1/empenhos')).toBe(0);
    expect(chamadasA(api.f, 'POST /api/empenhos/e-novo/horarios')).toBe(0);
    expect(chamadasA(api.f, 'POST /api/ocorrencias/n-1/andamentos')).toBe(0);
  });
});

describe('o aviso do formulário', () => {
  const chefe = () => {
    noCelular();
    const api = apiDeOcorrencias(doChefe(), { [HORARIOS]: { status: 200, corpo: minha() } }, CHEFE);
    abrir('/ocorrencias');
    return api;
  };

  it('sem sinal: "Guardado neste aparelho. Segue quando o sinal voltar."', async () => {
    chefe();
    await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    semSinal();
    await tocar('Saiu do local 18h52');
    expect(await screen.findByText('Guardado neste aparelho. Segue quando o sinal voltar.')).toBeInTheDocument();
  });

  it('com sinal, só esperando os registros anteriores: "Na fila: segue logo depois dos registros anteriores."', async () => {
    const api = chefe();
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
    onLine = true; // o sinal voltou sem o evento: o primeiro item sai (e demora), o segundo espera atrás dele
    await tocar('Chegou no zero 18h52');
    expect(await screen.findByText('Na fila: segue logo depois dos registros anteriores.')).toBeInTheDocument();
    expect(screen.queryByText('Guardado neste aparelho. Segue quando o sinal voltar.')).not.toBeInTheDocument();
    solta();
    await waitFor(() => expect(guardados()).toHaveLength(0));
  });
});

describe('o "Sair" com a fila pendente', () => {
  it('a pergunta fala dos registros das Ocorrências (1 e N), e a da ficha continua a mesma', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const api = (() => {
      noCelular();
      return apiDeOcorrencias(doChefe(), { [HORARIOS]: { status: 200, corpo: minha() } }, CHEFE);
    })();
    abrir('/ocorrencias');
    await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    semSinal();
    await tocar('Saiu do local 18h52');
    await waitFor(() => expect(guardados()).toHaveLength(1));
    expect(podeDescartar()).toBe(true);
    expect(confirmar).toHaveBeenLastCalledWith('Há 1 registro das Ocorrências ainda não enviado neste aparelho. Ele fica guardado e segue quando você entrar de novo, com sinal. Sair mesmo assim?');
    await tocar('Chegou no zero 18h52');
    await waitFor(() => expect(guardados()).toHaveLength(2));
    podeDescartar();
    expect(confirmar).toHaveBeenLastCalledWith('Há 2 registros das Ocorrências ainda não enviados neste aparelho. Eles ficam guardados e seguem quando você entrar de novo, com sinal. Sair mesmo assim?');
    expect(api.f).toBeDefined();
  });

  it('a pendência da ficha (sem frase própria) continua com a frase de sempre', () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
    registrarPendencia('ficha-teste', true);
    expect(podeDescartar()).toBe(true);
    expect(confirmar).toHaveBeenLastCalledWith(MENSAGEM_PENDENTE);
    registrarPendencia('ficha-teste', false);
  });
});

describe('o trilho dos horários', () => {
  it('o horário ainda não enviado leva o selo "Não enviado", e o já enviado não', async () => {
    localStorage.setItem(ARMAZENAMENTO, JSON.stringify([toque('e-abt101', 'saiu_do_local')]));
    semSinal();
    noCelular();
    apiDeOcorrencias(doChefe(), {}, CHEFE);
    abrir('/ocorrencias');
    const trilho = await screen.findByRole('list', { name: 'Horários da ABT 101' });
    const passos = within(trilho).getAllByRole('listitem');
    const doLocal = passos.find((p) => p.textContent?.includes('Saiu do local'))!;
    expect(within(doLocal).getByText('Não enviado')).toBeInTheDocument();
    const doQuartel = passos.find((p) => p.textContent?.includes('Saiu do quartel'))!;
    expect(within(doQuartel).queryByText('Não enviado')).not.toBeInTheDocument();
    expect(CABECALHO_DA_CHAVE).toBeTruthy();
  });
});

// ---- o que a revisão pediu ----
describe('a revisão da 6.217', () => {
  const chefe = () => {
    noCelular();
    const api = apiDeOcorrencias(doChefe(), { [HORARIOS]: { status: 200, corpo: minha() }, 'DELETE /api/empenhos/e-abt101/horarios/chegou_no_zero': { status: 200, corpo: minha() } }, CHEFE);
    abrir('/ocorrencias');
    return api;
  };

  it('desfazer um toque ainda guardado, com OUTRO item a caminho, tira só o toque da lista (nada vai para a API)', async () => {
    const api = chefe();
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
    await tocar('Chegou no zero 18h52');
    await waitFor(() => expect(guardados()).toHaveLength(2));
    comSinal(); // o primeiro sai (e demora); o segundo ainda está só guardado
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.filter(([, i]) => i?.method === 'POST')).toHaveLength(1));
    await userEvent.click(within((await screen.findByText('Chegou no zero às 18h52.')).closest('p')!).getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(guardados().map((i) => i.acao.tipo === 'horario' && i.acao.corpo.horario)).toEqual(['saiu_do_local']));
    solta();
    await waitFor(() => expect(guardados()).toHaveLength(0));
    expect(vi.mocked(fetch).mock.calls.filter(([, i]) => i?.method === 'DELETE')).toHaveLength(0);
    expect(vi.mocked(fetch).mock.calls.filter(([, i]) => i?.method === 'POST')).toHaveLength(1);
  });

  it('com o armazenamento cheio, a fila segue pela memória e não perde nada', async () => {
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, chave: string, valor: string) {
      if (chave.startsWith('fila-sem-sinal:')) throw new DOMException('cheio', 'QuotaExceededError');
      return original.call(this, chave, valor);
    });
    const maos: { f?: Fila } = {};
    function Sonda() {
      const f = useFila();
      maos.f = f;
      return <p>{f.itens.length} na memória</p>;
    }
    semSinal();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ProvedorDeResposta>
          <ProvedorDaFila usuarioId="u1"><Sonda /></ProvedorDaFila>
        </ProvedorDeResposta>
      </QueryClientProvider>,
    );
    for (const h of ['saiu_do_quartel', 'chegou_ao_local'] as const) await act(async () => void (await maos.f!.fazer({ tipo: 'horario', empenhoId: 'e-1', corpo: { horario: h, em: quando('18h40') } })));
    expect(await screen.findByText('2 na memória')).toBeInTheDocument();
    expect(guardados()).toHaveLength(0);
  });

  it('o aviso de fora de Pernambuco mora numa região que já estava na página (o leitor de tela anuncia o que entra nela)', () => {
    // o contêiner `aria-live` fica sempre montado; só o texto entra e sai (vale também para "Local marcado")
    const fonte = readFileSync(join(process.cwd(), 'src', 'componentes', 'ocorrencias', 'CampoDoEndereco.tsx'), 'utf8');
    expect(fonte).toMatch(/<div aria-live="polite">[\s\S]*AVISO_FORA_DE_PERNAMBUCO/);
  });
});
