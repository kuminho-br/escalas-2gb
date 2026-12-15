// Os cartões das ocorrências (6.210.2): três colunas por estado no computador, abas com a contagem no celular. Cada estado tem cor, ícone e nome juntos.
import type { EstadoDaOcorrencia, Ocorrencia } from 'contratos';
import { usePendentes } from '@/api/ocorrencias';
import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/tabs';
import { cn } from '@/lib/utils';
import { emCurso, ESTADOS, faseCurta, faseDoEmpenho, hora, ORDEM_DOS_ESTADOS, tituloDe } from './formatos';
import { IconeDaViatura } from './pecas';
import { SeloNaoEnviado } from './SemSinal';

export function Cartao({ ocorrencia: o, selecionado, aoEscolher }: { ocorrencia: Ocorrencia; selecionado?: boolean; aoEscolher: () => void }) {
  const titulo = tituloDe(o);
  const chips = o.empenhos.filter((e) => !e.tempos.chegou_no_zero);
  const naoEnviada = usePendentes().ocorrencias.has(o.id);
  return (
    <button
      type="button"
      aria-pressed={selecionado ?? false}
      onClick={aoEscolher}
      className="relative grid w-full gap-0.5 overflow-hidden rounded-superficie border border-linha bg-superficie py-2.5 pr-3 pl-4 text-left shadow-apoiada hover:border-encaixe aria-pressed:border-tinta aria-pressed:ring-1 aria-pressed:ring-tinta"
    >
      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1.25', ESTADOS[o.estado].fio)} />
      <span className="flex items-center gap-2">
        <b className="font-cond text-bloco leading-6 font-bold">{hora(o.acionadaEm)}</b>{' '}
        <span className="rounded-xs bg-passa px-1.5 text-apoio font-medium text-apagado">{o.unidade.sigla}</span>
        {naoEnviada && <SeloNaoEnviado className="ml-auto" />}
      </span>
      <span className="font-cond text-nome leading-5.5 font-semibold">{titulo}</span>
      <span className="text-apoio text-apagado">{o.natureza.nome === titulo ? o.municipio.nome : `${o.natureza.nome}, ${o.municipio.nome}`}</span>
      {o.estado === 'finalizada' ? (
        o.encerramento && (
          <span className="mt-0.5 text-apoio font-medium text-aprovado">
            {o.encerramento.motivo.nome}, às {hora(o.encerramento.encerradaEm)}
          </span>
        )
      ) : (
        <>
          {o.relato && <span className="mt-1 line-clamp-2 text-apoio">{o.relato}</span>}
          <span className="mt-1.5 flex flex-wrap gap-1">
            {chips.length ? (
              chips.map((e) => (
                <span key={e.id} className="inline-flex h-6 items-center gap-1.5 rounded-full bg-passa pr-2 pl-1.5 text-apoio leading-none whitespace-nowrap">
                  <IconeDaViatura tipo={e.guarnicao.tipoViatura} className="size-3.5" />
                  <b className="font-cond font-semibold">{e.guarnicao.viatura ?? e.guarnicao.nome}</b> {emCurso(e) ? faseCurta(faseDoEmpenho(e).fase) : 'desviada'}
                </span>
              ))
            ) : (
              <span className="inline-flex h-6 items-center rounded-full bg-alerta-fundo px-2 text-apoio leading-none font-semibold text-alerta">Sem guarnição empenhada</span>
            )}
          </span>
        </>
      )}
    </button>
  );
}

type Props = { ocorrencias: Ocorrencia[]; selecionada?: string; aoEscolher: (id: string) => void };

function Lista({ lista, selecionada, aoEscolher }: { lista: Ocorrencia[]; selecionada?: string; aoEscolher: (id: string) => void }) {
  return (
    <ul className="grid content-start gap-2">
      {lista.length ? (
        lista.map((o) => (
          <li key={o.id} className="min-w-0">
            <Cartao ocorrencia={o} selecionado={o.id === selecionada} aoEscolher={() => aoEscolher(o.id)} />
          </li>
        ))
      ) : (
        <li className="px-0.5 py-2.5 text-apoio text-apagado">Nenhuma.</li>
      )}
    </ul>
  );
}

export function ColunasPorEstado({ ocorrencias, selecionada, aoEscolher }: Props) {
  return (
    <div className="grid min-w-0 grid-cols-3 items-start gap-3.5">
      {ORDEM_DOS_ESTADOS.map((estado) => {
        const { coluna, Icone, faixa } = ESTADOS[estado];
        const lista = ocorrencias.filter((o) => o.estado === estado);
        return (
          <section key={estado} aria-label={coluna} className="grid min-w-0 content-start gap-2">
            <h2 className={cn('flex items-center gap-2 rounded-controle px-2.5 py-1.5 font-cond text-nome leading-5.5 font-semibold', faixa)}>
              <Icone aria-hidden className="size-4.5 shrink-0" strokeWidth={1.8} />
              <span className="min-w-0">{coluna}</span> <span className="ml-auto font-bold">{lista.length}</span>
            </h2>
            <Lista lista={lista} selecionada={selecionada} aoEscolher={aoEscolher} />
          </section>
        );
      })}
    </div>
  );
}

export function AbasPorEstado({ ocorrencias, selecionada, aoEscolher }: Props) {
  const [aba, setAba] = useState<EstadoDaOcorrencia>('acionada');
  return (
    <Tabs value={aba} onValueChange={(v) => setAba(v as EstadoDaOcorrencia)} className="gap-0">
      <TabsList aria-label="Estado" className="grid grid-cols-3 gap-0 bg-superficie">
        {ORDEM_DOS_ESTADOS.map((estado) => {
          const { aba: nome, Icone } = ESTADOS[estado];
          const cor = { acionada: 'text-alerta data-[state=active]:bg-alerta-fundo data-[state=active]:text-alerta data-[state=active]:border-alerta', em_andamento: 'text-pendencia data-[state=active]:bg-pendencia-fundo data-[state=active]:text-pendencia data-[state=active]:border-pendencia', finalizada: 'text-aprovado data-[state=active]:bg-aprovado-fundo data-[state=active]:text-aprovado data-[state=active]:border-aprovado' }[estado];
          return (
            <TabsTrigger key={estado} value={estado} className={cn('h-auto min-h-15 flex-col gap-0.5 border-b-3 px-0.5 py-1.5 text-apoio', cor)}>
              <Icone aria-hidden />
              {nome} <b className="font-cond text-bloco leading-none font-bold">{ocorrencias.filter((o) => o.estado === estado).length}</b>
            </TabsTrigger>
          );
        })}
      </TabsList>
      {ORDEM_DOS_ESTADOS.map((estado) => (
        <TabsContent key={estado} value={estado} className="px-4 py-3.5">
          <Lista lista={ocorrencias.filter((o) => o.estado === estado)} selecionada={selecionada} aoEscolher={aoEscolher} />
        </TabsContent>
      ))}
    </Tabs>
  );
}
