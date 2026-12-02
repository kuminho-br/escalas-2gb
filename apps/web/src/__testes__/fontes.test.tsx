import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// 6.102.1: os testes não carregam o main.tsx, e um nome de fonte errado só apareceria no servidor ou no build. Cada pacote de fonte mapeia os arquivos do seu jeito.
describe('as fontes do site', () => {
  const principal = readFileSync(join(process.cwd(), 'src', 'main.tsx'), 'utf8');
  const fontes = [...principal.matchAll(/import '(@fontsource\/[^']+)';/g)].map((m) => m[1]!);
  const resolver = createRequire(join(process.cwd(), 'src', 'main.tsx'));

  it('cada fonte importada existe no pacote', () => {
    expect(fontes.length).toBeGreaterThanOrEqual(6);
    for (const f of fontes) expect(() => expect(existsSync(resolver.resolve(f))).toBe(true), f).not.toThrow();
  });
});
