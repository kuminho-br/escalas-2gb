import { createFileRoute, Outlet } from '@tanstack/react-router';
import { TelaInicial } from '@/componentes/inicio/TelaInicial';

/** O layout sem caminho que a tela inicial divide com a publicação aberta (6.102.5): navegar entre as duas não a desmonta (o tema escuro, a ordem das cartas e a rolagem ficam). */
export const Route = createFileRoute('/_app/_inicio')({ component: LayoutDaInicial });

function LayoutDaInicial() {
  const { eu } = Route.useRouteContext();
  return (
    <>
      <TelaInicial eu={eu} />
      <Outlet />
    </>
  );
}
