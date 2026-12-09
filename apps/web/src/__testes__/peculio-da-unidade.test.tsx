import type { LinhaDaConsulta, ListaDoPeculio } from 'contratos';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { mesAtual } from '@/lib/meses';
import { abrir, escolherNaArvore, EU_EXEMPLO, simularApi } from './apoio';

// Entrega 6.50, Task 3: o Pecúlio da unidade com "Incluir as unidades de baixo" à escolha e a lista com divisória (a mesma peça da pesquisa). Dados fictícios (D7).
const MES = mesAtual();
const GESTOR_GB: EuDaApi = {
  ...EU_EXEMPLO,
  papeis: [{ papel: 'gestor', unidadeId: 'u-gb', unidadeSigla: '2º GB' }],
  unidades: [{ id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null }, ...EU_EXEMPLO.unidades],
};
const LISTA: ListaDoPeculio = {
  militares: [
    { militarId: 'm1', matricula: '100001-1', posto: 'SD', nomeGuerra: 'ANDRADE', nomeCompleto: 'João da Silva Andrade', lotacao: '1ª SB', lotacaoId: 'u-1sb', telefone: null, email: null, pendencias: [] },
    { militarId: 'm2', matricula: '100002-2', posto: 'CB', nomeGuerra: 'BARRETO', nomeCompleto: null, lotacao: '2º GB', lotacaoId: 'u-gb', telefone: null, email: null, pendencias: [] },
  ],
};
const SO_DO_GB: ListaDoPeculio = { militares: [LISTA.militares[1]!] };
const ROTA = '/api/unidades/u-gb/peculio';

/** A lista de baixo (ligado) e a só da unidade (abaixo=nao) são duas respostas: a simulação ignora a query, então o pedido é olhado aqui. */
function api(soDireto: ListaDoPeculio = SO_DO_GB, comAsDeBaixo: ListaDoPeculio = LISTA, espera?: Promise<unknown>) {
  const f = simularApi({ '/api/eu': { status: 200, corpo: GESTOR_GB }, [`GET ${ROTA}`]: { status: 200, corpo: comAsDeBaixo } });
  const padrao = f.getMockImplementation()!;
  f.mockImplementation(async (entrada, init) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    if (url.includes(ROTA) && url.includes('abaixo=nao')) {
      await espera;
      return new Response(JSON.stringify(soDireto), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return padrao(entrada, init);
  });
  return f;
}
const pedidos = (f: ReturnType<typeof simularApi>) => f.mock.calls.map(([e]) => String(e)).filter((u) => u.includes(ROTA));
const interruptor = () => screen.findByRole('checkbox', { name: 'Incluir as unidades de baixo' });

afterEach(() => {
  try {
    window.localStorage.clear();
  } catch {
    /* sem armazenamento */
  }
  vi.restoreAllMocks();
});

describe('Incluir as unidades de baixo (6.50)', () => {
  it('começa ligado: a lista traz as unidades de baixo, e o pedido não leva "abaixo"', async () => {
    const f = api();
    abrir('/peculio');
    expect(await interruptor()).toBeChecked();
    await screen.findByRole('list', { name: 'Militares do Pecúlio' });
    expect(pedidos(f).every((u) => !u.includes('abaixo='))).toBe(true);
    expect(pedidos(f)[0]).toContain(`mes=${MES}`);
  });

  it('desligar pede só os lotados direto na unidade (abaixo=nao) e mostra o que veio', async () => {
    const f = api();
    abrir('/peculio');
    await userEvent.click(await interruptor());
    await waitFor(() => expect(pedidos(f).some((u) => u.includes('abaixo=nao'))).toBe(true));
    const lista = await screen.findByRole('list', { name: 'Militares do Pecúlio' });
    await waitFor(() => expect(within(lista).getAllByRole('listitem')).toHaveLength(1));
    expect(within(lista).getByText('BARRETO')).toBeInTheDocument();
    expect(await interruptor()).not.toBeChecked();
  });

  it('a escolha fica lembrada no navegador: ao voltar à tela, ela começa como a pessoa deixou', async () => {
    const f = api();
    abrir('/peculio');
    await userEvent.click(await interruptor());
    await waitFor(() => expect(window.localStorage.getItem('peculio:incluir-as-de-baixo')).toBe('nao'));
    cleanup();
    const g = api();
    abrir('/peculio');
    expect(await interruptor()).not.toBeChecked();
    await waitFor(() => expect(pedidos(g)[0]).toContain('abaixo=nao'));
    expect(pedidos(f).length).toBeGreaterThan(0);
  });

  it('sem armazenamento (o localStorage lança erro), a tela abre ligada e muda sem quebrar', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('sem armazenamento');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('sem armazenamento');
    });
    api();
    abrir('/peculio');
    expect(await interruptor()).toBeChecked();
    await userEvent.click(await interruptor());
    expect(await interruptor()).not.toBeChecked();
  });

  it('(pool 30 f) religar "Incluir as unidades de baixo" não traz de volta a lotação escolhida antes: o filtro volta a "Todas"', async () => {
    api();
    abrir('/peculio');
    const itens = async () => within(await screen.findByRole('list', { name: 'Militares do Pecúlio' }));
    await escolherNaArvore(await screen.findByLabelText('Lotação'), /1ª SB/);
    await waitFor(async () => expect((await itens()).getAllByRole('listitem')).toHaveLength(1));
    expect((await itens()).getByText('ANDRADE')).toBeInTheDocument();
    // desliga (o filtro sai de cena) e religa: a lista inteira, e não a de antes
    await userEvent.click(await interruptor());
    await waitFor(async () => expect((await itens()).queryByText('ANDRADE')).toBeNull());
    await userEvent.click(await interruptor());
    await waitFor(async () => expect((await itens()).getAllByRole('listitem')).toHaveLength(2));
    expect((await itens()).getByText('ANDRADE')).toBeInTheDocument();
    expect((await itens()).getByText('BARRETO')).toBeInTheDocument();
  });

  it('Review Focus 4: desligado numa unidade sem ninguém lotado direto nela, a lista diz isso e como achar os de baixo', async () => {
    api({ militares: [] });
    abrir('/peculio');
    await userEvent.click(await interruptor());
    expect(await screen.findByText('Nenhum militar lotado direto em 2º GB. Ligue "Incluir as unidades de baixo".')).toBeInTheDocument();
  });

  it('ligado e sem ninguém, a frase é a de sempre (cadastrar ou importar)', async () => {
    api(undefined, { militares: [] });
    abrir('/peculio');
    expect(await screen.findByText(/Nenhum militar lotado\. Cadastre com "Novo militar" ou use "Importar"\./)).toBeInTheDocument();
  });
});

describe('a lista com divisória e o lugar dos aniversários (6.50)', () => {
  it('a lista da unidade tem as linhas separadas por uma divisória (a mesma peça da pesquisa)', async () => {
    api();
    abrir('/peculio');
    const lista = await screen.findByRole('list', { name: 'Militares do Pecúlio' });
    expect(lista.className).toContain('divide-y');
    expect(lista.className).toContain('divide-linha');
  });

  it('a pesquisa mostra cada militar numa ficha com borda própria (6.135): a divisória única é só da lista do Pecúlio da unidade', async () => {
    const COMUM = { ...EU_EXEMPLO, papeis: [] };
    const linha: LinhaDaConsulta = { id: 'm1', postoGrad: 'SD', nomeGuerra: 'ANDRADE', nomeCompleto: 'Fulano', matricula: '100001-1', lotacao: '1ª SB', quadro: 'QBMG' };
    simularApi({
      '/api/eu': { status: 200, corpo: COMUM },
      'GET /api/consulta/unidades': { status: 200, corpo: [] },
      'POST /api/consulta/militares/buscar': { status: 200, corpo: { militares: [linha, { ...linha, id: 'm2', nomeGuerra: 'BARRETO' }], haMais: false, naoEncontradas: [] } },
    });
    abrir('/peculio/pesquisar?texto=andrade');
    const lista = await screen.findByRole('list', { name: 'Militares encontrados' });
    expect(lista.className).not.toContain('divide-y');
    for (const ficha of within(lista).getAllByRole('listitem')) expect(ficha.className).toContain('border');
  });

  it('os aniversariantes saíram do lado da lista: eles estão na tela Aniversários', async () => {
    api(undefined, { ...LISTA, aniversariantes: [{ militarId: 'm2', posto: 'CB', nomeGuerra: 'BARRETO', dia: 5, lotacao: '2º GB' }] });
    abrir('/peculio');
    await screen.findByRole('list', { name: 'Militares do Pecúlio' });
    expect(screen.queryByRole('heading', { name: 'Aniversariantes do mês' })).toBeNull();
  });
});

describe('achados da revisão da 6.50', () => {
  it('mudar o interruptor não desmonta a caixa: ela continua na tela, com o foco, enquanto a lista nova chega', async () => {
    let chegou!: () => void;
    const espera = new Promise<void>((r) => (chegou = r));
    api(SO_DO_GB, LISTA, espera);
    abrir('/peculio');
    const caixa = await interruptor();
    await userEvent.click(caixa);
    // a resposta ainda não chegou: a caixa é a mesma (o foco do teclado não se perde) e a busca não some
    expect(caixa).toBeInTheDocument();
    expect(caixa).toHaveFocus();
    expect(screen.getByRole('textbox', { name: 'Buscar por nome ou matrícula' })).toBeInTheDocument();
    chegou();
    const lista = await screen.findByRole('list', { name: 'Militares do Pecúlio' });
    await waitFor(() => expect(within(lista).getAllByRole('listitem')).toHaveLength(1));
    expect(caixa).toBeInTheDocument();
  });

  it('no trilho, só o item da tela aberta fica destacado: em "Pecúlio Geral", o "Pecúlio da unidade" não', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: GESTOR_GB }, 'GET /api/consulta/unidades': { status: 200, corpo: [] } });
    abrir('/peculio/pesquisar');
    const pesquisar = await screen.findByRole('link', { name: 'Pecúlio Geral' });
    expect(pesquisar).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Pecúlio da unidade' })).not.toHaveAttribute('aria-current');
  });
});

describe('o filtro de lotação com o interruptor desligado (6.53, item 22)', () => {
  const COM_ARVORE: EuDaApi = {
    ...GESTOR_GB,
    unidades: [
      { id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null },
      { id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: 'u-gb' },
    ],
  };
  const abrirOFiltro = async () => {
    await userEvent.click(await screen.findByLabelText('Lotação'));
    await screen.findAllByRole('tree');
    const abrirTudo = screen.queryByRole('button', { name: 'Abrir tudo' });
    if (abrirTudo) await userEvent.click(abrirTudo);
    localStorage.removeItem('arvore:aberta-toda');
    return screen.getAllByRole('treeitem').map((i) => i.getAttribute('aria-label'));
  };

  it('ligado, o filtro oferece a unidade e as de baixo; desligado, só a unidade', async () => {
    const f = simularApi({ '/api/eu': { status: 200, corpo: COM_ARVORE }, [`GET ${ROTA}`]: { status: 200, corpo: LISTA } });
    const padrao = f.getMockImplementation()!;
    f.mockImplementation(async (e, i) => (String(e).includes(ROTA) && String(e).includes('abaixo=nao')
      ? new Response(JSON.stringify(SO_DO_GB), { status: 200, headers: { 'Content-Type': 'application/json' } })
      : padrao(e, i)));
    abrir('/peculio');
    const ligado = await abrirOFiltro();
    expect(ligado.some((n) => n?.startsWith('1ª SB'))).toBe(true);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await interruptor());
    await screen.findByText('BARRETO');
    const desligado = await abrirOFiltro();
    expect(desligado).toEqual(['2º GB']);
  });
});

// 6.78: as plaquinhas da ficha copiam (matrícula, telefone, e-mail) sem abrir a ficha, e "Só com pendência de cadastro" filtra a lista. Dados fictícios.
describe('as plaquinhas que copiam e a caixa "Só com pendência de cadastro" (6.78)', () => {
  const COMPLETO = { militarId: 'm1', matricula: '100123-4', posto: 'SD', nomeGuerra: 'ANDRADE', nomeCompleto: 'João da Silva Andrade', lotacao: '1ª SB', lotacaoId: 'u-1sb', telefone: '(81) 90000-0001', email: 'andrade@exemplo.test', pendencias: [] };
  const SEM_CONTATO = { militarId: 'm2', matricula: '100124-5', posto: 'CB', nomeGuerra: 'BARRETO', nomeCompleto: 'Maria Barreto', lotacao: '2º GB', lotacaoId: 'u-gb', telefone: null, email: null, pendencias: ['Telefone', 'E-mail'] };
  const OUTRO = { militarId: 'm3', matricula: '100125-6', posto: 'SD', nomeGuerra: 'CARVALHO', nomeCompleto: 'Pedro Carvalho', lotacao: '1ª SB', lotacaoId: 'u-1sb', telefone: '(81) 90000-0003', email: 'carvalho@exemplo.test', pendencias: [] };
  const TRES: ListaDoPeculio = { militares: [COMPLETO, SEM_CONTATO, OUTRO] };
  /** A ficha (o item da lista) do militar de nome de guerra `nome`. */
  const ficha = async (nome: string) => {
    const lista = await screen.findByRole('list', { name: 'Militares do Pecúlio' });
    return within(await waitFor(() => {
      const li = within(lista).queryAllByRole('listitem').find((i) => i.textContent?.includes(nome));
      if (!li) throw new Error(`sem a ficha de ${nome}`);
      return li;
    }));
  };
  const clipboard = (writeText: (t: string) => Promise<void>) => Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

  it('clicar na matrícula copia e não abre a ficha', async () => {
    const copiar = vi.fn().mockResolvedValue(undefined);
    clipboard(copiar);
    api(TRES, TRES);
    const roteador = abrir('/peculio');
    const andrade = await ficha('ANDRADE');
    await userEvent.click(andrade.getByRole('button', { name: 'Copiar matrícula 100123-4' }));
    expect(copiar).toHaveBeenCalledWith('100123-4');
    expect(await andrade.findByText('Copiado')).toBeInTheDocument();
    expect(roteador.state.location.pathname).toBe('/peculio');
    // o telefone e o e-mail também copiam
    await userEvent.click(andrade.getByRole('button', { name: 'Copiar telefone (81) 90000-0001' }));
    expect(copiar).toHaveBeenLastCalledWith('(81) 90000-0001');
    await userEvent.click(andrade.getByRole('button', { name: 'Copiar e-mail andrade@exemplo.test' }));
    expect(copiar).toHaveBeenLastCalledWith('andrade@exemplo.test');
    expect(roteador.state.location.pathname).toBe('/peculio');
  });

  it('"Copiado" some depois de 1,5 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      clipboard(vi.fn().mockResolvedValue(undefined));
      api(TRES, TRES);
      abrir('/peculio');
      const andrade = await ficha('ANDRADE');
      await userEvent.click(andrade.getByRole('button', { name: 'Copiar matrícula 100123-4' }));
      expect(await andrade.findByText('Copiado')).toBeInTheDocument();
      await act(async () => { await vi.advanceTimersByTimeAsync(1600); });
      expect(andrade.queryByText('Copiado')).toBeNull();
      expect(andrade.getByRole('button', { name: 'Copiar matrícula 100123-4' })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('cópia recusada mostra "Não foi possível copiar."', async () => {
    clipboard(vi.fn().mockRejectedValue(new Error('negado')));
    api(TRES, TRES);
    const roteador = abrir('/peculio');
    const andrade = await ficha('ANDRADE');
    await userEvent.click(andrade.getByRole('button', { name: 'Copiar matrícula 100123-4' }));
    expect(await andrade.findByText('Não foi possível copiar.')).toBeInTheDocument();
    expect(andrade.queryByText('Copiado')).toBeNull();
    expect(roteador.state.location.pathname).toBe('/peculio');
  });

  it('"Sem e-mail" e "Sem telefone" não são botões', async () => {
    api(TRES, TRES);
    abrir('/peculio');
    const barreto = await ficha('BARRETO');
    expect(barreto.getByText('Sem telefone')).toBeInTheDocument();
    expect(barreto.getByText('Sem e-mail')).toBeInTheDocument();
    expect(barreto.queryByRole('button', { name: /Sem (telefone|e-mail)/ })).toBeNull();
    // só a matrícula copia, nessa ficha
    expect(barreto.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Copiar matrícula 100124-5']);
  });

  it('o nome ainda abre a ficha, e as plaquinhas ficam fora do link', async () => {
    api(TRES, TRES);
    const roteador = abrir('/peculio');
    const andrade = await ficha('ANDRADE');
    const link = andrade.getByRole('link', { name: /ANDRADE/ });
    expect(link).toHaveAttribute('href', '/peculio/militar/m1');
    expect(within(link).queryByRole('button')).toBeNull();
    await userEvent.click(link);
    await waitFor(() => expect(roteador.state.location.pathname).toBe('/peculio/militar/m1'));
  });

  it('"Só com pendência de cadastro" mostra só quem tem ⚠', async () => {
    api(TRES, TRES);
    abrir('/peculio');
    const caixa = await screen.findByRole('checkbox', { name: 'Só com pendência de cadastro' });
    expect(caixa).not.toBeChecked();
    await ficha('CARVALHO');
    expect(within(screen.getByRole('list', { name: 'Militares do Pecúlio' })).getAllByRole('listitem')).toHaveLength(3);
    await userEvent.click(caixa);
    const itens = within(screen.getByRole('list', { name: 'Militares do Pecúlio' })).getAllByRole('listitem');
    expect(itens).toHaveLength(1);
    expect(itens[0]).toHaveTextContent('BARRETO');
    // com uma busca que não o pega, a lista diz que não há
    await userEvent.type(screen.getByRole('textbox', { name: 'Buscar por nome ou matrícula' }), 'andrade');
    expect(await screen.findByText('Nenhum militar com pendência de cadastro.')).toBeInTheDocument();
    // desmarcada, volta quem a busca pega
    await userEvent.click(caixa);
    expect(screen.queryByText('Nenhum militar com pendência de cadastro.')).toBeNull();
    expect(within(screen.getByRole('list', { name: 'Militares do Pecúlio' })).getAllByRole('listitem')).toHaveLength(1);
  });

  it('a caixa vem desmarcada a cada visita, sem lembrança no navegador', async () => {
    api(TRES, TRES);
    abrir('/peculio');
    const caixa = await screen.findByRole('checkbox', { name: 'Só com pendência de cadastro' });
    await userEvent.click(caixa);
    expect(window.localStorage.getItem('peculio:so-com-pendencia')).toBeNull();
    expect(Object.keys(window.localStorage).some((k) => k.includes('pendencia'))).toBe(false);
  });
});

describe('"Pecúlio de": a soma dos alcances (6.93.1)', () => {
  const SP = { id: 'u-sp', sigla: 'SP', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', 'DA', 'SP'], nivel: 5, tipo: 'secao_administrativa', maeId: null };
  const GB = ['CBMPE', 'DGO', 'DInter/1', '2º GB'];
  /** A Seção de Pessoal: nível na própria unidade (a hierarquia) e o Pecúlio sobre o 2º GB, com as de baixo (uma competência). */
  const DA_SP: EuDaApi = {
    ...EU_EXEMPLO,
    papeis: [{ papel: 'escalante', unidadeId: 'u-sp', unidadeSigla: 'SP' }],
    unidades: [SP],
    unidade: SP,
    assuntos: [
      { assunto: 'peculio', unidadeId: 'u-sp', incluiAbaixo: true, origem: 'hierarquia', alcanceCaminho: SP.caminho },
      { assunto: 'peculio', unidadeId: 'u-gb', incluiAbaixo: true, origem: 'competencia', alcanceCaminho: GB },
    ],
  } as EuDaApi;
  const lista = (m: string, sigla: string, id: string): ListaDoPeculio => ({ militares: [{ militarId: m, matricula: '100801-1', posto: 'SD', nomeGuerra: `DE-${sigla}`, nomeCompleto: null, lotacao: sigla, lotacaoId: id, telefone: null, email: null, pendencias: [] }] });

  it('o seletor "Pecúlio de" aparece com mais de um alcance, vem no maior que contém a unidade de trabalho e troca a lista', async () => {
    const f = simularApi({ '/api/eu': { status: 200, corpo: DA_SP }, 'GET /api/unidades/u-gb/peculio': { status: 200, corpo: lista('m1', '2ª SB', 'u-2sb') }, 'GET /api/unidades/u-sp/peculio': { status: 200, corpo: lista('m2', 'SP', 'u-sp') } });
    abrir('/peculio');
    const seletor = await screen.findByLabelText('Pecúlio de');
    // o 2º GB contém a SP: é o maior alcance, e vem marcado
    expect(within(seletor).getAllByRole('option').map((o) => o.textContent)).toEqual(['2º GB', 'SP']);
    expect(seletor).toHaveValue('u-gb');
    expect(await screen.findByText('DE-2ª SB')).toBeInTheDocument();
    expect(f.mock.calls.some(([e]) => String(e).includes('/api/unidades/u-gb/peculio'))).toBe(true);
    await userEvent.selectOptions(seletor, 'u-sp');
    expect(await screen.findByText('DE-SP')).toBeInTheDocument();
    expect(screen.queryByText('DE-2ª SB')).toBeNull();
  });

  it('com um alcance só, não há seletor', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: GESTOR_GB }, [`GET ${ROTA}`]: { status: 200, corpo: LISTA } });
    abrir('/peculio');
    await screen.findByRole('list', { name: 'Militares do Pecúlio' });
    expect(screen.queryByLabelText('Pecúlio de')).toBeNull();
  });
});
