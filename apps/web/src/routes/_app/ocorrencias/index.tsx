import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { TelaDeOcorrencias } from '@/componentes/ocorrencias/TelaDeOcorrencias';

export const Route = createFileRoute('/_app/ocorrencias/')({
  validateSearch: (s: Record<string, unknown>): { ocorrencia?: string } => (typeof s.ocorrencia === 'string' ? { ocorrencia: s.ocorrencia } : {}),
  component: Ocorrencias,
});

/** Ocorrências › o serviço (6.210.2). A ocorrência aberta fica no endereço: o "voltar" do celular a fecha. */
function Ocorrencias() {
  const { eu } = Route.useRouteContext();
  const { ocorrencia } = Route.useSearch();
  const navigate = useNavigate();
  return <TelaDeOcorrencias eu={eu} selecionada={ocorrencia} aoEscolher={(id) => void navigate({ to: '/ocorrencias', search: id ? { ocorrencia: id } : {} })} />;
}
