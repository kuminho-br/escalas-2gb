import { mesPorExtenso, somarMeses } from 'contratos';
import { Bell, ChevronLeft, ChevronRight } from 'lucide-react';
import { type KeyboardEvent, type MutableRefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { textoDaFaixa } from './texto';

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

/** A faixa do que espera a pessoa: só existe quando há algo a resolver. O sino toca na primeira vez que ela aparece nesta tela. */
export function Faixa({ aceites, ofertas, jaTocou, aoVer }: { aceites: number; ofertas: number; jaTocou: MutableRefObject<boolean>; aoVer: () => void }) {
  const [toca] = useState(() => !jaTocou.current);
  useEffect(() => {
    jaTocou.current = true;
  }, [jaTocou]);
  return (
    <div className={cn('me-faixa', toca && 'toca')} role="status">
      <Bell aria-hidden />
      <span>
        <b>{textoDaFaixa(aceites, ofertas)}</b>
      </span>
      <button type="button" onClick={aoVer}>
        Ver
      </button>
    </div>
  );
}

type Contagem = { aba: Aba; nome: string; n: number | null; pende: boolean };

/** A contagem da aba: pula quando o número muda (não ao abrir). */
function Contador({ n, pende }: { n: number; pende: boolean }) {
  const [anterior, setAnterior] = useState(n);
  const [pulos, setPulos] = useState(0);
  if (n !== anterior) {
    setAnterior(n);
    setPulos((p) => p + 1);
  }
  // a chave nova faz a animação recomeçar a cada mudança
  return (
    <span key={pulos} className={cn('n', pende && 'pende', pulos > 0 && 'pulou')}>
      {n}
    </span>
  );
}

/** As duas abas, com contagem; as setas do teclado passam de uma para a outra. */
export function Abas({ atual, abas, aoMudar }: { atual: Aba; abas: Contagem[]; aoMudar: (aba: Aba) => void }) {
  const lista = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<{ left: string; width: string } | null>(null);
  const contagens = abas.map((a) => a.n).join('|');
  // o cursor fica sob a aba escolhida, e desliza de uma para a outra; a largura muda com a contagem e com a janela
  useLayoutEffect(() => {
    const medir = () => {
      const sel = lista.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (sel) setCursor({ left: `${sel.offsetLeft}px`, width: `${sel.offsetWidth}px` });
    };
    medir();
    window.addEventListener('resize', medir);
    void document.fonts?.ready.then(medir);
    return () => window.removeEventListener('resize', medir);
  }, [atual, contagens]);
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
          {a.n !== null && <Contador n={a.n} pende={a.pende} />}
        </button>
      ))}
      {cursor && <span className="cursor" aria-hidden="true" style={cursor} />}
    </div>
  );
}
