import type { EuDaApi } from '@/api/eu';
import type { LivreNaFaixa, VisaoDoVoluntariado, VoluntariadoDoMes } from 'contratos';
import { somarMeses } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// 6.319 e 6.323: a Visão do mês do voluntariado: um calendário do mês, com a barra de cada dia cortada nos horários e a cor de cada bloco pela concentração de livres; tocar num bloco mostra quem são. Dados fictícios.
const MES = '2026-12';
// duas faixas e três dias: o dia 1 tem 3 livres das 8h às 20h (1 com o atributo PJES) e nenhum das 20h às 24h; o dia 3 não tem ninguém
const VISAO: VisaoDoVoluntariado = {
  mes: MES,
  faixas: [{ inicio: '08:00', fim: '20:00' }, { inicio: '20:00', fim: '24:00' }],
  dias: [
    { data: '2026-12-01', livres: [3, 0], livresPjes: [1, 0] },
    { data: '2026-12-02', livres: [1, 2], livresPjes: [0, 2] },
    { data: '2026-12-03', livres: [0, 0], livresPjes: [0, 0] },
  ],
};
const LIVRES: LivreNaFaixa[] = [
  { militarId: 'm1', posto: 'Sd', nomeGuerra: 'ALFA1', secao: '1ª SB', voluntarioPjes: true },
  { militarId: 'm2', posto: 'Cb', nomeGuerra: 'BRAVO2', secao: '2ª SB', voluntarioPjes: false },
];
const LISTA: VoluntariadoDoMes = { mes: MES, secoes: [], militares: [] };
const CONSULTA: EuDaApi = { ...EU_EXEMPLO, papeis: [], unidades: [], unidadesSoConsulta: [{ id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null }] };
const ROTA_VISAO = `GET /api/unidades/u-1sb/voluntariado/${MES}/visao`;
const ROTA_LIVRES = `GET /api/unidades/u-1sb/voluntariado/${MES}/visao/livres`;

function api(visao: VisaoDoVoluntariado = VISAO, livres: LivreNaFaixa[] = LIVRES, eu: EuDaApi = EU_EXEMPLO) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET /api/unidades/u-1sb/voluntariado/${MES}`]: { status: 200, corpo: LISTA },
    [ROTA_VISAO]: { status: 200, corpo: visao },
    [ROTA_LIVRES]: { status: 200, corpo: livres },
  });
}
const celula = (dia: string, faixa: string, livres: string) => screen.findByRole('button', { name: `${dia}, ${faixa}: ${livres}` });
/** Os endereços pedidos a uma rota, com a busca. */
const pedidos = (f: ReturnType<typeof simularApi>, caminho: string) =>
  f.mock.calls.map(([e]) => new URL(typeof e === 'string' ? e : e instanceof URL ? e.href : e.url, 'http://localhost')).filter((u) => u.pathname === caminho);

// celular: a largura da tela passa a ser de celular (matchMedia simulado; sem ele, a tela é de computador)
const matchMediaOriginal = window.matchMedia;
afterEach(() => {
  window.matchMedia = matchMediaOriginal;
  try {
    window.localStorage.clear();
  } catch {
    /* sem armazenamento */
  }
});
function emCelular() {
  window.matchMedia = ((consulta: string) => ({
    matches: consulta === '(max-width: 767px)', media: consulta, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

describe('a Visão do mês: a abertura', () => {
  it('o botão "Visão do mês" do Voluntariado abre a visão no mesmo mês', async () => {
    api();
    const router = abrir(`/voluntariado?mes=${MES}`);
    await userEvent.click(await screen.findByRole('link', { name: 'Visão do mês' }));
    await waitFor(() => expect(router.state.location.href).toBe(`/voluntariado/visao-do-mes?mes=${MES}`));
    expect(await screen.findByRole('heading', { level: 1, name: 'Visão do mês' })).toBeInTheDocument();
  });

  it('da visão se volta ao Voluntariado, no mesmo mês', async () => {
    api();
    const router = abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await userEvent.click(await screen.findByRole('link', { name: '‹ Voluntariado' }));
    await waitFor(() => expect(router.state.location.href).toBe(`/voluntariado?mes=${MES}`));
  });

  it('sem mês no endereço, abre no mês seguinte, como o Voluntariado; mudar o mês pede o mês novo', async () => {
    const proximo = somarMeses(mesAtual(), 1);
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [`GET /api/unidades/u-1sb/voluntariado/${proximo}/visao`]: { status: 200, corpo: { ...VISAO, mes: proximo } },
      [`GET /api/unidades/u-1sb/voluntariado/${somarMeses(proximo, 1)}/visao`]: { status: 200, corpo: { ...VISAO, mes: somarMeses(proximo, 1) } },
    });
    const router = abrir('/voluntariado/visao-do-mes');
    await celula('01/12', '8h às 20h', '3 livres');
    expect(chamadasA(f, `GET /api/unidades/u-1sb/voluntariado/${proximo}/visao`)).toBe(1);
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ mes: somarMeses(proximo, 1) }));
    await waitFor(() => expect(chamadasA(f, `GET /api/unidades/u-1sb/voluntariado/${somarMeses(proximo, 1)}/visao`)).toBe(1));
  });
});

describe('a Visão do mês: o mês da tela', () => {
  it('o campo do mês tem rótulo para o leitor de tela', async () => {
    api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    expect(await screen.findByLabelText('Mês')).toHaveValue(MES);
  });

  it('o Voltar do navegador para outro mês não deixa a lista da célula do mês antigo', async () => {
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [ROTA_VISAO]: { status: 200, corpo: VISAO },
      '/api/unidades/u-1sb/voluntariado/2026-11/visao': { status: 200, corpo: { ...VISAO, mes: '2026-11', dias: VISAO.dias.map((d) => ({ ...d, data: d.data.replace('2026-12', '2026-11') })) } },
      [ROTA_LIVRES]: { status: 200, corpo: LIVRES },
    });
    const router = abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await userEvent.click(await celula('01/12', '8h às 20h', '3 livres'));
    expect(await screen.findByText('Livres em 01/12, 8h às 20h')).toBeInTheDocument();
    // o endereço volta a novembro por outro caminho que o campo do mês (o botão Voltar do navegador)
    await router.navigate({ to: '/voluntariado/visao-do-mes', search: { mes: '2026-11' } });
    await celula('01/11', '8h às 20h', '3 livres');
    expect(chamadasA(f, 'GET /api/unidades/u-1sb/voluntariado/2026-11/visao')).toBe(1);
    expect(screen.queryByText('Livres em 01/12, 8h às 20h')).toBeNull();
    expect(screen.queryByRole('link', { name: /ALFA1/ })).toBeNull();
    expect(await screen.findByText('Toque num horário para ver quem está livre.')).toBeInTheDocument();
  });
});

/** Uma visão com três blocos por dia, para as faixas dos tons: o maior número é 9 (terços 1–3, 4–6 e 7–9). */
const VISAO9: VisaoDoVoluntariado = {
  mes: MES,
  faixas: [{ inicio: '00:00', fim: '08:00' }, { inicio: '08:00', fim: '20:00' }, { inicio: '20:00', fim: '24:00' }],
  dias: [
    { data: '2026-12-01', livres: [9, 5, 2], livresPjes: [3, 1, 0] },
    { data: '2026-12-02', livres: [0, 7, 4], livresPjes: [0, 2, 1] },
    { data: '2026-12-03', livres: [1, 0, 6], livresPjes: [0, 0, 2] },
  ],
};
const grade = () => screen.findByRole('group', { name: 'Calendário da visão do mês' });
const legenda = () => screen.getByRole('list', { name: 'Cores por número de livres' });
const textosDaLegenda = () => within(legenda()).getAllByRole('listitem').map((li) => li.textContent);

describe('a Visão do mês: o calendário', () => {
  it('sete colunas, os dias no lugar da semana (com os brancos antes do dia 1) e a barra de cada dia com um bloco por faixa', async () => {
    api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    const g = await grade();
    expect(g).toHaveAttribute('data-disposicao', 'calendario');
    expect(g).toHaveClass('grid-cols-7');
    expect([...g.children].slice(0, 7).map((c) => c.textContent)).toEqual(['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']);
    // 01/12/2026 é terça: dois brancos (domingo e segunda) antes do dia 1
    expect(g.querySelectorAll('[data-branco]')).toHaveLength(2);
    const dias = [...g.querySelectorAll('[data-dia-da-visao]')] as HTMLElement[];
    expect(dias.map((d) => d.getAttribute('data-dia-da-visao'))).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(dias.map((d) => d.querySelector('[data-numero-do-dia]')!.textContent)).toEqual(['1', '2', '3']);
    for (const d of dias) expect(within(d).getAllByRole('button')).toHaveLength(2);
    // a tabela saiu: a visão é só o calendário
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('Livres: marcaram o horário inteiro e não estão escalados (nem em rascunho) nem afastados.')).toBeInTheDocument();
    expect(screen.getByText('Toque num horário para ver quem está livre.')).toBeInTheDocument();
  });

  it('o fim de semana tem o fundo levemente cinza', async () => {
    api({ ...VISAO, dias: [{ data: '2026-12-04', livres: [1, 1], livresPjes: [0, 0] }, { data: '2026-12-05', livres: [1, 1], livresPjes: [0, 0] }] });
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await celula('05/12', '8h às 20h', '1 livre');
    expect(document.querySelector('[data-dia-da-visao="2026-12-04"]')).not.toHaveClass('bg-realce/[0.03]');
    expect(document.querySelector('[data-dia-da-visao="2026-12-05"]')).toHaveClass('bg-realce/[0.03]');
  });

  it('o bloco tem o nome e a dica com o dia, o horário e o número (singular em 1), e a largura pela duração', async () => {
    api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    const dia = await celula('01/12', '8h às 20h', '3 livres');
    expect(dia).toHaveAttribute('title', '01/12, 8h às 20h: 3 livres');
    expect(dia).toHaveTextContent('3');
    const noite = screen.getByRole('button', { name: '01/12, 20h às 24h: 0 livres' });
    // 8h às 20h são 720 minutos e 20h às 24h, 240: o bloco cresce na proporção
    expect(Number.parseFloat(dia.style.flex)).toBe(720);
    expect(Number.parseFloat(noite.style.flex)).toBe(240);
    expect(await celula('02/12', '8h às 20h', '1 livre')).toHaveTextContent('1');
  });

  it('o tom segue o número, em terços do maior do mês; o 0 fica no alerta; a legenda mostra as faixas do mês e o 0', async () => {
    api(VISAO9);
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    const tom = async (dia: string, faixa: string, n: string) => (await celula(dia, faixa, n)).getAttribute('data-tom');
    // o maior do mês é 9: 1–3, 4–6 e 7–9
    expect(await tom('01/12', '0h às 8h', '9 livres')).toBe('3');
    expect(await tom('02/12', '8h às 20h', '7 livres')).toBe('3');
    expect(await tom('01/12', '8h às 20h', '5 livres')).toBe('2');
    expect(await tom('02/12', '20h às 24h', '4 livres')).toBe('2');
    expect(await tom('03/12', '20h às 24h', '6 livres')).toBe('2');
    expect(await tom('01/12', '20h às 24h', '2 livres')).toBe('1');
    expect(await tom('03/12', '0h às 8h', '1 livre')).toBe('1');
    const zero = screen.getByRole('button', { name: '02/12, 0h às 8h: 0 livres' });
    expect(zero).toHaveAttribute('data-tom', '0');
    expect(zero).toHaveAttribute('data-zero');
    expect(screen.getByRole('button', { name: '01/12, 8h às 20h: 5 livres' })).not.toHaveAttribute('data-zero');
    expect(textosDaLegenda()).toEqual(['1–3', '4–6', '7–9', '0']);
    expect(within(legenda()).getAllByRole('listitem').map((li) => li.getAttribute('data-tom'))).toEqual(['1', '2', '3', '0']);
  });

  it('a chave "Só voluntários PJES" refaz os tons, os números e a legenda', async () => {
    api(VISAO9);
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    const chave = await screen.findByRole('checkbox', { name: 'Só voluntários PJES' });
    expect(chave).not.toBeChecked();
    expect((await celula('01/12', '0h às 8h', '9 livres')).getAttribute('data-tom')).toBe('3');
    await userEvent.click(chave);
    // com a chave, o maior é 3 (01/12, 0h às 8h): 1, 2 e 3, um por tom; o 0 de antes segue 0, e o que passou a ser 0 ganha o alerta
    expect(textosDaLegenda()).toEqual(['1', '2', '3', '0']);
    const tres = await celula('01/12', '0h às 8h', '3 livres');
    expect(tres).toHaveAttribute('data-tom', '3');
    expect(screen.getByRole('button', { name: '01/12, 8h às 20h: 1 livre' })).toHaveAttribute('data-tom', '1');
    expect(screen.getByRole('button', { name: '02/12, 8h às 20h: 2 livres' })).toHaveAttribute('data-tom', '2');
    const passouAZero = screen.getByRole('button', { name: '01/12, 20h às 24h: 0 livres' });
    expect(passouAZero).toHaveAttribute('data-zero');
    expect(passouAZero).toHaveAttribute('data-tom', '0');
  });

  it('o mês sem ninguém livre: a legenda só tem o 0, sem divisão por zero, e todo bloco está no alerta', async () => {
    api({ ...VISAO, dias: VISAO.dias.map((d) => ({ ...d, livres: [0, 0], livresPjes: [0, 0] })) });
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await celula('01/12', '8h às 20h', '0 livres');
    expect(textosDaLegenda()).toEqual(['0']);
    for (const b of within(await grade()).getAllByRole('button')) expect(b).toHaveAttribute('data-zero');
    expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
  });

  it('o limite do número dentro do bloco segue os algarismos dele: o 0 e os números de 1 algarismo aparecem em blocos mais estreitos que os de 2', async () => {
    api({ mes: MES, faixas: VISAO9.faixas, dias: [{ data: '2026-12-01', livres: [0, 12, 5], livresPjes: [0, 0, 0] }] });
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    // o 0 (alerta) é o que se procura: precisa de largura para um algarismo só, como todo número de 1 a 9
    const zero = await celula('01/12', '0h às 8h', '0 livres');
    expect(within(zero).getByText('0')).toHaveClass('@max-[0.625rem]:hidden');
    expect(within(await celula('01/12', '20h às 24h', '5 livres')).getByText('5')).toHaveClass('@max-[0.625rem]:hidden');
    // dois algarismos pedem o dobro
    const dezena = within(await celula('01/12', '8h às 20h', '12 livres')).getByText('12');
    expect(dezena).toHaveClass('@max-[1rem]:hidden');
    expect(dezena).not.toHaveClass('@max-[0.625rem]:hidden');
  });

  it('os blocos da barra se separam por um vão e um fio: a divisória não pode sumir entre dois blocos do mesmo tom (a barra viraria um bloco só)', async () => {
    api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    const bloco = await celula('01/12', '8h às 20h', '3 livres');
    expect(bloco.parentElement).toHaveClass('flex', 'gap-0.5');
    // cada bloco leva o próprio fio, de uma cor que se vê sobre todos os tons (e não a linha clara de antes, que some no tom 1)
    expect(bloco).toHaveClass('border', 'border-tinta/25');
    expect(bloco).not.toHaveClass('border-linha');
    expect(bloco.parentElement).not.toHaveClass('border');
  });

  it('o contorno do foco do teclado sobe acima dos blocos vizinhos: o bloco seguinte não o encobre à direita', async () => {
    api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    const bloco = await celula('01/12', '8h às 20h', '3 livres');
    expect(bloco).toHaveClass('relative', 'focus-visible:z-10');
    // todo bloco da barra tem a classe, não só o primeiro
    for (const b of within(bloco.parentElement as HTMLElement).getAllByRole('button')) expect(b).toHaveClass('focus-visible:z-10');
  });

  it('o bloco estreito (1 hora de um dia de 24): sem o número dentro quando não cabe, mas com a dica, o nome e o toque que abre a lista', async () => {
    const f = api({ mes: MES, faixas: [{ inicio: '00:00', fim: '07:00' }, { inicio: '07:00', fim: '08:00' }, { inicio: '08:00', fim: '24:00' }], dias: [{ data: '2026-12-01', livres: [2, 1, 4], livresPjes: [0, 0, 0] }] });
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    const estreito = await celula('01/12', '7h às 8h', '1 livre');
    expect(estreito).toHaveAttribute('title', '01/12, 7h às 8h: 1 livre');
    expect(Number.parseFloat(estreito.style.flex)).toBe(60);
    // o número só aparece quando o bloco tem largura para dois algarismos (consulta de contêiner: o próprio bloco é o contêiner)
    expect(estreito).toHaveClass('@container');
    expect(within(estreito).getByText('1')).toHaveClass('@max-[0.625rem]:hidden');
    await userEvent.click(estreito);
    expect(await screen.findByText('Livres em 01/12, 7h às 8h')).toBeInTheDocument();
    const [pedido] = pedidos(f, `/api/unidades/u-1sb/voluntariado/${MES}/visao/livres`);
    expect(Object.fromEntries(pedido!.searchParams)).toEqual({ data: '2026-12-01', inicio: '07:00', fim: '08:00' });
  });

  it('sem ninguém no mês, o aviso da lista vazia', async () => {
    api({ mes: MES, faixas: [], dias: [] });
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    expect(await screen.findByText('Nenhum militar neste mês')).toBeInTheDocument();
    expect(screen.getByText('Ninguém está lotado nesta seção no mês escolhido.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('o erro da leitura aparece como alerta', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA_VISAO]: { status: 500, corpo: { erro: 'Não foi possível ler a visão.' } } });
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível ler a visão.');
  });
});

describe('a Visão do mês: quem está livre', () => {
  it('tocar no número abre ao lado a lista dos livres, lida na hora, com a faixa pedida', async () => {
    const f = api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    expect(chamadasA(f, ROTA_LIVRES)).toBe(0);
    const botao = await celula('01/12', '8h às 20h', '3 livres');
    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByText('Livres em 01/12, 8h às 20h')).toBeInTheDocument();
    const alfa = (await screen.findByText('ALFA1')).closest('li')!;
    expect(alfa).toHaveTextContent('Sd');
    expect(alfa).toHaveTextContent('1ª SB');
    expect(within(alfa).getByText('PJES')).toBeInTheDocument();
    const bravo = screen.getByText('BRAVO2').closest('li')!;
    expect(bravo).toHaveTextContent('Cb');
    expect(bravo).toHaveTextContent('2ª SB');
    expect(within(bravo).queryByText('PJES')).toBeNull();
    expect(screen.queryByText('Toque num horário para ver quem está livre.')).toBeNull();
    const [pedido] = pedidos(f, `/api/unidades/u-1sb/voluntariado/${MES}/visao/livres`);
    expect(Object.fromEntries(pedido!.searchParams)).toEqual({ data: '2026-12-01', inicio: '08:00', fim: '20:00' });
    // a lista traz só os PJES com a chave ligada (a mesma leitura, filtrada no site)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Só voluntários PJES' }));
    await waitFor(() => expect(screen.queryByText('BRAVO2')).toBeNull());
    expect(screen.getByText('ALFA1')).toBeInTheDocument();
    expect(chamadasA(f, ROTA_LIVRES)).toBe(1);
  });

  it('a lista fica à vista: parada ao lado quando há duas colunas e levada à tela quando só há uma', async () => {
    const rolar = vi.fn();
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = rolar;
    try {
      api();
      abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
      await userEvent.click(await celula('01/12', '8h às 20h', '3 livres'));
      const lista = await screen.findByRole('region', { name: 'Quem está livre' });
      // duas colunas (a partir de 1024 px): o painel acompanha a rolagem da tabela, com rolagem própria se passar da tela
      expect(lista).toHaveClass('lg:sticky', 'lg:top-[calc(var(--faixa)+4.5rem)]', 'lg:overflow-y-auto');
      // uma coluna (de 768 a 1023 px): a lista fica embaixo da tabela, e a tela a leva para a vista ao tocar
      await waitFor(() => expect(rolar).toHaveBeenCalledWith({ block: 'nearest' }));
      expect(rolar.mock.contexts.at(-1)).toBe(lista);
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });

  it('a lista vazia diz que ninguém está livre', async () => {
    api(VISAO, []);
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await userEvent.click(await celula('03/12', '8h às 20h', '0 livres'));
    expect(await screen.findByText('Ninguém livre neste horário.')).toBeInTheDocument();
  });

  it('com a chave ligada, a lista só de quem não é PJES também fica vazia', async () => {
    api(VISAO, [LIVRES[1]!]);
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Só voluntários PJES' }));
    await userEvent.click(await celula('02/12', '20h às 24h', '2 livres'));
    expect(await screen.findByText('Ninguém livre neste horário.')).toBeInTheDocument();
  });

  it('tocar num nome volta ao Voluntariado com o militar aberto', async () => {
    api();
    const router = abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await userEvent.click(await celula('01/12', '8h às 20h', '3 livres'));
    await userEvent.click(await screen.findByRole('link', { name: /ALFA1/ }));
    await waitFor(() => expect(router.state.location.href).toBe(`/voluntariado?mes=${MES}&militar=m1`));
  });
});

describe('a Visão do mês: unidade só de consulta e celular', () => {
  it('a unidade só de consulta abre a visão', async () => {
    api(VISAO, LIVRES, CONSULTA);
    const router = abrir(`/voluntariado?mes=${MES}`);
    await userEvent.click(await screen.findByRole('link', { name: 'Visão do mês' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/voluntariado/visao-do-mes'));
    await celula('01/12', '8h às 20h', '3 livres');
    expect(router.state.location.pathname).toBe('/voluntariado/visao-do-mes');
  });

  it('no celular, os dias ficam um embaixo do outro, cada um com a sua barra, sob a régua dos cortes parada no topo; a lista abre no lugar', async () => {
    emCelular();
    api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    const botao = await celula('01/12', '8h às 20h', '3 livres');
    expect(screen.queryByRole('table')).toBeNull();
    expect(await grade()).toHaveAttribute('data-disposicao', 'linhas');
    const dias = [...document.querySelectorAll('[data-dia-da-visao]')];
    expect(dias.map((d) => d.getAttribute('data-dia-da-visao'))).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    // o dia leva o dia da semana junto do número, e a barra tem um bloco por faixa
    expect(dias[0]!.querySelector('[data-numero-do-dia]')).toHaveTextContent('1ter');
    expect(within(dias[0] as HTMLElement).getAllByRole('button')).toHaveLength(2);
    // a régua com os horários dos cortes (as pontas do dia: 00h à direita) fica parada abaixo do topo fixo
    const regua = document.querySelector('[data-regua-dos-cortes]') as HTMLElement;
    expect([...regua.querySelectorAll('span')].map((x) => x.textContent)).toEqual(['08h', '20h', '00h']);
    expect(regua.closest('.sticky')).toHaveClass('top-[calc(var(--faixa)+3.5rem)]');
    await userEvent.click(botao);
    expect(await screen.findByText('Livres em 01/12, 8h às 20h')).toBeInTheDocument();
    expect(document.querySelector('[data-dia-da-visao]')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '‹ Visão do mês' }));
    await waitFor(() => expect(document.querySelectorAll('[data-dia-da-visao]')).toHaveLength(3));
    expect(screen.queryByText('Livres em 01/12, 8h às 20h')).toBeNull();
  });

  it('no celular, os cortes que se encostam (7h e 8h, a 1/24 do dia) ficam cada um com o seu rótulo, o segundo numa segunda linha da régua', async () => {
    emCelular();
    api({ mes: MES, faixas: [{ inicio: '00:00', fim: '07:00' }, { inicio: '07:00', fim: '08:00' }, { inicio: '08:00', fim: '24:00' }], dias: [{ data: '2026-12-01', livres: [2, 1, 4], livresPjes: [0, 0, 0] }] });
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await celula('01/12', '7h às 8h', '1 livre');
    const regua = document.querySelector('[data-regua-dos-cortes]') as HTMLElement;
    const rotulos = [...regua.querySelectorAll('span')];
    expect(rotulos.map((x) => x.textContent)).toEqual(['00h', '07h', '08h', '00h']);
    expect(rotulos.map((x) => x.getAttribute('data-linha-da-regua'))).toEqual(['1', '1', '2', '1']);
    // só uma linha quando nada se encosta
    expect(regua).toHaveClass('h-8');
  });

  it('no celular, sem cortes que se encostem, a régua tem uma linha só', async () => {
    emCelular();
    api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await celula('01/12', '8h às 20h', '3 livres');
    const regua = document.querySelector('[data-regua-dos-cortes]') as HTMLElement;
    expect(regua).toHaveClass('h-4');
    expect([...regua.querySelectorAll('span')].every((x) => x.getAttribute('data-linha-da-regua') === '1')).toBe(true);
  });

  it('no computador não há régua: o horário de cada bloco está na dica e no nome', async () => {
    api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await celula('01/12', '8h às 20h', '3 livres');
    expect(document.querySelector('[data-regua-dos-cortes]')).toBeNull();
  });
});
