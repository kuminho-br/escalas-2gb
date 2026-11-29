import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { consultaMinhasInstrucoes } from '@/api/instrucoes';
import { RegistrarInstrucao } from '@/componentes/instrucoes/RegistrarInstrucao';
import { Moldura } from '@/componentes/Moldura';
import { hoje } from '@/lib/meses';

export const Route = createFileRoute('/_app/instrucoes_/registrar')({ component: Registrar });

/** Instruções › Registrar a instrução de hoje (6.88): para quem estava de serviço na unidade no dia (o adjunto escalado ou quem o substituiu) e para o gestor. A unidade é a da lotação, se a pessoa é o adjunto de hoje; senão a de trabalho. */
function Registrar() {
  const { eu } = Route.useRouteContext();
  const hojeDoAdjunto = useQuery(consultaMinhasInstrucoes()).data?.registrarHoje;
  const unidadeId = hojeDoAdjunto?.unidadeId ?? eu.unidade.id;
  return (
    <Moldura titulo="Registrar a instrução de hoje">
      <RegistrarInstrucao key={`${unidadeId}|${hoje()}`} unidadeId={unidadeId} data={hoje()} />
    </Moldura>
  );
}
