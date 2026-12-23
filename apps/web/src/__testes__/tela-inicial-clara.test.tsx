import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTRASTE_MINIMO, razaoDeContraste } from '@/lib/cores';

// 6.208.1 (item 195): a tela inicial clara. O jsdom não calcula cores: a conferência é no código, e as fotos conferem o resultado (a tabela "O claro na tela inicial" do mockup temas).
const ler = (caminho: string) => readFileSync(join(process.cwd(), 'src', ...caminho.split('/')), 'utf8').replace(/\r\n/g, '\n');
const css = () => ler('estilo-inicio-v5.css');
const claro = () => /:root\[data-inicial='clara'\] \{([^}]*)\}/.exec(css())![1]!;

describe('a tela inicial clara: as cores da tabela do mockup', () => {
  // 6.283: as fichas de origem do quadro de Avisos são botões `aria-pressed` dentro do painel; a regra que escurece o texto dos botões do quadro no tema Claro (especificidade maior que a das classes) as deixaria
  // ilegíveis (texto cinza-escuro sobre o vinho da ligada): ela não pode alcançá-las
  it('no tema Claro, a cor dos botões do quadro de Avisos não alcança as fichas de origem (aria-pressed): a ligada segue branca sobre o vinho', () => {
    const c = css();
    expect(c).toMatch(/\[data-painel-de-avisos\] :where\(p, li small, button:not\(\[aria-pressed\]\)\) \{ color: #3F4A58; \}/);
    expect(c).toMatch(/\[data-painel-de-avisos\] button:not\(\[aria-pressed\]\):hover \{ color: var\(--color-tinta\); \}/);
    expect(c).not.toMatch(/\[data-painel-de-avisos\] button:hover/);
  });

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

  it('o selo "Em evidência" continua em texto branco sobre o vermelho do claro', () => {
    expect(css()).toMatch(/\.v5-evid-tag \{[^}]*background: var\(--color-sinal, #E2483A\)[^}]*color: #fff/);
  });
});

describe('o que a revisão apontou: texto sobre o que clareou', () => {
  const claroCss = () => css();
  it('a placa do serviço em andamento: fundo de brasa clara, para o dia e o dia da semana (tinta) se lerem', () => {
    expect(claroCss()).toMatch(/\[data-inicial='clara'\] \.placa-acesa \{[^}]*linear-gradient\(160deg, #FFE9D9/);
  });

  it('as últimas pesquisas e as pílulas: texto escuro e pílula branca sobre o véu claro', () => {
    expect(ler('componentes/inicio/BuscaDaInicial.tsx')).toContain('ultimas-pesquisas');
    expect(claroCss()).toMatch(/\[data-inicial='clara'\] \.ultimas-pesquisas \{[^}]*color: var\(--color-apagado\)/);
    expect(claroCss()).toMatch(/\[data-inicial='clara'\] \.ultimas-pesquisas button \{[^}]*rgba\(255, 255, 255, \.86\)[^}]*color: var\(--color-tinta\)/);
  });

  it('o laranja da brasa escurece (5:1 sobre branco) para o texto; o contador de instruções a ler leva texto branco', () => {
    expect(claroCss()).toMatch(/:root\[data-inicial='clara'\] \{[^}]*--color-brasa: #C2410C;/);
    expect(ler('componentes/instrucoes/AtalhoDeInstrucoes.tsx')).toContain('v5-contador');
    expect(claroCss()).toMatch(/\[data-inicial='clara'\] \.v5-contador \{[^}]*color: #fff/);
  });

  it('o mais um e o ícone de marca d\'água também se leem no claro; o contorno e a sombra só valem para o bloco do módulo', () => {
    expect(claroCss()).toMatch(/\[data-inicial='clara'\] \.v5-carta \.icone-de-fundo \{/);
    expect(claroCss()).toMatch(/\[data-inicial='clara'\] \.v5-carta\.carta-com-contorno:hover/);
    expect(claroCss()).toMatch(/\[data-inicial='clara'\] \[data-faixa-boas-vindas\] \.saudacao-sobre-a-foto \{/);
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

describe('o painel de avisos, translúcido sobre a foto (6.212, prancha dos temas)', () => {
  const regra = (seletor: string) => {
    const i = css().indexOf(seletor);
    expect(i, seletor).toBeGreaterThan(-1);
    return css().slice(i, css().indexOf('}', i));
  };
  const painel = () => regra(":root[data-inicial='clara'] [data-painel-de-avisos] {");
  const foto = () => regra(":root[data-inicial='clara'] .foto-do-painel {");
  const texto = () => regra(":root[data-inicial='clara'] [data-painel-de-avisos] :where(");

  it('o painel fica branco a 82%, com contorno e sombra suaves e desfoque do que há atrás, como na prancha', () => {
    expect(painel()).toMatch(/background: rgba\(255, 255, 255, \.82\)/);
    expect(painel()).toMatch(/border-color: rgba\(28, 36, 48, \.16\)/);
    expect(painel()).toMatch(/box-shadow: 0 6px 18px rgba\(28, 36, 48, \.10\)/);
    expect(painel()).toMatch(/backdrop-filter: blur\(10px\)/);
    expect(css()).toMatch(/\[data-inicial='clara'\] \[data-painel-de-avisos\] li \{[^}]*border-color: rgba\(28, 36, 48, \.12\)/);
  });

  it('a foto mora atrás do painel (a mesma da faixa, sob o véu claro), só no claro', () => {
    expect(ler('componentes/inicio/AltoDaInicial.tsx')).toMatch(/aria-hidden[^>]*foto-do-painel|foto-do-painel[^>]*aria-hidden/);
    expect(css()).toMatch(/\n\.foto-do-painel \{ display: none; \}/);
    expect(foto()).toContain('display: block');
    expect(foto()).toMatch(/linear-gradient\(180deg, rgba\(237, 239, 242, \.30\)/);
    expect(foto()).toContain("url('/boas-vindas.jpg')");
  });

  it('abaixo de 1024 px a foto do painel leva o mesmo véu da foto da faixa (o texto escuro precisa do véu mais forte)', () => {
    const media = css().slice(css().indexOf('@media (max-width: 63.999rem)'));
    const veuDaFaixa = /\.veu-da-foto \{ background: (linear-gradient\(180deg, rgba\(237, 239, 242, \.74\)[^;]*\)); \}/.exec(media)![1]!;
    const regraDaFoto = /:root\[data-inicial='clara'\] \.foto-do-painel \{ background: ([^;]*); \}/.exec(media);
    expect(regraDaFoto, 'a foto do painel no @media').not.toBeNull();
    expect(regraDaFoto![1]).toContain(veuDaFaixa);
    expect(regraDaFoto![1]).toContain("url('/boas-vindas.jpg')");
  });

  it('o texto do painel usa :where: um botão de fundo cheio (especificidade maior) vence a cor do painel', () => {
    expect(css()).toContain("[data-painel-de-avisos] :where(p, li small, button:not([aria-pressed])) { color: #3F4A58; }");
    expect(css()).not.toContain("[data-painel-de-avisos] :is(p, li small, button");
  });

  // O pior caso: um ponto da foto preto (a foto tem pontos pretos), com só o início do véu por cima (o véu clareia mais para baixo). A mistura é feita nos canais sRGB, como o navegador faz.
  const canais = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = (c: number[]) => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!);
  const contraste = (a: number[], b: number[]) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const sobre = (frente: number[], alfa: number, fundo: number[]) => frente.map((c, i) => c * alfa + fundo[i]! * (1 - alfa));

  it('o texto do painel lê com contraste de pelo menos 4,5 sobre a pior foto: texto secundário e botões em #3F4A58, título em tinta', () => {
    const alfaDoPainel = Number(/background: rgba\(255, 255, 255, ([.\d]+)\)/.exec(painel())![1]);
    const alfaDoVeu = Number(/linear-gradient\(180deg, rgba\(237, 239, 242, ([.\d]+)\)/.exec(foto())![1]);
    const fundo = sobre([255, 255, 255], alfaDoPainel, sobre([237, 239, 242], alfaDoVeu, [0, 0, 0]));
    const secundario = /color: (#[0-9A-Fa-f]{6})/.exec(texto())![1]!;
    expect(contraste(canais(secundario), fundo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(canais('#1C2430'), fundo)).toBeGreaterThanOrEqual(4.5);
    // o apagado de antes (#5B6675) não passava: é por isso que o painel o troca
    expect(contraste(canais('#5B6675'), fundo)).toBeLessThan(4.5);
    expect(css()).toMatch(/\[data-inicial='clara'\] \[data-painel-de-avisos\] button:not\(\[aria-pressed\]\):hover \{[^}]*color: var\(--color-tinta\)/);
  });
});

// 6.294 (item 254): no tema escuro, a ficha ligada dos Avisos e das Publicações não é mais o vinho cheio (que some sobre o painel escuro): fica o vinho claro com o texto escuro, como a barra da cota de saldo.
describe('a ficha ligada do mural no tema escuro (6.294)', () => {
  const base = () => ler('estilo.css');
  const regra = () => /:root\[data-tema='escuro'\] \[data-caixas-do-mural\] button\[aria-pressed='true'\] \{([^}]*)\}/.exec(base());

  it('a regra só vale no tema escuro e põe o vinho claro de fundo com o texto escuro', () => {
    const r = regra();
    expect(r).not.toBeNull();
    expect(r![1]).toMatch(/background-color: var\(--color-vinho-texto\);/);
    expect(r![1]).toMatch(/border-color: var\(--color-vinho-texto\);/);
    expect(r![1]).toMatch(/color: var\(--color-fundo\);/);
    // fora do tema escuro nada mexe na ficha ligada: o claro continua branco sobre o vinho
    expect(base().replace(r![0], '')).not.toMatch(/button\[aria-pressed='true'\]/);
    // a regra fica no `@media screen` sem camada: numa `@layer`, ela perderia para as utilidades do Tailwind (bg-vinho, text-white) da ficha
    const antes = base().slice(base().indexOf('@media screen {'), r!.index);
    expect(antes.startsWith('@media screen {')).toBe(true);
    expect(antes).not.toMatch(/@layer/);
    expect(ler('componentes/inicio/CaixasDoMural.tsx')).toMatch(/ligada \? 'border-vinho bg-vinho text-white'/);
  });

  it('o texto escuro sobre o vinho claro do tema escuro se lê (4,5:1 ou mais)', () => {
    const escuro = /:root\[data-tema='escuro'\] \{([^}]*)\}/.exec(base())![1]!;
    const cor = (nome: string) => new RegExp(`${nome}: (#[0-9A-Fa-f]{6});`).exec(escuro)![1]!;
    expect(razaoDeContraste(cor('--color-fundo'), cor('--color-vinho-texto'))).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
  });
});
