import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { TabelaEHistorico } from '@/componentes/ocorrencias/TabelaEHistorico';
import { buscaDaTabela } from './tabela';

export const Route = createFileRoute('/_app/ocorrencias/historico')({ validateSearch: buscaDaTabela, component: Historico });

/** Ocorrências › Histórico (6.210.4): a mesma tela da Tabela, aberta no dia de serviço anterior. */
function Historico() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = useNavigate();
  return <TabelaEHistorico eu={eu} busca={busca} padrao="ontem" aoMudar={(b) => void navigate({ to: '/ocorrencias/historico', search: b })} />;
}
