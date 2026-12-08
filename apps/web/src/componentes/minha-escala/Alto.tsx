import { mesPorExtenso, somarMeses } from 'contratos';
import { Bell, ChevronLeft, ChevronRight } from 'lucide-react';
import { type KeyboardEvent, useRef } from 'react';
import { cn } from '@/lib/utils';

export type Aba = 'servicos' | 'permutas';

/** O mês da tela: "Dezembro de 2026" entre as setas. */
export function MesDaTela({ mes, aoMudar }: { mes: string; aoMudar: (mes: string) => void }) {
  const nome = mesPorExtenso(mes);
  return (
    <div className="me-mes" role="group" aria-label="Mês">
      <button type="button" aria-label="Mês anterior" onClick={() => aoMudar(somarMeses(mes, -1))}>
        <ChevronLeft aria-hidden />
      </button>
      <b aria-live="polite">{`${nome.charAt(0).toUpperCase()}${nome.slice(1)}`}</b>
      <button type="button" aria-label="Próximo mês" onClick={() => aoMudar(somarMeses(mes, 1))}>
        <ChevronRight aria-hidden />
      </button>
    </div>
  );
}

/** A faixa do que espera a pessoa: só existe quando há algo a resolver. */
export function Faixa({ esperando, aoVer }: { esperando: number; aoVer: () => void }) {
  return (
    <div className="me-faixa" role="status">
      <Bell aria-hidden />
      <span>
        <b>{esperando === 1 ? '1 permuta espera o seu aceite' : `${esperando} permutas esperam o seu aceite`}</b>
      </span>
      <button type="button" onClick={aoVer}>
        Ver
      </button>
    </div>
  );
}

type Contagem = { aba: Aba; nome: string; n: number | null; pende: boolean };

/** As duas abas, com contagem; as setas do teclado passam de uma para a outra. */
export function Abas({ atual, abas, aoMudar }: { atual: Aba; abas: Contagem[]; aoMudar: (aba: Aba) => void }) {
  const lista = useRef<HTMLDivElement>(null);
  const tecla = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const outra: Aba = atual === 'servicos' ? 'permutas' : 'servicos';
    aoMudar(outra);
    lista.current?.querySelector<HTMLButtonElement>(`#me-aba-${outra}`)?.focus();
  };
  return (
    <div className="me-abas" role="tablist" aria-label="Minha escala" ref={lista} onKeyDown={tecla}>
      {abas.map((a) => (
        <button key={a.aba} type="button" role="tab" id={`me-aba-${a.aba}`} aria-selected={a.aba === atual} aria-controls="me-painel" tabIndex={a.aba === atual ? 0 : -1} onClick={() => aoMudar(a.aba)}>
          {a.nome}
          {a.n !== null && <span className={cn('n', a.pende && 'pende')}>{a.n}</span>}
        </button>
      ))}
    </div>
  );
}
