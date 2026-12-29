import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { DiaDoVoluntariado, FaixaDeDisponibilidade, LivreNaFaixa, MilitarParaVerVoluntariado, RegistroDeAlteracao, VisaoDoVoluntariado, VoluntariadoDoMes, VoluntariadoDoMilitar } from 'contratos';
import { pedir } from './cliente';

export const consultaVoluntariadoDoMes = (unidadeId: string, mes: string) =>
  queryOptions({ queryKey: ['voluntariado', unidadeId, mes], queryFn: () => pedir<VoluntariadoDoMes>('GET', `/api/unidades/${unidadeId}/voluntariado/${mes}`) });

/** A Visão do mês (6.319): quantos voluntários estão livres em cada dia e faixa. A chave começa por 'voluntariado': salvar o voluntariado de alguém a invalida junto com a lista. */
export const consultaVisaoDoMes = (unidadeId: string, mes: string) =>
  queryOptions({ queryKey: ['voluntariado', unidadeId, mes, 'visao'], queryFn: () => pedir<VisaoDoVoluntariado>('GET', `/api/unidades/${unidadeId}/voluntariado/${mes}/visao`) });

/** Quem está livre numa faixa de um dia (6.319), lido na hora do toque numa célula da visão. */
export const consultaLivresNaFaixa = (unidadeId: string, faixa: FaixaDeDisponibilidade) =>
  queryOptions({
    queryKey: ['voluntariado', unidadeId, faixa.data.slice(0, 7), 'visao', faixa.data, faixa.inicio, faixa.fim],
    queryFn: () => pedir<LivreNaFaixa[]>('GET', `/api/unidades/${unidadeId}/voluntariado/${faixa.data.slice(0, 7)}/visao/livres?${new URLSearchParams({ data: faixa.data, inicio: faixa.inicio, fim: faixa.fim })}`),
  });

export const consultaVoluntariadoDoMilitar = (militarId: string, mes: string) =>
  queryOptions({ queryKey: ['voluntariado-militar', militarId, mes], queryFn: () => pedir<VoluntariadoDoMilitar>('GET', `/api/militares/${militarId}/voluntariado/${mes}`) });

/** "Ver o voluntariado de": quem casa com o nome ou a matrícula, com o "pode editar" de cada um (6.186). */
export const consultaMilitaresParaVer = (texto: string) =>
  queryOptions({ queryKey: ['voluntariado-busca', texto], queryFn: () => pedir<MilitarParaVerVoluntariado[]>('GET', `/api/voluntariado/militares?texto=${encodeURIComponent(texto)}`) });

/** Grava os dias que mudaram no mês de um militar (6.186). A API devolve o mês dele como ficou; a lista do mês e as Correções são buscadas de novo. */
export async function alterarVoluntariado(queryClient: QueryClient, militarId: string, mes: string, dias: DiaDoVoluntariado[]): Promise<VoluntariadoDoMilitar> {
  try {
    const novo = await pedir<VoluntariadoDoMilitar>('PATCH', `/api/militares/${militarId}/voluntariado/${mes}`, { dias });
    queryClient.setQueryData(['voluntariado-militar', militarId, mes], novo);
    // o militar pode ser a própria conta (a Confecção): o mês dela e o lembrete saem do que está guardado
    void queryClient.invalidateQueries({ queryKey: ['meu-voluntariado', mes] });
    void queryClient.refetchQueries({ queryKey: ['eu'] });
    // a correção que acabou de entrar no registro aparece na seção "Correções"
    void queryClient.invalidateQueries({ queryKey: ['voluntariado-registro', militarId] });
    void queryClient.invalidateQueries({ queryKey: ['candidatos'] });
    await queryClient.invalidateQueries({ queryKey: ['voluntariado'] });
    return novo;
  } catch (e) {
    // o militar pode ter sido escalado enquanto se marcava: a tela busca os serviços de novo
    void queryClient.invalidateQueries({ queryKey: ['voluntariado-militar', militarId, mes] });
    throw e;
  }
}

/** As correções que o escalante fez no que o militar marcou, da mais nova para a mais velha. */
export const consultaRegistroDoVoluntariado = (militarId: string, mes: string) =>
  queryOptions({ queryKey: ['voluntariado-registro', militarId, mes], queryFn: () => pedir<RegistroDeAlteracao[]>('GET', `/api/militares/${militarId}/voluntariado/${mes}/registro`) });
