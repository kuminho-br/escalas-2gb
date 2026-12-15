// O cache do serviço das ocorrências (6.210.5): a chave da consulta e a gravação que devolve a ocorrência. Fica à parte para a fila sem sinal e as ações usarem o mesmo, sem uma importar a outra.
import type { QueryClient } from '@tanstack/react-query';
import type { Ocorrencia, ServicoDeOcorrencias } from 'contratos';

export const CHAVE_DO_SERVICO = ['ocorrencias', 'servico'] as const;

/** A ocorrência que a gravação devolveu entra na lista na hora; a releitura logo em seguida traz o resto (as guarnições, a versão). */
export function guardarOcorrencia(queryClient: QueryClient, o: Ocorrencia) {
  queryClient.setQueryData<ServicoDeOcorrencias>(CHAVE_DO_SERVICO, (s) =>
    s && { ...s, ocorrencias: s.ocorrencias.some((x) => x.id === o.id) ? s.ocorrencias.map((x) => (x.id === o.id ? o : x)) : [o, ...s.ocorrencias] },
  );
}

/** A resposta da API é uma ocorrência (e não o `{ id }` da baixa nem o `{ repetido: true }` de um envio repetido)? */
export const ehOcorrencia = (r: unknown): r is Ocorrencia => !!r && typeof r === 'object' && 'estado' in r && 'andamentos' in r;
