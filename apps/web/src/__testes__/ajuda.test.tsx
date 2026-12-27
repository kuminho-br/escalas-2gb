import { CHAVES_DE_AJUDA, ROTULO_DA_AJUDA, type ChaveDeAjuda, type TextoDeAjuda } from 'contratos';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.91, Tarefa 2: o botão "?" ao lado do título e a janela flutuante da ajuda. Dados fictícios.
const texto = (chave: ChaveDeAjuda, extra: Partial<TextoDeAjuda> = {}): TextoDeAjuda => ({ chave, rotulo: ROTULO_DA_AJUDA[chave], texto: `Ajuda de ${ROTULO_DA_AJUDA[chave]}.`, origem: 'inicial', deQuem: null, ...extra });
const AJUDA: TextoDeAjuda[] = CHAVES_DE_AJUDA.map((c) => texto(c));
const base = (lista: TextoDeAjuda[] = AJUDA) => ({
  '/api/eu': { status: 200 as const, corpo: EU_EXEMPLO },
  'GET /api/unidades/u-1sb/ajuda': { status: 200 as const, corpo: lista },
  'GET /api/unidades/u-1sb/cotas': { status: 200 as const, corpo: [] },
  'GET /api/unidades/u-1sb/escalas': { status: 200 as const, corpo: [] },
});
const botao = (chave: ChaveDeAjuda) => screen.findByRole('button', { name: `Ajuda: ${ROTULO_DA_AJUDA[chave]}` });

afterEach(() => cleanup());

describe('o botão de ajuda e a janela flutuante (6.91)', () => {
  it('a Moldura mostra o botão de ajuda quando a tela passa a chave, com a dica "Ajuda"', async () => {
    simularApi(base());
    abrir('/cotas');
    const b = await botao('cotas');
    expect(b).toHaveAttribute('title', 'Ajuda');
    // o botão fica ao lado do título (o h1)
    const titulo = screen.getByRole('heading', { level: 1, name: 'Cotas' });
    expect(titulo.parentElement).toContainElement(b);
  });

  it('clicar abre a janela com o texto da unidade; clicar de novo fecha', async () => {
    simularApi(base([...AJUDA.filter((t) => t.chave !== 'cotas'), texto('cotas', { texto: 'Cada cota é o total de um serviço no mês.\n\n1. Escolha o mês.\n2. Adicione a cota.', origem: 'propria', deQuem: { id: 'u-1sb', sigla: '1ª SB' } })]));
    abrir('/cotas');
    await userEvent.click(await botao('cotas'));
    const janela = await screen.findByRole('dialog', { name: 'Ajuda: Cotas' });
    expect(within(janela).getByRole('heading', { name: 'Ajuda: Cotas' })).toBeInTheDocument();
    expect(within(janela).getByText('Cada cota é o total de um serviço no mês.').tagName).toBe('P');
    // 6.309: as linhas "1." e "2." viram uma lista numerada de verdade
    const lista = within(janela).getByRole('list');
    expect(lista.tagName).toBe('OL');
    expect(within(lista).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Escolha o mês.', 'Adicione a cota.']);
    await userEvent.click(screen.getByRole('button', { name: 'Ajuda: Cotas' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ajuda: Cotas' })).toBeNull());
  });

  it('a janela não é modal: sem fundo escurecido e sem prender o foco, a página atrás continua usável', async () => {
    simularApi(base());
    abrir('/cotas');
    await userEvent.click(await botao('cotas'));
    const janela = await screen.findByRole('dialog', { name: 'Ajuda: Cotas' });
    expect(janela).toHaveAttribute('aria-modal', 'false');
    // nada cobre a tela: nenhum fundo, e a página não fica inerte nem escondida do leitor de tela
    expect(document.querySelector('[data-radix-focus-guard]')).toBeNull();
    expect(document.querySelector('.fixed.inset-0:not(canvas)')).toBeNull();
    expect(document.querySelector('main')!.closest('[inert],[aria-hidden="true"]')).toBeNull();
    // a página atrás responde ao clique, com a janela aberta
    await userEvent.click((await screen.findAllByRole('button', { name: 'Adicionar cota' }))[0]!);
    expect(await screen.findByRole('dialog', { name: 'Adicionar cota' })).toBeInTheDocument();
  });

  it('Esc fecha a janela só quando o foco está nela; o botão Fechar fecha', async () => {
    simularApi(base());
    abrir('/cotas');
    await userEvent.click(await botao('cotas'));
    const janela = await screen.findByRole('dialog', { name: 'Ajuda: Cotas' });
    // com o foco fora (na página), o Esc não a fecha
    screen.getAllByRole('button', { name: 'Adicionar cota' })[0]!.focus();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Ajuda: Cotas' })).toBeInTheDocument();
    // com o foco dentro, fecha
    within(janela).getByRole('button', { name: 'Fechar' }).focus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ajuda: Cotas' })).toBeNull());
    // o botão Fechar
    await userEvent.click(await botao('cotas'));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Ajuda: Cotas' })).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ajuda: Cotas' })).toBeNull());
  });

  it('a janela mostra lista com traço e negrito, e nada mais (6.309)', async () => {
    simularApi(base([...AJUDA.filter((t) => t.chave !== 'cotas'), texto('cotas', { texto: 'Passos:\n- **Escolha** o mês.\n- Adicione a cota.\n\n# não é título e [x](http://a.b) não é link' })]));
    abrir('/cotas');
    await userEvent.click(await botao('cotas'));
    const janela = await screen.findByRole('dialog', { name: 'Ajuda: Cotas' });
    const lista = within(janela).getByRole('list');
    expect(lista.tagName).toBe('UL');
    expect(within(lista).getAllByRole('listitem')).toHaveLength(2);
    expect(janela.querySelector('li strong')!.textContent).toBe('Escolha');
    expect(janela.querySelector('h1, h3, a')).toBeNull();
    expect(janela).toHaveTextContent('# não é título e [x](http://a.b) não é link');
  });

  it('texto com tags aparece como texto, nunca como marcação', async () => {
    const perigoso = '<img src=x onerror="alert(1)"> e <script>alert(2)</script>\n\n<b>negrito?</b>';
    simularApi(base([...AJUDA.filter((t) => t.chave !== 'cotas'), texto('cotas', { texto: perigoso })]));
    abrir('/cotas');
    await userEvent.click(await botao('cotas'));
    const janela = await screen.findByRole('dialog', { name: 'Ajuda: Cotas' });
    expect(janela.querySelector('img, script, b')).toBeNull();
    expect(janela).toHaveTextContent('<img src=x onerror="alert(1)"> e <script>alert(2)</script>');
    expect(janela).toHaveTextContent('<b>negrito?</b>');
  });

  it('abre uma janela por vez: abrir a ajuda de outra tela troca o conteúdo, e sair da tela fecha a janela', async () => {
    simularApi(base());
    const router = abrir('/cotas');
    await userEvent.click(await botao('cotas'));
    expect(await screen.findByRole('dialog', { name: 'Ajuda: Cotas' })).toBeInTheDocument();
    await router.navigate({ to: '/feriados' });
    await botao('feriados');
    expect(screen.queryByRole('dialog', { name: 'Ajuda: Cotas' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Ajuda: Feriados' }));
    expect(await screen.findAllByRole('dialog', { name: /^Ajuda:/ })).toHaveLength(1);
  });

  it('o foco vai para a janela ao abrir e volta ao botão ao fechar', async () => {
    simularApi(base());
    abrir('/cotas');
    const b = await botao('cotas');
    await userEvent.click(b);
    const janela = await screen.findByRole('dialog', { name: 'Ajuda: Cotas' });
    await waitFor(() => expect(janela).toHaveFocus());
    await userEvent.click(within(janela).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ajuda: Cotas' })).toBeNull());
    expect(b).toHaveFocus();
  });

  it('escolher um item da lista (que muda o endereço dentro da mesma tela) não fecha a janela', async () => {
    simularApi(base());
    const router = abrir('/escalas');
    await userEvent.click(await botao('escalas'));
    expect(await screen.findByRole('dialog', { name: 'Ajuda: Escalas' })).toBeInTheDocument();
    await router.navigate({ to: '/escalas/$id', params: { id: 'e1' } });
    await botao('escalas');
    expect(screen.getByRole('dialog', { name: 'Ajuda: Escalas' })).toBeInTheDocument();
  });

  it('toda tela do módulo de escalas tem o botão, com a chave dela', async () => {
    const telas: [string, ChaveDeAjuda][] = [
      ['/grade', 'grade'], ['/escala-do-mes', 'escala-do-mes'], ['/efetivo-por-dia', 'efetivo-por-dia'], ['/oficiais', 'oficiais'], ['/voluntariado', 'voluntariado'], ['/cotas', 'cotas'],
      ['/militares', 'militares'], ['/servicos', 'turnos'], ['/escalas', 'escalas'], ['/escalas/e1/ordem', 'escalas'], ['/feriados', 'feriados'], ['/configuracoes-da-escala', 'configuracoes-da-escala'],
    ];
    // a Escala dos oficiais é do gestor: com ele todas as telas abrem
    simularApi({ ...base(), '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, papeis: [{ papel: 'gestor', unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] } } });
    for (const [caminho, chave] of telas) {
      abrir(caminho);
      expect(await botao(chave), caminho).toBeInTheDocument();
      cleanup();
    }
  });

  it('Militares, Turnos e Escalas mostram o botão pela ListaDetalhe', async () => {
    simularApi(base());
    for (const [caminho, chave] of [['/militares', 'militares'], ['/servicos', 'turnos'], ['/escalas', 'escalas']] as const) {
      abrir(caminho);
      const b = await botao(chave);
      expect(screen.getByRole('heading', { level: 1 }).parentElement).toContainElement(b);
      cleanup();
    }
  });

  it('uma tela sem a chave não mostra o botão', async () => {
    simularApi(base());
    abrir('/estrutura');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: /^Ajuda:/ })).toBeNull();
  });

  it('a Grade em tela cheia não mostra o botão (o título fica só para o leitor de tela)', async () => {
    simularApi({ ...base(), 'GET /api/unidades/u-1sb/grade/2026-12': { status: 200, corpo: { mes: '2026-12', dias: [], grupos: [] } } });
    abrir('/grade?mes=2026-12&cheia=true');
    await screen.findByRole('region', { name: 'Barra da tela cheia' });
    expect(screen.queryByRole('button', { name: /^Ajuda:/ })).toBeNull();
  });

  it('sem o texto da chave (ou sem a lista chegar), o botão não aparece: nunca há botão sem texto', async () => {
    simularApi(base(AJUDA.filter((t) => t.chave !== 'cotas')));
    abrir('/cotas');
    await screen.findByRole('heading', { level: 1, name: 'Cotas' });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Ajuda: Cotas' })).toBeNull());
    cleanup();
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/cotas');
    await screen.findByRole('heading', { level: 1, name: 'Cotas' });
    expect(screen.queryByRole('button', { name: /^Ajuda:/ })).toBeNull();
  });
});
