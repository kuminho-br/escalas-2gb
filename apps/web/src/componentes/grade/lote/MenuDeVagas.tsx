import { Popover } from 'radix-ui';
import { cn } from '@/lib/utils';

export type Plaquinha = { chave: string; texto: string; tracejada?: boolean };

/**
 * O menu de plaquinhas do lote (6.84), colado na célula clicada: uma plaquinha por vaga livre do dia em que o militar cabe, com "Sem função" em primeiro (tracejada); no Remover, uma por
 * serviço do dia e "Os dois". Sem título e sem "Cancelar": o nome e o dia já estão na Grade. Escolher grava e fecha; clicar fora ou Esc fecha sem gravar.
 */
export function MenuDeVagas({ nome, ancora, plaquinhas, carregando, aoEscolher, aoFechar }: { nome: string; ancora: HTMLElement; plaquinhas: Plaquinha[]; carregando: boolean; aoEscolher: (chave: string) => void; aoFechar: () => void }) {
  return (
    <Popover.Root open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <Popover.Anchor virtualRef={{ current: ancora }} />
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={2}
          collisionPadding={8}
          aria-label={nome}
          className="z-50 flex max-w-[min(22rem,calc(100vw-1rem))] flex-wrap gap-1.5 rounded-controle border border-linha bg-superficie p-1.5 font-sans text-tinta shadow-por-cima"
        >
          {carregando && <span role="status" className="px-2 py-1 text-apoio text-apagado">Buscando as vagas…</span>}
          {plaquinhas.map((p) => (
            <button
              key={p.chave}
              type="button"
              onClick={() => aoEscolher(p.chave)}
              className={cn(
                // o texto comprido ("Pronto A · Escala X") quebra em duas linhas em vez de vazar do menu
                'inline-flex min-h-8 max-w-full items-center rounded-controle border px-2.5 py-0.5 text-left font-cond text-corpo font-semibold break-words hover:bg-passa focus-visible:ring-2 focus-visible:ring-tinta max-md:min-h-11',
                p.tracejada ? 'border-dashed border-encaixe text-apagado' : 'border-tinta',
              )}
            >
              {p.texto}
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
