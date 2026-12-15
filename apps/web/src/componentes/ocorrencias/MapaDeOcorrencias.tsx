// O Mapa de Ocorrências (6.210.3, decisões 18 e 19; prancha 1 da DESIGN): as ocorrências do serviço, um ponto na cor do estado para cada uma que tem local, e o detalhe ao lado, o mesmo da lista, sem
// os botões. O Google Maps só carrega quando a pessoa pede ("Abrir o mapa"), para caber na cota gratuita. Sem a chave, ou com o limite do dia atingido, a tela explica e o serviço segue pelo endereço
// escrito e pelo "Traçar rota", que abre o aplicativo de mapas do aparelho e não gasta a cota.
import type { Ocorrencia } from 'contratos';
import { Map as IconeDoMapa, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAcoes } from '@/api/ocorrencias';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { aoLimite, carregarGoogleMaps, chaveDoGoogle, codigoDoMapa, limiteDoDiaAtingido, MapaIndisponivel, type MapaDoGoogle, type MarcadorDoGoogle, type MotivoDoMapa } from '@/lib/google-maps';
import { DetalheDaOcorrencia } from './DetalheDaOcorrencia';
import { ESTADOS, ORDEM_DOS_ESTADOS, tituloDe } from './formatos';
import { AvisoDeMapa, SeloDoEstado } from './pecas';
import { FalhaDoServico, AvisoDeVelho, useServico } from './TelaDeOcorrencias';
import { useHorarios } from './useHorarios';

const CENTRO_DE_PERNAMBUCO = { lat: -8.28, lng: -35.07 };
const anulada = (o: Ocorrencia) => o.encerramento?.motivo.contaNoMapa === 'nao_conta';
const temLocal = (o: Ocorrencia): o is Ocorrencia & { latitude: number; longitude: number } => o.latitude !== null && o.longitude !== null;

/** O mapa aberto: cria o mapa uma vez e mantém os pontos de acordo com as ocorrências (a tela relê o serviço a cada 10 segundos). */
function AreaDoMapa({ ocorrencias, selecionada, aoEscolher, aoFalhar }: {
  ocorrencias: (Ocorrencia & { latitude: number; longitude: number })[];
  selecionada: string | undefined;
  aoEscolher: (id: string) => void;
  aoFalhar: (motivo: MotivoDoMapa) => void;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const [pronto, setPronto] = useState<{ mapa: MapaDoGoogle; Marcador: new (o: { map?: MapaDoGoogle | null; position?: { lat: number; lng: number }; content?: HTMLElement; title?: string; gmpClickable?: boolean }) => MarcadorDoGoogle; Limites: new () => { extend(p: { lat: number; lng: number }): void } } | null>(null);
  const pontos = useRef(new Map<string, { marcador: MarcadorDoGoogle; elemento: HTMLElement; escuta: { remove(): void } }>());
  const [enquadrou, setEnquadrou] = useState(false);
  // o clique no ponto sempre chama a versão mais nova, sem refazer os pontos
  const escolher = useRef(aoEscolher);
  escolher.current = aoEscolher;

  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const google = await carregarGoogleMaps();
        const [{ Map, LatLngBounds }, { AdvancedMarkerElement }] = await Promise.all([google.importLibrary('maps'), google.importLibrary('marker')]);
        if (!vivo || !caixa.current) return;
        const mapa = new Map(caixa.current, { center: CENTRO_DE_PERNAMBUCO, zoom: 8, mapId: codigoDoMapa(), mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false, gestureHandling: 'greedy' });
        setPronto({ mapa, Marcador: AdvancedMarkerElement, Limites: LatLngBounds });
      } catch (e) {
        if (vivo) aoFalhar(e instanceof MapaIndisponivel ? e.motivo : 'falhou');
      }
    })();
    const guardados = pontos.current;
    return () => {
      vivo = false;
      guardados.forEach((p) => {
        p.escuta.remove();
        p.marcador.map = null;
      });
      guardados.clear();
    };
    // abre uma vez
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // os pontos: um por ocorrência com local; o que saiu da lista sai do mapa; o que mudou de estado muda de cor
  useEffect(() => {
    if (!pronto) return;
    const { mapa, Marcador, Limites } = pronto;
    const atuais = new Set(ocorrencias.map((o) => o.id));
    for (const [id, p] of pontos.current) {
      if (atuais.has(id)) continue;
      p.escuta.remove();
      p.marcador.map = null;
      pontos.current.delete(id);
    }
    for (const o of ocorrencias) {
      const posicao = { lat: o.latitude, lng: o.longitude };
      const antes = pontos.current.get(o.id);
      if (antes) {
        antes.marcador.position = posicao;
        antes.elemento.dataset.estado = o.estado;
        antes.elemento.toggleAttribute('data-anulada', anulada(o));
        continue;
      }
      const elemento = document.createElement('div');
      elemento.className = 'pino-de-ocorrencia';
      elemento.dataset.estado = o.estado;
      // a anulada não conta em lugar nenhum: o ponto fica cinza, como na lista
      if (anulada(o)) elemento.dataset.anulada = '';
      const marcador = new Marcador({ map: mapa, position: posicao, content: elemento, title: `${tituloDe(o)}, ${anulada(o) ? 'Anulada' : ESTADOS[o.estado].nome}`, gmpClickable: true });
      pontos.current.set(o.id, { marcador, elemento, escuta: marcador.addListener('click', () => escolher.current(o.id)) });
    }
    // o primeiro enquadramento abraça os pontos; depois o mapa fica onde a pessoa deixou
    if (!enquadrou && ocorrencias.length) {
      const limites = new Limites();
      ocorrencias.forEach((o) => limites.extend({ lat: o.latitude, lng: o.longitude }));
      if (ocorrencias.length === 1) {
        mapa.setCenter({ lat: ocorrencias[0]!.latitude, lng: ocorrencias[0]!.longitude });
        mapa.setZoom(15);
      } else mapa.fitBounds(limites, 48);
      setEnquadrou(true);
    }
  }, [pronto, ocorrencias, enquadrou]);

  useEffect(() => {
    for (const [id, p] of pontos.current) {
      if (id === selecionada) p.elemento.dataset.selecionado = '';
      else delete p.elemento.dataset.selecionado;
    }
  }, [selecionada, ocorrencias, pronto]);

  return (
    <div className="relative min-h-[26rem] flex-1 overflow-hidden bg-passa max-md:min-h-[24rem] md:h-[34rem]">
      <div ref={caixa} role="application" aria-label="Mapa das ocorrências do serviço" className="absolute inset-0" />
      {!pronto && <Espera className="absolute inset-0" />}
      <ul aria-label="Estados no mapa" className="absolute top-3 left-3 flex flex-wrap gap-1.5 rounded-superficie bg-superficie/92 p-1.5 shadow-apoiada">
        {ORDEM_DOS_ESTADOS.map((e) => (
          <li key={e}>
            <SeloDoEstado estado={e} pequeno />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Antes de abrir: o mapa só carrega quando a pessoa pede. */
function AntesDeAbrir({ aoAbrir }: { aoAbrir: () => void }) {
  return (
    <div className="grid justify-items-center gap-2.5 px-4 py-12 text-center">
      <IconeDoMapa aria-hidden className="size-11 text-apagado" strokeWidth={1.4} />
      <h3 className="font-cond text-bloco leading-6.5 font-semibold">O mapa abre quando você pedir</h3>
      <p className="max-w-[52ch] text-apagado">Ele só carrega ao abrir esta tela ou ao pedir o local de uma ocorrência, para caber no uso gratuito do Google Maps.</p>
      <Button onClick={aoAbrir}>Abrir o mapa</Button>
    </div>
  );
}

export function MapaDeOcorrencias() {
  const { servico, erro, velho, tentar } = useServico();
  const acoes = useAcoes();
  const horarios = useHorarios(acoes);
  const [pedido, setPedido] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [escolhida, setEscolhida] = useState<string | undefined>();
  // sem a chave ou com o limite do dia atingido, nem se oferece o mapa
  const [indisponivel, setIndisponivel] = useState<MotivoDoMapa | null>(() => (!chaveDoGoogle() ? 'sem-chave' : limiteDoDiaAtingido() ? 'limite' : null));
  useEffect(() => aoLimite(() => setIndisponivel('limite')), []);

  const comLocal = useMemo(() => (servico?.ocorrencias ?? []).filter(temLocal), [servico]);
  const semLocal = (servico?.ocorrencias.length ?? 0) - comLocal.length;
  const detalhe = servico?.ocorrencias.find((o) => o.id === escolhida);

  if (!servico) return <Moldura titulo="Mapa">{erro ? <FalhaDoServico erro={erro} tentar={tentar} /> : <Espera altura={420} />}</Moldura>;
  return (
    <Moldura
      titulo="Mapa"
      subtitulo="As ocorrências do serviço, pela cor do estado. Toque num ponto para ver a ocorrência."
      aviso={velho ? <AvisoDeVelho texto={velho} /> : undefined}
    >
      <div className="overflow-hidden rounded-superficie border border-linha bg-superficie">
        {indisponivel ? (
          <AvisoDeMapa
            motivo={indisponivel}
            aoTentarDeNovo={() => {
              setIndisponivel(null);
              setTentativa((t) => t + 1);
            }}
          />
        ) : !pedido ? (
          <AntesDeAbrir aoAbrir={() => setPedido(true)} />
        ) : (
          <div className="flex flex-col md:flex-row">
            <AreaDoMapa
              key={tentativa}
              ocorrencias={comLocal}
              selecionada={escolhida}
              aoEscolher={setEscolhida}
              aoFalhar={setIndisponivel}
            />
            {detalhe && (
              <aside aria-label="Detalhe da ocorrência" className="max-h-[34rem] w-full shrink-0 overflow-y-auto border-t border-linha md:w-100 md:border-t-0 md:border-l">
                <DetalheDaOcorrencia
                  key={detalhe.id}
                  ocorrencia={detalhe}
                  horarios={horarios}
                  aoAgir={() => {}}
                  soLeitura
                  fechar={
                    <Button variant="discreto" size="icon" aria-label="Fechar o detalhe" onClick={() => setEscolhida(undefined)}>
                      <X aria-hidden />
                    </Button>
                  }
                />
              </aside>
            )}
          </div>
        )}
        {pedido && !indisponivel && semLocal > 0 && (
          <p className="border-t border-linha px-4 py-2.5 text-apoio text-apagado">
            {semLocal === 1 ? '1 ocorrência sem local marcado: ela não aparece no mapa.' : `${semLocal} ocorrências sem local marcado: elas não aparecem no mapa.`} Cole as coordenadas no acionamento para marcar.
          </p>
        )}
      </div>
    </Moldura>
  );
}
