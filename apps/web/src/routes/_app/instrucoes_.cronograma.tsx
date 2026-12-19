import { createFileRoute } from '@tanstack/react-router';
import { CronogramaDaUnidade } from '@/componentes/instrucoes/CronogramaDaUnidade';
import { Moldura } from '@/componentes/Moldura';
import { ehGestorNaUnidade, temAssunto, temNivelNaUnidade } from '@/api/eu';
import { ZeramentoDasFotos } from '@/componentes/instrucoes/ZeramentoDasFotos';

export const Route = createFileRoute('/_app/instrucoes_/cronograma')({ component: Cronograma });

/** Instruções › Cronograma (6.88): a gestão da unidade cadastra as instruções, o material e a função do adjunto de dia. O auxiliar administrativo e a SICT veem só as fotos guardadas, para zerar um mês (6.270). */
function Cronograma() {
  const { eu } = Route.useRouteContext();
  const gestor = ehGestorNaUnidade(eu) && !eu.soConsulta;
  const cuidaDasFotos = !gestor && !eu.soConsulta && (temNivelNaUnidade(eu) || temAssunto(eu, 'instrucao', eu.unidade.id));
  return (
    <Moldura titulo="Cronograma das instruções">
      {gestor ? (
        <CronogramaDaUnidade unidadeId={eu.unidade.id} sigla={eu.unidade.sigla} />
      ) : (
        <div className="grid gap-4">
          <p className="max-w-xl text-apagado">O cronograma é cadastrado pelos gestores da unidade.</p>
          {cuidaDasFotos && <ZeramentoDasFotos unidadeId={eu.unidade.id} sigla={eu.unidade.sigla} />}
        </div>
      )}
    </Moldura>
  );
}
