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
});
