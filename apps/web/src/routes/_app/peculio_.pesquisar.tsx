import { useQuery } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { FiltroNegavel, PROCURAR_EM_PADRAO, type FiltrosDaBusca, type LinhaDaBusca, type UnidadeDaConsulta } from 'contratos';
import { Search } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { mensagemDe } from '@/api/cliente';
import { buscarTodos, consultaDaBuscaComFiltros, consultaUnidadesDaBusca } from '@/api/consulta';
import { ehMilitarComum } from '@/api/eu';
import { podeCadastrarMilitar, unidadeDoPeculio } from '@/api/peculio';
import { ImportarPlanilha } from '@/componentes/ImportarPlanilha';
import { Moldura } from '@/componentes/Moldura';
import { BotaoDosCriterios, PainelDosCriterios, PesquisarPor, rotuloDoCampo, type Aba } from '@/componentes/peculio/CriteriosDePesquisa';
import { CRITERIOS_VAZIOS, usePesquisaDoPeculio, type Criterios, type ProcurarEm } from '@/componentes/peculio/EstadoDaPesquisa';
import { EtiquetasDosCriterios, semOCriterio, useEtiquetasDosCriterios } from '@/componentes/peculio/EtiquetasDosCriterios';
import { ExportarMilitares } from '@/componentes/peculio/ExportarMilitares';
import { FichaDoResultado } from '@/componentes/peculio/FichaDoResultado';
import { contarExtras, extrasParaFiltros } from '@/componentes/peculio/FiltrosDaPesquisa';
import { PainelDeSelecionados } from '@/componentes/peculio/PainelDeSelecionados';
import { useSelecao } from '@/componentes/peculio/Selecao';
import { Button } from '@/componentes/ui/button';
import { palavrasDoCampo } from '@/lib/marcar-trecho';
import { useEhCelular } from '@/lib/useEhCelular';
import { useEhTelaLarga } from '@/lib/useEhTelaLarga';
import { cn } from '@/lib/utils';

export const MSG_BUSCA_CURTA = 'Digite pelo menos 3 letras ou escolha uma unidade em “Critérios de pesquisa”.';
export const MSG_HA_MAIS = 'Há mais militares. Refine a busca.';
/** Tirar a última etiqueta deixa a busca sem critério: a tela pede um, sem apagar o texto da barra nem a seleção (6.63). */
export const MSG_ESCOLHA_UM_FILTRO = 'Escolha pelo menos um filtro.';
const DICA_DA_BUSCA = 'Busque pela matrícula ou pelo nome de guerra. Para ver quem está lotado numa unidade, abra “Critérios de pesquisa” e marque a unidade na aba “Pela árvore”.';
const SEM_UNIDADES: UnidadeDaConsulta[] = [];

type Busca = { texto?: string; nao?: string };

/** Os filtros em "Não possui" que valem na busca, como o endereço os guarda (`?nao=equipe,cnh`): só os filtros que existem, na ordem de sempre; vazio quando não há. */
const naoDoEndereco = (v: unknown): string => (typeof v === 'string' ? FiltroNegavel.options.filter((f) => v.split(',').includes(f)).join(',') : '');
/** A chave da busca no estado: o texto e o "não" que o endereço diz. Mudou por fora (voltar e avançar no navegador): o estado recomeça nela. */
const chaveDe = (texto: string, nao: string) => (nao ? `${texto}?nao=${nao}` : texto);

export const Route = createFileRoute('/_app/peculio_/pesquisar')({
  // a busca fica no endereço: voltar da ficha de consulta traz o mesmo resultado
  validateSearch: (s: Record<string, unknown>): Busca => ({
    // um endereço antigo com `?unidade=` abre igual, sem erro e sem filtro de unidade (a lotação é da aba "Pela árvore")
    texto: typeof s.texto === 'string' && s.texto.trim() ? s.texto.trim() : undefined,
    nao: naoDoEndereco(s.nao) || undefined,
  }),
  component: Consulta,
});

const ehPadrao = (p: ProcurarEm) => p.matricula === PROCURAR_EM_PADRAO.matricula && p.nomeDeGuerra === PROCURAR_EM_PADRAO.nomeDeGuerra && p.nomeCompleto === PROCURAR_EM_PADRAO.nomeCompleto;

/** Os filtros da busca: o texto da barra, as unidades marcadas na árvore e os critérios das abas. O padrão de onde procurar nem vai. */
function filtrosDe(campo: string, c: Criterios, nivel: boolean): FiltrosDaBusca {
  return {
    ...(campo.trim() ? { texto: campo.trim() } : {}),
    ...(c.marcas.length ? { unidades: c.marcas } : {}),
    ...(ehPadrao(c.procurarEm) ? {} : { procurarEm: c.procurarEm }),
    ...(nivel && c.matriculas.length ? { matriculas: c.matriculas } : {}),
    ...(nivel ? extrasParaFiltros(c.extras) : {}),
  };
}

/** Os filtros em vigor dizem o que buscar (texto de 3 letras ou mais, uma unidade ou qualquer outro filtro)? Onde o texto procura não é filtro. */
const temBusca = (f: FiltrosDaBusca): boolean => (f.texto ?? '').length >= 3 || Boolean(f.unidades?.length) || Object.keys(f).some((k) => k !== 'texto' && k !== 'unidades' && k !== 'procurarEm');

/**
 * Pesquisar militares (era a "Consulta de militares", 6.11; é uma tela do Pecúlio Geral desde a 6.50): todo militar com conta busca qualquer militar da corporação.
 * A linha mostra a identificação; abrir leva à ficha dentro do Pecúlio, completa para quem tem nível de acesso sobre ele e de consulta para os outros.
 * Desde a 6.51 a busca tem a lotação pela árvore (várias unidades), e, para quem tem nível de acesso, o arquivo de matrículas e outros filtros. A busca só sai no "Buscar".
 * Desde a 6.63, os filtros vivem num botão só, "Critérios de pesquisa", com uma etiqueta por critério em uso; os selecionados ficam num painel ao lado; Importar e Exportar ficam no alto.
 */
function Consulta() {
  const { eu } = Route.useRouteContext();
  const nivel = !ehMilitarComum(eu);
  const { texto = '', nao = '' } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const chaveDoEndereco = chaveDe(texto, nao);
  const { reler } = useSelecao();
  // o que a pessoa montou (os critérios das abas, a busca em vigor) vive acima das rotas (6.52): abrir a ficha e voltar não o perde
  const { estado, mudar, reiniciar } = usePesquisaDoPeculio();
  // o endereço mudou por fora (voltar ou avançar no navegador, ou outro caminho até aqui): vale o que ele diz, sem o que estava montado. O "Buscar" muda o endereço e a chave
  // do estado juntos, então não cai aqui. Só o endereço faz o efeito rodar de novo (as funções do estado são estáveis).
  const chaveDoEstado = useRef(estado.chave);
  chaveDoEstado.current = estado.chave;
  useLayoutEffect(() => {
    if (chaveDoEstado.current !== chaveDoEndereco) reiniciar(chaveDoEndereco);
  }, [chaveDoEndereco, reiniciar]);
  const { aplicados, valendo } = estado;
  const criterios: Criterios = { marcas: estado.marcas, matriculas: estado.matriculas, extras: estado.extras, procurarEm: estado.procurarEm };

  /** Faz a busca com os critérios dados; devolve a frase do que falta, ou null quando a busca saiu. `semFiltro`: a frase para quando nada está valendo. */
  const buscar = (campo: string, c: Criterios, semFiltro = MSG_BUSCA_CURTA, rascunho: Criterios = c): string | null => {
    const f = filtrosDe(campo, c, nivel);
    if (campo.trim().length < 3 && !f.unidades?.length && !f.matriculas?.length && contarExtras(c.extras) === 0) {
      return semFiltro;
    }
    // o endereço guarda o texto e os filtros em "Não possui" (os outros critérios ficam no estado, que o acompanha pela chave)
    const novoTexto = campo.trim();
    const novoNao = (f.negados ?? []).join(',');
    mudar({ ...rascunho, aplicados: f, valendo: c, chave: chaveDe(novoTexto, novoNao) });
    void navigate({ search: { texto: novoTexto || undefined, nao: novoNao || undefined } });
    return null;
  };
  /** O x de uma etiqueta (ou "Limpar critérios"): tira o critério dos que valem e busca de novo; sem nada que buscar, o resultado some e a tela pede um critério. */
  const aplicarCriterios = (tirar: (c: Criterios) => Criterios, texto: string): string | null => {
    // a busca refeita é a que estava valendo, menos o critério (o texto é o da busca em vigor, não o que a pessoa está digitando); o que ela mexeu nas abas sem buscar fica
    const novo = tirar(valendo);
    const rascunho = tirar(criterios);
    const problema = buscar(texto, novo, MSG_ESCOLHA_UM_FILTRO, rascunho);
    if (problema) mudar({ ...rascunho, aplicados: {}, valendo: novo });
    return problema;
  };

  const vigentes: FiltrosDaBusca = aplicados ?? { ...(texto ? { texto } : {}) };
  const unidadeDoPecu = unidadeDoPeculio(eu);
  return (
    <Moldura
      titulo="Pecúlio Geral"
      subtitulo="Qualquer militar da corporação, pela matrícula, pelo nome ou pelos critérios."
      acaoPrincipal={
        // Importar e Exportar ficam sempre no mesmo lugar, ao lado do título (6.63). O Importar é o do Pecúlio, na unidade do Pecúlio, de quem cuida do pessoal
        <div className="flex flex-wrap gap-2">
          {podeCadastrarMilitar(eu) && <ImportarPlanilha cadastro="peculio" rotulo="o Pecúlio" unidadeId={unidadeDoPecu.id} destino={unidadeDoPecu.sigla} aoConcluir={reler} />}
          {nivel && <ExportarMilitares filtros={temBusca(vigentes) ? vigentes : null} />}
        </div>
      }
    >
      {/* key: voltar ou avançar no navegador põe os campos no que o texto do endereço diz */}
      <Formulario
        key={texto}
        texto={texto}
        nivel={nivel}
        criterios={criterios}
        valendo={valendo}
        aoMudar={(parte) => mudar(parte)}
        aoBuscar={(campo) => buscar(campo, criterios)}
        aoTirar={(chave) => aplicarCriterios((c) => semOCriterio(c, chave), texto)}
        aoLimpar={() => aplicarCriterios(() => CRITERIOS_VAZIOS, texto)}
      />
      <div className={cn('grid gap-4.5', nivel && 'lg:grid-cols-[minmax(0,1fr)_20.625rem] lg:items-start')}>
        <Resultado filtros={vigentes} nivel={nivel} endereco={{ texto, nao }} />
        {nivel && <PainelDeSelecionados />}
      </div>
    </Moldura>
  );
}

function Formulario({
  texto, nivel, criterios, valendo, aoMudar, aoBuscar, aoTirar, aoLimpar,
}: {
  texto: string;
  nivel: boolean;
  criterios: Criterios;
  valendo: Criterios;
  aoMudar: (parte: Partial<Criterios>) => void;
  aoBuscar: (campo: string) => string | null;
  aoTirar: (chave: string) => string | null;
  aoLimpar: () => string | null;
}) {
  const unidades = useQuery(consultaUnidadesDaBusca);
  const [campo, setCampo] = useState(texto);
  const [erro, setErro] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);
  const [aba, setAba] = useState<Aba>('arvore');
  const celular = useEhCelular();
  // as pílulas de "Pesquisar por" só cabem dentro da busca em tela larga; no celular e no tablet descem para uma linha própria (o campo de texto não pode ser espremido)
  const pilulasNoCampo = useEhTelaLarga() && !celular;
  const idDoPainel = useId();
  const caixa = useRef<HTMLInputElement>(null);
  const etiquetas = useEtiquetasDosCriterios(valendo, unidades.data ?? SEM_UNIDADES);
  // 6.315 (item 39): o número do botão conta só os critérios das abas do painel; o "Pesquisar por" fica na barra (as etiquetas dele continuam na lista "Em uso")
  const buscar = (e?: FormEvent) => {
    e?.preventDefault();
    const problema = aoBuscar(campo);
    setErro(problema);
    // buscou: o painel se fecha, para o resultado aparecer logo abaixo; o que ele montou fica resumido nas etiquetas
    if (!problema) setAberto(false);
  };
  const limparRascunho = () => {
    // "Pesquisar por" é da barra, e não do painel: o "Limpar" do painel não o mexe
    aoMudar({ ...CRITERIOS_VAZIOS, procurarEm: criterios.procurarEm });
    setErro(null);
  };
  const pesquisarPor = <PesquisarPor valor={criterios.procurarEm} aoMudar={(procurarEm) => aoMudar({ procurarEm })} noCampo={pilulasNoCampo} />;
  return (
    <div className="grid gap-3">
      {/* a busca grande (6.135): o texto e, dentro dela, "Pesquisar por" em pílulas; "Critérios de pesquisa" e "Buscar" ao lado. No celular as pílulas descem para uma linha própria */}
      <form onSubmit={buscar} role="search" className="grid grid-cols-[minmax(0,1fr)_auto] items-stretch gap-2.5 md:grid-cols-[minmax(0,1fr)_auto_auto]">
        {/* o campo todo leva o toque ao texto; as pílulas são botões e não o recebem */}
        <div
          onClick={(e) => { if (e.target === e.currentTarget) caixa.current?.focus(); }}
          className="flex min-h-14 min-w-0 items-center gap-2.5 rounded-superficie border-2 border-tinta bg-superficie py-1.5 pr-2 pl-4 focus-within:ring-4 focus-within:ring-tinta/12"
        >
          <Search aria-hidden className="size-5 shrink-0 text-apagado" />
          <input
            ref={caixa}
            id="consulta-texto"
            type="search"
            aria-label={rotuloDoCampo(criterios.procurarEm)}
            placeholder="Matrícula ou nome"
            value={campo}
            onChange={(e) => setCampo(e.target.value)}
            className="h-10 min-w-0 flex-1 bg-transparent text-nome font-medium outline-none placeholder:text-apagado"
            aria-invalid={erro ? true : undefined}
            aria-describedby={erro ? 'consulta-erro' : undefined}
            autoComplete="off"
          />
          {pilulasNoCampo && pesquisarPor}
        </div>
        <BotaoDosCriterios emUso={etiquetas.filter((e) => !e.chave.startsWith('procurar:')).length} aberto={aberto} aoAlternar={() => setAberto((a) => !a)} idDoPainel={idDoPainel} />
        <Button type="submit" className="h-auto min-h-11.5 rounded-superficie px-5.5 font-cond text-nome font-semibold max-md:col-span-full">Buscar</Button>
        {!pilulasNoCampo && <div className="col-span-full">{pesquisarPor}</div>}
      </form>
      {erro && <p id="consulta-erro" role="alert" className="text-sm text-alerta">{erro}</p>}
      <EtiquetasDosCriterios
        etiquetas={etiquetas}
        aoTirar={(chave) => setErro(aoTirar(chave))}
        aoLimpar={() => setErro(aoLimpar())}
      />
      <PainelDosCriterios
        id={idDoPainel}
        aberto={aberto}
        celular={celular}
        criterios={criterios}
        aoMudar={aoMudar}
        nivel={nivel}
        unidades={unidades.data ?? SEM_UNIDADES}
        aba={aba}
        aoMudarAba={setAba}
        aoBuscar={buscar}
        aoLimpar={limparRascunho}
        aoFechar={() => setAberto(false)}
        erro={erro}
      />
    </div>
  );
}

function Resultado({ filtros, nivel, endereco }: { filtros: FiltrosDaBusca; nivel: boolean; endereco: { texto: string; nao: string } }) {
  const tem = temBusca(filtros);
  const busca = useQuery({ ...consultaDaBuscaComFiltros(filtros), enabled: tem });
  if (!tem) return <p className="max-w-xl text-apagado">{DICA_DA_BUSCA}</p>;
  if (busca.isPending) return <p className="text-apagado">Buscando…</p>;
  if (busca.error) return <p role="alert" className="text-alerta">{mensagemDe(busca.error)}</p>;
  const { militares, haMais, naoEncontradas } = busca.data;
  const em = filtros.procurarEm ?? PROCURAR_EM_PADRAO;
  const palavras = palavrasDoCampo(filtros.texto ?? '');
  return (
    <div className="min-w-0">
      {naoEncontradas.length > 0 && <NaoEncontradas matriculas={naoEncontradas} />}
      {haMais && <p role="status" className="mb-3 rounded-md bg-pendencia-fundo px-3 py-2 text-sm text-pendencia">{nivel ? `Mais de ${militares.length} militares. Afine a busca.` : MSG_HA_MAIS}</p>}
      {militares.length === 0 ? (
        <p className="max-w-xl text-apagado">
          Nenhum militar encontrado. Confira o texto e os critérios em uso.
          {!em.nomeCompleto && (filtros.texto ?? '').length >= 3 && ' O nome completo está desligado nos critérios.'}
        </p>
      ) : (
        <>
          {/* a seleção é de quem tem nível de acesso: o militar comum vê só a lista e a contagem */}
          {nivel ? <SelecionarEstes key={JSON.stringify(filtros)} militares={militares} haMais={haMais} filtros={filtros} /> : !haMais && <Contagem n={militares.length} />}
          <ul aria-label="Militares encontrados" className="grid gap-1.5">
            {militares.map((m) => <FichaDoResultado key={m.id} m={m} selecionavel={nivel} texto={endereco.texto} nao={endereco.nao} palavras={palavras} em={em} />)}
          </ul>
        </>
      )}
    </div>
  );
}

/** "34 militares", à direita, acima da lista. */
function Contagem({ n }: { n: number }) {
  return (
    <p className="mb-2 flex justify-end font-cond text-corpo font-semibold">
      <span>
        {n} <small className="font-sans text-apoio font-normal text-apagado">{n === 1 ? 'militar' : 'militares'}</small>
      </span>
    </p>
  );
}

/**
 * "Selecionar estes {n}": as linhas da tela sobre as quais a pessoa tem nível de acesso. Com "mais de 500" a tela só mostra 500, e o botão vira "Selecionar todos" (6.54): busca a
 * lista inteira do filtro (até 5000) e seleciona quem a pessoa pode alterar; passando de 5000, a API pede para afinar a busca. Quantos ficam de fora vem da lista inteira,
 * e não dos 500 da tela (6.63).
 */
function SelecionarEstes({ militares, haMais, filtros }: { militares: LinhaDaBusca[]; haMais: boolean; filtros: FiltrosDaBusca }) {
  const { incluir } = useSelecao();
  const [buscando, setBuscando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // a lista inteira do filtro: a mesma que a exportação lê (o cache é um só); só quando a tela cortou em 500
  const inteira = useQuery({ queryKey: ['consulta', 'militares', 'todos', filtros], queryFn: () => buscarTodos(filtros), enabled: haMais, retry: false });
  const alteraveis = militares.filter((m) => m.podeAlterar);
  const fora = haMais ? (inteira.data ? inteira.data.militares.filter((m) => !m.podeAlterar).length : null) : militares.length - alteraveis.length;
  const selecionarTodos = async () => {
    setBuscando(true);
    setErro(null);
    try {
      const todos = (inteira.data ?? (await buscarTodos(filtros))).militares;
      incluir(todos.filter((m) => m.podeAlterar));
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setBuscando(false);
    }
  };
  if (alteraveis.length === 0 && !fora && !haMais) return null;
  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
      {haMais ? (
        <Button type="button" variant="secundario" size="sm" disabled={buscando} onClick={() => void selecionarTodos()}>{buscando ? 'Buscando…' : 'Selecionar todos'}</Button>
      ) : (
        alteraveis.length > 0 && <Button type="button" variant="secundario" size="sm" onClick={() => incluir(alteraveis)}>{`Selecionar estes ${alteraveis.length}`}</Button>
      )}
      {erro && <span role="alert" className="text-apoio text-alerta">{erro}</span>}
      {fora !== null && fora > 0 && <span className="text-apoio text-apagado">{fora === 1 ? '1 militar fica de fora: você não tem nível de acesso sobre ele.' : `${fora} militares ficam de fora: você não tem nível de acesso sobre eles.`}</span>}
      {!haMais && (
        <span className="ml-auto font-cond text-corpo font-semibold">
          {militares.length} <small className="font-sans text-apoio font-normal text-apagado">{militares.length === 1 ? 'militar' : 'militares'}</small>
        </span>
      )}
    </div>
  );
}

function NaoEncontradas({ matriculas }: { matriculas: string[] }) {
  return (
    <details className="mb-3 rounded-md bg-pendencia-fundo px-3 py-2 text-sm text-pendencia" open>
      <summary className="cursor-pointer">{matriculas.length === 1 ? '1 matrícula não encontrada' : `${matriculas.length} matrículas não encontradas`}</summary>
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">{matriculas.map((m) => <li key={m}>{m}</li>)}</ul>
    </details>
  );
}
