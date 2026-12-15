import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { estiloDaCor, precisaDeBorda } from '@/lib/cores';

// 6.208 (item 195): a cor do serviço é a do cadastro nos dois temas; quando ela quase se confunde com o fundo do painel, entra uma borda fina.
const CLARO = '#FFFFFF';
const ESCURO = '#161C22';

describe('a borda fina da cor do serviço (6.208)', () => {
  it('entra quando o contraste com o fundo é menor que 3', () => {
    expect(precisaDeBorda('#1B2A4A', ESCURO)).toBe(true);
    expect(precisaDeBorda('#1B2A4A', CLARO)).toBe(false);
    expect(precisaDeBorda('#F2E28A', CLARO)).toBe(true);
    expect(precisaDeBorda('#F2E28A', ESCURO)).toBe(false);
    expect(precisaDeBorda('#2F8F5B', CLARO)).toBe(false);
    expect(precisaDeBorda('#2F8F5B', ESCURO)).toBe(false);
  });

  it('o estilo da cor leva a marca do tema em que ela some, e nenhuma quando não some em nenhum', () => {
    expect(estiloDaCor('#1B2A4A')).toHaveProperty(['--anel-no-escuro'], '1');
    expect(estiloDaCor('#1B2A4A')).not.toHaveProperty(['--anel-no-claro']);
    expect(estiloDaCor('#F2E28A')).toHaveProperty(['--anel-no-claro'], '1');
    expect(estiloDaCor('#F2E28A')).not.toHaveProperty(['--anel-no-escuro']);
    expect(Object.keys(estiloDaCor('#2F8F5B'))).toEqual(['backgroundColor', 'color']);
  });

  it('o anel tem a menor prioridade: qualquer anel, contorno de seleção ou sombra do próprio elemento vale mais que ele', () => {
    const css = readFileSync(join(process.cwd(), 'src', 'estilo.css'), 'utf8').replace(/\r\n/g, '\n');
    // dentro de `@layer base` (abaixo das classes do Tailwind e das regras sem camada, como `.escolha-sai`) e com o peso do seletor zerado no claro
    expect(css).toMatch(/@layer base \{\n {2}:where\(\[style\*='--anel-no-claro'\]\) \{/);
    expect(css).toMatch(/:root\[data-tema='escuro'\] :where\(\[style\*='--anel-no-escuro'\]\)/);
    expect(css.match(/(?<!:where\()\[style\*='--anel/g)).toBeNull();
  });
});
