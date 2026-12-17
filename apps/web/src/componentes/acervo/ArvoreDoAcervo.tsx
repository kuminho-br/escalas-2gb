import { Link } from '@tanstack/react-router';
import type { ConteudoDaPasta } from 'contratos';
import { Folder, FolderOpen } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * As pastas em lista com recuo: o caminho até a pasta aberta e as pastas de dentro dela. Cada pasta aberta pede só os filhos dela (ponto 18): a árvore inteira nunca vem de uma vez.
 * "de baixo": a pasta é de uma unidade abaixo (só quem monta a vê).
 */
export function ArvoreDoAcervo({ conteudo }: { conteudo: ConteudoDaPasta }) {
  const caminho = conteudo.caminho;
  const linha = 'flex min-h-(--altura-controle) items-center gap-2 rounded-controle px-2 text-corpo hover:bg-passa';
  return (
    <nav aria-label="Pastas" className="rounded-superficie border border-linha bg-superficie p-2">
      <ul className="grid">
        <li>
          <Link to="/instrucoes/acervo" search={{}} aria-current={caminho.length === 0 ? 'page' : undefined} className={cn(linha, caminho.length === 0 && 'bg-passa font-semibold')}>
            <FolderOpen aria-hidden className="size-4 shrink-0 text-apagado" />
            <span className="min-w-0 flex-1">Acervo</span>
          </Link>
        </li>
        {caminho.map((p, i) => {
          const atual = i === caminho.length - 1;
          return (
            <li key={p.id}>
              <Link to="/instrucoes/acervo" search={{ pasta: p.id }} aria-current={atual ? 'page' : undefined} className={cn(linha, atual && 'bg-passa font-semibold')} style={{ paddingLeft: `${0.5 + (i + 1)}rem` }}>
                {atual ? <FolderOpen aria-hidden className="size-4 shrink-0 text-vinho-texto" /> : <Folder aria-hidden className="size-4 shrink-0 text-apagado" />}
                <span className="min-w-0 flex-1">{p.nome}</span>
              </Link>
            </li>
          );
        })}
        {conteudo.pastas.map((p) => (
          <li key={p.id}>
            <Link to="/instrucoes/acervo" search={{ pasta: p.id }} className={linha} style={{ paddingLeft: `${0.5 + (caminho.length + 1)}rem` }}>
              <Folder aria-hidden className="size-4 shrink-0 text-apagado" />
              <span className="min-w-0 flex-1">{p.nome}</span>
              {p.deBaixo && <span className="text-apoio text-apagado">de baixo</span>}
            </Link>
          </li>
        ))}
      </ul>
      {conteudo.pastas.length === 0 && <p className="px-2 py-1 text-apoio text-apagado">{caminho.length === 0 ? 'Nenhuma pasta ainda.' : 'Nenhuma pasta dentro desta.'}</p>}
    </nav>
  );
}
