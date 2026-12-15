// A casca dos formulários das ocorrências (6.210.2): janela no computador e tela cheia no celular, com o título, o corpo que rola e o rodapé sempre à vista.
import { X } from 'lucide-react';
import type { FormEvent, ReactNode } from 'react';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/componentes/ui/dialog';

export function Janela({ titulo, descricao, aoFechar, aoEnviar, rodape, nota, erro, children }: {
  titulo: string;
  descricao: ReactNode;
  aoFechar: () => void;
  /** Sem isto a janela não é um formulário (o empenho, que grava pelo botão de cada linha). */
  aoEnviar?: () => void;
  rodape: ReactNode;
  /** A frase do rodapé, à esquerda dos botões. */
  nota?: ReactNode;
  erro?: string | null;
  children: ReactNode;
}) {
  const miolo = (
    <>
      <div className="grid min-h-0 flex-1 content-start gap-3.5 overflow-y-auto px-5 py-4">{children}</div>
      {erro && (
        <p role="alert" className="bg-alerta-fundo px-5 py-2 text-apoio font-medium text-alerta">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-linha bg-passa px-5 py-3 max-md:*:data-[slot=button]:h-12 max-md:*:data-[slot=button]:flex-1">
        {nota && <p className="flex-1 basis-45 text-apoio text-apagado max-md:basis-full">{nota}</p>}
        {rodape}
      </div>
    </>
  );
  return (
    <Dialog open onOpenChange={(aberta) => !aberta && aoFechar()}>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[calc(100dvh-3rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-155 max-md:top-0 max-md:left-0 max-md:h-dvh max-md:max-h-dvh max-md:max-w-full max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none max-md:border-0"
      >
        <header className="flex items-start gap-2.5 border-b border-linha py-3.5 pr-3 pl-5">
          <div className="min-w-0 flex-1">
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription className="mt-0.5 text-apoio">{descricao}</DialogDescription>
          </div>
          <Button type="button" variant="discreto" size="icon" aria-label="Fechar" onClick={aoFechar}>
            <X aria-hidden />
          </Button>
        </header>
        {aoEnviar ? (
          <form
            noValidate
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              // a janela de ajuste pode abrir de dentro de outra janela com formulário: o envio não sobe
              e.stopPropagation();
              aoEnviar();
            }}
          >
            {miolo}
          </form>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">{miolo}</div>
        )}
      </DialogContent>
    </Dialog>
  );
}
