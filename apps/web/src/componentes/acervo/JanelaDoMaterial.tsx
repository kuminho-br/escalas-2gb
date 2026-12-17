import { useQueryClient } from '@tanstack/react-query';
import { ROTULO_DA_TAG, TAGS_DO_ACERVO, type MaterialNoAcervo, type TagDoAcervo } from 'contratos';
import { useState, type FormEvent } from 'react';
import { criarMaterial, mudarMaterial } from '@/api/acervo';
import { foiCancelado, mensagemComCampo } from '@/api/cliente';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';

/** Novo material (só link) ou a edição de um material do acervo: o título, o link, uma frase de descrição e as tags (zero ou mais). */
export function JanelaDoMaterial({ unidadeId, pastaId, material, aoFechar }: { unidadeId: string; pastaId: string; material?: MaterialNoAcervo; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const [titulo, setTitulo] = useState(material?.titulo ?? '');
  const [link, setLink] = useState(material?.link ?? '');
  const [descricao, setDescricao] = useState(material?.descricao ?? '');
  const [tags, setTags] = useState<TagDoAcervo[]>(material?.tags ?? []);
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const alternar = (t: TagDoAcervo) => setTags((atual) => (atual.includes(t) ? atual.filter((x) => x !== t) : [...atual, t]));
  const gravar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setGravando(true);
    try {
      const dados = { titulo: titulo.trim(), link: link.trim(), descricao: descricao.trim() || null, tags };
      if (material) await mudarMaterial(queryClient, material.id, dados);
      else await criarMaterial(queryClient, unidadeId, { pastaId, ...dados });
      aoFechar();
    } catch (x) {
      if (!foiCancelado(x)) setErro(mensagemComCampo(x));
      setGravando(false);
    }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader><DialogTitle>{material ? 'Editar o material' : 'Novo material'}</DialogTitle></DialogHeader>
        <form onSubmit={(e) => void gravar(e)} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="material-titulo">Título</Label>
            <Input id="material-titulo" value={titulo} maxLength={120} onChange={(e) => setTitulo(e.target.value)} autoFocus />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="material-link">Link</Label>
            <Input id="material-link" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="material-descricao">Descrição (opcional)</Label>
            <Input id="material-descricao" value={descricao} maxLength={300} onChange={(e) => setDescricao(e.target.value)} />
          </div>
          <fieldset className="grid gap-1.5">
            <legend className="mb-1 text-corpo font-medium">Tags</legend>
            <div className="flex flex-wrap gap-3">
              {TAGS_DO_ACERVO.map((t) => (
                <label key={t} className="flex items-center gap-2 text-corpo">
                  <input type="checkbox" checked={tags.includes(t)} onChange={() => alternar(t)} className="size-4" />
                  {ROTULO_DA_TAG[t]}
                </label>
              ))}
            </div>
          </fieldset>
          {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="button" variant="discreto" onClick={aoFechar}>Cancelar</Button>
            <Button type="submit" disabled={!titulo.trim() || !link.trim() || gravando}>{material ? 'Salvar' : 'Criar o material'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
