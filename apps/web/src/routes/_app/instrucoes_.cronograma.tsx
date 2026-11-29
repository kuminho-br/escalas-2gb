import { createFileRoute } from '@tanstack/react-router';
import { CronogramaDaUnidade } from '@/componentes/instrucoes/CronogramaDaUnidade';
import { Moldura } from '@/componentes/Moldura';
import { ehGestorNaUnidade } from '@/api/eu';

export const Route = createFileRoute('/_app/instrucoes_/cronograma')({ component: Cronograma });

/** Instruções › Cronograma (6.88): a gestão da unidade cadastra as instruções, o material e a função do adjunto de dia. */
function Cronograma() {
  const { eu } = Route.useRouteContext();
  return (
    <Moldura titulo="Cronograma das instruções">
      {ehGestorNaUnidade(eu) && !eu.soConsulta ? <CronogramaDaUnidade unidadeId={eu.unidade.id} sigla={eu.unidade.sigla} /> : <p className="max-w-xl text-apagado">O cronograma é cadastrado pelos gestores da unidade.</p>}
    </Moldura>
  );
}
