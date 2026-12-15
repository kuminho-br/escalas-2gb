import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Data, FILTROS_DE_ESTADO, Id } from 'contratos';
import { TabelaEHistorico, type BuscaDaTabela } from '@/componentes/ocorrencias/TabelaEHistorico';

/** O endereço guarda o dia, o filtro e a ocorrência aberta: o "voltar" do navegador fecha o detalhe, e o endereço mostra a mesma tela a quem o recebe. */
export const buscaDaTabela = (s: Record<string, unknown>): BuscaDaTabela => ({
  ...(typeof s.dia === 'string' && Data.safeParse(s.dia).success ? { dia: s.dia } : {}),
  ...(typeof s.estado === 'string' && (FILTROS_DE_ESTADO as readonly string[]).includes(s.estado) ? { estado: s.estado as BuscaDaTabela['estado'] } : {}),
  ...(typeof s.sb === 'string' && Id.safeParse(s.sb).success ? { sb: s.sb } : {}),
  ...(typeof s.ocorrencia === 'string' ? { ocorrencia: s.ocorrencia } : {}),
});

export const Route = createFileRoute('/_app/ocorrencias/tabela')({ validateSearch: buscaDaTabela, component: Tabela });

/** Ocorrências › Tabela (6.210.4): o dia de serviço que corre; um dia anterior vira o Histórico. */
function Tabela() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = useNavigate();
  return <TabelaEHistorico eu={eu} busca={busca} aoMudar={(b) => void navigate({ to: '/ocorrencias/tabela', search: b })} />;
}
