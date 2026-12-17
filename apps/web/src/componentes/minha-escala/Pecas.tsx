// As peças comuns às permutas e ao mural (6.140.1 e 6.140.2): o serviço em palavras, a ponta da troca, a seção e as opções de serviço das janelas.
import type { ServicoDoMilitar } from 'contratos';
import { ArrowLeftRight, Check, CircleAlert } from 'lucide-react';
import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react';
import { diaCurto, OBSERVACAO_PARA_O_MILITAR } from '@/componentes/permutas/situacao';
import { estiloDaMarca } from '@/lib/cores';
import { diaDaSemanaCurto, horarioCurto } from '@/lib/proximos-servicos';
import { cn } from '@/lib/utils';
import { confete, coresDaFesta } from './efeitos';

export type DoServico = { data: string; servico: string; inicio: string; fim: string; cor: string; vaga: string | null };

/** A cor do serviço na faixa do cartão: a ajustada para leitura (6.246), a mesma do resto do sistema; a do cadastro não muda. */
export const cor = (c: string) => ({ '--cor': estiloDaMarca(c).backgroundColor }) as CSSProperties;

/** "ter 15, Pronto 8h às 20h" */
export const quando = (i: Pick<DoServico, 'data' | 'servico' | 'inicio' | 'fim'>): string => `${diaCurto(i.data)}, ${i.servico} ${horarioCurto(i.inicio, i.fim)}`;

export function Ponta({ rotulo, de }: { rotulo: string; de: DoServico }) {
  return (
    <div className="me-ponta" style={cor(de.cor)}>
      <small>{rotulo}</small>
      <b>{quando(de)}</b>
      <span>{de.vaga ?? 'Guarnição a definir'}</span>
    </div>
  );
}

/** A troca em duas pontas, com a seta entre elas. `outra` é a segunda ponta (um serviço, ou o que ainda falta escolher). */
export function Troca({ meu, outra, passada }: { meu: DoServico; outra: DoServico | ReactNode; passada?: boolean }) {
  const ehServico = !!outra && typeof outra === 'object' && 'data' in (outra as object);
  return (
    <div className="me-troca">
      <Ponta rotulo={passada ? 'Você deixaria' : 'Você deixa'} de={meu} />
      <span className="seta" aria-hidden>
        <ArrowLeftRight />
      </span>
      {ehServico ? <Ponta rotulo={passada ? 'Você assumiria' : 'Você assume'} de={outra as DoServico} /> : (outra as ReactNode)}
    </div>
  );
}

export function Secao({ titulo, n, pende, nada, children }: { titulo: string; n: number; pende?: boolean; nada: string; children: ReactNode[] }) {
  return (
    <section className="me-sec" aria-label={titulo}>
      <h3>
        {titulo}
        <span className={cn('n', pende && n > 0 && 'pende')}>{n}</span>
      </h3>
      {children.length > 0 ? children : <p className="nada">{nada}</p>}
    </section>
  );
}

/** O selo verde da confirmação: cresce, solta uma onda e as partículas. */
export function Selo() {
  const selo = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const t = setTimeout(() => confete(selo.current, coresDaFesta('var(--color-aprovado)')), 120);
    return () => clearTimeout(t);
  }, []);
  return (
    <span ref={selo} className="selo" aria-hidden>
      <Check />
    </span>
  );
}

/** As opções de serviço de uma janela: o dia, quem, o serviço com a vaga e o turno; a escolhida fica marcada. */
export function Opcoes({ nome, servicos, escolhida, aoEscolher }: { nome: string; servicos: (ServicoDoMilitar & { quem: string })[]; escolhida: string; aoEscolher: (id: string) => void }) {
  return (
    <ul className="me-opcoes" aria-label={nome}>
      {servicos.map((s) => {
        const marcada = s.alocacaoId === escolhida;
        return (
          <li key={s.alocacaoId}>
            <button type="button" className="me-opcao" style={cor(s.cor)} aria-pressed={marcada} onClick={() => aoEscolher(marcada ? '' : s.alocacaoId)}>
              <span className="d">
                <b>{Number(s.data.slice(8))}</b>
                <small>{diaDaSemanaCurto(s.data)}</small>
              </span>
              <span className="q">
                <b>{s.quem}</b>
                <span>{[`${s.servico}, ${horarioCurto(s.inicio, s.fim)}`, s.vaga].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="t">
                <span className="sr-only">Turno </span>
                {s.letra}
              </span>
            </button>
            {marcada && s.avisos.length > 0 && (
              <p className="me-aviso mt-1.5">
                <CircleAlert aria-hidden />
                <span>{OBSERVACAO_PARA_O_MILITAR}</span>
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
