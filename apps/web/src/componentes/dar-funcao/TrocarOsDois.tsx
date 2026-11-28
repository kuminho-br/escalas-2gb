import type { ReactNode } from 'react';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';

/** A pergunta de soltar numa vaga ocupada (6.76): diz para onde cada um vai, e "Trocar" faz a operação. */
export function TrocarOsDois({ aoCancelar, aoTrocar, children }: { aoCancelar: () => void; aoTrocar: () => void; children: ReactNode }) {
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoCancelar()}>
      <DialogContent className="sm:max-w-md">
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
