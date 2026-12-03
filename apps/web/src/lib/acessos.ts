// A contagem das entradas em cada carta da tela inicial (6.102.2): por qualquer caminho (a carta, o menu, um link). Navegar dentro da mesma carta não conta, e voltar ao início também não.
import type { CartaContada, NovoAcesso } from 'contratos';
import { useRouterState } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { pedir } from '@/api/cliente';
import { marcarCartaAnterior } from './entrada-no-modulo';
import { cartaDoEndereco } from './modulos';

/** Registra o acesso e esquece: o que falhar não é repetido nem mostrado (é o tamanho de uma carta, não um dado da escala). */
export function registrarAcesso(carta: CartaContada): void {
  void pedir<void>('POST', '/api/eu/acessos', { carta } satisfies NovoAcesso).catch(() => {});
}

/** O observador de navegação, montado uma vez na casca (`_app`). Olha o endereço que de fato abriu (um endereço barrado leva ao início e não conta). */
export function useContarEntradas(): void {
  const local = useRouterState({ select: (s) => s.resolvedLocation });
  const caminho = local?.pathname;
  const busca = (local?.search ?? {}) as Record<string, unknown>;
  const de = busca.de;
  const anterior = useRef<CartaContada | null>(null);
  useEffect(() => {
    if (caminho === undefined) return;
    const carta = cartaDoEndereco(caminho, { de });
    if (carta && carta !== anterior.current) registrarAcesso(carta);
    anterior.current = carta;
    // no início a carta de onde a pessoa veio fica guardada, para a volta
    if (caminho !== '/') marcarCartaAnterior(carta);
  }, [caminho, de]);
  // fora da casca (sair, entrar) não há "de onde veio": a chegada pelo login não tem volta
  useEffect(() => () => marcarCartaAnterior(null), []);
}
