// O modo preso ao módulo em desenvolvimento (6.244.2, item 218). O módulo em desenvolvimento aparece na tela inicial de quem foi liberado, mas lá dentro só usa os dados de teste (o espelho): ao abrir as
// rotas dele a aba entra no modo (`laboratorio:modulo`), e ao sair delas volta à conta de verdade. Tudo é decidido no `beforeLoad` do `_app`, ANTES de a tela ser desenhada: desenhar a tela do módulo no
// mundo errado dispararia pedidos que o real recusa (404). Quem não está liberado nem chega aqui: a barreira `modulo.ve` o leva à tela inicial, sem pedido nenhum.
import type { QueryClient } from '@tanstack/react-query';
import type { IdDoModuloComSituacao } from 'contratos';
import { useSyncExternalStore } from 'react';
import { consultaEu, type EuDaApi } from '@/api/eu';
import { buscarPerfilEmUso } from '@/api/laboratorio';
import { moduloDaRota } from '@/lib/modulos';
import { aoMudarModo, moduloEmTeste } from './modo';
import { trocarDeMundo } from './trocar-de-mundo';

/** Em que módulo em desenvolvimento a aba está testando agora (muda na hora, para a faixa aparecer e sumir). */
export const useModuloEmTeste = (): IdDoModuloComSituacao | null => useSyncExternalStore(aoMudarModo, moduloEmTeste, () => null);

/**
 * (b) A aba está no modo de um módulo e a rota é de fora dele: volta à conta de verdade, sem apagar a lembrança do perfil (o servidor a guarda). Vem ANTES de ler o `eu`, para ele já ser o da conta.
 */
export function sairDoModuloSeSaiu(queryClient: QueryClient, pathname: string): void {
  const modulo = moduloEmTeste();
  if (modulo && moduloDaRota(pathname) !== modulo) trocarDeMundo(false, queryClient);
}

/** Até quando o `eu` da aba vale ao entrar numa rota de módulo em desenvolvimento (6.244.3): o que a aba leu há menos que isto não é lido de novo. */
const PRAZO_DO_EU_NO_MODULO_MS = 5_000;

/**
 * (a) A rota é de um módulo em desenvolvimento a que a conta foi liberada e a aba ainda está no real: pergunta ao servidor o perfil de teste da conta. Com perfil, liga o modo do módulo e lê o `eu` do perfil
 * (`dados` novo). Sem perfil, devolve `escolherPerfilDe`: a casca mostra a escolha do perfil no lugar da tela, e a escolha liga o modo. Qualquer outro caso devolve o `eu` como veio.
 */
export async function entrarNoModuloDaRota(
  queryClient: QueryClient,
  pathname: string,
  dados: EuDaApi,
  /** `preload`: a rota está só sendo carregada de antemão (o mouse sobre o link): não mexe no modo. `abortada`: a navegação que chamou já foi trocada por outra. */
  navegacao: { preload?: boolean; abortada?: () => boolean } = {},
): Promise<{ dados: EuDaApi | null; escolherPerfilDe: IdDoModuloComSituacao | null }> {
  const modulo = moduloDaRota(pathname);
  const doModulo = (e: EuDaApi) => !navegacao.preload && modulo !== null && moduloEmTeste() !== modulo && !!e.modulos?.emDesenvolvimento.includes(modulo) && !!e.modulos.liberado.includes(modulo);
  if (!modulo || !doModulo(dados)) return { dados, escolherPerfilDe: null };
  // 6.244.3: o `eu` da aba pode estar velho (o módulo foi publicado ou a liberação saiu depois de a aba abrir): só aqui, a ponto de entrar no modo, ele é lido de novo se passou de 5 s. Sem isso, o perfil
  // de teste não existe (a escolha abriria à toa) ou o PUT daria 404. Sem conexão, vale o que a aba tem.
  const lido = await queryClient.fetchQuery({ ...consultaEu, staleTime: PRAZO_DO_EU_NO_MODULO_MS }).catch(() => dados);
  if (!lido) return { dados: null, escolherPerfilDe: null };
  dados = lido;
  if (!doModulo(dados)) return { dados, escolherPerfilDe: null };
  const perfil = await buscarPerfilEmUso().catch(() => null);
  // a pessoa foi para outra tela enquanto o servidor respondia: ligar o modo agora o deixaria ligado fora do módulo
  if (navegacao.abortada?.()) return { dados, escolherPerfilDe: null };
  if (!perfil) return { dados, escolherPerfilDe: modulo };
  trocarDeMundo(true, queryClient, modulo);
  const doPerfil = await queryClient.ensureQueryData(consultaEu);
  // o servidor encerrou o modo por trás (a sessão no Laboratório acabou): a aba voltou ao real, e a escolha do perfil se oferece
  return moduloEmTeste() ? { dados: doPerfil, escolherPerfilDe: null } : { dados: doPerfil, escolherPerfilDe: modulo };
}
