import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// 6.208.1 (item 195): a tela inicial clara. O jsdom não calcula cores: a conferência é no código, e as fotos conferem o resultado (a tabela "O claro na tela inicial" do mockup temas).
const ler = (caminho: string) => readFileSync(join(process.cwd(), 'src', ...caminho.split('/')), 'utf8').replace(/\r\n/g, '\n');
const css = () => ler('estilo-inicio-v5.css');
const claro = () => /:root\[data-inicial='clara'\] \{([^}]*)\}/.exec(css())![1]!;

describe('a tela inicial clara: as cores da tabela do mockup', () => {
  it('os tons da tela inicial passam aos das telas internas, só enquanto ela está montada', () => {
    for (const par of ['--color-casco: #FFFFFF', '--color-casco2: #F3F5F8', '--color-casco3: #E4E8EE', '--color-falta: #8A5A00', '--color-ok: #24693F', '--color-limao: #1C2430', '--color-prata: #7D8A9C', '--brasa-forte: #D9480F']) {
      expect(claro(), par).toContain(`${par};`);
    }
    expect(claro()).toContain('color-scheme: light;');
  });

  it('o bloco em evidência: contorno laranja de 2,5 px, fundo de brasa clara, anel e arte na brasa forte; sem movimento, 3,5 px', () => {
    const c = css();
    expect(c).toMatch(/\[data-inicial='clara'\] \.v5-carta\.evid \.fundo \{[^}]*linear-gradient\(180deg, #FFF3E8, #FFE2CC\)[^}]*inset 0 0 0 2\.5px var\(--brasa-forte\)/);
    expect(c).toMatch(/\[data-inicial='clara'\] \.v5-carta\.evid \.anel \{[^}]*var\(--brasa-forte\)/);
    expect(c).toMatch(/\[data-inicial='clara'\] \.v5-carta\.evid\.calmo \.fundo \{[^}]*inset 0 0 0 3\.5px var\(--brasa-forte\)/);
  });

  it('o fogo no claro: as mesmas partículas, sem a mistura de luz, pintadas mais densas, com o contorno laranja', () => {
    const c = css();
    expect(c).toMatch(/\[data-inicial='clara'\] \.v5-carta \.fogo-dentro \{[^}]*mix-blend-mode: normal/);
    expect(c).toMatch(/\[data-inicial='clara'\] :is\(\.v5-painel, \.v5-carta\) \.fogo-fora \{[^}]*drop-shadow\(0 0 1\.5px #D9480F\)/);
  });

  it('o alto da coluna em evidência (Missões e Publicações) leva o fundo de brasa clara', () => {
    expect(css()).toMatch(/\[data-inicial='clara'\] \.v5-painel\.evid > section \{[^}]*var\(--brasa-forte\)[^}]*#FFE9D9/);
  });

  it('o bloco do módulo: a arte fica, sob um véu claro, com o texto escuro', () => {
    const c = css();
    expect(c).toMatch(/\[data-inicial='clara'\] \.v5-carta \.fundo \{[^}]*color-mix\(in srgb, var\(--tom\) 30%, #fff\), #fff 78%/);
    expect(c).toMatch(/\[data-inicial='clara'\] \.v5-carta \.fundo::after \{[^}]*rgba\(255, 255, 255, \.94\)/);
    expect(c).toMatch(/\[data-inicial='clara'\] \.v5-carta \{[^}]*color: var\(--color-tinta\)/);
  });

  it('a marca "Sua função" no bloco: fundo branco e texto escuro, como na prancha', () => {
    expect(ler('componentes/inicio/CartaDoModulo.tsx')).toMatch(/v5-marca[^"]*bg-black\/45/);
    expect(css()).toMatch(/\.v5-carta \.txt small\.v5-marca \{[^}]*rgba\(255, 255, 255, \.86\)[^}]*color: var\(--color-tinta\)/);
  });

  it('o selo "Em evidência até" continua em texto branco sobre o vermelho do claro', () => {
    expect(css()).toMatch(/\.v5-evid-tag \{[^}]*background: var\(--color-sinal, #E2483A\)[^}]*color: #fff/);
  });
});

describe('o que não clareia com a tela inicial', () => {
  it('a faixa refletiva tem as cores fixas do refletivo (limão e prata), e não as dos tons da inicial, que no claro escurecem', () => {
    const base = ler('estilo.css');
    expect(base).toMatch(/--color-refletivo: #C8EE3C;/);
    expect(base).toMatch(/--color-refletivo-prata: #C9CED4;/);
    const faixa = /\.faixa-refletiva \{[^}]*\}[\s\S]*?\.faixa-acesa \{[^}]*\}/.exec(base)![0];
    expect(faixa).not.toMatch(/--color-limao|--color-prata/);
    expect(faixa).toMatch(/--color-refletivo/);
  });

  it('a carta da enquete (os Destaques) continua escura na tela inicial clara', () => {
    const bloco = /\[data-inicial='clara'\] \.enq-tile \{([^}]*)\}/.exec(css())![1]!;
    for (const par of ['--color-casco: #161C22', '--color-superficie: #161C22', '--color-tinta: #EEF1F4', '--color-limao: #C8EE3C']) expect(bloco, par).toContain(`${par};`);
  });

  it('o mapa das unidades: ladrilhos sem o escurecimento e o nome do ponto sobre branco', () => {
    expect(css()).toMatch(/\[data-inicial='clara'\] \.mapa-das-unidades \.leaflet-tile-pane \{[^}]*filter: none/);
    expect(css()).toMatch(/\[data-inicial='clara'\] \.pino-no-mapa b \{[^}]*rgba\(255, 255, 255, \.95\)/);
  });

  it('a camada de entrada no módulo e a arte dela têm as cores escuras fixas, e não as dos tons da inicial', () => {
    expect(ler('componentes/inicio/EntradaNoModulo.tsx')).not.toMatch(/bg-casco/);
    expect(ler('componentes/inicio/EntradaNoModulo.tsx')).toMatch(/bg-camada/);
    expect(ler('estilo.css')).toMatch(/--color-camada: #161C22;/);
  });
});
