import { nomeDoMes, somarMeses, type Cota } from 'contratos';
import { ChevronLeft, Pencil, Trash2 } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { QuadradoDaCor } from '@/componentes/QuadradoDaCor';
import { BarraDosDias } from '@/componentes/cotas/BarraDosDias';
import { CalendarioDaCota } from '@/componentes/cotas/CalendarioDaCota';
import { ReguaDaCota } from '@/componentes/cotas/ReguaDaCota';
import { useRascunhoDosDias } from '@/componentes/cotas/useRascunhoDosDias';
import { Button } from '@/componentes/ui/button';
import { medidasDaRegua } from '@/lib/regua-da-cota';

/**
 * A cota aberta (6.297), a coluna da direita (no celular, a segunda tela): o título com a prioridade e os botões de editar e remover, a régua grande com os números e, embaixo, os dias da
 * cota, com o painel do dia e a barra "Salvar os dias". O rascunho dos dias mora aqui (`useRascunhoDosDias`): a régua e os números acompanham o que se muda, e `aoMudarMudancas` avisa
 * a página, que pergunta antes de trocar de cota ou de mês. A cota que só tem a sobra do mês anterior (sem `id`) abre só para ler. `soLeitura`: quem só consulta e a unidade travada por cima
 * veem tudo, sem os botões de mudar. `comFeriados`: os feriados da unidade só se pedem a quem tem acesso a eles. `estreita`: a tela de celular, com o "‹ Cotas de dezembro" que volta à lista
 * e os botões só com o ícone; `media`: a tela média, em que o painel do dia desce para baixo do calendário.
 */
export function DetalheDaCota({ cota, unidadeId, soLeitura, comFeriados, estreita, media, aoEditar, aoRemover, aoVoltar, aoMudarMudancas }: { cota: Cota; unidadeId: string; soLeitura: boolean; comFeriados: boolean; estreita: boolean; media: boolean; aoEditar: () => void; aoRemover: () => void; aoVoltar: () => void; /** diz à página se os dias têm mudanças ainda não salvas */ aoMudarMudancas?: (sujo: boolean) => void }) {
  const rascunho = useRascunhoDosDias(cota, unidadeId);
  const sujo = rascunho.mudancas > 0;
  useEffect(() => {
    aoMudarMudancas?.(sujo);
    return () => aoMudarMudancas?.(false);
  }, [sujo, aoMudarMudancas]);
  // a régua e os números acompanham o rascunho: as metas que se mexem aparecem na hora
  const comRascunho: Cota = { ...cota, dias: rascunho.lista };
  const m = medidasDaRegua(comRascunho);
  const podeMudar = !soLeitura && cota.id !== null;
  return (
    <section aria-label={`A cota de ${cota.servico}`} className="min-w-0 rounded-superficie border border-linha bg-superficie">
      <header className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-b border-linha px-4 py-3.5">
        {estreita && (
          <Button type="button" variant="discreto" size="sm" className="basis-full justify-start px-0" onClick={aoVoltar}>
            <ChevronLeft aria-hidden />
            {`Cotas de ${nomeDoMes(cota.mes)}`}
          </Button>
        )}
        <div className="mr-auto flex min-w-0 items-center gap-2.5">
          <QuadradoDaCor cor={cota.cor} ajustada className="size-3.5" />
          <h2 className="min-w-0 font-cond text-bloco font-semibold break-words md:text-titulo">{cota.servico}</h2>
          <span className="text-apoio whitespace-nowrap text-apagado">{`prioridade ${cota.prioridade}`}</span>
        </div>
        {podeMudar && (
          <div className="flex gap-1">
            <Button type="button" variant="discreto" aria-label={`Editar cota de ${cota.servico}`} onClick={aoEditar}>
              <Pencil aria-hidden />
              {!estreita && 'Editar'}
            </Button>
            <Button type="button" variant="discreto" className="text-alerta" aria-label={`Remover cota de ${cota.servico}`} onClick={aoRemover}>
              <Trash2 aria-hidden />
              {!estreita && 'Remover'}
            </Button>
          </div>
        )}
      </header>

      <div className="grid gap-4 border-b border-linha px-4 pt-4 pb-4.5">
        <ReguaDaCota cota={comRascunho} grande semTexto />
        <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-[repeat(auto-fit,minmax(6.875rem,1fr))]">
          <Numero rotulo="Do mês">{cota.quantidade}</Numero>
          {cota.sobra && <Numero rotulo={`Sobra de ${nomeDoMes(cota.sobra.mes)}`}>{cota.sobra.quantidade}</Numero>}
          <Numero rotulo="Escalados">
            {m.escalados}
            <small className="font-sans text-corpo font-normal text-apagado">{` de ${m.disponivel}`}</small>
            {cota.usadaPeloSeguinte > 0 && (
              <small className="block font-sans text-apoio font-normal text-apagado">{`${cota.distribuidas} em ${nomeDoMes(cota.mes)} + ${cota.usadaPeloSeguinte} ${cota.usadaPeloSeguinte === 1 ? 'usada' : 'usadas'} em ${nomeDoMes(somarMeses(cota.mes, 1))}`}</small>
            )}
          </Numero>
          <Numero rotulo="Reservas">
            {m.diasComMeta > 0 ? (
              <>
                {m.somaDasMetas}
                <small className="font-sans text-corpo font-normal text-apagado">{` em ${m.diasComMeta} ${m.diasComMeta === 1 ? 'dia' : 'dias'}`}</small>
              </>
            ) : (
              <small className="font-sans text-corpo font-normal text-apagado">só o total</small>
            )}
          </Numero>
          <Numero rotulo="Para o mês seguinte">
            <small className="font-sans text-corpo font-normal text-apagado">{cota.acumula ? 'acumula' : 'não acumula'}</small>
          </Numero>
        </dl>
      </div>

      {cota.id === null ? (
        <p className="px-4 py-3.5 text-apoio text-apagado">{`Só a sobra de ${cota.sobra ? nomeDoMes(cota.sobra.mes) : 'antes'}: este mês não tem cota de ${cota.servico}, então não há dias para ajustar.`}</p>
      ) : (
        <CalendarioDaCota unidadeId={unidadeId} cota={cota} rascunho={rascunho} soLeitura={soLeitura} comFeriados={comFeriados} estreita={estreita} media={media} />
      )}
      {!soLeitura && <BarraDosDias mudancas={rascunho.mudancas} servico={cota.servico} aoDescartar={rascunho.descartar} aoSalvar={() => void rascunho.salvar()} salvando={rascunho.salvando} erro={rascunho.erro} />}
    </section>
  );
}

function Numero({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-apagado">{rotulo}</dt>
      <dd className="m-0 font-cond text-bloco font-semibold">{children}</dd>
    </div>
  );
}
