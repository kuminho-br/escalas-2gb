import { useQuery } from '@tanstack/react-query';
import { ROTULO_DA_TAG, TAGS_DO_ACERVO, type TagDoAcervo } from 'contratos';
import { FileText } from 'lucide-react';
import { useState } from 'react';
import { consultaBuscaDoAcervo } from '@/api/acervo';
import { mensagemDe } from '@/api/cliente';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';

/** "Escolher do acervo" (6.245.1): o material da instrução vem do acervo; busca pelo nome ou pela tag e junta o que a unidade da instrução vê. */
export function EscolherDoAcervo({ unidadeId, aoEscolher, aoFechar, desabilitado }: { unidadeId: string; aoEscolher: (materialId: string) => Promise<void>; aoFechar: () => void; desabilitado: boolean }) {
  const [texto, setTexto] = useState('');
  const [tag, setTag] = useState<TagDoAcervo | null>(null);
  const q = texto.trim();
  const busca = useQuery(consultaBuscaDoAcervo(unidadeId, q, tag));
  // só o material que a unidade da instrução vê: o de baixo a API recusa
  const materiais = (busca.data ?? []).filter((a) => a.tipo === 'material' && !a.deBaixo);
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Escolher do acervo</DialogTitle>
          <DialogDescription>Busque o material pelo nome ou pela tag.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Input aria-label="Buscar material no acervo" placeholder="Nome do material" value={texto} onChange={(e) => setTexto(e.target.value)} className="min-w-0 flex-1" autoFocus />
          <select aria-label="Tag do material" value={tag ?? ''} onChange={(e) => setTag((e.target.value || null) as TagDoAcervo | null)} className="h-(--altura-controle) rounded-controle border border-encaixe bg-superficie px-2 text-corpo">
            <option value="">Todas as tags</option>
            {TAGS_DO_ACERVO.map((t) => <option key={t} value={t}>{ROTULO_DA_TAG[t]}</option>)}
          </select>
        </div>
        {busca.error && <p role="alert" className="text-alerta">{mensagemDe(busca.error)}</p>}
        {q.length < 2 && !tag && <p className="text-corpo text-apagado">Digite pelo menos 2 letras ou escolha uma tag.</p>}
        {busca.data && materiais.length === 0 && <p className="text-corpo text-apagado">Nenhum material encontrado.</p>}
        <ul aria-label="Materiais do acervo" className="divide-y divide-linha">
          {materiais.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <FileText aria-hidden className="size-4 shrink-0 text-apagado" />
              <span className="min-w-0 flex-1">
                <b className="block font-cond text-nome font-semibold">{m.nome}</b>
                <small className="block truncate text-apoio text-apagado">{m.caminho}</small>
              </span>
              <Button type="button" variant="secundario" disabled={desabilitado} aria-label={`Juntar ${m.nome}`} onClick={() => void aoEscolher(m.id)}>Juntar</Button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
