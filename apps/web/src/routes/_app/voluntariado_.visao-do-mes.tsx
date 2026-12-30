import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Mes, somarMeses } from 'contratos';
import { useEffect, useRef, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaVisaoDoMes } from '@/api/voluntariado';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { Vazio } from '@/componentes/resposta/Vazio';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Label } from '@/componentes/ui/label';
import { LivresDaFaixa } from '@/componentes/voluntariado/LivresDaFaixa';
import { VisaoDoMes, type CelulaDaVisao } from '@/componentes/voluntariado/VisaoDoMes';
import { lembrarMes, mesLembrado } from '@/lib/mes-de-trabalho';
import { mesAtual } from '@/lib/meses';
import { useEhCelular } from '@/lib/useEhCelular';

export const Route = createFileRoute('/_app/voluntariado_/visao-do-mes')({
  // o mês fica no endereço, como no Voluntariado
  validateSearch: (s: Record<string, unknown>): { mes?: string } => ({ mes: typeof s.mes === 'string' && Mes.safeParse(s.mes).success ? s.mes : undefined }),
  component: VisaoDoMesDoVoluntariado,
});

/**
 * A Visão do mês do voluntariado (6.319, 6.323): um calendário do mês, com a barra de cada dia cortada nos horários e a cor de cada bloco pela concentração de livres. Tocar num bloco mostra, ao lado
 * (no celular, no lugar da visão), quem está livre naquele horário; tocar num nome abre o calendário do militar no Voluntariado. Só leitura: quem vê a tela Voluntariado vê a visão, inclusive a
 * unidade só de consulta.
 */
function VisaoDoMesDoVoluntariado() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  const celular = useEhCelular();
  // o mesmo mês de abertura do Voluntariado: o último visto (6.207), lido uma vez, ou o mês seguinte
  const [lembradoAoAbrir] = useState(mesLembrado);
  const mes = busca.mes ?? lembradoAoAbrir ?? somarMeses(mesAtual(), 1);
  const visao = useQuery(consultaVisaoDoMes(eu.unidade.id, mes));
  // a chave começa desligada a cada abertura, como a "Só quem marcou" do Voluntariado (não fica guardada)
  const [soPjes, setSoPjes] = useState(false);
  const [guardada, setEscolhida] = useState<CelulaDaVisao | null>(null);
  // a célula só vale no mês dela: o Voltar do navegador pode trazer outro mês sem passar pelo campo do mês
  const escolhida = guardada && guardada.data.slice(0, 7) === mes ? guardada : null;
  // celular: voltar da lista põe o dia tocado no meio da tela; abrir a lista leva ao topo
  const voltouDe = useRef<string | null>(null);
  useEffect(() => {
    if (celular && !escolhida && voltouDe.current) {
      document.getElementById(`vm-${voltouDe.current}`)?.scrollIntoView?.({ block: 'center' });
      voltouDe.current = null;
    }
    if (celular && escolhida) window.scrollTo?.({ top: 0 });
  }, [celular, escolhida]);
  // computador com uma coluna só (de 768 a 1023 px): a lista fica embaixo do calendário e vem para a vista ao tocar; com duas colunas o painel já está à vista e nada se move
  useEffect(() => {
    if (!celular && escolhida) document.getElementById('vm-lista')?.scrollIntoView?.({ block: 'nearest' });
  }, [celular, escolhida]);
  const faixas = visao.data?.faixas ?? [];
  const lista = escolhida && <LivresDaFaixa unidadeId={eu.unidade.id} mes={mes} celula={escolhida} soPjes={soPjes} />;

  return (
    <Moldura
      titulo="Visão do mês"
      ajuda="voluntariado"
      antes={<Button asChild variant="discreto" size="sm"><Link to="/voluntariado" search={{ mes }}>‹ Voluntariado</Link></Button>}
      acaoPrincipal={
        <>
          <Label htmlFor="vm-mes" className="sr-only">Mês</Label>
          <CampoDeMes id="vm-mes" valor={mes} aoMudar={(m) => { lembrarMes(m); setEscolhida(null); void navigate({ search: { mes: m } }); }} />
        </>
      }
    >
      <div className="grid gap-1.5">
        <label className="flex items-start gap-2 text-sm font-medium">
          <Checkbox checked={soPjes} onChange={(e) => setSoPjes(e.target.checked)} className="mt-0.5" />
          Só voluntários PJES
        </label>
        <p className="text-sm text-apagado">Livres: marcaram o horário inteiro e não estão escalados (nem em rascunho) nem afastados.</p>
      </div>
      {visao.isPending && <Espera />}
      {visao.error && <p role="alert" className="text-alerta">{mensagemDe(visao.error)}</p>}
      {visao.data && faixas.length === 0 && <Vazio titulo="Nenhum militar neste mês" frase="Ninguém está lotado nesta seção no mês escolhido." />}
      {visao.data && faixas.length > 0 && (celular ? (
        escolhida ? (
          <div className="grid gap-3">
            <button type="button" onClick={() => { voltouDe.current = escolhida.data; setEscolhida(null); }} className="justify-self-start rounded-md border border-linha px-3 py-2 text-sm font-medium hover:bg-accent">‹ Visão do mês</button>
            {lista}
          </div>
        ) : (
          <VisaoDoMes visao={visao.data} soPjes={soPjes} escolhida={null} aoEscolher={setEscolhida} celular />
        )
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
          <VisaoDoMes visao={visao.data} soPjes={soPjes} escolhida={escolhida} aoEscolher={setEscolhida} celular={false} />
          {lista ?? <p role="status" className="rounded-md border border-dashed border-encaixe px-4 py-8 text-center text-apagado">Toque num horário para ver quem está livre.</p>}
        </div>
      ))}
    </Moldura>
  );
}
