import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CartaoDaGuarnicao, FuncaoDoCartao } from '@/componentes/CartaoDaGuarnicao';
import { Encaixe } from '@/componentes/Encaixe';
import { Placa } from '@/componentes/Placa';

// Entrega 6.20, Task 3: a placa, o encaixe e o cartão da guarnição (docs/superpowers/specs/2026-11-23-sistema-de-estilo-design.md, "Placa, encaixe e cartão").
const ALFA = { patente: 'SD', nome: 'ALFA', matricula: '100001-1' };

describe('Placa', () => {
  // 6.112 (item 124): uma informação por linha, de cima para baixo: a patente (com o serviço e os três pontinhos), a permuta, o nome e a matrícula. A ordem de leitura (o documento) é patente,
  // nome, permuta, matrícula e serviço; a ordem na tela vem das classes `order-*` (jsdom não desenha)
  const COMPLETA = {
    ...ALFA, servico: { nome: 'Diária de reforço', cor: '#C97A00' }, permuta: { deixou: 'CB SOUZA', numero: '12/2026' }, acoes: [{ rotulo: 'Remover da vaga' as const, aoEscolher: () => {} }],
  };
  const ordemNaTela = (el: HTMLElement) => Number([...el.classList].find((c) => c.startsWith('order-'))?.slice(6));
  const linhaDe = (texto: string) => screen.getByText(texto).closest('[data-linha]') as HTMLElement;
  const antes = (a: Node, b: Node) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

  // 6.125 (escolha 1A): quem saiu passa para cima de tudo (`order-first`, com a linha tracejada embaixo), e quem assume vem como numa placa comum
  it('as linhas, de cima para baixo: quem saiu, patente e serviço, o nome e a matrícula', () => {
    render(<Placa {...COMPLETA} antesDaMatricula={<span>saldo</span>} />);
    const [patente, servico, permuta, nome, matricula] = ['SD', 'Diária de reforço', 'CB SOUZA', 'ALFA', '100001-1'].map(linhaDe) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
    expect(permuta).toHaveClass('order-first');
    expect([patente, servico, nome, matricula].map(ordemNaTela)).toEqual([1, 2, 4, 5]);
    // permuta, nome e matrícula ocupam cada um a sua linha; a patente e o serviço dividem a primeira (o serviço à direita, e desce se não couber)
    for (const l of [permuta, nome, matricula]) expect(l).toHaveClass('basis-full');
    for (const l of [patente, servico]) expect(l).not.toHaveClass('basis-full');
    expect(servico).toHaveClass('ml-auto');
    expect(screen.getByText('ALFA').closest('[data-linhas]')).toHaveClass('flex-wrap');
    // a barra do saldo vem na linha da matrícula, antes dela
    expect(within(matricula).getByText('saldo')).toBeInTheDocument();
    expect(antes(within(matricula).getByText('saldo'), within(matricula).getByText('100001-1'))).toBe(true);
  });

  it('a permuta mostra só quem estava no lugar, riscado e claro, com o ⇄ antes e a dica; quem vai tirar o serviço é a linha do nome', () => {
    render(<Placa {...COMPLETA} />);
    const permuta = document.querySelector('[data-permuta-de]') as HTMLElement;
    expect(permuta).toHaveAttribute('title', 'Permuta nº 12/2026');
    expect(permuta).toHaveClass('text-apagado');
    expect(permuta.querySelector('svg')).not.toBeNull();
    expect(within(permuta).getByText('CB SOUZA').tagName).toBe('S');
    expect(permuta.textContent).toBe('Permuta:SaiuCB SOUZA');
  });

  // visto no trecho de 2 horas da linha do tempo (55 px a 390 px): o ⇄ ao lado, numa coluna, deixava o nome riscado com uma ou duas letras por linha
  it('o ⇄ vai dentro do selo "Saiu", que não encolhe, e o nome riscado quebra e usa a largura toda da linha', () => {
    render(<Placa {...COMPLETA} />);
    const permuta = document.querySelector('[data-permuta-de]') as HTMLElement;
    expect(permuta).toHaveClass('flex-wrap', 'basis-full');
    expect(permuta.querySelector('[data-selo-saiu] svg')).toHaveClass('shrink-0');
    expect(within(permuta).getByText('CB SOUZA')).toHaveClass('min-w-0', 'break-words');
  });

  // com a permuta, os três pontinhos ficam na linha de quem saiu (placa-permuta.test.tsx); aqui, a placa comum
  it('os três pontinhos ficam na linha da patente, na ponta direita, e o serviço não passa por baixo deles', () => {
    render(<Placa {...COMPLETA} permuta={undefined} />);
    const acoes = screen.getByRole('button', { name: 'Ações de ALFA' });
    expect(acoes).toHaveClass('absolute', 'right-0.5', 'top-0.5', 'size-7');
    // revisão final: a 2 px da borda e com a placa cortando o que sai dela, o contorno de foco por fora sumia em cima e à direita: ele vai por dentro do botão
    expect(acoes).toHaveClass('focus-visible:-outline-offset-2');
    expect(linhaDe('SD')).toHaveClass('min-h-7');
    expect(linhaDe('Diária de reforço')).toHaveClass('mr-7');
  });

  // visto na conferência: no Efetivo por dia (sem ações), o serviço encostava na borda direita da placa
  it('sem ações, o serviço guarda uma folga da borda direita', () => {
    render(<Placa {...ALFA} servico={{ nome: 'JES', cor: '#6E56A8' }} />);
    expect(linhaDe('JES')).toHaveClass('mr-1');
    expect(linhaDe('JES')).not.toHaveClass('mr-7');
  });

  it('o leitor de tela lê patente, nome, permuta, matrícula e serviço (Review Focus 4)', () => {
    render(<Placa {...COMPLETA} />);
    const [patente, nome, permuta, matricula, servico] = ['SD', 'ALFA', 'CB SOUZA', '100001-1', 'Diária de reforço'].map((t) => screen.getByText(t)) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
    expect([antes(patente, nome), antes(nome, permuta), antes(permuta, matricula), antes(matricula, servico)]).toEqual([true, true, true, true]);
  });

  it('nada é cortado com reticências, e o nome comprido quebra entre as palavras: 25 letras numa placa de 9 rem (Review Focus 1)', () => {
    const comprido = 'ALBUQUERQUE DE VASCONCELOS';
    render(<div style={{ width: '9rem' }}><Placa {...COMPLETA} nome={comprido} servico={{ nome: 'Diária de reforço operacional', cor: '#C97A00' }} extra={<span>CNH A, B, C, D, E</span>} /></div>);
    const placa = document.querySelector('[data-placa]') as HTMLElement;
    expect([placa, ...placa.querySelectorAll('*')].filter((e) => /\btruncate\b|text-ellipsis|line-clamp/.test(e.getAttribute('class') ?? ''))).toEqual([]);
    const nome = screen.getByText(comprido);
    expect(nome).toHaveClass('break-words');
    expect(nome.getAttribute('class')).not.toContain('overflow-wrap:anywhere');
    // a placa cresce para baixo: a altura é a do conteúdo
    expect(placa).toHaveClass('min-h-(--altura-controle)');
    expect(placa).not.toHaveClass('h-(--altura-controle)');
    for (const t of ['SD', 'CB SOUZA', '100001-1', 'CNH A, B, C, D, E', 'Diária de reforço operacional']) expect(screen.getByText(t)).toBeInTheDocument();
  });

  // 6.125: o acúmulo ganhou o selo cinza do canto de baixo (na linha da matrícula) e deixou o serviço e a cota onde estavam: no selo do canto de cima
  it('com permuta, acúmulo e cota de saldo ao mesmo tempo, as linhas, o serviço e o "2/6" aparecem (Review Focus 2)', () => {
    render(<Placa {...COMPLETA} acumulaCom="Chefe ABT" antesDaMatricula={<span>saldo</span>} depoisDoServico={<span>2/6</span>} />);
    const doServico = linhaDe('Diária de reforço');
    expect(within(doServico).getByText('2/6')).toBeInTheDocument();
    expect(doServico).not.toHaveTextContent('acumula');
    expect(within(linhaDe('100001-1')).getByText('Chefe ABT')).toBeInTheDocument();
    for (const t of ['SD', 'CB SOUZA', 'ALFA', '100001-1', 'saldo']) expect(screen.getByText(t)).toBeInTheDocument();
  });

  it('o extra e a nota de quem usa têm cada um a sua linha, depois da matrícula', () => {
    render(<Placa {...ALFA} extra={<span>CNH D</span>} nota="vem do dia 30" />);
    const [extra, nota] = [linhaDe('CNH D'), linhaDe('vem do dia 30')];
    expect([ordemNaTela(extra), ordemNaTela(nota)]).toEqual([6, 7]);
    expect(extra).toHaveClass('basis-full');
    expect(nota).toHaveClass('basis-full');
  });

  // 6.125 (escolha 2B): o serviço está sempre no selo do canto de cima, o Pronto também (antes a placa o calava)
  it('mostra a patente (13 px, apagado, peso 500) e o nome (15 px estreita); o nome do serviço sempre, o Pronto também', () => {
    const { rerender } = render(<Placa {...ALFA} servico={{ nome: 'Pronto', cor: '#2F8F5B' }} />);
    expect(screen.getByText('SD')).toHaveClass('text-apoio', 'font-medium', 'text-apagado');
    expect(screen.getByText('ALFA')).toHaveClass('font-cond', 'text-corpo', 'font-semibold');
    expect(screen.getByText('Pronto')).toBeInTheDocument();
    rerender(<Placa {...ALFA} servico={{ nome: 'JES', cor: '#6E56A8' }} />);
    expect(screen.getByText('JES').closest('[data-selo-servico]')).toHaveClass('text-apoio', 'font-medium', 'text-tinta');
  });

  it('a faixa do serviço tem 5 px e a cor do cadastro; a placa tem altura de controle, borda linha, raio de controle e sombra apoiada', () => {
    render(<Placa {...ALFA} servico={{ nome: 'JES', cor: '#6E56A8' }} />);
    const placa = document.querySelector('[data-placa]') as HTMLElement;
    expect(placa).toHaveClass('min-h-(--altura-controle)', 'rounded-controle', 'border-linha', 'shadow-apoiada', 'bg-superficie');
    const faixa = placa.querySelector('[data-faixa-servico]') as HTMLElement;
    expect(faixa).toHaveClass('w-[5px]');
    expect(faixa.style.backgroundColor).toBe('rgb(110, 86, 168)');
  });

  it('P5 negada: a matrícula continua visível na linha da guarnição; a dica traz patente, nome, matrícula e serviço', () => {
    render(<Placa {...ALFA} servico={{ nome: 'JES', cor: '#6E56A8' }} />);
    expect(screen.getByText('100001-1').closest('[data-linha]')).toHaveClass('text-apoio', 'text-apagado');
    expect(document.querySelector('[data-placa]')).toHaveAttribute('title', 'SD ALFA, 100001-1, JES');
  });

  it('o botão das ações (três pontos) está sempre à mostra e abre "Trocar militar" e "Remover da vaga"', async () => {
    const trocar = vi.fn();
    const remover = vi.fn();
    render(
      <Placa
        {...ALFA}
        acoes={[
          { rotulo: 'Trocar militar', aoEscolher: trocar },
          { rotulo: 'Remover da vaga', aoEscolher: remover },
        ]}
      />,
    );
    const botao = screen.getByRole('button', { name: 'Ações de ALFA' });
    expect(botao).toHaveClass('size-7', 'text-apagado', 'hover:text-tinta');
    await userEvent.click(botao);
    const itens = screen.getAllByRole('menuitem').map((i) => i.textContent);
    expect(itens).toEqual(['Trocar militar', 'Remover da vaga']);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remover da vaga' }));
    expect(remover).toHaveBeenCalledTimes(1);
    expect(trocar).not.toHaveBeenCalled();
  });

  it('Esc fecha o menu e devolve o foco ao botão das ações (Review Focus 4)', async () => {
    render(<Placa {...ALFA} acoes={[{ rotulo: 'Remover da vaga', aoEscolher: () => {} }]} />);
    const botao = screen.getByRole('button', { name: 'Ações de ALFA' });
    await userEvent.click(botao);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    // o menu devolve o foco ao botão depois de fechar (o Radix usa um setTimeout): espera, como no teste da confirmação
    await waitFor(() => expect(botao).toHaveFocus());
  });

  it('sem ações, a placa não tem botão; o rótulo das ações pode vir de quem usa', () => {
    const { rerender } = render(<Placa {...ALFA} />);
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<Placa {...ALFA} acoes={[{ rotulo: 'Remover do turno', aoEscolher: () => {} }]} rotuloDasAcoes="Ações de ALFA em ABT" />);
    expect(screen.getByRole('button', { name: 'Ações de ALFA em ABT' })).toBeInTheDocument();
  });

  it('escolhida: borda e contorno de 1 px tinta; choque: borda alerta, ícone e a frase embaixo', () => {
    const { rerender } = render(<Placa {...ALFA} estado="escolhida" />);
    expect(document.querySelector('[data-placa]')).toHaveClass('border-tinta', 'ring-1', 'ring-tinta');
    rerender(<Placa {...ALFA} estado="choque" choque="Já está em ABT no mesmo horário." />);
    const placa = document.querySelector('[data-placa]') as HTMLElement;
    expect(placa).toHaveClass('border-alerta', 'ring-1', 'ring-alerta');
    const frase = screen.getByText('Já está em ABT no mesmo horário.');
    expect(frase).toHaveClass('text-apoio', 'font-medium', 'text-alerta');
    expect(frase.querySelector('svg')).not.toBeNull();
    expect(placa).toHaveAccessibleDescription('Já está em ABT no mesmo horário.');
  });

  it('com aoClicar a placa inteira é um botão (o trecho da linha do tempo), sem o menu', async () => {
    const aoClicar = vi.fn();
    render(<Placa {...ALFA} aoClicar={aoClicar} rotuloAcessivel="Motorista: SD ALFA, 8h às 20h, Pronto" />);
    await userEvent.click(screen.getByRole('button', { name: 'Motorista: SD ALFA, 8h às 20h, Pronto' }));
    expect(aoClicar).toHaveBeenCalledTimes(1);
  });
});

describe('Encaixe', () => {
  it('o obrigatório tem a caixa da placa, fundo de pendência, borda tracejada de 1,5 px e o texto "Escolher militar"', () => {
    render(<Encaixe obrigatorio aoEscolher={() => {}} rotuloAcessivel="Escolher militar para Chefe de ABT" />);
    const botao = screen.getByRole('button', { name: 'Escolher militar para Chefe de ABT' });
    expect(botao).toHaveClass('h-(--altura-controle)', 'rounded-controle', 'bg-pendencia-fundo', 'border-dashed', 'border-pendencia', 'text-pendencia', 'font-medium', 'border-[1.5px]');
    expect(botao).toHaveTextContent('Escolher militar');
    expect(botao).toHaveAttribute('data-obrigatoria');
    expect(botao.querySelector('svg')).not.toBeNull();
  });

  it('o opcional não tem fundo, a borda tracejada é de 1 px encaixe, o texto é apagado e diz "Vaga opcional"', () => {
    render(<Encaixe obrigatorio={false} aoEscolher={() => {}} rotuloAcessivel="Escolher militar para Chefe de ABT" />);
    const botao = screen.getByRole('button', { name: 'Escolher militar para Chefe de ABT' });
    expect(botao).toHaveClass('border-dashed', 'border-encaixe', 'text-apagado', 'font-normal', 'hover:bg-superficie', 'hover:border-solid', 'hover:border-tinta', 'hover:text-tinta');
    expect(botao).not.toHaveClass('bg-pendencia-fundo');
    expect(botao).not.toHaveAttribute('data-obrigatoria');
    expect(botao).toHaveTextContent('Vaga opcional');
  });

  it('com o mouse, o tracejado vira linha cheia', () => {
    render(<Encaixe obrigatorio aoEscolher={() => {}} rotuloAcessivel="x" />);
    expect(screen.getByRole('button', { name: 'x' })).toHaveClass('hover:border-solid');
  });

  it('sem como escolher (consulta), é só um aviso: nada para clicar', () => {
    render(<Encaixe obrigatorio />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Vaga livre')).toBeInTheDocument();
  });

  it('clicar escolhe', async () => {
    const aoEscolher = vi.fn();
    render(<Encaixe obrigatorio aoEscolher={aoEscolher} rotuloAcessivel="x" />);
    await userEvent.click(screen.getByRole('button', { name: 'x' }));
    expect(aoEscolher).toHaveBeenCalledTimes(1);
  });
});

describe('Cartão da guarnição', () => {
  it('junta a equipe: fundo superfície, borda linha, raio de superfície; o nome em 17 px estreita e a viatura em 13 px apagado', () => {
    render(
      <CartaoDaGuarnicao nome="ABT" viatura="ABT-01" faltam={0}>
        <p>conteúdo</p>
      </CartaoDaGuarnicao>,
    );
    const cartao = document.querySelector('[data-cartao]') as HTMLElement;
    expect(cartao).toHaveClass('rounded-superficie', 'border-linha', 'bg-superficie', 'p-3', 'pb-3.5');
    expect(screen.getByRole('heading', { name: 'ABT' })).toHaveClass('font-cond', 'text-nome', 'font-semibold');
    expect(screen.getByText('ABT-01')).toHaveClass('text-apoio', 'text-apagado');
    expect(screen.getByText('conteúdo')).toBeInTheDocument();
  });

  it('diz "Falta 1" ou "Faltam N" numa etiqueta de falta; completa tem o visto cinza com "Completa" para leitor de tela', () => {
    const { rerender } = render(<CartaoDaGuarnicao nome="ABT" faltam={1} frases="Falta 1 Chefe.">x</CartaoDaGuarnicao>);
    expect(screen.getByText('Falta 1').closest('[data-etiqueta]')).toHaveClass('text-pendencia', 'bg-pendencia-fundo');
    expect(screen.getByRole('img', { name: 'Falta 1 Chefe.' })).toBeInTheDocument();
    rerender(<CartaoDaGuarnicao nome="ABT" faltam={3}>x</CartaoDaGuarnicao>);
    expect(screen.getByText('Faltam 3')).toBeInTheDocument();
    rerender(<CartaoDaGuarnicao nome="ABT" faltam={0}>x</CartaoDaGuarnicao>);
    const completa = screen.getByRole('img', { name: 'Completa' });
    expect(completa).toHaveClass('text-encaixe');
    expect(screen.queryByText(/Falta/)).toBeNull();
  });

  it('a função tem o rótulo numa coluna de 72 px (nome em 13 px, peso 500; a CNH embaixo, apagado) e os lugares em coluna, a 6 px; com menos de 340 px o rótulo sobe', () => {
    render(
      <CartaoDaGuarnicao nome="ABT" faltam={0}>
        <FuncaoDoCartao nome="Motorista" cnh="D">
          <Placa {...ALFA} />
          <Placa patente="CB" nome="BRAVO" matricula="100002-2" />
        </FuncaoDoCartao>
      </CartaoDaGuarnicao>,
    );
    const funcao = document.querySelector('[data-funcao-do-cartao]') as HTMLElement;
    expect(funcao).toHaveClass('grid-cols-[4.5rem_minmax(0,1fr)]', '@max-[21.25rem]:grid-cols-[minmax(0,1fr)]');
    expect(document.querySelector('[data-cartao]')).toHaveClass('@container');
    expect(within(funcao).getByText('Motorista')).toHaveClass('text-apoio', 'font-medium');
    expect(within(funcao).getByText('CNH D')).toHaveClass('text-apoio', 'text-apagado');
    expect(funcao.querySelector('[data-lugares]')).toHaveClass('gap-1.5');
  });
});
