import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ROTULO_DA_TAG, TAGS_DO_ACERVO, type TagDoAcervo } from 'contratos';
import { FileText, Folder, Layers } from 'lucide-react';
import { mensagemDe } from '@/api/cliente';
import { consultaBuscaDoAcervo } from '@/api/acervo';
import { Input } from '@/componentes/ui/input';

const ICONE = { pasta: Folder, material: FileText, baralho: Layers } as const;
const ROTULO = { pasta: 'Pasta', material: 'Material', baralho: 'Baralho' } as const;

/** A busca do acervo: o nome (2 letras ou mais) e a tag; os achados levam à pasta em que estão. */
export function BuscaDoAcervo({ unidadeId, texto, tag, aoMudar }: { unidadeId: string; texto: string; tag: TagDoAcervo | null; aoMudar: (q: string, tag: TagDoAcervo | null) => void }) {
  const q = texto.trim();
  const busca = useQuery(consultaBuscaDoAcervo(unidadeId, q, tag));
  const buscando = q.length >= 2 || tag !== null;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input aria-label="Buscar no acervo" placeholder="Buscar por nome" value={texto} onChange={(e) => aoMudar(e.target.value, tag)} className="max-w-sm flex-1" />
        <select aria-label="Tag" value={tag ?? ''} onChange={(e) => aoMudar(texto, (e.target.value || null) as TagDoAcervo | null)} className="h-(--altura-controle) rounded-controle border border-encaixe bg-superficie px-2 text-corpo">
          <option value="">Todas as tags</option>
          {TAGS_DO_ACERVO.map((t) => <option key={t} value={t}>{ROTULO_DA_TAG[t]}</option>)}
        </select>
      </div>
      {buscando && busca.error && <p role="alert" className="text-alerta">{mensagemDe(busca.error)}</p>}
      {buscando && busca.data && (
        busca.data.length === 0 ? (
          <p className="text-corpo text-apagado">Nada encontrado.</p>
        ) : (
          <ul aria-label="Achados" className="grid gap-1">
            {busca.data.map((a) => {
              const Icone = ICONE[a.tipo];
              return (
                <li key={`${a.tipo}-${a.id}`}>
                  <Link to="/instrucoes/acervo" search={{ pasta: a.pastaId }} className="flex min-h-11 items-center gap-3 rounded-controle border border-linha px-3 py-2 hover:bg-passa">
                    <Icone aria-hidden className="size-4 shrink-0 text-apagado" />
                    <span className="min-w-0 flex-1">
                      <b className="font-cond text-nome font-semibold">{a.nome}</b>
                      <small className="block truncate text-apoio text-apagado">{`${ROTULO[a.tipo]}${a.caminho ? ` · ${a.caminho}` : ''}`}</small>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )
      )}
    </div>
  );
}
