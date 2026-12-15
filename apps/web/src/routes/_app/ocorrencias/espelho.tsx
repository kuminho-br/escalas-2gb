import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Data } from 'contratos';
import { EspelhoDoMapa } from '@/componentes/ocorrencias/EspelhoDoMapa';

export const Route = createFileRoute('/_app/ocorrencias/espelho')({
  validateSearch: (s: Record<string, unknown>): { dia?: string } => (typeof s.dia === 'string' && Data.safeParse(s.dia).success ? { dia: s.dia } : {}),
  component: Espelho,
});

/** Ocorrências › Espelho do Mapa (6.210.4). */
function Espelho() {
  const busca = Route.useSearch();
  const navigate = useNavigate();
  return <EspelhoDoMapa busca={busca} aoMudar={(dia) => void navigate({ to: '/ocorrencias/espelho', search: { dia } })} />;
}
