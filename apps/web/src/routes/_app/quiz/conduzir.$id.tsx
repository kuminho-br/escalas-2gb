import { createFileRoute } from '@tanstack/react-router';
import { Conducao } from '@/componentes/quiz/Conducao';

export const Route = createFileRoute('/_app/quiz/conduzir/$id')({ component: Conduzir });

function Conduzir() {
  const { id } = Route.useParams();
  return <Conducao key={id} id={id} />;
}
