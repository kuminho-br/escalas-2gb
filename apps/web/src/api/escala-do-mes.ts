import { keepPreviousData, queryOptions, type QueryClient } from '@tanstack/react-query';
import type { AlocacaoCriada, AlocacaoResolvida, AlocacoesDoDiaCriadas, FalhaDoDia, LinhasDaGrade, NovasAlocacoesDoDia, AlocacaoSemEscalaCriada, Candidatos, DesfazerResolucao, EscalaDoMes, Movimentos, NovaAlocacao, NovoAcumulo, NovosPadroes, OpcoesDeTroca, PadroesDoMes, PreviaDaPreEscala, PreviaDoZerar, RegistroDeAlteracao, RemocaoFeita, ResultadoDaTroca, Troca, NovaAlocacaoSemEscala, ResumoDaRemessa } from 'contratos';
import { baixarPorGet, ErroApi, pedir } from './cliente';
import { atualizarAGrade, atualizarOPainelDoDia, gradeAbertaDe, militarDaAlocacao } from './grade';

/** 6.98.4: a escala do mês é da escala, da unidade e do mês: toda chamada manda a unidade de trabalho em `?unidade=` e a chave do cache a leva (sem isso, a tela mostraria o mês de outra unidade). */
export const consultaEscalaDoMes = (escalaId: string, unidadeId: string, mes: string) =>
  queryOptions({ queryKey: ['escala-do-mes', escalaId, unidadeId, mes], queryFn: () => pedir<EscalaDoMes>('GET', `/api/escalas/${escalaId}/mes/${mes}?unidade=${unidadeId}`), staleTime: 60_000 });

/** Depois de escalar, remover ou desfazer: a API devolve a escala do mês inteira, e ela entra no lugar da que estava. */
export function atualizarEscalaDoMes(queryClient: QueryClient, escalaId: string, unidadeId: string, mes: string, dados: EscalaDoMes) {
  queryClient.setQueryData(['escala-do-mes', escalaId, unidadeId, mes], dados);
}

/** Quem pode ocupar a vaga (dia, faixa, guarnição e função). Vale por 60 s (6.213) e sai do cache ao fechar a janela; toda gravação de escala invalida `['candidatos']`, e a API confere de novo ao gravar. */
export const consultaCandidatos = (escalaId: string, unidadeId: string, mes: string, v: { data: string; inicio: string; fim: string; guarnicaoId: string; funcaoId: string }) =>
  queryOptions({
    queryKey: ['candidatos', escalaId, unidadeId, v],
    queryFn: () => pedir<Candidatos>('GET', `/api/escalas/${escalaId}/mes/${mes}/candidatos?${new URLSearchParams({ ...v, unidade: unidadeId })}`),
    gcTime: 0,
    staleTime: 60_000,
  });

/**
 * Escalar ou remover gasta (ou devolve) cota e muda o efetivo do dia: as cotas restantes e o painel do dia voltam a ser buscados. `militares` (6.251): quem o lançamento mexeu (um, ou os dois da
 * permuta): a Grade aberta troca só as linhas deles; sem eles (o lote, o Zerar, a pré-escala, uma recusa), a Grade é lida inteira.
 */
function atualizarQuemDependeDaEscala(queryClient: QueryClient, militares?: string[], prontas?: { chave: readonly unknown[]; linhas: LinhasDaGrade }, opcoes: GravarNoLote = {}) {
  void queryClient.invalidateQueries({ queryKey: ['cotas'] });
  void queryClient.invalidateQueries({ queryKey: ['efetivo-do-dia'] });
  atualizarAGrade(queryClient, militares, prontas);
  // o mapa do lote da Grade (6.84) depende do que está escalado e da cota; o próprio lote (6.279) o mantém: a tela acerta a cota e a vaga, e quem quer o mapa de novo pede
  if (!opcoes.manterOLote) void queryClient.invalidateQueries({ queryKey: ['lote'] });
  // uma alteração justificada no passado grava uma linha no registro: a lista das alterações no passado volta a ser buscada
  void queryClient.invalidateQueries({ queryKey: ['registro-do-passado'] });
}

/** 6.279: o lote da Grade grava sem reler o mapa dele (`manterOLote`): lê só a linha de quem foi mexido. */
type GravarNoLote = { manterOLote?: true };
/** 6.279: de quem é a gravação do lote; sem a Grade inteira, a tela lê só a linha dele e guarda o mapa do lote. */
export type DoLote = { militarId: string };
const doLote = (d?: DoLote): { militares?: string[]; opcoes: GravarNoLote } => (d ? { militares: [d.militarId], opcoes: { manterOLote: true } } : { opcoes: {} });

/** O que o lançamento de vários deu: o aviso do adjunto de dia (6.163), se houve. */
export type LancadoNoDia = { aviso?: string };
/** O lançamento de vários que não passou: `falhas` quando é a lista de "nada foi lançado" (409); sem ela, só a frase do erro. */
export type RecusadoNoDia = { erro: string; falhas?: FalhaDoDia[] };

/**
 * 6.261: o "Escalar" de uma aba do painel do dia: várias alocações do militar no dia, tudo ou nada. Com sucesso, a Grade aberta troca a linha dele pelas que a resposta traz (sem novo pedido; com a Grade de cima,
 * `daGrade`, ou sem Grade aberta, cai na releitura de uma linha) e as cotas, o efetivo do dia, o lote e o registro do passado voltam a ser lidos. A recusa da lista (409 com `falhas`) não mudou nada: só o painel
 * do dia é lido de novo; qualquer outra recusa lê a Grade inteira, como as de sempre (outra pessoa pode ter mexido).
 */
export async function lancarNoDia(queryClient: QueryClient, unidadeId: string, mes: string, militarId: string, data: string, corpo: NovasAlocacoesDoDia, daGrade?: string): Promise<LancadoNoDia> {
  const chave = daGrade ? null : gradeAbertaDe(queryClient, unidadeId, mes);
  const deBaixo = chave?.[3];
  const consulta = deBaixo ? `?abaixo=1&agrupar=${deBaixo as string}` : '';
  try {
    const r = await pedir<AlocacoesDoDiaCriadas>('POST', `/api/unidades/${unidadeId}/grade/${mes}/militares/${militarId}/dias/${data}/alocacoes${consulta}`, corpo);
    void queryClient.invalidateQueries({ queryKey: ['escala-do-mes'] });
    void queryClient.invalidateQueries({ queryKey: ['candidatos'] });
    atualizarQuemDependeDaEscala(queryClient, [militarId], chave ? { chave, linhas: r.linhas } : undefined);
    return r.aviso ? { aviso: r.aviso } : {};
  } catch (e) {
    if (e instanceof ErroApi && e.status === 409 && Array.isArray((e.corpo as { falhas?: unknown } | undefined)?.falhas)) {
      void queryClient.invalidateQueries({ queryKey: ['cotas'] });
      atualizarOPainelDoDia(queryClient);
    } else {
      void queryClient.invalidateQueries({ queryKey: ['escala-do-mes'] });
      void queryClient.invalidateQueries({ queryKey: ['candidatos'] });
      atualizarQuemDependeDaEscala(queryClient);
    }
    throw e;
  }
}

/** 6.107: o afastamento tirou serviços: as telas de escala, as cotas e as missões buscam de novo. */
export function atualizarDepoisDaRemocao(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['escala-do-mes'] });
  void queryClient.invalidateQueries({ queryKey: ['candidatos'] });
  void queryClient.invalidateQueries({ queryKey: ['missoes'] });
  atualizarQuemDependeDaEscala(queryClient);
}

let gravacoes = 0;
/** Quantas gravações desta tela já deram certo (sobe a cada uma): o aviso "ficou em retificação" só vale quando uma gravação feita aqui acendeu a etiqueta, e não quando outra pessoa mexeu e a escala foi lida de novo. */
export const gravacoesDaTela = () => gravacoes;

function guardar<T extends EscalaDoMes>(queryClient: QueryClient, e: T, militares?: string[], opcoes: GravarNoLote = {}): T {
  gravacoes++;
  // o expediente do Adm lançado pela pré-escala não é de nenhuma escala (6.40): a API devolve só o id da remoção, sem escala do mês para guardar
  if (e.escalaId) atualizarEscalaDoMes(queryClient, e.escalaId, e.unidadeId, e.mes, e);
  void queryClient.invalidateQueries({ queryKey: ['candidatos'] });
  atualizarQuemDependeDaEscala(queryClient, militares, undefined, opcoes);
  return e;
}

/** A recusa (409, 404) quase sempre quer dizer que outra pessoa mexeu antes: a tela busca a escala e os candidatos de novo. */
async function gravando<T extends EscalaDoMes>(queryClient: QueryClient, pedido: Promise<T>, militares?: string[], opcoes: GravarNoLote = {}): Promise<T> {
  try {
    return guardar(queryClient, await pedido, militares, opcoes);
  } catch (e) {
    void queryClient.invalidateQueries({ queryKey: ['escala-do-mes'] });
    void queryClient.invalidateQueries({ queryKey: ['candidatos'] });
    // no lote (6.279), a recusa lê só a linha de quem foi mexido; o mapa, quem pede é o lote
    atualizarQuemDependeDaEscala(queryClient, opcoes.manterOLote ? militares : undefined, undefined, opcoes);
    throw e;
  }
}

/**
 * Dar função arrastando (6.76): um ou dois movimentos no mesmo turno, numa operação só. O Desfazer é a mesma chamada com os movimentos invertidos. A API devolve só a escala e o mês:
 * a tela lê de novo o que depende deles, com a gravação feita ou recusada (a recusa quase sempre é "a escala mudou enquanto você mexia").
 */
export async function mover(queryClient: QueryClient, d: Movimentos): Promise<void> {
  const reler = () => {
    void queryClient.invalidateQueries({ queryKey: ['escala-do-mes'] });
    void queryClient.invalidateQueries({ queryKey: ['candidatos'] });
    atualizarQuemDependeDaEscala(queryClient);
  };
  try {
    await pedir<{ escalaId: string; mes: string }>('POST', '/api/alocacoes/movimentos', d);
    gravacoes++;
  } finally {
    reler();
  }
}
/** Escalar à mão: a escala do mês e, sem travar, o `aviso` de quem é mais antigo que o adjunto de dia (6.163), que a tela mostra no aviso de atenção. */
export const escalar = (queryClient: QueryClient, escalaId: string, unidadeId: string, d: NovaAlocacao) =>
  gravando(queryClient, pedir<AlocacaoCriada>('POST', `/api/escalas/${escalaId}/alocacoes?unidade=${unidadeId}`, d), [d.militarId]);
/** 6.106: lançar um serviço sem escala (o painel do dia). A API devolve a alocação e, sem travar, o `aviso` do adjunto de dia (6.163.1); o que depende da escala é lido de novo, com a gravação feita ou recusada. */
export async function lancarSemEscala(queryClient: QueryClient, unidadeId: string, d: NovaAlocacaoSemEscala): Promise<{ aviso?: string }> {
  let deu = false;
  try {
    const { aviso } = await pedir<AlocacaoSemEscalaCriada>('POST', `/api/unidades/${unidadeId}/alocacoes-sem-escala`, d);
    deu = true;
    return aviso ? { aviso } : {};
  } finally {
    void queryClient.invalidateQueries({ queryKey: ['escala-do-mes'] });
    void queryClient.invalidateQueries({ queryKey: ['candidatos'] });
    // dada a gravação, só a linha dele; recusada, a Grade inteira (outra pessoa pode ter mexido)
    atualizarQuemDependeDaEscala(queryClient, deu ? [d.militarId] : undefined);
  }
}
/** Escalar tirando o militar do serviço que choca (ou por cima do expediente): a API faz as duas coisas numa transação só e devolve o que o "Desfazer" precisa. */
export async function escalarResolvendoChoque(queryClient: QueryClient, escalaId: string, unidadeId: string, d: NovaAlocacao): Promise<{ escala: EscalaDoMes; desfazer: AlocacaoResolvida['desfazer']; aviso?: string }> {
  let desfazer: AlocacaoResolvida['desfazer'] = { alocacaoId: '', remocaoId: null, movida: null };
  let aviso: string | undefined;
  const escala = await gravando(
    queryClient,
    pedir<AlocacaoResolvida>('POST', `/api/escalas/${escalaId}/alocacoes?unidade=${unidadeId}`, d).then(({ desfazer: x, aviso: a, ...e }) => {
      desfazer = x;
      aviso = a;
      return e;
    }),
    // o choque é do próprio militar: o serviço de lá sai e o de cá entra, na mesma linha
    [d.militarId],
  );
  return { escala, desfazer, ...(aviso ? { aviso } : {}) };
}
/** "Desfazer" o movimento do turno para a vaga (6.40): a alocação volta ao turno sem guarnição. A API recusa (409) se a escala mudou desde então. */
export const voltarAoTurno = (queryClient: QueryClient, alocacaoId: string, vaga: { guarnicaoId: string; funcaoId: string }, noLote?: DoLote) =>
  gravando(queryClient, pedir<EscalaDoMes>('POST', `/api/alocacoes/${alocacaoId}/voltar-ao-turno`, vaga), doLote(noLote).militares, doLote(noLote).opcoes);
/** "Desfazer" a resolução: tira o serviço novo e devolve o de lá. A API recusa (409) se a escala mudou desde então. */
export const desfazerResolucao = (queryClient: QueryClient, d: DesfazerResolucao) => gravando(queryClient, pedir<EscalaDoMes>('POST', '/api/resolucoes/desfazer', d));
/** Remover da vaga devolve a escala e o id da remoção que ficou: o "Desfazer" do aviso usa. */
export async function removerAlocacao(queryClient: QueryClient, alocacaoId: string, opcoes: { doLote?: DoLote } = {}): Promise<{ escala: EscalaDoMes; remocaoId: string }> {
  let remocaoId = '';
  // 6.251: de quem é a alocação, pelas Grades que a tela guarda (sem Grade com ela, a Grade é lida inteira); o lote (6.279) já diz de quem é e guarda o mapa dele
  const dele = opcoes.doLote ? opcoes.doLote.militarId : militarDaAlocacao(queryClient, alocacaoId);
  const escala = await gravando(
    queryClient,
    pedir<RemocaoFeita>('DELETE', `/api/alocacoes/${alocacaoId}`).then(({ remocaoId: id, ...e }) => {
      remocaoId = id;
      return e;
    }),
    dele ? [dele] : undefined,
    doLote(opcoes.doLote).opcoes,
  );
  return { escala, remocaoId };
}
/**
 * "Desfazer" a remoção: devolve o militar à mesma vaga e tira a marca de removido. A API recusa (409) se a escala mudou desde então.
 * A alocação volta com outro id: o lote da Grade (6.146) o guarda para desfazer a escalada que veio antes da remoção.
 */
export async function devolverRemocao(queryClient: QueryClient, remocaoId: string, noLote?: DoLote): Promise<{ alocacaoId: string | null }> {
  let alocacaoId: string | null = null;
  await gravando(
    queryClient,
    pedir<EscalaDoMes & { alocacaoId?: string }>('POST', `/api/remocoes/${remocaoId}/desfazer`).then(({ alocacaoId: id, ...e }) => {
      alocacaoId = id ?? null;
      return e;
    }),
    doLote(noLote).militares,
    doLote(noLote).opcoes,
  );
  return { alocacaoId };
}
/** Tira a marca de remoção: a pré-escala pode escalar o militar neste turno de novo. Não o põe de volta na vaga. */
export const desfazerRemocao = (queryClient: QueryClient, remocaoId: string) => gravando(queryClient, pedir<EscalaDoMes>('DELETE', `/api/remocoes/${remocaoId}`));

/** Quem pode ocupar a vaga de uma alocação (livres) e quem já está escalado no mesmo dia (para trocar de lugar). Sempre busca de novo. */
export const consultaTrocas = (alocacaoId: string) =>
  queryOptions({
    queryKey: ['trocas', alocacaoId],
    queryFn: () => pedir<OpcoesDeTroca>('GET', `/api/alocacoes/${alocacaoId}/trocas`),
    gcTime: 0,
    staleTime: 0,
  });

/**
 * Troca a alocação: por um militar livre ou de lugar com quem já está escalado (entre dois ordinários, é uma permuta). Mexe em até duas
 * escalas, no efetivo do dia, nas cotas e na grade: tudo volta a ser buscado, também quando a troca é recusada (outra pessoa pode ter mexido).
 * As opções da troca só são buscadas de novo quando o pedido falha (o diálogo continua aberto); no sucesso a alocação mudou, o diálogo fecha e
 * essas opções saem do cache sem uma busca à toa.
 */
export async function trocar(queryClient: QueryClient, alocacaoId: string, troca: Troca): Promise<ResultadoDaTroca> {
  // 6.251: quem a troca mexe: o dono da alocação, o escolhido e, na permuta (ou ao acumular), o dono da outra alocação; um que a tela não conhece manda ler a Grade inteira
  const donos = [militarDaAlocacao(queryClient, alocacaoId), 'militarId' in troca ? troca.militarId : undefined, 'comAlocacaoId' in troca ? militarDaAlocacao(queryClient, troca.comAlocacaoId) : undefined, 'acumularEm' in troca ? militarDaAlocacao(queryClient, troca.acumularEm) : undefined];
  const quem = [...new Set(donos.filter((m): m is string => m !== undefined))];
  const conhecidos = !('comAlocacaoId' in troca && donos[2] === undefined) && !('acumularEm' in troca && donos[3] === undefined) && donos[0] !== undefined;
  let deu = false;
  try {
    const resultado = await pedir<ResultadoDaTroca>('POST', `/api/alocacoes/${alocacaoId}/trocar`, troca);
    deu = true;
    gravacoes++;
    queryClient.removeQueries({ queryKey: ['trocas', alocacaoId] });
    return resultado;
  } catch (e) {
    void queryClient.invalidateQueries({ queryKey: ['trocas'] });
    throw e;
  } finally {
    for (const queryKey of [['escala-do-mes'], ['candidatos']]) void queryClient.invalidateQueries({ queryKey });
    atualizarQuemDependeDaEscala(queryClient, deu && conhecidos ? quem : undefined);
  }
}

/** O militar de uma alocação ocupa também esta vaga da mesma faixa (acúmulo de funções). */
export const acumular = (queryClient: QueryClient, alocacaoId: string, d: NovoAcumulo) =>
  gravando(queryClient, pedir<EscalaDoMes>('POST', `/api/alocacoes/${alocacaoId}/acumulos`, d));
/** Tira só a vaga acumulada: o militar continua na vaga original. */
export const tirarAcumulo = (queryClient: QueryClient, acumuloId: string) => gravando(queryClient, pedir<EscalaDoMes>('DELETE', `/api/acumulos/${acumuloId}`));

/** A prévia da pré-escala do Pronto; `equipe` é a equipe do dia 1 escolhida (sem ela, a API usa a detectada). Sempre busca de novo. */
export const consultaPreEscala = (escalaId: string, unidadeId: string, mes: string, equipe: string | null) =>
  queryOptions({
    queryKey: ['pre-escala', escalaId, unidadeId, mes, equipe],
    queryFn: () => pedir<PreviaDaPreEscala>('GET', `/api/escalas/${escalaId}/mes/${mes}/pre-escala?unidade=${unidadeId}${equipe ? `&equipe=${equipe}` : ''}`),
    // ao trocar a equipe, a prévia anterior fica na tela (com "Atualizando…") até a nova chegar: a seleção não some nem perde o foco
    placeholderData: keepPreviousData,
    gcTime: 0,
    staleTime: 0,
  });

/** Grava a pré-escala: a escala do mês inteira entra no lugar da que estava e a lista de candidatos é refeita. */
export async function gravarPreEscala(queryClient: QueryClient, escalaId: string, unidadeId: string, mes: string, equipeDia1Id: string): Promise<{ gravadas: number; acumulos: number }> {
  try {
    const r = await pedir<{ escala: EscalaDoMes; gravadas: number; acumulos?: number }>('POST', `/api/escalas/${escalaId}/mes/${mes}/pre-escala?unidade=${unidadeId}`, { equipeDia1Id });
    guardar(queryClient, r.escala);
    return { gravadas: r.gravadas, acumulos: r.acumulos ?? 0 };
  } catch (e) {
    void queryClient.invalidateQueries({ queryKey: ['escala-do-mes'] });
    throw e;
  }
}

/** As funções padrão do Pronto no mês (6.182): os gravados, os do mês anterior ou só a sugestão do adjunto. Sempre busca de novo (ler não grava). */
export const consultaFuncoesPadrao = (escalaId: string, unidadeId: string, mes: string) =>
  queryOptions({ queryKey: ['funcoes-padrao', escalaId, unidadeId, mes], queryFn: () => pedir<PadroesDoMes>('GET', `/api/escalas/${escalaId}/mes/${mes}/funcoes-padrao?unidade=${unidadeId}`), gcTime: 0, staleTime: 0, retry: false });

/** Grava o mês inteiro: `padroes` é a lista completa de quem tem guarnição e função padrão (quem não está nela fica sem padrão). A prévia da pré-escala lê os padrões: ela é refeita. */
export async function gravarFuncoesPadrao(queryClient: QueryClient, escalaId: string, unidadeId: string, mes: string, padroes: NovosPadroes['padroes']): Promise<PadroesDoMes> {
  const r = await pedir<PadroesDoMes>('PUT', `/api/escalas/${escalaId}/mes/${mes}/funcoes-padrao?unidade=${unidadeId}`, { padroes });
  void queryClient.invalidateQueries({ queryKey: ['funcoes-padrao'] });
  void queryClient.invalidateQueries({ queryKey: ['pre-escala'] });
  return r;
}

/** O que o "Zerar escala" faria no mês (6.182): quantos serviços saem, as remoções esquecidas e o que fica. Sempre busca de novo (ler não grava). */
export const consultaPreviaDoZerar = (escalaId: string, unidadeId: string, mes: string) =>
  queryOptions({ queryKey: ['zerar', escalaId, unidadeId, mes], queryFn: () => pedir<PreviaDoZerar>('GET', `/api/escalas/${escalaId}/mes/${mes}/zerar?unidade=${unidadeId}`), gcTime: 0, staleTime: 0, retry: false });

/** Zera a escala do mês (6.182): a API devolve a escala já sem a pré-escala e quantos serviços saíram. A prévia da pré-escala e os padrões voltam a ser lidos. */
export async function zerarEscala(queryClient: QueryClient, escalaId: string, unidadeId: string, mes: string): Promise<number> {
  try {
    const r = await pedir<{ escala: EscalaDoMes; sairam: number }>('POST', `/api/escalas/${escalaId}/mes/${mes}/zerar?unidade=${unidadeId}`);
    guardar(queryClient, r.escala);
    return r.sairam;
  } catch (e) {
    void queryClient.invalidateQueries({ queryKey: ['escala-do-mes'] });
    throw e;
  } finally {
    void queryClient.invalidateQueries({ queryKey: ['pre-escala'] });
    void queryClient.invalidateQueries({ queryKey: ['zerar'] });
  }
}

/** As passagens de estado da escala no mês (7.3.1): a API devolve a escala do mês já com o estado novo. */
export const lancarPrevia = (queryClient: QueryClient, escalaId: string, unidadeId: string, mes: string) => gravando(queryClient, pedir<EscalaDoMes>('POST', `/api/escalas/${escalaId}/mes/${mes}/previa?unidade=${unidadeId}`));
export const publicarEscala = (queryClient: QueryClient, escalaId: string, unidadeId: string, mes: string) => gravando(queryClient, pedir<EscalaDoMes>('POST', `/api/escalas/${escalaId}/mes/${mes}/publicar?unidade=${unidadeId}`));
export const republicarEscala = (queryClient: QueryClient, escalaId: string, unidadeId: string, mes: string) => gravando(queryClient, pedir<EscalaDoMes>('POST', `/api/escalas/${escalaId}/mes/${mes}/republicar?unidade=${unidadeId}`));

/** 6.273: a remessa. O resumo da confirmação (lido ao abrir a janela), remessar (devolve a escala e o id do PDF da escala executada), o SEI e o desfazer (devolvem a escala do mês). */
export const consultaResumoDaRemessa = (escalaId: string, unidadeId: string, mes: string) =>
  queryOptions({ queryKey: ['remessa', escalaId, unidadeId, mes], queryFn: () => pedir<ResumoDaRemessa>('GET', `/api/escalas/${escalaId}/mes/${mes}/remessa?unidade=${unidadeId}`), staleTime: 0, retry: false });
export async function remessarEscala(queryClient: QueryClient, escalaId: string, unidadeId: string, mes: string, sei: string): Promise<{ documentoId: string | null }> {
  try {
    const r = await pedir<{ escala: EscalaDoMes; documentoId: string | null }>('POST', `/api/escalas/${escalaId}/mes/${mes}/remessar?unidade=${unidadeId}`, { sei: sei.trim() || null });
    guardar(queryClient, r.escala);
    void queryClient.invalidateQueries({ queryKey: ['documentos'] });
    return { documentoId: r.documentoId };
  } catch (e) {
    void queryClient.invalidateQueries({ queryKey: ['escala-do-mes'] });
    throw e;
  }
}
export const mudarSeiDaRemessa = (queryClient: QueryClient, escalaId: string, unidadeId: string, mes: string, sei: string) =>
  gravando(queryClient, pedir<EscalaDoMes>('PUT', `/api/escalas/${escalaId}/mes/${mes}/remessa/sei?unidade=${unidadeId}`, { sei: sei.trim() || null }));
export const desfazerRemessa = (queryClient: QueryClient, escalaId: string, unidadeId: string, mes: string, justificativa: string) =>
  gravando(queryClient, pedir<EscalaDoMes>('POST', `/api/escalas/${escalaId}/mes/${mes}/remessa/desfazer?unidade=${unidadeId}`, { justificativa }));
/** Baixa o PDF da escala executada gerado na remessa (o nome vem da API). */
export const baixarEscalaExecutada = (documentoId: string) => baixarPorGet(`/api/visualizacao/documentos/${documentoId}/pdf`);

/** As alterações no passado da escala no mês, da mais nova para a mais velha (quem lê a escala da unidade as lê; o militar comum recebe 403). */
export const consultaRegistroDoPasado = (escalaId: string, unidadeId: string, mes: string) =>
  queryOptions({ queryKey: ['registro-do-passado', escalaId, unidadeId, mes], queryFn: () => pedir<RegistroDeAlteracao[]>('GET', `/api/escalas/${escalaId}/mes/${mes}/registro?unidade=${unidadeId}`), retry: false });

/**
 * O lote da Grade (6.84): escalar devolve também o id da alocação (o histórico do lote desfaz por ele) e se ela foi movida do turno para a vaga (6.198), o que muda o "Desfazer". A recusa (409) quase
 * sempre é a cota, o choque ou outra pessoa que mexeu antes.
 */
export async function escalarNoLote(queryClient: QueryClient, escalaId: string, unidadeId: string, d: NovaAlocacao): Promise<{ alocacaoId: string | null; movida: boolean; aviso?: string }> {
  let alocacaoId: string | null = null;
  let movida = false;
  let aviso: string | undefined;
  await gravando(
    queryClient,
    pedir<AlocacaoCriada>('POST', `/api/escalas/${escalaId}/alocacoes?unidade=${unidadeId}`, d).then(({ alocacaoId: id, movida: m, aviso: a, ...e }) => {
      alocacaoId = id ?? null;
      movida = m;
      aviso = a;
      return e;
    }),
    [d.militarId],
    { manterOLote: true },
  );
  return { alocacaoId, movida, ...(aviso ? { aviso } : {}) };
}

/** "Desfazer" uma escalada do lote: apaga a alocação sem a marca de remoção. A API recusa (409) se a vaga mudou, se há acúmulo ou se a origem não é manual. */
export async function desfazerEscalada(queryClient: QueryClient, alocacaoId: string, vaga: { guarnicaoId: string | null; funcaoId: string | null }, noLote?: DoLote): Promise<void> {
  try {
    await pedir<{ escalaId: string | null; mes: string }>('POST', `/api/alocacoes/${alocacaoId}/desfazer-escalada`, vaga);
  } finally {
    // com a gravação feita ou recusada, o que depende da escala é lido de novo
    void queryClient.invalidateQueries({ queryKey: ['escala-do-mes'] });
    void queryClient.invalidateQueries({ queryKey: ['candidatos'] });
    // 6.279: do histórico do lote, só a linha dele é lida e o mapa fica (a tela devolve a cota e a vaga)
    atualizarQuemDependeDaEscala(queryClient, doLote(noLote).militares, undefined, doLote(noLote).opcoes);
  }
}
