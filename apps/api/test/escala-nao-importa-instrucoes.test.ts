import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// 6.284 (acoplamento A01): a escala não depende das Instruções. A função do adjunto de dia mora nas Configurações da escala, e quem a lê é `escala/funcao-do-adjunto.ts`.
// A guarda: nenhum arquivo de `apps/api/src/escala/` importa de `instrucoes/` (o contrário, as Instruções lerem a escala, é permitido).
const PASTA = fileURLToPath(new URL('../src/escala', import.meta.url));
const arquivos = readdirSync(PASTA).filter((n) => n.endsWith('.ts'));

describe('a escala não importa das Instruções', () => {
  it('a busca percorre a pasta da escala', () => {
    expect(arquivos.length).toBeGreaterThan(20);
    expect(arquivos).toContain('funcao-do-adjunto.ts');
  });

  it('nenhum arquivo de escala/ traz um import de ../instrucoes/', () => {
    const achados = arquivos.filter((n) => /from\s+['"]\.\.\/instrucoes\//.test(readFileSync(join(PASTA, n), 'utf-8')));
    expect(achados).toEqual([]);
  });
});
