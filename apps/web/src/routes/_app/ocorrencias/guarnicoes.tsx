import { createFileRoute } from '@tanstack/react-router';
import { TelaDasGuarnicoes } from '@/componentes/ocorrencias/TelaDasGuarnicoes';

export const Route = createFileRoute('/_app/ocorrencias/guarnicoes')({ component: Guarnicoes });

/** Ocorrências › Guarnições do dia (6.210.2). */
function Guarnicoes() {
  const { eu } = Route.useRouteContext();
  return <TelaDasGuarnicoes eu={eu} />;
}
