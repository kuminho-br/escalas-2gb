import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ehAdministrador } from '@/api/eu';
import { ImportarPlanilha } from '@/componentes/ImportarPlanilha';
import { Moldura } from '@/componentes/Moldura';
import { AreaDeAtendimento } from '@/componentes/ocorrencias/AreaDeAtendimento';

export const Route = createFileRoute('/_app/ocorrencias_/area-de-atendimento')({ component: Tela });

/** Ocorrências › Área de atendimento (6.210.1): a SB de cada município. Os municípios entram por planilha, pelo administrador. */
function Tela() {
  const { eu } = Route.useRouteContext();
  const queryClient = useQueryClient();
  return (
    <Moldura
      titulo="Área de atendimento"
      subtitulo="A SB que atende cada município. A cidade só sugere a SB na ocorrência; quem decide é o despachante."
      acaoPrincipal={ehAdministrador(eu) ? <ImportarPlanilha cadastro="municipios" rotulo="os municípios" botao="Carregar municípios" semSandbox aoConcluir={() => void queryClient.invalidateQueries({ queryKey: ['ocorrencias'] })} /> : undefined}
    >
      <AreaDeAtendimento unidadeId={eu.unidade.id} />
    </Moldura>
  );
}
