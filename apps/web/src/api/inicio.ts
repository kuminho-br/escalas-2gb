import { queryOptions } from '@tanstack/react-query';
import type { AcessosDaPessoa, GestaoAVista, ModulosDaInicial, RodapeDaUnidade, UnidadesNoMapa } from 'contratos';
import { pedir } from './cliente';

/** A unidade de trabalho e o endereço que vale para ela, para o rodapé da tela inicial (6.102.1). */
export const consultaRodape = (unidadeId: string) =>
  queryOptions({
    queryKey: ['inicio', 'rodape', unidadeId],
    queryFn: () => pedir<RodapeDaUnidade>('GET', `/api/unidades/${unidadeId}/rodape`),
    staleTime: 300_000,
  });

/** As unidades com posição no mapa e o grupamento da pessoa, a partir da unidade em que ela trabalha (6.102.7): o rodapé só mostra "Ver no mapa" se alguma tem posição. */
export const consultaUnidadesNoMapa = (unidadeId: string) =>
  queryOptions({
    queryKey: ['inicio', 'no-mapa', unidadeId],
    queryFn: () => pedir<UnidadesNoMapa>('GET', `/api/unidades/no-mapa?unidade=${encodeURIComponent(unidadeId)}`),
    staleTime: 300_000,
  });

/** O sistema responde? Perguntado a cada minuto, sem nova tentativa: a falha é a própria resposta ("Instabilidade"). */
export const consultaSaude = queryOptions({
  queryKey: ['inicio', 'saude'],
  queryFn: () => pedir<{ ok: boolean }>('GET', '/api/saude'),
  refetchInterval: 60_000,
  retry: false,
});

/** Os acessos da pessoa a cada carta nos últimos 30 dias (6.102.2): lidos ao abrir a tela inicial. */
export const consultaAcessos = queryOptions({
  queryKey: ['inicio', 'acessos'],
  queryFn: () => pedir<AcessosDaPessoa>('GET', '/api/eu/acessos'),
  staleTime: 0,
  refetchOnWindowFocus: false,
  retry: false,
});

/**
 * A "Gestão à vista" da tela inicial (6.102.6): quatro números da unidade de trabalho (quem tem nível de acesso nela) ou da própria pessoa; `null` para a conta sem nível e sem militar. Pedida à parte (as vagas montam
 * a escala inteira). Sem nova tentativa: se a API não responde, a seção some, sem mensagem.
 */
export const consultaGestaoAVista = (unidadeId: string) =>
  queryOptions({
    queryKey: ['inicio', 'gestao-a-vista', unidadeId],
    queryFn: () => pedir<GestaoAVista | null>('GET', `/api/inicio/gestao-a-vista?unidade=${encodeURIComponent(unidadeId)}`),
    refetchOnWindowFocus: false,
    retry: false,
    // guardada por 60 s, e o que foi lido não sai da memória da página: ao voltar de outro módulo a seção aparece de pronto (6.176)
    staleTime: 60_000,
    gcTime: Infinity,
  });

/**
 * Os módulos em evidência e a imagem de cada bloco, para a unidade de trabalho (6.183): numa consulta só. Sem nova tentativa: se a API não responde, a tela inicial segue com a arte do sistema e sem evidência.
 * Sempre busca de novo ao abrir a tela (o gestor pode ter posto um módulo em evidência agora há pouco).
 */
export const consultaModulosDaInicial = (unidadeId: string) =>
  queryOptions({
    queryKey: ['inicio', 'modulos', unidadeId],
    queryFn: () => pedir<ModulosDaInicial>('GET', `/api/inicio/modulos?unidade=${encodeURIComponent(unidadeId)}`),
    staleTime: 0,
    retry: false,
  });
