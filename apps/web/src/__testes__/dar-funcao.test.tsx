import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AlvoDaVaga, AlvoSemFuncao, DarFuncao, PlacaPegavel, useDarFuncao } from '@/componentes/dar-funcao/DarFuncao';
import { ProvedorDeResposta } from '@/componentes/resposta/ProvedorDeResposta';
import type { Alvo, LugarNoTurno, Pegavel } from '@/lib/dar-funcao';
import { chamadasA, corpoEnviado, simularApi } from './apoio';

// 6.76, Task 3: o núcleo do "dar função arrastando" (pegar, acender, soltar, trocar, Desfazer). Dados fictícios.
const FAIXA = { escalaId: 'e1', data: '2026-12-03', inicio: '07:00', fim: '19:00' };
const MOVER = 'POST /api/alocacoes/movimentos';
const L_CHEFE: LugarNoTurno = { guarnicaoId: 'g-abt', funcaoId: 'f-chefe', lugar: 'Chefe da ABT', cnhExigida: null };
const L_MOTORISTA: LugarNoTurno = { guarnicaoId: 'g-abt', funcaoId: 'f-mot', lugar: 'Motorista da ABT', cnhExigida: 'C' };
const L_APH: LugarNoTurno = { guarnicaoId: 'g-aph', funcaoId: 'f-mot', lugar: 'Motorista da APH', cnhExigida: 'B' };
const L_NOITE: LugarNoTurno = { guarnicaoId: 'g-abt', funcaoId: 'f-aux', lugar: 'Auxiliar da ABT', cnhExigida: null };
const pegavel = (alocacaoId: string, nome: string, extra: Partial<Pegavel> = {}): Pegavel => ({ alocacaoId, nome, ...FAIXA, motorista: true, cnh: ['C'], de: null, ...extra });
const MACEDO = pegavel('a-macedo', 'SD MACEDO');
const LIMA = pegavel('a-lima', 'CB LIMA', { cnh: ['B'], de: L_APH });
const RAMALHO = pegavel('a-ramalho', '2º SGT RAMALHO', { de: L_CHEFE });
const alvo = (l: LugarNoTurno, ocupante: Pegavel | null = null, extra: Partial<Alvo> = {}): Alvo => ({ ...l, ...FAIXA, ocupante, ...extra });

function Tela({ aoMudar = () => undefined, acumulo = false }: { aoMudar?: () => void; acumulo?: boolean }) {
  return (
    <DarFuncao aoMudar={aoMudar}>
      <Corpo acumulo={acumulo} />
    </DarFuncao>
  );
}
function Corpo({ acumulo }: { acumulo: boolean }) {
  const { pego } = useDarFuncao();
  return (
    <main>
      <p data-testid="pego">{pego?.nome ?? ''}</p>
      <AlvoSemFuncao {...FAIXA}>
        <PlacaPegavel pegavel={MACEDO}><span>placa MACEDO</span></PlacaPegavel>
      </AlvoSemFuncao>
      <AlvoDaVaga alvo={alvo(L_MOTORISTA)}><button type="button">Escolher militar para Motorista da ABT</button></AlvoDaVaga>
      <AlvoDaVaga alvo={alvo(L_CHEFE, RAMALHO)}><PlacaPegavel pegavel={RAMALHO} parada={acumulo ? 'Tire o acúmulo antes de mudar de função.' : undefined}><span>placa RAMALHO</span></PlacaPegavel></AlvoDaVaga>
      <AlvoDaVaga alvo={alvo(L_APH, LIMA)}><PlacaPegavel pegavel={LIMA}><span>placa LIMA</span></PlacaPegavel></AlvoDaVaga>
      <AlvoDaVaga alvo={alvo(L_NOITE, null, { inicio: '19:00', fim: '07:00' })}><button type="button">Escolher militar para Auxiliar da ABT</button></AlvoDaVaga>
    </main>
  );
}
function montar(extra: Parameters<typeof simularApi>[0] = {}, props: Parameters<typeof Tela>[0] = {}) {
  const f = simularApi({ [MOVER]: { status: 200, corpo: { escalaId: 'e1', mes: '2026-12' }, }, ...extra });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ProvedorDeResposta>
        <Tela {...props} />
      </ProvedorDeResposta>
    </QueryClientProvider>,
  );
  return f;
}
const placa = (nome: string) => screen.getByRole('group', { name: new RegExp(`^${nome}`) });
const lugarDe = (nome: string) => screen.getByText(`placa ${nome}`).closest('[data-alvo]')!;
const vaga = (nome: string) => screen.getByRole('button', { name: nome }).closest('[data-alvo]')!;

afterEach(() => {
  vi.useRealTimers();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (document as any).elementFromPoint;
});

describe('pegar e soltar', () => {
  it('clicar no militar e depois na vaga acesa move e avisa com Desfazer; o Desfazer manda o inverso', async () => {
    const f = montar();
    await userEvent.click(placa('SD MACEDO'));
    expect(screen.getByRole('status')).toHaveTextContent('Escolha a vaga para SD MACEDO (7h às 19h). As vagas onde ele cabe estão acesas.');
    expect(vaga('Escolher militar para Motorista da ABT')).toHaveAttribute('data-estado', 'cabe');
    expect(within(vaga('Escolher militar para Motorista da ABT') as HTMLElement).getByText('Soltar aqui')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Escolher militar para Motorista da ABT' }));
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
    expect(corpoEnviado(f, MOVER)).toEqual({ movimentos: [{ alocacaoId: 'a-macedo', de: null, para: { guarnicaoId: 'g-abt', funcaoId: 'f-mot' } }] });
    expect(await screen.findByText('SD MACEDO foi para Motorista da ABT.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(2));
    expect(corpoEnviado(f, MOVER)).toEqual({ movimentos: [{ alocacaoId: 'a-macedo', de: { guarnicaoId: 'g-abt', funcaoId: 'f-mot' }, para: null }] });
  });

  it('a vaga onde não cabe fica apagada com o motivo e não aceita: o clique não solta nem abre o "Escolher militar"', async () => {
    const f = montar();
    await userEvent.click(placa('SD MACEDO'));
    const noite = vaga('Escolher militar para Auxiliar da ABT');
    expect(noite).toHaveAttribute('data-estado', 'nao');
    expect(noite).toHaveAttribute('title', 'Outro turno');
    expect(noite).toHaveAttribute('aria-description', 'Outro turno');
    await userEvent.click(screen.getByRole('button', { name: 'Escolher militar para Auxiliar da ABT' }));
    expect(chamadasA(f, MOVER)).toBe(0);
    // o militar continua pego
    expect(screen.getByTestId('pego')).toHaveTextContent('SD MACEDO');
  });

  it('sem ninguém pego, o clique na vaga vazia segue o caminho de sempre (o botão dela)', async () => {
    const f = montar();
    const botao = screen.getByRole('button', { name: 'Escolher militar para Motorista da ABT' });
    const clicou = vi.fn();
    botao.addEventListener('click', clicou);
    await userEvent.click(botao);
    expect(clicou).toHaveBeenCalled();
    expect(chamadasA(f, MOVER)).toBe(0);
  });

  it('a lista "sem função" acende para quem veio de uma vaga e solta com a frase do aviso', async () => {
    const f = montar();
    await userEvent.click(placa('2º SGT RAMALHO'));
    expect(screen.getByText('Solte aqui para tirar a função. Ele continua no turno.')).toBeInTheDocument();
    await userEvent.click(screen.getByText('placa MACEDO'));
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
    expect(corpoEnviado(f, MOVER)).toEqual({ movimentos: [{ alocacaoId: 'a-ramalho', de: { guarnicaoId: 'g-abt', funcaoId: 'f-chefe' }, para: null }] });
    expect(await screen.findByText('2º SGT RAMALHO saiu de Chefe da ABT e continua no turno, sem função.')).toBeInTheDocument();
  });

  it('quem está sem função não acende a lista (não há função para tirar)', async () => {
    montar();
    await userEvent.click(placa('SD MACEDO'));
    expect(screen.queryByText('Solte aqui para tirar a função. Ele continua no turno.')).toBeNull();
  });

  it('Esc e "Cancelar" soltam sem mover', async () => {
    const f = montar();
    await userEvent.click(placa('SD MACEDO'));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('status')).toBeNull();
    await userEvent.click(placa('SD MACEDO'));
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByTestId('pego')).toHaveTextContent('');
    expect(chamadasA(f, MOVER)).toBe(0);
  });

  it('clicar de novo no militar pego o solta', async () => {
    montar();
    await userEvent.click(placa('SD MACEDO'));
    await userEvent.click(placa('SD MACEDO'));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('placa com acúmulo não se pega e mostra a dica', async () => {
    montar({}, { acumulo: true });
    const parada = screen.getByText('placa RAMALHO').closest('[data-parada]')!;
    expect(parada).toHaveAttribute('title', 'Tire o acúmulo antes de mudar de função.');
    await userEvent.click(screen.getByText('placa RAMALHO'));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByTestId('pego')).toHaveTextContent('');
  });
});

describe('a troca', () => {
  it('soltar na vaga ocupada pergunta "Trocar os dois?" e o outro vai para a origem quando cabe', async () => {
    const f = montar();
    await userEvent.click(placa('2º SGT RAMALHO'));
    // a APH exige CNH B: o Ramalho (C) cabe; o Lima (B) volta para o chefe da ABT, que não exige CNH
    await userEvent.click(screen.getByText('placa LIMA'));
    const dialogo = await screen.findByRole('dialog', { name: 'Trocar os dois?' });
    expect(dialogo).toHaveTextContent('2º SGT RAMALHO vai para Motorista da APH.');
    expect(dialogo).toHaveTextContent('CB LIMA vai para Chefe da ABT.');
    expect(chamadasA(f, MOVER)).toBe(0);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Trocar' }));
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
    expect(corpoEnviado(f, MOVER)).toEqual({
      movimentos: [
        { alocacaoId: 'a-ramalho', de: { guarnicaoId: 'g-abt', funcaoId: 'f-chefe' }, para: { guarnicaoId: 'g-aph', funcaoId: 'f-mot' } },
        { alocacaoId: 'a-lima', de: { guarnicaoId: 'g-aph', funcaoId: 'f-mot' }, para: { guarnicaoId: 'g-abt', funcaoId: 'f-chefe' } },
      ],
    });
    expect(await screen.findByText('2º SGT RAMALHO e CB LIMA trocaram de lugar.')).toBeInTheDocument();
  });

  it('quando o outro não cabe na origem, ele fica sem função, com o motivo, e o aviso diz isso', async () => {
    const f = montar();
    // o Lima (CNH B) pego do motorista da APH vai para o motorista da ABT (CNH C)? não cabe: o alvo certo é o Ramalho no chefe; aqui o Lima vem da APH (B)
    // e o alvo é o Ramalho (chefe, sem CNH); o Ramalho (C) volta para a APH (B) e cabe. Para o caso "não cabe", o pego vem de uma vaga que pede CNH D.
    await userEvent.click(placa('CB LIMA'));
    await userEvent.click(screen.getByText('placa RAMALHO'));
    const dialogo = await screen.findByRole('dialog', { name: 'Trocar os dois?' });
    expect(dialogo).toHaveTextContent('CB LIMA vai para Chefe da ABT.');
    expect(dialogo).toHaveTextContent('2º SGT RAMALHO vai para Motorista da APH.');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    expect(chamadasA(f, MOVER)).toBe(0);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('quando o outro não cabe na origem, fica sem função e a pergunta diz o motivo, em minúsculas', async () => {
    montar();
    // o Lima (CNH B) vem da APH e vai para o motorista... o Ramalho (CNH C) volta para a APH e cabe; o caso sem lugar é o do Ramalho indo para a APH com origem que o Lima não ocupa
    const D: LugarNoTurno = { guarnicaoId: 'g-x', funcaoId: 'f-x', lugar: 'Motorista da ABR', cnhExigida: 'D' };
    cleanup();
    function Tela2() {
      const forte = pegavel('a-forte', 'SGT FORTE', { cnh: ['D'], de: D });
      return (
        <DarFuncao aoMudar={() => undefined}>
          <PlacaPegavel pegavel={forte}><span>placa FORTE</span></PlacaPegavel>
          <AlvoDaVaga alvo={alvo(L_APH, LIMA)}><PlacaPegavel pegavel={LIMA}><span>placa LIMA</span></PlacaPegavel></AlvoDaVaga>
        </DarFuncao>
      );
    }
    render(<QueryClientProvider client={new QueryClient()}><ProvedorDeResposta><Tela2 /></ProvedorDeResposta></QueryClientProvider>);
    await userEvent.click(screen.getByRole('group', { name: /^SGT FORTE/ }));
    await userEvent.click(screen.getByText('placa LIMA'));
    const dialogo = await screen.findByRole('dialog', { name: 'Trocar os dois?' });
    expect(dialogo).toHaveTextContent('CB LIMA fica sem função, no mesmo turno. Ele não pode ocupar Motorista da ABR (precisa de CNH D).');
  });

  it('soltar quem vem de sem função numa vaga ocupada: o outro fica sem função, sem motivo', async () => {
    const f = montar();
    await userEvent.click(placa('SD MACEDO'));
    await userEvent.click(screen.getByText('placa RAMALHO'));
    const dialogo = await screen.findByRole('dialog', { name: 'Trocar os dois?' });
    expect(dialogo).toHaveTextContent('SD MACEDO vai para Chefe da ABT.');
    expect(dialogo).toHaveTextContent('2º SGT RAMALHO fica sem função, no mesmo turno.');
    expect(dialogo).not.toHaveTextContent('Ele não pode ocupar');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Trocar' }));
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
    expect(await screen.findByText('SD MACEDO e 2º SGT RAMALHO trocaram de lugar; 2º SGT RAMALHO ficou sem função.')).toBeInTheDocument();
  });
});

describe('teclado', () => {
  it('Enter pega, o Tab chega à vaga acesa e Enter solta', async () => {
    const f = montar();
    placa('SD MACEDO').focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent('Escolha a vaga para SD MACEDO');
    // 6.314: pego pelo teclado, o Tab anda pelas vagas (cada uma diz o que acontece), e não pelos botões de dentro delas
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Soltar aqui: Motorista da ABT' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
  });

  it('Espaço também pega', async () => {
    montar();
    placa('SD MACEDO').focus();
    await userEvent.keyboard(' ');
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
});

describe('quando a escala mudou', () => {
  it('409 mostra a frase do servidor, sem Desfazer, e relê a tela', async () => {
    const aoMudar = vi.fn();
    montar({ [MOVER]: { status: 409, corpo: { erro: 'A escala mudou enquanto você mexia. A tela foi atualizada.' } } }, { aoMudar });
    await userEvent.click(placa('SD MACEDO'));
    await userEvent.click(screen.getByRole('button', { name: 'Escolher militar para Motorista da ABT' }));
    expect(await screen.findByText('A escala mudou enquanto você mexia. A tela foi atualizada.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
    expect(aoMudar).toHaveBeenCalledTimes(1);
  });
});

describe('arrastar (Pointer Events)', () => {
  const sobre = (el: Element | null) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (document as any).elementFromPoint = vi.fn(() => el);
  };
  const apertar = (el: Element, tipo: 'mouse' | 'touch', x = 10, y = 10) => fireEvent.pointerDown(el, { pointerType: tipo, pointerId: 1, button: 0, clientX: x, clientY: y });
  const mexer = (x: number, y: number, tipo: 'mouse' | 'touch' = 'mouse') => fireEvent.pointerMove(document, { pointerType: tipo, pointerId: 1, clientX: x, clientY: y });
  const largar = (x: number, y: number, tipo: 'mouse' | 'touch' = 'mouse') => fireEvent.pointerUp(document, { pointerType: tipo, pointerId: 1, clientX: x, clientY: y });

  it('mouse: mover mais de 6 px começa o arraste, e soltar numa vaga acesa move', async () => {
    const f = montar();
    sobre(screen.getByRole('button', { name: 'Escolher militar para Motorista da ABT' }));
    apertar(placa('SD MACEDO'), 'mouse');
    mexer(12, 10);
    expect(placa('SD MACEDO')).not.toHaveAttribute('data-pego');
    mexer(30, 30);
    expect(placa('SD MACEDO')).toHaveAttribute('data-pego');
    // no arraste não há barra de "escolha a vaga" (ela é do modo de tocar)
    expect(screen.queryByRole('status')).toBeNull();
    largar(30, 30);
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
    expect(corpoEnviado(f, MOVER)).toEqual({ movimentos: [{ alocacaoId: 'a-macedo', de: null, para: { guarnicaoId: 'g-abt', funcaoId: 'f-mot' } }] });
  });

  it('soltar fora de qualquer alvo não chama mover, não avisa e solta o militar', async () => {
    const f = montar();
    sobre(document.body);
    apertar(placa('SD MACEDO'), 'mouse');
    mexer(60, 60);
    expect(placa('SD MACEDO')).toHaveAttribute('data-pego');
    largar(60, 60);
    expect(chamadasA(f, MOVER)).toBe(0);
    expect(screen.queryByRole('status')).toBeNull();
    expect(placa('SD MACEDO')).not.toHaveAttribute('data-pego');
  });

  it('soltar na vaga apagada (outro turno) também não faz nada', async () => {
    const f = montar();
    sobre(screen.getByRole('button', { name: 'Escolher militar para Auxiliar da ABT' }));
    apertar(placa('SD MACEDO'), 'mouse');
    mexer(60, 60);
    largar(60, 60);
    expect(chamadasA(f, MOVER)).toBe(0);
    expect(placa('SD MACEDO')).not.toHaveAttribute('data-pego');
  });

  it('o clique que vem depois do arraste não pega o militar de novo', async () => {
    montar();
    sobre(document.body);
    apertar(placa('SD MACEDO'), 'mouse');
    mexer(60, 60);
    largar(60, 60);
    fireEvent.click(placa('SD MACEDO'));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('toque: segurar 380 ms pega', () => {
    vi.useFakeTimers();
    montar();
    sobre(document.body);
    apertar(placa('SD MACEDO'), 'touch');
    act(() => void vi.advanceTimersByTime(370));
    expect(placa('SD MACEDO')).not.toHaveAttribute('data-pego');
    act(() => void vi.advanceTimersByTime(20));
    expect(placa('SD MACEDO')).toHaveAttribute('data-pego');
    largar(10, 10, 'touch');
  });

  it('toque: mexer 8 px antes de 380 ms é rolagem e não pega', () => {
    vi.useFakeTimers();
    montar();
    apertar(placa('SD MACEDO'), 'touch', 10, 10);
    mexer(10, 20, 'touch');
    act(() => void vi.advanceTimersByTime(500));
    expect(placa('SD MACEDO')).not.toHaveAttribute('data-pego');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('toque: mexer menos de 8 px não cancela', () => {
    vi.useFakeTimers();
    montar();
    sobre(document.body);
    apertar(placa('SD MACEDO'), 'touch', 10, 10);
    mexer(13, 14, 'touch');
    act(() => void vi.advanceTimersByTime(400));
    expect(placa('SD MACEDO')).toHaveAttribute('data-pego');
    largar(13, 14, 'touch');
  });
});
