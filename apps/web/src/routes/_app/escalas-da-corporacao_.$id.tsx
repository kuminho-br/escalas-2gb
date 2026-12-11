import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { diasDoDocumento, Mes, mesPorExtenso, type DocumentoDaEscala } from 'contratos';
import { Settings } from 'lucide-react';
import { ErroApi, mensagemDe } from '@/api/cliente';
import { consultaEscalaEmLeitura } from '@/api/visualizacao';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { DiaDaEscalaVista } from '@/componentes/escala-do-mes/DiaDaEscala';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { Label } from '@/componentes/ui/label';
import { EtiquetaDoEstado } from '@/componentes/visualizacao/EtiquetaDoEstado';
import { GerarPdf } from '@/componentes/visualizacao/GerarPdf';
import { consultaUnidadesDaBusca } from '@/api/consulta';
import { diaEMesBr, mesAtual } from '@/lib/meses';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/_app/escalas-da-corporacao_/$id')({
  validateSearch: (s: Record<string, unknown>): { mes?: string; unidade?: string } => ({ mes: typeof s.mes === 'string' && Mes.safeParse(s.mes).success ? s.mes : undefined, unidade: typeof s.unidade === 'string' ? s.unidade : undefined }),
  component: EscalaAberta,
});

/** A linha do estado de uma escala aberta à leitura (textos fixos da 7.5). */
function linhaDoEstado(estado: string, em: string | null): string {
  const dia = em ? diaEMesBr(em) : '';
  if (estado === 'previa') return `Prévia lançada em ${dia}. Pode mudar até o dia do serviço.`;
  if (estado === 'retificada') return `Republicada em ${dia}.`;
  if (estado === 'remessada') return `Remessada em ${dia}.`;
  return `Publicada em ${dia}.`;
}

/** O cadastro do documento, como a linha do estado o diz (6.160): os dias e as vagas que o documento leva ("Militares no documento" fala das vagas, 6.161.2). */
const textoDoCadastro = (d: DocumentoDaEscala) =>
  `${d.dias === 'todos' ? 'Todos os dias do mês' : 'Só os dias com escalados'} · ${d.militares === 'todos' ? 'com as vagas vazias no documento' : 'só os escalados no documento'}`;

/**
 * Uma escala aberta à corporação (7.5): a Escala do mês só para leitura (os mesmos dias da tela de montagem, sem nenhum controle de escalar, tirar, trocar, lançar, publicar ou republicar),
 * com a linha do estado. Ela obedece ao cadastro do documento da escala (6.160): o título é o "Título no documento", a linha do estado diz o mês e o cadastro, e com "Só os dias com
 * escalados" o dia e a faixa sem ninguém não aparecem. Se ela deixou de estar aberta para a conta (a unidade a tirou do alcance, ou voltou a ser rascunho), a leitura responde 404 e a tela diz isso.
 */
function EscalaAberta() {
  const { id } = Route.useParams();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  const mes = busca.mes ?? mesAtual();
  const dados = useQuery(consultaEscalaEmLeitura(id, busca.unidade, mes));
  const naoAberta = dados.error instanceof ErroApi && dados.error.status === 404;
  const e = dados.data;
  const dias = e ? diasDoDocumento(e.dias, e.documento?.dias ?? 'todos') : [];
  const emGrade = dias.length > 0 && dias.every((d) => d.faixas.length <= 1);
  // o título vazio não acontece (o cadastro o exige); se vier, vale o nome
  const titulo = e?.documento?.titulo.trim() ? e.documento.titulo : (e?.nome ?? 'Escala');
  const { eu } = Route.useRouteContext();
  // a sigla da unidade do mês, para o histórico dos documentos (6.161)
  const unidades = useQuery(consultaUnidadesDaBusca);
  const unidadeId = e?.unidadeId ?? busca.unidade;
  const sigla = unidades.data?.find((u) => u.id === unidadeId)?.sigla ?? '';
  return (
    <Moldura
      titulo={titulo}
      antes={<Button asChild variant="discreto" size="sm"><Link to="/escalas-da-corporacao" search={{ mes }}>Voltar às escalas</Link></Button>}
      acaoPrincipal={
        <GerarPdf
          pedido={{ tipo: 'escala_do_mes', escalaId: id, mes, ...(busca.unidade ? { unidadeId: busca.unidade } : {}) }}
          unidadeId={unidadeId}
          unidadeSigla={sigla}
          desligado={!e}
          meuNome={eu.militar ? `${eu.militar.postoGrad} ${eu.militar.nomeGuerra}` : null}
        />
      }
    >
      <div className="grid gap-1.5">
        <Label htmlFor="ea-mes">Mês</Label>
        <CampoDeMes id="ea-mes" valor={mes} aoMudar={(m) => void navigate({ search: { mes: m } })} />
      </div>
      {dados.isPending && <Espera />}
      {dados.error && (
        <p role="alert" className="max-w-xl text-alerta">
          {naoAberta ? 'Esta escala não está aberta para você.' : mensagemDe(dados.error)}
        </p>
      )}
      {e && (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-linha bg-superficie px-4 py-3">
            <EtiquetaDoEstado estado={e.estado.estado} emRetificacao={e.estado.emRetificacao} />
            <p className="text-corpo text-apagado">{`${linhaDoEstado(e.estado.estado, e.estado.em)} ${mesPorExtenso(mes).replace(/^./, (x) => x.toUpperCase())}.`}</p>
            {e.documento && (
              <p className="inline-flex items-center gap-1.5 text-apoio text-apagado md:ml-auto">
                <Settings aria-hidden className="size-3.5 shrink-0" />
                {textoDoCadastro(e.documento)}
              </p>
            )}
          </div>
          {e.documento?.dias === 'com_escalados' && dias.length === 0 ? (
            <p className="text-apagado">Nenhum dia com escalado neste mês.</p>
          ) : (
            // o mês na chave: ao trocar de mês, os dias chegam de novo em cascata (para quem não pede menos movimento)
            <div
              key={mes}
              data-dias-em-grade={emGrade ? '' : undefined}
              className={cn('grid gap-3', emGrade && 'grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] items-start')}
            >
              {dias.map((d, i) => (
                <div key={d.data} className="motion-safe:animate-chega" style={{ animationDelay: `${Math.min(i, 31) * 25}ms` }}>
                  <DiaDaEscalaVista dia={d} soVazias={false} />
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Moldura>
  );
}
