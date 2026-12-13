import type { ServicoQueSai } from 'contratos';
import { useId } from 'react';
import { Button } from '@/componentes/ui/button';
import { servicosPorDia } from '@/lib/afastamentos';

/**
 * 6.107: o que a janela do afastamento diz antes de gravar: os serviços do período, por dia, e que o que já começou fica. Enquanto confere (ou quando a conferência falha), diz isso.
 * 6.175: o título não diz mais "serão removidos": quem lança escolhe, nos botões da janela, se eles ficam ou saem.
 */
export function ServicosQueSaem({ conferindo, falhou, servicos, passou, aoTentar }: { conferindo: boolean; falhou: boolean; servicos: ServicoQueSai[]; passou: boolean; aoTentar: () => void }) {
  const titulo = useId();
  return (
    <div aria-live="polite" className="grid gap-2 empty:hidden">
      {conferindo && <p className="text-sm text-apagado">Conferindo os serviços do período…</p>}
      {falhou && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-alerta">
          <span>Não deu para conferir os serviços do período.</span>
          <Button type="button" variant="secundario" size="xs" onClick={aoTentar}>Tentar de novo</Button>
        </p>
      )}
      {!conferindo && servicos.length > 0 && (
        <div role="group" aria-labelledby={titulo} className="grid gap-1 rounded-md bg-pendencia-fundo px-2.5 py-2 text-sm text-pendencia">
          <p id={titulo} className="font-medium">Serviços no período:</p>
          <ul className="grid gap-0.5">
            {servicosPorDia(servicos).map((d) => <li key={d.data}>{d.texto}</li>)}
          </ul>
        </div>
      )}
      {passou && <p className="text-sm text-apagado">Os dias e turnos que já começaram ficam como estão; o escalante decide.</p>}
    </div>
  );
}
