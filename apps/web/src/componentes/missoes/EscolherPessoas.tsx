import { useQuery } from '@tanstack/react-query';
import type { PessoaDoAlcance } from 'contratos';
import { X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { consultaPessoasDoAlcance } from '@/api/missoes';
import { Campo } from '@/componentes/Campo';
import { Input } from '@/componentes/ui/input';

/** Espera a pessoa parar de digitar antes de procurar. */
function useDepoisDeParar(texto: string, ms = 250) {
  const [parado, setParado] = useState(texto);
  useEffect(() => {
    const t = setTimeout(() => setParado(texto), ms);
    return () => clearTimeout(t);
  }, [texto, ms]);
  return parado;
}

const nome = (p: PessoaDoAlcance) => `${p.posto} ${p.nomeGuerra}`;

/** Escolher militares do alcance pelo nome ou pela matrícula (6.102.4): um só, ou vários (a lista marcada na hora). */
export function EscolherPessoas({ multipla, valor, aoMudar, erro }: { multipla: boolean; valor: PessoaDoAlcance[]; aoMudar: (pessoas: PessoaDoAlcance[]) => void; erro?: string }) {
  const id = useId();
  const [texto, setTexto] = useState('');
  const busca = useDepoisDeParar(texto.trim());
  const achadas = useQuery(consultaPessoasDoAlcance(busca));
  const outras = busca.length >= 3 && texto.trim() === busca ? achadas.data?.filter((p) => !valor.some((v) => v.militarId === p.militarId)) : undefined;
  const escolher = (p: PessoaDoAlcance) => {
    aoMudar(multipla ? [...valor, p] : [p]);
    setTexto('');
  };
  return (
    <div className="grid gap-2">
      <Campo id={id} rotulo={multipla ? 'Pessoas' : 'Pessoa'} ajuda="Pelo menos 3 letras do nome, ou a matrícula." erro={erro}>
        <Input id={id} type="search" value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} />
      </Campo>
      {outras && (
        <div className="grid max-h-48 overflow-y-auto rounded-controle border border-linha">
          {outras.length === 0 ? (
            <p className="px-3 py-2 text-apoio text-apagado">Ninguém no seu alcance com esse nome.</p>
          ) : (
            outras.map((p) => (
              <button key={p.militarId} type="button" onClick={() => escolher(p)} className="flex min-h-[var(--altura-controle)] items-center justify-between gap-2 px-3 text-left text-corpo -outline-offset-2 hover:bg-passa">
                <span className="font-medium">{nome(p)}</span>
                <span className="text-apoio text-apagado">{p.unidadeSigla}</span>
              </button>
            ))
          )}
        </div>
      )}
      {valor.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {valor.map((p) => (
            <span key={p.militarId} className="flex items-center gap-1 rounded-controle bg-passa py-0.5 pl-2.5 text-corpo">
              {nome(p)}
              <button type="button" aria-label={`Tirar ${nome(p)}`} onClick={() => aoMudar(valor.filter((v) => v.militarId !== p.militarId))} className="grid size-[var(--altura-controle)] place-items-center rounded-xs text-apagado hover:text-tinta">
                <X aria-hidden className="size-4" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
