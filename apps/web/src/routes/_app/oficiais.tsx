import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { useState } from 'react';
import { Mes, somarMeses } from 'contratos';
import { ehGestorNaUnidade } from '@/api/eu';
import { mensagemDe } from '@/api/cliente';
import { consultaEscalaDoMes } from '@/api/escala-do-mes';
import { consultaEscalaDosOficiais, consultaSaldoDosOficiais } from '@/api/oficiais';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { GerarPdf } from '@/componentes/documento/GerarPdf';
import { EstadoDaEscala } from '@/componentes/escala-do-mes/EstadoDaEscala';
import { EscalaDoMes } from '@/componentes/oficiais/EscalaDoMes';
import { MemorialDeCalculo } from '@/componentes/oficiais/MemorialDeCalculo';
import { OficiaisDeOutrasUnidades } from '@/componentes/oficiais/OficiaisDeOutrasUnidades';
import { BotaoDasRegras } from '@/componentes/oficiais/RegrasDosOficiais';
import { PainelDeSaldo } from '@/componentes/oficiais/PainelDeSaldo';
import { Selecao } from '@/componentes/Selecao';
import { Label } from '@/componentes/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/tabs';
import { lembrarMes, mesLembrado } from '@/lib/mes-de-trabalho';
import { mesAtual } from '@/lib/meses';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';

// as regras abrem num botão da Escala do mês (6.28): um endereço antigo com `aba=regras` cai na Escala do mês
type Aba = 'escala' | 'saldo' | 'memorial';
const ABAS: Aba[] = ['escala', 'saldo', 'memorial'];

export const Route = createFileRoute('/_app/oficiais')({
  // quem não tem nível de gestão na unidade escolhida (ou acima dela) volta ao início com o aviso, como nos outros módulos (a API confere o papel de qualquer jeito)
  beforeLoad: ({ context }) => {
    if (!ehGestorNaUnidade(context.eu)) throw redirect({ to: '/', search: { aviso: 'outro-papel' } });
  },
  validateSearch: (s: Record<string, unknown>): { mes?: string; aba?: Aba; escala?: string } => ({
    mes: typeof s.mes === 'string' && Mes.safeParse(s.mes).success ? s.mes : undefined,
    aba: ABAS.find((a) => a === s.aba),
    escala: typeof s.escala === 'string' && s.escala ? s.escala : undefined,
  }),
  component: Oficiais,
});

function Oficiais() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  // abre no último mês visto (6.207), lido uma vez; sem ele, no mês seguinte
  const [lembradoAoAbrir] = useState(mesLembrado);
  const mes = busca.mes ?? lembradoAoAbrir ?? somarMeses(mesAtual(), 1);
  const aba = busca.aba ?? 'escala';
  const unidadeId = eu.unidade.id;
  const escala = useQuery(consultaEscalaDosOficiais(unidadeId, mes, busca.escala));
  const e = escala.data;
  // a escala em que a tela trabalha: a escolhida, ou a que a API escolheu (a do último mês da unidade)
  const escalaId = busca.escala ?? e?.escala?.id;
  const saldo = useQuery(consultaSaldoDosOficiais(unidadeId, escalaId));
  // o estado da escala no mês (6.141): o mesmo ciclo das outras escalas, com os mesmos botões
  const doEstado = useQuery({ ...consultaEscalaDoMes(e?.escala?.id ?? '', unidadeId, mes), enabled: !!e?.escala });
  const irPara = (a: Aba) => void navigate({ search: (s) => ({ ...s, aba: a }) });
  // há lançamento a caminho: publicar e republicar esperam, como "Fechar a escala" esperava (6.142)
  const [gravando, setGravando] = useState(false);

  return (
    // 6.229: o "Gerar PDF" é de quem confecciona (a mesma regra e o mesmo painel das outras escalas); o servidor não gera PDF de rascunho
    <Moldura
      titulo="Escala dos oficiais"
      ajuda="oficiais"
      subtitulo="Oficiais QOC e QOA."
      acaoPrincipal={
        eu.soConsulta || !e?.escala ? undefined : (
          <GerarPdf
            pedido={{ tipo: 'escala_do_mes', escalaId: e.escala.id, mes, unidadeId }}
            unidadeSigla={eu.unidade.sigla}
            desligado={!doEstado.data}
            motivoDesligado={doEstado.data?.estado.estado === 'rascunho' ? 'O PDF sai quando a escala sair do rascunho.' : undefined}
          />
        )
      }
    >
      <div className="flex flex-wrap items-end gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="oficiais-mes">Mês</Label>
          <CampoDeMes id="oficiais-mes" valor={mes} aoMudar={(m) => { lembrarMes(m); void navigate({ search: (s) => ({ ...s, mes: m }) }); }} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="oficiais-escala">Escala</Label>
          <Selecao
            id="oficiais-escala"
            className="w-64"
            value={e?.escala?.id ?? ''}
            disabled={!e || e.escalas.length === 0}
            onChange={(ev) => void navigate({ search: (s) => ({ ...s, escala: ev.target.value || undefined }) })}
          >
            {!e?.escala && <option value="">Escolha a escala</option>}
            {(e?.escalas ?? []).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </Selecao>
        </div>
      </div>
      <Tabs value={aba} onValueChange={(v) => irPara(v as Aba)}>
        <TabsList>
          <TabsTrigger value="escala">Escala do mês</TabsTrigger>
          <TabsTrigger value="saldo">Painel de saldo</TabsTrigger>
          <TabsTrigger value="memorial">Memorial de cálculo</TabsTrigger>
        </TabsList>
        <TabsContent value="escala">
          {escala.isPending && <Espera />}
          {escala.error && <p role="alert" className="text-alerta">{mensagemDe(escala.error)}</p>}
          {e && !e.escala && (
            <div className="flex justify-end">
              <BotaoDasRegras />
            </div>
          )}
          {e && !e.escala && (
            <p className="text-apagado">
              A unidade ainda não tem uma escala com rodada de cotas. Cadastre uma em <Link to="/escalas" className="font-medium text-vinho-texto underline underline-offset-2">Escalas</Link>, escolhendo o jeito de distribuir "rodada de cotas".
            </p>
          )}
          {e?.escala && doEstado.data && (
            <div className="mb-3">
              <EstadoDaEscala escala={doEstado.data} soConsulta={false} dosOficiais={{ comConta: e.etapa === 'escolhas' || (e.etapa === 'fechada' && !e.fechadaSemSaldo), semNome: e.turnos.filter((t) => t.militarId === null).length, gravando }} />
            </div>
          )}
          {e?.escala && doEstado.error && <p role="alert" className="text-alerta">{mensagemDe(doEstado.error)}</p>}
          {e?.escala && !eu.soConsulta && <OficiaisDeOutrasUnidades key={e.escala.id} unidadeId={unidadeId} escalaId={e.escala.id} />}
          {e?.escala && <EscalaDoMes key={`${unidadeId}|${e.escala.id}|${mes}`} unidadeId={unidadeId} escala={e} aoVer={irPara} aoGravar={setGravando} />}
        </TabsContent>
        <TabsContent value="memorial">
          {e?.escala && <MemorialDeCalculo unidadeId={unidadeId} mes={mes} escalaId={e.escala.id} />}
        </TabsContent>
        <TabsContent value="saldo">
          {saldo.isPending && <Espera />}
          {saldo.error && <p role="alert" className="text-alerta">{mensagemDe(saldo.error)}</p>}
          {saldo.data && <PainelDeSaldo key={`${unidadeId}|${escalaId ?? ''}`} unidadeId={unidadeId} escalaId={escalaId} lista={saldo.data} />}
        </TabsContent>
      </Tabs>
    </Moldura>
  );
}
