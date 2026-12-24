// 6.299: o que o script `levantar-heranca` faz, separado dele para o teste rodar no banco de teste: lê (só leitura), monta o relatório e grava o arquivo no caminho dado.
import { readFile, writeFile } from 'node:fs/promises';
import type { Banco, Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { ESPELHO_PAPEL, SCHEMA_ESPELHO } from '../laboratorio/constantes.ts';
import { alocacoesAntesDe, apagarTestesAntigos, type TestesApagados } from './apagar-testes-antigos.ts';
import { ehJunta, executarFusoes, lerDecisoes, planejarFusoes, type Decisoes, type Execucao, type Plano } from './fusoes.ts';
import { agruparForaDaComposicao, foraDaComposicao, novasForaDaComposicao, vagasQueMudam, type GrupoForaDaComposicao } from './fora-da-composicao.ts';
import { abrirEsquema, levantarEmLeitura, levantarHeranca, type Levantamento } from './levantamento.ts';
import { relatorioDasFusoes } from './relatorio-das-fusoes.ts';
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

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
// 6.301: as fusões (etapas 3 e 4). O script `fundir-heranca` grava (`commit`) só com `--aplicar` e com tudo em ordem; sem `--aplicar` a transação termina em `rollback`: é a prévia.
// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------

export const SAIDA_DAS_FUSOES = 'fusoes-heranca.md';

export type ArgumentosDasFusoes = { decisoes: string; saida: string; esquema: string; aplicar: boolean };
/** `--decisoes <arquivo.json>` (obrigatório), `--saida <arquivo.md>` (padrão `fusoes-heranca.md`), `--esquema <nome>` (padrão `public`) e `--aplicar` (sem ele, é só a prévia). */
export function argumentosDasFusoes(argv: string[]): ArgumentosDasFusoes {
  const comValor = new Set(['--decisoes', '--saida', '--esquema']);
  const desconhecido = argv.find((a, i) => a.startsWith('--') && a !== '--aplicar' && !comValor.has(a) && !(i > 0 && comValor.has(argv[i - 1]!)));
  if (desconhecido) throw new Error(`Argumento desconhecido: ${desconhecido}. Use --decisoes <arquivo.json>, --saida <arquivo.md>, --esquema <nome> e --aplicar.`);
  const valor = (nome: string): string | undefined => {
    const i = argv.indexOf(nome);
    if (i < 0) return undefined;
    const v = argv[i + 1];
    if (!v || v.startsWith('--')) throw new Error(`Falta o valor de ${nome}.`);
    return v;
  };
  const decisoes = valor('--decisoes');
  if (!decisoes) throw new Error('Falta --decisoes <arquivo.json>: o arquivo com o que o usuário manda manter.');
  return { decisoes, saida: valor('--saida') ?? SAIDA_DAS_FUSOES, esquema: valor('--esquema') ?? 'public', aplicar: argv.includes('--aplicar') };
}

export type ResultadoDasFusoes = {
  gravou: boolean;
  motivos: string[];
  plano: Plano;
  execucao: Execucao;
  depois: Levantamento;
  relatorio: string;
  /** 6.304: o que passa a ficar fora da composição por causa das fusões, por guarnição e função */
  foraDaComposicao: GrupoForaDaComposicao[];
  /** 6.305: o que a limpeza de `apagarAntesDe` apagou (ausente se o campo não veio) */
  apagados?: TestesApagados;
};
class DesfazerAsFusoes extends Error {
  constructor(readonly resultado: ResultadoDasFusoes) {
    super('Transação desfeita (prévia ou recusa).');
  }
}

/**
 * Planeja, executa e confere numa transação só. Grava só se `aplicar` e se, no fim, nenhuma fusão foi recusada, nenhuma decisão ficou sem achar, não sobrou cópia de serviço fixo e não sobrou nome
 * repetido na linha (fora o que o usuário mandou manter com o nome que tinha). Nos outros casos, tudo é desfeito, e o relatório diz o que aconteceria.
 */
export async function fundirNoBanco(banco: Banco, opcoes: { decisoes: Decisoes; aplicar: boolean; esquema: string }): Promise<ResultadoDasFusoes> {
  // grava só no real (`public`) ou no espelho; no espelho, com o papel dele, que o banco proíbe de tocar nas tabelas do real (o mesmo cuidado da carga de teste)
  if (opcoes.esquema !== 'public' && opcoes.esquema !== SCHEMA_ESPELHO) throw new Error(`As fusões só rodam no banco real (public) ou no espelho (${SCHEMA_ESPELHO}), e não no esquema "${opcoes.esquema}".`);
  try {
    return await banco.transacao(async (tx) => {
      const resultado = await fundirNaTransacao(tx, opcoes);
      if (!resultado.gravou) throw new DesfazerAsFusoes(resultado);
      return resultado;
    });
  } catch (e) {
    if (e instanceof DesfazerAsFusoes) return e.resultado;
    throw e;
  }
}

/** O miolo de `fundirNoBanco`, na transação que o chamador abriu: planeja, executa e confere, e diz se gravaria. Quem decide o `commit` ou o `rollback` é o chamador (a prévia e a recusa terminam em `rollback`). */
export async function fundirNaTransacao(tx: Consulta, opcoes: { decisoes: Decisoes; aplicar: boolean; esquema: string }): Promise<ResultadoDasFusoes> {
  await abrirEsquema(tx, opcoes.esquema);
  if (opcoes.esquema === SCHEMA_ESPELHO) await tx.exec(`set local role ${ESPELHO_PAPEL}`);
  // 6.305: a limpeza vem antes da primeira leitura das vagas, para o que se apaga não entrar em nenhuma conta
  const apagados = opcoes.decisoes.apagarAntesDe ? await apagarTestesAntigos(tx, opcoes.decisoes.apagarAntesDe) : undefined;
  // 6.304: o que já estava fora da composição antes das fusões não conta
  const foraAntes = await foraDaComposicao(tx);
  const plano = await planejarFusoes(tx, opcoes.decisoes);
  const execucao = await executarFusoes(tx, plano);
  const depois = await levantarHeranca(tx, opcoes.esquema);
  const foraDepois = await foraDaComposicao(tx);
  const novas = novasForaDaComposicao(foraAntes, foraDepois);
  const vagas = vagasQueMudam(foraAntes, foraDepois);
  const fora = agruparForaDaComposicao(novas);
  const militaresFora = new Set(novas.map((x) => x.militar)).size;

  // o que ainda se repete: o item que o usuário mandou manter, sem nome novo, é de propósito
  const mantidosSemNome = opcoes.decisoes.mantem.filter((m) => !m.novoNome);
  const deProposito = (n: (typeof depois.nomesRepetidos)[number]) => mantidosSemNome.some((m) => m.cadastro === n.cadastro && m.unidade === n.unidade && m.nome.trim().toLowerCase() === n.nome.trim().toLowerCase());
  const deCadastros = depois.nomesRepetidos.filter((n) => n.cadastro !== 'equipe');
  const mantidosComoEstao = deCadastros.filter(deProposito);
  const repetidosQueSobram = deCadastros.filter((n) => !deProposito(n));

  const motivos: string[] = [];
  if (execucao.recusas.length) motivos.push(`há ${execucao.recusas.length === 1 ? '1 recusa' : `${execucao.recusas.length} recusas`}`);
  const mantemNaoAchados = plano.naoAchados.filter((n) => !ehJunta(n)).length;
  const juntasNaoAchadas = plano.naoAchados.length - mantemNaoAchados;
  if (mantemNaoAchados) motivos.push(`${mantemNaoAchados === 1 ? '1 decisão "mantém" não foi achada' : `${mantemNaoAchados} decisões "mantém" não foram achadas`} no banco`);
  if (juntasNaoAchadas) motivos.push(`${juntasNaoAchadas === 1 ? '1 junção não foi achada' : `${juntasNaoAchadas} junções não foram achadas`} no banco`);
  if (depois.copiasDosFixos.length) motivos.push(`ainda há ${depois.copiasDosFixos.length === 1 ? '1 cópia' : `${depois.copiasDosFixos.length} cópias`} de serviço fixo fora do CBMPE`);
  if (repetidosQueSobram.length) motivos.push(`ainda há ${repetidosQueSobram.length === 1 ? '1 nome repetido' : `${repetidosQueSobram.length} nomes repetidos`} na mesma linha`);
  if (militaresFora) motivos.push(`${militaresFora === 1 ? '1 militar escalado fica fora' : `${militaresFora} militares escalados ficam fora`} da composição da guarnição que sobra`);
  const restantesAntesDe = apagados ? await alocacoesAntesDe(tx, apagados.antesDe) : 0;
  if (apagados && restantesAntesDe) motivos.push(`${restantesAntesDe === 1 ? 'ainda há 1 alocação' : `ainda há ${restantesAntesDe} alocações`} de antes de ${apagados.antesDe.slice(8, 10)}/${apagados.antesDe.slice(5, 7)}/${apagados.antesDe.slice(0, 4)}`);
  const gravou = opcoes.aplicar && motivos.length === 0;
  const relatorio = relatorioDasFusoes({
    esquema: opcoes.esquema, geradoEm: hojeRecife(), aplicar: opcoes.aplicar, gravou, motivos, plano, execucao, depois, repetidosQueSobram, mantidosComoEstao,
    equipesRepetidas: depois.nomesRepetidos.filter((n) => n.cadastro === 'equipe').length, foraDaComposicao: fora, vagas,
    apagados, restantesAntesDe,
  });
  return { gravou, motivos: opcoes.aplicar ? motivos : [], plano, execucao, depois, relatorio, foraDaComposicao: fora, ...(apagados ? { apagados } : {}) };
}

/** Lê as decisões, roda e grava o relatório no caminho dado. */
export async function gravarFusoes(banco: Banco, opcoes: ArgumentosDasFusoes): Promise<ResultadoDasFusoes> {
  const decisoes = lerDecisoes(JSON.parse(await readFile(opcoes.decisoes, 'utf8')));
  const resultado = await fundirNoBanco(banco, { decisoes, aplicar: opcoes.aplicar, esquema: opcoes.esquema });
  await writeFile(opcoes.saida, resultado.relatorio, 'utf8');
  return resultado;
}
