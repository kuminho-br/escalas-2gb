import { useEffect, useState } from 'react';
import { FaixaRefletiva } from '@/componentes/FaixaRefletiva';
import { cn } from '@/lib/utils';

/**
 * A espera do sistema de estilo: a faixa refletiva fina (6.102.2) no alto do lugar reservado para o que vai aparecer. Só aparece depois de 200 ms, para a tela não piscar quando a
 * resposta é rápida (até lá, o lugar já está reservado). "Carregando…" é só para leitor de tela. `altura` (px) é a do conteúdo que vai chegar; sem ela, o espaço de `linhas` linhas.
 */
export function Espera({ linhas = 3, altura, className }: { linhas?: number; altura?: number; className?: string }) {
  const [vista, setVista] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setVista(true), 200);
    return () => clearTimeout(t);
  }, []);
  const estilo = altura ? { minHeight: `${altura}px` } : undefined;
  if (!vista) return <div aria-hidden style={estilo} />;
  return (
    <div role="status" style={estilo} className={cn('grid content-start gap-2', className)}>
      <span className="sr-only">Carregando…</span>
      {/* o lugar do que vai chegar: sem a altura, o de `linhas` linhas de 44 px com 8 px entre elas (o recuo do `className` fica por fora) */}
      <div data-lugar="" style={altura ? undefined : { minHeight: `${linhas * 44 + (linhas - 1) * 8}px` }}>
        <FaixaRefletiva modo="enchendo" tamanho="fina" />
      </div>
    </div>
  );
}
