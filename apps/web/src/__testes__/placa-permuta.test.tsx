import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Placa } from '@/componentes/Placa';

// 6.125, Task 1 (escolha 1A do mockup aprovado, docs/telas/refatoracao/escala-do-mes/aprovada.html): na permuta, quem saiu fica em cima da placa, com o selo "Saiu" e o nome riscado, separado por uma
// linha tracejada de quem assume, que fica embaixo. Só a aparência: a permuta autorizada e as travas são as de antes.
const MOURA = { patente: 'SD', nome: 'MOURA', matricula: '000207-7', servico: { nome: 'Pronto', cor: '#2F8F5B' } };
const PERMUTA = { deixou: 'SD LIMA', numero: '12/2026' };
const ACOES = [{ rotulo: 'Remover da vaga' as const, aoEscolher: () => {} }];
const ordemNaTela = (el: HTMLElement) => Number([...el.classList].find((c) => c.startsWith('order-'))?.slice(6));
const linhaDe = (texto: string) => screen.getByText(texto).closest('[data-linha]') as HTMLElement;
const saiuDe = () => document.querySelector('[data-permuta-de]') as HTMLElement;

describe('a permuta na placa (6.125, escolha 1A)', () => {
  it('a permuta põe quem saiu acima, com o selo "Saiu" e o nome riscado', () => {
    render(<Placa {...MOURA} permuta={PERMUTA} />);
    const saiu = saiuDe();
    // acima de tudo na tela (a ordem no documento, que é a de leitura, não muda)
    expect(saiu).toHaveClass('order-first');
    for (const t of ['SD', 'MOURA', '000207-7']) expect(ordemNaTela(linhaDe(t))).toBeGreaterThan(0);
    // o selo "Saiu", com o ícone da troca, e o nome de quem saiu riscado e apagado
    const selo = within(saiu).getByText('Saiu').closest('[data-selo-saiu]') as HTMLElement;
    expect(selo.querySelector('svg')).not.toBeNull();
    // 17 px de altura (entrelinha de 15 px + 1 px de cada lado), como no mockup
    expect(selo).toHaveClass('bg-passa', 'font-medium', 'leading-3.75', 'py-px');
    expect(within(saiu).getByText('SD LIMA').tagName).toBe('S');
    expect(within(saiu).getByText('SD LIMA')).toHaveClass('decoration-1');
    expect(saiu).toHaveClass('text-apagado');
    // o número da permuta fica na dica
    expect(saiu).toHaveAttribute('title', 'Permuta nº 12/2026');
  });

  it('quem assume aparece abaixo, separado por uma linha tracejada', () => {
    render(<Placa {...MOURA} permuta={PERMUTA} />);
    const linha = document.querySelector('[data-divisoria]') as HTMLElement;
    // 1 px tracejado na cor das linhas, logo depois de quem saiu e antes de quem assume (3 px em cima, 2 px embaixo)
    expect(linha).toHaveClass('border-t', 'border-dashed', 'border-linha', 'h-0', 'mt-[3px]', 'mb-0.5');
    expect(linha).toHaveAttribute('aria-hidden', 'true');
    expect(saiuDe()).toHaveClass('order-first');
    expect(linha).toHaveClass('order-[-9998]');
    // começa 11 px antes do texto (onde a faixa do serviço acaba) e vai até o fim da linha
    expect(linha).toHaveClass('-ml-[11px]', 'basis-full', 'grow');
    // quem assume é uma placa comum: patente, nome e matrícula, nesta ordem, todos depois de quem saiu
    expect([linhaDe('SD'), linhaDe('MOURA'), linhaDe('000207-7')].map(ordemNaTela)).toEqual([1, 4, 5]);
  });

  it('a dica da placa diz no lugar de quem o militar está, com o número da permuta', () => {
    render(<Placa {...MOURA} permuta={PERMUTA} />);
    expect(document.querySelector('[data-placa]')).toHaveAttribute('title', 'SD MOURA, 000207-7, Pronto, no lugar de SD LIMA (permuta nº 12/2026)');
  });

  it('a dica sem o número da permuta diz só no lugar de quem', () => {
    render(<Placa {...MOURA} permuta={{ deixou: 'SD LIMA' }} />);
    expect(document.querySelector('[data-placa]')).toHaveAttribute('title', 'SD MOURA, 000207-7, Pronto, no lugar de SD LIMA');
  });

  it('com as ações, os três pontinhos ficam na linha de quem saiu: a patente não reserva altura nem folga para eles', () => {
    render(<Placa {...MOURA} servico={{ nome: 'JES', cor: '#6E56A8' }} permuta={PERMUTA} acoes={ACOES} />);
    expect(saiuDe()).toHaveClass('min-h-7', 'pr-7');
    // a linha da patente baixa de 28 para 22 px, e o serviço não guarda folga para os pontinhos
    expect(linhaDe('SD')).not.toHaveClass('min-h-7');
    expect(linhaDe('SD')).toHaveClass('min-h-5.5');
    expect(linhaDe('JES')).not.toHaveClass('mr-7');
    // e o selo do serviço vai até o fim da linha, como no mockup
    expect(linhaDe('JES')).toHaveClass('mr-0');
  });

  it('sem a permuta, a placa é a de sempre: nenhum selo "Saiu" e a patente guarda o lugar dos três pontinhos', () => {
    render(<Placa {...MOURA} servico={{ nome: 'JES', cor: '#6E56A8' }} acoes={ACOES} />);
    expect(saiuDe()).toBeNull();
    expect(screen.queryByText('Saiu')).toBeNull();
    expect(linhaDe('SD')).toHaveClass('min-h-7');
    expect(linhaDe('JES')).toHaveClass('mr-7');
  });

  it('o leitor de tela lê a permuta depois do nome, com a palavra "Permuta" antes do selo', () => {
    render(<Placa {...MOURA} permuta={PERMUTA} />);
    const saiu = saiuDe();
    expect(saiu.textContent).toBe('Permuta:SaiuSD LIMA');
    expect(screen.getByText('MOURA').compareDocumentPosition(saiu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(saiu.compareDocumentPosition(screen.getByText('000207-7')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('o nome de quem saiu comprido quebra entre as palavras, sem reticências, e a linha cresce para baixo', () => {
    render(<div style={{ width: '9rem' }}><Placa {...MOURA} permuta={{ deixou: 'ALBUQUERQUE DE VASCONCELOS' }} /></div>);
    const saiu = saiuDe();
    expect(saiu).toHaveClass('flex-wrap');
    expect(saiu.getAttribute('class')).not.toMatch(/\btruncate\b|text-ellipsis|line-clamp/);
    expect(screen.getByText('ALBUQUERQUE DE VASCONCELOS')).toHaveClass('break-words');
  });

  // Review Focus 1: a vaga ficou vazia depois da troca. A API manda a permuta junto de quem ocupa o lugar, então a placa sem ninguém não chega pela tela; a placa, porém, não pode quebrar nem
  // desenhar uma linha tracejada para nada.
  // revisão final: no trecho de 2 horas da linha do tempo (55 px a 390 px) o selo "Saiu" (uns 53 px) era cortado pela placa ("⇄ Sa"); abaixo de 14 rem fica só o ⇄ (a palavra continua para o leitor de tela)
  it('na placa estreita (servicoSoSeAmplo) o selo "Saiu" mostra só o ⇄ abaixo de 14 rem, e a palavra volta quando a placa é larga', () => {
    render(<Placa {...MOURA} permuta={PERMUTA} servicoSoSeAmplo />);
    const selo = saiuDe().querySelector('[data-selo-saiu]') as HTMLElement;
    expect(selo.querySelector('svg')).not.toBeNull();
    expect(within(selo).getByText('Saiu')).toHaveClass('hidden', '@min-[14rem]:inline');
    // o leitor de tela continua ouvindo a permuta e quem saiu
    expect(saiuDe().textContent).toBe('Permuta:SaiuSD LIMA');
    expect(within(saiuDe()).getByText('SD LIMA').tagName).toBe('S');
  });

  it('na placa de sempre a palavra "Saiu" não depende da largura', () => {
    render(<Placa {...MOURA} permuta={PERMUTA} />);
    expect(within(saiuDe()).getByText('Saiu')).not.toHaveClass('hidden');
  });

  it('Review Focus 1: a permuta sem quem assume mostra só quem saiu, sem linha tracejada e sem erro', () => {
    render(<Placa patente="" nome="" permuta={PERMUTA} />);
    const saiu = saiuDe();
    expect(within(saiu).getByText('Saiu')).toBeInTheDocument();
    expect(within(saiu).getByText('SD LIMA').tagName).toBe('S');
    expect(document.querySelector('[data-divisoria]')).toBeNull();
    expect(document.querySelectorAll('[data-linha]')).toHaveLength(1);
  });
});
