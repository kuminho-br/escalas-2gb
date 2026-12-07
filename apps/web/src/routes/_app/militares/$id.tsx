import { useQuery } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { ErroApi, mensagemDe } from '@/api/cliente';
import { consultaFicha } from '@/api/militares';
import { FichaCompleta } from '@/componentes/militares/FichaCompleta';
import { FichaDeConsulta } from '@/componentes/militares/FichaDeConsulta';
import { Espera } from '@/componentes/resposta/Espera';

export const Route = createFileRoute('/_app/militares/$id')({
  // `de=peculio` era a ficha aberta pelo Pecúlio (favoritos, links): hoje ela abre dentro do Pecúlio Geral, em /peculio/militar/$id (6.50)
  validateSearch: (s: Record<string, unknown>): { de?: 'peculio' } => ({ de: s.de === 'peculio' ? 'peculio' : undefined }),
  beforeLoad: ({ params, search }) => {
    if (search.de === 'peculio') throw redirect({ to: '/peculio/militar/$id', params: { id: params.id }, search: {}, replace: true });
  },
  component: FichaDaEscala,
});

/**
 * A ficha aberta pelo módulo de escalas: enxuta (só o que serve à escala), no estilo da Minha ficha, e dentro das Escalas: o alto diz "Escalas" e o "Voltar" leva à lista de Militares (6.130). O militar de outra unidade abre aqui também;
 * quem não tem poder sobre ele (403 ou 404) vê a ficha de consulta, só para leitura. A completa abre no Pecúlio.
 */
function FichaDaEscala() {
  const { id } = Route.useParams();
  const { eu } = Route.useRouteContext();
  const { data: ficha, error, isPending } = useQuery({ ...consultaFicha(id), retry: false });
  if (isPending) return <Espera className="p-4" />;
  if (error instanceof ErroApi && (error.status === 403 || error.status === 404)) return <FichaDeConsulta id={id} voltarPara="/militares" />;
  if (error) return <p role="alert" className="p-4 text-alerta">{mensagemDe(error)}</p>;
  return <FichaCompleta ficha={ficha} eu={eu} completa={false} voltarPara="/militares" />;
}
