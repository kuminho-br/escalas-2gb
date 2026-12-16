import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Acompanhamento, MinhaEnquete } from 'contratos';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi, trava } from './apoio';
import { ACOMPANHAMENTO, ACOMPANHAMENTO_NA_VOLTA, CAT_OP, ENQUETE_ID, ENQUETE_OFICIAL, ENQUETE_PENDENTE, pessoaFicticia } from './apoio-enquete';

// 6.122, Tarefa 8: o acompanhamento dos oficiais. Nomes fictícios.
const MINHA = '/api/enquetes/minha';
const DADOS = `/api/enquetes/${ENQUETE_ID}/acompanhamento`;
const VISTO = `POST /api/enquetes/${ENQUETE_ID}/visto`;
type Rotas = Parameters<typeof simularApi>[0];

const rotas = (dados: Acompanhamento = ACOMPANHAMENTO, minha: MinhaEnquete = ENQUETE_OFICIAL, extra: Rotas = {}): Rotas => ({
  '/api/eu': { status: 200, corpo: EU_EXEMPLO },
  [MINHA]: { status: 200, corpo: minha },
  [DADOS]: { status: 200, corpo: dados },
  [VISTO]: { status: 204 },
  ...extra,
});
const regiao = (nome: string | RegExp) => screen.findByRole('region', { name: nome });
const ranking = async (nome: string) => within(await regiao(nome)).getAllByRole('listitem');
const nomes = (itens: HTMLElement[]) => itens.map((li) => li.querySelector('.enq-nome')!.textContent);
const passar = async (ms: number) => {
  await act(() => vi.advanceTimersByTimeAsync(ms));
};
let user: ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('o acompanhamento dos oficiais', () => {
  it('mostra participação, grupos, ranking, faltam e votos', async () => {
    simularApi(rotas());
    abrir('/destaques/acompanhamento');
    const participacao = await regiao('Participação');
    expect(participacao).toHaveTextContent('3de 8 votaram38%');
    expect(participacao).toHaveTextContent('1ª SB / 2º GB2 de 6');
    expect(participacao).toHaveTextContent('Seções administrativas1 de 2');
    expect(screen.getByText('Votação aberta até 17/03, às 18h')).toBeInTheDocument();
    const op = await ranking('Destaque operacional');
    expect(nomes(op)).toEqual(['3º SGT FALCÃO', 'CB BETA']);
    expect(op[0]).toHaveTextContent('2ª SB / 2º GB');
    expect(within(await regiao('Destaque operacional')).getByText('Apuração parcial')).toBeInTheDocument();
    const faltam = await regiao(/Ainda não votaram/);
    expect(within(faltam).getByRole('heading', { name: 'Ainda não votaram 3' })).toBeInTheDocument();
    expect(nomes(within(faltam).getAllByRole('listitem'))).toEqual(['SD DELTA', 'SD ÉPSILON', 'CB ZETA']);
    const linhas = within(await regiao('Votos')).getAllByRole('row').slice(1);
    expect(linhas.map((l) => l.querySelector('.enq-nome')!.textContent)).toEqual(['SD IOTA', '3º SGT KAPA', 'SD LAMBDA']);
    expect(linhas[0]).toHaveTextContent('3º SGT FALCÃO');
    expect(linhas[0]).toHaveTextContent('12/03, 10h00');
    expect(screen.queryByText(/Desde a sua última visita/)).toBeNull();
    expect(document.documentElement.dataset.tema).toBe('escuro');
  });

  it('as barras dos grupos saem da maior participação para a menor; "Faltam" e "Votos" seguem a ordem de hoje (6.189)', async () => {
    const grupos = [{ nome: 'Grupo Dois', votaram: 2, total: 10 }, { nome: 'Grupo Cinco', votaram: 5, total: 5 }, { nome: 'Grupo Seis', votaram: 3, total: 6 }];
    simularApi(rotas({ ...ACOMPANHAMENTO, grupos }));
    abrir('/destaques/acompanhamento');
    const participacao = await regiao('Participação');
    expect(within(participacao).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Grupo Cinco5 de 5', 'Grupo Seis3 de 6', 'Grupo Dois2 de 10']);
    for (const tela of [await regiao(/Ainda não votaram/), await regiao('Votos')]) {
      const filtro = within(tela).getByRole('group', { name: 'Unidade' });
      expect(within(filtro).getAllByRole('button').map((b) => b.textContent)).toEqual(['Todas', 'Grupo Dois', 'Grupo Cinco', 'Grupo Seis']);
    }
  });

  it('grupos empatados na participação saem pelo nome, e o grupo sem ninguém conta como zero (6.189)', async () => {
    const grupos = [
      { nome: 'Zulu', votaram: 1, total: 2 }, { nome: 'Vazio', votaram: 0, total: 0 }, { nome: 'Bravo', votaram: 3, total: 6 },
      { nome: 'Alfa', votaram: 0, total: 4 }, { nome: 'Ábaco', votaram: 2, total: 4 },
    ];
    simularApi(rotas({ ...ACOMPANHAMENTO, grupos }));
    abrir('/destaques/acompanhamento');
    const participacao = await regiao('Participação');
    expect(within(participacao).getAllByRole('listitem').map((li) => li.querySelector('span')!.textContent)).toEqual(['Ábaco', 'Bravo', 'Zulu', 'Alfa', 'Vazio']);
  });

  it('as marcas da conta', async () => {
    simularApi(rotas());
    abrir('/destaques/acompanhamento');
    const itens = within(await regiao(/Ainda não votaram/)).getAllByRole('listitem');
    expect(itens[0]!.querySelector('.of-marca')).toBeNull();
    expect(itens[1]!.querySelector('.of-marca.sem')).toHaveTextContent('Sem conta');
    expect(itens[2]!.querySelector('.of-marca.nao')).toHaveTextContent('Conta não ativada');
  });

  it('Ver todos mostra além dos 10', async () => {
    const muitos = Array.from({ length: 12 }, (_, i) => ({ votado: pessoaFicticia(`m${i}`, 'SD', `NOME${String(i).padStart(2, '0')}`), votos: 20 - i }));
    simularApi(rotas({ ...ACOMPANHAMENTO, apuracao: [{ categoriaId: CAT_OP, ranking: muitos }, ACOMPANHAMENTO.apuracao[1]!] }));
    abrir('/destaques/acompanhamento');
    expect(await ranking('Destaque operacional')).toHaveLength(10);
    await user.click(screen.getByRole('button', { name: 'Ver todos' }));
    expect(await ranking('Destaque operacional')).toHaveLength(12);
    await user.click(screen.getByRole('button', { name: 'Ver só os 10 primeiros' }));
    expect(await ranking('Destaque operacional')).toHaveLength(10);
  });

  it('Copiar a lista copia o texto do grupo filtrado', async () => {
    simularApi(rotas());
    abrir('/destaques/acompanhamento');
    const faltam = await regiao(/Ainda não votaram/);
    const escrever = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: escrever }, configurable: true });
    const filtro = within(faltam).getByRole('group', { name: 'Unidade' });
    await user.click(within(filtro).getByRole('button', { name: '1ª SB / 2º GB' }));
    expect(within(filtro).getByRole('button', { name: '1ª SB / 2º GB' })).toHaveAttribute('aria-pressed', 'true');
    expect(nomes(within(faltam).getAllByRole('listitem'))).toEqual(['SD DELTA', 'SD ÉPSILON']);
    await user.click(within(faltam).getByRole('button', { name: 'Copiar a lista' }));
    expect(escrever).toHaveBeenCalledWith('Ainda não votaram nos destaques do 2º GB:\nSD DELTA (1ª SB / 2º GB)\nSD ÉPSILON (1ª SB / 2º GB), sem conta');
    expect(await within(faltam).findByText('Lista copiada: 2 nomes.')).toBeInTheDocument();
    await user.click(within(filtro).getByRole('button', { name: 'Seções administrativas' }));
    await user.click(within(faltam).getByRole('button', { name: 'Copiar a lista' }));
    expect(escrever).toHaveBeenLastCalledWith('Ainda não votaram nos destaques do 2º GB:\nCB ZETA (Seção de Pessoal), conta não ativada');
    expect(await within(faltam).findByText('Lista copiada: 1 nome.')).toBeInTheDocument();
  });

  it('sem área de transferência mostra o aviso', async () => {
    simularApi(rotas());
    abrir('/destaques/acompanhamento');
    const faltam = await regiao(/Ainda não votaram/);
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    await user.click(within(faltam).getByRole('button', { name: 'Copiar a lista' }));
    expect(await within(faltam).findByText('Não deu para copiar por aqui. Selecione os nomes na lista.')).toBeInTheDocument();
  });

  it('na volta mostra Desde a sua última visita: +2 votos e a seta de quem subiu', async () => {
    simularApi(rotas(ACOMPANHAMENTO_NA_VOLTA));
    abrir('/destaques/acompanhamento');
    await regiao('Participação');
    await passar(50);
    expect(screen.getByText(/Desde a sua última visita/)).toHaveTextContent('Desde a sua última visita: +2 votos');
    const op = await ranking('Destaque operacional');
    expect(nomes(op)).toEqual(['3º SGT FALCÃO', 'CB BETA']);
    expect(op[0]).toHaveAttribute('title', 'Subiu 1 posição');
    expect(op[1]).not.toHaveAttribute('title');
    // os votos que chegaram piscam na tabela
    const linhas = within(await regiao('Votos')).getAllByRole('row').slice(1);
    expect(linhas.map((l) => l.classList.contains('nova'))).toEqual([true, true, false]);
    await passar(6000);
    expect(screen.queryByText(/Desde a sua última visita/)).toBeNull();
  });

  it('marca o visto com a última ordem mostrada', async () => {
    const fetchFalso = simularApi(rotas());
    abrir('/destaques/acompanhamento');
    await regiao('Participação');
    await waitFor(() => expect(chamadasA(fetchFalso, VISTO)).toBe(1));
    expect(corpoEnviado(fetchFalso, VISTO)).toEqual({ ateOrdem: 3 });
    const chamada = fetchFalso.mock.calls.find(([e]) => String(e).endsWith('/visto'))!;
    expect(chamada[1]).toMatchObject({ method: 'POST', keepalive: true });
    // sem voto novo, a marca não se repete
    await passar(5100);
    expect(chamadasA(fetchFalso, VISTO)).toBe(1);
  });

  it('ao vivo: o voto novo entra sozinho, pisca e é marcado', async () => {
    const mapa = rotas();
    const fetchFalso = simularApi(mapa);
    abrir('/destaques/acompanhamento');
    await regiao('Participação');
    mapa[DADOS] = {
      status: 200,
      corpo: {
        ...ACOMPANHAMENTO,
        participacao: { votaram: 4, total: 8 },
        apuracao: [{ categoriaId: CAT_OP, ranking: [{ votado: ACOMPANHAMENTO.apuracao[0]!.ranking[1]!.votado, votos: 3 }, ACOMPANHAMENTO.apuracao[0]!.ranking[0]!] }, ACOMPANHAMENTO.apuracao[1]!],
        votos: [{ ...ACOMPANHAMENTO.votos[0]!, votante: { ...pessoaFicticia('v4', 'SD', 'MI'), grupo: '1ª SB / 2º GB' }, ordem: 4 }, ...ACOMPANHAMENTO.votos],
        ultimaOrdem: 4,
      },
    };
    await passar(30_100); // 6.213: a participação é relida a cada 30 s
    expect(await regiao('Participação')).toHaveTextContent('4de 8 votaram50%');
    const op = await ranking('Destaque operacional');
    expect(nomes(op)).toEqual(['CB BETA', '3º SGT FALCÃO']);
    expect(op[0]).toHaveAttribute('title', 'Subiu 1 posição');
    expect(op[0]!.querySelector('.v')).toHaveClass('enq-brilha');
    expect(within(await regiao('Votos')).getAllByRole('row')[1]).toHaveClass('nova');
    expect(screen.queryByText(/Desde a sua última visita/)).toBeNull();
    await waitFor(() => expect(chamadasA(fetchFalso, VISTO)).toBe(2));
    expect(corpoEnviado(fetchFalso, VISTO)).toEqual({ ateOrdem: 4 });
  });

  it('a busca nos votos ignora acento, e o filtro por unidade vale na tabela', async () => {
    simularApi(rotas());
    abrir('/destaques/acompanhamento');
    const votos = await regiao('Votos');
    const linhas = () => within(votos).getAllByRole('row').slice(1).map((l) => l.querySelector('.enq-nome')?.textContent ?? l.textContent);
    await user.type(within(votos).getByRole('searchbox', { name: 'Buscar por um nome' }), 'falcao');
    expect(linhas()).toEqual(['SD IOTA', '3º SGT KAPA']);
    await user.click(within(within(votos).getByRole('group', { name: 'Unidade' })).getByRole('button', { name: 'Seções administrativas' }));
    expect(linhas()).toEqual(['3º SGT KAPA']);
    await user.clear(within(votos).getByRole('searchbox', { name: 'Buscar por um nome' }));
    await user.type(within(votos).getByRole('searchbox', { name: 'Buscar por um nome' }), 'zzz');
    expect(linhas()).toEqual(['Nenhum voto com esse nome.']);
  });

  it('o QBMG vê a frase do 403', async () => {
    const fetchFalso = simularApi(rotas(ACOMPANHAMENTO, ENQUETE_PENDENTE, { [DADOS]: { status: 403, corpo: { erro: 'Só os oficiais acompanham a votação.' } } }));
    abrir('/destaques/acompanhamento');
    expect(await screen.findByText('Só os oficiais acompanham a votação.')).toBeInTheDocument();
    expect(chamadasA(fetchFalso, VISTO)).toBe(0);
  });

  it('a votação terminada mostra o resultado', async () => {
    simularApi(rotas(ACOMPANHAMENTO, { ...ENQUETE_OFICIAL!, enquete: { ...ENQUETE_OFICIAL!.enquete, aberta: false, encerrada: true } }));
    abrir('/destaques/acompanhamento');
    expect(await screen.findByText('A votação terminou em 17/03')).toBeInTheDocument();
    expect(within(await regiao('Destaque operacional')).getByText('Resultado')).toBeInTheDocument();
  });
});

// 6.233: o relatório da enquete em PDF, só para quem vê o acompanhamento
describe('o relatório em PDF', () => {
  const RELATORIO = `/api/enquetes/${ENQUETE_ID}/relatorio`;
  const BOTAO = { name: 'Baixar o relatório em PDF' };
  let baixados: string[];
  beforeEach(() => {
    baixados = [];
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:pdf-ficticio'), revokeObjectURL: vi.fn() }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      baixados.push(this.download);
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('o oficial baixa o arquivo pelo botão, com o mesmo nome que o servidor manda', async () => {
    const nome = 'relatorio-destaques-do-2o-gb-2027-03-12.pdf';
    const f = simularApi(rotas(ACOMPANHAMENTO, ENQUETE_OFICIAL, { [RELATORIO]: { status: 200, cabecalhos: { 'Content-Disposition': `attachment; filename="${nome}"` } } }));
    abrir('/destaques/acompanhamento');
    await user.click(await screen.findByRole('button', BOTAO));
    await waitFor(() => expect(baixados).toHaveLength(1));
    expect(baixados[0]).toBe(nome);
    expect(chamadasA(f, `GET ${RELATORIO}`)).toBe(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('enquanto o arquivo vem, o botão diz "Baixando…", fica ocupado e sem efeito (sem sair do foco); depois volta', async () => {
    const t = trava();
    simularApi(rotas(ACOMPANHAMENTO, ENQUETE_OFICIAL, { [RELATORIO]: { status: 200, espera: t.espera } }));
    abrir('/destaques/acompanhamento');
    await user.click(await screen.findByRole('button', BOTAO));
    const botao = await screen.findByRole('button', { name: 'Baixando…' });
    expect(botao).toHaveAttribute('aria-busy', 'true');
    expect(botao).toHaveAttribute('aria-disabled', 'true');
    expect(botao).not.toBeDisabled();
    await user.click(botao);
    t.soltar();
    const volta = await screen.findByRole('button', BOTAO);
    expect(volta).toHaveAttribute('aria-busy', 'false');
    expect(volta).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('o erro da API aparece na tela, e o botão volta', async () => {
    simularApi(rotas(ACOMPANHAMENTO, ENQUETE_OFICIAL, { [RELATORIO]: { status: 403, corpo: { erro: 'Vote primeiro para acompanhar a votação.' } } }));
    abrir('/destaques/acompanhamento');
    await user.click(await screen.findByRole('button', BOTAO));
    expect(await screen.findByRole('alert')).toHaveTextContent('Vote primeiro para acompanhar a votação.');
    expect(baixados).toEqual([]);
    expect(screen.getByRole('button', BOTAO)).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('quem não vê o acompanhamento (o QBMG, 403) não vê o botão, e nada é pedido', async () => {
    const f = simularApi(rotas(ACOMPANHAMENTO, ENQUETE_PENDENTE, { [DADOS]: { status: 403, corpo: { erro: 'Só os oficiais acompanham a votação.' } } }));
    abrir('/destaques/acompanhamento');
    expect(await screen.findByText('Só os oficiais acompanham a votação.')).toBeInTheDocument();
    expect(screen.queryByRole('button', BOTAO)).toBeNull();
    expect(chamadasA(f, `GET ${RELATORIO}`)).toBe(0);
  });
});
