import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Mes, somarMeses } from 'contratos';
import { useEffect, useRef, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { alterarVoluntariado, consultaVoluntariadoDoMes, consultaVoluntariadoDoMilitar } from '@/api/voluntariado';
import { ProvedorDePendencias } from '@/componentes/AlteracoesPendentes';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { Button } from '@/componentes/ui/button';
import { Label } from '@/componentes/ui/label';
import { RegistroDeCorrecoes } from '@/componentes/voluntariado/RegistroDeCorrecoes';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { CalendarioDoVoluntariado } from '@/componentes/voluntariado/CalendarioDoVoluntariado';
import { guiaJaFechado, lembrarGuiaFechado } from '@/componentes/voluntariado/GuiaComoMarcar';
import { ListaDoVoluntariado } from '@/componentes/voluntariado/ListaDoVoluntariado';
import { lembrarMes, mesLembrado } from '@/lib/mes-de-trabalho';
import { mesAtual } from '@/lib/meses';
import { useEhCelular } from '@/lib/useEhCelular';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { Vazio } from '@/componentes/resposta/Vazio';

export const Route = createFileRoute('/_app/voluntariado')({
  validateSearch: (s: Record<string, unknown>): { mes?: string; militar?: string } => ({
    mes: typeof s.mes === 'string' && Mes.safeParse(s.mes).success ? s.mes : undefined,
    militar: typeof s.militar === 'string' ? s.militar : undefined,
  }),
  component: Voluntariado,
});

function Voluntariado() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const confirmar = useConfirmar();
  // abre no último mês visto (6.207), lido uma vez; sem ele, no mês seguinte (o voluntariado se lança antes de o mês começar)
  const [lembradoAoAbrir] = useState(mesLembrado);
  const mes = busca.mes ?? lembradoAoAbrir ?? somarMeses(mesAtual(), 1);
  const lista = useQuery(consultaVoluntariadoDoMes(eu.unidade.id, mes));
  const [texto, setTexto] = useState('');
  // 6.256: a chave "Só quem marcou" vem marcada a cada abertura (não fica guardada); quem acabou de ser salvo fica na lista até a próxima leitura, mesmo sem marcação (por mês)
  const [soQuemMarcou, setSoQuemMarcou] = useState(true);
  const [salvos, setSalvos] = useState<{ mes: string; ids: Set<string> }>({ mes, ids: new Set() });
  const mantidos = salvos.mes === mes ? salvos.ids : new Set<string>();
  // o guia "Como marcar" é da tela: o calendário é montado de novo a cada militar, e o "Entendi" não pode se perder (sem armazenamento, vale até sair da tela)
  const [guiaAberto, setGuiaAberto] = useState(() => !guiaJaFechado());
  const secoes = lista.data?.secoes ?? [];
  const militares = lista.data?.militares ?? [];
  // 6.256: a tela não abre ninguém sozinha: só o militar que a pessoa tocou (o do endereço) fica aberto; sem ele, "Escolha um militar na lista"
  const celular = useEhCelular();
  const aberto = militares.find((m) => m.militarId === busca.militar);
  // só para ver: a unidade de consulta; o externo (puxado de outra unidade) segue o `podeEditar` da API, como todo militar (6.316)
  const soParaVer = eu.soConsulta;
  // salvar no celular volta à lista no mesmo lugar: a linha do militar que estava aberto volta para o meio da tela
  const voltouDe = useRef<string | null>(null);
  useEffect(() => {
    if (celular && !aberto && voltouDe.current) {
      document.getElementById(`vo-${voltouDe.current}`)?.scrollIntoView?.({ block: 'center' });
      voltouDe.current = null;
    }
  }, [celular, aberto, lista.data]);
  // modo foco: ao abrir um militar, a página vai ao topo para o calendário aparecer
  useEffect(() => {
    if (celular && aberto) window.scrollTo?.({ top: 0 });
  }, [celular, aberto?.militarId]); // eslint-disable-line react-hooks/exhaustive-deps
  const dados = useQuery({ ...consultaVoluntariadoDoMilitar(aberto?.militarId ?? '', mes), enabled: Boolean(aberto) });

  return (
    <ProvedorDePendencias>
      <Moldura titulo="Voluntariado" ajuda="voluntariado">
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="vo-mes">Mês</Label>
            <CampoDeMes id="vo-mes" valor={mes} aoMudar={(m) => { lembrarMes(m); void navigate({ search: { mes: m } }); }} />
          </div>
          {/* 6.319: o calendário do mês com quantos estão livres em cada dia e faixa; vale também para a unidade só de consulta */}
          <Button asChild variant="secundario">
            <Link to="/voluntariado/visao-do-mes" search={{ mes }}>Visão do mês</Link>
          </Button>
        </div>
        {lista.isPending && <Espera />}
        {lista.error && <p role="alert" className="text-alerta">{mensagemDe(lista.error)}</p>}
        {lista.data && militares.length === 0 && <Vazio titulo="Nenhum militar neste mês" frase="Ninguém está lotado nesta seção no mês escolhido." />}
        {lista.data && militares.length > 0 && (
          <div className={celular ? 'grid gap-4' : 'grid items-start gap-4 lg:grid-cols-[20rem_1fr]'}>
            {!(celular && aberto) && (
              <ListaDoVoluntariado militares={militares} secoes={secoes} abertoId={aberto?.militarId} mes={mes} busca={texto} aoBuscar={setTexto} soQuemMarcou={soQuemMarcou} aoMudarChave={setSoQuemMarcou} mantidos={mantidos} />
            )}
            {!aberto && !celular && <p role="status" className="rounded-md border border-dashed border-encaixe px-4 py-8 text-center text-apagado">Escolha um militar na lista.</p>}
            {aberto && (
            <div className="grid gap-3">
              {celular && (
                <Link to="/voluntariado" search={{ mes }} className="justify-self-start rounded-md border border-linha px-3 py-2 text-sm font-medium hover:bg-accent">‹ Militares</Link>
              )}
              {dados.isPending && <Espera />}
              {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}
              {dados.data && (
                <CalendarioDoVoluntariado
                  key={`${aberto.militarId}|${mes}`}
                  militar={aberto}
                  // o próprio escalante lendo o seu: os recados falam com ele (6.191)
                  proprio={aberto.matricula === eu.militar.matricula}
                  mes={mes}
                  dados={dados.data}
                  soLeitura={soParaVer}
                  guiaAberto={guiaAberto}
                  aoAbrirGuia={() => setGuiaAberto(true)}
                  aoFecharGuia={() => {
                    setGuiaAberto(false);
                    lembrarGuiaFechado();
                  }}
                  aoSalvar={async (mudados, soltarPendencia) => {
                    // mudar o voluntariado de outro fica registrado: a confirmação vem antes; cancelar deixa a marcação na tela
                    if (mudados.length > 0 && aberto.matricula !== eu.militar.matricula && !(await confirmar({ titulo: `Alterar o voluntariado de ${aberto.posto} ${aberto.nomeGuerra}?`, texto: 'A sua alteração fica no registro, com o seu nome.', verbo: 'Alterar' }))) return;
                    // só o que mudou: salvar sem mudança não existe (o botão fica desligado)
                    if (mudados.length > 0) await alterarVoluntariado(queryClient, aberto.militarId, mes, mudados);
                    soltarPendencia();
                    // a linha do militar fica na lista até a próxima leitura, mesmo que ele tenha ficado sem nenhum dia
                    setSalvos((x) => ({ mes, ids: new Set([...(x.mes === mes ? x.ids : []), aberto.militarId]) }));
                    // celular: salvar volta à lista, no mesmo lugar; no computador, o militar segue aberto
                    if (celular) {
                      voltouDe.current = aberto.militarId;
                      await navigate({ search: { mes } });
                    }
                  }}
                />
              )}
              <RegistroDeCorrecoes key={`correcoes|${aberto.militarId}|${mes}`} militarId={aberto.militarId} mes={mes} quem={aberto.matricula === eu.militar.matricula ? null : `${aberto.posto} ${aberto.nomeGuerra}`} />
            </div>
            )}
          </div>
        )}
      </Moldura>
    </ProvedorDePendencias>
  );
}
