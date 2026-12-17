import type { QueryClient } from '@tanstack/react-query';
import type { IdDoModuloComSituacao } from 'contratos';
import { consultaEu } from '@/api/eu';
import { esquecerUnidadeDaAba } from '@/lib/unidade-de-trabalho';
import { emLaboratorio, entrarNoModo, entrarNoModulo, sairDoModo } from './modo';

/**
 * Entra no Laboratório ou volta ao real (6.59): liga ou desliga o modo da aba, esquece a unidade em que as telas trabalhavam (as unidades do espelho são outras) e
 * limpa tudo o que o site tinha guardado das consultas (nada do outro mundo aparece). Quem chama leva a pessoa à tela inicial.
 * `modulo` (6.244.2): liga o modo preso ao módulo em desenvolvimento, em vez do Laboratório inteiro.
 */
export function trocarDeMundo(ligar: boolean, queryClient: QueryClient, modulo?: IdDoModuloComSituacao): void {
  // vindo do real, o `eu` guardado é o da conta: ela vai com a aba (lá dentro o `eu` passa a ser o do perfil de teste)
  if (ligar) {
    const contaReal = emLaboratorio() ? undefined : queryClient.getQueryData(consultaEu.queryKey)?.usuario.id;
    if (modulo) entrarNoModulo(modulo, contaReal);
    else entrarNoModo(contaReal);
  } else sairDoModo();
  esquecerUnidadeDaAba();
  queryClient.clear();
}
