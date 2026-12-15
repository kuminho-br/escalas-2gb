import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ImportarPlanilha } from '@/componentes/ImportarPlanilha';
import { Moldura } from '@/componentes/Moldura';
import { Classificacao } from '@/componentes/ocorrencias/Classificacao';

export const Route = createFileRoute('/_app/ocorrencias_/classificacao')({ component: Tela });

/** Ocorrências › Classificação (6.210.1): do administrador; vale para todas as unidades. */
function Tela() {
  const queryClient = useQueryClient();
  return (
    <Moldura
      titulo="Classificação das ocorrências"
      subtitulo="A taxonomia institucional, em três níveis. Só o administrador altera; vale para todas as unidades."
      acaoPrincipal={<ImportarPlanilha cadastro="ocorrencias-classificacao" rotulo="a classificação" botao="Carregar planilha" semSandbox aoConcluir={() => void queryClient.invalidateQueries({ queryKey: ['ocorrencias'] })} />}
    >
      <Classificacao />
    </Moldura>
  );
}
