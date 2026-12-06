import type { CandidatosDaEnquete, CategoriaDaEnquete, PessoaDaEnquete } from 'contratos';
import { useRef, useState, type KeyboardEvent } from 'react';
import { Espera } from '@/componentes/resposta/Espera';
import { NOME_JORNADA } from '@/lib/militares';
import { normalizarBusca } from '@/lib/texto';

type Props = {
  categoria: CategoriaDaEnquete;
  /** os candidatos da categoria; sem eles, ainda carregando (ou o erro) */
  lista?: CandidatosDaEnquete[number];
  erro?: string | null;
  aoEscolher: (p: PessoaDaEnquete) => void;
  /** na categoria sem ninguém para escolher: seguir sem ela */
  aoSeguir: () => void;
};

const LUPA = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <circle cx="11" cy="11" r="6.5" />
    <path d="M16 16l4.5 4.5" />
  </svg>
);

/** A lista na frente do lado da vez (mockup, `gaveta`): a busca no alto, sem acento, e os candidatos; as setas andam pela lista. */
export function GavetaDeCandidatos({ categoria, lista, erro, aoEscolher, aoSeguir }: Props) {
  const [busca, setBusca] = useState('');
  const ul = useRef<HTMLUListElement>(null);
  const nome = NOME_JORNADA[categoria.jornada];
  const de = `do ${nome}`;

  if (lista && !lista.candidatos.length) {
    return (
      <div className="enq-gaveta sem-ninguem">
        <p className="vazio">Ninguém para escolher nesta categoria.</p>
        <button type="button" className="enq-botao" onClick={aoSeguir}>Seguir</button>
      </div>
    );
  }

  const q = normalizarBusca(busca);
  const todos = lista?.candidatos ?? [];
  const achados = q ? todos.filter((p) => normalizarBusca(p.nomeGuerra).includes(q)) : todos;
  const militares = (n: number) => `${n} ${n === 1 ? 'militar' : 'militares'}`;
  const conta = q ? `${militares(achados.length)} com esse nome` : `${militares(todos.length)} ${de}${lista?.foraDaLista ? '. Você não aparece na lista.' : '.'}`;

  function andar(e: KeyboardEvent) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const botoes = [...(ul.current?.querySelectorAll('button') ?? [])];
    const i = botoes.indexOf(document.activeElement as HTMLButtonElement);
    // da busca, a seta para baixo entra na lista
    const proximo = i < 0 ? (e.key === 'ArrowDown' ? botoes[0] : undefined) : botoes[i + (e.key === 'ArrowDown' ? 1 : -1)];
    if (proximo) {
      e.preventDefault();
      proximo.focus();
    }
  }

  return (
    <div className="enq-gaveta" onKeyDown={andar}>
      <label className="enq-busca">
        {LUPA}
        <input type="search" placeholder="Buscar pelo nome de guerra" aria-label="Buscar pelo nome de guerra" autoComplete="off" value={busca} onChange={(e) => { setBusca(e.target.value); ul.current?.scrollTo?.(0, 0); }} />
      </label>
      <p className="conta" aria-live="polite">{lista ? conta : ''}</p>
      {!lista ? (
        erro ? <p role="alert" className="vazio">{erro}</p> : <Espera className="py-2" />
      ) : (
        <ul ref={ul} aria-label={categoria.nome}>
          {achados.length ? (
            achados.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => aoEscolher(p)}>
                  <b><i>{p.posto}</i> {p.nomeGuerra}</b>
                  <small>{p.lotacao}</small>
                </button>
              </li>
            ))
          ) : (
            <li className="vazio">Ninguém com esse nome no {nome}. Confira como se escreve o nome de guerra.</li>
          )}
        </ul>
      )}
    </div>
  );
}
