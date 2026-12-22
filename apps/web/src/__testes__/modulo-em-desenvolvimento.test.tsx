import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MSG_MODULO_EM_DESENVOLVIMENTO, type ModulosDoEu } from 'contratos';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Fila, ProvedorDaFila, useFila } from '@/api/fila-sem-sinal';
import { foiCancelado, navegador, pedir } from '@/api/cliente';
import { ProvedorDeResposta } from '@/componentes/resposta/ProvedorDeResposta';
import { emLaboratorio, entrarNoModo, entrarNoModulo, esquecerASaidaDoModulo, moduloEmTeste, sairDoModo } from '@/laboratorio/modo';
import { moduloDaRota, vePelaSituacao } from '@/lib/modulos';
import type { ItemDaFila } from '@/lib/fila-sem-sinal';
import { abrir, abrirComClient, EU_EXEMPLO, simularApi } from './apoio';

// 6.244.2: o módulo em desenvolvimento só para os liberados, com os dados de teste e a faixa; a fila sem sinal guarda o mundo. Dados fictícios.
const EM_DESENVOLVIMENTO = ['instrucoes', 'ocorrencias', 'laboratorio'] as const;
const eu = (liberado: ModulosDoEu['liberado']) => ({ ...EU_EXEMPLO, modulos: { emDesenvolvimento: [...EM_DESENVOLVIMENTO], liberado } });
const COMUM = eu([]);
const LIBERADO = eu(['instrucoes']);
const PERFIS = [
  { perfilId: 'p-gestor', nome: 'Gestor de teste', nivel: 'gestor', unidade: '2º GB' },
  { perfilId: 'p-mil', nome: 'Militar de teste', nivel: 'militar', unidade: '1ª SB' },
];
const VAZIAS = { vigentes: [], proximas: [], naoLidas: 0, registrarHoje: null, registraNaLotacao: null };
const urlDe = (e: RequestInfo | URL) => (typeof e === 'string' ? e : e instanceof URL ? e.href : e.url);
const chamadas = (f: ReturnType<typeof simularApi>) => f.mock.calls.map(([e, init]) => ({ caminho: new URL(urlDe(e), 'http://localhost').pathname, metodo: (init?.method ?? 'GET').toUpperCase(), cabecalhos: (init?.headers ?? {}) as Record<string, string> }));
/** Os pedidos ao Laboratório e às rotas dos módulos em desenvolvimento (o ponto 9: o comum não faz nenhum). */
const aosModulos = (f: ReturnType<typeof simularApi>) => chamadas(f).filter((c) => /^\/api\/(lab\/|laboratorio|minhas-instrucoes|instrucoes|quiz|ocorrencias|unidades\/[^/]+\/(instrucoes|aplicacao))/.test(c.caminho));

const rotas = (euDoReal: unknown, extra: Parameters<typeof simularApi>[0] = {}) => ({
  '/api/eu': { status: 200, corpo: euDoReal },
  '/api/lab/eu': { status: 200, corpo: EU_EXEMPLO },
  'GET /api/laboratorio/eu': { status: 200, corpo: PERFIS[0] },
  '/api/laboratorio/perfis': { status: 200, corpo: PERFIS },
  'PUT /api/laboratorio/perfil': { status: 200, corpo: { perfilId: 'p-gestor', nome: 'Gestor de teste' } },
  'GET /api/lab/minhas-instrucoes': { status: 200, corpo: VAZIAS },
  ...extra,
});

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  sairDoModo();
  esquecerASaidaDoModulo();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('quem vê o módulo em desenvolvimento', () => {
  it('vePelaSituacao: publicado todos veem; em desenvolvimento só o liberado; sem a lista (resposta antiga) vale publicado', () => {
    expect(vePelaSituacao(COMUM, 'instrucoes')).toBe(false);
    expect(vePelaSituacao(LIBERADO, 'instrucoes')).toBe(true);
    expect(vePelaSituacao(LIBERADO, 'ocorrencias')).toBe(false);
    expect(vePelaSituacao(COMUM, 'escalas')).toBe(true);
    expect(vePelaSituacao(EU_EXEMPLO, 'instrucoes')).toBe(true);
  });

  it('as rotas do módulo: /instrucoes e /quiz são das Instruções, /ocorrencias das Ocorrências, o resto de nenhum', () => {
    expect(['/instrucoes', '/instrucoes/painel', '/quiz', '/quiz/acervo', '/Quiz/sala/1'].map(moduloDaRota)).toEqual(['instrucoes', 'instrucoes', 'instrucoes', 'instrucoes', 'instrucoes']);
    expect(['/ocorrencias', '/ocorrencias/mapa'].map(moduloDaRota)).toEqual(['ocorrencias', 'ocorrencias']);
    expect(['/', '/minha-escala', '/militares'].map(moduloDaRota)).toEqual([null, null, null]);
  });

  it('o comum não vê a carta das Instruções, do Quiz, das Ocorrências nem do Laboratório, e não faz pedido ao Laboratório nem aos módulos (ponto 9)', async () => {
    const f = simularApi(rotas(COMUM));
    abrir('/');
    await screen.findByRole('heading', { name: /Bom dia|Boa tarde|Boa noite|Olá/i }).catch(() => undefined);
    await screen.findAllByRole('link');
    await waitFor(() => expect(f.mock.calls.length).toBeGreaterThan(3));
    expect(screen.queryByRole('link', { name: /Instruções/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Quiz/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Ocorrências/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Laboratório/ })).toBeNull();
    expect(aosModulos(f)).toEqual([]);
  });

  it('o liberado vê a carta, que diz "Em desenvolvimento", sem consultar o real; o Laboratório e as Ocorrências continuam fora', async () => {
    const f = simularApi(rotas(LIBERADO));
    abrir('/');
    const carta = await screen.findByRole('link', { name: /Instruções/ });
    expect(carta).toHaveTextContent('Em desenvolvimento: abre com dados de teste.');
    expect(screen.queryByRole('link', { name: /Ocorrências/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Laboratório/ })).toBeNull();
    expect(aosModulos(f)).toEqual([]);
  });

  it('o link direto do comum para /quiz/acervo cai na tela inicial, sem pedido nenhum ao módulo', async () => {
    const f = simularApi(rotas(COMUM));
    const router = abrir('/quiz/acervo');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await screen.findByText('Essa área é de outro nível de acesso.')).toBeInTheDocument();
    expect(aosModulos(f)).toEqual([]);
    expect(emLaboratorio()).toBe(false);
  });
});

describe('o modo preso ao módulo e a faixa', () => {
  it('o liberado com perfil de teste entra direto: a faixa diz "Em desenvolvimento: dados de teste" e os pedidos vão a /api/lab/', async () => {
    const f = simularApi(rotas(LIBERADO));
    abrir('/instrucoes');
    const faixa = await screen.findByRole('region', { name: 'Módulo em desenvolvimento' });
    expect(faixa).toHaveTextContent('Em desenvolvimento: dados de teste');
    expect(within(faixa).getByRole('button', { name: 'Trocar de perfil' })).toBeInTheDocument();
    expect(within(faixa).getByRole('button', { name: 'Voltar ao sistema' })).toBeInTheDocument();
    expect(moduloEmTeste()).toBe('instrucoes');
    await waitFor(() => expect(chamadas(f).some((c) => c.caminho === '/api/lab/minhas-instrucoes' && c.cabecalhos['x-laboratorio'] === '1')).toBe(true));
    // nenhum pedido à rota do módulo no real, nem antes de entrar no modo
    expect(chamadas(f).filter((c) => c.caminho === '/api/minhas-instrucoes')).toEqual([]);
    // a escolha do perfil não é pedida de novo: a lembrança do servidor basta
    expect(chamadas(f).filter((c) => c.metodo === 'PUT' && c.caminho === '/api/laboratorio/perfil')).toEqual([]);
  });

  it('sem perfil de teste, a escolha vem no lugar da tela; escolher liga o modo e a tela abre sobre os dados de teste', async () => {
    // o servidor só guarda o perfil depois da escolha: antes dela, `eu` é null; depois, o perfil
    let escolhido = false;
    const api = rotas(LIBERADO);
    // getters definidos depois de montar o objeto: o espalhamento (`...`) os leria uma vez só
    Object.defineProperty(api, 'GET /api/laboratorio/eu', { enumerable: true, get: () => ({ status: 200, corpo: escolhido ? PERFIS[0] : null }) });
    Object.defineProperty(api, 'PUT /api/laboratorio/perfil', { enumerable: true, get: () => { escolhido = true; return { status: 200, corpo: { perfilId: 'p-gestor', nome: 'Gestor de teste' } }; } });
    const f = simularApi(api);
    abrir('/instrucoes');
    const janela = await screen.findByRole('dialog');
    expect(janela).toHaveTextContent('Escolha um perfil de teste');
    expect(emLaboratorio()).toBe(false);
    // nenhum pedido às Instruções do real enquanto se escolhe
    expect(chamadas(f).filter((c) => c.caminho === '/api/minhas-instrucoes')).toEqual([]);
    await userEvent.click(await within(janela).findByRole('button', { name: 'Gestor de teste' }));
    expect(await screen.findByRole('region', { name: 'Módulo em desenvolvimento' })).toHaveTextContent('Em desenvolvimento: dados de teste');
    expect(moduloEmTeste()).toBe('instrucoes');
    await waitFor(() => expect(chamadas(f).some((c) => c.caminho === '/api/lab/minhas-instrucoes')).toBe(true));
    expect(chamadas(f).filter((c) => c.caminho === '/api/minhas-instrucoes')).toEqual([]);
  });

  it('desistir da escolha do perfil leva à tela inicial, sem modo', async () => {
    simularApi(rotas(LIBERADO, { 'GET /api/laboratorio/eu': { status: 200, corpo: null } }));
    const router = abrir('/instrucoes');
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(emLaboratorio()).toBe(false);
  });

  it('"Trocar de perfil" abre a escolha, troca o perfil e FICA no módulo', async () => {
    const f = simularApi(rotas(LIBERADO));
    const router = abrir('/instrucoes');
    const faixa = await screen.findByRole('region', { name: 'Módulo em desenvolvimento' });
    await userEvent.click(within(faixa).getByRole('button', { name: 'Trocar de perfil' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(within(janela).getByRole('button', { name: 'Militar de teste' }));
    await waitFor(() => expect(chamadas(f).filter((c) => c.metodo === 'PUT' && c.caminho === '/api/laboratorio/perfil')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.pathname).toBe('/instrucoes');
    expect(moduloEmTeste()).toBe('instrucoes');
  });

  it('"Voltar ao sistema" volta à conta de verdade e à tela inicial, e os pedidos voltam a /api/…; o perfil de teste não é apagado', async () => {
    const f = simularApi(rotas(LIBERADO));
    const router = abrir('/instrucoes');
    const faixa = await screen.findByRole('region', { name: 'Módulo em desenvolvimento' });
    await waitFor(() => expect(chamadas(f).some((c) => c.caminho === '/api/lab/minhas-instrucoes')).toBe(true));
    const antes = f.mock.calls.length;
    await userEvent.click(within(faixa).getByRole('button', { name: 'Voltar ao sistema' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Módulo em desenvolvimento' })).toBeNull());
    expect(emLaboratorio()).toBe(false);
    expect(moduloEmTeste()).toBeNull();
    const depois = chamadas(f).slice(antes);
    const doReal = depois.findIndex((c) => c.caminho === '/api/eu');
    expect(doReal).toBeGreaterThanOrEqual(0);
    // do primeiro pedido ao real em diante, nenhum pedido vai ao espelho
    expect(depois.slice(doReal).filter((c) => c.caminho.startsWith('/api/lab/'))).toEqual([]);
    expect(chamadas(f).filter((c) => c.metodo === 'DELETE')).toEqual([]);
    // a carta volta a dizer o que é: em desenvolvimento, sem consultar o real
    expect(await screen.findByRole('link', { name: /Instruções/ })).toHaveTextContent('Em desenvolvimento');
    expect(aosModulos(f).filter((c) => !c.caminho.startsWith('/api/lab'))).toEqual([]);
  });

  it('um 404 "em desenvolvimento" de um pedido atrasado, logo depois de a aba sair do modo do módulo, não leva a lugar nenhum: sem recarregar, sem voltar ao início', async () => {
    const ir = vi.spyOn(navegador, 'ir').mockImplementation(() => {});
    simularApi({ '/api/minhas-instrucoes': { status: 404, corpo: { erro: MSG_MODULO_EM_DESENVOLVIMENTO } } });
    entrarNoModulo('instrucoes', 'u1');
    sairDoModo();
    await expect(pedir('GET', '/api/minhas-instrucoes')).rejects.toSatisfy((e) => foiCancelado(e));
    expect(ir).not.toHaveBeenCalled();
  });

  // M1 da revisão: a aba com o `eu` velho (o módulo foi recolhido com a tela aberta) leva o 404 do real: o `eu` é lido de novo e a pessoa volta à tela inicial, uma vez só
  it('o 404 "em desenvolvimento" do real, fora do modo (eu velho): lê o eu de novo e volta à tela inicial uma só vez, sem laço', async () => {
    let recolhido = false;
    const api = rotas(COMUM);
    Object.defineProperty(api, '/api/eu', { enumerable: true, get: () => ({ status: 200, corpo: recolhido ? COMUM : EU_EXEMPLO }) });
    Object.defineProperty(api, 'GET /api/minhas-instrucoes', { enumerable: true, get: () => (recolhido ? { status: 404, corpo: { erro: MSG_MODULO_EM_DESENVOLVIMENTO } } : { status: 200, corpo: VAZIAS }) });
    const f = simularApi(api);
    const { router, queryClient } = abrirComClient('/instrucoes');
    await waitFor(() => expect(chamadas(f).some((c) => c.caminho === '/api/minhas-instrucoes')).toBe(true));
    const euAntes = chamadas(f).filter((c) => c.caminho === '/api/eu').length;
    // o administrador recolhe o módulo; a tela aberta pede de novo e recebe o 404
    recolhido = true;
    await act(() => queryClient.invalidateQueries({ queryKey: ['instrucoes'] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await waitFor(() => expect(chamadas(f).filter((c) => c.caminho === '/api/eu').length).toBeGreaterThan(euAntes));
    const aoModulo = () => chamadas(f).filter((c) => c.caminho === '/api/minhas-instrucoes').length;
    const pedidos = aoModulo();
    await new Promise((r) => setTimeout(r, 300));
    expect(aoModulo()).toBe(pedidos);
    expect(screen.queryByRole('link', { name: /Instruções/ })).toBeNull();
  });

  it('ir à tela inicial de dentro do módulo (o menu, o botão do navegador) também volta ao real', async () => {
    const f = simularApi(rotas(LIBERADO));
    const router = abrir('/instrucoes');
    await screen.findByRole('region', { name: 'Módulo em desenvolvimento' });
    await waitFor(() => expect(chamadas(f).some((c) => c.caminho === '/api/lab/minhas-instrucoes')).toBe(true));
    const antes = f.mock.calls.length;
    await act(() => router.navigate({ to: '/' }));
    await waitFor(() => expect(moduloEmTeste()).toBeNull());
    expect(emLaboratorio()).toBe(false);
    expect(screen.queryByRole('region', { name: 'Módulo em desenvolvimento' })).toBeNull();
    expect(chamadas(f).slice(antes).some((c) => c.caminho === '/api/eu')).toBe(true);
  });

  // I4 da revisão: a pessoa clica na carta e, antes da resposta do servidor sobre o perfil, vai a outra tela: o modo do módulo não pode ligar fora do módulo
  it('clicar na carta e ir a outra tela antes da resposta do perfil: a aba fica fora do modo, e a tela nova abre sobre o real', async () => {
    let soltar!: () => void;
    const espera = new Promise<void>((r) => { soltar = r; });
    const f = simularApi(rotas(LIBERADO, { 'GET /api/laboratorio/eu': { status: 200, corpo: PERFIS[0], espera }, 'GET /api/minha-escala': { status: 200, corpo: {} } }));
    const router = abrir('/');
    await userEvent.click(await screen.findByRole('link', { name: /Instruções/ }));
    await waitFor(() => expect(chamadas(f).some((c) => c.caminho === '/api/laboratorio/eu')).toBe(true));
    // a pessoa muda de ideia: outra navegação, com a primeira ainda esperando o servidor
    void router.navigate({ to: '/minha-escala' });
    await waitFor(() => expect(router.state.location.pathname).toBe('/minha-escala'));
    soltar();
    await new Promise((r) => setTimeout(r, 200));
    expect(moduloEmTeste()).toBeNull();
    expect(emLaboratorio()).toBe(false);
    expect(chamadas(f).filter((c) => c.caminho.startsWith('/api/lab/'))).toEqual([]);
  });

  it('o preload do link (passar o mouse) não liga o modo nem pergunta o perfil', async () => {
    const f = simularApi(rotas(LIBERADO));
    const router = abrir('/');
    await screen.findByRole('link', { name: /Instruções/ });
    await act(() => router.preloadRoute({ to: '/instrucoes' }));
    expect(moduloEmTeste()).toBeNull();
    expect(chamadas(f).filter((c) => c.caminho === '/api/laboratorio/eu')).toEqual([]);
  });

  it('o liberado que perde a liberação com o módulo aberto: o pedido seguinte é recusado (404), a aba sai do modo e vai à tela inicial', async () => {
    const ir = vi.spyOn(navegador, 'ir').mockImplementation(() => {});
    simularApi(rotas(LIBERADO, { 'GET /api/lab/minhas-instrucoes': { status: 404, corpo: { erro: MSG_MODULO_EM_DESENVOLVIMENTO } } }));
    abrir('/instrucoes');
    await waitFor(() => expect(ir).toHaveBeenCalledWith('/'));
    expect(moduloEmTeste()).toBeNull();
    expect(emLaboratorio()).toBe(false);
    expect(screen.queryByText(MSG_MODULO_EM_DESENVOLVIMENTO)).toBeNull();
  });

  it('o servidor encerrou o modo por trás (a conta não é mais liberada: o /api/lab/eu responde 409): a aba volta ao real, vai à tela inicial e não pede nada ao módulo', async () => {
    const f = simularApi(rotas(COMUM, { '/api/lab/eu': { status: 409, corpo: { erro: 'Escolha um perfil de teste.' } } }));
    entrarNoModulo('instrucoes', 'u1');
    const router = abrir('/instrucoes');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(emLaboratorio()).toBe(false);
    expect(chamadas(f).filter((c) => c.caminho === '/api/minhas-instrucoes' || c.caminho === '/api/lab/minhas-instrucoes')).toEqual([]);
  });

  // C1 da revisão: recarregar a página (F5) de quem perdeu o acesso: o guarda do espelho responde 404 com a frase, e a aba não pode ficar presa na tela de falha
  it.each([
    ['no modo de um módulo', () => entrarNoModulo('instrucoes', 'u1'), '/instrucoes'],
    ['no Laboratório inteiro', () => entrarNoModo('u1'), '/minha-escala'],
  ])('recarregar a aba %s depois de perder o acesso: /api/lab/eu responde 404 "em desenvolvimento", a aba volta ao real, ao início e com o aviso', async (_nome, entrar, caminho) => {
    const f = simularApi(rotas(COMUM, { '/api/lab/eu': { status: 404, corpo: { erro: MSG_MODULO_EM_DESENVOLVIMENTO } } }));
    entrar();
    const router = abrir(caminho);
    expect(await screen.findByText('O Laboratório foi encerrado.')).toBeInTheDocument();
    expect(emLaboratorio()).toBe(false);
    expect(moduloEmTeste()).toBeNull();
    expect(router.state.location.pathname).toBe('/');
    expect(chamadas(f).some((c) => c.caminho === '/api/eu')).toBe(true);
  });

  it('um 404 comum no /api/lab/eu continua sendo erro, e o modo não muda', async () => {
    simularApi(rotas(COMUM, { '/api/lab/eu': { status: 404, corpo: { erro: 'Não encontrado.' } } }));
    entrarNoModulo('instrucoes', 'u1');
    abrir('/instrucoes');
    await waitFor(() => expect(screen.getByText(/Não encontrado\./)).toBeInTheDocument());
    expect(moduloEmTeste()).toBe('instrucoes');
  });

  // 6.244.3 (M2): o `eu` da aba não era relido: depois de publicar ou de tirar a liberação, o liberado entrava pelo caminho do modo e caía na escolha do perfil ou no "Algo deu errado"
  describe('o eu velho ao entrar no módulo em desenvolvimento (M2)', () => {
    /** As rotas em que o `/api/eu` muda de resposta: `agora.eu` é o que o servidor responde a partir da próxima leitura, e `agora.perfil` o que o servidor guardou do perfil de teste. */
    function servidor(agora: { eu: unknown; perfil: unknown }) {
      const api = rotas(LIBERADO);
      Object.defineProperty(api, '/api/eu', { enumerable: true, get: () => ({ status: 200, corpo: agora.eu }) });
      Object.defineProperty(api, 'GET /api/laboratorio/eu', { enumerable: true, get: () => ({ status: 200, corpo: agora.perfil }) });
      return simularApi(api);
    }
    /** Deixa o `eu` guardado com a idade pedida, como o de uma aba aberta há tempo. */
    const envelhecer = (queryClient: ReturnType<typeof abrirComClient>['queryClient'], segundos: number) => queryClient.setQueryData(['eu'], queryClient.getQueryData(['eu']), { updatedAt: Date.now() - segundos * 1000 });
    const leiturasDoEu = (f: ReturnType<typeof simularApi>) => chamadas(f).filter((c) => c.caminho === '/api/eu' && c.metodo === 'GET').length;

    it('o liberado que perdeu a liberação, com o eu velho na aba, cai na tela inicial: sem escolha de perfil, sem erro, sem pedido ao Laboratório', async () => {
      const agora = { eu: LIBERADO as unknown, perfil: PERFIS[0] as unknown };
      const f = servidor(agora);
      const { router, queryClient } = abrirComClient('/');
      await screen.findByRole('link', { name: /Instruções/ });
      // a liberação saiu e a aba não soube: o servidor diz que não há perfil (o guarda do `eu` do Laboratório) e o PUT daria 404
      agora.eu = COMUM;
      agora.perfil = null;
      envelhecer(queryClient, 20);
      await act(() => router.navigate({ to: '/instrucoes' }));
      await waitFor(() => expect(router.state.location.pathname).toBe('/'));
      expect(await screen.findByText('Essa área é de outro nível de acesso.')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.queryByText(/Algo deu errado/)).toBeNull();
      expect(moduloEmTeste()).toBeNull();
      expect(aosModulos(f)).toEqual([]);
    });

    it('o módulo publicado depois de a aba abrir: o eu relido diz publicado, e a pessoa abre as Instruções no real, sem faixa nem modo', async () => {
      const agora = { eu: LIBERADO as unknown, perfil: PERFIS[0] as unknown };
      const f = servidor(agora);
      const { router, queryClient } = abrirComClient('/');
      await screen.findByRole('link', { name: /Instruções/ });
      agora.eu = { ...EU_EXEMPLO, modulos: { emDesenvolvimento: ['ocorrencias', 'laboratorio'], liberado: ['instrucoes'] } };
      envelhecer(queryClient, 20);
      const antes = chamadas(f).length;
      await act(() => router.navigate({ to: '/instrucoes' }));
      await waitFor(() => expect(chamadas(f).slice(antes).some((c) => c.caminho === '/api/minhas-instrucoes')).toBe(true));
      expect(router.state.location.pathname).toBe('/instrucoes');
      expect(moduloEmTeste()).toBeNull();
      expect(screen.queryByRole('region', { name: 'Módulo em desenvolvimento' })).toBeNull();
      expect(chamadas(f).slice(antes).filter((c) => c.caminho.startsWith('/api/lab/') || c.caminho === '/api/laboratorio/eu')).toEqual([]);
    });

    it('com o eu ainda liberado (relido), o modo entra como sempre', async () => {
      const agora = { eu: LIBERADO as unknown, perfil: PERFIS[0] as unknown };
      const f = servidor(agora);
      const { router, queryClient } = abrirComClient('/');
      await screen.findByRole('link', { name: /Instruções/ });
      envelhecer(queryClient, 20);
      const antes = chamadas(f).length;
      await act(() => router.navigate({ to: '/instrucoes' }));
      expect(await screen.findByRole('region', { name: 'Módulo em desenvolvimento' })).toBeInTheDocument();
      expect(moduloEmTeste()).toBe('instrucoes');
      expect(leiturasDoEu(f)).toBe(2);
      // nenhum pedido às Instruções no real enquanto a navegação decidia o modo
      expect(chamadas(f).slice(antes).filter((c) => c.caminho === '/api/minhas-instrucoes')).toEqual([]);
    });

    it('sem aumentar o tráfego: com o eu recente (menos de 5 s) ou fora das rotas de módulo em desenvolvimento, o eu não é relido', async () => {
      const agora = { eu: LIBERADO as unknown, perfil: PERFIS[0] as unknown };
      const f = servidor(agora);
      const { router, queryClient } = abrirComClient('/');
      await screen.findByRole('link', { name: /Instruções/ });
      expect(leiturasDoEu(f)).toBe(1);
      // outra tela que não é de módulo em desenvolvimento, mesmo com o eu velho: nenhuma leitura nova
      envelhecer(queryClient, 20);
      await act(() => router.navigate({ to: '/minha-escala' }));
      await waitFor(() => expect(router.state.location.pathname).toBe('/minha-escala'));
      expect(leiturasDoEu(f)).toBe(1);
      // eu recente: entrar no módulo não relê
      queryClient.setQueryData(['eu'], queryClient.getQueryData(['eu']), { updatedAt: Date.now() - 1000 });
      await act(() => router.navigate({ to: '/instrucoes' }));
      await screen.findByRole('region', { name: 'Módulo em desenvolvimento' });
      expect(leiturasDoEu(f)).toBe(1);
    });
  });

  it('o administrador abre o módulo do mesmo jeito (todos liberados); fora das rotas do módulo, a aba não fica no modo', async () => {
    simularApi(rotas(eu([...EM_DESENVOLVIMENTO])));
    const router = abrir('/instrucoes');
    await screen.findByRole('region', { name: 'Módulo em desenvolvimento' });
    await act(() => router.navigate({ to: '/minha-escala' }));
    await waitFor(() => expect(emLaboratorio()).toBe(false));
  });
});

describe('a fila sem sinal guarda o mundo do item', () => {
  const ARMAZENAMENTO = 'fila-sem-sinal:u1';
  const item = (id: string, mundo?: 'real' | 'espelho'): ItemDaFila => ({ chave: crypto.randomUUID(), feitoEm: new Date().toISOString(), acao: { tipo: 'reabrir', ocorrenciaId: id }, recusa: null, ...(mundo ? { mundo } : {}) });
  const guardar = (...itens: ItemDaFila[]) => localStorage.setItem(ARMAZENAMENTO, JSON.stringify(itens));
  const guardados = (): ItemDaFila[] => JSON.parse(localStorage.getItem(ARMAZENAMENTO) ?? '[]');
  const enviados = (f: ReturnType<typeof simularApi>) => chamadas(f).filter((c) => c.metodo === 'POST').map((c) => c.caminho);
  let mao: Fila;
  function Sonda() {
    const fila = useFila();
    mao = fila;
    return <ul aria-label="fila">{fila.itens.map((i) => <li key={i.chave}>{i.acao.tipo === 'reabrir' ? i.acao.ocorrenciaId : i.acao.tipo}</li>)}</ul>;
  }
  const montar = (emDesenvolvimento = false) => render(
    <QueryClientProvider client={new QueryClient()}>
      <ProvedorDeResposta><ProvedorDaFila usuarioId="u1" ocorrenciasEmDesenvolvimento={emDesenvolvimento}><Sonda /></ProvedorDaFila></ProvedorDeResposta>
    </QueryClientProvider>,
  );
  const aceitaTudo = () => simularApi({ 'POST /api/ocorrencias/real/reabrir': { status: 200 }, 'POST /api/ocorrencias/antigo/reabrir': { status: 200 }, 'POST /api/lab/ocorrencias/teste/reabrir': { status: 200 }, 'POST /api/lab/ocorrencias/real/reabrir': { status: 200 }, 'POST /api/ocorrencias/teste/reabrir': { status: 200 } });

  it('no real, o item feito no modo de teste NÃO é enviado (nem ao real nem ao espelho); o do real, e o antigo sem o campo (vale real), sim', async () => {
    guardar(item('teste', 'espelho'), item('real', 'real'), item('antigo'));
    const f = aceitaTudo();
    montar();
    await waitFor(() => expect(enviados(f).sort()).toEqual(['/api/ocorrencias/antigo/reabrir', '/api/ocorrencias/real/reabrir']));
    await waitFor(() => expect(guardados().map((i) => i.acao)).toEqual([{ tipo: 'reabrir', ocorrenciaId: 'teste' }]));
    // e a tela do real não o mostra
    expect(within(screen.getByRole('list', { name: 'fila' })).queryAllByRole('listitem')).toHaveLength(0);
  });

  it('no modo de teste, só o item do espelho é enviado, a /api/lab/…; o do real fica guardado, intacto', async () => {
    entrarNoModulo('ocorrencias', 'u1');
    guardar(item('real', 'real'), item('teste', 'espelho'), item('antigo'));
    const f = aceitaTudo();
    montar();
    await waitFor(() => expect(enviados(f)).toEqual(['/api/lab/ocorrencias/teste/reabrir']));
    await waitFor(() => expect(guardados().map((i) => i.acao)).toEqual([{ tipo: 'reabrir', ocorrenciaId: 'real' }, { tipo: 'reabrir', ocorrenciaId: 'antigo' }]));
  });

  it('voltar ao real depois do modo de teste: o item do espelho continua guardado, e o do real segue; entrar de novo no modo manda o do espelho', async () => {
    entrarNoModulo('ocorrencias', 'u1');
    guardar(item('teste', 'espelho'), item('real', 'real'));
    const f = aceitaTudo();
    montar();
    await waitFor(() => expect(enviados(f)).toEqual(['/api/lab/ocorrencias/teste/reabrir']));
    act(() => sairDoModo());
    await waitFor(() => expect(enviados(f)).toEqual(['/api/lab/ocorrencias/teste/reabrir', '/api/ocorrencias/real/reabrir']));
    expect(guardados()).toEqual([]);
  });

  // I1 da revisão: o endereço do envio vem do mundo do ITEM, e não do modo da aba na hora do envio
  it('o item do espelho que esperava na cadeia enquanto a aba voltava ao real NÃO vai ao real: fica guardado, como do espelho', async () => {
    entrarNoModulo('ocorrencias', 'u1');
    let soltar!: () => void;
    const espera = new Promise<void>((r) => { soltar = r; });
    const f = simularApi({ 'POST /api/lab/ocorrencias/a/reabrir': { status: 200, espera }, 'POST /api/lab/ocorrencias/b/reabrir': { status: 200 }, 'POST /api/ocorrencias/b/reabrir': { status: 200 } });
    montar();
    let a: Promise<unknown> = Promise.resolve();
    let b: Promise<unknown> = Promise.resolve();
    act(() => {
      a = mao.fazer({ tipo: 'reabrir', ocorrenciaId: 'a' });
      b = mao.fazer({ tipo: 'reabrir', ocorrenciaId: 'b' });
    });
    await waitFor(() => expect(enviados(f)).toEqual(['/api/lab/ocorrencias/a/reabrir']));
    // "Voltar ao sistema" com o primeiro ainda no ar
    act(() => sairDoModo());
    soltar();
    await a;
    await b;
    expect(enviados(f)).toEqual(['/api/lab/ocorrencias/a/reabrir']);
    expect(guardados().map((i) => [i.mundo, i.acao])).toEqual([['espelho', { tipo: 'reabrir', ocorrenciaId: 'b' }]]);
  });

  // I2 da revisão: com as Ocorrências em desenvolvimento, o item do real fica guardado: o provedor nem tenta (ponto 9), e nada vira "sem sinal"
  it('com as Ocorrências em desenvolvimento no real, o item guardado do real não é enviado, e a fila não vira "sem sinal"', async () => {
    guardar(item('real', 'real'), item('antigo'));
    const f = aceitaTudo();
    montar(true);
    await new Promise((r) => setTimeout(r, 150));
    expect(enviados(f)).toEqual([]);
    expect(guardados()).toHaveLength(2);
    expect(mao.semSinal).toBe(false);
  });

  it('um 404 "em desenvolvimento" ao enviar (o eu estava velho) para o envio sem marcar falta de sinal e deixa o item guardado, sem recusa', async () => {
    guardar(item('real', 'real'));
    const f = simularApi({ 'POST /api/ocorrencias/real/reabrir': { status: 404, corpo: { erro: MSG_MODULO_EM_DESENVOLVIMENTO } } });
    montar();
    await waitFor(() => expect(enviados(f)).toEqual(['/api/ocorrencias/real/reabrir']));
    await new Promise((r) => setTimeout(r, 150));
    expect(mao.semSinal).toBe(false);
    expect(guardados().map((i) => i.recusa)).toEqual([null]);
  });
});
