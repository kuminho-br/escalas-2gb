import { createFileRoute } from '@tanstack/react-router';
import { Moldura } from '@/componentes/Moldura';
import { Salas } from '@/componentes/quiz/Salas';

export const Route = createFileRoute('/_app/quiz/')({ component: SalasDoQuiz });

/** Quiz da instrução › Salas (6.118, só no Laboratório). */
function SalasDoQuiz() {
  const { eu } = Route.useRouteContext();
  return (
    <Moldura titulo="Quiz da instrução">
      <Salas key={eu.unidade.id} unidadeId={eu.unidade.id} />
    </Moldura>
  );
}
