import { useRef, useState, type CSSProperties } from 'react';
import { listaComE } from '@/lib/escala';
import {
  comDecimal, comUnidade, diaLongo, emHoras, escalaDoGrafico, maiuscula, militaresPorExtenso, numero, picoEVale, porCento, SEMANA, type Coluna, type Modo,
} from '@/lib/painel-do-mes';
import { cn } from '@/lib/utils';

const estilo = (v: Record<string, string | number>) => v as CSSProperties;

export type PecasDoGrafico = {
  modo: Modo;
  colunas: Coluna[];
  /** a média do mês ou, no modo Cotas, o ritmo */
  referencia: number;
  emCotas: boolean;
  dia: number | null;
  aoEscolher: (dia: number) => void;
  /** o item da legenda sob o mouse: as outras fatias esmaecem */
  aceso: string | null;
  /** trocou de mês: o gráfico entra pelo lado da seta */
  desliza: 'esq' | 'dir' | null;
};

/** O rótulo da linha de referência: "média 85 h" ou "ritmo 3,9/dia". */
export const rotuloDaReferencia = (modo: Modo, referencia: number, emCotas: boolean) =>
  `${modo === 'cotas' ? 'ritmo' : 'média'} ${emCotas ? `${comDecimal(referencia)}/dia` : emHoras(referencia)}`;

export const rotuloDoDia = (c: Coluna, emCotas: boolean) => `${maiuscula(diaLongo(c))}, ${comUnidade(c.valor, emCotas)}`;

/** O que foi desenhado, embaixo do gráfico. */
export function Rodape({ modo, colunas }: { modo: Modo; colunas: Coluna[] }) {
  const feriados = colunas.filter((c) => c.feriado).map((c) => `${c.dia} (${c.feriado})`);
  return (
    <div className="pm-pe">
      {modo !== 'funcoes' && (
        <span>
          <i className="tr" aria-hidden="true" />
          {modo === 'cotas' ? 'ritmo: a quantidade do mês dividida pelos dias' : 'média do mês'}
        </span>
      )}
      {modo === 'cotas' && (
        <span>
          <i className="mt" aria-hidden="true" />
          meta do dia da cota
        </span>
      )}
      <span>
        <i className="q" aria-hidden="true" />
        sábado e domingo
      </span>
      {feriados.length > 0 && (
        <span>
          <i className="p" aria-hidden="true" />
          feriado: {listaComE(feriados)}
        </span>
      )}
      <span>Dia de serviço: das 08h às 08h.</span>
    </div>
  );
}

/** As colunas do mês, uma por dia de serviço, desenhadas em caixas próprias. */
export function Grafico({ modo, colunas, referencia, emCotas, dia, aoEscolher, aceso, desliza }: PecasDoGrafico) {
  const [sob, setSob] = useState<number | null>(null);
  // o rótulo da linha pulsa quando ela muda de altura (e não ao abrir)
  const inicial = useRef(referencia);
  const mudou = useRef(false);
  if (referencia !== inicial.current) mudou.current = true;
  const n = colunas.length;
  const { teto, passo } = escalaDoGrafico(Math.max(...colunas.map((c) => c.valor)), referencia, emCotas);
  const { pico, vale } = picoEVale(colunas)!;
  const passos = Array.from({ length: Math.round(teto / passo) }, (_, i) => (i + 1) * passo);
  const altura = (v: number) => `${porCento(v, teto)}%`;
  const apontada = sob === null ? null : colunas[sob];
  // o modo Funções (6.252) mostra só o que está escalado: sem a linha da média nem o dia mais cheio e o mais vazio
  const compara = modo !== 'funcoes';
  return (
    <>
      <div className="pm-graf" style={estilo({ '--n': n })}>
        <div className="pm-eixo-y" aria-hidden="true">
          {passos.map((t) => (
            <span key={t} style={{ bottom: altura(t) }}>{numero(t)}</span>
          ))}
        </div>
        <div className="pm-plano">
          {passos.map((t) => (
            <div key={t} className="pm-grade" style={{ bottom: altura(t) }} />
          ))}
          {compara && (
            <div className="pm-media" style={{ bottom: altura(referencia) }}>
              <span key={referencia} className={mudou.current ? 'pulsa' : undefined}>{rotuloDaReferencia(modo, referencia, emCotas)}</span>
            </div>
          )}
          <div className={cn('pm-cols', desliza && `pm-desliza-${desliza}`)}>
            {colunas.map((c, i) => (
              <button
                key={c.data}
                type="button"
                className={cn('pm-col', c.fimDeSemana && 'fds', dia === c.dia && 'on', compara && (c === pico ? 'pico' : c === vale && 'vale'))}
                style={estilo({ '--h-barra': altura(c.valor) })}
                aria-pressed={dia === c.dia}
                aria-label={rotuloDoDia(c, emCotas)}
                onClick={() => aoEscolher(c.dia)}
                onMouseEnter={() => setSob(i)}
                onMouseLeave={() => setSob(null)}
                onFocus={() => setSob(i)}
                onBlur={() => setSob(null)}
              >
                <span className="pm-barra">
                  {c.fatias.map((f) => (
                    <span
                      key={f.item.chave}
                      data-item={f.item.chave}
                      className={cn('pm-fatia', aceso !== null && aceso !== f.item.chave && 'apagada')}
                      style={estilo({ '--c': f.item.cor, '--i': i, height: altura(f.ligada ? f.valor : 0) })}
                    />
                  ))}
                </span>
                {c.meta > 0 && <span className="pm-meta" style={{ bottom: altura(c.meta) }} title={`meta do dia: ${comUnidade(c.meta, emCotas)}`} />}
                <span className="pm-topo-h" aria-hidden="true">
                  {compara && (c === pico ? <em>mais cheio</em> : c === vale && <em>mais vazio</em>)}
                  {numero(c.valor)}
                </span>
              </button>
            ))}
          </div>
          {apontada && (
            <div className="pm-dica" role="tooltip" style={estilo({ left: `${((sob! + 0.5) / n) * 100}%`, top: `${100 - porCento(apontada.valor, teto)}%`, '--lado': sob! < 3 ? '-12%' : sob! > n - 4 ? '-88%' : '-50%' })}>
              <b>{maiuscula(diaLongo(apontada))}{apontada.feriado ? ` · ${apontada.feriado}` : ''}</b>
              {comUnidade(apontada.valor, emCotas)} em {militaresPorExtenso(apontada.militares)}
              {apontada.fatias.some((f) => f.ligada && f.valor > 0) && (
                <ul>
                  {apontada.fatias.filter((f) => f.ligada && f.valor > 0).map((f) => (
                    <li key={f.item.chave}>
                      <i style={estilo({ '--c': f.item.cor })} aria-hidden="true" />
                      <span>{f.item.nome}</span>
                      <span>{comUnidade(f.valor, emCotas)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
        <div className="pm-eixo-x" aria-hidden="true">
          {colunas.map((c) => (
            <div key={c.data} className={cn('pm-dia', c.fimDeSemana && 'fds', c.feriado && 'fer')} title={c.feriado ?? undefined}>
              {c.dia}
              <small>
                <span className="longo">{SEMANA[c.semana]}</span>
                <span className="curto">{SEMANA[c.semana]!.charAt(0)}</span>
              </small>
            </div>
          ))}
        </div>
      </div>
      <Rodape modo={modo} colunas={colunas} />
    </>
  );
}
