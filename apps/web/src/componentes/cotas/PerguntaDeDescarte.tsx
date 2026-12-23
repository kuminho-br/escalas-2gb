import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';

/**
 * "Descartar as mudanças?" (6.297): a pergunta ao trocar de cota, de mês ou voltar à lista com os dias da cota mexidos e ainda não salvos. Na página (uma janela), nunca no `window.confirm`.
 * Esc e fechar valem "Continuar editando": o que se mexeu fica.
 */
export function PerguntaDeDescarte({ servico, aoContinuar, aoDescartar }: { servico: string; aoContinuar: () => void; aoDescartar: () => void }) {
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoContinuar()}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Descartar as mudanças?</DialogTitle>
          <DialogDescription>{`Os dias de ${servico} têm mudanças que não foram salvas.`}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="secundario" autoFocus onClick={aoContinuar}>Continuar editando</Button>
          <Button type="button" variant="perigoso-cheio" onClick={aoDescartar}>Descartar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
