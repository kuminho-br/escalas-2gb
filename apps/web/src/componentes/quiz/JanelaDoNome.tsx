import type { TemaDoQuiz } from 'contratos';
import { useState, type FormEvent } from 'react';
import { foiCancelado, mensagemComCampo } from '@/api/cliente';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';

/** A janela de dar nome a um tema (com o "Dentro de", quando há temas) ou a um baralho. */
export function JanelaDoNome({ titulo, rotulo, verbo, dentroDe, aoGravar, aoFechar }: { titulo: string; rotulo: string; verbo: string; dentroDe?: TemaDoQuiz[]; aoGravar: (nome: string, temaPaiId: string) => Promise<void>; aoFechar: () => void }) {
  const [nome, setNome] = useState('');
  const [pai, setPai] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const gravar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setGravando(true);
    try {
      await aoGravar(nome.trim(), pai);
      aoFechar();
    } catch (x) {
      if (!foiCancelado(x)) setErro(mensagemComCampo(x));
      setGravando(false);
    }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader><DialogTitle>{titulo}</DialogTitle></DialogHeader>
        <form onSubmit={(e) => void gravar(e)} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="nome-do-quiz">{rotulo}</Label>
            <Input id="nome-do-quiz" value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} autoFocus />
          </div>
          {dentroDe && dentroDe.length > 0 && (
            <div className="grid gap-1.5">
              <Label htmlFor="tema-de-cima">Dentro de</Label>
              <select id="tema-de-cima" value={pai} onChange={(e) => setPai(e.target.value)} className="h-(--altura-controle) rounded-controle border border-encaixe bg-superficie px-2 text-corpo">
                <option value="">Nenhum tema</option>
                {dentroDe.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
            </div>
          )}
          {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="button" variant="discreto" onClick={aoFechar}>Cancelar</Button>
            <Button type="submit" disabled={!nome.trim() || gravando}>{verbo}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
