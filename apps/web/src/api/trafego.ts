import { queryOptions } from '@tanstack/react-query';
import type { TrafegoDoBanco } from 'contratos';
import { pedir } from './cliente';

/** O tráfego do banco (6.214): o dia (hoje, ou o `ate` dado) ou a semana que termina hoje. Só o administrador lê. */
export const consultaTrafego = (dias: 1 | 7, ate?: string) =>
  queryOptions({
    queryKey: ['trafego', dias, ate ?? null],
    queryFn: () => pedir<TrafegoDoBanco>('GET', `/api/administracao/trafego?dias=${dias}${ate ? `&ate=${ate}` : ''}`),
  });
