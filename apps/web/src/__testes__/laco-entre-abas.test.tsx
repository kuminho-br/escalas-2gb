import { QueryClient, QueryObserver, type QueryKey, type QueryObserverOptions } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErroApi, pedir } from '@/api/cliente';
import { consultaMarcasDeNota } from '@/api/notas';
import { CANAL_ENTRE_ABAS, OPCOES_PADRAO_DAS_CONSULTAS, criarQueryClient, fecharCanalDaAba, ligarCanalEntreAbas } from '@/lib/consultas';

// 6.263: o laço de leituras entre abas. Uma leitura feita por POST (as marcas de nota da Grade) contava como gravação: avisava a outra aba, que relia o que estava na tela, inclusive as marcas, que avisavam
// de volta, sem fim. A correção tem duas camadas: a lista do que só lê (cliente.ts) e a defesa do canal (um aviso recebido não gera outro, e no máximo um aviso a cada 2 s).
describe('o laço de leituras entre abas (6.263)', () => {
  const fechar: Array<() => void> = [];
  afterEach(() => {
    vi.useRealTimers();
    fechar.splice(0).forEach((f) => f());
    fecharCanalDaAba();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const respostas = () => vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })));
  /** A "outra aba": um cliente próprio, ligado ao mesmo canal. */
  const outraAba = () => {
    const cliente = new QueryClient({ defaultOptions: { queries: OPCOES_PADRAO_DAS_CONSULTAS } });
    fechar.push(ligarCanalEntreAbas(cliente).fechar);
    return cliente;
  };
  /** A tela aberta de um cliente: observa a consulta (sem observador ativo, a releitura por aviso não acontece). */
  const comTela = <T, K extends QueryKey>(cliente: QueryClient, consulta: QueryObserverOptions<T, Error, T, T, K>) => {
    const sair = new QueryObserver(cliente, consulta).subscribe(() => undefined);
    fechar.push(sair);
  };
  /** Conta o que passa pelo canal (uma ponta só de escuta). */
  const escutar = () => {
    const recebidas: unknown[] = [];
    const ponta = new BroadcastChannel(CANAL_ENTRE_ABAS);
    ponta.onmessage = (e) => recebidas.push(e.data);
    fechar.push(() => ponta.close());
    return recebidas;
  };
  const esperar = (ms = 150) => new Promise((r) => setTimeout(r, ms));

  it('a Grade com as marcas de nota: ler as marcas (POST) não avisa a outra aba, e nenhuma releitura se encadeia', async () => {
    let lidas = 0;
    vi.stubGlobal('fetch', vi.fn(async () => { lidas++; return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }); }));
    criarQueryClient(); // a aba A: é o `aoGravar` do site
    const recebidas = escutar();
    const b = outraAba();
    comTela(b, consultaMarcasDeNota(['m1', 'm2']));
    await vi.waitFor(() => expect(lidas).toBe(1));
    await esperar(400);
    expect(recebidas).toEqual([]); // a leitura não avisou ninguém
    expect(lidas).toBe(1); // e a aba B não releu
  });

  it.each([
    ['as marcas de nota', '/api/notas/marcas'],
    ['conferir uma permuta', '/api/permutas/conferir'],
    ['conferir o desfazer de uma permuta', '/api/permutas/p1/desfazer/conferir'],
    ['a prévia do lote do Pecúlio', '/api/peculio/lote/previa'],
    ['a prévia da planilha da estrutura', '/api/estrutura/planilha/previa'],
    ['a prévia da planilha do quiz', '/api/quiz/baralhos/b1/planilha/previa'],
    ['a planilha das cotas (exportar)', '/api/unidades/u1/cotas/exportar'],
    ['a prévia de uma importação', '/api/unidades/u1/importacao/militares'],
    ['as linhas com problema de uma importação', '/api/unidades/u1/importacao/militares?erros=1'],
  ])('%s é só leitura: não avisa a outra aba', async (_nome, caminho) => {
    respostas();
    criarQueryClient();
    const recebidas = escutar();
    await pedir('POST', caminho, {});
    await esperar();
    expect(recebidas).toEqual([]);
  });

  it('confirmar uma importação grava: avisa a outra aba', async () => {
    respostas();
    criarQueryClient();
    const recebidas = escutar();
    await pedir('POST', '/api/unidades/u1/importacao/militares?confirmar=1', {});
    await vi.waitFor(() => expect(recebidas).toHaveLength(1));
  });

  it('uma gravação de verdade gera um aviso só, e a outra aba relê o que está na tela uma vez', async () => {
    respostas();
    criarQueryClient();
    const recebidas = escutar();
    const b = outraAba();
    let buscas = 0;
    comTela(b, { queryKey: ['grade', 'u1', '2026-12'], queryFn: async () => ++buscas, staleTime: 60_000 });
    await vi.waitFor(() => expect(buscas).toBe(1));
    await pedir('PUT', '/api/militares/m1/afastamento', {});
    await vi.waitFor(() => expect(buscas).toBe(2));
    await esperar(400);
    expect(buscas).toBe(2);
    expect(recebidas).toEqual([{ tipo: 'gravou' }]);
  });

  it('o que a releitura causada pelo aviso pede não avisa de volta, mesmo que o pedido seja um POST fora da lista', async () => {
    respostas();
    const doSite = criarQueryClient(); // a aba que recebe o aviso: é a que tem o `aoGravar` ligado
    let n = 0;
    // a primeira leitura é só carga; as seguintes (a releitura por aviso) fazem um POST que a lista não conhece
    comTela(doSite, { queryKey: ['tela', 'a'], queryFn: async () => { if (++n > 1) await pedir('POST', '/api/leitura-esquecida', {}); return n; }, staleTime: 60_000 });
    await vi.waitFor(() => expect(n).toBe(1));
    const recebidas = escutar();
    const outra = new BroadcastChannel(CANAL_ENTRE_ABAS); // a outra aba avisa que gravou
    fechar.push(() => outra.close());
    outra.postMessage({ tipo: 'gravou' });
    await vi.waitFor(() => expect(n).toBe(2)); // releu por causa do aviso
    await esperar(400);
    expect(recebidas).toEqual([{ tipo: 'gravou' }]); // só o aviso da outra aba (a escuta o ouve também): o POST dessa releitura não avisou de volta
    expect(n).toBe(2);
  });

  it('cinco gravações em 1 s geram no máximo dois avisos (o primeiro sai na hora; o resto se junta num só, no fim da janela)', async () => {
    respostas();
    criarQueryClient();
    const recebidas = escutar();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    for (let i = 0; i < 5; i++) {
      await pedir('PUT', '/api/militares/m1/afastamento', {});
      vi.advanceTimersByTime(200);
    }
    vi.advanceTimersByTime(2500); // o fim da janela
    vi.useRealTimers();
    await esperar(300);
    expect(recebidas).toEqual([{ tipo: 'gravou' }, { tipo: 'gravou' }]); // o da hora e o que juntou os outros quatro
  });

  it('depois da janela, uma gravação nova avisa de novo', async () => {
    respostas();
    criarQueryClient();
    const recebidas = escutar();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    await pedir('PUT', '/api/militares/m1/afastamento', {});
    vi.advanceTimersByTime(2500);
    await pedir('PUT', '/api/militares/m1/afastamento', {});
    vi.useRealTimers();
    await vi.waitFor(() => expect(recebidas).toHaveLength(2));
  });

  it.each([
    ['desfazer uma permuta', '/api/permutas/p1/desfazer'],
    ['gravar a planilha do quiz', '/api/quiz/baralhos/b1/planilha/gravar'],
    ['aplicar o lote do Pecúlio', '/api/peculio/lote/aplicar'],
    ['gravar a planilha da estrutura', '/api/estrutura/planilha'],
    ['lançar a prévia da escala', '/api/escalas/e1/mes/2026-12/previa'],
    ['confirmar a importação (com outro item antes na consulta)', '/api/unidades/u1/importacao/militares?x=1&confirmar=1'],
  ])('%s grava: avisa a outra aba', async (_nome, caminho) => {
    respostas();
    criarQueryClient();
    const recebidas = escutar();
    await pedir('POST', caminho, {});
    await vi.waitFor(() => expect(recebidas).toHaveLength(1));
  });

  it('uma consulta que nasce logo depois da releitura (ids novos) e faz um POST fora da lista também não avisa de volta', async () => {
    respostas();
    const doSite = criarQueryClient();
    let n = 0;
    comTela(doSite, { queryKey: ['tela', 'a'], queryFn: async () => ++n, staleTime: 60_000 });
    await vi.waitFor(() => expect(n).toBe(1));
    const recebidas = escutar();
    const outra = new BroadcastChannel(CANAL_ENTRE_ABAS);
    fechar.push(() => outra.close());
    outra.postMessage({ tipo: 'gravou' });
    await vi.waitFor(() => expect(n).toBe(2)); // a releitura acabou
    await esperar(100);
    // a tela montou uma consulta nova com o resultado da releitura, e ela lê por um POST que a lista não conhece
    comTela(doSite, { queryKey: ['tela', 'nova'], queryFn: async () => { await pedir('POST', '/api/leitura-esquecida', {}); return 1; }, staleTime: 60_000 });
    await esperar(400);
    expect(recebidas).toEqual([{ tipo: 'gravou' }]); // só o aviso da outra aba
  });

  it('fechar o canal envia o aviso que estava adiado: a gravação dos últimos instantes não se perde', async () => {
    respostas();
    criarQueryClient();
    const recebidas = escutar();
    await pedir('PUT', '/api/militares/m1/afastamento', {});
    await pedir('PUT', '/api/militares/m1/afastamento', {}); // dentro da janela: fica adiado
    await vi.waitFor(() => expect(recebidas).toHaveLength(1));
    fecharCanalDaAba();
    await vi.waitFor(() => expect(recebidas).toHaveLength(2));
  });
});

// 6.263.2: o freio das marcas no servidor (429 a um pedido repetido em menos de 5 s). As abas abertas antes da 6.263 têm o cliente antigo e seguem no laço até alguém recarregar a página; o 429 as corta.
describe('o 429 das marcas de nota (6.263.2)', () => {
  const fechar: Array<() => void> = [];
  afterEach(() => {
    fechar.splice(0).forEach((f) => f());
    fecharCanalDaAba();
    vi.unstubAllGlobals();
  });
  const em = (status: number, corpo: unknown) => vi.fn(async () => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } }));
  const esperar = (ms = 150) => new Promise((r) => setTimeout(r, ms));
  const MARCAS = { m1: { abertas: 1, primeira: 'Entregar a CNH', prazo: null } };

  it('um 429 nas marcas não emite gravou (nem o pedido recusado avisa a outra aba)', async () => {
    vi.stubGlobal('fetch', em(429, { erro: 'As marcas acabaram de ser pedidas. Espere uns segundos.' }));
    criarQueryClient();
    const recebidas: unknown[] = [];
    const ponta = new BroadcastChannel(CANAL_ENTRE_ABAS);
    ponta.onmessage = (e) => recebidas.push(e.data);
    fechar.push(() => ponta.close());
    await expect(pedir('POST', '/api/notas/marcas', { militarIds: ['m1'] })).rejects.toMatchObject({ status: 429 });
    await esperar();
    expect(recebidas).toEqual([]);
  });

  it('um 429 na releitura das marcas mantém as que já estavam na tela, sem erro', async () => {
    const cliente = new QueryClient({ defaultOptions: { queries: OPCOES_PADRAO_DAS_CONSULTAS } });
    vi.stubGlobal('fetch', em(200, MARCAS));
    const observador = new QueryObserver(cliente, consultaMarcasDeNota(['m1']));
    fechar.push(observador.subscribe(() => undefined));
    await vi.waitFor(() => expect(observador.getCurrentResult().data).toEqual(MARCAS));
    vi.stubGlobal('fetch', em(429, { erro: 'As marcas acabaram de ser pedidas. Espere uns segundos.' }));
    void cliente.invalidateQueries({ queryKey: ['notas-marcas'] });
    await esperar(300);
    expect(observador.getCurrentResult().data).toEqual(MARCAS);
    cliente.clear();
  });

  it('o 429 tenta uma vez de novo depois do freio (recarregar a página ou abrir duas abas não deixa a Grade sem as bolinhas); os outros erros não tentam', () => {
    const { retry, retryDelay } = consultaMarcasDeNota(['m1']);
    const tentar = retry as (falhas: number, erro: Error) => boolean;
    expect(tentar(0, new ErroApi('x', 429))).toBe(true);
    expect(tentar(1, new ErroApi('x', 429))).toBe(false);
    expect(tentar(0, new ErroApi('x', 500))).toBe(false);
    expect(tentar(0, new Error('falha'))).toBe(false);
    expect(retryDelay).toBeGreaterThan(5000); // passado o freio do servidor
  });
});
