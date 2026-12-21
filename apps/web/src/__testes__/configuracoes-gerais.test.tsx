import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// Entrega 6.26: as configurações gerais saem do módulo de escalas para um painel aberto pela tela inicial; as de escala ficam no módulo. Dados fictícios.
const GB = { id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null };
const COMUM = { ...EU_EXEMPLO, papeis: [] };
const AUXILIAR = EU_EXEMPLO;
const GESTOR = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-gb', unidadeSigla: '2º GB' }], unidades: [GB, ...EU_EXEMPLO.unidades] };
const ADMIN = { ...EU_EXEMPLO, papeis: [{ papel: 'administrador' as const, unidadeId: 'raiz', unidadeSigla: 'CBMPE' }], unidades: [{ id: 'raiz', sigla: 'CBMPE', caminho: ['CBMPE'], nivel: 0, tipo: 'corporacao', maeId: null }, GB, ...EU_EXEMPLO.unidades] };
const NO = { id: 'u-gb', sigla: '2º GB', nome: '2º Grupamento', tipo: { codigo: 'grupamento', nome: 'Grupamento', ordem: 3 }, desde: '2026-01-01', ate: null, filhas: [], podeEditar: true, podeReorganizar: false, ligados: { unidades: 0, militaresHoje: 0, historico: [] } };

function api(eu: typeof EU_EXEMPLO, extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/estrutura': { status: 200, corpo: NO },
    'GET /api/tipos-de-unidade': { status: 200, corpo: [] },
    'GET /api/postos': { status: 200, corpo: [{ id: 'p1', sigla: 'SD', nome: 'Soldado', ordem: 1 }] },
    'GET /api/funcoes-do-militar': { status: 200, corpo: [{ id: 'f1', nome: 'Chefe de seção', ativo: true }] },
    'GET /api/situacoes-do-militar': { status: 200, corpo: [{ id: 's1', nome: 'Ativa', podeSerEscalado: true, ativo: true }] },
    'GET /api/sistema/tipos-afastamento': { status: 200, corpo: [{ id: 't1', nome: 'Férias', ativo: true }] },
    'GET /api/quadros': { status: 200, corpo: [] },
    'GET /api/visao/borda': { status: 200, corpo: [] },
    ...extra,
  });
}
const abas = async () => (await screen.findAllByRole('tab')).map((t) => t.textContent);

afterEach(() => localStorage.clear());

describe('a tela inicial e o painel geral (6.26)', () => {
  it('o cartão "Configurações" aparece para todos, inclusive para o militar comum, e leva ao painel', async () => {
    for (const eu of [COMUM, AUXILIAR, GESTOR, ADMIN]) {
      api(eu);
      abrir('/');
      expect(await screen.findByRole('link', { name: /Configurações/ }), JSON.stringify(eu.papeis)).toHaveAttribute('href', '/configuracoes');
      cleanup();
    }
  });

  it('o militar comum vê só "Minhas preferências", e a animação de entrada (sempre, a cada 12 h, nunca) grava como na 6.14', async () => {
    api(COMUM);
    abrir('/configuracoes');
    expect(screen.queryByRole('tab')).toBeNull();
    const grupo = within(await screen.findByRole('radiogroup', { name: 'Animação de entrada' }));
    expect(grupo.getByRole('radio', { name: 'Uma vez a cada 12 horas' })).toBeChecked();
    expect(screen.getByText('Vale para este navegador.')).toBeInTheDocument();
    await userEvent.click(grupo.getByRole('radio', { name: 'Nunca' }));
    expect(localStorage.getItem('escalas2gb.login-animacao-quando')).toBe('nunca');
    await userEvent.click(grupo.getByRole('radio', { name: 'Em toda entrada' }));
    expect(localStorage.getItem('escalas2gb.login-animacao-quando')).toBe('sempre');
  });

  it('revisão final: o endereço de uma seção que a pessoa não vê abre as preferências, e não uma tela em branco', async () => {
    api(COMUM);
    abrir('/configuracoes?aba=postos');
    expect(await screen.findByRole('radiogroup', { name: 'Animação de entrada' })).toBeInTheDocument();
    cleanup();
    api(AUXILIAR);
    abrir('/configuracoes?aba=quem-ve-o-que');
    expect(await screen.findByRole('radiogroup', { name: 'Animação de entrada' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Preferências' })).toHaveAttribute('aria-selected', 'true');
  });

  it('com menos movimento, o aviso aparece nas preferências', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('prefers-reduced-motion'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
    api(COMUM);
    abrir('/configuracoes');
    expect(await screen.findByText('Seu aparelho pede menos movimento, então a animação não toca.')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('o auxiliar vê as preferências e os catálogos só para leitura', async () => {
    api(AUXILIAR);
    abrir('/configuracoes');
    expect(await abas()).toEqual(['Preferências', 'Patentes', 'Funções do militar', 'Situações do militar', 'Tipos de afastamento', 'Travas']);
    await userEvent.click(screen.getByRole('tab', { name: 'Patentes' }));
    expect(await screen.findByRole('list', { name: 'Patentes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Corrigir/ })).toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: 'Funções do militar' }));
    expect(await screen.findByText('Chefe de seção')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Renomear' })).toBeNull();
    expect(screen.getByText(/Só o administrador altera/)).toBeInTheDocument();
  });

  it('Configurações mostra "Patentes": a aba, a lista e o texto dizem patente, e não "Postos e graduações" (6.135, item 35)', async () => {
    api(ADMIN);
    abrir('/configuracoes');
    expect(await screen.findByRole('tab', { name: 'Patentes' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Postos e graduações' })).toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: 'Patentes' }));
    expect(await screen.findByRole('list', { name: 'Patentes' })).toBeInTheDocument();
    expect(screen.getByText(/da patente mais moderna para a mais antiga/)).toBeInTheDocument();
    expect(screen.queryByText(/posto/i)).toBeNull();
  });

  it('o gestor vê as seções do auxiliar e as duas novas (6.183); os catálogos continuam só para leitura, e a Estrutura não está mais aqui', async () => {
    api(GESTOR);
    abrir('/configuracoes');
    expect(await abas()).toEqual(['Preferências', 'Patentes', 'Funções do militar', 'Situações do militar', 'Tipos de afastamento', 'Travas', 'Módulos em evidência Nova', 'Imagens dos módulos Nova']);
    expect(screen.queryByRole('tab', { name: 'Estrutura' })).toBeNull();
  });

  it('o administrador vê também Quem vê o quê, e edita os catálogos', async () => {
    api(ADMIN);
    abrir('/configuracoes');
    expect(await abas()).toEqual(['Preferências', 'Patentes', 'Funções do militar', 'Situações do militar', 'Listas do ESE Nova', 'Tipos de afastamento', 'Travas', 'Quem vê o quê', 'Tráfego do banco', 'Módulos', 'Módulos em evidência Nova', 'Imagens dos módulos Nova']);
    await userEvent.click(screen.getByRole('tab', { name: 'Patentes' }));
    expect(await screen.findByRole('button', { name: 'Corrigir SD' })).toBeInTheDocument();
  });

  it('o menu tem dois blocos: Minhas preferências para todos e Configurações do Sistema para quem tem nível de acesso, sem Enquetes (6.183)', async () => {
    api(ADMIN);
    abrir('/configuracoes');
    const menu = await screen.findByRole('tablist', { name: 'Seção das configurações' });
    const titulos = [...menu.querySelectorAll('[role=presentation] > span')].map((t) => t.textContent);
    expect(titulos).toEqual(['Minhas preferências', 'Configurações do Sistema']);
    // a ordem: o bloco das preferências vem antes do do sistema, e cada seção fica no seu bloco
    const blocos = [...menu.children].map((b) => [...b.querySelectorAll('[role=tab]')].map((t) => t.textContent));
    expect(blocos[0]).toEqual(['Preferências']);
    expect(blocos[1]).toEqual(['Patentes', 'Funções do militar', 'Situações do militar', 'Listas do ESE Nova', 'Tipos de afastamento', 'Travas', 'Quem vê o quê', 'Tráfego do banco', 'Módulos', 'Módulos em evidência Nova', 'Imagens dos módulos Nova']);
    expect(screen.queryByRole('tab', { name: /Enquetes/ })).toBeNull();
    // no celular, os mesmos blocos viram grupos da lista de opções
    const lista = screen.getByRole('combobox', { name: 'Seção das configurações' });
    expect([...lista.querySelectorAll('optgroup')].map((g) => g.label)).toEqual(['Minhas preferências', 'Configurações do Sistema']);
  });

  it('no computador o leitor de tela lê o título de cada bloco do menu: no texto e na descrição de cada seção dele (6.195)', async () => {
    api(ADMIN);
    abrir('/configuracoes');
    const menu = await screen.findByRole('tablist', { name: 'Seção das configurações' });
    for (const titulo of ['Minhas preferências', 'Configurações do Sistema']) expect(within(menu).getByText(titulo).closest('[aria-hidden="true"]')).toBeNull();
    // 6.206: o `tablist` não leva parágrafo: o título do bloco é texto em linha, no seu próprio bloco
    expect(menu.querySelector('p')).toBeNull();
    for (const titulo of ['Minhas preferências', 'Configurações do Sistema']) expect(within(menu).getByText(titulo)).toHaveClass('block');
    expect(within(menu).getByRole('tab', { name: 'Preferências' })).toHaveAccessibleDescription('Minhas preferências');
    for (const nome of ['Patentes', 'Quem vê o quê', 'Imagens dos módulos Nova']) expect(within(menu).getByRole('tab', { name: nome })).toHaveAccessibleDescription('Configurações do Sistema');
  });

  it('as duas seções novas só aparecem para o gestor e o administrador: o auxiliar (escalante) não as vê, nem pelo endereço (6.183)', async () => {
    api(AUXILIAR);
    abrir('/configuracoes?aba=evidencias');
    expect(await screen.findByRole('radiogroup', { name: 'Animação de entrada' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Módulos em evidência/ })).toBeNull();
    expect(screen.queryByRole('tab', { name: /Imagens dos módulos/ })).toBeNull();
    cleanup();
    api(AUXILIAR);
    abrir('/configuracoes?aba=imagens');
    expect(await screen.findByRole('radiogroup', { name: 'Animação de entrada' })).toBeInTheDocument();
  });

  it('o endereço antigo das Enquetes continua levando aos Destaques (6.183)', async () => {
    api(ADMIN, { 'GET /api/enquetes': { status: 200, corpo: [] } });
    const router = abrir('/configuracoes?aba=enquetes');
    await waitFor(() => expect(router.state.location.pathname).toBe('/destaques/enquetes'));
  });

  it('o menu é vertical, com a seção escolhida marcada; no celular a lista de opções fica no alto e muda a seção', async () => {
    api(ADMIN);
    abrir('/configuracoes');
    const menu = await screen.findByRole('tablist', { name: 'Seção das configurações' });
    expect(menu).toHaveAttribute('aria-orientation', 'vertical');
    expect(screen.getByRole('tab', { name: 'Preferências' })).toHaveAttribute('aria-selected', 'true');
    // no celular o menu some e a lista de opções aparece (as classes decidem; os dois existem na página)
    expect(menu.className).toMatch(/\bhidden\b/);
    const lista = screen.getByRole('combobox', { name: 'Seção das configurações' });
    expect(lista.parentElement!.className).toMatch(/md:hidden/);
    expect(within(lista).getAllByRole('option').map((o) => o.textContent)).toEqual(['Preferências', 'Patentes', 'Funções do militar', 'Situações do militar', 'Listas do ESE', 'Tipos de afastamento', 'Travas', 'Quem vê o quê', 'Tráfego do banco', 'Módulos', 'Módulos em evidência', 'Imagens dos módulos']);
    await userEvent.selectOptions(lista, 'funcoes');
    expect(await screen.findByText('Chefe de seção')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Funções do militar' })).toHaveAttribute('aria-selected', 'true');
  });

  it('com uma seção só (o militar comum), não há menu nem lista de opções', async () => {
    api(COMUM);
    abrir('/configuracoes');
    await screen.findByRole('radiogroup', { name: 'Animação de entrada' });
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('a Minha ficha não tem mais a preferência da animação', async () => {
    simularApi({
      '/api/eu': { status: 200, corpo: COMUM },
      'GET /api/eu/ficha': { status: 200, corpo: { postoGrad: 'SD', nomeGuerra: 'ANDRADE', nomeCompleto: null, matricula: '100001-1', telefone: null, email: null, sexo: null, nascimento: null, cpf: null, endereco: { cep: null, logradouro: null, numero: null, complemento: null, bairro: null, cidade: null, uf: null }, comportamento: null, comportamentoBoletim: null, situacao: null, motorista: false, cnh: [], cnhPorHierarquia: [], voluntarioPjes: false, funcao: null, abonoPermanencia: false } },
    });
    abrir('/minha-ficha');
    await screen.findByRole('heading', { level: 1, name: 'Minha ficha' });
    expect(screen.queryByRole('radiogroup', { name: 'Animação de entrada' })).toBeNull();
  });
});

describe('as configurações da escala ficam no módulo de escalas (6.26)', () => {
  const PARAMS = '/api/unidades/u-1sb/parametros';
  const escala = (eu: typeof EU_EXEMPLO) => api(eu, { [`GET ${PARAMS}`]: { status: 200, corpo: [] }, 'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [] }, 'GET /api/unidades/u-1sb/meta-padrao': { status: 200, corpo: [] } });

  it('o trilho de escalas tem "Configurações da escala", e a tela tem as cinco abas (6.91: com a Ajuda; 6.121: com a Equipes; 6.291: sem os Modelos de guarnição)', async () => {
    escala(AUXILIAR);
    abrir('/grade');
    const trilho = await screen.findByRole('navigation', { name: 'Navegação principal' });
    await userEvent.click(await within(trilho).findByRole('link', { name: 'Configurações da escala' }));
    expect(await abas()).toEqual(['Regras do processo', 'Equipes', 'Voluntariado', 'Meta de ativação', 'Ajuda']);
    expect(screen.getByRole('tablist', { name: 'Seção das configurações da escala' })).toHaveAttribute('aria-orientation', 'vertical');
    expect(await screen.findByRole('heading', { level: 1, name: 'Configurações da escala' })).toBeInTheDocument();
    // o item do trilho não é mais "Configurações" (esse é o cartão da tela inicial)
    expect(within(trilho).queryByRole('link', { name: /^Configurações$/ })).toBeNull();
  });

  it('as permissões de hoje continuam: o auxiliar não muda regra; o gestor muda', async () => {
    escala(AUXILIAR);
    abrir('/configuracoes-da-escala');
    await screen.findByRole('tab', { name: 'Regras do processo' });
    expect(screen.queryByRole('button', { name: 'Importar planilha' })).toBeNull();
    cleanup();
    escala({ ...AUXILIAR, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] });
    abrir('/configuracoes-da-escala');
    await screen.findByRole('tab', { name: 'Regras do processo' });
    expect(await screen.findByRole('button', { name: /Importar/ })).toBeInTheDocument();
  });

  it('o endereço antigo de cada aba leva ao lugar novo, com a mesma aba', async () => {
    for (const aba of ['regras', 'voluntariado', 'meta']) {
      escala(AUXILIAR);
      const router = abrir(`/configuracoes?aba=${aba}`);
      await waitFor(() => expect(router.state.location.pathname).toBe('/configuracoes-da-escala'));
      expect(router.state.location.search).toMatchObject({ aba });
      cleanup();
    }
  });

  it('a aba "modelos" saiu das Configurações da escala (6.291): o endereço antigo, nas duas telas, leva à lista de modelos no menu', async () => {
    for (const caminho of ['/configuracoes?aba=modelos', '/configuracoes-da-escala?aba=modelos']) {
      escala(AUXILIAR);
      const router = abrir(caminho);
      await waitFor(() => expect(router.state.location.pathname).toBe('/guarnicoes'));
      cleanup();
    }
  });

  it('uma unidade só de consulta não abre as configurações da escala (volta ao Efetivo do dia, a entrada da Confecção, 6.232)', async () => {
    simularApi({
      '/api/eu': { status: 200, corpo: { ...COMUM, unidadesSoConsulta: EU_EXEMPLO.unidades } },
      'GET /api/unidades/u-1sb/grade/2026-11': { status: 200, corpo: { dias: [] } },
    });
    const router = abrir('/configuracoes-da-escala');
    await waitFor(() => expect(router.state.location.pathname).toBe('/efetivo-por-dia'));
  });
});

// 6.208 (item 195): o tema da conta, em "Minhas preferências".
describe('o tema da conta (6.208)', () => {
  const PUT = 'PUT /api/eu/preferencias';
  const tema = () => document.documentElement.dataset.tema;
  const grupo = async () => within(await screen.findByRole('radiogroup', { name: 'Tema' }));

  it('mostra Padrão (marcado), Claro e Escuro, acima da animação de entrada', async () => {
    api(COMUM);
    abrir('/configuracoes');
    const g = await grupo();
    expect(g.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['Padrão', 'Claro', 'Escuro']);
    expect(g.getByRole('radio', { name: 'Padrão' })).toBeChecked();
    expect(g.getByRole('radio', { name: 'Padrão' })).toHaveAccessibleDescription('Início escuro, outras telas claras. Como hoje.');
    expect(g.getByRole('radio', { name: 'Claro' })).toHaveAccessibleDescription('Tudo claro, a tela inicial também.');
    expect(screen.getByText('PDF e impressão saem sempre claros. As telas de Destaques são sempre escuras.')).toBeInTheDocument();
    const animacao = screen.getByRole('radiogroup', { name: 'Animação de entrada' });
    expect(screen.getByRole('radiogroup', { name: 'Tema' }).compareDocumentPosition(animacao) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tema()).toBeUndefined();
  });

  it('escolher Escuro escurece a tela na hora e grava na conta; Padrão volta a clarear', async () => {
    const f = api(COMUM, { [PUT]: { status: 204 } });
    abrir('/configuracoes');
    const g = await grupo();
    await userEvent.click(g.getByRole('radio', { name: 'Escuro' }));
    expect(tema()).toBe('escuro');
    expect(g.getByRole('radio', { name: 'Escuro' })).toBeChecked();
    await waitFor(() => expect(corpoEnviado(f, PUT)).toEqual({ tema: 'escuro' }));
    await userEvent.click(g.getByRole('radio', { name: 'Padrão' }));
    expect(tema()).toBeUndefined();
    await waitFor(() => expect(corpoEnviado(f, PUT)).toEqual({ tema: 'padrao' }));
  });

  it('escolher Claro grava na conta, mantém as telas internas claras e marca a opção; a conta com Claro abre a tela inicial clara', async () => {
    const f = api(COMUM, { [PUT]: { status: 204 } });
    abrir('/configuracoes');
    const g = await grupo();
    await userEvent.click(g.getByRole('radio', { name: 'Claro' }));
    await waitFor(() => expect(corpoEnviado(f, PUT)).toEqual({ tema: 'claro' }));
    expect(g.getByRole('radio', { name: 'Claro' })).toBeChecked();
    expect(tema()).toBeUndefined();
    cleanup();
    api({ ...COMUM, tema: 'claro' });
    abrir('/');
    await waitFor(() => expect(document.documentElement.dataset.inicial).toBe('clara'));
    expect(tema()).toBeUndefined();
  });

  it('a conta com Escuro abre as telas internas já escuras (outro aparelho, ou depois de recarregar), e sair do site devolve o claro', async () => {
    api({ ...COMUM, tema: 'escuro' });
    abrir('/configuracoes');
    expect((await grupo()).getByRole('radio', { name: 'Escuro' })).toBeChecked();
    expect(tema()).toBe('escuro');
    cleanup();
    expect(tema()).toBeUndefined();
  });

  it('com Escuro, ir à tela inicial e voltar mantém o escuro', async () => {
    api({ ...COMUM, tema: 'escuro' });
    const router = abrir('/');
    await waitFor(() => expect(tema()).toBe('escuro'));
    await act(() => router.navigate({ to: '/configuracoes' }));
    await grupo();
    expect(tema()).toBe('escuro');
  });

  it('dois cliques seguidos, com a primeira resposta demorando: grava um de cada vez, na ordem, e vale o último', async () => {
    let responder = () => {};
    const primeiro = api(COMUM, { [PUT]: { status: 204, espera: new Promise<void>((r) => (responder = r)) } });
    const router = abrir('/configuracoes');
    const g = await grupo();
    await userEvent.click(g.getByRole('radio', { name: 'Escuro' }));
    await waitFor(() => expect(corpoEnviado(primeiro, PUT)).toEqual({ tema: 'escuro' }));
    const segundo = api(COMUM, { [PUT]: { status: 204 } });
    await userEvent.click(g.getByRole('radio', { name: 'Padrão' }));
    expect(tema()).toBeUndefined();
    // o segundo pedido espera o primeiro: a conta não pode ficar com a escolha antiga
    expect(() => corpoEnviado(segundo, PUT)).toThrow();
    await act(async () => responder());
    await waitFor(() => expect(corpoEnviado(segundo, PUT)).toEqual({ tema: 'padrao' }));
    // sair e voltar à tela não traz de volta a escolha antiga
    await act(() => router.navigate({ to: '/' }));
    await act(() => router.navigate({ to: '/configuracoes' }));
    expect((await grupo()).getByRole('radio', { name: 'Padrão' })).toBeChecked();
    expect(tema()).toBeUndefined();
  });

  it('se a gravação falha, a tela volta ao tema anterior e avisa', async () => {
    api(COMUM, { [PUT]: 'rede' });
    abrir('/configuracoes');
    const g = await grupo();
    await userEvent.click(g.getByRole('radio', { name: 'Escuro' }));
    await waitFor(() => expect(g.getByRole('radio', { name: 'Padrão' })).toBeChecked());
    expect(tema()).toBeUndefined();
    expect(await screen.findByText(/Sem conexão/)).toBeInTheDocument();
  });
});
