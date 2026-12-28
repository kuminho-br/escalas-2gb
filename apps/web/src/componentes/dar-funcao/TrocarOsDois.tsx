import type { ReactNode } from 'react';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';

/** A pergunta de soltar numa vaga ocupada (6.76): diz para onde cada um vai, e "Trocar" faz a operação. */
export function TrocarOsDois({ aoCancelar, aoTrocar, aoFechar, children }: { aoCancelar: () => void; aoTrocar: () => void; /** 6.314: quem abriu a pergunta diz para onde o foco vai ao fechar (o padrão do diálogo é a vaga que tinha o foco, que já não é uma parada) */ aoFechar?: () => void; children: ReactNode }) {
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoCancelar()}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={aoFechar ? (e) => { e.preventDefault(); aoFechar(); } : undefined}>
        <DialogHeader>
          <DialogTitle>Trocar os dois?</DialogTitle>
          <DialogDescription asChild>
            <div className="grid gap-1 text-corpo text-tinta">{children}</div>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:justify-end">
          <Button type="button" variant="discreto" onClick={aoCancelar}>Cancelar</Button>
          <Button type="button" onClick={aoTrocar}>Trocar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
