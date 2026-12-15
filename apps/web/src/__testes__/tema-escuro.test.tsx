import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// 6.102.1: a tela inicial é escura, e o que abre por cima dela também. As peças que punham branco sobre a `tinta` (que no escuro é clara) precisam
// acompanhar o tema. O jsdom não calcula as cores: a conferência é no código, e as fotos conferem o resultado.
const ler = (caminho: string) => readFileSync(join(process.cwd(), 'src', ...caminho.split('/')), 'utf8');

describe('o que aparece sobre a tela escura (6.102.1)', () => {
  // o bloco das cores do tema escuro (com os finais de linha do Windows ou não)
  const escuro = () => /:root\[data-tema='escuro'\] \{([^}]*)\}/.exec(ler('estilo.css'))![1]!;

  it('o aviso de que deu certo escreve na cor do fundo dos quadros, e não em branco fixo', () => {
    const codigo = ler('componentes/resposta/ProvedorDeResposta.tsx');
    expect(codigo).not.toMatch(/bg-tinta text-white/);
    expect(codigo).toMatch(/bg-tinta text-superficie/);
    expect(codigo).not.toMatch(/focus-visible:outline-white|hover:bg-white/);
  });

  it('o texto selecionado num campo continua legível', () => {
    expect(ler('componentes/ui/input.tsx')).toMatch(/selection:text-superficie/);
    expect(ler('componentes/ui/input.tsx')).not.toMatch(/selection:text-white/);
  });

  it('o véu das janelas escurece nos dois temas', () => {
    expect(ler('componentes/ui/dialog.tsx')).toMatch(/bg-veu\/45/);
    expect(ler('estilo.css')).toMatch(/--color-veu: var\(--color-tinta\);/);
    expect(escuro()).toMatch(/--color-veu: #000000;/);
  });

  it('o visto da caixa marcada é escuro no tema escuro, onde a caixa fica clara', () => {
    expect(escuro()).toMatch(/--marca-de-visto: url\([^)]*stroke='%230E1216'/);
  });

  it('o texto em roxo do Laboratório clareia no tema escuro; a faixa continua roxa', () => {
    expect(ler('laboratorio/FerramentasEmTeste.tsx')).toMatch(/border-laboratorio-texto text-laboratorio-texto/);
    expect(escuro()).toMatch(/--color-laboratorio-texto: #/);
    expect(escuro()).not.toMatch(/--color-laboratorio:/);
  });
});

// 6.208: o escuro vale na tela; o que se imprime sai sempre claro.
describe('o papel sai sempre claro (6.208)', () => {
  it('as cores escuras só valem na tela, e não na impressão', () => {
    const css = ler('estilo.css').replace(/\r\n/g, '\n');
    const inicio = css.indexOf("@media screen {\n  :root[data-tema='escuro'] {");
    expect(inicio).toBeGreaterThan(-1);
    // não há outro bloco de cores escuras fora do @media screen
    expect(css.match(/:root\[data-tema='escuro'\] \{/g)).toHaveLength(1);
  });
});
