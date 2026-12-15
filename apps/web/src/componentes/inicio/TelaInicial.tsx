import { useQuery } from '@tanstack/react-query';
import { MessageSquareText } from 'lucide-react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import type { AcessosDaPessoa, CartaContada, MinhaEnquete } from 'contratos';
import { consultaMinhaEnquete, estadoDaCarta, type EstadoDaCartaDaEnquete } from '@/api/enquete';
import type { Eu } from '@/api/eu';
import { consultaAvisos } from '@/api/avisos';
import { consultaAcessos, consultaGestaoAVista, consultaModulosDaInicial } from '@/api/inicio';
import { consultaMeuPedido } from '@/api/pedidos-da-ficha';
import { consultaMinhasPermutas, consultaMuralDaInicial } from '@/api/permutas';
import { consultaProximosServicos } from '@/api/visualizacao';
import { JanelaDoAviso, type ModoDaJanela } from '@/componentes/inicio/JanelaDoAviso';
import { RodapeDaInicial } from '@/componentes/inicio/RodapeDaInicial';
import { AltoDaInicial } from '@/componentes/inicio/AltoDaInicial';
import { BuscaDaInicial } from '@/componentes/inicio/BuscaDaInicial';
import { ATRASO_DA_CHEGADA, atrasoDaChegada, PASSO_DAS_CARTAS } from '@/componentes/inicio/chegada';
import { ProximosServicos } from '@/componentes/inicio/ProximosServicos';
import { LinksUteis } from '@/componentes/inicio/LinksUteis';
import { textoDaFaixa } from '@/componentes/minha-escala/texto';
import { Losango } from '@/componentes/inicio/Losango';
import { GestaoAVista } from '@/componentes/inicio/GestaoAVista';
import { FogoNoAlto } from '@/componentes/inicio/FogoNoAlto';
import { PainelDeMissoes, useMissoes } from '@/componentes/inicio/PainelDeMissoes';
import { PainelDePublicacoes, usePublicacoes } from '@/componentes/inicio/PainelDePublicacoes';
import { JanelaDaPublicacao } from '@/componentes/publicacoes/JanelaDaPublicacao';
import { ARTE_DAS_INSTRUCOES, AtalhoDeInstrucoes } from '@/componentes/instrucoes/AtalhoDeInstrucoes';
import { AvisoDeSalaAberta } from '@/componentes/quiz/AvisoDeSalaAberta';
import { FaixaRefletiva } from '@/componentes/FaixaRefletiva';
import { CartaoLaboratorio } from '@/laboratorio/CartaoLaboratorio';
import { FerramentasEmTeste } from '@/laboratorio/FerramentasEmTeste';
import { useModoLaboratorio } from '@/laboratorio/useModoLaboratorio';
import { cartasDaInicial, type Carta, type TamanhoDaCarta } from '@/lib/cartas-da-inicial';
import { fotoDoModulo } from '@/lib/evidencia';
import type { ArteDaCarta } from '@/lib/entrada-no-modulo';
import { MODULOS } from '@/lib/modulos';
import type { MissaoAutomatica, ModuloDaInicial } from 'contratos';
import { useVoltaDoModulo } from '@/lib/volta-do-modulo';
import { CartaDoModulo } from '@/componentes/inicio/CartaDoModulo';
import { CartaDaEnquete } from '@/componentes/enquete/CartaDaEnquete';
import { usarDeslizeDaEnquete } from '@/componentes/enquete/deslize';
import { usarTemaDaInicial } from '@/lib/tema-da-inicial';
import { useTransicao } from '@/lib/transicao-login/armazem';
import { cn } from '@/lib/utils';

/** A tela inicial (6.102.1), montada pelo layout que ela divide com a publicação aberta (6.102.5), para abrir e fechar a publicação sem desmontá-la: no tema escuro, a foto com a saudação e os avisos ao lado, os próximos serviços, os links úteis (6.102.3), os módulos com as missões ao lado (6.102.4) e o rodapé. */
export function TelaInicial({ eu }: { eu: Eu }) {
  // o aviso é do endereço da própria tela inicial; com uma publicação aberta por cima, não há aviso
  const { aviso: avisoDoEndereco } = useSearch({ strict: false }) as { aviso?: 'outro-papel' | 'laboratorio-encerrado' | 'grade-so-na-confeccao' };
  const navigate = useNavigate();
  // o aviso aparece uma vez: depois de mostrado sai do endereço, e recarregar a página não o mostra de novo
  const [aviso, setAviso] = useState(avisoDoEndereco);
  useEffect(() => {
    if (!avisoDoEndereco) return;
    setAviso(avisoDoEndereco);
    void navigate({ to: '/', search: (s: Record<string, unknown>) => ({ ...s, aviso: undefined }) as never, replace: true });
  }, [avisoDoEndereco, navigate]);
  const agora = new Date();
  // os próximos serviços (6.55): se a API não responde (404 de conta que não é de militar, ou erro), a área inteira some, sem mensagem
  const proximos = useQuery(consultaProximosServicos()).data?.servicos;
  // os avisos (6.56): idem; sem resposta, o painel não aparece
  const dosAvisos = useQuery(consultaAvisos()).data;
  const avisos = Array.isArray(dosAvisos?.avisos) ? dosAvisos : undefined;
  // a janela de publicar, editar e retirar mora aqui, fora do painel
  const [janelaDoAviso, setJanelaDoAviso] = useState<ModoDaJanela | null>(null);
  const [publicado, setPublicado] = useState<string | null>(null);
  const emLaboratorio = useModoLaboratorio();
  const uso = usarUsoCongelado();
  // a enquete dos destaques (6.122): só no real; sem resposta, sem carta
  const enquete = useQuery({ ...consultaMinhaEnquete, enabled: !emLaboratorio }).data ?? null;
  const estadoDaEnquete = emLaboratorio ? null : estadoDaCarta(enquete);
  // o pedido de atualização da própria ficha (6.116): com campo decidido em que a pessoa ainda não deu "Ciente" (6.127), um aviso até o último "Ciente" (abrir "Minha ficha" não o tira); sem resposta (conta sem militar, Laboratório), nada aparece
  const fichaAnalisada = useQuery({ ...consultaMeuPedido, enabled: !emLaboratorio, retry: false }).data?.analisadoNaoVisto === true;
  // o pedido de permuta que espera o aceite da pessoa (6.140.1) e as ofertas do mural que ela pode atender (6.140.2): sem resposta (conta sem militar, Laboratório), nada aparece
  const dasPermutas = useQuery({ ...consultaMinhasPermutas(null), enabled: !emLaboratorio }).data;
  const aceites = Array.isArray(dasPermutas) ? dasPermutas.filter((p) => p.esperaVoce).length : 0;
  const noMural = useQuery({ ...consultaMuralDaInicial, enabled: !emLaboratorio }).data?.ofertas;
  const ofertas = Array.isArray(noMural) ? noMural.length : 0;
  // 6.183: os módulos em evidência e a foto de cada bloco, da unidade de trabalho; sem resposta (ou no Laboratório), a arte do sistema e nada em evidência
  const dosModulos = useQuery({ ...consultaModulosDaInicial(eu.unidade.id), enabled: !emLaboratorio }).data;
  const evidencias = dosModulos && Array.isArray(dosModulos.evidencias) ? dosModulos.evidencias : [];
  const imagens = dosModulos && Array.isArray(dosModulos.imagens) ? dosModulos.imagens : undefined;
  const ateDa = (modulo: 'missoes' | 'publicacoes') => evidencias.find((e) => e.modulo === modulo)?.ate;
  const cartas = cartasDaInicial(eu, emLaboratorio, uso?.acessos, estadoDaEnquete, evidencias);
  // depois do voto, as cartas deslizam para o lugar novo e o brasão acende
  const mosaico = useRef<HTMLUListElement>(null);
  const acabouDeVotar = usarDeslizeDaEnquete(mosaico, eu.usuario.id, estadoDaEnquete, uso !== null, enquete?.meuVoto != null);
  // a volta de um módulo (6.102.2): a camada encolhe para a carta de onde a pessoa veio, que ganha o "+1"
  const maisUm = useVoltaDoModulo(uso !== null, desenhoDa);
  usarTemaDaInicial();
  // a chegada pela animação do login (6.102.10): a cena pousa na foto; no pouso a saudação entra e recebe o foco, e o resto sobe atrás dela, cada grupo no seu atraso (chegada.ts)
  const { fase, cartoes } = useTransicao();
  const chegadaDaSaudacao = fase === 'pousou' ? 'entrando' : fase === 'parada' ? undefined : 'escondida';
  const chegadaDosCartoes = fase === 'parada' ? undefined : cartoes ? 'entrando' : 'escondida';
  // as faixas de aviso entre o alto e os próximos serviços (permuta, ficha, endereço) esperam o pouso como o resto da tela e entram junto dos próximos serviços, em cima dos quais ficam
  const daFaixa = { 'data-chegada': chegadaDosCartoes, style: atrasoDaChegada(ATRASO_DA_CHEGADA.proximos, chegadaDosCartoes) };
  // as missões (6.102.4): o painel na coluna da direita, e o losango nas cartas dos módulos que resolvem as automáticas
  const missoes = useMissoes(eu);
  // a gestão à vista (6.102.6): embaixo dos módulos, na coluna da esquerda; pedida à parte; sem resposta, ou com a resposta nula (conta sem nível e sem militar), a seção não aparece
  const vista = useQuery(consultaGestaoAVista(eu.unidade.id));
  const dadosDaVista = vista.data && Array.isArray(vista.data.numeros) ? vista.data : null;
  // as publicações (6.102.5), abaixo das missões na mesma coluna
  const publicacoes = usePublicacoes();
  const [publicando, setPublicando] = useState(false);
  const comColuna = missoes.estado !== 'fora' || publicacoes.estado !== 'fora';
  const painelDePublicacoes =
    publicacoes.estado === 'pronto' ? (
      <div data-chegada={chegadaDosCartoes} style={atrasoDaChegada(ATRASO_DA_CHEGADA.resto, chegadaDosCartoes)} className="cartao-da-chegada min-w-0"><FogoNoAlto ate={ateDa('publicacoes')}><PainelDePublicacoes dados={publicacoes.dados!} aoPublicar={() => setPublicando(true)} emEvidenciaAte={ateDa('publicacoes')} /></FogoNoAlto></div>
    ) : publicacoes.estado === 'esperando' ? (
      <div aria-hidden="true" data-lugar-das-publicacoes className="h-56 rounded-superficie bg-casco/60" />
    ) : null;
  const painelDeMissoes =
    missoes.estado === 'pronto' ? (
      <div data-chegada={chegadaDosCartoes} style={atrasoDaChegada(ATRASO_DA_CHEGADA.resto, chegadaDosCartoes)} className="cartao-da-chegada min-w-0"><FogoNoAlto ate={ateDa('missoes')}><PainelDeMissoes eu={eu} dados={missoes.dados!} automaticas={missoes.automaticas} automaticasSabidas={missoes.automaticasSabidas} emEvidenciaAte={ateDa('missoes')} /></FogoNoAlto></div>
    ) : missoes.estado === 'esperando' ? (
      <div aria-hidden="true" data-lugar-das-missoes className="chanfrado h-56 bg-casco/60" />
    ) : null;
  return (
    // com a carta (ou o módulo em evidência) pegando fogo, as pontas das chamas passam um pouco da carta: nada rola para o lado
    <div className={cn('-mt-3', (estadoDaEnquete === 'pendente' || evidencias.length > 0) && '-mx-4 overflow-x-clip px-4 md:-mx-8 md:px-8')}>
      <AltoDaInicial eu={eu} agora={agora} avisos={avisos} painelDosAvisos={{ aoAbrirJanela: setJanelaDoAviso, mostrar: publicado }} chegadaDaSaudacao={chegadaDaSaudacao} chegadaDosCartoes={chegadaDosCartoes} busca={<BuscaDaInicial eu={eu} agora={agora} />} />
      {aviso === 'laboratorio-encerrado' && (
        <p role="status" {...daFaixa} className="cartao-da-chegada mt-4 rounded-controle bg-pendencia-fundo px-3 py-2 text-sm text-pendencia">O Laboratório foi encerrado.</p>
      )}
      {aviso === 'grade-so-na-confeccao' && (
        <p role="status" {...daFaixa} className="cartao-da-chegada mt-4 rounded-controle bg-pendencia-fundo px-3 py-2 text-sm text-pendencia">A Grade geral agora fica só na Confecção de escalas.</p>
      )}
      {aviso === 'outro-papel' && (
        <p role="status" {...daFaixa} className="cartao-da-chegada mt-4 rounded-controle bg-pendencia-fundo px-3 py-2 text-sm text-pendencia">Essa área é de outro nível de acesso.</p>
      )}
      {aceites + ofertas > 0 && (
        <p role="status" {...daFaixa} className="cartao-da-chegada mt-4 flex items-center gap-x-2.5 rounded-controle border border-pendencia/40 bg-pendencia-fundo px-3 py-2 text-corpo font-medium text-pendencia">
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-brasa motion-safe:animate-lampada" />
          <span className="min-w-0 flex-1">{textoDaFaixa(aceites, ofertas)}</span>
          <Link to="/minha-escala" search={{ aba: 'permutas' }} className="shrink-0 font-semibold underline underline-offset-2">Ver</Link>
        </p>
      )}
      {fichaAnalisada && (
        <p role="status" {...daFaixa} className="cartao-da-chegada mt-4 rounded-controle bg-pendencia-fundo px-3 py-2 text-sm text-pendencia">
          Sua atualização da ficha foi analisada.{' '}
          <Link to="/minha-ficha" className="font-medium underline underline-offset-2">Ver em Minha ficha</Link>
        </p>
      )}
      {/* a sala do quiz aberta (6.118), no real e não no Laboratório (6.205) */}
      {!emLaboratorio && <div {...daFaixa} className="cartao-da-chegada"><AvisoDeSalaAberta /></div>}
      {proximos && (
        <div data-chegada={chegadaDosCartoes} style={atrasoDaChegada(ATRASO_DA_CHEGADA.proximos, chegadaDosCartoes)} className="cartao-da-chegada pt-5">
          <ProximosServicos servicos={proximos} agora={agora} />
        </div>
      )}
      {/* os "Links úteis" da unidade (6.102.3, 6.128 e 6.143), entre os serviços e os módulos; no Laboratório, os mesmos do real */}
      <LinksUteis chegada={chegadaDosCartoes} />
      {/* dentro do Laboratório (6.90), duas colunas a partir de md: os módulos à esquerda; à direita, numa coluna mais larga, as missões e as ferramentas em teste. Fora dele (6.183), três colunas: as missões
          (280 px), os módulos e as publicações (300 px); entre 720 e 1100 px de largura da tela inicial as publicações descem para baixo das outras duas, e no celular é uma coluna só, na mesma ordem. Sem missões
          nem publicações, o contêiner não tem grade */}
      <div className={cn(!emLaboratorio && 'v5-tela')}>
      <div data-colunas-do-laboratorio={emLaboratorio ? '' : undefined} className={emLaboratorio ? 'grid items-start md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-x-8' : comColuna ? cn('v5-colunas', !painelDeMissoes && 'v5-sem-missoes', !painelDePublicacoes && 'v5-sem-publicacoes') : 'contents'}>
      {/* a coluna das missões, à esquerda dos módulos (fora do Laboratório) */}
      {!emLaboratorio && comColuna && painelDeMissoes && <div data-coluna-de-missoes className="grid min-w-0 content-start pt-6">{painelDeMissoes}</div>}
      {/* o mosaico: uma carta por módulo que a pessoa pode usar, com o nome e uma linha do que está acontecendo nele */}
      <div className="grid min-w-0 content-start gap-2.5 pt-6 pb-8 md:pb-10">
        {/* um div, e não um header: fora de uma seção, o header seria lido como o cabeçalho da página */}
        <div data-chegada={chegadaDosCartoes} style={atrasoDaChegada(ATRASO_DA_CHEGADA.cartas, chegadaDosCartoes)} className="cartao-da-chegada flex items-center gap-3">
          <h2 id="titulo-dos-modulos" className="font-cond text-nome font-semibold">Módulos</h2>
          <span aria-hidden className="h-px min-w-3 flex-1 bg-linear-to-r from-linha to-transparent" />
        </div>
        <nav aria-labelledby="titulo-dos-modulos">
          <ul ref={mosaico} className={emLaboratorio ? 'grid grid-flow-row-dense auto-rows-[104px] grid-cols-2 gap-2 md:auto-rows-[132px] md:gap-3' : 'v5-mosaico'}>
            {cartas.map((c, i) =>
              // até a ordem ser conhecida, o lugar das cartas fica reservado, para a tela não pular
              uso === null ? (
                <li key={`lugar-${i}`} aria-hidden="true" data-lugar-da-carta className={cn('min-w-0', CLASSE_DO_TAMANHO[c.tamanho])}>
                  <span className="chanfrado block size-full bg-casco2/50" />
                </li>
              ) : (
                <li key={chaveDaCarta(c)} data-carta={chaveDaCarta(c)} data-em-evidencia={c.emEvidenciaAte ? '' : undefined} data-chegada={chegadaDosCartoes} style={atrasoDaChegada(ATRASO_DA_CHEGADA.cartas + i * PASSO_DAS_CARTAS, chegadaDosCartoes)} className={cn('cartao-da-chegada relative min-w-0', CLASSE_DO_TAMANHO[c.tamanho])}>
                  <CartaDaInicial carta={c} eu={eu} agora={agora} comDica={uso.acessos !== undefined} pendentes={pendentesDaCarta(chaveDaCarta(c), missoes.automaticas)} foto={fotoDoModulo(imagens, chaveDaCarta(c) as ModuloDaInicial, eu.unidade.id)} enquete={enquete && estadoDaEnquete ? { minha: enquete, estado: estadoDaEnquete, recem: acabouDeVotar } : null} />
                  {maisUm === chaveDaCarta(c) && <span aria-hidden="true" className="mais-um pointer-events-none absolute top-1 right-5 z-10 font-numero text-placa text-limao">+1</span>}
                </li>
              ),
            )}
          </ul>
        </nav>
      </div>
      {/* dentro do Laboratório: as missões, as publicações e as ferramentas em teste, com o que testar e o botão do retorno (6.60) */}
      {emLaboratorio ? (
        <div data-coluna-da-direita className="grid min-w-0 content-start gap-4 pb-8 md:pt-6">
          {painelDeMissoes}
          {painelDePublicacoes}
          <FerramentasEmTeste />
        </div>
      ) : (
        painelDePublicacoes && <div data-coluna-da-direita className="v5-pub grid min-w-0 content-start pt-6 pb-8">{painelDePublicacoes}</div>
      )}
      </div>
      </div>
      {/* a gestão à vista (6.102.6) desce para baixo das colunas (6.183); até a resposta chegar o lugar fica reservado, com a faixa refletiva, para a tela não pular */}
      {dadosDaVista ? (
        <div data-chegada={chegadaDosCartoes} style={atrasoDaChegada(ATRASO_DA_CHEGADA.resto, chegadaDosCartoes)} className="cartao-da-chegada min-w-0 pb-8 md:pb-10"><GestaoAVista dados={dadosDaVista} /></div>
      ) : vista.isPending ? (
        // no celular o lugar tem a altura do que vem: quatro números em duas linhas, ou três numa só no Laboratório (6.205)
        <div aria-hidden="true" data-lugar-da-vista className={cn('chanfrado mb-8 bg-casco/60 p-4 md:mb-10 md:h-32', emLaboratorio ? 'h-32' : 'h-56')}><FaixaRefletiva modo="enchendo" tamanho="fina" /></div>
      ) : null}
      <RodapeDaInicial eu={eu} chegada={chegadaDosCartoes} />
      {/* a janela de publicar (6.102.5): ao publicar, abre a publicação nova */}
      {publicando && publicacoes.dados && (
        <JanelaDaPublicacao eu={eu} ondePublicar={publicacoes.dados.ondePublicar} aoFechar={() => setPublicando(false)} aoPublicar={(endereco) => void navigate({ to: '/publicacoes/$endereco', params: { endereco }, resetScroll: false })} />
      )}
      {/* a janela de publicar, editar e retirar um aviso (6.56): uma só, fora do painel */}
      {janelaDoAviso && (
        <JanelaDoAviso
          eu={eu}
          modo={janelaDoAviso}
          aoFechar={() => setJanelaDoAviso(null)}
          aoConcluir={(feito) => {
            // quem publica passa a ver o próprio aviso; ao retirar, o foco vai para o painel (o botão "Retirar" saiu da tela)
            if (feito.tipo === 'publicar') setPublicado(feito.aviso.id);
            if (feito.tipo === 'retirar') setTimeout(() => document.querySelector<HTMLElement>('[data-painel-de-avisos]')?.focus(), 0);
          }}
        />
      )}
    </div>
  );
}

/** Quanto a tela inicial espera os acessos antes de abrir as cartas na ordem padrão: a pessoa não fica sem os módulos por causa do tamanho deles. */
const ESPERA_PELOS_ACESSOS = 3000;

/**
 * Os acessos que decidem a ordem das cartas, congelados enquanto a tela inicial está aberta (6.102.2): vale a primeira resposta desta abertura. null = ainda não se sabe;
 * `acessos` undefined = não deu para saber (a ordem padrão, e sem a dica).
 */
function usarUsoCongelado() {
  const consulta = useQuery(consultaAcessos);
  const [uso, setUso] = useState<{ acessos: AcessosDaPessoa['acessos'] | undefined } | null>(null);
  // a resposta guardada de antes não serve: a ordem é a de agora
  if (uso === null && consulta.isFetchedAfterMount) setUso({ acessos: consulta.isError ? undefined : consulta.data?.acessos });
  useEffect(() => {
    const t = setTimeout(() => setUso((u) => u ?? { acessos: undefined }), ESPERA_PELOS_ACESSOS);
    return () => clearTimeout(t);
  }, []);
  return uso;
}

/** O nome e a arte de uma carta, para a camada da volta. */
function desenhoDa(carta: CartaContada): { nome: string; arte: ArteDaCarta } {
  if (carta === 'instrucoes') return { nome: 'Instruções', arte: ARTE_DAS_INSTRUCOES };
  const modulo = MODULOS.find((m) => m.id === carta)!;
  return { nome: modulo.nome, arte: { foto: null, Icone: modulo.icone } };
}

const chaveDaCarta = ({ modulo }: Carta) => (typeof modulo === 'string' ? modulo : modulo.id);

/** Quantas missões automáticas a carta resolve (a das Instruções continua com a marca âmbar própria). */
const pendentesDaCarta = (chave: string, automaticas: MissaoAutomatica[]) =>
  automaticas.filter((m) => (chave === 'escalas' ? m.tipo === 'vagas' || m.tipo === 'permuta' : chave === 'minha-ficha' && m.tipo === 'telefone')).length;

const CLASSE_DO_TAMANHO: Record<TamanhoDaCarta, string> = { grande: 'col-span-2 row-span-2', largo: 'col-span-2', normal: '' };

function CartaDaInicial({ carta: { modulo, tamanho, acessos, emEvidenciaAte }, eu, agora, comDica, pendentes, foto, enquete }: { carta: Carta; eu: Eu; agora: Date; comDica: boolean; pendentes: number; /** 6.183: o endereço da foto da unidade para este módulo, ou nada (a arte do sistema) */ foto?: string; enquete: { minha: NonNullable<MinhaEnquete>; estado: EstadoDaCartaDaEnquete; recem: boolean } | null }) {
  if (modulo === 'enquete') return enquete && <CartaDaEnquete {...enquete} />;
  // o Laboratório (6.59): para todo militar com conta
  if (modulo === 'laboratorio') return <CartaoLaboratorio tamanho={tamanho} fotoDaUnidade={foto} emEvidenciaAte={emEvidenciaAte} />;
  // o administrador lê o que as pessoas acharam das ferramentas em teste (6.60)
  if (modulo === 'retornos') return <CartaDoModulo chave="retornos" nome="Retornos do Laboratório" situacao="O que acharam das ferramentas em teste." Icone={MessageSquareText} foto={null} tamanho={tamanho} para="/laboratorio/retornos" />;
  // a carta das Instruções (6.88) lê do servidor o que há de novo para a pessoa
  const usos = comDica ? acessos : undefined;
  if (modulo.id === 'instrucoes') return <AtalhoDeInstrucoes tamanho={tamanho} acessos={usos} fotoDaUnidade={foto} emEvidenciaAte={emEvidenciaAte} />;
  return <CartaDoModulo chave={modulo.id === 'quiz' || modulo.id === 'ocorrencias' ? undefined : modulo.id} nome={modulo.nome} situacao={modulo.situacao(eu, agora)} situacaoInteira={modulo.id === 'meu-voluntariado' && Boolean(eu.lembreteVoluntariado)} Icone={modulo.icone} foto={null} modulo={modulo.id === 'ocorrencias' ? undefined : modulo.id} fotoDaUnidade={foto} emEvidenciaAte={emEvidenciaAte} tamanho={tamanho} acessos={usos} suaFuncao={modulo.daFuncao?.(eu)} marca={modulo.id === 'meu-voluntariado' && eu.lembreteVoluntariado ? <span className="v5-lembra"><i aria-hidden />Lembrete</span> : pendentes > 0 && <Losango n={pendentes} />} para={modulo.rotaDe?.(eu) ?? modulo.rota ?? undefined} />;
}
