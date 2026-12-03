import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { PublicacaoAberta } from '@/componentes/publicacoes/PublicacaoAberta';

/** A publicação aberta, com endereço próprio (6.102.5), por cima da tela inicial. Fechar volta a ela. */
export const Route = createFileRoute('/_app/_inicio/publicacoes/$endereco')({ component: PublicacaoDoEndereco });

function PublicacaoDoEndereco() {
  const { eu } = Route.useRouteContext();
  const { endereco } = Route.useParams();
  const navigate = useNavigate();
  return <PublicacaoAberta key={endereco} eu={eu} endereco={endereco} aoFechar={() => void navigate({ to: '/', resetScroll: false })} />;
}
