import { createFileRoute } from '@tanstack/react-router';
import { SalaDoMilitar } from '@/componentes/quiz/SalaDoMilitar';

export const Route = createFileRoute('/_app/quiz/sala/$id')({ component: Sala });

function Sala() {
  const { id } = Route.useParams();
  return <SalaDoMilitar key={id} id={id} />;
}
