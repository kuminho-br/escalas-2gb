import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { consultaAcessos } from '@/api/inicio';
import type { EuDaApi } from '@/api/eu';
import { estadoDaEntrada } from '@/lib/entrada-no-modulo';
import { cartaDoEndereco } from '@/lib/modulos';
import { abrir, chamadasA, EU_EXEMPLO, simularApi, trava } from './apoio';

// 6.102.2, Tarefa 2: contar as entradas em cada carta e ordenar o mosaico pelo uso. Nomes fictícios.
const GET = 'GET /api/eu/acessos';
const POST = 'POST /api/eu/acessos';
const PADRAO = ['Confecção de escalas', 'Pecúlio Digital', 'Árvore hierárquica', 'Visualização de escalas', 'Meu voluntariado', 'Minha ficha', 'Instruções', 'Quiz da instrução', 'Ocorrências', 'Configurações', 'Laboratório'];
const ADMINISTRADOR: EuDaApi = { ...EU_EXEMPLO, papeis: [{ papel: 'administrador', unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] };

type Rotas = Parameters<typeof simularApi>[0];
const montar = (acessos: Rotas[string] | Record<string, number>, caminho = '/', eu: EuDaApi = EU_EXEMPLO) => {
  const rotas: Rotas = {
    '/api/eu': { status: 200, corpo: eu },
    [GET]: typeof acessos === 'object' && 'status' in acessos ? (acessos as Rotas[string]) : acessos === 'rede' ? 'rede' : { status: 200, corpo: { acessos } },
    [POST]: { status: 204 },
  };
  const fetchFalso = simularApi(rotas);
  const router = abrir(caminho);
  return { rotas, fetchFalso, router };
};
const mosaico = () => screen.getByRole('navigation', { name: 'Módulos' });
const nomes = () => within(mosaico()).getAllByRole('listitem').map((li) => li.querySelector('b')?.textContent);
const cartasNaTela = async () => {
  await screen.findByRole('link', { name: /Minha ficha/ });
  return nomes();
};
const enviadas = (fetchFalso: ReturnType<typeof simularApi>) => fetchFalso.mock.calls.filter(([e, init]) => String(e).endsWith('/api/eu/acessos') && init?.method === 'POST').map(([, init]) => (JSON.parse(String(init!.body)) as { carta: string }).carta);
const foraDoInicio = () => waitFor(() => expect(screen.queryByRole('navigation', { name: 'Módulos' })).toBeNull());
const tamanho = (li: HTMLElement) => (li.classList.contains('row-span-2') ? 'grande' : li.classList.contains('col-span-2') ? 'largo' : 'normal');

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a carta de um endereço (6.102.2)', () => {
  it('um só Pecúlio: a pesquisa, a consulta e a ficha aberta por elas contam na carta dele (6.113)', () => {
    for (const caminho of ['/peculio/pesquisar', '/consulta', '/consulta/abc', '/Peculio/Pesquisar']) expect(cartaDoEndereco(caminho, {}), caminho).toBe('peculio');
    expect(cartaDoEndereco('/peculio/militar/1', { de: 'pesquisa' })).toBe('peculio');
    expect(cartaDoEndereco('/meu-voluntariado', {})).toBe('meu-voluntariado');
    expect(cartaDoEndereco('/peculio', {})).toBe('peculio');
    expect(cartaDoEndereco('/peculio/militar/1', {})).toBe('peculio');
    expect(cartaDoEndereco('/peculio/aniversarios', {})).toBe('peculio');
    expect(cartaDoEndereco('/escala-do-mes', {})).toBe('escalas');
    expect(cartaDoEndereco('/minha-escala', {})).toBe('visualizacao');
    expect(cartaDoEndereco('/', {})).toBeNull();
    expect(cartaDoEndereco('/laboratorio/retornos', {})).toBeNull();
  });
});

describe('contar as entradas (6.102.2)', () => {
  it('entrar numa carta conta uma vez; navegar dentro dela não conta de novo', async () => {
    const { fetchFalso, router } = montar({}, '/grade');
    await waitFor(() => expect(enviadas(fetchFalso)).toEqual(['escalas']));
    await router.navigate({ to: '/escala-do-mes' });
    await router.navigate({ to: '/' });
    await cartasNaTela();
    expect(enviadas(fetchFalso)).toEqual(['escalas']);
    await router.navigate({ to: '/grade' });
    await waitFor(() => expect(enviadas(fetchFalso)).toEqual(['escalas', 'escalas']));
  });

  it('passar de uma carta a outra conta cada uma, e a barrada não conta', async () => {
    const { fetchFalso, router } = montar({}, '/minha-ficha', { ...EU_EXEMPLO, papeis: [] });
    await waitFor(() => expect(enviadas(fetchFalso)).toEqual(['minha-ficha']));
    await router.navigate({ to: '/peculio/pesquisar' });
    await waitFor(() => expect(enviadas(fetchFalso)).toEqual(['minha-ficha', 'peculio']));
    // o militar sem nível de acesso não vê a Árvore hierárquica: volta ao início, e nada é contado
    await router.navigate({ to: '/estrutura' });
    await cartasNaTela();
    expect(enviadas(fetchFalso)).toEqual(['minha-ficha', 'peculio']);
  });

  it('o registro que falha não atrapalha nem é repetido', async () => {
    const { rotas, fetchFalso, router } = montar({});
    rotas[POST] = 'rede';
    await cartasNaTela();
    await router.navigate({ to: '/minha-ficha' });
    await waitFor(() => expect(chamadasA(fetchFalso, POST)).toBe(1));
    await foraDoInicio();
    expect(screen.queryByText(/Sem conexão/)).toBeNull();
    expect(chamadasA(fetchFalso, POST)).toBe(1);
  });

  it('guarda a carta de onde a pessoa veio; uma tela sem carta a esquece', async () => {
    const { router } = montar({}, '/minha-ficha', ADMINISTRADOR);
    await waitFor(() => expect(estadoDaEntrada().cartaAnterior).toBe('minha-ficha'));
    await router.navigate({ to: '/laboratorio/retornos' });
    await waitFor(() => expect(estadoDaEntrada().cartaAnterior).toBeNull());
  });
});

describe('a ordem pelo uso (6.102.2)', () => {
  it('a carta mais usada fica grande e as duas seguintes largas', async () => {
    montar({ 'minha-ficha': 9, visualizacao: 4, configuracoes: 4 });
    expect(await cartasNaTela()).toEqual(['Minha ficha', 'Visualização de escalas', 'Configurações', 'Confecção de escalas', 'Pecúlio Digital', 'Árvore hierárquica', 'Meu voluntariado', 'Instruções', 'Quiz da instrução', 'Ocorrências', 'Laboratório']);
    expect(within(mosaico()).getAllByRole('listitem').map(tamanho)).toEqual(['grande', 'largo', 'largo', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal']);
  });

  it('o Laboratório continua no fim, depois dos Retornos', async () => {
    montar({ configuracoes: 99, escalas: 1, peculio: 2 }, '/', ADMINISTRADOR);
    const lista = await cartasNaTela();
    expect(lista.slice(0, 3)).toEqual(['Configurações', 'Pecúlio Digital', 'Confecção de escalas']);
    expect(lista.slice(-2)).toEqual(['Retornos do Laboratório', 'Laboratório']);
  });

  it('sem os acessos vale a ordem padrão', async () => {
    montar({ status: 500, corpo: { erro: 'Falhou.' } });
    expect(await cartasNaTela()).toEqual(PADRAO);
    expect(screen.queryByText('Falhou.')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    // sem saber, a carta não diz que não há acesso nenhum
    expect(screen.getByRole('link', { name: /Minha ficha/ })).not.toHaveAttribute('title');
  });

  it('enquanto a resposta não chega, o lugar das cartas fica reservado', async () => {
    const t = trava();
    montar({ status: 200, corpo: { acessos: { 'minha-ficha': 2 } }, espera: t.espera });
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('link', { name: /Minha ficha/ })).toBeNull();
    const lugares = mosaico().querySelectorAll('li[data-lugar-da-carta]');
    expect(lugares).toHaveLength(11);
    expect([...lugares].map((li) => tamanho(li as HTMLElement))).toEqual(['grande', 'largo', 'largo', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal']);
    for (const li of lugares) expect(li).toHaveAttribute('aria-hidden', 'true');
    t.soltar();
    expect((await cartasNaTela())[0]).toBe('Minha ficha');
    expect(mosaico().querySelector('li[data-lugar-da-carta]')).toBeNull();
  });

  it('se a resposta demora demais, as cartas aparecem na ordem padrão e não trocam depois', async () => {
    const t = trava();
    const { router } = montar({ status: 200, corpo: { acessos: { 'minha-ficha': 2 } }, espera: t.espera });
    await screen.findByRole('link', { name: /Minha ficha/ }, { timeout: 4500 });
    expect(nomes()).toEqual(PADRAO);
    t.soltar();
    await waitFor(() => expect(router.options.context.queryClient.getQueryData(consultaAcessos.queryKey)).toBeDefined());
    expect(nomes()).toEqual(PADRAO);
  }, 10000);

  it('a ordem não muda com a tela aberta, e é refeita ao abrir a tela inicial de novo', async () => {
    const { rotas, router } = montar({ 'minha-ficha': 3 });
    expect((await cartasNaTela())[0]).toBe('Minha ficha');
    rotas[GET] = { status: 200, corpo: { acessos: { configuracoes: 50 } } };
    const cliente = router.options.context.queryClient;
    await cliente.refetchQueries({ queryKey: consultaAcessos.queryKey });
    expect(cliente.getQueryData(consultaAcessos.queryKey)).toEqual({ acessos: { configuracoes: 50 } });
    await new Promise((r) => setTimeout(r, 30));
    expect(nomes()[0]).toBe('Minha ficha');
    await router.navigate({ to: '/minha-ficha' });
    await foraDoInicio();
    await router.navigate({ to: '/' });
    await waitFor(() => expect(nomes()[0]).toBe('Configurações'));
  });

  it('a dica diz quantos acessos', async () => {
    montar({ 'minha-ficha': 1, configuracoes: 5 });
    await cartasNaTela();
    expect(screen.getByRole('link', { name: /Minha ficha/ })).toHaveAttribute('title', '1 acesso seu nos últimos 30 dias');
    expect(screen.getByRole('link', { name: /Configurações/ })).toHaveAttribute('title', '5 acessos seus nos últimos 30 dias');
    expect(screen.getByRole('link', { name: /Visualização de escalas/ })).toHaveAttribute('title', 'Nenhum acesso seu nos últimos 30 dias');
    // o Laboratório não é contado: não tem dica
    expect(within(mosaico()).getByRole('button', { name: /Laboratório/ })).not.toHaveAttribute('title');
  });
});
