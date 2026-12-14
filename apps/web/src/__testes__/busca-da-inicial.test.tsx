import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LinhaDaConsulta } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { mesAtual } from '@/lib/meses';
import { lerUltimas } from '@/lib/ultimas-pesquisas';
import { abrir, chamadasA, EU_EXEMPLO, simularApi, trava } from './apoio';

// 6.102.1, Tarefa 5: a busca da tela inicial. Nomes e matrículas fictícios.
const ROTA = 'GET /api/consulta/militares';
const MSG_429 = 'Muitas buscas em pouco tempo. Espere um minuto e tente de novo.';
const militar = (n: number): LinhaDaConsulta => ({
  id: `m-${n}`, postoGrad: 'SD', nomeGuerra: `FALCÃO ${n}`, nomeCompleto: `Falcão Fictício ${n}`, matricula: `10000${n}-${n}`, quadro: null, lotacao: n === 2 ? null : '2º GB / 1ª SB',
});
const abrirBusca = async (rotas: Parameters<typeof simularApi>[0] = {}, eu: EuDaApi = EU_EXEMPLO) => {
  const fetchFalso = simularApi({ '/api/eu': { status: 200, corpo: eu }, ...rotas });
  const router = abrir('/');
  const caixa = await screen.findByRole('combobox', { name: 'Buscar militar, escala, documento ou sistema' });
  return { fetchFalso, router, caixa };
};
const comMilitares = (n: number) => ({ [ROTA]: { status: 200, corpo: { militares: Array.from({ length: n }, (_, i) => militar(i + 1)), haMais: false } } });
const grupo = (nome: string) => screen.queryByRole('group', { name: nome });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a busca da tela inicial (6.102.1)', () => {
  it('com 2 letras só aparecem módulos e nenhuma consulta sai', async () => {
    const { fetchFalso, caixa } = await abrirBusca(comMilitares(1));
    await userEvent.type(caixa, 'es');
    expect(await screen.findByRole('group', { name: 'Módulos' })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 400));
    expect(grupo('Militares')).toBeNull();
    expect(chamadasA(fetchFalso, ROTA)).toBe(0);
  });

  it('sem texto não há lista', async () => {
    const { caixa } = await abrirBusca();
    await userEvent.click(caixa);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(caixa).toHaveAttribute('aria-expanded', 'false');
  });

  it('espera parar de digitar', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { fetchFalso, caixa } = await abrirBusca(comMilitares(1));
    await usuario.type(caixa, 'fal');
    await act(() => vi.advanceTimersByTimeAsync(100));
    await usuario.type(caixa, 'c');
    await act(() => vi.advanceTimersByTimeAsync(100));
    await usuario.type(caixa, 'a');
    expect(screen.getByText('Buscando militares…')).toBeInTheDocument();
    expect(chamadasA(fetchFalso, ROTA)).toBe(0);
    await act(() => vi.advanceTimersByTimeAsync(400));
    await waitFor(() => expect(chamadasA(fetchFalso, ROTA)).toBe(1));
    const url = String(fetchFalso.mock.calls.find(([e]) => String(e).includes('/api/consulta/militares'))![0]);
    expect(new URL(url, 'http://localhost').searchParams.get('texto')).toBe('falca');
  });

  it('mostra até 5 militares e "Ver todos no Pecúlio Geral"', async () => {
    const { caixa } = await abrirBusca(comMilitares(7));
    await userEvent.type(caixa, 'falca');
    const todos = await screen.findByRole('option', { name: 'Ver todos no Pecúlio Geral' });
    expect(todos).toHaveAttribute('href', '/peculio/pesquisar?texto=falca');
    const opcoes = within(grupo('Militares')!).getAllByRole('option');
    expect(opcoes).toHaveLength(6);
    expect(opcoes[0]).toHaveTextContent('SD FALCÃO 1');
    expect(opcoes[0]).toHaveTextContent('100001-1');
    expect(opcoes[0]).toHaveTextContent('2º GB / 1ª SB');
    expect(opcoes[1]).toHaveTextContent('Sem lotação');
    expect(caixa).toHaveAttribute('aria-expanded', 'true');
    expect(caixa.getAttribute('aria-controls')).toBe(screen.getByRole('listbox').id);
  });

  it('sem militar com o texto, a frase diz', async () => {
    const { caixa } = await abrirBusca(comMilitares(0));
    await userEvent.type(caixa, 'zzz');
    // 6.102.8 (decisão D): sem resultado em nenhum grupo, uma frase só
    expect(await screen.findByText('Nada encontrado com esse texto.')).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Ver todos no Pecúlio Geral' })).toBeNull();
  });

  it('mostra a frase do 429', async () => {
    const { caixa, fetchFalso } = await abrirBusca({ [ROTA]: { status: 429, corpo: { erro: MSG_429 } } });
    await userEvent.type(caixa, 'falca');
    expect(await screen.findByText(MSG_429)).toBeInTheDocument();
    expect(chamadasA(fetchFalso, ROTA)).toBe(1);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  });

  it('Ctrl K põe o foco na busca, e só na tela inicial', async () => {
    const { caixa, router } = await abrirBusca();
    expect(caixa).not.toHaveFocus();
    await userEvent.keyboard('{Control>}k{/Control}');
    expect(caixa).toHaveFocus();
    await act(() => router.navigate({ to: '/minha-ficha' }));
    await waitFor(() => expect(screen.queryByRole('combobox', { name: 'Buscar militar, escala, documento ou sistema' })).toBeNull());
    const evento = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true });
    window.dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(false);
  });

  it('a seta e o Enter abrem a ficha do militar', async () => {
    const { caixa, router } = await abrirBusca(comMilitares(2));
    await userEvent.type(caixa, 'falca');
    await screen.findByRole('option', { name: /SD FALCÃO 1/ });
    await userEvent.keyboard('{ArrowDown}');
    const primeira = screen.getByRole('option', { name: /SD FALCÃO 1/ });
    expect(primeira).toHaveAttribute('aria-selected', 'true');
    expect(caixa.getAttribute('aria-activedescendant')).toBe(primeira.id);
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/peculio/militar/m-1'));
    expect(router.state.location.search).toEqual({ de: 'pesquisa', texto: 'falca' });
  });

  it('Esc fecha a lista e limpa a escolha', async () => {
    const { caixa } = await abrirBusca();
    await userEvent.type(caixa, 'es');
    await screen.findByRole('listbox');
    await userEvent.keyboard('{ArrowDown}');
    expect(caixa).toHaveAttribute('aria-activedescendant');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(caixa).not.toHaveAttribute('aria-activedescendant');
    expect(caixa).toHaveValue('es');
  });

  it('"árvore" acha a Árvore hierárquica só para quem tem nível de acesso', async () => {
    const { caixa } = await abrirBusca();
    await userEvent.type(caixa, 'árvore');
    const opcao = await within(await screen.findByRole('group', { name: 'Módulos' })).findByRole('option', { name: /Árvore hierárquica/ });
    expect(opcao).toHaveAttribute('href', '/estrutura');
  });

  it('sem nível de acesso, "árvore" não acha módulo', async () => {
    const { caixa } = await abrirBusca(comMilitares(0), { ...EU_EXEMPLO, papeis: [] });
    await userEvent.type(caixa, 'arvore');
    await screen.findByText('Nada encontrado com esse texto.');
    expect(grupo('Módulos')).toBeNull();
  });
});

// 6.102.8, Tarefa 1: a busca acha também escalas, documentos e sistemas. Tudo fictício. As fontes são as consultas que a conta já pode fazer; só saem com texto digitado.
describe('a busca unificada: escalas, documentos e sistemas (6.102.8)', () => {
  const MES = mesAtual();
  const ICONE = { tipo: 'iniciais' as const, iniciais: 'SE', cor: '#8E1B1B' };
  const COM_LOTACAO = { ...EU_EXEMPLO, lotacao: { id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null } };
  const escala = (id: string, nome: string) => ({ escalaId: id, nome, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', mes: MES, estado: 'publicada', emRetificacao: false, em: `${MES}-02T12:00:00.000Z`, dosOficiais: false });
  const doc = (id: string, tipo: 'escala_do_mes' | 'efetivo_do_dia', titulo: string, referencia: string) => ({ id, tipo, titulo, referencia, previa: false, geradoEm: `${MES}-03T15:30:00.000Z`, por: 'SD ANDRADE' });
  const ROTA_ESCALAS = `GET /api/visualizacao/escalas/${MES}`;
  const ROTA_DOCUMENTOS = 'GET /api/visualizacao/unidades/u-1sb/documentos';
  const ROTA_MEUS_LINKS = 'GET /api/eu/links';
  const ROTA_LINKS_DA_UNIDADE = 'GET /api/links-da-unidade';
  const FONTES: Parameters<typeof simularApi>[0] = {
    ...comMilitares(0),
    [ROTA_ESCALAS]: { status: 200, corpo: [escala('e-def', 'Escala Defensoria Pública'), escala('e-ord', 'Ordinário')] },
    [ROTA_DOCUMENTOS]: { status: 200, corpo: [doc('d1', 'escala_do_mes', 'Escala Defensoria Pública', `${MES}-01`), doc('d2', 'efetivo_do_dia', 'Efetivo do dia', `${MES}-08`)] },
    [ROTA_MEUS_LINKS]: { status: 200, corpo: [{ id: 'l1', nome: 'SEI', endereco: 'https://sei.exemplo.test/', icone: ICONE }] },
    [ROTA_LINKS_DA_UNIDADE]: { status: 200, corpo: [{ id: 'lu1', nome: 'Portal da Defensoria', endereco: 'https://defensoria.exemplo.test/', icone: ICONE, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', podeAlterar: false }] },
  };
  const abrirComFontes = (rotas: Parameters<typeof simularApi>[0] = {}, eu: EuDaApi = COM_LOTACAO) => abrirBusca({ ...FONTES, ...rotas }, eu);
  const opcoesDe = (nome: string) => within(screen.getByRole('group', { name: nome })).getAllByRole('option');

  it('"defen" acha a escala, o documento e o link da unidade, cada um no seu grupo, na ordem Escalas, Documentos e Sistemas', async () => {
    const { caixa } = await abrirComFontes();
    await userEvent.type(caixa, 'defen');
    await screen.findByRole('group', { name: 'Documentos' });
    expect(screen.getAllByRole('group').map((g) => g.getAttribute('aria-labelledby') && document.getElementById(g.getAttribute('aria-labelledby')!)?.textContent)).toEqual(['Escalas', 'Documentos', 'Sistemas']);
    expect(opcoesDe('Escalas').map((o) => o.textContent)).toEqual([expect.stringContaining('Escala Defensoria Pública')]);
    expect(opcoesDe('Escalas')[0]).toHaveTextContent('1ª SB');
    expect(opcoesDe('Documentos').map((o) => o.textContent)).toEqual([expect.stringMatching(/^Escala Defensoria Pública · /)]);
    expect(opcoesDe('Sistemas').map((o) => o.textContent)).toEqual([expect.stringContaining('Portal da Defensoria')]);
    expect(screen.queryByText('Ordinário')).toBeNull();
  });

  it('"sei" acha o link SEI, que abre numa aba nova sem tirar a pessoa da tela inicial (Review Focus 2)', async () => {
    const { caixa, router } = await abrirComFontes();
    await userEvent.type(caixa, 'sei');
    const link = await within(await screen.findByRole('group', { name: 'Sistemas' })).findByRole('option', { name: /SEI/ });
    expect(link).toHaveAttribute('href', 'https://sei.exemplo.test/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toMatch(/noopener/);
    await userEvent.click(link);
    expect(router.state.location.pathname).toBe('/');
  });

  it('Enter num sistema abre a aba nova com `window.open` e a tela inicial continua onde está', async () => {
    const abrirJanela = vi.fn(() => null);
    vi.stubGlobal('open', abrirJanela);
    const { caixa, router } = await abrirComFontes();
    await userEvent.type(caixa, 'sei');
    await screen.findByRole('option', { name: /SEI/ });
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(abrirJanela).toHaveBeenCalledWith('https://sei.exemplo.test/', '_blank', 'noopener,noreferrer');
    expect(router.state.location.pathname).toBe('/');
  });

  it('escolher a escala abre a escala em leitura, com a unidade e o mês', async () => {
    const { caixa, router } = await abrirComFontes();
    await userEvent.type(caixa, 'defen');
    await userEvent.click(await within(await screen.findByRole('group', { name: 'Escalas' })).findByRole('option', { name: /Escala Defensoria Pública/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/escalas-da-corporacao/e-def'));
    expect(router.state.location.search).toEqual({ mes: MES, unidade: 'u-1sb' });
  });

  it('as setas passam de um grupo ao outro, até o fim, e voltam ao começo (Review Focus 3)', async () => {
    const { caixa } = await abrirComFontes();
    await userEvent.type(caixa, 'defen');
    await screen.findByRole('group', { name: 'Documentos' });
    const ordem = ['Escalas', 'Documentos', 'Sistemas'];
    for (const g of ordem) {
      await userEvent.keyboard('{ArrowDown}');
      const ativa = document.getElementById(caixa.getAttribute('aria-activedescendant')!)!;
      expect(ativa.closest('[role="group"]')).toBe(screen.getByRole('group', { name: g }));
    }
    await userEvent.keyboard('{ArrowDown}');
    expect(document.getElementById(caixa.getAttribute('aria-activedescendant')!)!.closest('[role="group"]')).toBe(screen.getByRole('group', { name: 'Escalas' }));
    await userEvent.keyboard('{ArrowUp}');
    expect(document.getElementById(caixa.getAttribute('aria-activedescendant')!)!.closest('[role="group"]')).toBe(screen.getByRole('group', { name: 'Sistemas' }));
  });

  // revisão final: a opção marcada pelo teclado é a mesma, e não a mesma posição, quando chegam os militares (que vêm antes dos sistemas na lista)
  it('a opção marcada pela seta não muda quando os militares chegam depois, e o Enter abre a que estava marcada', async () => {
    const abrirJanela = vi.fn(() => null);
    vi.stubGlobal('open', abrirJanela);
    const { espera, soltar } = trava();
    const seixas = { ...militar(1), nomeGuerra: 'SEIXAS' };
    const { caixa, router } = await abrirComFontes({ [ROTA]: { status: 200, corpo: { militares: [seixas], haMais: false }, espera } });
    await userEvent.type(caixa, 'sei');
    const sei = await within(await screen.findByRole('group', { name: 'Sistemas' })).findByRole('option', { name: /SEI/ });
    await userEvent.keyboard('{ArrowDown}');
    expect(caixa.getAttribute('aria-activedescendant')).toBe(sei.id);
    soltar();
    await screen.findByRole('group', { name: 'Militares' });
    expect(caixa.getAttribute('aria-activedescendant')).toBe(sei.id);
    expect(sei).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{Enter}');
    expect(abrirJanela).toHaveBeenCalledWith('https://sei.exemplo.test/', '_blank', 'noopener,noreferrer');
    expect(router.state.location.pathname).toBe('/');
  });

  it('Enter na escala escolhida pelas setas abre a escala', async () => {
    const { caixa, router } = await abrirComFontes();
    await userEvent.type(caixa, 'defen');
    await screen.findByRole('group', { name: 'Escalas' });
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/escalas-da-corporacao/e-def'));
  });

  it('nenhuma fonte é consultada antes de haver texto, e cada uma sai uma vez só, não a cada letra', async () => {
    const { fetchFalso, caixa } = await abrirComFontes();
    await userEvent.click(caixa);
    await new Promise((r) => setTimeout(r, 100));
    for (const rota of [ROTA_ESCALAS, ROTA_DOCUMENTOS, ROTA_MEUS_LINKS]) expect(chamadasA(fetchFalso, rota), rota).toBe(0);
    // a faixa de Links úteis da tela já carrega os links da unidade ao abrir: a busca usa essa lista, sem pedir outra
    const linksDaUnidadeAntes = chamadasA(fetchFalso, ROTA_LINKS_DA_UNIDADE);
    await userEvent.type(caixa, 'defen');
    await screen.findByRole('group', { name: 'Escalas' });
    await screen.findByRole('group', { name: 'Sistemas' });
    for (const rota of [ROTA_ESCALAS, ROTA_DOCUMENTOS, ROTA_MEUS_LINKS]) expect(chamadasA(fetchFalso, rota), rota).toBe(1);
    expect(chamadasA(fetchFalso, ROTA_LINKS_DA_UNIDADE)).toBe(linksDaUnidadeAntes);
  });

  it('o documento do histórico abre o PDF numa aba nova', async () => {
    const aba = { location: { href: '' }, close: vi.fn() };
    const abrirJanela = vi.fn(() => aba);
    vi.stubGlobal('open', abrirJanela);
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:pdf-fictício'), revokeObjectURL: vi.fn() }));
    const { caixa, router } = await abrirComFontes({ 'GET /api/visualizacao/documentos/d1/pdf': { status: 200, corpo: {} } });
    await userEvent.type(caixa, 'defen');
    await userEvent.click(await within(await screen.findByRole('group', { name: 'Documentos' })).findByRole('option', { name: /Escala Defensoria Pública/ }));
    expect(abrirJanela).toHaveBeenCalledWith('', '_blank');
    await waitFor(() => expect(aba.location.href).toBe('blob:pdf-fictício'));
    expect(aba.close).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/');
  });

  // 6.176: a pesquisa só é guardada quando o documento abre
  it('o documento que abre guarda a pesquisa; o PDF que falha, não (6.176, Review Focus 3)', async () => {
    localStorage.clear();
    const aba = { location: { href: '' }, close: vi.fn() };
    vi.stubGlobal('open', vi.fn(() => aba));
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:pdf-fictício'), revokeObjectURL: vi.fn() }));
    const { caixa } = await abrirComFontes({ 'GET /api/visualizacao/documentos/d1/pdf': { status: 404, corpo: { erro: 'Documento não encontrado.' } }, 'GET /api/visualizacao/documentos/d2/pdf': { status: 200, corpo: {} } });
    await userEvent.type(caixa, 'defen');
    await userEvent.click(await within(await screen.findByRole('group', { name: 'Documentos' })).findByRole('option', { name: /Escala Defensoria Pública/ }));
    expect(await screen.findByText('Documento não encontrado.')).toBeInTheDocument();
    expect(lerUltimas(EU_EXEMPLO.usuario.id)).toEqual([]);
    // outro documento, que abre: aí a pesquisa é guardada
    await userEvent.clear(caixa);
    await userEvent.type(caixa, 'efetivo');
    await userEvent.click(await within(await screen.findByRole('group', { name: 'Documentos' })).findByRole('option', { name: /Efetivo do dia/ }));
    await waitFor(() => expect(aba.location.href).toBe('blob:pdf-fictício'));
    await waitFor(() => expect(lerUltimas(EU_EXEMPLO.usuario.id)).toEqual(['efetivo']));
  });

  it('com a aba nova bloqueada, o PDF é baixado e a tela diz (6.176)', async () => {
    localStorage.clear();
    vi.stubGlobal('open', vi.fn(() => null));
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:pdf-fictício'), revokeObjectURL: vi.fn() }));
    const baixados: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      baixados.push(this.download);
    });
    const { caixa } = await abrirComFontes({ 'GET /api/visualizacao/documentos/d1/pdf': { status: 200, corpo: {} } });
    await userEvent.type(caixa, 'defen');
    await userEvent.click(await within(await screen.findByRole('group', { name: 'Documentos' })).findByRole('option', { name: /Escala Defensoria Pública/ }));
    expect(await screen.findByText('O navegador bloqueou a aba nova. O PDF foi baixado.')).toBeInTheDocument();
    expect(baixados).toEqual(['documento.pdf']);
    // baixou: a pesquisa é guardada, como em qualquer documento que abre
    expect(lerUltimas(EU_EXEMPLO.usuario.id)).toEqual(['defen']);
  });

  it('se o PDF não abre, a aba é fechada e a tela diz', async () => {
    const aba = { location: { href: '' }, close: vi.fn() };
    vi.stubGlobal('open', vi.fn(() => aba));
    const { caixa } = await abrirComFontes({ 'GET /api/visualizacao/documentos/d1/pdf': { status: 404, corpo: { erro: 'Documento não encontrado.' } } });
    await userEvent.type(caixa, 'defen');
    await userEvent.click(await within(await screen.findByRole('group', { name: 'Documentos' })).findByRole('option', { name: /Escala Defensoria Pública/ }));
    expect(await screen.findByText('Documento não encontrado.')).toBeInTheDocument();
    expect(aba.close).toHaveBeenCalled();
  });

  // revisão final: a unidade dos documentos é a de trabalho (a do seletor do Topo, `eu.unidade`), sempre preenchida, e não a de lotação
  it('os documentos são os da unidade de trabalho, mesmo sem lotação (Review Focus 1)', async () => {
    const { fetchFalso, caixa } = await abrirComFontes({}, { ...EU_EXEMPLO, papeis: [] });
    await userEvent.type(caixa, 'defen');
    await screen.findByRole('group', { name: 'Escalas' });
    expect(await screen.findByRole('group', { name: 'Documentos' })).toBeInTheDocument();
    expect(chamadasA(fetchFalso, ROTA_DOCUMENTOS)).toBe(1);
  });

  it('com a lotação numa unidade e o trabalho em outra, os documentos são os da unidade de trabalho', async () => {
    const outra = { id: 'u-outra', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'batalhao', maeId: null };
    const { fetchFalso, caixa } = await abrirComFontes({ 'GET /api/visualizacao/unidades/u-outra/documentos': { status: 200, corpo: [] } }, { ...COM_LOTACAO, lotacao: outra });
    await userEvent.type(caixa, 'defen');
    await screen.findByRole('group', { name: 'Documentos' });
    expect(chamadasA(fetchFalso, ROTA_DOCUMENTOS)).toBe(1);
    expect(chamadasA(fetchFalso, 'GET /api/visualizacao/unidades/u-outra/documentos')).toBe(0);
  });

  it('uma fonte que a conta não pode ler (403) some em silêncio, sem estragar o resto (Review Focus 1)', async () => {
    const { caixa } = await abrirComFontes({ [ROTA_DOCUMENTOS]: { status: 403, corpo: { erro: 'Sem permissão.' } }, [ROTA_ESCALAS]: { status: 403, corpo: { erro: 'Sem permissão.' } } });
    await userEvent.type(caixa, 'defen');
    await screen.findByRole('group', { name: 'Sistemas' });
    expect(grupo('Escalas')).toBeNull();
    expect(grupo('Documentos')).toBeNull();
    expect(screen.queryByText('Sem permissão.')).toBeNull();
  });

  it('mostra até 5 de cada grupo', async () => {
    const escalas = Array.from({ length: 7 }, (_, i) => escala(`e${i}`, `Escala Teste ${i + 1}`));
    const { caixa } = await abrirComFontes({ [ROTA_ESCALAS]: { status: 200, corpo: escalas } });
    await userEvent.type(caixa, 'escala teste');
    await screen.findByRole('group', { name: 'Escalas' });
    expect(opcoesDe('Escalas')).toHaveLength(5);
  });

  it('sem resultado em nenhum grupo: "Nada encontrado com esse texto."; com outro grupo e sem militar, "Nenhum militar com esse nome." fica', async () => {
    const { caixa } = await abrirComFontes();
    await userEvent.type(caixa, 'zzzz');
    expect(await screen.findByText('Nada encontrado com esse texto.')).toBeInTheDocument();
    expect(screen.queryByText('Nenhum militar com esse nome.')).toBeNull();
    await userEvent.clear(caixa);
    await userEvent.type(caixa, 'defen');
    expect(await screen.findByText('Nenhum militar com esse nome.')).toBeInTheDocument();
    expect(screen.queryByText('Nada encontrado com esse texto.')).toBeNull();
  });

  it('com menos de 3 letras e nada em lugar nenhum, a frase também é "Nada encontrado com esse texto."', async () => {
    const { caixa } = await abrirComFontes();
    await userEvent.type(caixa, 'zz');
    expect(await screen.findByText('Nada encontrado com esse texto.')).toBeInTheDocument();
  });

  it('enquanto as fontes ainda chegam, "Nada encontrado" não pisca', async () => {
    const { espera, soltar } = trava();
    // "zeta" só existe na escala, que é a fonte que demora: as outras já responderam e não acham nada
    const { caixa } = await abrirComFontes({ [ROTA_ESCALAS]: { status: 200, corpo: [escala('e-zeta', 'Escala Zeta')], espera } });
    await userEvent.type(caixa, 'zeta');
    // a pausa da busca de militares (300 ms) passa, e a consulta de militares (sem ninguém) também
    await new Promise((r) => setTimeout(r, 700));
    expect(screen.queryByText('Nada encontrado com esse texto.')).toBeNull();
    soltar();
    await screen.findByRole('group', { name: 'Escalas' });
    expect(screen.queryByText('Nada encontrado com esse texto.')).toBeNull();
  });
});

describe('o texto da busca no celular (6.188, item 181)', () => {
  const noCelular = (ligado: boolean) => {
    window.matchMedia = ((consulta: string) => ({ matches: ligado && consulta === '(max-width: 767px)', media: consulta, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia;
  };
  const original = window.matchMedia;
  afterEach(() => {
    window.matchMedia = original;
  });

  it('no celular o campo diz "Buscar militar, escala, sistema…", no texto e no nome acessível', async () => {
    noCelular(true);
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/');
    const campo = await screen.findByRole('combobox', { name: 'Buscar militar, escala, sistema…' });
    expect(campo).toHaveAttribute('placeholder', 'Buscar militar, escala, sistema…');
  });

  it('no computador, o texto de sempre', async () => {
    noCelular(false);
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/');
    const campo = await screen.findByRole('combobox', { name: 'Buscar militar, escala, documento ou sistema' });
    expect(campo).toHaveAttribute('placeholder', 'Buscar militar, escala, documento ou sistema');
  });
});

