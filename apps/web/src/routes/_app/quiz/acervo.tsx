import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Acervo } from '@/componentes/quiz/Acervo';

export const Route = createFileRoute('/_app/quiz/acervo')({
  validateSearch: (s: Record<string, unknown>): { tema?: string } => (typeof s.tema === 'string' ? { tema: s.tema } : {}),
  component: AcervoDoQuiz,
});

function AcervoDoQuiz() {
  const { eu } = Route.useRouteContext();
  const { tema } = Route.useSearch();
  const navigate = useNavigate();
  return <Acervo key={eu.unidade.id} unidadeId={eu.unidade.id} escolhido={tema} aoEscolher={(id) => void navigate({ to: '/quiz/acervo', search: { tema: id } })} />;
}
