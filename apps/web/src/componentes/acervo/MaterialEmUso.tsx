import type { InstrucaoDoMaterial } from 'contratos';
import { useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { diaCurto } from '@/componentes/quiz/textos';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';

/** O aviso antes de apagar um material usado em instruções em andamento ou futuras (6.245.3): a lista delas e "Apagar mesmo assim". As passadas não entram: só mostram "material apagado". */
export function MaterialEmUso({ titulo, instrucoes, aoApagarMesmoAssim, aoFechar }: { titulo: string; instrucoes: InstrucaoDoMaterial[]; aoApagarMesmoAssim: () => Promise<void>; aoFechar: () => void }) {
  const [erro, setErro] = useState<string | null>(null);
  const [apagando, setApagando] = useState(false);
  const apagar = async () => {
    setErro(null);
    setApagando(true);
    try {
      await aoApagarMesmoAssim();
      aoFechar();
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
      setApagando(false);
    }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent aria-label="Este material está em uso" className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Este material está em uso</DialogTitle>
        </DialogHeader>
        <p className="text-corpo">Este material está em instruções em andamento ou futuras.</p>
        <p className="text-apoio text-apagado">{`Se apagar "${titulo}", elas passam a mostrar "material apagado".`}</p>
        <ul aria-label="Instruções que usam o material" className="divide-y divide-linha rounded-superficie border border-linha">
          {instrucoes.map((i) => (
            <li key={i.id} className="px-3 py-2">
              <b className="font-cond text-nome font-semibold">{i.titulo}</b>
              <span className="block text-apoio text-apagado">{`${i.unidade} · ${diaCurto(i.inicio)} a ${diaCurto(i.fim)}`}</span>
            </li>
          ))}
        </ul>
        {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
        <DialogFooter>
          <Button type="button" variant="discreto" onClick={aoFechar}>Cancelar</Button>
          <Button type="button" variant="perigoso" disabled={apagando} onClick={() => void apagar()}>Apagar mesmo assim</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
