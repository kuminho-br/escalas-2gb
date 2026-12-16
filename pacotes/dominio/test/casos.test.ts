// Reproduz os casos gravados do protótipo (casos/<funcao_>.json) contra o motor em TypeScript.
// funcao_ do protótipo = export funcao de src/index.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as dominio from '../src/index.ts';

const pastaCasos = join(import.meta.dirname, '..', '..', '..', 'casos');
const catalogo = JSON.parse(readFileSync(join(pastaCasos, 'catalogo.json'), 'utf8')) as Record<string, string[]>;

type Caso = { teste: string; entrada: unknown[]; saida?: unknown; erro?: string };
const exportado = (funcao: string) => (dominio as Record<string, unknown>)[funcao.replace(/_$/, '')];

const pendentes: string[] = [];
for (const [modulo, funcoes] of Object.entries(catalogo)) {
  describe(modulo, () => {
    for (const funcao of funcoes) {
      const fn = exportado(funcao);
      if (typeof fn !== 'function') {
        pendentes.push(funcao);
        it.todo(funcao);
        continue;
      }
      const { casos } = JSON.parse(readFileSync(join(pastaCasos, `${funcao}.json`), 'utf8')) as { casos: Caso[] };
      if (!casos.length) {
        it.skip(`${funcao}: sem casos gravados (tem teste próprio)`);
        continue;
      }
      describe(funcao, () => {
        casos.forEach((caso, n) => {
          it(`${caso.teste} #${n}`, () => {
            const entrada = structuredClone(caso.entrada);
            if (caso.erro !== undefined) {
              // a mensagem tem de ser a mesma, inteira (não basta conter o texto)
              let mensagem: string | undefined;
              try {
                fn(...entrada);
              } catch (e) {
                mensagem = (e as Error).message;
              }
              expect(mensagem).toBe(caso.erro);
              return;
            }
            const saida = fn(...entrada);
            expect(saida === undefined ? undefined : JSON.parse(JSON.stringify(saida))).toStrictEqual(caso.saida);
          });
        });
      });
    }
  });
}

it('toda função do catálogo tem port', () => {
  expect(pendentes).toEqual([]);
});

// 6.226: o que faria este arquivo passar com o motor (ou os casos) quebrado
describe('os casos gravados são conferidos de verdade', () => {
  const nomes = Object.values(catalogo).flat();
  const doDisco = readdirSync(pastaCasos).filter((f) => f.endsWith('.json') && f !== 'catalogo.json').map((f) => f.replace(/\.json$/, ''));

  it('todo arquivo de caso está no catálogo (arquivo fora dele nunca rodaria) e todo item do catálogo tem arquivo', () => {
    expect(doDisco.filter((f) => !nomes.includes(f))).toEqual([]);
    expect(nomes.filter((f) => !doDisco.includes(f))).toEqual([]);
  });

  it('todo caso diz o que esperar: uma saída ou um erro (sem isso, undefined == undefined passaria)', () => {
    const sem: string[] = [];
    for (const funcao of nomes) {
      const { casos } = JSON.parse(readFileSync(join(pastaCasos, `${funcao}.json`), 'utf8')) as { casos: Caso[] };
      casos.forEach((c, n) => {
        if (!('saida' in c) && c.erro === undefined) sem.push(`${funcao} #${n}`);
      });
    }
    expect(sem).toEqual([]);
  });

  it('só a novaBaseGuarnicao_ fica sem casos gravados (tem teste próprio em guarnicao.test.ts); nenhuma outra função perdeu os seus', () => {
    const vazias = nomes.filter((f) => (JSON.parse(readFileSync(join(pastaCasos, `${f}.json`), 'utf8')) as { casos: Caso[] }).casos.length === 0);
    expect(vazias).toEqual(['novaBaseGuarnicao_']);
  });
});
