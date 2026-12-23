import { queryOptions } from '@tanstack/react-query';
import type { AncoraDoCiclo, Equipe, NovaAncora, NovoServicoDoPapel, ResultadoDaExclusaoDeEquipe, ServicoDoPapelDaUnidade } from 'contratos';
import { pedir } from './cliente';

// O cadastro das equipes (6.64): a unidade vê as da corporação, as de cima e as dela (`consultaEquipes`, em `militares.ts`); aqui o que o gestor muda.

/** Por rota se cria equipe do tipo ADM ou Pronto (a do Pronto vai para a próxima posição livre do ciclo, 6.98.1); as quatro primeiras do Pronto e a Externa são as padrão da corporação. */
export const incluirEquipe = (unidadeId: string, nome: string, tipo: 'adm' | 'pronto' = 'adm') => pedir<Equipe>('POST', `/api/unidades/${unidadeId}/equipes`, { nome, tipo });
/** Desliga, só para a unidade, uma equipe do Pronto herdada a partir de um mês (aaaa-mm); religar fecha o desligamento (6.98.1). */
export const desligarEquipe = (unidadeId: string, id: string, aPartirDe: string) => pedir<Equipe>('POST', `/api/unidades/${unidadeId}/equipes/${id}/desligar`, { aPartirDe });
export const religarEquipe = (unidadeId: string, id: string, aPartirDe: string) => pedir<Equipe>('POST', `/api/unidades/${unidadeId}/equipes/${id}/religar`, { aPartirDe });
export const renomearEquipe = (id: string, nome: string) => pedir<Equipe>('PATCH', `/api/equipes/${id}`, { nome });
export const reativarEquipe = (id: string) => pedir<Equipe>('PATCH', `/api/equipes/${id}`, { ativa: true });
/** A equipe usada em algum mês não se apaga: a API a desativa e diz isso em `aviso`. */
export const excluirEquipe = (id: string) => pedir<ResultadoDaExclusaoDeEquipe>('DELETE', `/api/equipes/${id}`);

/** A âncora do ciclo (6.111): a que vale para a unidade e as equipes do ciclo. Fica sob `['equipes']`: mudar uma equipe a refaz. */
export const consultaAncora = (unidadeId: string) => queryOptions({ queryKey: ['equipes', 'ancora', unidadeId], queryFn: () => pedir<AncoraDoCiclo>('GET', `/api/unidades/${unidadeId}/ancora-do-ciclo`) });
export const marcarAncora = (unidadeId: string, d: NovaAncora) => pedir<AncoraDoCiclo>('PUT', `/api/unidades/${unidadeId}/ancora-do-ciclo`, d);

/** 6.300: o serviço de cada papel na unidade (o rodízio do Pronto, o Serviço Administrativo e o Serviço Operacional do ADM) e quem o define. Fica sob `['equipes']`. */
export const consultaServicosDosPapeis = (unidadeId: string) =>
  queryOptions({ queryKey: ['equipes', 'papeis', unidadeId], queryFn: () => pedir<ServicoDoPapelDaUnidade[]>('GET', `/api/unidades/${unidadeId}/servicos-dos-papeis`) });
/** Só o administrador troca; `servicoId` nulo faz a unidade voltar a usar o de cima. */
export const trocarServicoDoPapel = (unidadeId: string, d: NovoServicoDoPapel) => pedir<ServicoDoPapelDaUnidade[]>('PUT', `/api/unidades/${unidadeId}/servicos-dos-papeis`, d);
