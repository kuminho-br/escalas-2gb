import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '@/componentes/ui/button';

/**
 * A faixa da Grade (6.85.1): fica entre a legenda e a tabela, sem rótulo em cima, com o texto da instrução e, à direita, as ações e o "Cancelar". É genérica: a permuta a usa agora e o lote (6.84) a reaproveita.
 * Esc chama `aoCancelar` (a menos que uma janela esteja aberta por cima, que fica com o Esc). `aviso` é uma frase de recusa que fica junto do texto.
 */
export function FaixaDaGrade({ texto, acoes, aviso, aoCancelar, semCancelar = false, nome = 'Escolha na grade' }: { texto: string; acoes?: ReactNode; aviso?: string | null; aoCancelar: () => void; /** o lote (6.84) fecha por "Concluir" (e Esc): sem o botão "Cancelar" */ semCancelar?: boolean; nome?: string }) {
  // o ouvinte do Esc fica o mesmo entre os desenhos da tela; ele chama sempre a versão mais nova
  const cancelar = useRef(aoCancelar);
  cancelar.current = aoCancelar;
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[role="dialog"]:not([data-ajuda])')) return;
      e.preventDefault();
      cancelar.current();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, []);
  return (
    <section aria-label={nome} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-linha border-l-4 border-l-vinho-texto bg-superficie px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p role="status" className="text-corpo font-medium">{texto}</p>
        {aviso && <p role="alert" className="mt-0.5 text-sm text-alerta">{aviso}</p>}
      </div>
      <div className="flex max-w-full shrink-0 items-center gap-2 max-md:w-full">
        {acoes}
        {!semCancelar && <Button type="button" variant="discreto" className="max-md:h-11" onClick={aoCancelar}>Cancelar</Button>}
      </div>
    </section>
  );
}
