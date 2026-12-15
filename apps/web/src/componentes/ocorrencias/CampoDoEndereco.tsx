// O endereço da ocorrência (6.210.3, decisão 18): o campo com a sugestão enquanto se digita (o Google, só a partir de três letras e depois de uma pausa), "Marcar no mapa" (só com a chave do
// Google, e só a pedido) e as coordenadas coladas, que valem sem Google nenhum. Sem a chave, o campo é um campo comum: nada vai ao Google.
import { MapPin } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { foraDePernambuco, formatarCoordenadas, lerCoordenadas, type Coordenadas } from '@/lib/coordenadas';
import { carregarGoogleMaps, chaveDoGoogle, limiteDoDiaAtingido, MapaIndisponivel, registrarLimiteDoDia, type SugestaoDoGoogle } from '@/lib/google-maps';
import { MarcarNoMapa } from './MarcarNoMapa';
import { CampoDoFormulario } from './Opcoes';

const MINIMO_DE_LETRAS = 3;
const PAUSA_DA_DIGITACAO = 400;
const MAXIMO_DE_SUGESTOES = 5;
/** O Google diz que a cota acabou: o resto do dia segue sem sugestão. Uma chave ou uma API recusada (REQUEST_DENIED) é configuração, não cota: só deixa a lista vazia. */
const SEM_COTA = /OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|quota|429/i;
export const AVISO_DO_LIMITE = 'As sugestões voltam amanhã. Escreva o endereço inteiro.';
export const AVISO_FORA_DE_PERNAMBUCO = 'Essas coordenadas ficam fora de Pernambuco. Confira se a latitude e a longitude não estão trocadas.';

const textoDe = (s: SugestaoDoGoogle) => s.placePrediction?.text.text ?? '';

/** As sugestões de endereço do texto, depois de uma pausa. `pedir` só é verdade depois que a pessoa mexeu no campo (e não ao abrir a correção, nem ao escolher uma sugestão). */
function useSugestoes(texto: string, pedir: boolean) {
  const [lista, setLista] = useState<string[]>([]);
  const [semCota, setSemCota] = useState(false);
  const sessao = useRef<unknown>(null);
  const contador = useRef(0);
  useEffect(() => {
    const quantos = ++contador.current;
    const t = texto.trim();
    if (!pedir || !chaveDoGoogle() || t.length < MINIMO_DE_LETRAS) {
      setLista([]);
      return;
    }
    if (limiteDoDiaAtingido()) {
      setLista([]);
      setSemCota(true);
      return;
    }
    const espera = setTimeout(() => {
      void (async () => {
        try {
          const google = await carregarGoogleMaps();
          const { AutocompleteSuggestion, AutocompleteSessionToken } = await google.importLibrary('places');
          sessao.current ??= new AutocompleteSessionToken();
          const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({ input: t, sessionToken: sessao.current, includedRegionCodes: ['br'], language: 'pt-BR' });
          if (quantos === contador.current) setLista(suggestions.map(textoDe).filter(Boolean).slice(0, MAXIMO_DE_SUGESTOES));
        } catch (e) {
          if (quantos !== contador.current) return;
          setLista([]);
          if ((e instanceof MapaIndisponivel && e.motivo === 'limite') || (e instanceof Error && SEM_COTA.test(e.message))) {
            registrarLimiteDoDia();
            setSemCota(true);
          }
        }
      })();
    }, PAUSA_DA_DIGITACAO);
    return () => clearTimeout(espera);
  }, [texto, pedir]);
  return {
    lista,
    semCota,
    limpar: () => {
      setLista([]);
      // a sessão de sugestões acaba quando a pessoa escolhe: a próxima digitação abre outra (a sessão agrupa as sugestões de uma digitação; a pausa e o mínimo de letras é que seguram o número de pedidos)
      sessao.current = null;
    },
  };
}

export function CampoDoEndereco({ valor, aoMudar, coordenadas, aoMudarCoordenadas }: {
  valor: string;
  aoMudar: (v: string) => void;
  coordenadas: string;
  aoMudarCoordenadas: (v: string) => void;
}) {
  const id = useId();
  const lista = `${id}-sugestoes`;
  const [mexeu, setMexeu] = useState(false);
  const [ativa, setAtiva] = useState(-1);
  const [mapaAberto, setMapaAberto] = useState(false);
  // a lista fecha com Esc e ao sair do campo; digitar de novo a reabre
  const [fechada, setFechada] = useState(false);
  const comChave = Boolean(chaveDoGoogle());
  const sugestoes = useSugestoes(valor, mexeu);
  const lida = coordenadas.trim() ? lerCoordenadas(coordenadas) : null;
  const abertas = sugestoes.lista.length > 0 && !fechada;
  // o Esc com a lista aberta fecha SÓ a lista: o diálogo ouve o Esc no documento, antes do campo, então este ouvinte (na janela, ainda antes) o intercepta enquanto a lista está aberta
  useEffect(() => {
    if (!abertas) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target as HTMLElement | null)?.id !== 'oc-endereco') return;
      e.stopPropagation();
      e.preventDefault();
      setFechada(true);
    };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  }, [abertas]);
  const idDoErro = `${id}-coordenadas-erro`;
  const idDoAviso = `${id}-coordenadas-aviso`;
  const idDoLocal = `${id}-coordenadas-local`;
  const invalida = Boolean(coordenadas.trim() && !lida);
  const fora = lida ? foraDePernambuco(lida.lat, lida.lng) : false;

  const escolher = (texto: string) => {
    setMexeu(false);
    setAtiva(-1);
    setFechada(false);
    sugestoes.limpar();
    aoMudar(texto);
  };

  return (
    <>
      <CampoDoFormulario rotulo="Endereço (opcional)" para="oc-endereco" ajuda={sugestoes.semCota ? AVISO_DO_LIMITE : undefined}>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Input
              id="oc-endereco"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={abertas}
              aria-controls={abertas ? lista : undefined}
              aria-activedescendant={abertas && ativa >= 0 ? `${lista}-${ativa}` : undefined}
              autoComplete="off"
              value={valor}
              maxLength={300}
              onChange={(e) => {
                setMexeu(true);
                setAtiva(-1);
                setFechada(false);
                aoMudar(e.target.value);
              }}
              onBlur={() => setFechada(true)}
              onKeyDown={(e) => {
                if (!abertas) return;
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setAtiva((a) => Math.min(a + 1, sugestoes.lista.length - 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setAtiva((a) => Math.max(a - 1, 0));
                } else if (e.key === 'Enter' && ativa >= 0) {
                  // escolher a sugestão não envia o formulário
                  e.preventDefault();
                  escolher(sugestoes.lista[ativa]!);
                }
              }}
            />
            {abertas && (
              <ul id={lista} role="listbox" aria-label="Sugestões de endereço" className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-controle border border-linha bg-superficie shadow-por-cima">
                {sugestoes.lista.map((s, i) => (
                  <li
                    key={s}
                    id={`${lista}-${i}`}
                    role="option"
                    aria-selected={i === ativa}
                    // o clique não tira o foco do campo antes de escolher
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => escolher(s)}
                    className="min-h-11 cursor-pointer px-3 py-2.5 text-apoio not-first:border-t not-first:border-linha hover:bg-passa aria-selected:bg-passa"
                  >
                    {s}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {comChave && (
            <Button type="button" variant="secundario" aria-expanded={mapaAberto} onClick={() => setMapaAberto((a) => !a)}>
              <MapPin aria-hidden />
              Marcar no mapa
            </Button>
          )}
        </div>
      </CampoDoFormulario>
      {mapaAberto && comChave && (
        <MarcarNoMapa
          inicial={lida}
          aoUsar={(c: Coordenadas) => {
            aoMudarCoordenadas(formatarCoordenadas(c));
            setMapaAberto(false);
          }}
          aoFechar={() => setMapaAberto(false)}
        />
      )}
      <CampoDoFormulario rotulo="Coordenadas (opcional)" para="oc-coordenadas" ajuda={lida ? undefined : 'Cole do celular ou do Google Maps, como -8.05, -34.9. Vale também sem mapa.'}>
        <Input
          id="oc-coordenadas"
          inputMode="decimal"
          autoComplete="off"
          value={coordenadas}
          maxLength={80}
          aria-invalid={invalida || undefined}
          aria-describedby={[invalida ? idDoErro : null, lida ? idDoLocal : null, fora ? idDoAviso : null].filter(Boolean).join(' ') || undefined}
          onChange={(e) => aoMudarCoordenadas(e.target.value)}
        />
        {lida && (
          <p id={idDoLocal} role="status" className="mt-1 text-apoio text-aprovado">
            Local marcado: {formatarCoordenadas(lida)}
          </p>
        )}
        {/* só avisa: latitude e longitude trocadas passam, e quem salva decide. A região fica sempre na página: o leitor de tela só anuncia o que ENTRA numa região que já existia */}
        <div aria-live="polite">
          {fora && (
            <p id={idDoAviso} className="mt-1 text-apoio font-medium text-pendencia">
              {AVISO_FORA_DE_PERNAMBUCO}
            </p>
          )}
        </div>
        {invalida && (
          <p id={idDoErro} className="mt-1 text-apoio text-alerta">
            Não reconheci como coordenadas. Cole como -8.05, -34.9.
          </p>
        )}
      </CampoDoFormulario>
    </>
  );
}
