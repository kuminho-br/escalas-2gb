import type { FichaDeConsulta, LinhaDaBusca, ResultadoDaBusca, UnidadeDaConsulta } from 'contratos';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, abrirCriterios, clicarBuscar, EU_EXEMPLO, simularApi } from './apoio';

// 6.135, Task 2: o Pecúlio Geral novo (a antiga "Pesquisar militares") e o "Possui / Não possui" nos filtros de valor. Dados fictícios.
const NIVEL = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-gb', unidadeSigla: '2º GB' }] };
const UNIDADES: UnidadeDaConsulta[] = [
  { id: 'u-cbmpe', sigla: 'CBMPE', nivel: 0, maeId: null }, { id: 'u-gb', sigla: '2º GB', nivel: 3, maeId: 'u-cbmpe' }, { id: 'u-1sb', sigla: '1ª SB', nivel: 5, maeId: 'u-gb' },
];
const linha = (id: string, nomeGuerra: string, extra: Partial<LinhaDaBusca> = {}): LinhaDaBusca => ({
  id, postoGrad: 'SD', nomeGuerra, nomeCompleto: `Fulano ${nomeGuerra}`, matricula: '100701-1', quadro: 'QBMG', equipe: 'Bravo', jornada: 'pronto', situacao: 'Ativa', unidadeId: 'u-1sb', lotacao: '1ª SB / 2º GB', podeAlterar: true, ...extra,
});
const BRAVO = linha('m1', 'ANDRADE');
const SEM_EQUIPE = linha('m2', 'BARRETO', { equipe: null, matricula: '100702-2' });
const RESULTADO: ResultadoDaBusca = { militares: [BRAVO, SEM_EQUIPE], haMais: false, naoEncontradas: [] };
const BUSCAR = 'POST /api/consulta/militares/buscar';
const FICHA: FichaDeConsulta = { id: 'm1', postoGrad: 'SD', nomeGuerra: 'ANDRADE', nomeCompleto: 'Fulano ANDRADE', matricula: '100701-1', lotacao: '1ª SB / 2º GB', quadro: 'QBMG', podeAbrirFichaCompleta: false };

function api(extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: NIVEL },
    'GET /api/consulta/unidades': { status: 200, corpo: UNIDADES },
    'GET /api/postos': { status: 200, corpo: [{ id: 'p-sd', sigla: 'SD', nome: 'Soldado', ordem: 1 }] },
    'GET /api/quadros': { status: 200, corpo: [{ id: 'q-bmg', sigla: 'QBMG', nome: 'Praças', oficial: false }] },
    'GET /api/situacoes-do-militar': { status: 200, corpo: [{ id: 's-ativa', nome: 'Ativa', escalavel: true, ativo: true }] },
    'GET /api/funcoes-do-militar': { status: 200, corpo: [{ id: 'f-chefe', nome: 'Chefe de seção', ativo: true }] },
    [BUSCAR]: { status: 200, corpo: RESULTADO },
    // quem não tem nível de acesso sobre o militar recebe 403 na ficha completa, e a tela mostra a de consulta
    'GET /api/militares/m1': { status: 403, corpo: { erro: 'Você não tem permissão nesta seção.' } },
    'GET /api/consulta/militares/m1': { status: 200, corpo: FICHA },
    ...extra,
  });
}
const original = window.matchMedia;
afterEach(() => {
  window.matchMedia = original;
});
/** Uma largura de tela: cada consulta de mídia responde pela largura dada (a do site: celular até 767 px; tela larga a partir de 1280 px). */
const largura = (px: number) => {
  window.matchMedia = vi.fn().mockImplementation((consulta: string) => {
    const max = /max-width:\s*(\d+)px/.exec(consulta);
    const min = /min-width:\s*(\d+)px/.exec(consulta);
    const vale = max ? px <= Number(max[1]) : min ? px >= Number(min[1]) : false;
    return { matches: vale, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  }) as never;
};

const corpos = (f: ReturnType<typeof simularApi>) =>
  f.mock.calls.filter(([e, i]) => String(e).endsWith('/api/consulta/militares/buscar') && i?.method === 'POST').map(([, i]) => JSON.parse(String(i!.body)));
const lista = () => screen.findByRole('list', { name: 'Militares encontrados' });
/** O cartão de um filtro de valor de "Outros filtros" (o par "Possui | Não possui" mora nele). */
const cartaoDe = (filtro: string) => screen.getByRole('group', { name: `${filtro}: possui ou não possui` }).closest('[data-filtro]') as HTMLElement;
const naoPossui = async (filtro: string) => userEvent.click(within(cartaoDe(filtro)).getByRole('button', { name: 'Não possui' }));
const digitarEquipe = async (valor: string) => userEvent.type(screen.getByLabelText('Equipe'), valor);

describe('"Possui / Não possui" nos filtros de valor (item 23, proposta A)', () => {
  it('cada filtro de valor tem o par, marcado em "Possui"; os de sim ou não ficam como estão', async () => {
    api();
    abrir('/peculio/pesquisar');
    await abrirCriterios('Outros filtros');
    for (const nome of ['Patente', 'Quadro', 'Jornada', 'Equipe', 'Situação do militar', 'Função', 'Categoria de CNH']) {
      const par = within(screen.getByRole('group', { name: `${nome}: possui ou não possui` }));
      expect(par.getByRole('button', { name: 'Possui' }), nome).toHaveAttribute('aria-pressed', 'true');
      expect(par.getByRole('button', { name: 'Não possui' }), nome).toHaveAttribute('aria-pressed', 'false');
    }
    for (const nome of ['Voluntário PJES', 'No quadro de motoristas', 'Afastado hoje', 'Cadastro incompleto']) {
      expect(screen.queryByRole('group', { name: `${nome}: possui ou não possui` }), nome).toBeNull();
    }
  });

  it('"Não possui" deixa a borda vermelha e escreve o que inclui', async () => {
    api();
    abrir('/peculio/pesquisar');
    await abrirCriterios('Outros filtros');
    await digitarEquipe('Alfa');
    // "Possui" (o começo): borda escura e nenhum aviso
    expect(cartaoDe('Equipe')).toHaveClass('border-tinta');
    expect(cartaoDe('Equipe')).not.toHaveClass('border-alerta');
    expect(screen.queryByText('Inclui quem está sem equipe cadastrada.')).toBeNull();
    await naoPossui('Equipe');
    expect(cartaoDe('Equipe')).toHaveClass('border-alerta');
    expect(within(cartaoDe('Equipe')).getByRole('button', { name: 'Não possui' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(cartaoDe('Equipe')).getByRole('button', { name: 'Possui' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Inclui quem está sem equipe cadastrada.')).toHaveClass('text-alerta');
    // voltar a "Possui" tira o vermelho e o aviso
    await userEvent.click(within(cartaoDe('Equipe')).getByRole('button', { name: 'Possui' }));
    expect(cartaoDe('Equipe')).not.toHaveClass('border-alerta');
    expect(screen.queryByText('Inclui quem está sem equipe cadastrada.')).toBeNull();
  });

  it('o aviso troca "equipe" pelo filtro: patente, quadro, jornada, situação e função', async () => {
    api();
    abrir('/peculio/pesquisar');
    await abrirCriterios('Outros filtros');
    await userEvent.selectOptions(await screen.findByLabelText('Patente'), 'p-sd');
    await userEvent.selectOptions(screen.getByLabelText('Quadro'), 'q-bmg');
    await userEvent.selectOptions(screen.getByLabelText('Jornada'), 'adm');
    await userEvent.selectOptions(screen.getByLabelText('Situação do militar'), 's-ativa');
    await userEvent.selectOptions(screen.getByLabelText('Função'), 'f-chefe');
    for (const nome of ['Patente', 'Quadro', 'Jornada', 'Situação do militar', 'Função']) await naoPossui(nome);
    expect(screen.getByText('Inclui quem está sem patente cadastrada.')).toBeInTheDocument();
    expect(screen.getByText('Inclui quem está sem quadro cadastrado.')).toBeInTheDocument();
    expect(screen.getByText('Inclui quem está sem jornada cadastrada.')).toBeInTheDocument();
    expect(screen.getByText('Inclui quem está sem situação cadastrada.')).toBeInTheDocument();
    expect(screen.getByText('Inclui quem está sem função cadastrada.')).toBeInTheDocument();
  });

  it('o aviso da CNH nomeia a categoria que habilita', async () => {
    api();
    abrir('/peculio/pesquisar');
    await abrirCriterios('Outros filtros');
    // sem escolher categoria, o aviso é o de sempre
    expect(screen.getByText('Inclui quem tem uma categoria que habilita a escolhida.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'CNH D' }));
    await naoPossui('Categoria de CNH');
    expect(cartaoDe('Categoria de CNH')).toHaveClass('border-alerta');
    expect(screen.getByText('Tira também quem tem uma categoria que habilita a escolhida: E habilita D.')).toHaveClass('text-alerta');
    // várias categorias: o que habilita as duas vem junto; a categoria que ninguém habilita não tem o aviso
    await userEvent.click(screen.getByRole('checkbox', { name: 'CNH D' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'CNH B' }));
    expect(screen.getByText('Tira também quem tem uma categoria que habilita a escolhida: C, D e E habilitam B.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'CNH B' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'CNH C' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'CNH D' }));
    expect(screen.getByText('Tira também quem tem uma categoria que habilita a escolhida: E habilita C e D.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'CNH C' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'CNH D' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'CNH E' }));
    expect(screen.queryByText(/Tira também/)).toBeNull();
    // "possui" com a categoria escolhida explica quem entra
    await userEvent.click(within(cartaoDe('Categoria de CNH')).getByRole('button', { name: 'Possui' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'CNH E' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'CNH D' }));
    expect(screen.getByText('Inclui quem tem uma categoria que habilita a escolhida: E habilita D.')).toBeInTheDocument();
  });

  it('a busca leva os negados; "Não possui" de um filtro vazio não vai, e os de sim ou não seguem como são', async () => {
    const f = api();
    abrir('/peculio/pesquisar');
    await abrirCriterios('Outros filtros');
    await digitarEquipe('Alfa');
    await naoPossui('Equipe');
    await naoPossui('Jornada');
    await userEvent.selectOptions(screen.getByLabelText('Afastado hoje'), 'sim');
    await userEvent.click(screen.getByRole('checkbox', { name: 'CNH D' }));
    await naoPossui('Categoria de CNH');
    await clicarBuscar();
    await lista();
    expect(corpos(f)).toEqual([{ equipe: 'Alfa', afastadoHoje: true, cnh: ['D'], negados: ['equipe', 'cnh'] }]);
  });

  it('"Não possui" e outro filtro valem ao mesmo tempo: "Jornada: Pronto" e "Equipe: não Alfa"', async () => {
    const f = api();
    abrir('/peculio/pesquisar');
    await abrirCriterios('Outros filtros');
    await userEvent.selectOptions(screen.getByLabelText('Jornada'), 'pronto');
    await digitarEquipe('Alfa');
    await naoPossui('Equipe');
    await clicarBuscar();
    await lista();
    expect(corpos(f)).toEqual([{ jornada: 'pronto', equipe: 'Alfa', negados: ['equipe'] }]);
  });
});

describe('as etiquetas dos critérios', () => {
  it('a etiqueta diz "Equipe: não Alfa", com o "não" numa marca vermelha, e o endereço guarda o "não"', async () => {
    api();
    const router = abrir('/peculio/pesquisar');
    await abrirCriterios('Outros filtros');
    await digitarEquipe('Alfa');
    await naoPossui('Equipe');
    await clicarBuscar();
    await lista();
    const etiquetas = within(await screen.findByRole('group', { name: 'Critérios em uso' }));
    // o nome da equipe sai em maiúsculas, como a etiqueta de hoje
    expect(etiquetas.getByText('Equipe:', { exact: false }).closest('span')).toHaveTextContent('Equipe: não ALFA');
    const marca = etiquetas.getByText('não');
    expect(marca).toHaveClass('bg-alerta-fundo', 'text-alerta');
    await waitFor(() => expect(router.state.location.search).toMatchObject({ nao: 'equipe' }));
  });

  it('com "Possui", a etiqueta é a de sempre, sem a marca "não"', async () => {
    api();
    abrir('/peculio/pesquisar');
    await abrirCriterios('Outros filtros');
    await digitarEquipe('Alfa');
    await clicarBuscar();
    await lista();
    const etiquetas = within(await screen.findByRole('group', { name: 'Critérios em uso' }));
    expect(etiquetas.getByText('Equipe:', { exact: false }).closest('span')).toHaveTextContent('Equipe: ALFA');
    expect(etiquetas.queryByText('não')).toBeNull();
  });

  it('tirar a etiqueta de um filtro negado busca de novo sem ele, e o filtro volta a "Possui"', async () => {
    const f = api();
    abrir('/peculio/pesquisar?texto=andr');
    await abrirCriterios('Outros filtros');
    await userEvent.selectOptions(screen.getByLabelText('Jornada'), 'pronto');
    await digitarEquipe('Alfa');
    await naoPossui('Equipe');
    await clicarBuscar();
    await lista();
    await userEvent.click(await screen.findByRole('button', { name: 'Tirar o critério: Equipe: não ALFA' }));
    await waitFor(() => expect(corpos(f).at(-1)).toEqual({ texto: 'andr', jornada: 'pronto' }));
    await abrirCriterios(/^Outros filtros/);
    expect(within(cartaoDe('Equipe')).getByRole('button', { name: 'Possui' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Equipe')).toHaveValue('');
  });

  it('"Tirar todos" aparece com duas etiquetas ou mais, e não com uma só', async () => {
    api();
    abrir('/peculio/pesquisar');
    await abrirCriterios('Outros filtros');
    await digitarEquipe('Alfa');
    await clicarBuscar();
    await lista();
    const etiquetas = within(await screen.findByRole('group', { name: 'Critérios em uso' }));
    expect(etiquetas.queryByRole('button', { name: 'Tirar todos' })).toBeNull();
    await abrirCriterios(/^Outros filtros/);
    await userEvent.selectOptions(screen.getByLabelText('Jornada'), 'pronto');
    await clicarBuscar();
    const duas = within(await screen.findByRole('group', { name: 'Critérios em uso' }));
    await userEvent.click(await duas.findByRole('button', { name: 'Tirar todos' }));
    // sem critério nenhum, a tela pede um (a mesma frase de tirar a última etiqueta)
    expect(await screen.findByRole('alert')).toHaveTextContent('Escolha pelo menos um filtro.');
    expect(screen.queryByRole('group', { name: 'Critérios em uso' })).toBeNull();
  });
});

describe('a ficha de cada militar', () => {
  it('a patente e o nome de guerra grandes, a placa da lotação no canto e as etiquetas da equipe; sem equipe, a etiqueta é tracejada', async () => {
    api();
    abrir('/peculio/pesquisar?texto=abc');
    const itens = within(await lista()).getAllByRole('listitem');
    expect(itens).toHaveLength(2);
    const primeira = within(itens[0]!);
    expect(primeira.getByRole('link', { name: /ANDRADE/ })).toBeInTheDocument();
    expect(primeira.getByText('1ª SB / 2º GB')).toHaveAttribute('title', '1ª SB / 2º GB');
    expect(primeira.getByText('Equipe Bravo')).not.toHaveClass('border-dashed');
    const segunda = within(itens[1]!);
    expect(segunda.getByText('Sem equipe')).toHaveClass('border-dashed');
    // a linha de baixo tem o nome completo, a matrícula, o quadro, a jornada e a situação
    expect(itens[0]).toHaveTextContent('Fulano ANDRADE');
    expect(itens[0]).toHaveTextContent('100701-1');
    expect(itens[0]).toHaveTextContent('QBMG');
    expect(itens[0]).toHaveTextContent('Pronto');
    expect(itens[0]).toHaveTextContent('Ativa');
  });

  it('a ficha de quem não tem nível de acesso tem uma coluna a menos (sem a marca de selecionar): a placa não abre uma coluna a mais', async () => {
    api({ '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, papeis: [] } } });
    abrir('/peculio/pesquisar?texto=abc');
    const lado = within(await lista()).getAllByText('1ª SB / 2º GB')[0]!.parentElement!;
    // celular: embaixo do nome, na primeira coluna; computador: no canto, na segunda
    expect(lado).toHaveClass('col-start-1');
    expect(lado).toHaveClass('md:col-start-2');
    expect(lado).not.toHaveClass('col-start-2');
    expect(lado).not.toHaveClass('md:col-start-3');
  });

  it('a ficha de quem tem nível de acesso deixa a primeira coluna para a marca de selecionar', async () => {
    api();
    abrir('/peculio/pesquisar?texto=abc');
    const lado = within(await lista()).getAllByText('1ª SB / 2º GB')[0]!.parentElement!;
    expect(lado).toHaveClass('col-start-2');
    expect(lado).toHaveClass('md:col-start-3');
  });

  it('a placa da lotação fica acima da área de toque da ficha, para a dica com o caminho inteiro aparecer ao passar o mouse', async () => {
    api();
    abrir('/peculio/pesquisar?texto=abc');
    const placa = within(await lista()).getAllByText('1ª SB / 2º GB')[0]!;
    expect(placa).toHaveClass('relative', 'z-10');
    expect(placa).toHaveAttribute('title', '1ª SB / 2º GB');
  });

  it('o militar sem lotação mostra "Sem lotação" na placa', async () => {
    api({ [BUSCAR]: { status: 200, corpo: { ...RESULTADO, militares: [linha('m3', 'CAMPOS', { lotacao: null, unidadeId: null })] } } });
    abrir('/peculio/pesquisar?texto=abc');
    expect(await within(await lista()).findByText('Sem lotação')).toBeInTheDocument();
  });
});

describe('o painel dos selecionados', () => {
  it('em tablet (768 a 1023 px) os selecionados viram a barra de baixo, para a lista não ser espremida; a partir de 1024 px ficam ao lado', async () => {
    for (const [px, ao_lado] of [[800, false], [1100, true]] as const) {
      largura(px);
      api();
      abrir('/peculio/pesquisar?texto=abc');
      await userEvent.click(await screen.findByRole('button', { name: 'Selecionar estes 2' }));
      if (ao_lado) expect(await screen.findByRole('complementary', { name: 'Selecionados (2)' }), `${px} px`).toBeInTheDocument();
      else {
        expect(await screen.findByText('2 selecionados'), `${px} px`).toBeInTheDocument();
        expect(screen.queryByRole('complementary', { name: /^Selecionados/ }), `${px} px`).toBeNull();
      }
      cleanup();
    }
  });

  it('"Atualizar em lote" fica no alto do painel, logo abaixo do número, antes do "Agrupar por" e da lista', async () => {
    api();
    abrir('/peculio/pesquisar?texto=abc');
    await userEvent.click(await screen.findByRole('button', { name: 'Selecionar estes 2' }));
    const painel = await screen.findByRole('complementary', { name: 'Selecionados (2)' });
    const titulo = within(painel).getByRole('heading', { name: 'Selecionados (2)' });
    const lote = within(painel).getByRole('button', { name: 'Atualizar em lote' });
    const agrupar = within(painel).getByRole('combobox', { name: 'Agrupar por' });
    const primeiro = within(painel).getAllByRole('listitem')[0]!;
    const antes = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(antes(titulo, lote)).toBe(true);
    expect(antes(lote, agrupar)).toBe(true);
    expect(antes(agrupar, primeiro)).toBe(true);
    // o número é grande e o texto ao lado diz o que ele conta
    expect(within(titulo).getByText('2')).toBeInTheDocument();
    expect(within(titulo).getByText('selecionados')).toBeInTheDocument();
  });

  it('sem ninguém selecionado, "Atualizar em lote" está desligado', async () => {
    api();
    abrir('/peculio/pesquisar?texto=abc');
    await lista();
    expect(await screen.findByRole('button', { name: 'Atualizar em lote' })).toBeDisabled();
  });
});

describe('voltar da ficha (Review Focus 4)', () => {
  it('com um filtro negado, "Não possui" continua marcado, a etiqueta e o resultado são os mesmos', async () => {
    const f = api();
    const router = abrir('/peculio/pesquisar');
    await abrirCriterios('Outros filtros');
    await digitarEquipe('Alfa');
    await naoPossui('Equipe');
    await clicarBuscar();
    const antes = within(await lista()).getAllByRole('listitem').map((i) => i.textContent);
    // o link da ficha leva o "não" no endereço, para o "Voltar" trazer a mesma busca
    const link = (await screen.findAllByRole('link', { name: /ANDRADE/ }))[0]!;
    expect(link.getAttribute('href')).toContain('nao=equipe');
    await userEvent.click(link);
    const voltar = await screen.findByRole('link', { name: 'Voltar' });
    expect(voltar.getAttribute('href')).toContain('nao=equipe');
    await userEvent.click(voltar);
    const depois = within(await lista()).getAllByRole('listitem').map((i) => i.textContent);
    expect(depois).toEqual(antes);
    expect(within(await screen.findByRole('group', { name: 'Critérios em uso' })).getByText('Equipe:', { exact: false }).closest('span')).toHaveTextContent('Equipe: não ALFA');
    await abrirCriterios(/^Outros filtros/);
    expect(within(cartaoDe('Equipe')).getByRole('button', { name: 'Não possui' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Equipe')).toHaveValue('Alfa');
    await waitFor(() => expect(router.state.location.search).toMatchObject({ nao: 'equipe' }));
    // o mesmo pedido de antes, com o "não" (a lista veio do que já estava guardado)
    expect(corpos(f).every((c) => c.equipe === 'Alfa' && c.negados?.[0] === 'equipe')).toBe(true);
  });
});

describe('"Patente" no lugar de "Posto" (item 35, opção B)', () => {
  it('"Agrupar por" oferece "Por patente", e o filtro e a etiqueta também dizem patente', async () => {
    api();
    abrir('/peculio/pesquisar?texto=abc');
    await userEvent.click(await screen.findByRole('button', { name: 'Selecionar estes 2' }));
    const agrupar = await screen.findByRole('combobox', { name: 'Agrupar por' });
    expect(within(agrupar).getAllByRole('option').map((o) => o.textContent)).toEqual(['Sem grupo', 'Unidade', 'Equipe', 'Por patente']);
    await abrirCriterios('Outros filtros');
    await userEvent.selectOptions(await screen.findByLabelText('Patente'), 'p-sd');
    await clicarBuscar();
    const etiquetas = await screen.findByRole('group', { name: 'Critérios em uso' });
    expect(etiquetas).toHaveTextContent('Patente: SD');
    expect(etiquetas).not.toHaveTextContent(/posto/i);
  });
});

describe('a barra de busca grande', () => {
  it('em tela larga (1440 px), as pílulas ficam dentro da barra; em tablet (768 e 1024 px), descem para uma linha própria, e o campo de texto não é espremido', async () => {
    for (const [px, dentro] of [[1440, true], [1280, true], [1024, false], [768, false]] as const) {
      largura(px);
      api();
      abrir('/peculio/pesquisar');
      const caixa = await screen.findByRole('searchbox', { name: 'Matrícula ou nome de guerra' });
      const grupo = screen.getByRole('group', { name: 'Pesquisar por' });
      expect(caixa.parentElement!.contains(grupo), `${px} px`).toBe(dentro);
      cleanup();
    }
  });

  it('"Pesquisar por" são pílulas dentro da barra, ligadas e desligadas; pelo menos uma fica ligada', async () => {
    api();
    abrir('/peculio/pesquisar');
    const caixa = await screen.findByRole('searchbox', { name: 'Matrícula ou nome de guerra' });
    const grupo = screen.getByRole('group', { name: 'Pesquisar por' });
    expect(grupo.closest('form')).toBe(caixa.closest('form'));
    const pilula = (nome: string) => within(grupo).getByRole('button', { name: nome });
    expect(pilula('Matrícula')).toHaveAttribute('aria-pressed', 'true');
    expect(pilula('Nome de guerra')).toHaveAttribute('aria-pressed', 'true');
    expect(pilula('Nome completo')).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(pilula('Nome completo'));
    expect(pilula('Nome completo')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(pilula('Matrícula'));
    await userEvent.click(pilula('Nome de guerra'));
    // a última ligada não se desliga
    expect(pilula('Nome completo')).toBeDisabled();
    expect(pilula('Nome completo')).toHaveAttribute('aria-pressed', 'true');
  });
});
