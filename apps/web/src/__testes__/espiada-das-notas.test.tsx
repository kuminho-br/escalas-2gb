import type { GradeDoMes, LinhaDaGrade, MarcasDeNota, NotaDoMilitar } from 'contratos';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.249: a espiada das notas na Grade do computador. Dados fictícios (D7); hoje fixo em 16/12/2026. Os relógios (setTimeout) só viram falsos depois que a Grade está na tela: o resto do site usa os de verdade.
fixarHoje('2026-12-16');

const MES = '2026-12';
const HOJE = new Date('2026-12-16T15:00:00Z');
const ROTA_GRADE = `GET /api/unidades/u-1sb/grade/${MES}`;
const ROTA_MARCAS = 'POST /api/notas/marcas';
const NOTAS_DO_SOLDADO = 'GET /api/militares/m-SOLDADO/notas';

const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const linha = (nomeGuerra: string, matricula: string): LinhaDaGrade => ({
  militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula, jornada: 'pronto', dias: {}, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0,
} as LinhaDaGrade);
const GRADE: GradeDoMes = { mes: MES, dias: DIAS, grupos: [{ chave: 'eq-alfa', nome: 'Alfa', linhas: [linha('CABO', '100001-1'), linha('SOLDADO', '100002-2'), linha('BRAVO', '100003-3')] }] };
const MARCAS: MarcasDeNota = {
  'm-SOLDADO': { abertas: 2, primeira: 'Conferir o atestado', prazo: '2026-12-10' },
  'm-BRAVO': { abertas: 1, primeira: 'Pedir a CNH', prazo: null },
};
const NOTA = (id: string, extra: Partial<NotaDoMilitar> = {}): NotaDoMilitar => ({
  id, texto: `Texto da nota ${id}`, prazo: null, modulo: 'escalas', autor: 'SD QUIRINO', autorId: 'u-outro', criadaEm: '2026-12-03', lembretes: [], podeEncerrar: true, encerrada: null, ...extra,
});

// o `setTimeout` de verdade, guardado antes de os relógios virarem falsos: deixa as respostas da API chegarem sem andar o tempo do teste
const setTimeoutReal = globalThis.setTimeout;
const placaDe = (nome: string) => document.querySelector<HTMLElement>(`tr[data-militar="m-${nome}"] th button[data-abrir-ficha]`)!;
const avancar = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const passarOMouse = (nome: string) => fireEvent.mouseMove(placaDe(nome));
const esperarAsRespostas = async () => {
  for (let i = 0; i < 2; i++) {
    await act(() => new Promise<void>((r) => setTimeoutReal(r, 30)));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  }
};
const tirarOMouse = () => fireEvent.mouseLeave(document.querySelector('[data-rolagem="grade"]')!);
const cartao = () => screen.queryByRole('tooltip');
const cartaoPronto = async () => { await esperarAsRespostas(); return screen.getByRole('tooltip'); };

async function abrirAGrade(notas: NotaDoMilitar[] = [NOTA('n1', { texto: 'Conferir o atestado', prazo: '2026-12-10' }), NOTA('n2', { texto: 'Levar a cópia da CNH', prazo: '2026-12-20', autorId: EU_EXEMPLO.usuario.id })]) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [ROTA_GRADE]: { status: 200, corpo: GRADE },
    [ROTA_MARCAS]: { status: 200, corpo: MARCAS },
    [NOTAS_DO_SOLDADO]: { status: 200, corpo: notas },
    'GET /api/militares/m-BRAVO/notas': { status: 200, corpo: [NOTA('n3', { texto: 'Pedir a CNH' })] },
  });
  abrir(`/grade?mes=${MES}`);
  await screen.findByRole('rowheader', { name: /SOLDADO/ });
  await waitFor(() => expect(placaDe('SOLDADO').hasAttribute('data-faixa-de-nota')).toBe(true));
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: HOJE });
  return f;
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useFakeTimers({ toFake: ['Date'], now: HOJE });
});

describe('a espiada das notas na Grade (6.249)', () => {
  it('abre 500 ms depois que o mouse para no nome de quem tem a faixa, com as notas abertas das Escalas', async () => {
    const f = await abrirAGrade();
    passarOMouse('SOLDADO');
    await avancar(499);
    expect(cartao()).toBeNull();
    expect(chamadasA(f, NOTAS_DO_SOLDADO)).toBe(0);
    await avancar(1);
    const c = await cartaoPronto();
    expect(within(c).getByText('2 notas das Escalas')).toBeInTheDocument();
    expect(within(c).getByText('SD SOLDADO')).toBeInTheDocument();
    expect(within(c).getByText('Conferir o atestado')).toBeInTheDocument();
    // quem escreveu e quando, e o prazo (vencido em tom de pendência); as notas do próprio usuário dizem "você"
    expect(c).toHaveTextContent('SD QUIRINO, 03/12 · prazo venceu em 10/12');
    expect(c.querySelector('[data-vencida]')!.className).toContain('text-pendencia');
    expect(c).toHaveTextContent('você, 03/12 · prazo 20/12');
    expect(c).toHaveTextContent('Clique no nome para abrir a ficha, com as notas no alto.');
    expect(chamadasA(f, NOTAS_DO_SOLDADO)).toBe(1);
  });

  it('o mouse que sai antes dos 500 ms cancela a espiada e o pedido das notas', async () => {
    const f = await abrirAGrade();
    passarOMouse('SOLDADO');
    await avancar(300);
    tirarOMouse();
    await avancar(1000);
    expect(cartao()).toBeNull();
    expect(chamadasA(f, NOTAS_DO_SOLDADO)).toBe(0);
  });

  it('passar o mouse depressa por várias linhas não pede nenhuma nota', async () => {
    const f = await abrirAGrade();
    passarOMouse('SOLDADO');
    await avancar(100);
    passarOMouse('CABO');
    await avancar(100);
    passarOMouse('BRAVO');
    await avancar(100);
    tirarOMouse();
    await avancar(1000);
    expect(cartao()).toBeNull();
    expect(chamadasA(f, NOTAS_DO_SOLDADO)).toBe(0);
    expect(chamadasA(f, 'GET /api/militares/m-BRAVO/notas')).toBe(0);
  });

  it('o mouse que se mexe sobre o mesmo nome recomeça a espera: abre 500 ms depois do último movimento', async () => {
    await abrirAGrade();
    passarOMouse('SOLDADO');
    await avancar(400);
    passarOMouse('SOLDADO');
    await avancar(400);
    expect(cartao()).toBeNull();
    await avancar(100);
    expect(await cartaoPronto()).toBeInTheDocument();
  });

  it('fecha 250 ms depois que o mouse sai; com o mouse sobre o cartão, fica aberta', async () => {
    await abrirAGrade();
    passarOMouse('SOLDADO');
    await avancar(500);
    const c = await cartaoPronto();
    // sai do nome e entra no cartão a tempo
    tirarOMouse();
    await avancar(200);
    fireEvent.mouseEnter(c);
    await avancar(2000);
    expect(cartao()).not.toBeNull();
    // sai do cartão: fecha em 250 ms
    fireEvent.mouseLeave(c);
    await avancar(249);
    expect(cartao()).not.toBeNull();
    await avancar(1);
    expect(cartao()).toBeNull();
  });

  it('sem entrar no cartão, fecha 250 ms depois que o mouse sai do nome', async () => {
    await abrirAGrade();
    passarOMouse('SOLDADO');
    await avancar(500);
    await cartaoPronto();
    tirarOMouse();
    await avancar(250);
    expect(cartao()).toBeNull();
  });

  it('reabrir usa o que ficou guardado: um pedido só', async () => {
    const f = await abrirAGrade();
    passarOMouse('SOLDADO');
    await avancar(500);
    await cartaoPronto();
    tirarOMouse();
    await avancar(250);
    expect(cartao()).toBeNull();
    passarOMouse('SOLDADO');
    await avancar(500);
    expect(await cartaoPronto()).toBeInTheDocument();
    expect(chamadasA(f, NOTAS_DO_SOLDADO)).toBe(1);
  });

  it('só as notas abertas das Escalas: a encerrada e a do Pecúlio não entram na conta; mais de 3 viram "e mais N"', async () => {
    await abrirAGrade([
      NOTA('n1'), NOTA('n2'), NOTA('n3'), NOTA('n4'), NOTA('n5'),
      NOTA('p1', { modulo: 'peculio', texto: 'Nota do Pecúlio' }),
      NOTA('e1', { texto: 'Nota encerrada', encerrada: { em: '2026-12-05', por: 'SD QUIRINO', como: null } }),
    ]);
    passarOMouse('SOLDADO');
    await avancar(500);
    const c = await cartaoPronto();
    expect(within(c).getByText('5 notas das Escalas')).toBeInTheDocument();
    expect(within(c).getAllByText(/^Texto da nota n/)).toHaveLength(3);
    expect(c.querySelector('[data-mais]')).toHaveTextContent('e mais 2');
    expect(within(c).queryByText('Nota do Pecúlio')).toBeNull();
    expect(within(c).queryByText('Nota encerrada')).toBeNull();
  });

  it('uma nota só: "1 nota das Escalas", sem "e mais"', async () => {
    await abrirAGrade([NOTA('n1', { texto: 'Conferir o atestado' })]);
    passarOMouse('SOLDADO');
    await avancar(500);
    const c = await cartaoPronto();
    expect(within(c).getByText('1 nota das Escalas')).toBeInTheDocument();
    expect(c.querySelector('[data-mais]')).toBeNull();
  });

  it('quem não tem a faixa (ou só tem nota do Pecúlio) não abre espiada nem pede nota', async () => {
    const f = await abrirAGrade();
    passarOMouse('CABO');
    await avancar(2000);
    expect(cartao()).toBeNull();
    expect(chamadasA(f, 'GET /api/militares/m-CABO/notas')).toBe(0);
  });

  it('rolar a tabela enquanto espera os 500 ms cancela a abertura: o cartão não abre para o nome que já saiu de baixo do mouse', async () => {
    const f = await abrirAGrade();
    passarOMouse('SOLDADO');
    await avancar(300);
    fireEvent.scroll(document.querySelector('[data-rolagem="grade"]')!);
    await avancar(1000);
    expect(cartao()).toBeNull();
    expect(chamadasA(f, NOTAS_DO_SOLDADO)).toBe(0);
  });

  it('clicar no nome com o cartão aberto fecha o cartão (a ficha abre por cima)', async () => {
    await abrirAGrade();
    passarOMouse('SOLDADO');
    await avancar(500);
    await cartaoPronto();
    fireEvent.click(placaDe('SOLDADO'));
    expect(cartao()).toBeNull();
  });

  it('o foco do teclado não abre a espiada', async () => {
    const f = await abrirAGrade();
    act(() => placaDe('SOLDADO').focus());
    fireEvent.focus(placaDe('SOLDADO'));
    await avancar(2000);
    expect(cartao()).toBeNull();
    expect(chamadasA(f, NOTAS_DO_SOLDADO)).toBe(0);
  });

  it('no celular (sem mouse) nunca abre: o toque segue abrindo a ficha', async () => {
    const f = await abrirAGrade();
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: false, media: consulta, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }));
    passarOMouse('SOLDADO');
    await avancar(2000);
    expect(cartao()).toBeNull();
    expect(chamadasA(f, NOTAS_DO_SOLDADO)).toBe(0);
  });

  it('perto do pé da tela o cartão sobe para caber inteiro', async () => {
    await abrirAGrade();
    vi.stubGlobal('innerHeight', 600);
    const altura = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(220);
    placaDe('SOLDADO').getBoundingClientRect = () => ({ top: 570, bottom: 614, left: 0, right: 220, width: 220, height: 44, x: 0, y: 570, toJSON: () => ({}) });
    passarOMouse('SOLDADO');
    await avancar(500);
    const c = await cartaoPronto();
    // 600 (altura da janela) - 220 (cartão) - 8 (margem) = 372
    expect(c.style.top).toBe('372px');
    expect(c.style.left).toBe('232px');
    altura.mockRestore();
  });
});
