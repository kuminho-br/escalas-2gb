import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LinkDaUnidade, LinkUtil, UnidadeParaLink } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, escolherNaArvore, simularApi } from './apoio';

// 6.128, Task 3: a faixa da tela inicial com "Links da unidade" e "Meus links". Nomes, siglas e endereços fictícios.
const PESSOAIS: LinkUtil[] = [
  { id: 'l1', nome: 'Diário Oficial', endereco: 'https://diario.exemplo.test/', icone: { tipo: 'galeria', galeria: 'jornal' } },
  { id: 'l2', nome: 'Meu sistema', endereco: 'https://sistema.exemplo.test/', icone: { tipo: 'imagem' } },
];
const GB = '11111111-1111-4111-8111-111111111111';
const SB = '22222222-2222-4222-8222-222222222222';
const UNIDADES: UnidadeParaLink[] = [
  { unidadeId: GB, sigla: '2º GB', nome: '2º Grupamento', maeId: null },
  { unidadeId: SB, sigla: '1ª SB', nome: '1ª Seção', maeId: GB },
];
const DA_UNIDADE: LinkDaUnidade[] = [
  { id: 'u1', nome: 'Boletim do GB', endereco: 'https://boletim.exemplo.test/', icone: { tipo: 'galeria', galeria: 'jornal' }, unidadeId: GB, unidadeSigla: '2º GB', podeAlterar: false },
  { id: 'u2', nome: 'Escalas da SB', endereco: 'https://escalas.exemplo.test/', icone: { tipo: 'iniciais', iniciais: 'ES', cor: '#2F6FB0' }, unidadeId: SB, unidadeSigla: '1ª SB', podeAlterar: true },
  { id: 'u3', nome: 'Painel da SB', endereco: 'https://painel.exemplo.test/', icone: { tipo: 'imagem' }, unidadeId: SB, unidadeSigla: '1ª SB', podeAlterar: true, versaoDaImagem: 'abc123def456' },
];
const GET_UNIDADE = 'GET /api/links-da-unidade';
const GET_ONDE = 'GET /api/links-da-unidade/unidades';

type Rotas = Parameters<typeof simularApi>[0];
function montar(daUnidade: LinkDaUnidade[] | Rotas[string], unidades: UnidadeParaLink[] = [], extra: Rotas = {}) {
  const rotas: Rotas = {
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    '/api/eu/acessos': { status: 200, corpo: { acessos: {} } },
    'GET /api/eu/links': { status: 200, corpo: PESSOAIS },
    [GET_UNIDADE]: Array.isArray(daUnidade) ? { status: 200, corpo: daUnidade } : daUnidade,
    [GET_ONDE]: { status: 200, corpo: unidades },
    ...extra,
  };
  const fetchFalso = simularApi(rotas);
  abrir('/');
  return { rotas, fetchFalso };
}
const daUnidade = () => screen.findByRole('region', { name: 'Links da unidade' });
const meus = () => screen.findByRole('region', { name: 'Meus links' });
const nomes = (p: HTMLElement) => within(within(p).getByRole('list')).getAllByRole('listitem').map((li) => li.querySelector('[data-nome-do-link]')?.textContent);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('as duas listas na faixa (6.128)', () => {
  it('mostra "Links da unidade" e "Meus links", a da unidade primeiro, cada uma com os seus links', async () => {
    montar(DA_UNIDADE);
    const u = await daUnidade();
    const m = await meus();
    expect(u.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(nomes(u)).toEqual(['Boletim do GB', 'Escalas da SB', 'Painel da SB']);
    expect(nomes(m)).toEqual(['Diário Oficial', 'Meu sistema', 'Adicionar']);
    // o título dos pessoais é o novo, e o apoio dele fica
    expect(within(m).getByRole('heading', { name: 'Meus links' })).toBeInTheDocument();
    expect(within(m).getByText('Seus atalhos para outros sistemas')).toBeInTheDocument();
    // a lista da unidade não tem "Adicionar" no encaixe
    expect(within(u).queryByRole('button', { name: 'Adicionar' })).toBeNull();
  });

  it('o link da unidade mostra a sigla de onde veio, abre em aba nova, e o pessoal não leva sigla', async () => {
    montar(DA_UNIDADE);
    const u = await daUnidade();
    const itens = within(within(u).getByRole('list')).getAllByRole('listitem');
    expect([...itens].map((li) => li.querySelector('[data-sigla-do-link]')?.textContent)).toEqual(['2º GB', '1ª SB', '1ª SB']);
    const a = within(u).getByRole('link', { name: /Boletim do GB/ });
    expect(a).toHaveAttribute('href', 'https://boletim.exemplo.test/');
    expect(a).toHaveAttribute('target', '_blank');
    expect(a).toHaveAttribute('rel', 'noopener noreferrer');
    const m = await meus();
    expect(m.querySelector('[data-sigla-do-link]')).toBeNull();
  });

  it('o ícone PNG de um link da unidade vem da rota da unidade, e o do pessoal, da dele', async () => {
    montar(DA_UNIDADE);
    const u = await daUnidade();
    const m = await meus();
    expect(u.querySelector('[data-icone-do-link="imagem"] img')).toHaveAttribute('src', '/api/links-da-unidade/u3/imagem?v=abc123def456');
    expect(m.querySelector('[data-icone-do-link="imagem"] img')).toHaveAttribute('src', '/api/eu/links/l2/imagem');
  });

  it('Review Focus 5: os pessoais seguem como antes, na mesma ordem, sob "Meus links"', async () => {
    montar([]);
    const m = await meus();
    expect(nomes(m)).toEqual(['Diário Oficial', 'Meu sistema', 'Adicionar']);
    expect(within(m).getByRole('button', { name: 'Editar' })).toBeInTheDocument();
  });

  it('sem links da unidade e sem poder cadastrar, a faixa é só "Meus links", sem título vazio', async () => {
    montar([], []);
    await meus();
    expect(screen.queryByRole('region', { name: 'Links da unidade' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Links da unidade' })).toBeNull();
  });

  it('a lista da unidade que não chega some sem mensagem e os pessoais seguem', async () => {
    montar({ status: 500, corpo: { erro: 'Falhou.' } });
    const m = await meus();
    expect(nomes(m)).toEqual(['Diário Oficial', 'Meu sistema', 'Adicionar']);
    expect(screen.queryByRole('region', { name: 'Links da unidade' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('quem altera os links da unidade (6.128)', () => {
  it('quem não alcança não vê "Editar" nem "+ Link da unidade"; o "Editar" dos pessoais continua', async () => {
    montar(DA_UNIDADE.map((l) => ({ ...l, podeAlterar: false })), []);
    const u = await daUnidade();
    expect(within(u).queryByRole('button', { name: 'Editar' })).toBeNull();
    expect(within(u).queryByRole('button', { name: /Link da unidade/ })).toBeNull();
    expect(within(await meus()).getByRole('button', { name: 'Editar' })).toBeInTheDocument();
  });

  it('no modo de edição, só os links que a conta altera ganham "Tirar" e "Editar"; o resto fica como está', async () => {
    montar(DA_UNIDADE, UNIDADES);
    const u = await daUnidade();
    await userEvent.click(within(u).getByRole('button', { name: 'Editar' }));
    expect(within(u).getByRole('button', { name: 'Tirar Escalas da SB' })).toBeInTheDocument();
    expect(within(u).getByRole('button', { name: 'Editar Escalas da SB' })).toBeInTheDocument();
    expect(within(u).getByRole('button', { name: 'Tirar Painel da SB' })).toBeInTheDocument();
    expect(within(u).queryByRole('button', { name: 'Tirar Boletim do GB' })).toBeNull();
    expect(within(u).queryByRole('button', { name: 'Editar Boletim do GB' })).toBeNull();
    // o link de fora do alcance não abre mais (como os outros, no modo de edição)
    expect(within(u).queryByRole('link', { name: /Boletim do GB/ })).toBeNull();
    await userEvent.click(within(u).getByRole('button', { name: 'Concluir' }));
    expect(within(u).queryByRole('button', { name: /^Tirar/ })).toBeNull();
  });

  it('retirar tira o link na hora e pede a rota da unidade', async () => {
    const { rotas, fetchFalso } = montar(DA_UNIDADE, UNIDADES, { 'DELETE /api/links-da-unidade/u2': { status: 204 } });
    const u = await daUnidade();
    await userEvent.click(within(u).getByRole('button', { name: 'Editar' }));
    // a lista que o servidor devolve a seguir já vem sem o link
    rotas[GET_UNIDADE] = { status: 200, corpo: DA_UNIDADE.filter((l) => l.id !== 'u2') };
    await userEvent.click(within(u).getByRole('button', { name: 'Tirar Escalas da SB' }));
    await waitFor(() => expect(within(u).queryByText('Escalas da SB')).toBeNull());
    expect(chamadasA(fetchFalso, 'DELETE /api/links-da-unidade/u2')).toBe(1);
    expect(nomes(u)).toEqual(['Boletim do GB', 'Painel da SB']);
    // o foco passa para o "Tirar" do que ocupou o lugar
    await waitFor(() => expect(within(u).getByRole('button', { name: 'Tirar Painel da SB' })).toHaveFocus());
  });

  it('a retirada que falha devolve o link e mostra a frase', async () => {
    montar(DA_UNIDADE, UNIDADES, { 'DELETE /api/links-da-unidade/u2': { status: 403, corpo: { erro: 'Você não tem nível de acesso nesta unidade.' } } });
    const u = await daUnidade();
    await userEvent.click(within(u).getByRole('button', { name: 'Editar' }));
    await userEvent.click(within(u).getByRole('button', { name: 'Tirar Escalas da SB' }));
    expect(await within(u).findByRole('alert')).toHaveTextContent('Você não tem nível de acesso nesta unidade.');
    expect(nomes(u)).toContain('Escalas da SB');
  });
});

describe('cadastrar na unidade (6.128)', () => {
  it('"+ Link da unidade" só aparece para quem tem onde cadastrar', async () => {
    montar(DA_UNIDADE, UNIDADES);
    const u = await daUnidade();
    expect(within(u).getByRole('button', { name: 'Adicionar link da unidade' })).toHaveTextContent('Link da unidade');
  });

  it('quem cadastra e ainda não há link: o painel mostra o título, a frase e o botão', async () => {
    montar([], UNIDADES);
    const u = await daUnidade();
    expect(within(u).getByText('Nenhum link da sua unidade ou das de cima ainda.')).toBeInTheDocument();
    expect(within(u).getByRole('button', { name: 'Adicionar link da unidade' })).toBeInTheDocument();
    expect(within(u).queryByRole('button', { name: 'Editar' })).toBeNull();
  });

  it('a janela escolhe a unidade entre as do alcance e envia o JSON com ela', async () => {
    const novo: LinkDaUnidade = { id: 'u9', nome: 'Escala da SB', endereco: 'https://escala.exemplo.test/', icone: { tipo: 'galeria', galeria: 'portal' }, unidadeId: SB, unidadeSigla: '1ª SB', podeAlterar: true };
    const { rotas, fetchFalso } = montar(DA_UNIDADE, UNIDADES, { 'POST /api/links-da-unidade': { status: 201, corpo: novo } });
    const u = await daUnidade();
    await userEvent.click(within(u).getByRole('button', { name: 'Adicionar link da unidade' }));
    const janela = await screen.findByRole('dialog', { name: 'Novo link da unidade' });
    await userEvent.type(within(janela).getByLabelText('Nome'), 'Escala da SB');
    await userEvent.type(within(janela).getByLabelText('Endereço'), 'https://escala.exemplo.test/');
    await escolherNaArvore(within(janela).getByLabelText('Unidade'), '1ª SB, em 2º GB');
    rotas[GET_UNIDADE] = { status: 200, corpo: [...DA_UNIDADE, novo] };
    await userEvent.click(within(janela).getByRole('button', { name: 'Adicionar link' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(corpoEnviado(fetchFalso, 'POST /api/links-da-unidade')).toEqual({ unidadeId: SB, nome: 'Escala da SB', endereco: 'https://escala.exemplo.test/', icone: { tipo: 'galeria', galeria: 'documento' } });
    expect(await within(u).findByText('Escala da SB')).toBeInTheDocument();
  });

  it('sem escolher a unidade (há mais de uma), a janela pede a unidade e não envia', async () => {
    const { fetchFalso } = montar(DA_UNIDADE, UNIDADES);
    const u = await daUnidade();
    await userEvent.click(within(u).getByRole('button', { name: 'Adicionar link da unidade' }));
    const janela = await screen.findByRole('dialog', { name: 'Novo link da unidade' });
    await userEvent.type(within(janela).getByLabelText('Nome'), 'Escala da SB');
    await userEvent.type(within(janela).getByLabelText('Endereço'), 'https://escala.exemplo.test/');
    await userEvent.click(within(janela).getByRole('button', { name: 'Adicionar link' }));
    expect(await within(janela).findByText('Escolha a unidade.')).toBeInTheDocument();
    expect(chamadasA(fetchFalso, 'POST /api/links-da-unidade')).toBe(0);
  });

  it('com uma unidade só, ela já vem escolhida', async () => {
    const so = UNIDADES[1]!;
    const { fetchFalso } = montar(DA_UNIDADE, [{ ...so, maeId: null }], { 'POST /api/links-da-unidade': { status: 201, corpo: DA_UNIDADE[1] } });
    const u = await daUnidade();
    await userEvent.click(within(u).getByRole('button', { name: 'Adicionar link da unidade' }));
    const janela = await screen.findByRole('dialog', { name: 'Novo link da unidade' });
    expect(within(janela).getByLabelText('Unidade')).toHaveTextContent('1ª SB');
    await userEvent.type(within(janela).getByLabelText('Nome'), 'Escalas');
    await userEvent.type(within(janela).getByLabelText('Endereço'), 'https://escalas.exemplo.test/');
    await userEvent.click(within(janela).getByRole('button', { name: 'Adicionar link' }));
    await waitFor(() => expect(chamadasA(fetchFalso, 'POST /api/links-da-unidade')).toBe(1));
    expect((corpoEnviado(fetchFalso, 'POST /api/links-da-unidade') as { unidadeId: string }).unidadeId).toBe(SB);
  });

  it('a recusa da API (limite da unidade) fica na janela, com a frase', async () => {
    montar(DA_UNIDADE, [{ ...UNIDADES[1]!, maeId: null }], { 'POST /api/links-da-unidade': { status: 409, corpo: { erro: 'A 1ª SB já tem 20 links. Tire um para adicionar outro.' } } });
    const u = await daUnidade();
    await userEvent.click(within(u).getByRole('button', { name: 'Adicionar link da unidade' }));
    const janela = await screen.findByRole('dialog', { name: 'Novo link da unidade' });
    await userEvent.type(within(janela).getByLabelText('Nome'), 'Mais um');
    await userEvent.type(within(janela).getByLabelText('Endereço'), 'https://mais.exemplo.test/');
    await userEvent.click(within(janela).getByRole('button', { name: 'Adicionar link' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent('A 1ª SB já tem 20 links. Tire um para adicionar outro.');
  });
});

describe('Final (revisão): o que a conta não vê, e as setas (6.128)', () => {
  it('cadastrar numa unidade que a conta não vê avisa onde o link aparece, e não deixa a pessoa achar que se perdeu', async () => {
    // a lista que o servidor devolve a seguir não traz o link: ele é da unidade de baixo, que a conta (lotada em cima) não vê
    const naSb: LinkDaUnidade = { id: 'u8', nome: 'Da seção', endereco: 'https://secao.exemplo.test/', icone: { tipo: 'galeria', galeria: 'portal' }, unidadeId: SB, unidadeSigla: '1ª SB', podeAlterar: true };
    montar([DA_UNIDADE[0]!], UNIDADES, { 'POST /api/links-da-unidade': { status: 201, corpo: naSb } });
    const u = await daUnidade();
    await userEvent.click(within(u).getByRole('button', { name: 'Adicionar link da unidade' }));
    const janela = await screen.findByRole('dialog', { name: 'Novo link da unidade' });
    await userEvent.type(within(janela).getByLabelText('Nome'), 'Da seção');
    await userEvent.type(within(janela).getByLabelText('Endereço'), 'https://secao.exemplo.test/');
    await escolherNaArvore(within(janela).getByLabelText('Unidade'), '1ª SB, em 2º GB');
    await userEvent.click(within(janela).getByRole('button', { name: 'Adicionar link' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await within(u).findByRole('status')).toHaveTextContent('Link cadastrado na 1ª SB. Ele aparece para quem está lotado nela ou abaixo dela.');
    expect(nomes(u)).toEqual(['Boletim do GB']);
  });

  it('cadastrar numa unidade que a conta vê não avisa nada: o link já está na faixa', async () => {
    const novo: LinkDaUnidade = { id: 'u9', nome: 'Do GB', endereco: 'https://gb.exemplo.test/', icone: { tipo: 'galeria', galeria: 'portal' }, unidadeId: GB, unidadeSigla: '2º GB', podeAlterar: true };
    const { rotas } = montar([DA_UNIDADE[0]!], [UNIDADES[0]!], { 'POST /api/links-da-unidade': { status: 201, corpo: novo } });
    const u = await daUnidade();
    await userEvent.click(within(u).getByRole('button', { name: 'Adicionar link da unidade' }));
    const janela = await screen.findByRole('dialog', { name: 'Novo link da unidade' });
    await userEvent.type(within(janela).getByLabelText('Nome'), 'Do GB');
    await userEvent.type(within(janela).getByLabelText('Endereço'), 'https://gb.exemplo.test/');
    rotas[GET_UNIDADE] = { status: 200, corpo: [DA_UNIDADE[0], novo] };
    await userEvent.click(within(janela).getByRole('button', { name: 'Adicionar link' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await within(u).findByText('Do GB')).toBeInTheDocument();
    expect(within(u).queryByRole('status')).toBeNull();
  });

  it('as setas somem quando a lista da unidade esvazia (tiraram o último link)', async () => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(900);
    const so = { ...DA_UNIDADE[1]! };
    const { rotas } = montar([so], UNIDADES, { 'DELETE /api/links-da-unidade/u2': { status: 204 } });
    const u = await daUnidade();
    expect(await within(u).findByRole('button', { name: 'Mais links' })).toBeInTheDocument();
    await userEvent.click(within(u).getByRole('button', { name: 'Editar' }));
    rotas[GET_UNIDADE] = { status: 200, corpo: [] };
    await userEvent.click(within(u).getByRole('button', { name: 'Tirar Escalas da SB' }));
    expect(await within(u).findByText('Nenhum link da sua unidade ou das de cima ainda.')).toBeInTheDocument();
    expect(within(u).queryByRole('button', { name: 'Mais links' })).toBeNull();
    expect(within(u).queryByRole('button', { name: 'Links anteriores' })).toBeNull();
  });
});

describe('editar o link da unidade (6.128)', () => {
  const abrirEdicao = async (nome: string, extra: Rotas = {}) => {
    const montado = montar(DA_UNIDADE, UNIDADES, extra);
    const u = await daUnidade();
    await userEvent.click(within(u).getByRole('button', { name: 'Editar' }));
    await userEvent.click(within(u).getByRole('button', { name: `Editar ${nome}` }));
    const janela = await screen.findByRole('dialog', { name: 'Editar link da unidade' });
    return { ...montado, u, janela };
  };

  it('abre o mesmo formulário já preenchido, com a unidade travada, e salva com o PUT', async () => {
    const mudado: LinkDaUnidade = { ...DA_UNIDADE[1]!, nome: 'Escalas do mês' };
    const { rotas, fetchFalso, u, janela } = await abrirEdicao('Escalas da SB', { 'PUT /api/links-da-unidade/u2': { status: 200, corpo: mudado } });
    expect(within(janela).getByLabelText('Nome')).toHaveValue('Escalas da SB');
    expect(within(janela).getByLabelText('Endereço')).toHaveValue('https://escalas.exemplo.test/');
    expect(within(janela).getByLabelText('Unidade')).toBeDisabled();
    expect(within(janela).getByLabelText('Unidade')).toHaveTextContent('1ª SB');
    // o ícone atual (iniciais) vem marcado
    expect(within(janela).getByRole('button', { name: 'Iniciais' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.clear(within(janela).getByLabelText('Nome'));
    await userEvent.type(within(janela).getByLabelText('Nome'), 'Escalas do mês');
    rotas[GET_UNIDADE] = { status: 200, corpo: [DA_UNIDADE[0], mudado, DA_UNIDADE[2]] };
    await userEvent.click(within(janela).getByRole('button', { name: 'Salvar link' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(corpoEnviado(fetchFalso, 'PUT /api/links-da-unidade/u2')).toEqual({ nome: 'Escalas do mês', endereco: 'https://escalas.exemplo.test/', icone: { tipo: 'iniciais', cor: '#2F6FB0' } });
    expect(await within(u).findByText('Escalas do mês')).toBeInTheDocument();
  });

  it('editar um link de PNG sem trocar o PNG manda só o nome e o endereço, e a prévia mostra o PNG de agora', async () => {
    const { fetchFalso, janela } = await abrirEdicao('Painel da SB', { 'PUT /api/links-da-unidade/u3': { status: 200, corpo: DA_UNIDADE[2] } });
    expect(within(janela).getByRole('button', { name: 'Enviar imagem' })).toHaveAttribute('aria-pressed', 'true');
    expect(janela.querySelector('[data-previa] img')).toHaveAttribute('src', '/api/links-da-unidade/u3/imagem?v=abc123def456');
    expect(within(janela).getByText('Imagem atual')).toBeInTheDocument();
    await userEvent.clear(within(janela).getByLabelText('Nome'));
    await userEvent.type(within(janela).getByLabelText('Nome'), 'Painel novo');
    await userEvent.click(within(janela).getByRole('button', { name: 'Salvar link' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(corpoEnviado(fetchFalso, 'PUT /api/links-da-unidade/u3')).toEqual({ nome: 'Painel novo', endereco: 'https://painel.exemplo.test/' });
  });

  it('a recusa da API na edição fica na janela', async () => {
    const { janela } = await abrirEdicao('Escalas da SB', { 'PUT /api/links-da-unidade/u2': { status: 403, corpo: { erro: 'Você não tem nível de acesso nesta unidade.' } } });
    await userEvent.click(within(janela).getByRole('button', { name: 'Salvar link' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Você não tem nível de acesso nesta unidade.');
    expect(screen.getByRole('dialog', { name: 'Editar link da unidade' })).toBeInTheDocument();
  });
});
