// 6.299: o que o script `levantar-heranca` faz, separado dele para o teste rodar no banco de teste: lê (só leitura), monta o relatório e grava o arquivo no caminho dado.
import { writeFile } from 'node:fs/promises';
import type { Banco } from '../banco/banco.ts';
import { levantarEmLeitura, type Levantamento } from './levantamento.ts';
import { relatorioDoLevantamento } from './relatorio.ts';

export const SAIDA_PADRAO = 'levantamento-heranca.md';

/** Os argumentos da linha de comando: `--saida <arquivo.md>` (padrão `levantamento-heranca.md`, na pasta atual) e `--esquema <nome>` (padrão `public`; o espelho do Laboratório é `laboratorio`). */
export function argumentosDoLevantamento(argv: string[]): { saida: string; esquema: string } {
  const valor = (nome: string, padrao: string) => {
    const i = argv.indexOf(nome);
    if (i < 0) return padrao;
    const v = argv[i + 1];
    if (!v || v.startsWith('--')) throw new Error(`Falta o valor de ${nome}.`);
    return v;
  };
  const conhecidos = new Set(['--saida', '--esquema']);
  const desconhecido = argv.find((a, i) => a.startsWith('--') && !conhecidos.has(a) && !(i > 0 && conhecidos.has(argv[i - 1]!)));
  if (desconhecido) throw new Error(`Argumento desconhecido: ${desconhecido}. Use --saida <arquivo.md> e --esquema <nome>.`);
  return { saida: valor('--saida', SAIDA_PADRAO), esquema: valor('--esquema', 'public') };
}

/** Lê o banco só para leitura e grava o relatório. Devolve o levantamento (o script resume os totais). */
export async function gravarLevantamento(banco: Banco, opcoes: { saida: string; esquema: string }): Promise<Levantamento> {
  const levantamento = await levantarEmLeitura(banco, opcoes.esquema);
  await writeFile(opcoes.saida, relatorioDoLevantamento(levantamento), 'utf8');
  return levantamento;
}
