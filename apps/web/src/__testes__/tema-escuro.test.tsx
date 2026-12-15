import { readdirSync, readFileSync } from 'node:fs';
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

// 6.208: as telas internas no escuro. O jsdom não calcula cores: a conferência é no código, e as fotos conferem o resultado.
describe('as telas internas no escuro (6.208)', () => {
  const css = () => ler('estilo.css').replace(/\r\n/g, '\n');
  const escuro = () => /:root\[data-tema='escuro'\] \{([^}]*)\}/.exec(css())![1]!;

  it('as cores que as telas internas usam têm valor escuro (a tabela "As cores de cada tema" do mockup)', () => {
    for (const [nome, valor] of Object.entries({
      'vinho-texto': '#F29C92', ocupado: '#3A4450', afastado: '#E0A23A', 'selo-acumulo': '#262F39', 'faixa-do-turno': '#222A33',
      analise: '#7DB4EC', aprovado: '#5CC98C', 'aprovado-fundo': '#14281D', fechada: '#131920', decidida: '#131920', ontem: '#5E6976',
    })) expect(escuro(), nome).toContain(`--color-${nome}: ${valor};`);
    expect(escuro()).toContain('--color-realce: #FFFFFF;');
  });

  // as telas de uso geral (menos os testes): o que no escuro ficaria ilegível não pode voltar
  const arquivos = (pasta: string): string[] =>
    readdirSync(join(process.cwd(), 'src', pasta), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? (e.name === '__testes__' ? [] : arquivos(`${pasta}${e.name}/`)) : /\.tsx?$/.test(e.name) ? [`${pasta}${e.name}`] : [],
    );
  const linhas = () => arquivos('').flatMap((a) => ler(a).split(/\r?\n/).map((l, i) => ({ onde: `${a}:${i + 1}`, l })));
  const acha = (quando: (l: string) => boolean) => linhas().filter((x) => quando(x.l)).map((x) => x.onde);

  it('nada escreve em branco fixo sobre um fundo que no escuro é claro (tinta, aprovado)', () => {
    expect(acha((l) => /bg-(tinta|aprovado)(?![-\w/])/.test(l) && /text-white|outline-white/.test(l))).toEqual([]);
  });

  it('o vinho como texto ou traço fino usa o vinho do texto, que clareia no escuro', () => {
    // fica no vinho cheio o que está sobre branco (o item ligado do menu lateral) e a borda do que é um botão cheio de vinho
    const soltos = acha((l) => /(?<![-\w])(text|border(-[trblxy])?|outline|ring|decoration|fill|stroke)-vinho(?!-(texto|escuro))(?![\w])/.test(l) && !/bg-white [^'"]*text-vinho|border-vinho bg-vinho text-white/.test(l));
    expect(soltos).toEqual([]);
  });

  it('a sombra das colunas presas é preta no escuro, e não da cor do texto (mockup `.gg-rola.rolou-e .nome`)', () => {
    expect(escuro()).toContain('--color-sombra-presa: rgb(0 0 0 / 0.9);');
    expect(css().match(/-?7px 0 8px -7px var\(--color-sombra-presa\);/g)).toHaveLength(2);
  });

  it('o contador do filtro marcado das Atualizações não escreve branco sobre a ficha, que no escuro é clara', () => {
    expect(ler('routes/_app/peculio_.atualizacoes.tsx')).not.toMatch(/bg-white|text-white/);
  });

  it('o foco do teclado é verde-limão no escuro também onde a peça pede o contorno ou o anel na cor do texto (mockup `.tm-escuro :focus-visible`)', () => {
    expect(css()).toMatch(/\n {2}:root\[data-tema='escuro'\] :focus-visible \{\n {4}outline-color: var\(--color-limao\);\n {4}--tw-ring-color: var\(--color-limao\);/);
  });

  it('os realces translúcidos usam a cor do realce (preta no claro, branca no escuro)', () => {
    expect(acha((l) => /bg-black\/\[/.test(l))).toEqual([]);
  });
});
