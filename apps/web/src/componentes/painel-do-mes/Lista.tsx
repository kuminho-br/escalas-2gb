import type { CSSProperties } from 'react';
import { comUnidade, escalaDoGrafico, numero, picoEVale, porCento, SEMANA } from '@/lib/painel-do-mes';
import { cn } from '@/lib/utils';
import { Rodape, rotuloDoDia, type PecasDoGrafico } from './Grafico';

const estilo = (v: Record<string, string | number>) => v as CSSProperties;

/** No celular, o mês em barras deitadas: uma linha por dia, que rola para baixo. */
export function Lista({ modo, colunas, referencia, emCotas, dia, aoEscolher, aceso, desliza }: PecasDoGrafico) {
  const { teto } = escalaDoGrafico(Math.max(...colunas.map((c) => c.valor)), referencia, emCotas);
  const { pico, vale } = picoEVale(colunas)!;
  const largura = (v: number) => `${porCento(v, teto)}%`;
  // o modo Funções (6.252) mostra só o que está escalado: sem a marca da média nem o dia mais cheio e o mais vazio
  const compara = modo !== 'funcoes';
  return (
    <>
      <div className={cn('pm-lista', desliza && `pm-desliza-${desliza}`)}>
        {colunas.map((c, i) => (
          <button
            key={c.data}
            type="button"
            className={cn('pm-linha', c.fimDeSemana && 'fds', dia === c.dia && 'on', compara && (c === pico ? 'pico' : c === vale && 'vale'))}
            aria-pressed={dia === c.dia}
            aria-label={rotuloDoDia(c, emCotas)}
            onClick={() => aoEscolher(c.dia)}
          >
            <span className="d">
              {c.dia}
              <small>{SEMANA[c.semana]}</small>
              {c.feriado && <span className="pt" title={c.feriado} />}
            </span>
            <span className="trilho">
              {c.fatias.map((f) => (
                <i
                  key={f.item.chave}
                  data-item={f.item.chave}
                  className={cn(aceso !== null && aceso !== f.item.chave && 'apagada')}
                  style={estilo({ '--c': f.item.cor, '--i': i, '--w': largura(f.ligada ? f.valor : 0) })}
                />
              ))}
              {c.meta > 0 && <span className="mta" style={estilo({ '--x': largura(c.meta) })} title={`meta do dia: ${comUnidade(c.meta, emCotas)}`} />}
              {compara && <span className="med" style={estilo({ '--x': largura(referencia) })} />}
            </span>
            <span className="h">{numero(c.valor)}</span>
          </button>
        ))}
      </div>
      <Rodape modo={modo} colunas={colunas} />
    </>
  );
}
