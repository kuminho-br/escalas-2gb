import { Check, Clock, Search, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import type { ReactNode } from 'react';
import type { EstadoDoCampo } from '@/lib/pedido-da-ficha';
import { cn } from '@/lib/utils';

const ICONE = { aguarda: Clock, analise: Search, aprovado: Check, recusado: X } as const;

// Cada estado tem um selo próprio (mockup da Minha ficha, 6.127): "aguardando" é âmbar; "em análise" é azul e só de contorno (está andando, não decidiu nada); "aprovado" é verde e "recusado" é vermelho, os dois cheios (são decisões).
const BASE = 'inline-flex min-h-6 max-w-full items-center gap-1.25 rounded-controle border border-transparent px-2 py-0.5 text-left text-apoio font-medium';
const TOM: Record<EstadoDoCampo, string> = {
  aguarda: 'bg-pendencia-fundo text-pendencia',
  analise: 'border-analise bg-superficie text-analise',
  aprovado: 'bg-aprovado-fundo text-aprovado',
  recusado: 'bg-alerta-fundo text-alerta',
};
// a setinha de quem abre ao tocar: um canto de 6 px girado, que vira para cima com o selo aberto
const SETINHA = "after:ml-0.5 after:size-1.5 after:-translate-y-0.5 after:rotate-45 after:border-r-[1.5px] after:border-b-[1.5px] after:border-current after:content-[''] aria-expanded:after:translate-y-px aria-expanded:after:-rotate-135";

/** O selo do estado de um campo do pedido de atualização: o ícone e o texto (ex.: "Aguardando", "Em análise por 2º SGT FULANO desde 04/12", "Aprovado em 05/12"). */
export function SeloDoEstado({ estado, className, children }: { estado: EstadoDoCampo; className?: string; children: ReactNode }) {
  const Icone = ICONE[estado];
  return (
    <span data-selo-do-estado={estado} className={cn(BASE, TOM[estado], className)}>
      <Icone aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />
      <span className="min-w-0">{children}</span>
    </span>
  );
}

/**
 * O selo que abre os detalhes ao tocar (3C do mockup aprovado): o valor atual, as datas e o motivo da recusa ficam atrás do selo, para a ficha mostrar só o valor que importa. A setinha diz que o selo abre;
 * o foco vai para a janelinha ao abrir (o leitor de tela a lê: o texto mora num portal no fim da página), e Esc ou um toque fora fecham e devolvem o foco ao selo. `rotulo` é o que o leitor de tela diz da janelinha ("Detalhes de Telefone").
 */
export function SeloQueAbre({ estado, rotulo, texto, detalhes }: { estado: EstadoDoCampo; rotulo: string; texto: ReactNode; detalhes: ReactNode }) {
  const Icone = ICONE[estado];
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button type="button" data-selo-do-estado={estado} className={cn(BASE, TOM[estado], SETINHA, 'cursor-pointer')}>
          <Icone aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />
          <span className="min-w-0">{texto}</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label={rotulo}
          align="start"
          sideOffset={4}
          collisionPadding={8}
          className="z-50 w-max max-w-[min(280px,70vw)] rounded-controle border border-linha bg-superficie px-3 py-2.5 text-apoio text-tinta shadow-por-cima outline-hidden"
        >
          {detalhes}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
