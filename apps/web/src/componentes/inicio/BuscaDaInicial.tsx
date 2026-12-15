import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, type LinkProps } from '@tanstack/react-router';
import { mesPorExtenso } from 'contratos';
import { Clock, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaDaBusca } from '@/api/consulta';
import type { Eu } from '@/api/eu';
import { consultaLinksDaUnidade } from '@/api/links-da-unidade';
import { consultaLinks } from '@/api/links-uteis';
import { abrirDocumento, consultaEscalasVisiveis, consultaHistoricoDeDocumentos } from '@/api/visualizacao';
import { useAviso } from '@/componentes/resposta/useAviso';
import { useModoLaboratorio } from '@/laboratorio/useModoLaboratorio';
import { documentosQueCasam, escalasQueCasam, modulosQueCasam, sistemasQueCasam } from '@/lib/busca-da-inicial';
import { quandoFoiGerado, rotuloDoDocumento } from '@/lib/documento-pdf';
import { mesAtual } from '@/lib/meses';
import { useEhCelular } from '@/lib/useEhCelular';
import { guardarPesquisa, lerUltimas } from '@/lib/ultimas-pesquisas';
import { cn } from '@/lib/utils';

const LETRAS_PARA_MILITARES = 3;
const PAUSA = 300;
const MAXIMO = 5;
/** As escalas, os documentos e os links ficam de pé por um minuto: a busca os pede uma vez por vez que a pessoa a usa, não a cada letra. */
const FRESCOR_DAS_FONTES = 60_000;

/** O que escolher uma opção faz: ir a uma tela do site, abrir um endereço numa aba nova ou abrir o PDF de um documento numa aba nova. */
type Acao =
  | { tipo: 'rota'; para: LinkProps['to']; params?: Record<string, string>; busca?: Record<string, string> }
  | { tipo: 'aba'; endereco: string }
  | { tipo: 'documento'; id: string };
type Opcao = { chave: string; acao: Acao; corpo: ReactNode };

const rota = (para: LinkProps['to'], params?: Record<string, string>, busca?: Record<string, string>): Acao => ({ tipo: 'rota', para, params, busca });
/** O endereço do link sem o "https://", para a linha de baixo ("sei.exemplo.test"); um endereço que não se lê fica como está. */
const enderecoCurto = (endereco: string) => {
  try {
    return new URL(endereco).host;
  } catch {
    return endereco;
  }
};

/** O texto, depois de `PAUSA` ms parado; '' enquanto for curto demais para procurar militar. */
function useTextoParado(texto: string): string {
  const [parado, setParado] = useState('');
  useEffect(() => {
    if (texto.length < LETRAS_PARA_MILITARES) return setParado('');
    const t = setTimeout(() => setParado(texto), PAUSA);
    return () => clearTimeout(t);
  }, [texto]);
  return parado;
}

/**
 * A busca da tela inicial (6.102.1, 6.102.8), na base da foto: acha módulos (no próprio site), militares (pela Consulta, a partir de 3 letras e depois de uma pausa) e, das consultas que a
 * conta já pode fazer, escalas, documentos e sistemas (os links). Os grupos vêm nesta ordem, com até 5 de cada; o grupo sem nada não aparece.
 * Ctrl K (ou ⌘K) leva o foco a ela. As setas andam pelas opções de todos os grupos, Enter abre, Esc fecha.
 */
export function BuscaDaInicial({ eu, agora }: { eu: Eu; agora: Date }) {
  const id = useId();
  const navigate = useNavigate();
  const avisar = useAviso();
  const caixa = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState('');
  const [aberta, setAberta] = useState(false);
  // a opção marcada pelo teclado ou pelo mouse, pela chave e não pela posição: quando chegam os militares (que vêm antes das escalas, dos documentos e dos sistemas) a marcação não pula para outra
  const [escolhida, setEscolhida] = useState<string | null>(null);
  // 6.102.8: as últimas pesquisas ficam no navegador, por conta; sem acesso ao armazenamento a lista é vazia e a linha não aparece
  const [ultimas, setUltimas] = useState(() => lerUltimas(eu.usuario.id));
  // trocar de ambiente (ou de conta) com a tela aberta não a monta de novo: a linha dos atalhos é lida outra vez, para não mostrar os do outro lado (6.188)
  const noLaboratorio = useModoLaboratorio();
  useEffect(() => setUltimas(lerUltimas(eu.usuario.id)), [noLaboratorio, eu.usuario.id]);
  // no celular o texto é mais curto, para caber no campo (6.188, item 181); o corte é o mesmo de 768 px das classes `max-md` daqui
  const rotulo = useEhCelular() ? 'Buscar militar, escala, sistema…' : 'Buscar militar, escala, documento ou sistema';
  const termo = texto.trim();
  const parado = useTextoParado(termo);

  useEffect(() => {
    const atalho = (e: globalThis.KeyboardEvent) => {
      // com uma janela aberta, o atalho não rouba o foco dela
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k' || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      caixa.current?.focus();
      setAberta(true);
    };
    window.addEventListener('keydown', atalho);
    return () => window.removeEventListener('keydown', atalho);
  }, []);

  const comMilitares = termo.length >= LETRAS_PARA_MILITARES;
  const consulta = useQuery({ ...consultaDaBusca(parado, ''), enabled: comMilitares && parado === termo });
  const emDia = parado === termo && !consulta.isPending;
  const achados = comMilitares && emDia && !consulta.error ? (consulta.data?.militares ?? []) : [];

  // as outras fontes só saem com texto digitado; o que a conta não pode ler (403) ou não chegou conta como vazio, sem mensagem
  const comTexto = termo !== '';
  const mes = mesAtual();
  const fonte = { enabled: comTexto, staleTime: FRESCOR_DAS_FONTES, retry: false };
  const escalasVisiveis = useQuery({ ...consultaEscalasVisiveis(mes), ...fonte });
  // os documentos são os da unidade de trabalho (a do seletor do Topo), que a conta sempre tem
  const historico = useQuery({ ...consultaHistoricoDeDocumentos(eu.unidade.id), ...fonte });
  const meusLinks = useQuery({ ...consultaLinks, ...fonte });
  const linksDaUnidade = useQuery({ ...consultaLinksDaUnidade, ...fonte });
  const fontesChegando = comTexto && (escalasVisiveis.isPending || historico.isPending || meusLinks.isPending || linksDaUnidade.isPending);

  const modulos: Opcao[] = modulosQueCasam(eu, termo, agora)
    .slice(0, MAXIMO)
    .map((m) => ({ chave: `modulo-${m.id}`, acao: rota(m.para), corpo: <Linha titulo={m.nome} detalhe={m.situacao} /> }));
  const militares: Opcao[] = achados.slice(0, MAXIMO).map((m) => ({
    chave: `militar-${m.id}`,
    // o "Voltar" da ficha cai na pesquisa com o mesmo texto
    acao: rota('/peculio/militar/$id', { id: m.id }, { de: 'pesquisa', texto: termo }),
    corpo: <Linha titulo={`${m.postoGrad} ${m.nomeGuerra}`} detalhe={`${m.matricula}, ${m.lotacao ?? 'Sem lotação'}`} />,
  }));
  if (militares.length > 0) militares.push({ chave: 'todos', acao: rota('/peculio/pesquisar', undefined, { texto: termo }), corpo: <span className="font-medium underline underline-offset-4">Ver todos no Pecúlio Geral</span> });
  const escalas: Opcao[] = escalasQueCasam(escalasVisiveis.data ?? [], termo)
    .slice(0, MAXIMO)
    .map((e) => ({ chave: `escala-${e.escalaId}-${e.unidadeId}`, acao: rota('/escalas-da-corporacao/$id', { id: e.escalaId }, { mes: e.mes, unidade: e.unidadeId }), corpo: <Linha titulo={e.nome} detalhe={`${e.unidadeSigla}, ${mesPorExtenso(e.mes)}`} /> }));
  const documentos: Opcao[] = documentosQueCasam(historico.data ?? [], termo, agora)
    .slice(0, MAXIMO)
    .map((d) => ({ chave: `documento-${d.id}`, acao: { tipo: 'documento', id: d.id }, corpo: <Linha titulo={rotuloDoDocumento(d, agora)} detalhe={`${quandoFoiGerado(d.geradoEm, agora)}${d.previa ? ', prévia' : ''}`} /> }));
  const sistemas: Opcao[] = sistemasQueCasam(meusLinks.data ?? [], linksDaUnidade.data ?? [], termo)
    .slice(0, MAXIMO)
    .map((l) => ({ chave: `sistema-${l.id}`, acao: { tipo: 'aba', endereco: l.endereco }, corpo: <Linha titulo={l.nome} detalhe={enderecoCurto(l.endereco)} /> }));

  const opcoes = [...modulos, ...militares, ...escalas, ...documentos, ...sistemas];
  const aviso = comMilitares && !emDia
    ? 'Buscando militares…'
    : comMilitares && consulta.error
      ? mensagemDe(consulta.error)
      : opcoes.length === 0
        ? // sem nada em lugar nenhum, uma frase só; enquanto as outras fontes ainda chegam, ela espera para não piscar
          fontesChegando ? null : 'Nada encontrado com esse texto.'
        : comMilitares && achados.length === 0
          ? 'Nenhum militar com esse nome.'
          : null;
  const mostrar = aberta && termo !== '' && (opcoes.length > 0 || aviso !== null);
  const atual = mostrar ? opcoes.find((o) => o.chave === escolhida) : undefined;
  const idDaOpcao = (o: Opcao) => `${id}-${o.chave}`;
  // o PDF abre numa aba nova (a aba nasce no clique); se o navegador bloqueia a aba, o arquivo é baixado e a tela diz; se não abre, a tela diz. A pesquisa só é guardada quando o documento abre (6.176)
  const abrirPdf = (idDoDocumento: string) =>
    abrirDocumento(idDoDocumento).then(
      (como) => {
        lembrar();
        if (como === 'baixado') avisar({ texto: 'O navegador bloqueou a aba nova. O PDF foi baixado.' });
      },
      (e: unknown) => avisar({ texto: mensagemDe(e), erro: true }),
    );
  // escolher um resultado, por qualquer caminho (clique ou Enter), guarda o texto buscado
  const lembrar = () => {
    guardarPesquisa(eu.usuario.id, termo);
    setUltimas(lerUltimas(eu.usuario.id));
  };
  // o atalho das últimas põe o texto na busca e abre a lista
  const usarAtalho = (t: string) => {
    setTexto(t);
    setAberta(true);
    setEscolhida(null);
    caixa.current?.focus();
  };
  const escolher = (o: Opcao) => {
    const a = o.acao;
    // o documento guarda a pesquisa quando abre (`abrirPdf`); o resto guarda no clique
    if (a.tipo !== 'documento') lembrar();
    if (a.tipo === 'rota') return void navigate({ to: a.para, params: a.params as never, search: a.busca as never });
    // a lista fecha no instante seguinte: tirar o link do ar durante o clique poderia cancelar a aba nova
    setTimeout(() => setAberta(false));
    if (a.tipo === 'aba') window.open(a.endereco, '_blank', 'noopener,noreferrer');
    else void abrirPdf(a.id);
  };

  const teclas = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setAberta(false);
      setEscolhida(null);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setAberta(true);
      const passo = e.key === 'ArrowDown' ? 1 : -1;
      const de = opcoes.findIndex((o) => o.chave === escolhida);
      const para = de < 0 ? (passo > 0 ? 0 : opcoes.length - 1) : (de + passo + opcoes.length) % opcoes.length;
      setEscolhida(opcoes[para]?.chave ?? null);
    } else if (e.key === 'Enter' && atual) {
      e.preventDefault();
      escolher(atual);
    }
  };

  const grupo = (nome: string, itens: Opcao[]) =>
    itens.length > 0 && (
      <ul role="group" aria-labelledby={`${id}-${nome}`} className="grid">
        <li role="presentation" id={`${id}-${nome}`} className="px-3 pt-2 pb-1 text-apoio text-apagado">{nome}</li>
        {itens.map((o) => {
          const a = o.acao;
          const comum = {
            id: idDaOpcao(o),
            role: 'option',
            'aria-selected': atual === o,
            tabIndex: -1,
            onMouseMove: () => setEscolhida(o.chave),
            className: cn('flex min-h-[var(--altura-controle)] w-full flex-col justify-center px-3 py-1 text-left', atual === o && 'bg-passa'),
          };
          const rolar = (el: HTMLElement | null) => {
            if (el && atual === o) el.scrollIntoView?.({ block: 'nearest' });
          };
          return (
            <li key={o.chave} role="presentation">
              {a.tipo === 'rota' ? (
                <Link {...comum} to={a.para} params={a.params as never} search={a.busca as never} ref={rolar} onClick={lembrar}>
                  {o.corpo}
                </Link>
              ) : a.tipo === 'aba' ? (
                // o sistema abre numa aba nova e a tela inicial fica onde está
                <a {...comum} href={a.endereco} target="_blank" rel="noopener noreferrer" ref={rolar} onClick={() => { lembrar(); setTimeout(() => setAberta(false)); }}>
                  {o.corpo}
                </a>
              ) : (
                <button {...comum} type="button" ref={rolar} onClick={() => escolher(o)}>
                  {o.corpo}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    );

  return (
    // ao sair o foco de dentro (a caixa e a lista), a lista fecha
    <div role="search" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setAberta(false)}>
      {/* a lista abre logo abaixo da caixa, por cima da linha das últimas pesquisas */}
      <div className="relative">
        <div className="focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-limao">
          <label className="caixa-de-busca flex h-[50px] items-center gap-3 pr-3 pl-4 md:h-14">
            <Search aria-hidden className="size-5 flex-none text-vinho-texto" />
            <input
              ref={caixa}
              type="text"
              role="combobox"
              aria-label={rotulo}
              aria-expanded={mostrar}
              aria-controls={`${id}-lista`}
              aria-activedescendant={atual ? idDaOpcao(atual) : undefined}
              aria-autocomplete="list"
              autoComplete="off"
              spellCheck={false}
              placeholder={rotulo}
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                setAberta(true);
                setEscolhida(null);
              }}
              onFocus={() => setAberta(true)}
              onKeyDown={teclas}
              className="h-full min-w-0 flex-1 bg-transparent text-nome outline-none focus-visible:outline-hidden"
            />
            <kbd aria-hidden className="hidden flex-none rounded-controle border border-current/25 px-2 py-0.5 font-sans text-apoio font-semibold opacity-70 md:inline">Ctrl K</kbd>
          </label>
        </div>
        {mostrar && (
          // o clique numa opção não tira o foco da caixa (há navegadores que não focam um link clicado, e a lista fecharia antes do clique)
          <div onMouseDown={(e) => e.preventDefault()} className="absolute inset-x-0 top-full z-20 mt-1 max-h-[min(360px,60vh)] overflow-y-auto rounded-controle border border-linha bg-popover pb-1 text-popover-foreground shadow-por-cima">
            <div id={`${id}-lista`} role="listbox" aria-label="Resultados">
              {grupo('Módulos', modulos)}
              {grupo('Militares', militares)}
              {grupo('Escalas', escalas)}
              {grupo('Documentos', documentos)}
              {grupo('Sistemas', sistemas)}
            </div>
            {aviso && <p role="status" className="px-3 py-2 text-apoio text-apagado">{aviso}</p>}
          </div>
        )}
      </div>
      {ultimas.length > 0 && (
        // a linha do mockup (proposta F): o relógio e o rótulo, e até 4 atalhos em pílulas escuras; no celular o rótulo fica numa linha e as pílulas rolam para o lado
        <div role="group" aria-labelledby={`${id}-ultimas`} className="ultimas-pesquisas mt-2.5 flex flex-wrap items-center gap-2 max-md:flex-col max-md:flex-nowrap max-md:items-stretch max-md:gap-1.5">
          <span id={`${id}-ultimas`} className="inline-flex items-center gap-1.5 text-apoio font-medium text-white/90">
            <Clock aria-hidden className="size-3.75" strokeWidth={2} />
            Últimas pesquisas
          </span>
          <div className="contents max-md:flex max-md:gap-2 max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden">
            {ultimas.map((t) => (
              <button
                key={t}
                type="button"
                title={t}
                onClick={() => usarAtalho(t)}
                className="inline-flex max-w-64 shrink-0 items-center rounded-2xl border border-white/22 bg-black/32 px-3 py-1.5 text-apoio leading-none font-medium whitespace-nowrap text-white hover:border-white/50 hover:bg-black/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-limao max-md:min-h-11"
              >
                <span className="truncate">{t}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Linha({ titulo, detalhe }: { titulo: string; detalhe: string }) {
  return (
    <>
      <b className="font-cond text-corpo font-semibold">{titulo}</b>
      <small className="truncate text-apoio text-apagado">{detalhe}</small>
    </>
  );
}
