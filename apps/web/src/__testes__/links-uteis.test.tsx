import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LinkDaUnidade, UnidadeParaLink } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// 6.102.3, Tarefa 2: o carrossel de atalhos da tela inicial. Desde a 6.143 ele mostra só os "Links úteis" (os da unidade). Nomes e endereços fictícios.
const GET = 'GET /api/links-da-unidade';
const SB = '22222222-2222-4222-8222-222222222222';
const UNIDADES: UnidadeParaLink[] = [{ unidadeId: SB, sigla: '1ª SB', nome: '1ª Seção', maeId: null }];
const DA_SB = { unidadeId: SB, unidadeSigla: '1ª SB', podeAlterar: true };
const LINKS: LinkDaUnidade[] = [
  { id: 'l1', nome: 'Diário Oficial', endereco: 'https://diario.exemplo.test/', icone: { tipo: 'galeria', galeria: 'jornal' }, ...DA_SB },
  { id: 'l2', nome: 'Portal da Transparência', endereco: 'https://transparencia.exemplo.test/', icone: { tipo: 'iniciais', iniciais: 'PT', cor: '#2F6FB0' }, ...DA_SB },
  { id: 'l3', nome: 'Sistema de teste', endereco: 'https://sistema.exemplo.test/', icone: { tipo: 'imagem' }, ...DA_SB },
];

type Rotas = Parameters<typeof simularApi>[0];
const montar = (links: LinkDaUnidade[] | Rotas[string], extra: Rotas = {}) => {
  const rotas: Rotas = {
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    '/api/eu/acessos': { status: 200, corpo: { acessos: {} } },
    [GET]: Array.isArray(links) ? { status: 200, corpo: links } : links,
    'GET /api/links-da-unidade/unidades': { status: 200, corpo: UNIDADES },
    ...extra,
  };
  const fetchFalso = simularApi(rotas);
  const router = abrir('/');
  return { rotas, fetchFalso, router };
};
const painel = () => screen.findByRole('region', { name: 'Links úteis' });
const trilho = (p: HTMLElement) => within(p).getByRole('list');
const nomes = (p: HTMLElement) => within(trilho(p)).getAllByRole('listitem').map((li) => li.querySelector('[data-nome-do-link]')?.textContent);
const menosMovimento = (sim: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: sim && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('o carrossel dos "Links úteis" na tela inicial', () => {
  it('fica entre os próximos serviços e os módulos', async () => {
    montar(LINKS, { '/api/eu/proximos-servicos': { status: 200, corpo: { servicos: [] } } });
    const p = await painel();
    const antes = await screen.findByRole('heading', { name: 'Seus próximos serviços' });
    const depois = screen.getByRole('heading', { name: 'Módulos' });
    expect(antes.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(p.compareDocumentPosition(depois) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('o link abre em aba nova', async () => {
    montar(LINKS);
    const p = await painel();
    expect(nomes(p)).toEqual(['Diário Oficial', 'Portal da Transparência', 'Sistema de teste']);
    for (const l of LINKS) {
      const a = within(p).getByRole('link', { name: new RegExp(l.nome) });
      expect(a).toHaveAttribute('href', l.endereco);
      expect(a).toHaveAttribute('target', '_blank');
      expect(a).toHaveAttribute('rel', 'noopener noreferrer');
    }
    // os três tipos de ícone
    const icones = [...p.querySelectorAll('[data-icone-do-link]')].map((e) => e.getAttribute('data-icone-do-link'));
    expect(icones).toEqual(['galeria', 'iniciais', 'imagem']);
    expect(within(p).getByText('PT')).toBeInTheDocument();
    expect(p.querySelector('img')).toHaveAttribute('src', '/api/links-da-unidade/l3/imagem');
  });

  it('no modo de edição o x tira o link e o link não abre', async () => {
    const { rotas, fetchFalso } = montar(LINKS, { 'DELETE /api/links-da-unidade/l1': { status: 204 } });
    const p = await painel();
    const editar = within(p).getByRole('button', { name: 'Editar' });
    expect(editar).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(editar);
    const concluir = within(p).getByRole('button', { name: 'Concluir' });
    expect(concluir).toHaveAttribute('aria-pressed', 'true');
    expect(within(p).queryByRole('link')).toBeNull();
    expect(p.querySelectorAll('[data-treme]')).toHaveLength(3);
    rotas[GET] = { status: 200, corpo: LINKS.slice(1) };
    await userEvent.click(within(p).getByRole('button', { name: 'Tirar Diário Oficial' }));
    await waitFor(() => expect(nomes(p)).toEqual(['Portal da Transparência', 'Sistema de teste']));
    expect(chamadasA(fetchFalso, 'DELETE /api/links-da-unidade/l1')).toBe(1);
    // o foco vai para o x do que ficou no lugar, e o modo continua
    expect(within(p).getByRole('button', { name: 'Tirar Portal da Transparência' })).toHaveFocus();
    await userEvent.click(within(p).getByRole('button', { name: 'Concluir' }));
    expect(within(p).getByRole('link', { name: /Sistema de teste/ })).toBeInTheDocument();
    expect(within(p).queryByRole('button', { name: /Tirar/ })).toBeNull();
  });

  it('no modo de edição o encaixe alarga, para o alvo de 44 px do "×" não entrar no link vizinho', async () => {
    montar(LINKS);
    const p = await painel();
    const encaixes = () => within(trilho(p)).getAllByRole('listitem');
    expect(encaixes()[0]!.className).toContain('w-24');
    await userEvent.click(within(p).getByRole('button', { name: 'Editar' }));
    for (const li of encaixes()) {
      expect(li.className).toContain('w-26');
      expect(li.className).not.toContain('max-md:w-');
    }
    // 104 px de encaixe e 8 de intervalo: a metade (52) mais 16 mais 44 termina onde começa o vizinho
    expect(within(p).getByRole('button', { name: 'Tirar Diário Oficial' }).className).toContain('ml-4 size-11');
    await userEvent.click(within(p).getByRole('button', { name: 'Concluir' }));
    expect(encaixes()[0]!.className).toContain('w-24');
  });

  it('tirar o último link acaba com o modo de edição, e o foco vai para o de adicionar', async () => {
    const { rotas } = montar(LINKS.slice(0, 1), { 'DELETE /api/links-da-unidade/l1': { status: 204 } });
    const p = await painel();
    await userEvent.click(within(p).getByRole('button', { name: 'Editar' }));
    rotas[GET] = { status: 200, corpo: [] };
    await userEvent.click(within(p).getByRole('button', { name: 'Tirar Diário Oficial' }));
    expect(await within(p).findByText('Nenhum link da sua unidade ou das de cima ainda.')).toBeInTheDocument();
    expect(within(p).queryByRole('button', { name: /^(Editar|Concluir)$/ })).toBeNull();
    await waitFor(() => expect(within(p).getByRole('button', { name: 'Adicionar link da unidade' })).toHaveFocus());
  });

  it('se tirar falha, o link volta e a tela diz o que houve', async () => {
    montar(LINKS, { 'DELETE /api/links-da-unidade/l1': 'rede' });
    const p = await painel();
    await userEvent.click(within(p).getByRole('button', { name: 'Editar' }));
    await userEvent.click(within(p).getByRole('button', { name: 'Tirar Diário Oficial' }));
    expect(await within(p).findByRole('alert')).toHaveTextContent('Sem conexão com o servidor. Tente de novo.');
    await waitFor(() => expect(nomes(p)).toEqual(['Diário Oficial', 'Portal da Transparência', 'Sistema de teste']));
  });

  it('as setas só aparecem com links fora da vista', async () => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(300);
    montar(LINKS);
    const p = await painel();
    expect(within(p).queryByRole('button', { name: 'Links anteriores' })).toBeNull();
    expect(within(p).queryByRole('button', { name: 'Mais links' })).toBeNull();
  });

  it('com links fora da vista as setas rolam uma tela por vez, e a roda do mouse também', async () => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(900);
    const rolar = vi.fn();
    Element.prototype.scrollBy = rolar as unknown as typeof Element.prototype.scrollBy;
    try {
      montar(LINKS);
      const p = await painel();
      await userEvent.click(await within(p).findByRole('button', { name: 'Mais links' }));
      expect(rolar).toHaveBeenLastCalledWith({ left: 300, behavior: 'smooth' });
      await userEvent.click(within(p).getByRole('button', { name: 'Links anteriores' }));
      expect(rolar).toHaveBeenLastCalledWith({ left: -300, behavior: 'smooth' });
      // a roda vertical anda o carrossel; no começo, rolar para cima deixa a página rolar
      const desce = fireEvent.wheel(trilho(p), { deltaY: 100 });
      expect(desce).toBe(false);
      expect(rolar).toHaveBeenLastCalledWith({ left: 100, behavior: 'auto' });
      rolar.mockClear();
      expect(fireEvent.wheel(trilho(p), { deltaY: -100 })).toBe(true);
      expect(rolar).not.toHaveBeenCalled();
    } finally {
      delete (Element.prototype as { scrollBy?: unknown }).scrollBy;
    }
  });

  it('menos movimento não treme', async () => {
    menosMovimento(true);
    montar(LINKS);
    const p = await painel();
    await userEvent.click(within(p).getByRole('button', { name: 'Editar' }));
    expect(within(p).getAllByRole('button', { name: /Tirar/ })).toHaveLength(3);
    expect(p.querySelectorAll('[data-treme]')).toHaveLength(0);
  });

  it('sem resposta da API o painel some', async () => {
    const { fetchFalso } = montar({ status: 500, corpo: { erro: 'Falhou.' } }, { 'GET /api/links-da-unidade/unidades': { status: 500, corpo: { erro: 'Falhou.' } } });
    await screen.findByRole('heading', { name: 'Módulos' });
    await waitFor(() => expect(chamadasA(fetchFalso, GET)).toBe(1));
    await waitFor(() => expect(document.querySelector('[data-lugar-dos-links]')).toBeNull());
    expect(screen.queryByRole('region', { name: 'Links úteis' })).toBeNull();
    expect(screen.queryByText('Falhou.')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
