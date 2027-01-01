import { render, screen } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MarcaNexus } from '@/componentes/marca/Nexus';
import { NOME_DO_SISTEMA, tituloDaAba } from '@/lib/titulo-da-aba';

// 9.3: a marca Nexus (o símbolo, o mosquetão com o cabo, e o nome) nos três fundos, e o nome do sistema numa constante só.
const estilo = readFileSync(join(__dirname, '..', 'estilo.css'), 'utf8');
/** O valor de um token do tema, no bloco `@theme` (o claro). */
const token = (nome: string) => new RegExp(`--color-${nome}:\\s*([^;]+);`).exec(estilo)?.[1]?.trim();
const cores = (el: Element) => {
  const s = (el as HTMLElement).style;
  return { cabo: s.getPropertyValue('--a'), corpo: s.getPropertyValue('--b'), nome: s.getPropertyValue('--n') };
};

describe('as cores da marca, nos três fundos (decisão 1)', () => {
  it('no fundo claro o cabo é vinho e o mosquetão e o nome são tinta; no vinho, tudo é branco; no escuro, o cabo é brasa, o mosquetão prata e o nome branco', () => {
    expect(token('marca-cabo-claro')).toBe('#8E1B1B');
    expect(token('marca-corpo-claro')).toBe('#1C2430');
    expect(token('marca-nome-claro')).toBe('#1C2430');
    expect(token('marca-escuro-cabo')).toBe('#FF8A3D');
    expect(token('marca-escuro-corpo')).toBe('#C9CED4');
    expect(token('marca-escuro-nome')).toBe('#FFFFFF');
    expect(token('marca-vinho')).toBe('#FFFFFF');
  });

  it('cada fundo liga o símbolo e o nome aos tokens dele', () => {
    const { rerender } = render(<MarcaNexus fundo="claro" mostrarNome />);
    const marca = () => screen.getByTestId('marca-nexus');
    expect(cores(marca())).toEqual({ cabo: 'var(--color-marca-cabo-claro)', corpo: 'var(--color-marca-corpo-claro)', nome: 'var(--color-marca-nome-claro)' });
    rerender(<MarcaNexus fundo="vinho" mostrarNome />);
    expect(cores(marca())).toEqual({ cabo: 'var(--color-marca-vinho)', corpo: 'var(--color-marca-vinho)', nome: 'var(--color-marca-vinho)' });
    rerender(<MarcaNexus fundo="escuro" mostrarNome />);
    expect(cores(marca())).toEqual({ cabo: 'var(--color-marca-escuro-cabo)', corpo: 'var(--color-marca-escuro-corpo)', nome: 'var(--color-marca-escuro-nome)' });
    // "tema": segue o tema da tela (claro no claro, escuro no escuro), pelos tokens que o tema escuro troca
    rerender(<MarcaNexus fundo="tema" mostrarNome />);
    expect(cores(marca())).toEqual({ cabo: 'var(--color-marca-cabo)', corpo: 'var(--color-marca-corpo)', nome: 'var(--color-marca-nome)' });
  });

  it('o tema escuro troca os tokens do "tema" pelos do fundo escuro', () => {
    const escuro = /:root\[data-tema='escuro'\]\s*\{[\s\S]*?--color-marca-cabo:\s*var\(--color-marca-escuro-cabo\);[\s\S]*?--color-marca-corpo:\s*var\(--color-marca-escuro-corpo\);[\s\S]*?--color-marca-nome:\s*var\(--color-marca-escuro-nome\);/;
    expect(estilo).toMatch(escuro);
    expect(token('marca-cabo')).toBe('var(--color-marca-cabo-claro)');
  });
});

describe('o desenho (decisão 1: o cabo liso e o cabo com riscos)', () => {
  const riscos = () => document.querySelector('[data-riscos]');
  it('abaixo de 32 px o cabo é liso, e de 40 px para cima leva os riscos; entre os dois vale o liso', () => {
    for (const [tamanho, comRiscos] of [[16, false], [24, false], [31, false], [32, false], [36, false], [39, false], [40, true], [48, true], [96, true]] as const) {
      const { unmount } = render(<MarcaNexus fundo="claro" tamanho={tamanho} />);
      expect(!!riscos(), `${tamanho} px`).toBe(comRiscos);
      expect(screen.getByTestId('marca-nexus').querySelector('svg')).toHaveAttribute('width', String(tamanho));
      unmount();
    }
  });

  it('o símbolo de 40 px tem o traço da ponta de baixo da corda, à direita do mosquetão, no fim da lista de riscos (9.3.1)', () => {
    render(<MarcaNexus fundo="claro" tamanho={40} />);
    expect(riscos()!.getAttribute('d')).toMatch(/M63\.3 89\.45L56\.7 94\.05$/);
    expect(riscos()).toHaveAttribute('stroke-width', '2');
  });

  it('sem o nome ao lado, o símbolo tem o texto alternativo "Nexus"; com o nome, o desenho é decorativo e o texto "NEXUS" é o nome', () => {
    const { rerender } = render(<MarcaNexus fundo="claro" />);
    expect(screen.getByRole('img', { name: 'Nexus' })).toBeInTheDocument();
    rerender(<MarcaNexus fundo="claro" mostrarNome />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('NEXUS')).toBeInTheDocument();
  });

  it('com a descrição, ela vem embaixo do nome', () => {
    render(<MarcaNexus fundo="vinho" mostrarNome descricao="Sistema Integrado de Gestão do CBMPE" />);
    expect(screen.getByText('Sistema Integrado de Gestão do CBMPE')).toBeInTheDocument();
  });

  it('duas marcas na mesma tela não dividem as máscaras (os ids são só de cada uma)', () => {
    render(<><MarcaNexus fundo="claro" tamanho={48} /><MarcaNexus fundo="escuro" tamanho={48} /></>);
    const ids = [...document.querySelectorAll('mask')].map((m) => m.id);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
  });
});

describe('o nome do sistema', () => {
  it('é Nexus, numa constante só, e o título da aba é "{tela} · Nexus"', () => {
    expect(NOME_DO_SISTEMA).toBe('Nexus');
    expect(tituloDaAba('/militares/abc')).toBe('Militar · Nexus');
    expect(tituloDaAba('/')).toBe('Nexus');
  });
});

describe('a aba do navegador e o ícone do celular (decisão 8)', () => {
  const raiz = join(__dirname, '..', '..');
  const html = readFileSync(join(raiz, 'index.html'), 'utf8');
  it('o título da página é Nexus, e a aba tem o símbolo como ícone', () => {
    expect(html).toContain('<title>Nexus</title>');
    expect(html).toMatch(/<link rel="icon" type="image\/svg\+xml" href="\/icone\.svg"/);
    const icone = readFileSync(join(raiz, 'public', 'icone.svg'), 'utf8');
    // o ícone da aba é o símbolo, com o cabo liso (16 px), nas cores do fundo claro
    expect(icone).toContain('#8E1B1B');
    expect(icone).toContain('#1C2430');
    expect(icone).not.toContain('data-riscos');
  });

  // 9.4: em navegador de tema escuro o ícone claro quase some; o SVG troca as cores como o tema escuro do sistema (`--color-marca-escuro-*`)
  it('o ícone da aba troca as cores no tema escuro do navegador (cabo laranja, mosquetão e trava cinza-claro), e no claro fica como era', () => {
    const icone = readFileSync(join(raiz, 'public', 'icone.svg'), 'utf8');
    const inicio = icone.indexOf('@media (prefers-color-scheme: dark)');
    expect(inicio, 'o @media do tema escuro').toBeGreaterThan(0);
    const escuro = icone.slice(inicio, icone.indexOf('</style>'));
    const claro = icone.slice(0, inicio);
    expect(escuro).toContain(token('marca-escuro-cabo')!);
    expect(escuro).toContain(token('marca-escuro-corpo')!);
    // as cores do claro valem fora do @media; o desenho não leva mais cor literal em atributo (a regra de CSS não ganharia dela)
    expect(claro).toContain(token('marca-cabo-claro')!);
    expect(claro).toContain(token('marca-corpo-claro')!);
    expect(icone).not.toMatch(/\s(stroke|fill)="#(8E1B1B|1C2430)"/);
    expect(icone).toMatch(/class="cabo"/);
    expect(icone).toMatch(/class="corpo"/);
    expect(icone).toMatch(/class="trava"/);
  });

  it('a coluna da tela de entrar é de campos claros (color-scheme: light): o preenchimento automático de um navegador escuro não pinta o campo de escuro', () => {
    const regra = /\.cenario-login__formulario\s*{([^}]*)}/.exec(estilo);
    expect(regra![1]).toMatch(/color-scheme:\s*light/);
  });

  it('o ícone do celular é a marca branca sobre o vinho #8E1B1B', () => {
    expect(html).toMatch(/<link rel="apple-touch-icon" href="\/icone-do-celular\.png"/);
    const celular = readFileSync(join(raiz, 'public', 'icone-do-celular.svg'), 'utf8');
    expect(celular).toMatch(/<rect[^>]*fill="#8E1B1B"/);
    expect(celular).toContain('fill="#FFFFFF"');
  });

  it('o ícone do celular tem o traço da ponta de baixo da corda no fim dos riscos da máscara da corda (9.3.1), e o PNG é 180 × 180 em RGB, sem transparência', () => {
    const celular = readFileSync(join(raiz, 'public', 'icone-do-celular.svg'), 'utf8');
    const mascaraDaCorda = /<mask id="c"[^>]*>(.*?)<\/mask>/s.exec(celular)![1]!;
    const riscos = /<path fill="none" stroke="black" stroke-width="2" d="([^"]*)"\/>/.exec(mascaraDaCorda)![1]!;
    expect(riscos).toMatch(/M63\.3 89\.45L56\.7 94\.05$/);
    // o PNG do iPhone: o transparente vira preto, então o ícone sai com o vinho por baixo, em RGB (tipo de cor 2)
    const png = readFileSync(join(raiz, 'public', 'icone-do-celular.png'));
    expect([png.readUInt32BE(16), png.readUInt32BE(20), png[24], png[25]]).toEqual([180, 180, 8, 2]);
  });
});

// revisão final (Opus): o site só importa o 500 e o 600 da Barlow Semi Condensed; o nome NEXUS pedia 700 e saía em 600
describe('o nome NEXUS em Barlow Semi Condensed 700 (decisão 1)', () => {
  it('a letra da marca é a família própria do peso 700, com o arquivo da fonte que existe no pacote', () => {
    const face = /@font-face\s*{[^}]*font-family:\s*"Barlow Semi Condensed Marca";[^}]*font-weight:\s*700;[^}]*url\('([^']*barlow-semi-condensed-latin-700-normal\.woff2)'\)[^}]*}/.exec(estilo);
    expect(face, 'o @font-face da marca').not.toBeNull();
    expect(existsSync(join(__dirname, '..', face![1]!))).toBe(true);
    render(<MarcaNexus fundo="claro" mostrarNome />);
    const nome = screen.getByText('NEXUS');
    expect(nome.style.fontFamily).toContain('Barlow Semi Condensed Marca');
    expect(nome).toHaveClass('font-bold');
  });
});
