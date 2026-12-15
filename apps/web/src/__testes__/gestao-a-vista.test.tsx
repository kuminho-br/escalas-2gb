import type { GestaoAVista as Dados } from 'contratos';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { consultaGestaoAVista } from '@/api/inicio';
import { entrarNoModo, sairDoModo } from '@/laboratorio/modo';
import { GestaoAVista } from '@/componentes/inicio/GestaoAVista';
import { abrir, chamadasA, EU_EXEMPLO, simularApi, trava } from './apoio';

// 6.102.6, Tarefa 2: a "Gestão à vista" da tela inicial, embaixo dos módulos, na coluna da esquerda: quatro números grandes com legenda; em âmbar o que pede atenção. Dados fictícios.
const ROTA = 'GET /api/inicio/gestao-a-vista';
const DA_GESTAO: Dados = {
  perfil: 'gestao', titulo: 'Gestão à vista', aoLado: '1ª SB, agora',
  numeros: [
    { valor: '3', legenda: 'vagas vazias em dezembro', atencao: true },
    { valor: '24', legenda: 'de serviço agora', atencao: false },
    { valor: '1', legenda: 'permuta aguardando', atencao: true },
    { valor: '18/24', legenda: 'leram a instrução', atencao: false },
  ],
};
const DO_MILITAR: Dados = {
  perfil: 'militar', titulo: 'Você, em dezembro', aoLado: 'SD ANDRADE',
  numeros: [
    { valor: '6', legenda: 'serviços seus em dezembro', atencao: false },
    { valor: '72 h', legenda: 'escaladas para você', atencao: false },
    { valor: '1', legenda: 'instrução para ler', atencao: true },
    { valor: '0', legenda: 'permutas pendentes', atencao: false },
  ],
};
const abrirInicio = async (corpo: Dados | null | 'erro', extra: Parameters<typeof simularApi>[0] = {}) => {
  const fetchFalso = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA]: corpo === 'erro' ? { status: 500, corpo: { erro: 'Fora do ar.' } } : { status: 200, corpo }, ...extra });
  const router = abrir('/');
  await screen.findByRole('heading', { level: 1 });
  return { fetchFalso, router };
};
const secao = (nome: string | RegExp) => screen.findByRole('region', { name: nome });

describe('o desenho da Gestão à vista', () => {
  it('mostra o título, o que vem ao lado dele e os quatro números com as legendas, na ordem', () => {
    render(<GestaoAVista dados={DA_GESTAO} />);
    const s = screen.getByRole('region', { name: /Gestão à vista/ });
    expect(within(s).getByRole('heading', { level: 2 })).toHaveTextContent('Gestão à vista');
    expect(within(s).getByText('1ª SB, agora')).toBeInTheDocument();
    const itens = within(s).getAllByRole('listitem');
    expect(itens.map((i) => i.textContent)).toEqual([
      expect.stringMatching(/^3vagas vazias em dezembro/),
      expect.stringMatching(/^24de serviço agora$/),
      expect.stringMatching(/^1permuta aguardando/),
      expect.stringMatching(/^18\/24leram a instrução$/),
    ]);
  });

  it('o número que pede atenção tem a marca de âmbar e o leitor de tela ouve que pede atenção; os outros nunca', () => {
    render(<GestaoAVista dados={DA_GESTAO} />);
    const itens = screen.getAllByRole('listitem');
    expect(itens.map((i) => i.hasAttribute('data-atencao'))).toEqual([true, false, true, false]);
    expect(itens.map((i) => within(i).getByText(/^(3|24|1|18\/24)$/).classList.contains('text-falta'))).toEqual([true, false, true, false]);
    // o âmbar é a cor; o tamanho de 32 px não pode se perder (o `tailwind-merge` tomaria `text-vista` por cor e deixaria só `text-falta`: visto na foto)
    expect(within(itens[0]!).getByText('3')).toHaveClass('text-falta', 'text-vista', 'font-numero');
    expect(within(itens[0]!).getByText('pede atenção')).toHaveClass('sr-only');
    expect(within(itens[1]!).queryByText('pede atenção')).toBeNull();
  });

  it('a versão do militar: "Você, em dezembro", o posto e o nome ao lado, e as horas com " h"', () => {
    render(<GestaoAVista dados={DO_MILITAR} />);
    const s = screen.getByRole('region', { name: /Você, em dezembro/ });
    expect(within(s).getByText('SD ANDRADE')).toBeInTheDocument();
    expect(within(s).getByText('72 h')).toBeInTheDocument();
    expect(within(s).getByText('0')).not.toHaveClass('text-falta');
    expect(within(s).getByText('1')).toHaveClass('text-falta');
  });

  it('o número grande usa a fonte de números e os quatro ficam em 2 colunas, e em 4 a partir de md', () => {
    render(<GestaoAVista dados={DA_GESTAO} />);
    const lista = screen.getAllByRole('listitem')[0]!.parentElement!;
    expect(lista).toHaveClass('grid-cols-2', 'md:grid-cols-4');
    expect(screen.getByText('18/24')).toHaveClass('font-numero', 'text-vista');
  });

  // Review Focus 4
  it('a seção não anima: nenhuma animação nem transição de movimento', () => {
    render(<GestaoAVista dados={DA_GESTAO} />);
    const todas = [screen.getByRole('region', { name: /Gestão à vista/ }), ...screen.getAllByRole('listitem')];
    for (const el of todas) expect(el.className).not.toMatch(/animate|transition|duration/);
  });

  // Review Focus 5
  it('o nome longo da unidade quebra ao lado do título, sem rolar para o lado', () => {
    render(<GestaoAVista dados={{ ...DA_GESTAO, aoLado: 'Seção de Operações Aéreas e de Salvamento do Grupamento Marítimo, agora' }} />);
    const titulo = screen.getByRole('heading', { level: 2 });
    expect(titulo).toHaveClass('flex-wrap');
    expect(screen.getByText(/Seção de Operações Aéreas/)).toHaveClass('min-w-0', 'break-words');
    expect(screen.getByRole('region', { name: /Gestão à vista/ })).toHaveClass('min-w-0');
  });
});

describe('a Gestão à vista na tela inicial', () => {
  it('quem tem nível de acesso vê a Gestão à vista com os quatro números', async () => {
    await abrirInicio(DA_GESTAO);
    const s = await secao(/Gestão à vista/);
    expect(within(s).getAllByRole('listitem')).toHaveLength(4);
    expect(within(s).getByText('vagas vazias em dezembro')).toBeInTheDocument();
  });

  it('quem não tem vê "Você, em dezembro"', async () => {
    await abrirInicio(DO_MILITAR);
    const s = await secao(/Você, em dezembro/);
    expect(within(s).getByText('serviços seus em dezembro')).toBeInTheDocument();
  });

  it('a consulta leva a unidade de trabalho da conta', async () => {
    const { fetchFalso } = await abrirInicio(DA_GESTAO);
    await secao(/Gestão à vista/);
    const pedidos = fetchFalso.mock.calls.map(([e]) => new URL(typeof e === 'string' ? e : e instanceof URL ? e.href : e.url, 'http://localhost')).filter((u) => u.pathname === '/api/inicio/gestao-a-vista');
    expect(pedidos.map((u) => u.searchParams.get('unidade'))).toEqual(['u-1sb']);
  });

  it('com a resposta nula, a seção não aparece nem deixa o lugar reservado', async () => {
    await abrirInicio(null);
    await waitFor(() => expect(document.querySelector('[data-lugar-da-vista]')).toBeNull());
    expect(screen.queryByRole('region', { name: /Gestão à vista|Você, em/ })).toBeNull();
  });

  it('se a API falha, a seção não aparece, sem mensagem', async () => {
    await abrirInicio('erro');
    await waitFor(() => expect(document.querySelector('[data-lugar-da-vista]')).toBeNull());
    expect(screen.queryByRole('region', { name: /Gestão à vista|Você, em/ })).toBeNull();
    expect(screen.queryByText('Fora do ar.')).toBeNull();
  });

  it('enquanto carrega, o lugar fica reservado, com a faixa refletiva, e dá lugar à seção quando chega', async () => {
    const { espera, soltar } = trava();
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA]: { status: 200, corpo: DA_GESTAO, espera } });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    const lugar = await waitFor(() => {
      const el = document.querySelector('[data-lugar-da-vista]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(lugar).toHaveAttribute('aria-hidden', 'true');
    // 6.205: no real são quatro números, em duas linhas no celular
    expect(lugar).toHaveClass('h-56', 'md:h-32');
    expect(lugar.querySelector('[data-faixa-refletiva]')).not.toBeNull();
    soltar();
    await secao(/Gestão à vista/);
    expect(document.querySelector('[data-lugar-da-vista]')).toBeNull();
  });

  it('a seção fica embaixo das três colunas (6.183), com a chegada dos cartões', async () => {
    await abrirInicio(DA_GESTAO);
    const s = await secao(/Gestão à vista/);
    const modulos = screen.getByRole('navigation', { name: 'Módulos' });
    // depois das colunas, e não dentro delas; a chegada é a dos cartões (o `data-chegada` só existe enquanto a animação do login pousa)
    const colunas = modulos.closest('.v5-tela')!;
    expect(colunas.contains(s)).toBe(false);
    expect(s.closest('.cartao-da-chegada')).not.toBeNull();
    expect(colunas.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

// 6.176: a Gestão à vista fica guardada por 60 s, e o que foi lido não sai da memória da página: ao voltar de outro módulo a seção aparece de pronto
describe('a Gestão à vista guardada (6.176)', () => {
  it('a consulta vale 60 s e não sai da memória da página', () => {
    const q = consultaGestaoAVista('u-1sb');
    expect(q.staleTime).toBe(60_000);
    expect(q.gcTime).toBe(Infinity);
  });

  it('ao voltar de outro módulo, a seção aparece de pronto, sem o lugar reservado e sem pedir de novo', async () => {
    const { fetchFalso, router } = await abrirInicio(DA_GESTAO);
    await secao(/Gestão à vista/);
    await act(() => router.navigate({ to: '/minha-ficha' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: /Gestão à vista/ })).toBeNull());
    await act(() => router.navigate({ to: '/' }));
    // de pronto: já na primeira leitura da tela, sem esperar nada
    expect(screen.getByRole('region', { name: /Gestão à vista/ })).toBeInTheDocument();
    expect(document.querySelector('[data-lugar-da-vista]')).toBeNull();
    expect(chamadasA(fetchFalso, ROTA)).toBe(1);
  });
});

// 6.205: as Instruções saíram do Laboratório para o real; o número delas (6.188) acompanha
describe('o número das instruções (6.205)', () => {
  const marcada = (d: Dados): Dados => ({ ...d, numeros: d.numeros.map((n) => (/instrução/.test(n.legenda) ? { ...n, instrucao: true } : n)) });
  afterEach(() => sairDoModo());

  // Review Focus 1
  it.each([['da gestão', DA_GESTAO], ['do militar', DO_MILITAR]])('no real, os números %s são os quatro, com o das instruções', (_, dados) => {
    render(<GestaoAVista dados={marcada(dados)} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByText(/instrução/)).toBeInTheDocument();
    expect(screen.getByRole('list')).toHaveClass('grid-cols-2', 'md:grid-cols-4');
  });

  // Review Focus 2
  it.each([['da gestão', DA_GESTAO], ['do militar', DO_MILITAR]])('no Laboratório, onde as Instruções não existem, os números %s são três, sem o delas', (_, dados) => {
    entrarNoModo();
    render(<GestaoAVista dados={marcada(dados)} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByText(/instrução/)).toBeNull();
    // três colunas, para não sobrar um buraco na grade
    expect(screen.getByRole('list')).toHaveClass('grid-cols-3');
  });
});
