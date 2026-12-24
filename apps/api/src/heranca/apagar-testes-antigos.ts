// 6.305: a limpeza das alocações de teste de antes de uma data (`apagarAntesDe`, `AAAA-MM-01`), na mesma transação das fusões e antes da primeira leitura das vagas.
// Apaga as alocações (o que pende delas sai em cascata: acúmulos, acúmulos retirados, cobertura dos oficiais e ofertas do mural), as remoções e as permutas do mês (os itens primeiro,
// porque a chave dos itens não tem cascata). Não apaga cotas, funções padrão, estado nem ordem da escala, versões de guarnição, militares nem cadastros.
import type { Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { rotulosDoBanco } from '../importacao/caminho-da-unidade.ts';
import { apagarAntesDeValido, MENSAGEM_DO_APAGAR_ANTES_DE } from './fusoes.ts';

export type TestesApagados = {
  antesDe: string;
  alocacoes: number;
  acumulos: number;
  remocoes: number;
  permutas: number;
  /** as alocações apagadas por unidade (o rótulo) e mês (`AAAA-MM`) */
  porUnidadeEMes: { unidade: string; mes: string; alocacoes: number }[];
};

const numero = async (c: Consulta, sql: string, antesDe: string): Promise<number> => (await c.query<{ n: number }>(sql, [antesDe])).rows[0]!.n;

/** Quantas alocações têm data anterior a `antesDe` (depois da limpeza, tem de ser zero). */
export const alocacoesAntesDe = (c: Consulta, antesDe: string): Promise<number> => numero(c, 'select count(*)::int as n from alocacao where data < $1::date', antesDe);

export async function apagarTestesAntigos(c: Consulta, antesDe: string): Promise<TestesApagados> {
  // quem chama sem passar por `lerDecisoes` também não apaga com uma data errada ou do futuro
  if (!apagarAntesDeValido(antesDe)) throw new Error(`Decisões inválidas: ${MENSAGEM_DO_APAGAR_ANTES_DE}`);
  const { rows } = await c.query<{ unidade_id: string; mes: string; n: number }>(
    `select unidade_id, to_char(data, 'YYYY-MM') as mes, count(*)::int as n from alocacao where data < $1::date group by 1, 2 order by 2, 1`,
    [antesDe],
  );
  const rotulo = rows.length ? await rotulosDoBanco(c, hojeRecife(), [...new Set(rows.map((r) => r.unidade_id))]) : new Map<string, string>();
  const apagados: TestesApagados = {
    antesDe,
    alocacoes: rows.reduce((soma, r) => soma + r.n, 0),
    // os acúmulos saem em cascata com a alocação: contam-se antes
    acumulos: await numero(c, 'select count(*)::int as n from alocacao_acumulo where alocacao_id in (select id from alocacao where data < $1::date)', antesDe),
    remocoes: await numero(c, 'select count(*)::int as n from remocao where data < $1::date', antesDe),
    permutas: await numero(c, 'select count(*)::int as n from permuta where mes < $1::date', antesDe),
    porUnidadeEMes: rows
      .map((r) => ({ unidade: rotulo.get(r.unidade_id) ?? '(unidade sem rótulo)', mes: r.mes, alocacoes: r.n }))
      .sort((a, b) => a.mes.localeCompare(b.mes) || a.unidade.localeCompare(b.unidade)),
  };
  await c.query('delete from alocacao where data < $1::date', [antesDe]);
  await c.query('delete from remocao where data < $1::date', [antesDe]);
  // os itens saem antes da permuta (a chave não tem cascata); a conferência dos dois itens por permuta é adiada para o fim da transação, quando já não há nem permuta nem itens
  await c.query('delete from permuta_item where permuta_id in (select id from permuta where mes < $1::date)', [antesDe]);
  await c.query('delete from permuta where mes < $1::date', [antesDe]);
  return apagados;
}
