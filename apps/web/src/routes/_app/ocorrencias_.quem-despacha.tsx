import { createFileRoute } from '@tanstack/react-router';
import { Moldura } from '@/componentes/Moldura';
import { QuemDespacha } from '@/componentes/ocorrencias/QuemDespacha';

export const Route = createFileRoute('/_app/ocorrencias_/quem-despacha')({ component: Tela });

/** Ocorrências › Quem despacha (6.210.1). O módulo e o menu chegam com as telas do serviço (6.210.2). */
function Tela() {
  const { eu } = Route.useRouteContext();
  return (
    <Moldura titulo="Quem despacha" subtitulo="Três caminhos, que se somam. Cada registro guarda quem o fez.">
      <QuemDespacha unidadeId={eu.unidade.id} />
    </Moldura>
  );
}
