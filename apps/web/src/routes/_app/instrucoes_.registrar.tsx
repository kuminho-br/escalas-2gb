import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ehGestorNaUnidade } from '@/api/eu';
import { consultaMinhasInstrucoes } from '@/api/instrucoes';
import { RegistrarInstrucao } from '@/componentes/instrucoes/RegistrarInstrucao';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { diaDeServicoHoje } from '@/lib/instrucoes';

export const Route = createFileRoute('/_app/instrucoes_/registrar')({ component: Registrar });

/**
 * Instruções › Registrar a instrução de hoje (6.88): para quem estava de serviço na unidade no dia (o adjunto escalado ou quem o substituiu) e para o gestor. A unidade é a da lotação, se a pessoa é o
 * adjunto de hoje ou está de serviço nela sem ser gestor da unidade de trabalho (o substituto, 6.117: fora da gestão só se registra onde se está de serviço); senão a de trabalho.
 */
function Registrar() {
  const { eu } = Route.useRouteContext();
  const minhas = useQuery(consultaMinhasInstrucoes());
  const daLotacao = minhas.data?.registrarHoje?.unidadeId ?? (ehGestorNaUnidade(eu) ? undefined : minhas.data?.deServicoHoje?.unidadeId);
  const unidadeId = daLotacao ?? eu.unidade.id;
  // o dia de serviço (6.204): antes das 8h, o registro é o do serviço que começou ontem
  const dia = diaDeServicoHoje();
  return (
    <Moldura titulo="Registrar a instrução de hoje">
      {/* antes de saber a unidade, nada se pede (senão a de trabalho seria consultada à toa) */}
      {minhas.isPending ? <Espera /> : <RegistrarInstrucao key={`${unidadeId}|${dia}`} unidadeId={unidadeId} data={dia} />}
    </Moldura>
  );
}
