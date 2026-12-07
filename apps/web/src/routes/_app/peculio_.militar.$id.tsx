import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ErroApi, mensagemDe } from '@/api/cliente';
import { consultaFicha } from '@/api/militares';
import { FichaCompleta } from '@/componentes/militares/FichaCompleta';
import { FichaDeConsulta } from '@/componentes/militares/FichaDeConsulta';
import { Espera } from '@/componentes/resposta/Espera';

type Origem = { de?: 'pesquisa'; texto?: string; /** os filtros em "Não possui" da busca (6.135), para o "Voltar" trazer a mesma busca */ nao?: string };

export const Route = createFileRoute('/_app/peculio_/militar/$id')({
  // de onde a pessoa veio: o "Voltar" a leva de volta à lista da unidade, ou à pesquisa com o mesmo resultado
  validateSearch: (s: Record<string, unknown>): Origem => ({
    de: s.de === 'pesquisa' ? 'pesquisa' : undefined,
    texto: typeof s.texto === 'string' && s.texto ? s.texto : undefined,
    nao: typeof s.nao === 'string' && s.nao ? s.nao : undefined,
  }),
  component: FichaNoPeculio,
});

/**
 * A ficha de um militar dentro do Pecúlio Geral: completa (com Dados pessoais e Comportamento) para quem tem nível de acesso sobre ele, e de consulta para os outros,
 * na mesma rota. A API decide: quem não tem o nível recebe 403 (ou 404, se o militar não tem lotação) na ficha completa, e a tela mostra a de consulta, que traz só o que a pessoa pode ver (e diz se o militar não existe).
 */
function FichaNoPeculio() {
  const { id } = Route.useParams();
  const { de, texto, nao } = Route.useSearch();
  const { eu } = Route.useRouteContext();
  const completa = useQuery({ ...consultaFicha(id), retry: false });
  const daPesquisa = de === 'pesquisa';
  const voltarPara = daPesquisa ? ('/peculio/pesquisar' as const) : ('/peculio' as const);
  const voltarBusca = daPesquisa ? { texto, nao } : undefined;
  if (completa.isPending) return <Espera className="p-4" />;
  // 403: sem nível de acesso sobre ele; 404: a ficha completa só enxerga quem tem lotação (quem nunca foi lotado aparece na pesquisa, e a consulta o mostra)
  if (completa.error instanceof ErroApi && (completa.error.status === 403 || completa.error.status === 404)) return <FichaDeConsulta id={id} voltarPara={voltarPara} voltarBusca={voltarBusca} />;
  if (completa.error) return <p role="alert" className="p-4 text-alerta">{mensagemDe(completa.error)}</p>;
  return <FichaCompleta ficha={completa.data} eu={eu} completa voltarPara={voltarPara} voltarBusca={voltarBusca} voltarRotulo={daPesquisa ? 'Pesquisa' : undefined} />;
}
