import { queryOptions } from '@tanstack/react-query';
import type { CandidatosDaEnquete, MinhaEnquete, NovoVoto } from 'contratos';
import { pedir } from './cliente';

/** A enquete dos destaques da pessoa (6.122). Só no sistema real; sem resposta (ou 404), não há carta. */
export const consultaMinhaEnquete = queryOptions({ queryKey: ['enquete', 'minha'], queryFn: () => pedir<MinhaEnquete>('GET', '/api/enquetes/minha'), staleTime: 30_000, retry: false });

export type EstadoDaCartaDaEnquete = 'pendente' | 'votado' | 'oficial';

/** A carta no mosaico: o votante sem voto a vê pendente, com voto a vê votada, e some para ele no encerramento; o oficial acompanha. Sem enquete, nada. */
export function estadoDaCarta(m: MinhaEnquete | undefined): EstadoDaCartaDaEnquete | null {
  if (!m?.enquete) return null;
  if (m.papel === 'oficial') return 'oficial';
  if (m.enquete.encerrada) return null;
  return m.meuVoto ? 'votado' : 'pendente';
}

export const consultaCandidatos = (enqueteId: string) => queryOptions({ queryKey: ['enquete', enqueteId, 'candidatos'], queryFn: () => pedir<CandidatosDaEnquete>('GET', `/api/enquetes/${enqueteId}/candidatos`), staleTime: 30_000 });

/** O voto, de uma vez; volta a enquete da pessoa, já com ele. */
export const votar = (enqueteId: string, votos: NovoVoto['votos']) => pedir<NonNullable<MinhaEnquete>>('POST', `/api/enquetes/${enqueteId}/voto`, { votos });
