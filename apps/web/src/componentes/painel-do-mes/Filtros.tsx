import type { EstadoDoPainel, GuarnicaoDoPainel } from 'contratos';
import { Check } from 'lucide-react';
import { Fragment, type CSSProperties } from 'react';
import { Selecao } from '@/componentes/Selecao';
import { emHoras, MODOS, NOME_DO_ESTADO, numero, type ItemDoPainel, type Medida, type Modo } from '@/lib/painel-do-mes';

/** O alto do cartão: o modo, a medida (no modo Cotas) e o estado da escala; embaixo, a legenda que liga, desliga e (ao passar o mouse) acende um item o mês inteiro. */
export function Filtros({ modo, medida, aoMudarModo, aoMudarMedida, guarnicoes, guarnicaoId, aoEscolherGuarnicao, aviso, itens, ligados, totais, estadosVisiveis, estados, aoAlternarEstado, aoAlternarItem, aoAcender }: {
  modo: Modo;
  medida: Medida;
  aoMudarModo: (modo: Modo) => void;
  aoMudarMedida: (medida: Medida) => void;
  /** o seletor de guarnição do modo Funções (6.252): as da unidade, a escolhida (nulo é "Todas") e a troca */
  guarnicoes: GuarnicaoDoPainel[];
  guarnicaoId: string | null;
  aoEscolherGuarnicao: (guarnicaoId: string | null) => void;
  /** o que o modo deixa de fora */
  aviso: string | null;
  itens: ItemDoPainel[];
  ligados: Set<string>;
  /** o total do mês de cada item, pela chave */
  totais: Map<string, { horas: number; vagas: number }>;
  estadosVisiveis: EstadoDoPainel[];
  estados: Record<EstadoDoPainel, boolean>;
  aoAlternarEstado: (estado: EstadoDoPainel) => void;
  aoAlternarItem: (item: ItemDoPainel) => void;
  aoAcender: (chave: string | null) => void;
}) {
  const primeiroSeparado = itens.find((i) => i.separado)?.chave;
  return (
    <>
      <div className="pm-modos">
        <span className="pm-seg pm-modo" role="group" aria-label="Modo">
          {MODOS.map(([m, nome]) => (
            <button key={m} type="button" aria-pressed={modo === m} onClick={() => aoMudarModo(m)}>
              {nome}
            </button>
          ))}
        </span>
        {modo === 'cotas' && (
          <span className="pm-seg pm-unidade" role="group" aria-label="Medir em">
            {([['horas', 'Horas'], ['cotas', 'Cotas']] as const).map(([m, nome]) => (
              <button key={m} type="button" aria-pressed={medida === m} onClick={() => aoMudarMedida(m)}>
                <Check aria-hidden />
                {nome}
              </button>
            ))}
          </span>
        )}
        {modo === 'funcoes' && (
          <label className="pm-guarnicao">
            <span>Guarnição</span>
            <Selecao value={guarnicaoId ?? ''} onChange={(e) => aoEscolherGuarnicao(e.target.value || null)} className="w-auto min-w-36">
              <option value="">Todas</option>
              {guarnicoes.map((g) => (
                <option key={g.id} value={g.id}>{g.nome}</option>
              ))}
            </Selecao>
          </label>
        )}
        <div className="pm-grupo">
          <span>Escala</span>
          <span className="pm-seg" role="group" aria-label="Estado da escala">
            {estadosVisiveis.map((e) => (
              <button key={e} type="button" aria-pressed={estados[e]} onClick={() => aoAlternarEstado(e)}>
                <Check aria-hidden />
                {NOME_DO_ESTADO[e]}
              </button>
            ))}
          </span>
        </div>
      </div>
      <div className="pm-legenda">
        <div className="pm-servs" role="group" aria-label="Itens no gráfico">
          {itens.map((item) => (
            <Fragment key={item.chave}>
              {item.chave === primeiroSeparado && <span className="pm-sep" aria-hidden="true" />}
              <button
                type="button"
                className="pm-serv"
                aria-pressed={ligados.has(item.chave)}
                title={item.dica}
                style={{ '--c': item.cor } as CSSProperties}
                onClick={() => aoAlternarItem(item)}
                onMouseEnter={() => aoAcender(item.chave)}
                onMouseLeave={() => aoAcender(null)}
                onFocus={() => aoAcender(item.chave)}
                onBlur={() => aoAcender(null)}
              >
                <i aria-hidden="true" className={item.listrado ? 'listrado' : undefined} />
                {item.nome} <small>{item.cota ? `${numero(totais.get(item.chave)?.vagas ?? 0)} de ${numero(item.cota.quantidade)}` : emHoras(totais.get(item.chave)?.horas ?? 0)}</small>
              </button>
            </Fragment>
          ))}
        </div>
        {aviso && <span className="pm-aviso">{aviso}</span>}
      </div>
    </>
  );
}
