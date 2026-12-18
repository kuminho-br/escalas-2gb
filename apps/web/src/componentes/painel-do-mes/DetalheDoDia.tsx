import { Link } from '@tanstack/react-router';
import { CalendarDays, ChevronLeft, ChevronRight, LayoutGrid, PieChart, X } from 'lucide-react';
import { useEffect, useRef, type CSSProperties } from 'react';
import { comUnidade, cotasPorExtenso, diaDaSemana, emHoras, maiuscula, militaresPorExtenso, nomeDoMes, porCento, type Coluna, type Fatia, type Modo } from '@/lib/painel-do-mes';
import { cn } from '@/lib/utils';

const estilo = (v: Record<string, string>) => v as CSSProperties;

/** O que cada item fez no dia: as horas e os militares ou, no modo Cotas, as cotas (e a meta do dia, se houver). */
function Numeros({ modo, emCotas, coluna, f }: { modo: Modo; emCotas: boolean; coluna: Coluna; f: Fatia }) {
  if (modo !== 'cotas') {
    return (
      <>
        {emHoras(f.horas)} <small>· {militaresPorExtenso(f.militares)}</small>
      </>
    );
  }
  const meta = f.item.cota?.metas.get(coluna.data);
  return (
    <>
      {emCotas ? comUnidade(f.valor, true) : emHoras(f.horas)} <small>· {emCotas ? emHoras(f.horas) : cotasPorExtenso(f.vagas)}</small>
      {meta !== undefined && <small> · meta do dia {meta}</small>}
    </>
  );
}

export function DetalheDoDia({ folha, modo, mes, coluna, referencia, emCotas, abaixo, ultimo, aoIr, aoFechar }: {
  /** no celular, dentro da folha (que é quem se anuncia) */
  folha?: boolean;
  modo: Modo;
  mes: string;
  coluna: Coluna;
  referencia: number;
  emCotas: boolean;
  /** com as unidades subordinadas */
  abaixo: boolean;
  /** o último dia do mês */
  ultimo: number;
  aoIr: (dia: number) => void;
  aoFechar: () => void;
}) {
  const diferenca = coluna.valor - referencia;
  // sem largura para os dois, o detalhe fica embaixo do gráfico: ao abrir, ele vem à vista
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!folha) caixa.current?.scrollIntoView?.({ block: 'nearest' });
  }, [folha]);
  const itens = coluna.fatias.filter((f) => f.ligada && f.valor > 0);
  const conta = `Conta o que a unidade lançou nas escalas dela${abaixo ? ' e nas das unidades subordinadas' : ''}`;
  return (
    <div ref={caixa} className="pm-painel" {...(folha ? {} : { role: 'region', 'aria-label': 'Detalhe do dia' })}>
      <div className="cab">
        <h2>
          {maiuscula(diaDaSemana(coluna))}, {coluna.dia} de {nomeDoMes(mes)}
          {coluna.feriado ? <small className="fer">{coluna.feriado}</small> : <small>das 08h às 08h do dia seguinte</small>}
        </h2>
        <button type="button" aria-label="Dia anterior" disabled={coluna.dia === 1} onClick={() => aoIr(coluna.dia - 1)}>
          <ChevronLeft aria-hidden />
        </button>
        <button type="button" aria-label="Próximo dia" disabled={coluna.dia === ultimo} onClick={() => aoIr(coluna.dia + 1)}>
          <ChevronRight aria-hidden />
        </button>
        <button type="button" aria-label="Fechar" onClick={aoFechar}>
          <X aria-hidden />
        </button>
      </div>
      <div className="num">
        <b>{comUnidade(coluna.valor, emCotas)}</b>
        <span>{modo !== 'cotas' ? militaresPorExtenso(coluna.militares) : emCotas ? emHoras(coluna.horas) : cotasPorExtenso(coluna.militares)}</span>
        {modo !== 'funcoes' && (
          <span className={cn('dif', diferenca >= 0 && 'mais')}>
            {diferenca >= 0 ? '+' : '−'}
            {comUnidade(Math.abs(diferenca), emCotas)} {modo === 'cotas' ? 'do ritmo' : 'da média'}
          </span>
        )}
      </div>
      {itens.length ? (
        // os itens crescem de novo quando o dia muda
        <ul key={coluna.data}>
          {itens.map((f) => (
            <li key={f.item.chave}>
              <i style={estilo({ '--c': f.item.cor })} aria-hidden="true" />
              <span>{f.item.nome}</span>
              <span className="h">
                <Numeros modo={modo} emCotas={emCotas} coluna={coluna} f={f} />
              </span>
              <span className="faixa" aria-hidden="true">
                <i style={estilo({ '--c': f.item.cor, '--w': `${porCento(f.valor, coluna.valor)}%` })} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="nota">Nada lançado neste dia no que está ligado.</p>
      )}
      <p className="nota">
        {modo === 'cotas'
          ? `Uma vaga preenchida consome uma cota (RN-33). ${conta}.`
          : `${conta}; o militar que faz o serviço vale pela permuta, e o afastado com serviço lançado conta nas horas.${modo === 'funcoes' ? ' O Expediente e os serviços sem guarnição ficam de fora.' : ''}`}
      </p>
      <div className="acoes">
        <Link to="/grade" search={{ mes, dia: coluna.data }}>
          <LayoutGrid aria-hidden />
          Ver na Grade
        </Link>
        <Link to="/efetivo-por-dia" search={{ data: coluna.data }}>
          <CalendarDays aria-hidden />
          Efetivo do dia
        </Link>
        {modo === 'cotas' && (
          <Link to="/cotas" search={{ mes }}>
            <PieChart aria-hidden />
            Cotas do mês
          </Link>
        )}
      </div>
    </div>
  );
}
