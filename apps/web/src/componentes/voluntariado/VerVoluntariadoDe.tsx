import { useQuery } from '@tanstack/react-query';
import type { MilitarParaVerVoluntariado } from 'contratos';
import { Search, X } from 'lucide-react';
import { useId, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaMilitaresParaVer } from '@/api/voluntariado';
import { useAtrasado } from '@/lib/useAtrasado';
import { cn } from '@/lib/utils';

/**
 * "Ver o voluntariado de" (6.186.1): a busca por nome ou matrícula, ao lado do Mês. Cada resultado diz se dá para editar ou só para ver. Escolhido um militar, o campo vira o nome dele com um "X",
 * que volta ao próprio. A busca espera a pessoa parar de digitar e só começa com 3 letras (a API recusa menos, e limita as buscas por minuto).
 */
export function VerVoluntariadoDe({ escolhido, aoEscolher, aoVoltar }: { escolhido: string | null; aoEscolher: (militar: MilitarParaVerVoluntariado) => void; aoVoltar: () => void }) {
  const id = useId();
  const [texto, setTexto] = useState('');
  const [aberta, setAberta] = useState(false);
  const [marcada, setMarcada] = useState(0);
  const atual = texto.trim();
  const pronto = useAtrasado(atual, 250);
  const busca = useQuery({ ...consultaMilitaresParaVer(pronto), enabled: pronto.length >= 3 });
  // só o resultado do texto que está na caixa: enquanto a pessoa ainda digita, o resultado do texto anterior não se escolhe
  const achados = atual === pronto && atual.length >= 3 ? (busca.data ?? []) : [];
  const vazio = atual === pronto && atual.length >= 3 && busca.data?.length === 0;
  const aviso = atual.length > 0 && atual.length < 3 ? 'Digite ao menos 3 letras ou a matrícula.' : vazio ? 'Ninguém com esse nome ou matrícula.' : busca.error && atual === pronto ? mensagemDe(busca.error) : null;
  const mostrar = aberta && (achados.length > 0 || aviso !== null);
  const escolher = (m: MilitarParaVerVoluntariado) => {
    setTexto('');
    setAberta(false);
    aoEscolher(m);
  };
  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') return setAberta(false);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      // com a lista fechada, a seta só a abre
      if (!aberta) return setAberta(true);
      if (achados.length) setMarcada((i) => (i + (e.key === 'ArrowDown' ? 1 : achados.length - 1)) % achados.length);
      return;
    }
    if (e.key === 'Enter' && mostrar && achados[marcada]) {
      e.preventDefault();
      escolher(achados[marcada]);
    }
  };

  if (escolhido !== null) {
    return (
      <div className="grid gap-1.5">
        <span className="text-sm font-medium">Ver o voluntariado de</span>
        <span className="inline-flex h-10 items-center gap-2 justify-self-start rounded-md border border-tinta bg-superficie pr-1 pl-3 font-medium">
          {escolhido}
          <button type="button" aria-label="Voltar ao meu voluntariado" title="Voltar ao meu voluntariado" onClick={aoVoltar} className="grid size-7 place-items-center rounded-xs text-apagado hover:bg-passa hover:text-tinta">
            <X aria-hidden className="size-4" />
          </button>
        </span>
      </div>
    );
  }

  return (
    <div className="grid w-full min-w-0 gap-1.5 sm:w-80" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setAberta(false)}>
      <label htmlFor={`${id}-texto`} className="text-sm font-medium">Ver o voluntariado de</label>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-3 left-3 size-4 text-apagado" />
        <input
          id={`${id}-texto`}
          type="search"
          role="combobox"
          aria-expanded={mostrar}
          aria-controls={`${id}-lista`}
          aria-activedescendant={mostrar && achados[marcada] ? `${id}-${achados[marcada].militarId}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          placeholder="Nome ou matrícula"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAberta(true);
            setMarcada(0);
          }}
          onFocus={() => setAberta(true)}
          onKeyDown={teclas}
          className="h-10 w-full rounded-md border border-input bg-superficie pr-3 pl-9"
        />
        {mostrar && (
          // o clique num resultado não tira o foco da caixa (a lista fecharia antes de o clique valer)
          <div onMouseDown={(e) => e.preventDefault()} className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-md border border-linha bg-popover py-1 text-popover-foreground shadow-por-cima">
            <div id={`${id}-lista`} role="listbox" aria-label="Militares">
              {achados.map((m, i) => (
                <button
                  key={m.militarId}
                  id={`${id}-${m.militarId}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={i === marcada}
                  onClick={() => escolher(m)}
                  className={cn('grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] gap-x-2.5 px-2 py-1 text-left hover:bg-passa', i === marcada && 'bg-passa')}
                >
                  <b className="font-cond text-base leading-5 font-semibold">
                    <small className="mr-1 font-sans text-apoio font-medium text-apagado">{m.posto}</small>
                    {m.nomeGuerra}
                  </b>
                  <em className={cn('row-span-2 self-center text-apoio not-italic', m.podeEditar ? 'font-semibold text-tinta' : 'text-apagado')}>{m.podeEditar ? 'Você pode editar' : 'Só para ver'}</em>
                  <span className="truncate text-apoio text-apagado">{`${m.matricula} · ${m.lotacao}`}</span>
                </button>
              ))}
            </div>
            {aviso && <p role="status" className="px-2 py-1.5 text-apoio text-apagado">{aviso}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
