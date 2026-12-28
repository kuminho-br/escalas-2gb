import type { DiaDaEscala, FaixaDoDia } from 'contratos';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
// o Radix devolve o foco num setTimeout(0) quando a lista desmonta: espera uma volta do relógio para provar que ninguém o rouba
const volta = () => new Promise<void>((r) => setTimeout(r, 0));
import { DiaDaEscalaVista } from '@/componentes/escala-do-mes/DiaDaEscala';

// 6.125, Task 3 (escolha 3B do mockup aprovado): os removidos saem do fim do dia. Cada turno com removidos mostra "N removidos" no cabeçalho; ao tocar, a lista abre por cima da tela, sem empurrar os turnos.
// Turno sem removidos não mostra "0 removidos". A lista só faz o que o painel de antes fazia: "Permitir de novo" tira a marca de remoção, e o militar não volta para a vaga agora.
const removido = (id: string, nome: string) => ({ remocaoId: id, militarId: `m-${id}`, nomeGuerra: nome, servico: 'Pronto' });
const faixa = (inicio: string, fim: string, letra: 'A' | 'B' | 'C', removidos: FaixaDoDia['removidos']): FaixaDoDia => ({
  inicio, fim, noturna: inicio >= '20:00', turnos: [{ turnoId: `t-${letra}`, servicoId: 's1', servico: 'Pronto', cor: '#2F8F5B', letra }], guarnicoes: [], semPosto: [], removidos,
});
const dia = (faixas: FaixaDoDia[]): DiaDaEscala => ({ data: '2026-12-01', diaDaSemana: 2, feriado: null, faixas, obrigatoriasVazias: 0, metasAbaixo: [] });
const DUAS = [faixa('08:00', '20:00', 'A', [removido('r1', 'ALVES'), removido('r2', 'CAMPOS')]), faixa('20:00', '08:00', 'B', [])];
const cabecalhoDe = (letra: string) => screen.getByText(letra).closest('[data-cabecalho-do-turno]') as HTMLElement;

describe('os removidos no cabeçalho do turno (6.125, escolha 3B)', () => {
  it('o turno com removidos mostra "N removidos" no cabeçalho, e a lista não aparece fechada', () => {
    render(<DiaDaEscalaVista dia={dia(DUAS)} soVazias={false} aoDesfazer={vi.fn()} />);
    const botao = within(cabecalhoDe('A')).getByRole('button', { name: '2 removidos' });
    expect(botao).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog')).toBeNull();
    // o painel do fim do dia deixou de existir
    expect(screen.queryByRole('region', { name: 'Removidos' })).toBeNull();
    expect(document.querySelector('[data-removidos]')).toBeNull();
    // e a lista não está no documento escondida: nenhum nome aparece fechado
    expect(screen.queryByText('ALVES')).toBeNull();
  });

  it('um removido só se lê "1 removido"', () => {
    render(<DiaDaEscalaVista dia={dia([faixa('08:00', '20:00', 'A', [removido('r1', 'ALVES')])])} soVazias={false} aoDesfazer={vi.fn()} />);
    expect(screen.getByRole('button', { name: '1 removido' })).toBeInTheDocument();
  });

  it('o botão: 24 px, sem borda, fundo e texto de etiqueta neutra, com o ícone de fora e a seta para baixo', () => {
    render(<DiaDaEscalaVista dia={dia(DUAS)} soVazias={false} aoDesfazer={vi.fn()} />);
    const botao = screen.getByRole('button', { name: '2 removidos' });
    expect(botao).toHaveClass('h-6', 'rounded-controle', 'border-transparent', 'bg-passa', 'text-apagado', 'text-apoio', 'font-medium');
    expect(botao).toHaveClass('hover:border-encaixe', 'hover:text-tinta', 'data-[state=open]:border-encaixe', 'data-[state=open]:text-tinta');
    expect(botao.querySelectorAll('svg')).toHaveLength(2);
    for (const icone of botao.querySelectorAll('svg')) expect(icone.getAttribute('aria-hidden')).toBe('true');
  });

  it('o turno sem removidos não mostra "0 removidos" nem botão nenhum no cabeçalho', () => {
    render(<DiaDaEscalaVista dia={dia(DUAS)} soVazias={false} aoDesfazer={vi.fn()} />);
    expect(within(cabecalhoDe('B')).queryByRole('button')).toBeNull();
    expect(screen.queryByText(/0 removidos/)).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('o dia sem nenhum removido não tem nada de removidos', () => {
    render(<DiaDaEscalaVista dia={dia([faixa('08:00', '20:00', 'A', []), faixa('20:00', '08:00', 'B', [])])} soVazias={false} aoDesfazer={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText(/removido/)).toBeNull();
  });

  it('ao tocar, a lista abre por cima, com o título do turno, um nome por linha, o "Permitir de novo" e a ajuda', async () => {
    render(<DiaDaEscalaVista dia={dia(DUAS)} soVazias={false} aoDesfazer={vi.fn()} />);
    const botao = screen.getByRole('button', { name: '2 removidos' });
    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-expanded', 'true');
    const lista = await screen.findByRole('dialog', { name: 'Removidos das 8h às 20h' });
    // por cima da tela: fora do dia, na sobreposição, com a sombra de "por cima" e acima dos cartões
    expect(screen.getByRole('region', { name: 'Dia 1' }).contains(lista)).toBe(false);
    expect(lista).toHaveClass('z-50', 'shadow-por-cima', 'rounded-controle', 'border-linha', 'bg-superficie');
    expect(lista).toHaveClass('min-w-55', 'max-w-70');
    expect(within(lista).getByText('Removidos das 8h às 20h')).toHaveClass('font-cond', 'font-semibold');
    expect(within(lista).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['ALVESPermitir de novo', 'CAMPOSPermitir de novo']);
    expect(within(lista).getByRole('button', { name: 'Permitir de novo ALVES neste turno' })).toHaveAttribute('title', 'Tira a marca de remoção: a pré-escala poderá escalar este militar neste turno de novo. Ele não volta para a vaga agora.');
    expect(within(lista).getByText('Quem foi tirado deste turno não volta quando a pré-escala é gerada de novo.')).toBeInTheDocument();
  });

  it('sem poder alterar (só consulta), a lista mostra os nomes e não oferece o "Permitir de novo"', async () => {
    render(<DiaDaEscalaVista dia={dia(DUAS)} soVazias={false} />);
    await userEvent.click(screen.getByRole('button', { name: '2 removidos' }));
    const lista = await screen.findByRole('dialog');
    expect(within(lista).getByText('ALVES')).toBeInTheDocument();
    expect(within(lista).queryByRole('button')).toBeNull();
  });

  it('a lista fecha com Esc, e o foco volta ao botão "N removidos"', async () => {
    render(<DiaDaEscalaVista dia={dia(DUAS)} soVazias={false} aoDesfazer={vi.fn()} />);
    const botao = screen.getByRole('button', { name: '2 removidos' });
    await userEvent.click(botao);
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(botao).toHaveFocus();
    expect(botao).toHaveAttribute('aria-expanded', 'false');
  });

  it('um clique fora fecha a lista, e só uma fica aberta por vez (abrir a de outro turno fecha a primeira)', async () => {
    const duas = dia([faixa('08:00', '20:00', 'A', [removido('r1', 'ALVES')]), faixa('20:00', '08:00', 'B', [removido('r2', 'LEITE')])]);
    render(<DiaDaEscalaVista dia={duas} soVazias={false} aoDesfazer={vi.fn()} />);
    await userEvent.click(within(cabecalhoDe('A')).getByRole('button', { name: '1 removido' }));
    expect(await screen.findByRole('dialog', { name: 'Removidos das 8h às 20h' })).toBeInTheDocument();
    await userEvent.click(within(cabecalhoDe('B')).getByRole('button', { name: '1 removido' }));
    expect(await screen.findByRole('dialog', { name: 'Removidos das 20h às 8h' })).toBeInTheDocument();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    await userEvent.click(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // o "Permitir de novo" faz o mesmo de antes (a rota manda o DELETE) e diz de quem e de que turno se trata, para o aviso curto da tela
  it('"Permitir de novo" avisa a tela com a remoção, o nome e o horário do turno', async () => {
    const aoDesfazer = vi.fn();
    render(<DiaDaEscalaVista dia={dia(DUAS)} soVazias={false} aoDesfazer={aoDesfazer} />);
    await userEvent.click(screen.getByRole('button', { name: '2 removidos' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Permitir de novo CAMPOS neste turno' }));
    expect(aoDesfazer).toHaveBeenCalledWith('r2', { nomeGuerra: 'CAMPOS', horario: '8h às 20h' });
  });

  // a tela relê os dados depois do "Permitir de novo": o número no botão baixa, e no último o botão some
  function ComRelida({ aoDesfazer }: { aoDesfazer: (id: string) => void }) {
    const [removidos, setRemovidos] = useState([removido('r1', 'ALVES'), removido('r2', 'CAMPOS')]);
    return <DiaDaEscalaVista dia={dia([faixa('08:00', '20:00', 'A', removidos), faixa('20:00', '08:00', 'B', [])])} soVazias={false} aoDesfazer={(id) => { aoDesfazer(id); setRemovidos((r) => r.filter((x) => x.remocaoId !== id)); }} />;
  }
  it('depois do "Permitir de novo" o número baixa, e a lista segue aberta com quem sobrou', async () => {
    render(<ComRelida aoDesfazer={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: '2 removidos' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Permitir de novo ALVES neste turno' }));
    expect(await screen.findByRole('button', { name: '1 removido' })).toBeInTheDocument();
    const lista = screen.getByRole('dialog');
    expect(within(lista).queryByText('ALVES')).toBeNull();
    expect(within(lista).getByText('CAMPOS')).toBeInTheDocument();
  });

  it('no último "Permitir de novo" o botão some, a lista fecha, e o foco vai para o cabeçalho do turno (não se perde)', async () => {
    render(<ComRelida aoDesfazer={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: '2 removidos' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Permitir de novo ALVES neste turno' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Permitir de novo CAMPOS neste turno' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: /removido/ })).toBeNull();
    await volta();
    expect(cabecalhoDe('A')).toHaveFocus();
  });

  // revisão final: com quem sobrou na lista, o botão clicado sai da tela e o foco ia para o corpo da página; vai para o "Permitir de novo" do vizinho (Review Focus 4: o foco não se perde)
  it('depois do "Permitir de novo" com gente ainda na lista, o foco vai para o "Permitir de novo" do vizinho', async () => {
    render(<ComRelida aoDesfazer={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: '2 removidos' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Permitir de novo ALVES neste turno' }));
    await volta();
    expect(await screen.findByRole('button', { name: 'Permitir de novo CAMPOS neste turno' })).toHaveFocus();
  });

  it('o foco que o componente devolve não rola a página (preventScroll)', async () => {
    const foco = vi.spyOn(HTMLElement.prototype, 'focus');
    const { rerender } = render(<DiaDaEscalaVista dia={dia(DUAS)} soVazias={false} aoDesfazer={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: '2 removidos' }));
    await screen.findByRole('dialog');
    foco.mockClear();
    rerender(<DiaDaEscalaVista dia={dia([faixa('08:00', '20:00', 'A', []), faixa('20:00', '08:00', 'B', [])])} soVazias={false} aoDesfazer={vi.fn()} />);
    const doCabecalho = foco.mock.calls.filter((_, i) => foco.mock.contexts[i] === cabecalhoDe('A'));
    expect(doCabecalho.length).toBeGreaterThan(0);
    for (const chamada of doCabecalho) expect(chamada[0]).toEqual({ preventScroll: true });
    foco.mockRestore();
  });

  it('o dia que recebe o foco por código mostra o contorno só para quem usa o teclado (focus-visible)', () => {
    render(<DiaDaEscalaVista dia={dia(DUAS)} soVazias={false} />);
    expect(screen.getByRole('region', { name: 'Dia 1' })).toHaveClass('focus:outline-none', 'focus-visible:outline-2', 'focus-visible:outline-tinta');
  });

  // Review Focus 4: a lista está aberta e a tela se mexe (a pré-escala é gerada de novo e o turno fica sem removidos, ou o turno muda): a lista fecha e o foco não se perde
  it('Review Focus 4: a lista aberta e o turno fica sem removidos (a pré-escala foi gerada de novo): fecha, e o foco vai para o cabeçalho', async () => {
    const { rerender } = render(<DiaDaEscalaVista dia={dia(DUAS)} soVazias={false} aoDesfazer={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: '2 removidos' }));
    await screen.findByRole('dialog');
    rerender(<DiaDaEscalaVista dia={dia([faixa('08:00', '20:00', 'A', []), faixa('20:00', '08:00', 'B', [])])} soVazias={false} aoDesfazer={vi.fn()} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    await volta();
    expect(cabecalhoDe('A')).toHaveFocus();
  });

  it('Review Focus 4: a lista aberta e o turno muda de horário (o turno de antes some): fecha, e o foco vai para o dia', async () => {
    const { rerender } = render(<DiaDaEscalaVista dia={dia(DUAS)} soVazias={false} aoDesfazer={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: '2 removidos' }));
    await screen.findByRole('dialog');
    rerender(<DiaDaEscalaVista dia={dia([faixa('07:00', '19:00', 'A', [removido('r1', 'ALVES')]), faixa('19:00', '07:00', 'B', [])])} soVazias={false} aoDesfazer={vi.fn()} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    await volta();
    expect(document.body).not.toHaveFocus();
    expect(screen.getByRole('region', { name: 'Dia 1' })).toHaveFocus();
  });

  it('a lista aberta em outro turno não se mexe quando o turno ao lado muda', async () => {
    const { rerender } = render(<DiaDaEscalaVista dia={dia([faixa('08:00', '20:00', 'A', [removido('r1', 'ALVES')]), faixa('20:00', '08:00', 'B', [removido('r2', 'LEITE')])])} soVazias={false} aoDesfazer={vi.fn()} />);
    await userEvent.click(within(cabecalhoDe('A')).getByRole('button', { name: '1 removido' }));
    await screen.findByRole('dialog');
    rerender(<DiaDaEscalaVista dia={dia([faixa('08:00', '20:00', 'A', [removido('r1', 'ALVES')]), faixa('20:00', '08:00', 'B', [])])} soVazias={false} aoDesfazer={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Removidos das 8h às 20h' })).toBeInTheDocument();
  });
});
