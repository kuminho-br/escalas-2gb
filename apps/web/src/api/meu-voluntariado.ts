import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { DiaDoVoluntariado, MeuVoluntariado } from 'contratos';
import { pedir } from './cliente';

/** O voluntariado da própria conta no mês: as marcações, os blocos da seção dela, os serviços e a janela que se edita (6.186). */
export const consultaMeuVoluntariado = (mes: string) =>
  queryOptions({ queryKey: ['meu-voluntariado', mes], queryFn: () => pedir<MeuVoluntariado>('GET', `/api/eu/voluntariado/${mes}`) });

/** O militar grava os dias que mudaram no próprio mês. A API devolve o mês como ele ficou, que entra no lugar do que estava. */
export async function salvarMeuVoluntariado(queryClient: QueryClient, mes: string, dias: DiaDoVoluntariado[]): Promise<MeuVoluntariado> {
  try {
    const novo = await pedir<MeuVoluntariado>('PATCH', `/api/eu/voluntariado/${mes}`, { dias });
    queryClient.setQueryData(['meu-voluntariado', mes], novo);
    // o lembrete da tela inicial pode sair: a tela lê o `eu` do que está guardado, então busca de novo agora (só marcar como vencido não bastaria)
    void queryClient.refetchQueries({ queryKey: ['eu'] });
    // quem abre o militar em outra tela vê o mês novo
    void queryClient.invalidateQueries({ queryKey: ['voluntariado'] });
    void queryClient.invalidateQueries({ queryKey: ['voluntariado-militar'] });
    void queryClient.invalidateQueries({ queryKey: ['candidatos'] });
    return novo;
  } catch (e) {
    // o militar pode ter sido escalado enquanto marcava: a tela busca os serviços de novo
    void queryClient.invalidateQueries({ queryKey: ['meu-voluntariado', mes] });
    throw e;
  }
}
