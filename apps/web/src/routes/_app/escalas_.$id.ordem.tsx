import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Mes } from 'contratos';
import { mensagemDe } from '@/api/cliente';
import { consultaEscala } from '@/api/escalas';
import { consultaOrdemDeEscalacao } from '@/api/ordem-de-escalacao';
import { ProvedorDePendencias } from '@/componentes/AlteracoesPendentes';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { OrdemDeEscalacao } from '@/componentes/escalas/OrdemDeEscalacao';
import { AvisoDeHerdado } from '@/componentes/MarcaDeHerdado';
import { Label } from '@/componentes/ui/label';
import { mesAtual } from '@/lib/meses';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';

export const Route = createFileRoute('/_app/escalas_/$id/ordem')({
  validateSearch: (s: Record<string, unknown>): { mes?: string } => ({ mes: typeof s.mes === 'string' && Mes.safeParse(s.mes).success ? s.mes : undefined }),
  component: Ordem,
});

function Ordem() {
  const { id } = Route.useParams();
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  // a ordem vale a partir do mês escolhido; abre no mês atual
  const mes = busca.mes ?? mesAtual();
  const escala = useQuery(consultaEscala(id, eu.unidade.id));
  const ordem = useQuery(consultaOrdemDeEscalacao(id, eu.unidade.id, mes));

  return (
    <ProvedorDePendencias>
      <Moldura
        titulo={`Ordem de escalação${escala.data ? ` — ${escala.data.nome}` : ''}`}
        ajuda="escalas"
        antes={<Link to="/escalas/$id" params={{ id }} className="text-sm font-medium text-vinho-texto underline underline-offset-2">Voltar para a escala</Link>}
      >
        <AvisoDeHerdado sigla={escala.data?.herdadoDe} />
        <div className="grid gap-1.5">
          <Label htmlFor="oe-mes">Vale a partir de</Label>
          <CampoDeMes id="oe-mes" valor={mes} aoMudar={(m) => void navigate({ search: { mes: m } })} />
        </div>
        {(escala.isPending || ordem.isPending) && <Espera />}
        {escala.error && <p role="alert" className="text-alerta">{mensagemDe(escala.error)}</p>}
        {ordem.error && <p role="alert" className="text-alerta">{mensagemDe(ordem.error)}</p>}
        {/* espera a ficha: é ela que diz se a escala é de uma unidade de cima (só leitura) */}
        {ordem.data && escala.data && <OrdemDeEscalacao key={`${id}|${mes}`} escalaId={id} unidadeId={eu.unidade.id} mes={mes} dados={ordem.data} soLeitura={Boolean(escala.data.herdadoDe)} />}
      </Moldura>
    </ProvedorDePendencias>
  );
}
