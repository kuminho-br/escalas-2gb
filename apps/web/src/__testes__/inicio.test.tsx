import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { entrarNoModo, sairDoModo } from '@/laboratorio/modo';
import { saudacao } from '@/lib/saudacao';
import { abrir, EU_EXEMPLO, simularApi, cartasProntas } from './apoio';

describe('saudação', () => {
  // Recife é UTC-3, sem horário de verão
  const em = (utc: string) => saudacao(new Date(`2026-11-21T${utc}Z`));

  it('Bom dia até 11h59, Boa tarde até 17h59, Boa noite depois, no horário de Recife', () => {
    expect(em('14:59:00')).toBe('Bom dia');
    expect(em('15:00:00')).toBe('Boa tarde');
    expect(em('20:59:00')).toBe('Boa tarde');
    expect(em('21:00:00')).toBe('Boa noite');
    expect(em('02:59:00')).toBe('Boa noite');
    expect(em('03:00:00')).toBe('Bom dia');
  });

  it('usa o dia de Recife, e não o do computador: 01h UTC ainda é a noite anterior', () => {
    expect(em('01:00:00')).toBe('Boa noite');
  });
});

describe('tela inicial', () => {
  afterEach(() => vi.useRealTimers());
  const comPapel = EU_EXEMPLO;
  const comum = { ...EU_EXEMPLO, papeis: [] };

  it('mostra a saudação com posto, nome de guerra e a data por extenso', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-19T13:30:00Z') });
    simularApi({ '/api/eu': { status: 200, corpo: comPapel } });
    abrir('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Bom dia, SD ANDRADE' })).toBeInTheDocument();
    expect(screen.getByText('Quinta-feira, 19 de novembro de 2026')).toBeInTheDocument();
  });

  it('a faixa tem a marca do pouso e usa /boas-vindas.jpg', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: comPapel } });
    abrir('/');
    const titulo = await screen.findByRole('heading', { level: 1 });
    const faixa = titulo.closest('[data-faixa-boas-vindas]');
    expect(faixa).not.toBeNull();
    expect(faixa!.querySelector('img')).toHaveAttribute('src', '/boas-vindas.jpg');
    // sem a animação, a saudação e os cartões aparecem direto
    expect(titulo.closest('[data-chegada]')).toBeNull();
  });

  it('6.67: o título da saudação e a linha da data ficam dentro de um elemento só, que a animação mede para as brasas ficarem mais fracas ali', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: comPapel } });
    abrir('/');
    const titulo = await screen.findByRole('heading', { level: 1 });
    const area = titulo.closest('[data-saudacao-da-faixa]');
    expect(area).not.toBeNull();
    expect(area!.querySelector('p.data')).not.toBeNull();
    // e a área está dentro do quadro da faixa
    expect(area!.closest('[data-faixa-boas-vindas]')).not.toBeNull();
  });

  // 6.42: os cartões grandes viram uma fila de atalhos, cada um com o nome do módulo e uma linha de situação montada com o que a tela já sabe
  it('mostra um atalho por módulo visível, num nav "Módulos", com a situação da unidade e do mês; a Visualização leva a Minha escala (7.5)', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-19T13:30:00Z') });
    simularApi({ '/api/eu': { status: 200, corpo: comPapel } });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    await cartasProntas();
    const nav = screen.getByRole('navigation', { name: 'Módulos' });
    expect(within(nav).getByRole('link', { name: /Confecção de escalas/ })).toHaveAttribute('href', '/efetivo-por-dia');
    // a unidade não entra na frase: já está no Topo, e o artigo erraria o gênero ("da 2º GB")
    expect(within(nav).getByRole('link', { name: /Confecção de escalas/ })).toHaveTextContent('Escalas de novembro');
    expect(within(nav).getByRole('link', { name: /Confecção de escalas/ })).not.toHaveTextContent('1ª SB');
    expect(within(nav).getByRole('link', { name: /Pecúlio Digital/ })).toHaveAttribute('href', '/peculio');
    expect(within(nav).getByRole('link', { name: /Pecúlio Digital/ })).toHaveTextContent('Contatos e dados dos militares');
    expect(within(nav).getByRole('link', { name: /Árvore hierárquica/ })).toHaveAttribute('href', '/estrutura');
    // o Meu voluntariado é carta própria (6.113)
    expect(within(nav).getByRole('link', { name: /Meu voluntariado/ })).toHaveAttribute('href', '/meu-voluntariado');
    expect(within(nav).getByRole('link', { name: /Minha ficha/ })).toHaveAttribute('href', '/minha-ficha');
    const visualizacao = screen.getByText('Visualização de escalas').closest('li')!;
    expect(within(visualizacao).getByRole('link')).toHaveAttribute('href', '/minha-escala');
    expect(within(visualizacao).getByText('Sua escala e as da corporação')).toBeInTheDocument();
    // saíram os cartões grandes: nenhum h2 de módulo, nenhum "Abrir"
    expect(within(nav).queryByRole('heading')).toBeNull();
    expect(within(nav).queryByText('Abrir')).toBeNull();
  });

  it('o militar comum vê oito cartas de módulo, mais a do Laboratório: Visualização, Meu voluntariado, Minha ficha, Instruções, Quiz, Ocorrências, Pecúlio Digital e Configurações', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: comum } });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    await cartasProntas();
    const nav = screen.getByRole('navigation', { name: 'Módulos' });
    expect(within(nav).getAllByRole('listitem').map((li) => li.querySelector('b')?.textContent)).toEqual(['Visualização de escalas', 'Meu voluntariado', 'Minha ficha', 'Instruções', 'Quiz da instrução', 'Ocorrências', 'Pecúlio Digital', 'Configurações', 'Laboratório']);
    expect(within(nav).getByRole('link', { name: /Pecúlio Digital/ })).toHaveAttribute('href', '/peculio/pesquisar');
    expect(screen.queryByText('Confecção de escalas')).toBeNull();
  });

  it('numa unidade só de consulta, o atalho da Confecção diz que é só para ver', async () => {
    const unidade = { id: 'u-2sb', sigla: '2ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '2ª SB'], nivel: 4, tipo: 'secao', maeId: null };
    simularApi({ '/api/eu': { status: 200, corpo: { ...comum, unidades: [unidade], unidadesSoConsulta: [unidade] } } });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    await cartasProntas();
    expect(screen.getByRole('link', { name: /Confecção de escalas/ })).toHaveTextContent(/Escalas de \w+, só para ver/);
  });

  it('não há aniversariantes nem "O que falta no mês" na tela inicial', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: comPapel } });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText(/aniversariante/i)).toBeNull();
    expect(screen.queryByText(/o que falta no mês/i)).toBeNull();
  });

  it('com ?aviso=outro-papel, mostra o aviso', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: comum } });
    abrir('/?aviso=outro-papel');
    expect(await screen.findByRole('status')).toHaveTextContent('Essa área é de outro nível de acesso.');
  });

  it('sem o aviso, não mostra nada de aviso', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: comum } });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText('Essa área é de outro nível de acesso.')).toBeNull();
  });

  it('um cartão leva ao módulo', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: comPapel } });
    const router = abrir('/');
    (await screen.findByRole('link', { name: /Minha ficha/ })).click();
    await waitFor(() => expect(router.state.location.pathname).toBe('/minha-ficha'));
  });
});

// 6.90: a tela inicial do Laboratório em duas colunas (os módulos à esquerda, as ferramentas em teste à direita); fora do Laboratório, nada muda
describe('tela inicial no Laboratório (6.90)', () => {
  const FERRAMENTAS = [
    { id: 'f1', nome: 'Grade nova', oQueTestar: 'Abra a grade e marque um serviço.', caminho: '/grade', situacao: 'em_teste', inicio: '2026-11-27', fim: null },
  ];
  const base = {
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    '/api/lab/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/laboratorio/eu': { status: 200, corpo: { perfilId: 'p-gestor', nome: 'Gestor de teste', nivel: 'gestor' } },
    '/api/laboratorio/ferramentas': { status: 200, corpo: FERRAMENTAS },
  };
  afterEach(() => {
    sairDoModo();
    sessionStorage.clear();
  });

  it('no Laboratório, os módulos e as ferramentas em teste ficam em duas colunas', async () => {
    simularApi(base);
    entrarNoModo();
    abrir('/');
    const secao = await screen.findByRole('region', { name: 'Ferramentas em teste' });
    const colunas = document.querySelector<HTMLElement>('[data-colunas-do-laboratorio]')!;
    expect(colunas).not.toBeNull();
    // as duas regiões estão no mesmo contêiner: os módulos primeiro (à esquerda, e em cima no celular), as ferramentas depois
    const modulos = screen.getByRole('navigation', { name: 'Módulos' });
    expect(colunas).toContainElement(modulos);
    expect(colunas).toContainElement(secao);
    expect(modulos.compareDocumentPosition(secao) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // a grade de duas colunas vale a partir de md, com a das ferramentas mais larga; no celular é uma coluna só
    expect(colunas.className).toMatch(/md:grid-cols-\[minmax\(0,5fr\)_minmax\(0,7fr\)\]/);
    expect(colunas).not.toHaveClass('grid-cols-2');
    // os módulos usam duas colunas de cartões dentro da coluna da esquerda, e não três
    const lista = modulos.querySelector('ul')!;
    expect(lista).toHaveClass('grid-cols-2');
    expect(lista).not.toHaveClass('md:grid-cols-3');
  });

  it('fora do Laboratório a tela não tem coluna de ferramentas, e os módulos seguem o mosaico do mockup (quatro colunas; duas na tela estreita)', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/');
    const modulos = await screen.findByRole('navigation', { name: 'Módulos' });
    expect(document.querySelector('[data-colunas-do-laboratorio]')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Ferramentas em teste' })).toBeNull();
    expect(modulos.querySelector('ul')).toHaveClass('v5-mosaico');
  });

  it('as ferramentas em teste continuam com Abrir e Deixar retorno', async () => {
    simularApi(base);
    entrarNoModo();
    abrir('/');
    const secao = await screen.findByRole('region', { name: 'Ferramentas em teste' });
    expect(await within(secao).findByRole('link', { name: 'Abrir Grade nova' })).toHaveAttribute('href', '/grade');
    expect(within(secao).getByRole('button', { name: 'Deixar retorno' })).toBeInTheDocument();
  });
});

// 6.215: a Grade da Visualização saiu na 6.213; quem abre o endereço antigo cai na tela inicial, com o aviso de onde a Grade geral ficou
describe('o endereço antigo da Grade da Visualização', () => {
  it('/grade-da-corporacao leva à tela inicial com o aviso, e o aviso aparece uma vez só', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, papeis: [] } } });
    const router = abrir('/grade-da-corporacao');
    expect(await screen.findByRole('status')).toHaveTextContent('A Grade geral agora fica só na Confecção de escalas.');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('aviso', 'grade-so-na-confeccao'));
  });

  it('o aviso vem também pelo endereço da tela inicial', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, papeis: [] } } });
    abrir('/?aviso=grade-so-na-confeccao');
    expect(await screen.findByRole('status')).toHaveTextContent('A Grade geral agora fica só na Confecção de escalas.');
  });
});
