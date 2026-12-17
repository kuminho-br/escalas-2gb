import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Outlet, redirect, useLocation, useNavigate, useRouter, useRouterState } from '@tanstack/react-router';
import { JustificarPassado } from '@/componentes/JustificarPassado';
import { PesquisaDoPeculio } from '@/componentes/peculio/EstadoDaPesquisa';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { definirAoEuVelho } from '@/api/cliente';
import { consultaEu, temAssunto, type Eu } from '@/api/eu';
import { ProvedorDeAjuda } from '@/componentes/ajuda/ProvedorDeAjuda';
import { ProvedorDeResposta } from '@/componentes/resposta/ProvedorDeResposta';
import { ProvedorDaFila } from '@/api/fila-sem-sinal';
import { Topo } from '@/componentes/Topo';
import { Trilho } from '@/componentes/Trilho';
import { FaixaSoConsulta } from '@/componentes/FaixaSoConsulta';
import { Faixa } from '@/laboratorio/Faixa';
import { EscolherPerfil } from '@/laboratorio/EscolherPerfil';
import { consumirEncerrado, moduloEmTeste } from '@/laboratorio/modo';
import { useModoLaboratorio } from '@/laboratorio/useModoLaboratorio';
import { entrarNoModuloDaRota, sairDoModuloSeSaiu } from '@/laboratorio/useModoDoModulo';
import { guardarEstadoDoMenu, lerEstadoDoMenu, type EstadoDoMenu } from '@/lib/estado-do-menu';
import { useTelaEstreita } from '@/lib/useTelaEstreita';
import { Menu } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useContarEntradas } from '@/lib/acessos';
import { sincronizarSomEVibracao } from '@/lib/sensacao';
import { aplicarTema, esquecerTemaDoAparelho } from '@/lib/tema-da-inicial';
import { useSomDoClique } from '@/lib/som-do-clique';
import { moduloDaRota, moduloDoEndereco, TELAS_DE_LEITURA } from '@/lib/modulos';
import { escolherUnidade, lerUnidadeDeConsulta, lerUnidadeGuardada } from '@/lib/unidade-de-trabalho';

export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ context, location, abortController, preload }) => {
    // 6.244.2: a aba no modo de um módulo em desenvolvimento que saiu das rotas dele volta ao real antes de tudo (o `eu` abaixo já é o da conta)
    // (o preload de outra rota, com o mouse sobre um link, não tira a aba do modo)
    if (!preload) sairDoModuloSeSaiu(context.queryClient, location.pathname);
    let dados = await context.queryClient.ensureQueryData(consultaEu);
    // quem colou o endereço de uma publicação sem estar logado cai nela depois de entrar (6.102.5)
    // sem sessão: a entrada abre clara, mesmo que este aparelho tenha guardado o Escuro
    if (!dados) esquecerTemaDoAparelho();
    if (!dados) throw redirect({ to: '/entrar', search: location.pathname.toLowerCase().startsWith('/publicacoes/') ? { voltar: location.pathname } : {} });
    // o Laboratório foi encerrado por trás (outra aba saiu, ou o espelho está em manutenção): a aba voltou ao real, e a tela inicial diz isso
    if (consumirEncerrado()) throw redirect({ to: '/', search: { aviso: 'laboratorio-encerrado' } });
    // entrou com a senha provisória: nada abre antes de criar a senha
    if (dados.trocarSenha) throw redirect({ to: '/criar-senha' });
    // a rota é de um módulo em desenvolvimento a que esta conta foi liberada: entra no modo de teste dele (ou pede o perfil de teste) antes de a tela ser desenhada
    const entrada = await entrarNoModuloDaRota(context.queryClient, location.pathname, dados, { preload, abortada: () => abortController.signal.aborted });
    if (!entrada.dados) throw redirect({ to: '/entrar', search: {} });
    dados = entrada.dados;
    // a unidade em que as telas trabalham: a de consulta escolhida nesta aba, a última escolhida neste navegador (se ainda vale) ou a do papel mais baixo; sem nenhuma, a orientação
    const unidade = escolherUnidade(dados, lerUnidadeGuardada(), lerUnidadeDeConsulta());
    if (!unidade) throw redirect({ to: '/sem-lotacao' });
    const eu: Eu = { ...dados, unidade, soConsulta: dados.unidadesSoConsulta.some((u) => u.id === unidade.id) };
    // quem abre o endereço de um módulo que não vê volta ao início, com o aviso (a barreira é só da tela; a API confere o papel de qualquer jeito)
    const modulo = moduloDoEndereco(location.pathname, location.search as Record<string, unknown>);
    if (modulo && !modulo.ve(eu)) throw redirect({ to: '/', search: { aviso: 'outro-papel' } });
    // o Pecúlio é de todos, mas a lista do Pecúlio (e a ficha aberta por ela) é de quem cuida do assunto Pecúlio: quem não cuida só tem a Consulta
    const primeiro = (location.pathname.split('/')[1] ?? '').toLowerCase();
    // quem não cuida do Pecúlio só abre a pesquisa e a ficha de consulta dentro dele (a lista da unidade e os aniversários são de quem cuida); /consulta redireciona
    const segundo = (location.pathname.split('/')[2] ?? '').toLowerCase();
    if (modulo?.id === 'peculio' && primeiro !== 'consulta' && !temAssunto(eu, 'peculio') && !['pesquisar', 'militar'].includes(segundo)) throw redirect({ to: '/', search: { aviso: 'outro-papel' } });
    // numa unidade só de consulta a Confecção abre só nas telas de leitura: as outras (Militares, Turnos, Escalas, Feriados, Escala dos oficiais, Configurações) levam à entrada da Confecção, o Efetivo do dia (6.232)
    if (eu.soConsulta && modulo?.id === 'escalas' && !TELAS_DE_LEITURA.has((location.pathname.split('/')[1] ?? '').toLowerCase())) throw redirect({ to: '/efetivo-por-dia' });
    return { eu, escolherPerfilDe: entrada.escolherPerfilDe };
  },
  component: Casca,
});

function Casca() {
  const { eu, escolherPerfilDe } = Route.useRouteContext();
  const local = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // rede de segurança: a tela que aparece não é do módulo em que a aba está testando (uma navegação interrompida deixou o modo ligado): a aba volta ao real
  const router = useRouter();
  useEffect(() => {
    if (!moduloEmTeste() || moduloDaRota(local.pathname) === moduloEmTeste()) return;
    sairDoModuloSeSaiu(queryClient, local.pathname);
    void router.invalidate();
  }, [local.pathname, queryClient, router]);
  // o 404 "em desenvolvimento" do real (6.244.2: a aba com o `eu` velho): o `eu` é lido de novo e a pessoa volta à tela inicial
  useEffect(() => {
    definirAoEuVelho(() => {
      queryClient.removeQueries({ queryKey: consultaEu.queryKey });
      void navigate({ to: '/', ignoreBlocker: true });
    });
    return () => definirAoEuVelho(null);
  }, [queryClient, navigate]);
  // cada entrada numa carta da tela inicial é contada, por qualquer caminho (6.102.2)
  useContarEntradas();
  // o clique que soa nos botões com peso (6.102.9), só na tela inicial (6.196)
  useSomDoClique(local.pathname === '/');
  // "Som e vibração" (6.102.9): ao entrar vale o da conta, e o aparelho a copia
  useEffect(() => sincronizarSomEVibracao(eu.somEVibracao), [eu.usuario.id]);
  // o tema da conta (6.208) vale em todas as telas de dentro; ao sair (login), volta o claro
  useLayoutEffect(() => {
    aplicarTema(eu.tema ?? 'padrao');
    return () => esquecerTemaDoAparelho();
  }, [eu.usuario.id, eu.tema]);
  // 6.244.3: enquanto a navegação decide o modo de um módulo em desenvolvimento (o `beforeLoad` lê o `eu` e o perfil de teste), a tela e o trilho continuam os de antes: o trilho das Instruções, montado nesse
  // intervalo, pediria as Instruções ao real, que as recusa (404) e mandaria a pessoa de volta à tela inicial
  const decidindoOModo = useRouterState({ select: (s) => s.isLoading && s.resolvedLocation?.pathname !== s.location.pathname });
  const doModuloAbrindo = moduloDaRota(local.pathname);
  const aguardaOModo = decidindoOModo && doModuloAbrindo !== null && moduloEmTeste() !== doModuloAbrindo && Boolean(eu.modulos?.emDesenvolvimento.includes(doModuloAbrindo)) && Boolean(eu.modulos?.liberado.includes(doModuloAbrindo));
  const resolvido = useRouterState({ select: (s) => s.resolvedLocation });
  const [caminhoDaTela, buscaDaTela] = aguardaOModo && resolvido ? [resolvido.pathname, resolvido.search] : [local.pathname, local.search];
  const modulo = moduloDoEndereco(caminhoDaTela, buscaDaTela as Record<string, unknown>);
  // o trilho é do módulo em que a pessoa está; na tela inicial e na Minha ficha não há
  // (sem o trilho enquanto se escolhe o perfil de teste do módulo: ele pediria dados do real, que o módulo em desenvolvimento recusa)
  const comTrilho = !escolherPerfilDe && modulo !== null && modulo.itens.length > 0;
  const [menuAberto, setMenuAberto] = useState(false);
  // o Laboratório (6.59): a faixa no alto de toda tela, e o atributo na página inteira (o que gruda no alto desce a altura da faixa)
  const emLaboratorio = useModoLaboratorio();
  useEffect(() => {
    document.documentElement.toggleAttribute('data-laboratorio', emLaboratorio);
    return () => document.documentElement.removeAttribute('data-laboratorio');
  }, [emLaboratorio]);
  const botaoDoMenu = useRef<HTMLButtonElement>(null);
  const fecharMenu = (devolverFoco = false) => {
    setMenuAberto(false);
    if (devolverFoco) botaoDoMenu.current?.focus();
  };

  // o menu do computador (6.70): largo, recolhido ou escondido, do jeito que esta pessoa deixou neste navegador
  const [guardado, setGuardado] = useState<EstadoDoMenu>(() => lerEstadoDoMenu(eu.usuario.id));
  // de onde o menu saiu ao ser escondido: o botão "Menu" devolve esse estado
  const antesDeEsconder = useRef<EstadoDoMenu>('largo');
  const mudarEstado = (novo: EstadoDoMenu) => {
    if (novo === 'escondido' && guardado !== 'escondido') antesDeEsconder.current = guardado;
    foco.current = novo === 'escondido' ? 'botao' : 'menu';
    setGuardado(novo);
    guardarEstadoDoMenu(eu.usuario.id, novo);
  };
  // o painel do dia da Grade aberto (a busca traz o militar e o dia) numa tela mais estreita que 1440 px: o menu largo recolhe para dar lugar, e volta ao fechar
  const painelAberto = local.pathname.toLowerCase().startsWith('/grade') && Boolean((local.search as Record<string, unknown>).militar) && Boolean((local.search as Record<string, unknown>).dia);
  const telaEstreita = useTelaEstreita();
  const [aberturaForcada, setAberturaForcada] = useState(false);
  useEffect(() => setAberturaForcada(false), [painelAberto]);
  const recolheuSozinho = guardado === 'largo' && painelAberto && telaEstreita && !aberturaForcada;
  const estado: EstadoDoMenu = recolheuSozinho ? 'recolhido' : guardado;
  // quem apertou "Abrir" com o painel aberto quer o menu largo mesmo assim, até fechar o painel
  const escolher = (novo: EstadoDoMenu) => {
    if (recolheuSozinho && novo === 'largo') setAberturaForcada(true);
    mudarEstado(novo);
  };
  // depois de esconder o foco vai para o botão "Menu"; depois de trazer o menu de volta, para o primeiro item (quem usa o teclado não se perde)
  const foco = useRef<'botao' | 'menu' | null>(null);
  const botaoFlutuante = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const quem = foco.current;
    foco.current = null;
    if (quem === 'botao') botaoFlutuante.current?.focus();
    else if (quem === 'menu' && estado !== 'escondido') document.querySelector<HTMLElement>('nav[aria-label="Navegação principal"] ul a[href]')?.focus();
  }, [guardado]);
  // a tela cheia da Grade (6.70): sem menu e sem cabeçalho; a busca da Grade diz quando é
  const cheia = local.pathname.toLowerCase().startsWith('/grade') && (local.search as Record<string, unknown>).cheia === true;
  // a votação e o acompanhamento dos destaques (6.122) têm o próprio topo e ocupam a tela toda
  const imersiva = /^\/destaques(\/acompanhamento)?\/?$/i.test(local.pathname);
  const comMenu = comTrilho && !cheia;
  const escondido = comMenu && estado === 'escondido';

  return (
    <ProvedorDeResposta>
    <ProvedorDaFila key={eu.usuario.id} usuarioId={eu.usuario.id} ocorrenciasEmDesenvolvimento={Boolean(eu.modulos?.emDesenvolvimento.includes('ocorrencias'))}>
    <JustificarPassado>
    <ProvedorDeAjuda>
    {emLaboratorio && <Faixa />}
    <div className={cn('min-h-dvh', comMenu && estado === 'largo' && 'md:grid md:grid-cols-[240px_1fr]', comMenu && estado === 'recolhido' && 'md:grid md:grid-cols-[84px_1fr]')}>
      {comMenu && <Trilho modulo={modulo} eu={eu} aberto={menuAberto} aoFechar={fecharMenu} estado={estado} aoMudarEstado={escolher} />}
      {/* escondido: o botão "Menu" fica no alto, à esquerda, por cima do cabeçalho (que abre espaço para ele) */}
      {escondido && (
        <button
          ref={botaoFlutuante}
          type="button"
          onClick={() => mudarEstado(antesDeEsconder.current)}
          className="fixed top-[calc(var(--faixa)+0.5rem)] left-3 z-50 inline-flex h-10 items-center gap-2 rounded-full bg-vinho pr-4 pl-3 font-cond text-corpo font-semibold text-white shadow-md hover:bg-vinho-escuro focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta max-md:hidden"
        >
          <Menu className="size-5" strokeWidth={1.75} aria-hidden />
          Menu
        </button>
      )}
      <div className="flex min-w-0 flex-col">
        {!cheia && !imersiva && <Topo eu={eu} aoAbrirMenu={() => setMenuAberto(true)} botaoDoMenu={botaoDoMenu} semTrilho={!comTrilho} menuEscondido={escondido} />}
        <main className={cn('flex-1', imersiva ? '' : cheia ? 'px-2 py-2 md:px-4 md:py-3' : 'px-4 py-6 md:px-8')}>
          {/* a faixa das telas de escala numa unidade só de consulta: a pessoa vê e não altera nada */}
          {eu.soConsulta && modulo?.id === 'escalas' && <FaixaSoConsulta unidade={eu.unidade.sigla} />}
          {/* a pesquisa do Pecúlio e a seleção vivem aqui, acima das rotas: abrir a ficha de um militar e voltar não as perde; sair do módulo as zera */}
          <PesquisaDoPeculio ativa={modulo?.id === 'peculio'}>
            {/* módulo em desenvolvimento sem perfil de teste (6.244.2): a escolha vem no lugar da tela; escolher liga o modo e a tela abre com os dados de teste, desistir leva à tela inicial */}
            {escolherPerfilDe ? <EscolherPerfil aberto modulo={escolherPerfilDe} aoEscolher={() => {}} aoFechar={() => void navigate({ to: '/', ignoreBlocker: true })} /> : <Outlet />}
          </PesquisaDoPeculio>
        </main>
      </div>
    </div>
    </ProvedorDeAjuda>
    </JustificarPassado>
    </ProvedorDaFila>
    </ProvedorDeResposta>
  );
}
