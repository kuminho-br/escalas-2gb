import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// 6.126, visto na conferência com o mockup: no navegador, os dois links da saída do oficial perdiam o sublinhado e a cor, porque `.ti.enq a{color:inherit;text-decoration:none}` (da tela de votar) é mais forte do que
// uma regra de uma classe só. As regras da saída do oficial ficam com o mesmo peso da do `.sair` (`.ti.enq .enq-final .sair`). jsdom não aplica CSS: o teste lê o arquivo.
const css = readFileSync(join(__dirname, '..', 'estilo-enquete.css'), 'utf8');
const regra = (seletor: string) => {
  const i = css.indexOf(`${seletor}{`);
  expect(i, `a regra ${seletor} existe`).toBeGreaterThanOrEqual(0);
  return css.slice(i, css.indexOf('}', i));
};

describe('o estilo da saída do oficial que votou (6.126)', () => {
  it('"Voltar à tela inicial" fica sublinhado e na cor clara, mesmo com a regra de links da tela de votar', () => {
    const volta = regra('.ti.enq .of-saidas .of-volta');
    expect(volta).toContain('text-decoration:underline');
    expect(volta).toContain('text-underline-offset:4px');
    expect(volta).toContain('color:var(--claro)');
    expect(volta).toContain('min-height:44px');
  });

  it('"Ver a votação" é o botão da enquete: branco, sem sublinhado, 48 px e letra de 17 px', () => {
    const ver = regra('.ti.enq .of-saidas .enq-botao');
    expect(ver).toContain('color:#fff');
    expect(ver).toContain('text-decoration:none');
    expect(ver).toContain('min-height:48px');
    expect(ver).toContain('font-size:var(--t17)');
  });

  it('com o mouse em cima, "Voltar à tela inicial" fica branco', () => {
    expect(regra('.ti.enq .of-saidas .of-volta:hover')).toContain('color:#fff');
  });

  // revisão final: o jsdom não roda animação, e o teste da carta só vê a classe `of-recem`; aqui se fixa o que ela liga (conferido no navegador: a barra fica em zero até ~0,5 s e chega ao número de agora
  // por volta de 1,4 s; o ícone sai de 0,4, passa de 1,3 e assenta em 1)
  it('a carta do oficial recém-chegada: a barra enche do zero (0,9 s, depois de 0,5 s) e o ícone acende (0,9 s, depois de 0,4 s)', () => {
    expect(regra('.enq-tile.oficial.of-recem .enq-barra i')).toContain('animation:of-enche .9s .5s cubic-bezier(.2,.8,.2,1) both');
    expect(css).toContain('@keyframes of-enche{from{width:0}}');
    expect(regra('.enq-tile.oficial.of-recem .ic')).toContain('animation:enq-acende .9s .4s cubic-bezier(.3,1.6,.5,1) both');
  });

  it('com menos movimento a saída, a barra e o ícone do oficial não animam', () => {
    const menos = css.slice(css.indexOf('@media (prefers-reduced-motion:reduce)'));
    const desliga = menos.slice(menos.indexOf('.enq-tile.oficial.of-recem .ic'), menos.indexOf('{animation:none}', menos.indexOf('.enq-tile.oficial.of-recem .ic')));
    expect(menos).toContain('.enq.vivo .of-saidas');
    expect(desliga).toContain('.enq-tile.oficial.of-recem .enq-barra i');
  });
});
