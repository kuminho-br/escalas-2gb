import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AlvoDaVaga, AlvoSemFuncao, DarFuncao, PlacaPegavel } from '@/componentes/dar-funcao/DarFuncao';
import { ProvedorDeResposta } from '@/componentes/resposta/ProvedorDeResposta';
import type { Alvo, LugarNoTurno, Pegavel } from '@/lib/dar-funcao';
import { Button } from '@/componentes/ui/button';
import { COM_PESO } from '@/lib/com-peso';
import { guardarNoAparelho } from '@/lib/sensacao';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// 6.136, Task 2 (item 155): o encaixe ao arrastar na Confecção de escalas. A regra é a de sempre; o novo é o quique, o anel verde, o tremor, o motivo na tela, o som e a vibração.
const FAIXA = { escalaId: 'e1', data: '2026-12-03', inicio: '07:00', fim: '19:00' };
const MOVER = 'POST /api/alocacoes/movimentos';
const L_MOTORISTA: LugarNoTurno = { guarnicaoId: 'g-abt', funcaoId: 'f-mot', lugar: 'Motorista da ABT', cnhExigida: 'C' };
const L_AUX: LugarNoTurno = { guarnicaoId: 'g-abt', funcaoId: 'f-aux', lugar: 'Auxiliar da ABT', cnhExigida: null };
const pegavel = (alocacaoId: string, nome: string, extra: Partial<Pegavel> = {}): Pegavel => ({ alocacaoId, nome, ...FAIXA, motorista: true, cnh: ['C'], de: null, ...extra });
const NUNES = pegavel('a-nunes', '3º SGT NUNES');
const LIMA = pegavel('a-lima', 'CB LIMA', { cnh: ['B'] });
const alvo = (l: LugarNoTurno): Alvo => ({ ...l, ...FAIXA, ocupante: null });

function montar(extra: Parameters<typeof simularApi>[0] = {}) {
  const f = simularApi({ [MOVER]: { status: 200, corpo: { escalaId: 'e1', mes: '2026-12' } }, ...extra });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ProvedorDeResposta>
        <DarFuncao aoMudar={() => undefined}>
          <AlvoSemFuncao {...FAIXA}>
            <PlacaPegavel pegavel={NUNES}><span>placa NUNES</span></PlacaPegavel>
            <PlacaPegavel pegavel={LIMA}><span>placa LIMA</span></PlacaPegavel>
          </AlvoSemFuncao>
          <AlvoDaVaga alvo={alvo(L_MOTORISTA)}><button type="button">Escolher militar para Motorista da ABT</button></AlvoDaVaga>
          <AlvoDaVaga alvo={alvo(L_AUX)}><button type="button">Escolher militar para Auxiliar da ABT</button></AlvoDaVaga>
        </DarFuncao>
      </ProvedorDeResposta>
    </QueryClientProvider>,
  );
  return f;
}
const placa = (nome: string) => screen.getByRole('group', { name: new RegExp(`^${nome}`) });
const botao = (nome: string) => screen.getByRole('button', { name: nome });
const vaga = (nome: string) => botao(nome).closest<HTMLElement>('[data-alvo]')!;
const MOTORISTA = 'Escolher militar para Motorista da ABT';

const sobre = (el: Element | null) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (document as any).elementFromPoint = vi.fn(() => el);
};
const arrastar = (nome: string, destino: Element) => {
  sobre(destino);
  fireEvent.pointerDown(placa(nome), { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(document, { pointerType: 'mouse', pointerId: 1, clientX: 40, clientY: 40 });
  fireEvent.pointerUp(document, { pointerType: 'mouse', pointerId: 1, clientX: 40, clientY: 40 });
};

const vibrate = vi.fn();
beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
  vibrate.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (document as any).elementFromPoint;
});

describe('o encaixe', () => {
  it('soltar numa vaga que aceita marca o encaixe, e a marca some em menos de meio segundo', async () => {
    const f = montar();
    arrastar('3º SGT NUNES', botao(MOTORISTA));
    await waitFor(() => expect(vaga(MOTORISTA)).toHaveAttribute('data-efeito', 'encaixe'));
    expect(chamadasA(f, MOVER)).toBe(1);
    expect(vaga('Escolher militar para Auxiliar da ABT')).not.toHaveAttribute('data-efeito');
    await waitFor(() => expect(vaga(MOTORISTA)).not.toHaveAttribute('data-efeito'), { timeout: 900 });
  });

  it('soltar numa vaga que recusa: a vaga treme, a placa volta e o motivo aparece', async () => {
    const f = montar();
    arrastar('CB LIMA', botao(MOTORISTA));
    await waitFor(() => expect(vaga(MOTORISTA)).toHaveAttribute('data-efeito', 'recusa'));
    // o aviso de erro é o do sistema (role status), que espera a pessoa
    expect(await screen.findByText('CB LIMA não cabe nesta vaga: precisa de CNH C.')).toBeInTheDocument();
    // a placa volta: nada foi movido e o militar continua na lista, solto
    expect(chamadasA(f, MOVER)).toBe(0);
    expect(placa('CB LIMA')).not.toHaveAttribute('data-pego');
    expect(screen.queryByText(/Escolha a vaga para/)).toBeNull();
  });

  it('tocar (clicar e clicar) numa vaga que recusa também treme e diz o motivo, e o militar continua pego', async () => {
    const f = montar();
    await userEvent.click(placa('CB LIMA'));
    await userEvent.click(botao(MOTORISTA));
    await waitFor(() => expect(vaga(MOTORISTA)).toHaveAttribute('data-efeito', 'recusa'));
    // o aviso de erro é o do sistema (role status), que espera a pessoa
    expect(await screen.findByText('CB LIMA não cabe nesta vaga: precisa de CNH C.')).toBeInTheDocument();
    expect(chamadasA(f, MOVER)).toBe(0);
    expect(placa('CB LIMA')).toHaveAttribute('data-pego');
  });

  it('Review Focus 5: o servidor recusa o que a tela aceitou: a placa volta, a vaga treme e o motivo do servidor aparece', async () => {
    montar({ [MOVER]: { status: 409, corpo: { erro: 'A vaga já foi ocupada por outra pessoa.' } } });
    arrastar('3º SGT NUNES', botao(MOTORISTA));
    await waitFor(() => expect(vaga(MOTORISTA)).toHaveAttribute('data-efeito', 'recusa'));
    expect(await screen.findByText('A vaga já foi ocupada por outra pessoa.')).toBeInTheDocument();
    expect(placa('3º SGT NUNES')).not.toHaveAttribute('data-pego');
    expect(vaga(MOTORISTA)).not.toHaveAttribute('data-efeito', 'encaixe');
  });

  it('com a chave desligada (o começo) nada vibra; ligada, o encaixe vibra 10 ms e a recusa 30-20-30', async () => {
    montar();
    arrastar('3º SGT NUNES', botao(MOTORISTA));
    await waitFor(() => expect(vaga(MOTORISTA)).toHaveAttribute('data-efeito', 'encaixe'));
    expect(vibrate).not.toHaveBeenCalled();
    guardarNoAparelho(true);
    await act(async () => { await new Promise((r) => setTimeout(r, 520)); });
    arrastar('CB LIMA', botao(MOTORISTA));
    await waitFor(() => expect(vaga(MOTORISTA)).toHaveAttribute('data-efeito', 'recusa'));
    expect(vibrate).toHaveBeenLastCalledWith([30, 20, 30]);
    await act(async () => { await new Promise((r) => setTimeout(r, 520)); });
    arrastar('3º SGT NUNES', botao(MOTORISTA));
    await waitFor(() => expect(vibrate).toHaveBeenLastCalledWith(10));
  });

  it('Review Focus 3: com menos movimento o encaixe e a recusa continuam funcionando, com o motivo; o CSS desliga as animações', async () => {
    const original = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as never;
    try {
      montar();
      arrastar('CB LIMA', botao(MOTORISTA));
      await waitFor(() => expect(vaga(MOTORISTA)).toHaveAttribute('data-efeito', 'recusa'));
      expect(await screen.findByText(/precisa de CNH C/)).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
    // o que se move no botão com peso só roda com movimento permitido
    expect(COM_PESO).toMatch(/motion-safe:active:scale/);
    expect(COM_PESO).not.toMatch(/(^| )active:(scale|translate)/);
    const css = readFileSync(join(__dirname, '..', 'estilo.css'), 'utf8');
    const reduzido = [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]).join('\n');
    expect(reduzido).toMatch(/\[data-alvo\]\[data-efeito\]/);
  });
});

describe('o recado da recusa (revisão)', () => {
  const RECADO = 'CB LIMA não cabe nesta vaga: precisa de CNH C.';

  it('a recusa não apaga o "Desfazer" do movimento anterior', async () => {
    montar();
    arrastar('3º SGT NUNES', botao(MOTORISTA));
    const desfazer = await screen.findByRole('button', { name: 'Desfazer' });
    arrastar('CB LIMA', botao(MOTORISTA));
    expect(await screen.findByText(RECADO)).toBeInTheDocument();
    expect(desfazer).toBeInTheDocument();
  });

  it('no modo tocar o motivo fica na própria barra, sem cobrir o "Cancelar"', async () => {
    montar();
    await userEvent.click(placa('CB LIMA'));
    await userEvent.click(botao(MOTORISTA));
    const barra = screen.getByText(/Escolha a vaga para/).closest<HTMLElement>('[role=status]')!;
    expect(within(barra).getByText(RECADO)).toBeInTheDocument();
    expect(within(barra).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(screen.getAllByText(RECADO)).toHaveLength(1);
  });

  it('o recado some sozinho', () => {
    vi.useFakeTimers();
    montar();
    arrastar('CB LIMA', botao(MOTORISTA));
    expect(screen.getByText(RECADO)).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(5100));
    expect(screen.queryByText(RECADO)).toBeNull();
  });
});

describe('a placa volta', () => {
  const original = Element.prototype.animate;
  const anims: { onfinish: (() => void) | null }[] = [];
  beforeEach(() => {
    anims.length = 0;
    Element.prototype.animate = vi.fn(function () { const a = { onfinish: null as (() => void) | null }; anims.push(a); return a; }) as never;
  });
  afterEach(() => {
    Element.prototype.animate = original;
  });

  it('na recusa a placa voa de volta e some ao chegar; no encaixe, não', async () => {
    montar();
    arrastar('CB LIMA', botao(MOTORISTA));
    expect(anims).toHaveLength(1);
    expect(screen.getByText('CB LIMA', { exact: true })).toBeInTheDocument();
    act(() => anims[0]!.onfinish!());
    expect(screen.queryByText('CB LIMA', { exact: true })).toBeNull();
    arrastar('3º SGT NUNES', botao(MOTORISTA));
    expect(anims).toHaveLength(1);
    expect(screen.queryByText('3º SGT NUNES', { exact: true })).toBeNull();
  });

  it('com menos movimento a placa não voa: volta na hora', async () => {
    const m = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as never;
    try {
      montar();
      arrastar('CB LIMA', botao(MOTORISTA));
      expect(anims).toHaveLength(0);
      expect(screen.queryByText('CB LIMA', { exact: true })).toBeNull();
    } finally {
      window.matchMedia = m;
    }
  });
});

describe('a preferência e o botão com peso', () => {
  it('a chave "Som e vibração" fica nas Preferências, desligada de início e vale para a conta, em todo aparelho (6.102.9)', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, papeis: [] } }, 'PUT /api/eu/preferencias': { status: 204 } });
    abrir('/configuracoes');
    const chave = await screen.findByRole('checkbox', { name: 'Som e vibração' });
    expect(chave).not.toBeChecked();
    expect(screen.getByText('Sons curtos e vibração ao usar o sistema.')).toBeInTheDocument();
    expect(screen.getByText('Vale em todos os aparelhos em que você entrar.')).toBeInTheDocument();
    await userEvent.click(chave);
    expect(chave).toBeChecked();
    expect(localStorage.getItem('som-e-vibracao')).toBe('1');
  });

  it('o botão com peso: todo botão afunda ao apertar; quem passa a sua transição vence (o "Ciente" da ficha segue sumindo em 200 ms)', () => {
    const { rerender } = render(<Button>Salvar</Button>);
    const b = screen.getByRole('button', { name: 'Salvar' });
    expect(b.className).toContain('motion-safe:active:scale-96');
    expect(b.className).toContain('motion-safe:active:translate-y-0.5');
    rerender(<Button className="transition-opacity duration-200">Salvar</Button>);
    expect(b).toHaveClass('transition-opacity', 'duration-200');
    expect(b.className).not.toContain('duration-300');
    expect(b.className).not.toContain('transition-[color');
  });
});
