// O bloco "No ESE" de cada unidade na guarnição (6.268.1): o que vale para uma unidade, por guarnição e por modo (normal ou acumulada), resolvido de uma vez para várias guarnições.
//  - O lançamento é o do bloco da unidade mais próxima (a própria unidade, depois as de cima) que tem lançamento.
//  - A função do ESE de cada chave (a função principal e as acumuladas, que são `[]` na marca simples) é a da unidade mais próxima que marcou essa chave E a marcou para o lançamento que vale:
//    uma marca feita para outro lançamento (de cima, ou da própria unidade antes de trocar de lançamento) fica guardada e não vale.
// Duas consultas, qualquer que seja o número de guarnições: a exportação e a ficha leem os blocos de todas de uma vez.
import type { BlocoDoEse, BlocosDoEse, FuncaoDoBlocoDoEse, ModoDoEse } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

type LinhaDoBloco = { id: string; guarnicao_id: string; modo: ModoDoEse; lancamento_id: string | null; unidade_id: string; sigla: string; nivel: number };
type LinhaDaFuncao = { guarnicao_ese_id: string; funcao_id: string; acumuladas: string[]; ese_funcao_id: string; lancamento_da_funcao: string | null };

const VAZIO = (): BlocoDoEse => ({ lancamentoId: null, lancamentoDe: null, funcoes: [] });
const chaveDe = (funcaoId: string, acumuladas: string[]) => `${funcaoId}|${acumuladas.join(',')}`;

/** Resolve um modo de uma guarnição: `blocos` são os blocos dela nesse modo (da unidade e das de cima), em qualquer ordem. */
function resolver(blocos: LinhaDoBloco[], funcoesDoBloco: Map<string, LinhaDaFuncao[]>, unidadeId: string): BlocoDoEse {
  const maisPerto = [...blocos].sort((a, b) => b.nivel - a.nivel);
  const doLancamento = maisPerto.find((b) => b.lancamento_id !== null);
  const lancamento = doLancamento?.lancamento_id ?? null;
  const vistas = new Set<string>();
  const funcoes: FuncaoDoBlocoDoEse[] = [];
  if (lancamento) {
    for (const b of maisPerto) {
      for (const f of funcoesDoBloco.get(b.id) ?? []) {
        // a marca vale para o lançamento que vale, e o bloco que a guarda não pode ter outro lançamento (a marca de antes da troca fica guardada)
        if (f.lancamento_da_funcao !== lancamento || (b.lancamento_id !== null && b.lancamento_id !== lancamento)) continue;
        const chave = chaveDe(f.funcao_id, f.acumuladas);
        if (vistas.has(chave)) continue;
        vistas.add(chave);
        funcoes.push({ funcaoId: f.funcao_id, acumuladas: f.acumuladas, eseFuncaoId: f.ese_funcao_id, de: b.unidade_id === unidadeId ? null : b.sigla });
      }
    }
  }
  funcoes.sort((a, b) => (chaveDe(a.funcaoId, a.acumuladas) < chaveDe(b.funcaoId, b.acumuladas) ? -1 : 1));
  return { lancamentoId: lancamento, lancamentoDe: doLancamento && doLancamento.unidade_id !== unidadeId ? doLancamento.sigla : null, funcoes };
}

/**
 * O que vale para a unidade nas guarnições pedidas. Toda guarnição pedida tem entrada no resultado (vazia quando ninguém marcou). Os blocos considerados são os da unidade e os das de cima.
 * Com `comCima`, o resultado traz também `cima`: o que valeria SEM os blocos da própria unidade (a tela mostra "vem do <sigla>" e só oferece "Seguir a de cima" onde há o que seguir).
 */
export async function blocosDoEse(c: Consulta, unidadeId: string, guarnicaoIds: string[], opcoes: { comCima?: boolean } = {}): Promise<Map<string, BlocosDoEse>> {
  const vazio = (): BlocosDoEse => ({ normal: VAZIO(), acumulada: VAZIO(), ...(opcoes.comCima ? { cima: { normal: VAZIO(), acumulada: VAZIO() } } : {}) });
  const resultado = new Map<string, BlocosDoEse>(guarnicaoIds.map((id) => [id, vazio()]));
  if (!guarnicaoIds.length) return resultado;
  const blocos = (
    await c.query<LinhaDoBloco>(
      `select b.id, b.guarnicao_id, b.modo, b.lancamento_id, b.unidade_id, u.sigla, nlevel(u.caminho)::int as nivel
         from guarnicao_ese b
         join unidade u on u.id = b.unidade_id
         join unidade alvo on alvo.id = $1
        where u.caminho @> alvo.caminho and b.guarnicao_id = any($2::uuid[])`,
      [unidadeId, guarnicaoIds],
    )
  ).rows;
  if (!blocos.length) return resultado;
  const linhas = (
    await c.query<LinhaDaFuncao>(
      `select f.guarnicao_ese_id, f.funcao_id, f.acumuladas, f.ese_funcao_id, i.pai_id as lancamento_da_funcao
         from guarnicao_ese_funcao f join ese_item i on i.id = f.ese_funcao_id
        where f.guarnicao_ese_id = any($1::uuid[])`,
      [blocos.map((b) => b.id)],
    )
  ).rows;
  const funcoesDoBloco = new Map<string, LinhaDaFuncao[]>();
  for (const l of linhas) funcoesDoBloco.set(l.guarnicao_ese_id, [...(funcoesDoBloco.get(l.guarnicao_ese_id) ?? []), l]);

  const porGuarnicaoEModo = new Map<string, LinhaDoBloco[]>();
  for (const b of blocos) {
    const k = `${b.guarnicao_id}|${b.modo}`;
    porGuarnicaoEModo.set(k, [...(porGuarnicaoEModo.get(k) ?? []), b]);
  }
  for (const [k, lista] of porGuarnicaoEModo) {
    const [guarnicaoId, modo] = k.split('|') as [string, ModoDoEse];
    const r = resultado.get(guarnicaoId)!;
    r[modo] = resolver(lista, funcoesDoBloco, unidadeId);
    if (r.cima) r.cima[modo] = resolver(lista.filter((b) => b.unidade_id !== unidadeId), funcoesDoBloco, unidadeId);
  }
  return resultado;
}
