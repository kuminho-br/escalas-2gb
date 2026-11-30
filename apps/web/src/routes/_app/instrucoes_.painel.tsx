import { createFileRoute } from '@tanstack/react-router';
import { ehGestorNaUnidade, temAssunto } from '@/api/eu';
import { PainelDaSemana } from '@/componentes/instrucoes/PainelDaSemana';
import { Moldura } from '@/componentes/Moldura';
import { segundaDaSemana } from '@/lib/instrucoes';
import { hoje } from '@/lib/meses';

export const Route = createFileRoute('/_app/instrucoes_/painel')({
  validateSearch: (s: Record<string, unknown>): { semana?: string } => ({ semana: typeof s.semana === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.semana) ? s.semana : undefined }),
  component: Painel,
});

/** Instruções › Painel (6.88): por unidade e semana, a leitura, os dias com registro e os pendentes. Só lê. */
function Painel() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  const semana = segundaDaSemana(busca.semana ?? hoje());
  if (!temAssunto(eu, 'instrucao', eu.unidade.id)) return <Moldura titulo="Painel das instruções"><p className="max-w-xl text-apagado">O painel é de quem cuida da Instrução da unidade.</p></Moldura>;
  return (
    <Moldura titulo="Painel das instruções">
      <PainelDaSemana unidadeId={eu.unidade.id} semana={semana} aoMudarSemana={(s) => void navigate({ search: { semana: s }, replace: true })} podeRegistrarLeitura={ehGestorNaUnidade(eu) && !eu.soConsulta} />
    </Moldura>
  );
}
