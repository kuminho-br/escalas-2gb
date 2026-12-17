import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Mes, somarMeses } from 'contratos';
import { useEffect, useRef, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { alterarVoluntariado, consultaVoluntariadoDoMes, consultaVoluntariadoDoMilitar } from '@/api/voluntariado';
import { ProvedorDePendencias } from '@/componentes/AlteracoesPendentes';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { Label } from '@/componentes/ui/label';
import { RegistroDeCorrecoes } from '@/componentes/voluntariado/RegistroDeCorrecoes';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { CalendarioDoVoluntariado } from '@/componentes/voluntariado/CalendarioDoVoluntariado';
import { guiaJaFechado, lembrarGuiaFechado } from '@/componentes/voluntariado/GuiaComoMarcar';
import { ListaDoVoluntariado } from '@/componentes/voluntariado/ListaDoVoluntariado';
import { lembrarMes, mesLembrado } from '@/lib/mes-de-trabalho';
import { mesAtual } from '@/lib/meses';
import { useEhCelular } from '@/lib/useEhCelular';
import { diaParaLancarSemMudanca, naOrdemDaLista, proximoQueFalta } from '@/lib/voluntariado';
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
  const [todosLancados, setTodosLancados] = useState(false);
  // o guia "Como marcar" é da tela: o calendário é montado de novo a cada militar, e o "Entendi" não pode se perder (sem armazenamento, vale até sair da tela)
  const [guiaAberto, setGuiaAberto] = useState(() => !guiaJaFechado());
  const secoes = lista.data?.secoes ?? [];
  // na ordem em que a lista mostra (por seção, os externos no fim): é a ordem do "próximo" e de quem já vem aberto
  const militares = naOrdemDaLista(lista.data?.militares ?? [], secoes);
  // no celular, a lista vem primeiro: só abre o militar que a pessoa tocou (modo foco); no computador, o primeiro que falta já vem aberto (o externo só abre se foi escolhido, ou se não há ninguém mais)
  const celular = useEhCelular();
  const aberto = militares.find((m) => m.militarId === busca.militar) ?? (celular ? undefined : (militares.find((m) => !m.lancado && !m.externo) ?? militares[0]));
  // só para ver: o externo (puxado de outra unidade) e a unidade de consulta
  const soParaVer = eu.soConsulta || Boolean(aberto?.externo);
  // salvar no celular volta à lista no mesmo lugar: a linha do militar que estava aberto volta para o meio da tela
  const voltouDe = useRef<string | null>(null);
  useEffect(() => {
    if (celular && !aberto && voltouDe.current) {
      document.getElementById(`vo-${voltouDe.current}`)?.scrollIntoView?.({ block: 'center' });
      voltouDe.current = null;
    }
  }, [celular, aberto, lista.data]);
  // o militar aberto fica na URL: se a lista mudar (outro escalante lançou, a tela voltou ao foco), a tela não pula para outro militar
  useEffect(() => {
    if (aberto && busca.militar !== aberto.militarId) void navigate({ search: { mes, militar: aberto.militarId }, replace: true });
  }, [aberto?.militarId, busca.militar, mes]); // eslint-disable-line react-hooks/exhaustive-deps
  // modo foco: ao abrir um militar, a página vai ao topo para o calendário aparecer
  useEffect(() => {
    if (celular && aberto) window.scrollTo?.({ top: 0 });
  }, [celular, aberto?.militarId]); // eslint-disable-line react-hooks/exhaustive-deps
  const focoAoAbrir = useRef(false);
  const dados = useQuery({ ...consultaVoluntariadoDoMilitar(aberto?.militarId ?? '', mes), enabled: Boolean(aberto) });

  return (
    <ProvedorDePendencias>
      <Moldura titulo="Voluntariado" ajuda="voluntariado">
        <div className="grid gap-1.5">
          <Label htmlFor="vo-mes">Mês</Label>
          <CampoDeMes id="vo-mes" valor={mes} aoMudar={(m) => { lembrarMes(m); void navigate({ search: { mes: m } }); }} />
        </div>
        {lista.isPending && <Espera />}
        {lista.error && <p role="alert" className="text-alerta">{mensagemDe(lista.error)}</p>}
        {lista.data && militares.length === 0 && <Vazio titulo="Nenhum militar neste mês" frase="Ninguém está lotado nesta seção no mês escolhido." />}
        {celular && !aberto && todosLancados && <p role="status" className="text-sm text-apagado">Todos os militares deste mês foram lançados.</p>}
        {lista.data && militares.length > 0 && (
          <div className={celular ? 'grid gap-4' : 'grid items-start gap-4 lg:grid-cols-[20rem_1fr]'}>
            {!(celular && aberto) && <ListaDoVoluntariado militares={militares} secoes={secoes} abertoId={aberto?.militarId} mes={mes} busca={texto} aoBuscar={setTexto} soLeitura={soParaVer} />}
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
                  seguirParaOProximo
                  // o próprio escalante lendo o seu: os recados falam com ele (6.191)
                  proprio={aberto.matricula === eu.militar.matricula}
                  mes={mes}
                  // o externo é só para ver, mesmo que a conta pudesse editar (6.247): o aviso do painel diz isso
                  dados={aberto.externo ? { ...dados.data, podeEditar: false, motivoDaEdicao: `Só para ver: ${aberto.posto} ${aberto.nomeGuerra} é da unidade ${aberto.externo.origem}.` } : dados.data}
                  focarAoAbrir={focoAoAbrir.current}
                  aoAbrir={() => (focoAoAbrir.current = false)}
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
                    setTodosLancados(false);
                    // sem mudança, quem ainda falta lançar passa a lançado mandando um dia como está (nada muda, e nada entra nas Correções)
                    const dias = mudados.length > 0 ? mudados : aberto.lancado ? [] : diaParaLancarSemMudanca(dados.data!);
                    if (dias.length > 0) await alterarVoluntariado(queryClient, aberto.militarId, mes, dias);
                    soltarPendencia();
                    const nova = queryClient.getQueryData(consultaVoluntariadoDoMes(eu.unidade.id, mes).queryKey) ?? lista.data!;
                    // na ordem da tela (por seção): a lista nova pode ter outras seções, e a API manda por nome
                    const proximo = proximoQueFalta(naOrdemDaLista(nova.militares, nova.secoes), aberto.militarId);
                    if (celular) {
                      // celular: salvar volta à lista, no mesmo lugar
                      if (!proximo) setTodosLancados(true);
                      voltouDe.current = aberto.militarId;
                      await navigate({ search: { mes } });
                    } else if (proximo) {
                      focoAoAbrir.current = true;
                      await navigate({ search: { mes, militar: proximo } });
                    }
                    else setTodosLancados(true);
                  }}
                />
              )}
              <RegistroDeCorrecoes key={`correcoes|${aberto.militarId}|${mes}`} militarId={aberto.militarId} mes={mes} quem={aberto.matricula === eu.militar.matricula ? null : `${aberto.posto} ${aberto.nomeGuerra}`} />
              {!celular && todosLancados && <p role="status" className="text-sm text-apagado">Todos os militares deste mês foram lançados.</p>}
            </div>
            )}
          </div>
        )}
      </Moldura>
    </ProvedorDePendencias>
  );
}
