import { queryOptions, type Query, type QueryClient } from '@tanstack/react-query';
import type { AgrupamentoDaGrade, GradeDoMes, LinhaDaGrade, LinhasDaGrade, PainelDoDia } from 'contratos';
import { baixarArquivo, pedir } from './cliente';

/** A grade do mês: todo o efetivo da seção, em grupos. `deBaixo` (6.111): com as unidades de baixo, agrupadas por unidade ou por equipe. As gravações de escala trocam só as linhas de quem mudou (`atualizarAGrade`, 6.251). */
export const consultaGrade = (unidadeId: string, mes: string, deBaixo: AgrupamentoDaGrade | null = null) =>
  queryOptions({
    queryKey: ['grade', unidadeId, mes, deBaixo],
    queryFn: () => pedir<GradeDoMes>('GET', `/api/unidades/${unidadeId}/grade/${mes}${deBaixo ? `?abaixo=1&agrupar=${deBaixo}` : ''}`),
    staleTime: 60_000,
    // 6.254: só a Grade lê de novo ao voltar à aba (o resto do site não, 6.213), se já passou o minuto dela: assim aparece o que outro escalante lançou. Sem observador (a Grade só guardada), nada é lido
    refetchOnWindowFocus: true,
  });

/**
 * O dia de um militar na grade: serviços, choques e onde ele pode entrar. Fica sob `['grade']`: as gravações de escala o invalidam junto. `daGrade` (6.111): a unidade da Grade, quando o militar é de
 * uma unidade de baixo e o painel é o dela: o serviço lançado pela de cima também é daqui.
 */
export const consultaPainelDoDia = (unidadeId: string, mes: string, militarId: string, data: string, daGrade?: string) =>
  queryOptions({
    queryKey: ['grade', 'dia', unidadeId, militarId, data, daGrade ?? null],
    queryFn: () => pedir<PainelDoDia>('GET', `/api/unidades/${unidadeId}/grade/${mes}/militares/${militarId}/dias/${data}${daGrade ? `?daGrade=${daGrade}` : ''}`),
  });

/** O nome do arquivo da planilha das alocações: `alocacoes-<sigla>-<aaaa-mm>.xlsx`, com a sigla sem acento, espaço nem barra ("1ª SB" vira "1aSB"), como a API a nomeia. */
export const nomeDaPlanilhaDaGrade = (sigla: string, mes: string) => `alocacoes-${sigla.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]/g, '')}-${mes}.xlsx`;

/** 6.275: baixa a planilha das alocações do mês da unidade (backup); `abaixo` leva também as unidades de baixo ("Unidades subordinadas"). */
export const baixarPlanilhaDaGrade = (unidadeId: string, sigla: string, mes: string, abaixo: boolean) =>
  baixarArquivo(`/api/unidades/${unidadeId}/grade/${mes}/exportar`, { abaixo }, nomeDaPlanilhaDaGrade(sigla, mes));

/** Quem não está no mês da Grade, pelo nome de guerra ou pela matrícula (6.95): as linhas vêm só para ler. */
export const consultaBuscaNaGrade = (unidadeId: string, mes: string, texto: string) =>
  queryOptions({
    queryKey: ['grade', 'busca', unidadeId, mes, texto],
    queryFn: () => pedir<LinhaDaGrade[]>('GET', `/api/unidades/${unidadeId}/grade/${mes}/busca?texto=${encodeURIComponent(texto)}`),
  });

/** A chave da Grade do mês, `['grade', unidade, mês, subordinadas]`: as outras sob `['grade']` (o dia, a busca, o painel do mês) têm mais partes. */
const ehAGradeDoMes = (chave: readonly unknown[]) => chave[0] === 'grade' && chave.length === 4;

/** O mais que uma releitura de linhas pede (o da API): passou disso, lê a Grade inteira. */
const MAXIMO_DE_MILITARES = 10;

/**
 * Em que Grade do mês o militar tem a alocação (o bloco com este id), pelas Grades que a tela guarda; sem Grade com ela, não se sabe (a quem chamou, ler a Grade inteira). 6.251: remover e trocar
 * só têm o id da alocação, e a releitura quer o militar.
 */
export function militarDaAlocacao(queryClient: QueryClient, alocacaoId: string): string | undefined {
  for (const [chave, grade] of queryClient.getQueriesData<GradeDoMes>({ queryKey: ['grade'] })) {
    if (!ehAGradeDoMes(chave) || !grade) continue;
    for (const g of grade.grupos) for (const l of g.linhas) if (Object.values(l.dias).some((blocos) => blocos.some((b) => b.alocacaoId === alocacaoId))) return l.militarId;
  }
  return undefined;
}

const geracao = new Map<string, number>();
const pendentes = new Map<string, Set<string>>();

/** A linha é a mesma coisa em duas leituras: o grupo, o militar e a unidade em que ela vale. */
const identidade = (grupo: string, l: LinhaDaGrade) => `${grupo}|${l.militarId}|${l.unidadeId}`;

/**
 * Põe na Grade as linhas relidas, cada uma no lugar da que estava. Só vale se a Grade tem exatamente as linhas que a releitura trouxe (as mesmas de cada militar pedido, no mesmo grupo): linha que
 * entrou, saiu ou mudou de grupo muda o resto da tela (o grupo, a ordem, o grupo novo), e aí devolve null para a Grade ser lida inteira.
 */
export function trocarAsLinhas(grade: GradeDoMes, relidas: LinhasDaGrade, militares: string[]): GradeDoMes | null {
  const pedidos = new Set(militares);
  const tenho = grade.grupos.flatMap((g) => g.linhas.filter((l) => pedidos.has(l.militarId)).map((l) => identidade(g.chave, l)));
  const novas = new Map(relidas.grupos.flatMap((g) => g.linhas.map((l) => [identidade(g.chave, l), l] as const)));
  if (new Set(tenho).size !== tenho.length || tenho.length !== novas.size || tenho.some((k) => !novas.has(k))) return null;
  return { ...grade, grupos: grade.grupos.map((g) => ({ ...g, linhas: g.linhas.map((l) => novas.get(identidade(g.chave, l)) ?? l) })) };
}

/** Lê de novo só as linhas destes militares numa Grade aberta e troca no cache; se não der (resposta de outra hora, linha que entrou ou saiu, erro), lê a Grade inteira. */
async function relerAsLinhas(queryClient: QueryClient, grade: Query, militares: string[]): Promise<void> {
  const chave = grade.queryKey as ['grade', string, string, AgrupamentoDaGrade | null];
  const [, unidadeId, mes, deBaixo] = chave;
  const inteira = () => void queryClient.invalidateQueries({ queryKey: chave, exact: true });
  const nome = JSON.stringify(chave);
  // uma leitura inteira já a caminho (de outra invalidação, depois de outra gravação) vale mais que as linhas: cancelá-la, como o TanStack faz, devolve a Grade ao que era antes dela e as linhas
  // não trariam o que ela traria. A invalidação recomeça essa leitura, agora depois deste lançamento, e as linhas não são pedidas
  if (grade.state.fetchStatus !== 'idle') {
    pendentes.delete(nome);
    geracao.set(nome, (geracao.get(nome) ?? 0) + 1);
    return inteira();
  }
  const querem = pendentes.get(nome) ?? new Set<string>();
  for (const m of militares) querem.add(m);
  pendentes.set(nome, querem);
  if (querem.size > MAXIMO_DE_MILITARES) {
    pendentes.delete(nome);
    return inteira();
  }
  const minha = (geracao.get(nome) ?? 0) + 1;
  geracao.set(nome, minha);
  const ids = [...querem];
  const lidaEm = grade.state.dataUpdatedAt;
  try {
    const relidas = await pedir<LinhasDaGrade>('GET', `/api/unidades/${unidadeId}/grade/${mes}/linhas?militares=${ids.join(',')}${deBaixo ? `&abaixo=1&agrupar=${deBaixo}` : ''}`);
    // outro lançamento veio depois e pediu os mesmos militares e mais: vale a resposta dele
    if (geracao.get(nome) !== minha) return;
    pendentes.delete(nome);
    // a Grade inteira foi lida (ou está sendo lida) no meio, de uma invalidação depois do lançamento: ela é mais nova que estas linhas
    if (grade.state.dataUpdatedAt !== lidaEm || grade.state.fetchStatus !== 'idle') return;
    const atual = grade.state.data as GradeDoMes | undefined;
    const nova = atual && trocarAsLinhas(atual, relidas, ids);
    if (nova) queryClient.setQueryData(chave, nova);
    else inteira();
  } catch {
    // a falha de um pedido que outro lançamento já substituiu não pede nada: o pedido dele está a caminho
    if (geracao.get(nome) !== minha) return;
    pendentes.delete(nome);
    inteira();
  }
}

/**
 * Depois de uma gravação de escala (6.251): a Grade aberta troca só as linhas de `militares` (a do lançamento, as duas da permuta) e não lê o mês inteiro; as Grades que a tela guarda mas não mostra
 * (de outro mês, com ou sem as subordinadas) ficam marcadas e se leem inteiras na próxima vez. Sem `militares` (o lote, o Zerar, a pré-escala, uma recusa), todas se leem inteiras, como antes. O que mais
 * mora sob `['grade']` (o painel do dia, a busca, o painel do mês) volta a ser lido sempre.
 *
 * O lançamento de outro escalante na mesma Grade aparece quando a Grade é aberta de novo (depois de 60 s dela lida), quando uma leitura inteira acontece (o lote, uma recusa, uma linha que entra ou sai) ou quando
 * a pessoa volta à aba do sistema depois de 1 minuto (a Grade lê de novo, 6.254), e não mais no próximo lançamento de quem está com ela na tela.
 */
export function atualizarAGrade(queryClient: QueryClient, militares?: string[], prontas?: { chave: readonly unknown[]; linhas: LinhasDaGrade }): void {
  void queryClient.invalidateQueries({ queryKey: ['grade'], predicate: (q) => !ehAGradeDoMes(q.queryKey) });
  const grades = queryClient.getQueryCache().findAll({ queryKey: ['grade'], predicate: (q) => ehAGradeDoMes(q.queryKey) });
  for (const g of grades) {
    // 6.261: o lançamento de vários já trouxe as linhas na própria resposta: a Grade aberta troca por elas, sem novo pedido (se não der para trocar, cai na leitura de sempre)
    if (prontas && militares?.length && JSON.stringify(g.queryKey) === JSON.stringify(prontas.chave) && g.state.fetchStatus === 'idle' && g.state.data) {
      const nova = trocarAsLinhas(g.state.data as GradeDoMes, prontas.linhas, militares);
      if (nova) {
        queryClient.setQueryData(g.queryKey, nova);
        continue;
      }
    }
    if (militares?.length && g.getObserversCount() > 0 && g.state.data) void relerAsLinhas(queryClient, g, militares);
    else void queryClient.invalidateQueries({ queryKey: g.queryKey, exact: true });
  }
}

/** A Grade do mês que a tela está mostrando para a unidade (a chave, com o agrupamento das subordinadas), se há uma; é a que o lançamento de vários pede as linhas no mesmo agrupamento. */
export function gradeAbertaDe(queryClient: QueryClient, unidadeId: string, mes: string): readonly unknown[] | null {
  const g = queryClient.getQueryCache().findAll({ queryKey: ['grade'], predicate: (q) => ehAGradeDoMes(q.queryKey) && q.queryKey[1] === unidadeId && q.queryKey[2] === mes && q.getObserversCount() > 0 })[0];
  return g ? g.queryKey : null;
}

/** Só o painel do dia, a busca e o painel do mês voltam a ser lidos (o que dependia da Grade, sem a Grade): para a recusa que não mudou nada. */
export function atualizarOPainelDoDia(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: ['grade'], predicate: (q) => !ehAGradeDoMes(q.queryKey) });
}
