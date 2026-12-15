// As consultas de depois do serviço (6.210.4), sobre as rotas de pacotes/contratos/src/ocorrencias-consultas.ts: a Tabela e o Histórico, o Espelho do Mapa e os Incêndios florestais.
// A chave da Tabela começa pela do serviço: o que atualiza o serviço (cada ação sobre uma ocorrência) atualiza a Tabela também. O dia que ainda corre é relido de tempos em tempos.
import { queryOptions } from '@tanstack/react-query';
import type { EspelhoDoMapa, FiltroDeEstado, IncendiosFlorestais, TabelaDeOcorrencias } from 'contratos';
import { baixarPorGet, pedir } from './cliente';
import { DE_QUANTO_EM_QUANTO } from './ocorrencias';

const relida = (emAndamento: boolean) => (emAndamento ? DE_QUANTO_EM_QUANTO : false);
const comDia = (caminho: string, dia: string, resto: Record<string, string | undefined> = {}) => {
  const q = new URLSearchParams({ dia, ...Object.fromEntries(Object.entries(resto).filter(([, v]) => v)) as Record<string, string> });
  return `${caminho}?${q}`;
};

export type FiltroDaTabela = { estado?: FiltroDeEstado; sb?: string };

export const consultaTabela = (dia: string, hoje: string, filtro: FiltroDaTabela) =>
  queryOptions({
    queryKey: ['ocorrencias', 'servico', 'tabela', dia, filtro.estado ?? null, filtro.sb ?? null],
    queryFn: () => pedir<TabelaDeOcorrencias>('GET', comDia('/api/ocorrencias/tabela', dia, filtro)),
    refetchInterval: relida(dia >= hoje),
    // a tela de antes fica enquanto a nova chega: trocar o filtro não pisca
    placeholderData: (anterior) => anterior,
  });

export const consultaEspelho = (dia: string, hoje: string) =>
  queryOptions({ queryKey: ['ocorrencias', 'espelho', dia], queryFn: () => pedir<EspelhoDoMapa>('GET', comDia('/api/ocorrencias/espelho', dia)), refetchInterval: relida(dia >= hoje), retry: false });

export const consultaIncendios = (dia: string, hoje: string) =>
  queryOptions({ queryKey: ['ocorrencias', 'incendios', dia], queryFn: () => pedir<IncendiosFlorestais>('GET', comDia('/api/ocorrencias/incendios-florestais', dia)), refetchInterval: relida(dia >= hoje), retry: false });

/** Baixa a planilha do Espelho ou dos Incêndios do dia. */
export const baixarEspelho = (dia: string) => baixarPorGet(comDia('/api/ocorrencias/espelho/exportar', dia), `espelho-do-mapa-${dia}.xlsx`);
export const baixarIncendios = (dia: string) => baixarPorGet(comDia('/api/ocorrencias/incendios-florestais/exportar', dia), `incendios-florestais-${dia}.xlsx`);
