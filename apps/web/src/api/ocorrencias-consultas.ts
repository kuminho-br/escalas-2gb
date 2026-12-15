// As consultas de depois do serviço (6.210.4), sobre as rotas de pacotes/contratos/src/ocorrencias-consultas.ts: a Tabela e o Histórico, o Espelho do Mapa e os Incêndios florestais.
// A chave da Tabela começa pela do serviço: o que atualiza o serviço (cada ação sobre uma ocorrência) atualiza a Tabela também. O dia que ainda corre é relido de tempos em tempos.
import { queryOptions } from '@tanstack/react-query';
import type { EspelhoDoMapa, FiltroDeEstado, IncendiosFlorestais, TabelaDeOcorrencias } from 'contratos';
import { baixarPorGet } from './cliente';
import { DE_QUANTO_EM_QUANTO } from './ocorrencias';
import { comMarca, lerComMarca } from './ocorrencias-marca';

const relida = (emAndamento: boolean) => (emAndamento ? DE_QUANTO_EM_QUANTO : false);
/** O dia em andamento é dado ao vivo (6.213): sem o cache de 30 s e relido ao voltar à aba. Um dia que já passou segue o cache padrão. */
const aoVivo = (emAndamento: boolean) => (emAndamento ? { staleTime: 0, refetchOnWindowFocus: true } : {});
const comDia = (caminho: string, dia: string, resto: Record<string, string | undefined> = {}) => {
  const q = new URLSearchParams({ dia, ...Object.fromEntries(Object.entries(resto).filter(([, v]) => v)) as Record<string, string> });
  return `${caminho}?${q}`;
};

export type FiltroDaTabela = { estado?: FiltroDeEstado; sb?: string };

export const consultaTabela = (dia: string, hoje: string, filtro: FiltroDaTabela) =>
  queryOptions({
    queryKey: ['ocorrencias', 'servico', 'tabela', dia, filtro.estado ?? null, filtro.sb ?? null],
    queryFn: ({ client, queryKey }) => lerComMarca<TabelaDeOcorrencias>(client, queryKey, (marca) => comMarca(comDia('/api/ocorrencias/tabela', dia, filtro), marca)),
    refetchInterval: relida(dia >= hoje),
    ...aoVivo(dia >= hoje),
    // a tela de antes fica enquanto a nova chega: trocar o filtro não pisca
    placeholderData: (anterior) => anterior,
  });

export const consultaEspelho = (dia: string, hoje: string) =>
  queryOptions({ queryKey: ['ocorrencias', 'espelho', dia], queryFn: ({ client, queryKey }) => lerComMarca<EspelhoDoMapa>(client, queryKey, (marca) => comMarca(comDia('/api/ocorrencias/espelho', dia), marca)), refetchInterval: relida(dia >= hoje), ...aoVivo(dia >= hoje), retry: false });

export const consultaIncendios = (dia: string, hoje: string) =>
  queryOptions({ queryKey: ['ocorrencias', 'incendios', dia], queryFn: ({ client, queryKey }) => lerComMarca<IncendiosFlorestais>(client, queryKey, (marca) => comMarca(comDia('/api/ocorrencias/incendios-florestais', dia), marca)), refetchInterval: relida(dia >= hoje), ...aoVivo(dia >= hoje), retry: false });

/** Baixa a planilha do Espelho ou dos Incêndios do dia. */
export const baixarEspelho = (dia: string) => baixarPorGet(comDia('/api/ocorrencias/espelho/exportar', dia), `espelho-do-mapa-${dia}.xlsx`);
export const baixarIncendios = (dia: string) => baixarPorGet(comDia('/api/ocorrencias/incendios-florestais/exportar', dia), `incendios-florestais-${dia}.xlsx`);
