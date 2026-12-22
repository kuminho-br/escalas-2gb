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
 * Instruções › Registrar a instrução de hoje (6.88): para quem é da unidade (6.284), quem estava de serviço nela no dia e para o gestor. A unidade é a da lotação, se a pessoa está de serviço nela ou é dela
 * sem ser gestor da unidade de trabalho (6.117: fora da gestão só se registra na unidade a que se pertence); senão a de trabalho.
 */
function Registrar() {
  const { eu } = Route.useRouteContext();
  const minhas = useQuery(consultaMinhasInstrucoes());
  const daLotacao = minhas.data?.registrarHoje?.unidadeId ?? (ehGestorNaUnidade(eu) ? undefined : minhas.data?.registraNaLotacao?.unidadeId);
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
