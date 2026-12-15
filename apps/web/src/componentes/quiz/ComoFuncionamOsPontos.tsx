import { Fragment, useEffect, useState } from 'react';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/componentes/ui/dialog';

/** Os pontos como a API conta (`apps/api/src/quiz/pontos.ts`). */
const PONTOS: [quando: string, vale: string][] = [
  ['Acertou na hora', '1000'],
  ['Acertou na metade do tempo', '750'],
  ['Acertou no último segundo', '500'],
  ['Errou ou não respondeu', '0'],
  ['A cada 3 acertos seguidos', '+200'],
];

/**
 * "Como funcionam os pontos" (6.205, decisão 16): abre por cima da sala, sem tirar o militar dela. `perguntaNoAr` é o id da pergunta no ar: uma pergunta nova fecha a folha, para o tempo dela
 * não correr escondido.
 */
export function ComoFuncionamOsPontos({ perguntaNoAr }: { perguntaNoAr: string | null }) {
  const [aberta, setAberta] = useState(false);
  useEffect(() => {
    if (perguntaNoAr) setAberta(false);
  }, [perguntaNoAr]);
  return (
    <Dialog open={aberta} onOpenChange={setAberta}>
      <DialogTrigger asChild>
        <Button type="button" variant="discreto" className="justify-self-center underline underline-offset-4 max-md:min-h-11">Como funcionam os pontos</Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Como funcionam os pontos</DialogTitle>
          <DialogDescription>O acerto vale de 500 a 1000: quanto mais rápido, mais pontos.</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-2">
          {PONTOS.map(([quando, vale]) => (
            <Fragment key={quando}>
              <dt className="text-corpo">{quando}</dt>
              <dd className="text-right font-numero text-bloco font-bold tabular-nums">{vale}</dd>
            </Fragment>
          ))}
        </dl>
        {perguntaNoAr && <p className="text-corpo text-apagado">O tempo da pergunta continua correndo.</p>}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="secundario" className="max-sm:min-h-11">Fechar</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
