import { createFileRoute } from '@tanstack/react-router';
import { TelaProjetada } from '@/componentes/quiz/TelaProjetada';

export const Route = createFileRoute('/_app/quiz/projetar/$id')({ component: Projetar });

function Projetar() {
  const { id } = Route.useParams();
  return <TelaProjetada key={id} id={id} />;
}
