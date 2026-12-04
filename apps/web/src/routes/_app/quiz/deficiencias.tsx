import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Deficiencias } from '@/componentes/quiz/Deficiencias';

export const Route = createFileRoute('/_app/quiz/deficiencias')({
  validateSearch: (s: Record<string, unknown>): { militar?: string } => (typeof s.militar === 'string' ? { militar: s.militar } : {}),
  component: DeficienciasDoQuiz,
});

function DeficienciasDoQuiz() {
  const { eu } = Route.useRouteContext();
  const { militar } = Route.useSearch();
  const navigate = useNavigate();
  return <Deficiencias key={eu.unidade.id} unidadeId={eu.unidade.id} militar={militar} aoEscolher={(m) => void navigate({ to: '/quiz/deficiencias', search: m ? { militar: m } : {} })} />;
}
