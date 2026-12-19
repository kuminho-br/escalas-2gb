import { Check } from 'lucide-react';
import { useId, useState } from 'react';
import { Campo } from '@/componentes/Campo';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';

/** O campo que pede o "sim" do voluntário PJES (6.272): ao aprovar, a SP escreve o número do processo, que vem preenchido com o que a ficha já tem. */
export const pedeProcesso = (c: { campo: string; pedido: unknown }) => c.campo === 'voluntarioPjes' && c.pedido === true;

/**
 * O "Aprovar" do "sim" do voluntário PJES (6.272, item 210): antes de decidir, o campo "Número do processo" (até 60 caracteres), já preenchido com o processo atual da ficha. "Confirmar aprovação" manda o número; a
 * recusa do servidor (sem processo) aparece no campo (`erro`), e a janela segue aberta. O "não" não passa por aqui: aprova direto.
 */
export function AprovarComProcesso({ inicial, erro, ocupado, aoConfirmar, aoVoltar }: { inicial: string | null; erro?: string; ocupado: boolean; aoConfirmar: (processo: string) => void; aoVoltar: () => void }) {
  const id = useId();
  const [processo, setProcesso] = useState(inicial ?? '');
  return (
    <form onSubmit={(e) => { e.preventDefault(); aoConfirmar(processo.trim()); }} className="grid w-full gap-1.5">
      <Campo id={id} rotulo="Número do processo" erro={erro}>
        <Input id={id} value={processo} maxLength={60} className="bg-superficie" onChange={(e) => setProcesso(e.target.value)} />
      </Campo>
      <div className="flex flex-wrap gap-1.5">
        <Button type="submit" size="sm" className="px-2.5 text-apoio" disabled={ocupado}>
          <Check aria-hidden className="size-3.5" strokeWidth={2} />
          Confirmar aprovação
        </Button>
        <Button type="button" variant="discreto" size="sm" className="px-2.5 text-apoio" disabled={ocupado} onClick={aoVoltar}>Voltar</Button>
      </div>
    </form>
  );
}
