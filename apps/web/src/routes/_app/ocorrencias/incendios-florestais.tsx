import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Data } from 'contratos';
import { IncendiosFlorestais } from '@/componentes/ocorrencias/IncendiosFlorestais';

export const Route = createFileRoute('/_app/ocorrencias/incendios-florestais')({
  validateSearch: (s: Record<string, unknown>): { dia?: string } => (typeof s.dia === 'string' && Data.safeParse(s.dia).success ? { dia: s.dia } : {}),
  component: Incendios,
});

/** Ocorrências › Incêndios florestais (6.210.4). */
function Incendios() {
  const busca = Route.useSearch();
  const navigate = useNavigate();
  return <IncendiosFlorestais busca={busca} aoMudar={(dia) => void navigate({ to: '/ocorrencias/incendios-florestais', search: { dia } })} />;
}
