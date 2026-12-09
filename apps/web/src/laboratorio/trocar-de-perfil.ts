import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { escolherPerfilDeTeste } from '@/api/laboratorio';
import { mensagemDe } from '@/api/cliente';
import { podeDescartar } from '@/componentes/AlteracoesPendentes';
import { trocarDeMundo } from './trocar-de-mundo';

/**
 * Trocar para um perfil de teste (6.59, 6.137): serve para entrar no Laboratório (o cartão da tela inicial) e para trocar de perfil (a faixa, com o nível e o usuário). Com alteração pendente a pessoa é
 * avisada antes (o que está digitado se perde ao trocar de mundo), e, ao desistir, nada muda e nada é pedido. Trocar liga o modo, limpa as consultas e leva à tela inicial do Laboratório.
 * Devolve `true` quando trocou.
 */
export function useTrocarDePerfil(aoTrocar?: () => void) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [trocando, setTrocando] = useState(false);

  async function trocar(perfilId: string): Promise<boolean> {
    if (!podeDescartar()) return false;
    setErro(null);
    setTrocando(true);
    try {
      await escolherPerfilDeTeste(perfilId);
    } catch (e) {
      setErro(mensagemDe(e));
      setTrocando(false);
      return false;
    }
    trocarDeMundo(true, queryClient);
    setTrocando(false);
    aoTrocar?.();
    await router.invalidate();
    await router.navigate({ to: '/', ignoreBlocker: true });
    return true;
  }

  return { trocar, trocando, erro };
}
