import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { rotuloDoDocumento } from '@/lib/documento-pdf';
import { hoje } from '@/lib/meses';

// 6.226: o "hoje" do site é um só, o dia de Recife, qualquer que seja o fuso do navegador.
describe('o ano "deste ano" no nome do documento é o de Recife, e não o do navegador', () => {
  const escala = { tipo: 'escala_do_mes', titulo: 'Escala JES', referencia: '2026-12-01' } as const;

  it('às 01h UTC de 1º de janeiro ainda é 31 de dezembro em Recife: dezembro de 2026 sai sem o ano', () => {
    const agora = new Date('2027-01-01T01:00:00Z');
    expect(hoje(agora)).toBe('2026-12-31');
    expect(rotuloDoDocumento(escala, agora)).toBe('Escala JES · dezembro');
  });

  it('depois da virada em Recife (03h UTC), dezembro de 2026 passa a levar o ano', () => {
    const agora = new Date('2027-01-01T03:00:00Z');
    expect(hoje(agora)).toBe('2027-01-01');
    expect(rotuloDoDocumento(escala, agora)).toBe('Escala JES · dezembro de 2026');
  });
});

// 9.4.3: a virada de 2026 para 2027 quebrou 12 testes no CI. Eles calculavam o ano e o mês de hoje pelo relógio do computador (o CI roda em UTC), e a tela, pelo "hoje" de Recife: das 21h às 24h de Recife o
// teste já via o ano seguinte. O dia de hoje, nos testes, é `hoje()` e `mesAtual()` de `@/lib/meses` (o mesmo da tela); e para rodar a suíte como se fosse outro dia: `HOJE_DE_TESTE=2027-01-01T02:00:00Z TZ=UTC`.
describe('nenhum teste do site calcula o dia de hoje pelo relógio do computador', () => {
  const PASTA = join(process.cwd(), 'src', '__testes__');
  const DO_COMPUTADOR = /new Date\(\)\s*\.\s*get(?:FullYear|Month|Date|Day)\s*\(|new Date\(\)\s*\.\s*toLocale|=\s*new Date\(\);\s*\n?[^\n]*\n?[^\n]*\b\w+\.get(?:FullYear|Month|Date)\s*\(/;

  it('o padrão pega o que quebrou (o ano e o mês do computador) e deixa passar o "hoje" da tela', () => {
    expect(DO_COMPUTADOR.test('const ano = new Date().getFullYear();')).toBe(true);
    expect(DO_COMPUTADOR.test('const d = new Date();\n  return `${d.getFullYear()}-${String(d.getMonth() + 1)}`;')).toBe(true);
    expect(DO_COMPUTADOR.test('const ano = Number(hoje().slice(0, 4));')).toBe(false);
    expect(DO_COMPUTADOR.test("const d = new Date('2027-01-01T00:00:00Z'); d.getUTCFullYear();")).toBe(false);
  });

  it('use hoje() e mesAtual() de @/lib/meses (ou uma data fixa): nenhum arquivo de teste usa getFullYear, getMonth ou getDate do relógio', () => {
    const achados = readdirSync(PASTA)
      .filter((n) => /\.tsx?$/.test(n) && n !== 'hoje-do-site.test.tsx')
      .filter((n) => DO_COMPUTADOR.test(readFileSync(join(PASTA, n), 'utf8')));
    expect(achados).toEqual([]);
  });
});
