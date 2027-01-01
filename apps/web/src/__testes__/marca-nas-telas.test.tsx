import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODULOS, nomeDoModuloNoMenu } from '@/lib/modulos';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 9.3, Tarefa 2: a marca Nexus na tela de entrar, no menu, na barra do topo e no rodapé (o gabarito é docs/telas/refatoracao/marca-nexus/convivencia.html). Nomes fictícios.
const css = readFileSync(join(process.cwd(), 'src', 'estilo.css'), 'utf8');
const bloco = (seletor: string) => {
  const i = css.indexOf(seletor);
  expect(i, `o CSS tem ${seletor}`).toBeGreaterThanOrEqual(0);
  return css.slice(i, css.indexOf('\n}', i));
};

describe.each([
  { rota: '/entrar', nome: 'a tela de entrar' },
  { rota: '/primeiro-acesso', nome: 'o primeiro acesso' },
  { rota: '/esqueci-a-senha', nome: 'o esqueci minha senha' },
])('$nome', ({ rota }) => {
  it('a foto do combate, o brasão do CBMPE, o traço e o Nexus com a frase; sem a foto do quartel, o brasão e o nome do 2º GB', async () => {
    simularApi({ '/api/eu': { status: 401 } });
    abrir(rota);
    const brasao = await screen.findByRole('img', { name: 'Brasão do CBMPE' });
    expect(brasao).toHaveAttribute('src', '/brasao-cbmpe.png');
    const principal = screen.getByRole('main');
    expect(principal.querySelector('.cenario-login__fundo img')).toHaveAttribute('src', '/combate.jpg');
    expect(within(principal).getByText('NEXUS')).toBeInTheDocument();
    expect(within(principal).getByText('Sistema Integrado de Gestão do CBMPE')).toBeInTheDocument();
    expect(principal.querySelector('[data-traco]')).not.toBeNull();
    for (const fora of ['Sistema de Gestão', '2º GB', '2º Grupamento', 'Quartel']) expect(principal).not.toHaveTextContent(fora);
    expect(screen.queryByRole('img', { name: 'Brasão do 2º GB' })).toBeNull();
    expect(principal.querySelector('img[src="/quartel.jpg"]')).toBeNull();
  });

  it('o formulário fica direto sobre a coluna vinho profundo, sem o cartão branco', async () => {
    simularApi({ '/api/eu': { status: 401 } });
    abrir(rota);
    await screen.findByRole('img', { name: 'Brasão do CBMPE' });
    const coluna = screen.getByRole('main').querySelector('.cenario-login__formulario')!;
    expect(coluna).not.toBeNull();
    expect(coluna.querySelector('form')).not.toBeNull();
    expect(coluna.className).not.toContain('bg-superficie');
    expect(screen.getByRole('main').querySelector('.cenario-login__cartao')).toBeNull();
  });
});

describe('o CSS da tela de entrar (decisão 2)', () => {
  it('o vinho profundo é um token novo (#521010) e é o fundo da tela e da coluna', () => {
    expect(css).toMatch(/--color-vinho-profundo:\s*#521010;/);
    expect(bloco('.cenario-login {')).toContain('var(--color-vinho-profundo)');
  });

  it('computador: a foto à esquerda e a coluna de 584 px à direita, com a marca em cima e o formulário embaixo', () => {
    const computador = css.slice(css.indexOf('@media (min-width: 64rem)', css.indexOf('.cenario-login {')));
    expect(computador).toMatch(/grid-template:\s*"foto marca" minmax\(0, 1fr\)\s*"foto formulario" auto\s*\/\s*minmax\(0, 1fr\) 584px/);
    expect(css).toMatch(/\.cenario-login__fundo img\s*{[^}]*object-position:\s*72% 60%/);
  });

  it('celular: a foto em cima, e depois a marca e o formulário', () => {
    const celular = css.slice(css.indexOf('@media (max-width: 63.999rem)', css.indexOf('.cenario-login {')));
    expect(celular).toMatch(/grid-template-rows:\s*minmax\(10rem, 1fr\) auto auto/);
  });

  it('o formulário sobre o vinho profundo: campos e botão brancos, links e erro legíveis (vale nos dois temas)', () => {
    const coluna = bloco('.cenario-login__formulario {');
    expect(coluna).toMatch(/--color-vinho:\s*white/);
    expect(coluna).toMatch(/--color-alerta:\s*var\(--color-alerta-sobre-vinho\)/);
    expect(css).toMatch(/--color-alerta-sobre-vinho:\s*#[0-9A-Fa-f]{6};/);
  });

  it('as fotos do combate estão em public (e o quartel e as boas-vindas ficam: a tela inicial os usa)', () => {
    for (const f of ['combate.jpg', 'combate-sem-jato.jpg', 'quartel.jpg', 'boas-vindas.jpg', 'brasao-cbmpe.png']) expect(existsSync(join(process.cwd(), 'public', f)), f).toBe(true);
  });

  it('9.4.2: o brasão do CBMPE é o PNG de 256 × 248 (paleta de 256 cores com transparência, até 60 KB) e cabe na caixa quadrada da tela de entrar sem esticar', () => {
    const png = readFileSync(join(process.cwd(), 'public', 'brasao-cbmpe.png'));
    expect([png.readUInt32BE(16), png.readUInt32BE(20), png[25]]).toEqual([256, 248, 3]); // largura, altura, tipo de cor 3 (paleta)
    expect(png.includes('tRNS')).toBe(true); // o fundo transparente vem na paleta (sem perda visível; em cores reais o arquivo passaria de 100 KB)
    expect(png.length).toBeLessThanOrEqual(60 * 1024);
    expect(bloco('.cenario-login__conjunta > img {')).toMatch(/object-fit:\s*contain/);
  });
});

describe('o menu', () => {
  it('o nome de cada módulo no menu (decisão 4): só o menu muda, o nome do bloco da tela inicial fica', () => {
    const doMenu = Object.fromEntries(MODULOS.map((m) => [m.id, nomeDoModuloNoMenu(m)]));
    expect(doMenu).toMatchObject({
      escalas: 'Confecção de Escalas',
      visualizacao: 'Ver Escalas',
      peculio: 'Pecúlio',
      'meu-voluntariado': 'Voluntariado',
      instrucoes: 'Instruções',
      ocorrencias: 'Ocorrências',
      'minha-ficha': 'Minha ficha',
      configuracoes: 'Configurações',
    });
    const dosBlocos = Object.fromEntries(MODULOS.map((m) => [m.id, m.nome]));
    expect(dosBlocos).toMatchObject({ escalas: 'Confecção de escalas', visualizacao: 'Visualização de escalas', peculio: 'Pecúlio Digital', 'meu-voluntariado': 'Meu voluntariado' });
  });

  it('no alto, o brasão da unidade, o nome do módulo e "Sistema Nexus"; a unidade sai do menu', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/grade');
    const menu = await screen.findByRole('navigation', { name: 'Navegação principal' });
    const casa = within(menu).getByRole('link', { name: 'Ir para o início' });
    expect(within(casa).getByRole('img', { name: 'Brasão do 2º Grupamento de Bombeiros' })).toHaveAttribute('src', '/brasao-2gb.png');
    expect(within(casa).getByText('Confecção de Escalas')).toBeInTheDocument();
    expect(within(casa).getByText('Sistema Nexus')).toBeInTheDocument();
    expect(casa).not.toHaveTextContent('1ª SB');
  });

  it('recolhido: a letra do nome é de 12 px, em até duas linhas sem cortar, e a segunda linha some', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/grade');
    const menu = await screen.findByRole('navigation', { name: 'Navegação principal' });
    await userEvent.click(within(menu).getByRole('button', { name: 'Recolher' }));
    const casa = within(menu).getByRole('link', { name: 'Ir para o início' });
    const nome = within(casa).getByText('Confecção de Escalas');
    // o mesmo `b` é cortado com reticências quando aberto e quebra em duas linhas, centrado, quando recolhido
    expect(nome.className).toContain('truncate');
    expect(nome.className).toContain('md:text-center');
    expect(nome.className).toContain('md:text-[12px]');
    expect(nome.className).toContain('md:whitespace-normal');
    expect(nome.className).toContain('md:text-balance');
    expect(within(casa).getByText('Sistema Nexus').className).toContain('md:hidden');
  });
});

describe('a barra do topo e o rodapé', () => {
  it('o Nexus na barra do topo é um link para o início, nas cores do tema', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/');
    const inicio = await screen.findByRole('link', { name: 'Ir para o início' });
    const marca = inicio.querySelector<HTMLElement>('[data-testid="marca-nexus"]')!;
    expect(marca.style.getPropertyValue('--a')).toBe('var(--color-marca-cabo)');
    expect(marca.style.getPropertyValue('--n')).toBe('var(--color-marca-nome)');
  });
});
