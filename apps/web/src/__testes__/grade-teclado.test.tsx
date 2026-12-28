import type { BlocoDaGrade, GradeDoMes, GrupoDaGrade, LinhaDaGrade, PainelDoDia } from 'contratos';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { maximosDaGrade, TabelaDaGrade } from '@/componentes/grade/TabelaDaGrade';
import type { LoteNaTabela } from '@/componentes/grade/lote/lote';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.314 (itens 72 e 98): a Grade pelas setas, como uma planilha (padrão "grid" da WAI-ARIA, com `tabindex` móvel). Dezembro de 2026 (dia 1 = terça), hoje = dia 10. Dados fictícios.
fixarHoje('2026-12-10');

const dia = (mes: string, n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const diasDe = (mes: string) => Array.from({ length: 31 }, (_, i) => ({ data: dia(mes, i + 1), diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const JES = { id: 's-jes', nome: 'JES', cor: '#6E56A8', tipo: 'pjes' as const };
const bloco = (id: string, servico: typeof PRONTO | typeof JES, letra: string): BlocoDaGrade => ({ alocacaoId: id, servico, letra, inicio: '08:00', fim: '20:00' });
const linha = (nomeGuerra: string, extra: Partial<LinhaDaGrade> = {}): LinhaDaGrade => ({
  militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula: '100001-1', jornada: 'pronto', dias: {}, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB',
  pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0, ...extra,
});
const gradeDe = (mes: string, grupos?: GrupoDaGrade[]): GradeDoMes => ({
  mes,
  dias: diasDe(mes),
  grupos: grupos ?? [
    {
      chave: 'eq-alfa', nome: 'Alfa', linhas: [
        linha('CABO', { dias: { [dia(mes, 2)]: [bloco('a1', PRONTO, 'A')], [dia(mes, 10)]: [bloco('a2', PRONTO, 'B'), bloco('a3', JES, 'A')] }, afastamentos: [{ tipo: 'Férias', inicio: dia(mes, 12), fim: dia(mes, 14), inicioReal: dia(mes, 12), fimReal: dia(mes, 14) }] }),
        linha('SD1'),
      ],
    },
    { chave: 'eq-bravo', nome: 'Bravo', linhas: [linha('BRAVO')] },
  ],
});
const PAINEL: PainelDoDia = {
  semLancar: null, militar: { militarId: 'm-CABO', posto: 'SD', nomeGuerra: 'CABO', matricula: '100001-1', equipe: 'Alfa', jornada: 'pronto', cnh: [], voluntarioPjes: false },
  data: dia('2026-12', 10), afastamento: null, disponibilidade: [], servicos: [], choques: [], opcoes: [],
};

function api() {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/grade/2026-12': { status: 200, corpo: gradeDe('2026-12') },
    'GET /api/unidades/u-1sb/grade/2027-01': { status: 200, corpo: gradeDe('2027-01') },
    [`GET /api/unidades/u-1sb/grade/2026-12/militares/m-CABO/dias/${dia('2026-12', 10)}`]: { status: 200, corpo: PAINEL },
  });
}
const grade = () => screen.findByRole('grid', { name: 'Grade geral de dezembro de 2026' });
const celulas = () => [...document.querySelectorAll<HTMLElement>('[data-gcelula]')];
const ativa = () => document.querySelector<HTMLElement>('[data-gcelula][tabindex="0"]');
const foco = () => document.activeElement as HTMLElement;
const celula = (nome: string, n: number, mes = '2026-12') => document.querySelector<HTMLElement>(`tr[data-militar="m-${nome}"] [data-data="${dia(mes, n)}"]`)!;
const doMilitar = (nome: string) => document.querySelector<HTMLElement>(`tr[data-militar="m-${nome}"] [data-abrir-ficha]`)!;
const doDia = (n: number) => screen.getByRole('button', { name: `Marcar o dia ${n}` });
const teclas = (t: string) => userEvent.keyboard(t);

// o jsdom não rola: a Grade rola até o dia de hoje ao abrir e a tecla rola até a célula (a folga das partes presas é do CSS)
const rolagemOriginal = Element.prototype.scrollIntoView;
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  Element.prototype.scrollIntoView = rolagemOriginal;
  cleanup();
  localStorage.clear();
});

describe('a Grade é uma parada só do Tab', () => {
  it('umaParadaSoDoTab: uma célula com tabindex 0 e todas as outras com -1; o Tab passa uma vez só pela Grade', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await grade();
    const todas = celulas();
    expect(todas.length).toBe(130);  // o cabeçalho (32), as duas faixas (2) e três militares (3 x 32)
    expect(todas.filter((c) => c.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(todas.every((c) => c.getAttribute('tabindex') !== null)).toBe(true);
    // andando de Tab em Tab pela página inteira, só uma parada cai dentro da Grade
    const dentro = new Set<HTMLElement>();
    for (let i = 0; i < 80; i++) {
      await userEvent.tab();
      if (foco().closest('[data-rolagem="grade"]')) dentro.add(foco());
    }
    expect([...dentro]).toHaveLength(1);
  });

  it('a Grade é role="grid", com o número de linhas e de colunas e um nome curto', async () => {
    api();
    abrir('/grade?mes=2026-12');
    const g = await grade();
    // o cabeçalho, as duas faixas de equipe e os três militares; o militar, os 31 dias, PJES e Diárias
    expect(g).toHaveAttribute('aria-rowcount', '6');
    expect(g).toHaveAttribute('aria-colcount', '34');
    expect(g.getAttribute('aria-label')).toBe('Grade geral de dezembro de 2026');
  });

  it('entraNoDiaDeHoje: na primeira vez a parada é o dia de hoje do primeiro militar; se hoje não está no mês, o dia 1', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await grade();
    expect(ativa()).toBe(celula('CABO', 10));
    cleanup();
    abrir('/grade?mes=2027-01');
    await screen.findByRole('grid', { name: 'Grade geral de janeiro de 2027' });
    expect(ativa()).toBe(celula('CABO', 1, '2027-01'));
  });

  it('voltaAUltimaVisitada: a parada é a última célula em que a pessoa esteve', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await grade();
    celula('CABO', 10).focus();
    await teclas('{ArrowDown}{ArrowRight}{ArrowRight}');
    expect(foco()).toBe(celula('SD1', 12));
    act(() => foco().blur());
    expect(ativa()).toBe(celula('SD1', 12));
    expect(celulas().filter((c) => c.getAttribute('tabindex') === '0')).toHaveLength(1);
  });
});

describe('as setas andam pelas células', () => {
  it('setasAndam: ← → ↑ ↓ andam uma célula, e chegam à linha dos dias, à faixa da equipe e à coluna dos militares', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await grade();
    celula('CABO', 10).focus();
    await teclas('{ArrowRight}');
    expect(foco()).toBe(celula('CABO', 11));
    await teclas('{ArrowLeft}');
    expect(foco()).toBe(celula('CABO', 10));
    await teclas('{ArrowDown}');
    expect(foco()).toBe(celula('SD1', 10));
    await teclas('{ArrowUp}{ArrowUp}');
    // acima do CABO está a faixa da equipe; depois dela, a linha dos dias, no mesmo dia
    expect(foco()).toBe(screen.getByRole('button', { name: 'Recolher Alfa' }));
    await teclas('{ArrowUp}');
    expect(foco()).toBe(doDia(10));
    // a coluna dos militares: à esquerda do dia 1; e dali não passa
    celula('CABO', 1).focus();
    await teclas('{ArrowLeft}');
    expect(foco()).toBe(doMilitar('CABO'));
    await teclas('{ArrowLeft}');
    expect(foco()).toBe(doMilitar('CABO'));
    await teclas('{ArrowRight}');
    expect(foco()).toBe(celula('CABO', 1));
    // a última linha e a última coluna também seguram
    celula('BRAVO', 31).focus();
    await teclas('{ArrowDown}{ArrowRight}');
    expect(foco()).toBe(celula('BRAVO', 31));
  });

  it('as setas não rolam a tabela sozinhas: a tecla tratada não segue para o navegador', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await grade();
    const celulaAtual = celula('CABO', 10);
    celulaAtual.focus();
    const seta = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    celulaAtual.dispatchEvent(seta);
    expect(seta.defaultPrevented).toBe(true);
  });

  it('homeEndCtrl: Home e End vão ao primeiro e ao último dia da linha; Ctrl+Home e Ctrl+End, à primeira e à última célula', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await grade();
    celula('CABO', 10).focus();
    await teclas('{Home}');
    expect(foco()).toBe(celula('CABO', 1));
    await teclas('{End}');
    expect(foco()).toBe(celula('CABO', 31));
    await teclas('{Control>}{Home}{/Control}');
    expect(foco()).toBe(screen.getByRole('columnheader', { name: 'Militar' }));
    await teclas('{Control>}{End}{/Control}');
    expect(foco()).toBe(celula('BRAVO', 31));
  });

  it('pgUpPgDn: PgDn e PgUp andam as linhas que cabem à vista', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await grade();
    // a caixa mostra duas linhas de 44 px
    Object.defineProperty(document.querySelector('[data-rolagem="grade"]')!, 'clientHeight', { configurable: true, value: 88 });
    celula('CABO', 10).focus();
    await teclas('{PageDown}');
    // duas linhas abaixo do CABO: a faixa da equipe Bravo
    expect(foco()).toBe(screen.getByRole('button', { name: 'Recolher Bravo' }));
    await teclas('{PageDown}');
    expect(foco()).toBe(celula('BRAVO', 10));
    await teclas('{PageUp}');
    expect(foco()).toBe(celula('SD1', 10));
    await teclas('{PageUp}');
    expect(foco()).toBe(screen.getByRole('button', { name: 'Recolher Alfa' }));
  });
});

describe('Enter, Espaço e Esc', () => {
  it('enterAbreOPainel: Enter na célula abre o painel do dia (e Espaço também); com ele aberto, a Grade não reage às setas', async () => {
    api();
    const router = abrir('/grade?mes=2026-12');
    await grade();
    celula('CABO', 10).focus();
    await teclas('{Enter}');
    await screen.findByRole('complementary', { name: 'Dia de SD CABO' });
    expect(router.state.location.search).toMatchObject({ militar: 'm-CABO', dia: dia('2026-12', 10) });
    // a tecla na célula não anda por ela enquanto o painel está aberto
    const seta = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
    celula('CABO', 10).dispatchEvent(seta);
    expect(seta.defaultPrevented).toBe(false);
    expect(ativa()).toBe(celula('CABO', 10));
  });

  it('enterMarcaODia: Enter (ou Espaço) no dia marca o dia e abre o resumo', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await grade();
    doDia(3).focus();
    await teclas('{Enter}');
    expect(doDia(3)).toHaveAttribute('aria-pressed', 'true');
    await screen.findByRole('dialog', { name: 'Quinta-feira, 3 de dezembro' });
    await teclas('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(doDia(3)).toHaveAttribute('aria-pressed', 'false');
    doDia(4).focus();
    await teclas(' ');
    expect(doDia(4)).toHaveAttribute('aria-pressed', 'true');
  });

  it('enterAbreAFicha: Enter no militar abre a ficha; Esc fecha e o foco volta ao militar', async () => {
    api();
    const router = abrir('/grade?mes=2026-12');
    await grade();
    doMilitar('CABO').focus();
    await teclas('{Enter}');
    await waitFor(() => expect(router.state.location.search).toMatchObject({ ficha: 'm-CABO' }));
    await screen.findByRole('dialog');
    await teclas('{Escape}');
    await waitFor(() => expect(doMilitar('CABO')).toHaveFocus());
    expect(ativa()).toBe(doMilitar('CABO'));
  });

  it('escVoltaACelula: Esc fecha o painel do dia e o foco volta à célula de onde ele saiu', async () => {
    api();
    const router = abrir('/grade?mes=2026-12');
    await grade();
    celula('CABO', 10).focus();
    await teclas('{Enter}');
    const painel = await screen.findByRole('complementary', { name: 'Dia de SD CABO' });
    await waitFor(() => expect(painel).toHaveFocus());
    await teclas('{Escape}');
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('militar'));
    await waitFor(() => expect(celula('CABO', 10)).toHaveFocus());
    expect(ativa()).toBe(celula('CABO', 10));
  });

  it('resumoDoDiaGuardaAsSetas: com o resumo do dia aberto, ← e → continuam trocando de dia, e a Grade fica onde está', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await grade();
    await userEvent.click(doDia(3));
    await screen.findByRole('dialog', { name: 'Quinta-feira, 3 de dezembro' });
    // o resumo abre com o foco nele; com o foco de volta no dia da Grade, a seta é do resumo, e não da Grade
    doDia(3).focus();
    await teclas('{ArrowRight}');
    await screen.findByRole('dialog', { name: 'Sexta-feira, 4 de dezembro' });
    expect(foco()).toBe(doDia(3));
    expect(ativa()).toBe(doDia(3));
  });
});

describe('o mês na rota', () => {
  it('trocar de mês na tela leva a parada para o mesmo militar (no dia 1 ou no de hoje), mesmo que a tabela suma enquanto o mês novo carrega', async () => {
    const f = api();
    const padrao = f.getMockImplementation()!;
    let soltarJaneiro!: () => void;
    const janeiro = new Promise<void>((r) => (soltarJaneiro = r));
    f.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      if (url.endsWith('/grade/2027-01')) await janeiro;
      return padrao(entrada, init);
    });
    abrir('/grade?mes=2026-12');
    await grade();
    celula('SD1', 20).focus();
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    soltarJaneiro();
    await screen.findByRole('grid', { name: 'Grade geral de janeiro de 2027' });
    expect(ativa()).toBe(celula('SD1', 1, '2027-01'));
  });
});

describe('o que a Grade diz e o que ela faz quando a tela muda', () => {
  const montar = (g: GradeDoMes, extra: Partial<Parameters<typeof TabelaDaGrade>[0]> = {}) => (
    <TabelaDaGrade grade={g} grupos={g.grupos} maximos={maximosDaGrade(g.grupos)} escolhida={null} aoEscolher={() => undefined} aoAbrirFicha={() => undefined} recolhidas={new Set()} aoAlternar={() => undefined} {...extra} />
  );

  it('loteLeAcesaApagada: no lote a célula diz "acesa" ou "apagada" (item 98), e o Enter marca como o clique', async () => {
    const aoClicar = vi.fn();
    const lote: LoteNaTabela = {
      estado: (_l, data) => (data === dia('2026-12', 10) ? { tipo: 'alvo', motivo: null, ocupada: false, acesos: new Set(['a2']) } : { tipo: 'apagada', motivo: null, ocupada: false, acesos: new Set() }),
      aoClicar,
      aoClicarNoBloco: () => undefined,
    };
    render(montar(gradeDe('2026-12'), { lote }));
    expect(celula('CABO', 10).getAttribute('aria-label')).toContain(', acesa');
    expect(celula('CABO', 11).getAttribute('aria-label')).toContain(', apagada');
    celula('CABO', 10).focus();
    await teclas('{Enter}');
    expect(aoClicar).toHaveBeenCalledTimes(1);
    expect(aoClicar.mock.calls[0]![1]).toBe(dia('2026-12', 10));
  });

  it('numa célula de vários quadradinhos (o Remover do lote), os botões de dentro não são paradas do Tab: Enter entra, ← → andam entre eles e Esc volta à célula', async () => {
    const aoClicarNoBloco = vi.fn();
    const lote: LoteNaTabela = {
      estado: (_l, data) => (data === dia('2026-12', 10) ? { tipo: 'alvo', motivo: null, ocupada: false, acesos: new Set(['a2', 'a3']) } : { tipo: 'apagada', motivo: null, ocupada: false, acesos: new Set() }),
      aoClicar: () => undefined,
      aoClicarNoBloco,
    };
    render(montar(gradeDe('2026-12'), { lote }));
    const grupo = celula('CABO', 10);
    expect(grupo).toHaveAttribute('role', 'group');
    const [primeiro, segundo] = within(grupo).getAllByRole('button');
    expect(primeiro).toHaveAttribute('tabindex', '-1');
    expect(segundo).toHaveAttribute('tabindex', '-1');
    // uma parada só, mesmo com os quadradinhos
    expect([...document.querySelectorAll('[data-rolagem="grade"] [tabindex="0"]')]).toHaveLength(1);
    grupo.focus();
    await teclas('{Enter}');
    expect(foco()).toBe(primeiro);
    await teclas('{ArrowRight}');
    expect(foco()).toBe(segundo);
    await teclas('{ArrowRight}');
    expect(foco()).toBe(segundo);
    await teclas('{ArrowLeft}');
    expect(foco()).toBe(primeiro);
    await teclas('{Enter}');
    expect(aoClicarNoBloco).toHaveBeenCalledTimes(1);
    await teclas('{Escape}');
    expect(foco()).toBe(grupo);
    // de dentro, as setas de cima e de baixo andam pelas células
    await teclas('{Enter}{ArrowDown}');
    expect(foco()).toBe(celula('SD1', 10));
  });

  it('o leitor lê o militar, o dia e o que há na célula (o serviço e o turno, "sem serviço", "afastado: tipo"); o dia, o nome e se está marcado', async () => {
    render(montar(gradeDe('2026-12'), { aoMarcarDia: () => undefined, diaMarcado: dia('2026-12', 3) }));
    expect(celula('CABO', 10).getAttribute('aria-label')).toBe('SD CABO, dia 10: Pronto B, JES A');
    expect(celula('CABO', 11).getAttribute('aria-label')).toBe('SD CABO, dia 11: sem serviço');
    expect(celula('CABO', 12).getAttribute('aria-label')).toBe('SD CABO, dia 12: sem serviço, afastado: Férias');
    expect(doDia(3)).toHaveAttribute('aria-pressed', 'true');
    expect(doDia(4)).toHaveAttribute('aria-pressed', 'false');
    // dia, dia da semana: o botão do cabeçalho diz o nome e a descrição dá o dia da semana
    expect(doDia(3)).toHaveAccessibleDescription('quinta');
  });

  it('com a busca (o filtro) tirando a linha da célula ativa, a parada passa para a mais próxima, e o foco que estava nela não vai para o body', () => {
    const g = gradeDe('2026-12');
    const { rerender } = render(montar(g));
    celula('SD1', 10).focus();
    expect(ativa()).toBe(celula('SD1', 10));
    // sobra só a equipe Bravo
    const so = { ...g, grupos: [g.grupos[1]!] };
    rerender(montar(so));
    expect(celula('SD1', 10)).toBeNull();
    expect(ativa()).toBe(celula('BRAVO', 10));
    expect(foco()).toBe(celula('BRAVO', 10));
    expect(foco()).not.toBe(document.body);
    expect(celulas().filter((c) => c.getAttribute('tabindex') === '0')).toHaveLength(1);
  });

  it('com o foco fora da Grade, tirar a linha da célula ativa só muda a parada: o foco não é roubado', () => {
    const g = gradeDe('2026-12');
    const fora = document.createElement('input');
    document.body.appendChild(fora);
    const { rerender } = render(montar(g));
    celula('SD1', 10).focus();
    fora.focus();
    rerender(montar({ ...g, grupos: [g.grupos[1]!] }));
    expect(ativa()).toBe(celula('BRAVO', 10));
    expect(foco()).toBe(fora);
    fora.remove();
  });

  it('ao trocar de mês, a parada vai para o mesmo militar, no dia de hoje ou no dia 1', () => {
    const { rerender } = render(montar(gradeDe('2026-12')));
    celula('SD1', 20).focus();
    // janeiro: hoje (10/12) não está no mês, e o dia 1 é o da entrada; o militar é o mesmo
    rerender(montar(gradeDe('2027-01')));
    expect(ativa()).toBe(celula('SD1', 1, '2027-01'));
    expect(foco()).toBe(celula('SD1', 1, '2027-01'));
    // de volta a dezembro: o dia de hoje
    rerender(montar(gradeDe('2026-12')));
    expect(ativa()).toBe(celula('SD1', 10));
  });

  it('no cabeçalho com link (a Grade da Visualização), o link deixa de ser parada própria e Enter na célula do dia o abre', async () => {
    const abriu = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    render(montar(gradeDe('2026-12'), { linkDoDia: (data, n, conteudo) => <a href={`#${data}`} onClick={abriu}>{conteudo}</a>, aoAbrirFicha: undefined }));
    const cabecalho = screen.getByRole('columnheader', { name: /^Dia 10,/ });
    expect(cabecalho).toHaveAttribute('data-gcelula', dia('2026-12', 10));
    expect(within(cabecalho).getByRole('link')).toHaveAttribute('tabindex', '-1');
    // sem ficha, o nome do militar também é uma célula (o foco vai nela)
    expect(screen.getAllByRole('rowheader')[0]).toHaveAttribute('data-gcelula', 'militar');
    cabecalho.focus();
    await teclas('{Enter}');
    expect(abriu).toHaveBeenCalledTimes(1);
  });

  it('na escolha dos serviços da permuta a Grade volta ao Tab de sempre (cada botão, uma parada)', () => {
    const g = gradeDe('2026-12');
    const { rerender } = render(montar(g));
    expect(celulas().some((c) => c.hasAttribute('tabindex'))).toBe(true);
    rerender(montar(g, { escolha: { sai: null, motivos: null, aoClicar: () => undefined } as never }));
    expect([...document.querySelectorAll('[data-rolagem="grade"] [tabindex]')]).toHaveLength(0);
  });

  it('o que é de um painel ou de outro lugar fora da tabela não muda: o filtro, a busca e o mês seguem como paradas do Tab', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await grade();
    const dentro = new Set<HTMLElement>();
    const fora = new Set<HTMLElement>();
    for (let i = 0; i < 80; i++) {
      await userEvent.tab();
      (foco().closest('[data-rolagem="grade"]') ? dentro : fora).add(foco());
    }
    expect(dentro.size).toBe(1);
    expect(fora.size).toBeGreaterThan(3);
    expect(within(document.body).getAllByRole('button', { name: /^Marcar o dia/ })).toHaveLength(31);
  });
});
