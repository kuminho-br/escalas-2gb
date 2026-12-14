import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { DiaDoVoluntariado, MilitarParaVerVoluntariado, RegistroDeAlteracao, VoluntariadoDoMes, VoluntariadoDoMilitar } from 'contratos';
import { pedir } from './cliente';

export const consultaVoluntariadoDoMes = (unidadeId: string, mes: string) =>
  queryOptions({ queryKey: ['voluntariado', unidadeId, mes], queryFn: () => pedir<VoluntariadoDoMes>('GET', `/api/unidades/${unidadeId}/voluntariado/${mes}`) });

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
