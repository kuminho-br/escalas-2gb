import { queryOptions } from '@tanstack/react-query';
import type { MinhaFicha } from 'contratos';
import { pedir } from './cliente';

export const consultaMinhaFicha = queryOptions({ queryKey: ['minha-ficha'], queryFn: () => pedir<MinhaFicha>('GET', '/api/eu/ficha') });
