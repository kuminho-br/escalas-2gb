import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import type { GrupoDaGrade } from 'contratos';
import { Check, ChevronDown, ChevronLeft, ChevronRight, ListChecks, Maximize2, Minimize2, Network } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useEffect, useRef, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { ehMilitarComum } from '@/api/eu';
import { consultaBuscaNaGrade, consultaGrade } from '@/api/grade';
import { consultaUnidadesDaBusca } from '@/api/consulta';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { consultaOpcoesDaPermuta, consultaPermutas } from '@/api/permutas';
import { FaixaDaGrade } from '@/componentes/grade/FaixaDaGrade';
import type { EscolhaDaPermuta, EscolhaNaTabela, MotivosDaTroca } from '@/componentes/permutas/escolha-da-permuta';
import { BotaoPermutas, type MapaDePermutas } from '@/componentes/permutas/ModoPermutas';
import { PainelDaPermuta } from '@/componentes/permutas/PainelDaPermuta';
import { RegistrarPermuta } from '@/componentes/permutas/RegistrarPermuta';
import { BotaoDeAjuda } from '@/componentes/ajuda/BotaoDeAjuda';
import { FaixaDoLote } from '@/componentes/grade/lote/FaixaDoLote';
import { HistoricoDoLote } from '@/componentes/grade/lote/HistoricoDoLote';
import { MenuDeVagas } from '@/componentes/grade/lote/MenuDeVagas';
import { useLoteDaGrade } from '@/componentes/grade/lote/useLoteDaGrade';
import { papelNaUnidade } from '@/lib/papeis';
import { LegendaDaGrade } from '@/componentes/grade/LegendaDaGrade';
import { FichaNaGrade } from '@/componentes/grade/FichaNaGrade';
import { PainelDoDia } from '@/componentes/grade/PainelDoDia';
import { ResumoDoDia } from '@/componentes/grade/ResumoDoDia';
import { TabelaDaGrade, maximosDaGrade, nomeDoGrupo } from '@/componentes/grade/TabelaDaGrade';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { afastadoNoMesTodo } from '@/lib/afastamento-na-grade';
import { buscaDaGrade, combinaComAsBuscas, type BuscaDaGrade } from '@/lib/busca-da-grade';
import { useEhCelular } from '@/lib/useEhCelular';
import { somarMeses } from 'contratos';
import { mesAtual, mesCurto } from '@/lib/meses';
import { lembrarMes, mesLembrado } from '@/lib/mes-de-trabalho';
import { gruposAbertos, nomeDoFiltro, type FiltroDaLegenda } from '@/lib/resumo-do-dia';
import { guardarUnidadesDeBaixo, lerUnidadesDeBaixo, type UnidadesDeBaixo } from '@/lib/unidades-de-baixo';
import { normalizarBusca } from '@/lib/texto';
import { useAtrasado } from '@/lib/useAtrasado';
import { cn } from '@/lib/utils';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';

export const Route = createFileRoute('/_app/grade')({
  // `permuta` (6.102.4): o endereço de uma missão abre o modo Permutas no painel dela. Fica fora de `buscaDaGrade`, para /?permuta= não cair no redirecionamento da tela inicial
  validateSearch: (s: Record<string, unknown>): BuscaDaGrade & { permuta?: string } => ({ ...buscaDaGrade(s), permuta: typeof s.permuta === 'string' && s.permuta ? s.permuta : undefined }),
  component: GradeGeral,
});

/** A Grade geral: todo o efetivo da seção no mês, em equipes. Clicar numa célula (militar e dia) escolhe o dia dele. */
function GradeGeral() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  // o mês lembrado é lido uma vez, ao abrir a tela: outra aba que grave outro mês não muda o mês desta no meio do trabalho
  const [lembradoAoAbrir] = useState(mesLembrado);
  const mes = busca.mes ?? lembradoAoAbrir ?? mesAtual();
  /** Trocar de mês (o campo ou as setas da tela cheia): a Grade passa a abrir nele (6.89). */
  const trocarMes = (m: string) => {
    lembrarMes(m);
    void navigate({ search: (s) => ({ ...s, mes: m, militar: undefined, dia: undefined }) });
  };
  // o militar comum não vê a grade (é dos auxiliares administrativos e gestores): sem consulta e sem alerta. Quem a vê só para consulta (as camadas de visão) a abre
  const comum = ehMilitarComum(eu) && !eu.soConsulta;
  // 6.111: "Unidades subordinadas" (o nome, 6.121), lembrado por unidade; o botão só aparece onde há unidade abaixo
  const [escolhaDeBaixo, setEscolhaDeBaixo] = useState(() => ({ unidade: eu.unidade.id, valor: lerUnidadesDeBaixo(eu.unidade.id) }));
  const deBaixo = escolhaDeBaixo.unidade === eu.unidade.id ? escolhaDeBaixo.valor : lerUnidadesDeBaixo(eu.unidade.id);
  const dados = useQuery({
    ...consultaGrade(eu.unidade.id, mes, deBaixo.ligado ? deBaixo.agrupar : null),
    enabled: !comum,
    // ligar o botão ou trocar o agrupamento não apaga a Grade enquanto a nova chega; trocar de unidade ou de mês, sim
    placeholderData: (antes, pedido) => (pedido?.queryKey[1] === eu.unidade.id && pedido.queryKey[2] === mes ? antes : undefined),
  });
  const arvore = useQuery({ ...consultaUnidadesDaBusca, enabled: !comum });
  const temUnidadesAbaixo = Array.isArray(arvore.data) && arvore.data.some((u) => u.maeId === eu.unidade.id);
  function mudarDeBaixo(valor: UnidadesDeBaixo) {
    guardarUnidadesDeBaixo(eu.unidade.id, valor);
    setEscolhaDeBaixo({ unidade: eu.unidade.id, valor });
    // a linha escolhida pode sair da Grade
    void navigate({ search: (s) => ({ ...s, militar: undefined, dia: undefined, linha: undefined }) });
  }
  const celular = useEhCelular();
  const grade = dados.data;
  // 6.85: o modo Permutas. Quem escala vê o botão; quem autoriza (gestão) vê também os botões do gestor no painel
  const papel = papelNaUnidade(eu);
  const podePermutar = papel !== null && !eu.soConsulta && !comum;
  const ehGestor = papel === 'gestor' || papel === 'administrador';
  const [modoPermutas, setModoPermutas] = useState(false);
  const [permutaAberta, setPermutaAberta] = useState<string | null>(null);
  // 6.85.1: registrar a permuta escolhendo na Grade. A faixa pede o serviço que sai e depois o do colega; a janela abre com os dois (ou, no celular, logo depois do 1º, pela procura pelo nome)
  const queryClient = useQueryClient();
  const [escolha, setEscolha] = useState<EscolhaDaPermuta | null>(null);
  const [motivos, setMotivos] = useState<MotivosDaTroca | null>(null);
  const [avisoDaFaixa, setAvisoDaFaixa] = useState<string | null>(null);
  const [janela, setJanela] = useState<{ sai: string; colega: string | null } | null>(null);
  // 6.89: o dia marcado no cabeçalho (um por vez; trocar de mês tira a marca). 6.110: com o dia marcado, o resumo dele fica aberto
  // o endereço com o dia e sem militar (o "Ver na Grade" do Painel do mês, 6.139) abre com o dia marcado
  const [diaMarcado, setDiaMarcado] = useState<string | null>(() => (busca.dia && !busca.militar ? busca.dia : null));
  // 6.110: o item da legenda que filtra a Grade (um por vez; trocar de mês tira o filtro)
  const [filtro, setFiltro] = useState<FiltroDaLegenda | null>(null);
  // a resposta das opções só vale se a escolha continua a mesma: cada clique, cancelamento e troca de mês muda o número, e a resposta atrasada é descartada
  const pedidoDasOpcoes = useRef(0);
  const encerrarEscolha = () => {
    pedidoDasOpcoes.current++;
    // o foco volta ao botão que ligou a escolha: as células trocam de elemento ao sair dela
    setTimeout(() => (document.querySelector<HTMLElement>('[data-registrar-permuta]') ?? document.querySelector<HTMLElement>('[data-botao-permutas]'))?.focus(), 0);
    setEscolha(null);
    setMotivos(null);
    setAvisoDaFaixa(null);
    setJanela(null);
  };
  const voltarAoPrimeiroPasso = () => {
    pedidoDasOpcoes.current++;
    setEscolha({ etapa: 'sai' });
    setMotivos(null);
    setAvisoDaFaixa(null);
    setJanela(null);
  };
  /** O 1º clique: pede as opções do serviço que sai; se ele não pode entrar em permuta (Expediente, acúmulo, já numa permuta), a frase fica na faixa e a escolha continua no 1º passo. */
  const escolherSai = async (alocacaoId: string, militarId: string) => {
    setAvisoDaFaixa(null);
    const meu = ++pedidoDasOpcoes.current;
    try {
      const lista = await queryClient.fetchQuery(consultaOpcoesDaPermuta(alocacaoId));
      if (meu !== pedidoDasOpcoes.current) return;
      setMotivos(new Map(lista.map((o) => [o.alocacaoId, o.motivo])));
      setEscolha({ etapa: 'colega', sai: { alocacaoId, militarId } });
      // no celular a janela abre direto, pela procura pelo nome: acertar o quadradinho de um serviço numa grade que rola é difícil
      if (celular) setJanela({ sai: alocacaoId, colega: null });
    } catch (e) {
      if (meu === pedidoDasOpcoes.current) setAvisoDaFaixa(mensagemDe(e));
    }
  };
  /** Esc e "Cancelar": do 2º passo volta ao 1º; do 1º desliga a faixa. Nada fica gravado. */
  const cancelarEscolha = () => (escolha?.etapa === 'colega' ? voltarAoPrimeiroPasso() : encerrarEscolha());
  const permutas = useQuery({ ...consultaPermutas(eu.unidade.id, mes), enabled: podePermutar });
  // 6.111: as unidades das linhas, a da Grade primeiro: as de baixo trazem as escalas (no lote) e as permutas delas
  const unidades = [...new Map([[eu.unidade.id, eu.unidade.sigla], ...(grade?.grupos.flatMap((g) => g.linhas.map((l) => [l.unidadeId, l.unidadeSigla] as const)) ?? [])]).entries()].map(([id, sigla]) => ({ id, sigla }));
  // as de baixo só no modo Permutas (com dez seções, seriam dez pedidos a cada carga); a que aparece em duas listas entra uma vez
  const permutasDeBaixo = useQueries({ queries: unidades.slice(1).map((u) => ({ ...consultaPermutas(u.id, mes), enabled: podePermutar && modoPermutas })) });
  const todasAsPermutas = [...new Map([...(permutas.data ?? []), ...(modoPermutas ? permutasDeBaixo.flatMap((r) => r.data ?? []) : [])].map((p) => [p.id, p])).values()];
  const vigentes = todasAsPermutas.filter((p) => p.situacao === 'autorizada' || p.situacao === 'aguardando_aprovacao' || p.situacao === 'aguardando_aceite');
  const mapaDePermutas: MapaDePermutas = new Map(vigentes.flatMap((p) => p.itens.filter((i) => i.alocacaoId).map((i) => [i.alocacaoId!, { id: p.id, numero: p.numero, pendente: p.situacao !== 'autorizada' }] as const)));
  // o contador do botão é o da unidade da Grade, com o modo ligado ou não
  const pendentes = (permutas.data ?? []).filter((p) => p.situacao === 'aguardando_aprovacao').length;
  const permutaDoPainel = todasAsPermutas.find((p) => p.id === permutaAberta) ?? null;
  // 6.84: o lote. Ligar um desliga o outro: o lote fecha o modo Permutas (e o painel do dia) e o modo Permutas fecha o lote
  const lote = useLoteDaGrade({
    unidadeId: eu.unidade.id,
    unidades,
    mes,
    aoLigar: () => {
      setModoPermutas(false);
      setPermutaAberta(null);
      encerrarEscolha();
      void navigate({ search: (s) => ({ ...s, militar: undefined, dia: undefined }) });
    },
  });
  // a permuta pedida pelo endereço (a missão "Aprovar a permuta"): liga o modo e abre o painel dela, uma vez; a que não é do mês é ignorada. Aplicado, o parâmetro sai do endereço
  const permutaPedida = busca.permuta;
  useEffect(() => {
    if (!permutaPedida || (podePermutar && !permutas.data)) return;
    if (podePermutar && permutas.data!.some((p) => p.id === permutaPedida)) {
      lote.concluir();
      setModoPermutas(true);
      setPermutaAberta(permutaPedida);
    }
    void navigate({ search: (s) => ({ ...s, permuta: undefined, militar: undefined, dia: undefined }), replace: true });
    // `lote` muda a cada desenho: o efeito responde ao endereço e à chegada das permutas
  }, [permutaPedida, permutas.data, podePermutar, navigate]);
  const alternarModo = () => {
    if (!modoPermutas) lote.concluir();
    setModoPermutas((v) => !v);
    setPermutaAberta(null);
    encerrarEscolha();
    // o modo e o painel do dia não convivem: ligar o modo fecha o painel do dia
    if (!modoPermutas) void navigate({ search: (s) => ({ ...s, militar: undefined, dia: undefined }) });
  };
  // trocar de mês desliga a escolha: os serviços escolhidos são do mês anterior (só ao trocar: ao abrir, o dia que veio no endereço fica)
  const mesVisto = useRef(mes);
  useEffect(() => {
    if (mesVisto.current === mes) return;
    mesVisto.current = mes;
    setDiaMarcado(null);
    setFiltro(null);
    pedidoDasOpcoes.current++;
    setEscolha(null);
    setMotivos(null);
    setAvisoDaFaixa(null);
    setJanela(null);
  }, [mes]);
  // as equipes que não existem neste mês (não têm ninguém nele) são descartadas; sem nenhuma válida vale "Todas": nunca deixa a grade em branco
  const equipes = grade ? (busca.equipes ?? []).filter((c) => grade.grupos.some((g) => g.chave === c)) : [];
  const [texto, setTexto] = useState(busca.busca ?? '');
  // 6.97: a segunda caixa, "Buscar outro militar": quem combina com a primeira OU com a segunda (a vazia não conta)
  const [texto2, setTexto2] = useState(busca.busca2 ?? '');
  const procura = normalizarBusca(texto) || normalizarBusca(texto2);
  const porEquipe = grade ? (equipes.length ? grade.grupos.filter((g) => equipes.includes(g.chave)) : grade.grupos) : [];
  // 6.95 (item 123.2): quem não está no mês, pelo texto de cada caixa, 300 ms depois da última tecla (a API pede pelo menos 3 letras ou 4 dígitos)
  const buscado = useAtrasado(texto.trim(), 300);
  const buscado2 = useAtrasado(texto2.trim(), 300);
  const aBuscar = [...new Set([buscado, buscado2].filter((t) => t.length >= 3))];
  const resultados = useQueries({ queries: aBuscar.map((t) => ({ ...consultaBuscaNaGrade(eu.unidade.id, mes, t), enabled: !!grade })) });
  const naGrade = new Set(grade?.grupos.flatMap((g) => g.linhas.map((l) => l.militarId)));
  const achados = [...new Map(resultados.flatMap((r) => r.data ?? []).filter((l) => !naGrade.has(l.militarId)).map((l) => [l.militarId, l])).values()];
  const procurando = procura !== '' && (buscado !== texto.trim() || buscado2 !== texto2.trim() || resultados.some((r) => r.isFetching));
  const erroDaBusca = procura ? resultados.find((r) => r.error)?.error : undefined;
  // a busca olha o nome de guerra e a matrícula, sem acento e sem maiúscula; o grupo que fica sem ninguém some. Os achados fora do mês vão no fim, fora do filtro de equipes e dos máximos
  const grupos = procura
    ? [
        ...porEquipe
          .map((g) => ({ ...g, linhas: g.linhas.filter((l) => combinaComAsBuscas(l, [texto, texto2])) }))
          .filter((g) => g.linhas.length > 0),
        ...(achados.length ? [{ chave: 'busca', nome: 'Achados pela busca', linhas: achados }] : []),
      ]
    : porEquipe;
  // o filtro dos afastados (6.70): tira só quem está afastado em todos os dias do mês mostrado; o grupo que fica sem ninguém some, e a contagem da faixa acompanha
  const esconderAfastados = busca.esconderAfastados === true;
  const semOsAfastados = esconderAfastados && grade
    ? grupos
        .map((g) => ({ ...g, linhas: g.linhas.filter((l) => !afastadoNoMesTodo(l.afastamentos, grade.dias.map((x) => x.data))) }))
        .filter((g) => g.linhas.length > 0)
    : grupos;
  // as equipes recolhidas valem enquanto a pessoa está na tela (inclusive ao trocar de mês); com busca, tudo o que achou aparece aberto
  const [recolhidas, setRecolhidas] = useState<Set<string>>(() => new Set());
  const alternarRecolhida = (chave: string) =>
    setRecolhidas((antes) => {
      const novo = new Set(antes);
      if (!novo.delete(chave)) novo.add(chave);
      return novo;
    });
  // com busca, tudo o que achou aparece aberto
  const recolhidasNaTela = procura ? new Set<string>() : recolhidas;
  const escolhida = busca.militar && busca.dia ? { militarId: busca.militar, dia: busca.dia, linha: busca.linha ?? eu.unidade.id } : null;
  // a linha do externo de uma unidade de baixo mostra os serviços da Grade como os de outra unidade (6.121): o painel dela é o da própria unidade; a Grade o escala pela linha dele daqui
  const externoDeBaixo = !!escolhida && escolhida.linha !== eu.unidade.id && !!grade?.grupos.some((g) => g.linhas.some((l) => l.militarId === escolhida.militarId && l.unidadeId === escolhida.linha && l.externo));
  // a tela cheia (6.70): a casca tira o menu e o cabeçalho; aqui saem o título e os filtros e fica a barra fina
  const cheia = busca.cheia === true;
  const alternarCheia = () => void navigate({ search: (s) => ({ ...s, cheia: cheia ? undefined : true }) });
  const escolhaLigada = useRef(escolha);
  escolhaLigada.current = escolha;
  const militarNoEndereco = busca.militar;
  const diaNoEndereco = busca.dia;
  useEffect(() => {
    if (militarNoEndereco && diaNoEndereco && escolhaLigada.current !== null) encerrarEscolha();
    // só a mudança do endereço conta: ligar a escolha pelo painel do dia (Permutar) fecha o painel depois
  }, [militarNoEndereco, diaNoEndereco]);
  /** "Registrar permuta": liga a faixa no 1º passo, e o painel do dia e o painel da permuta saem. */
  const ligarEscolha = () => {
    void navigate({ search: (s) => ({ ...s, militar: undefined, dia: undefined }) });
    setPermutaAberta(null);
    voltarAoPrimeiroPasso();
  };
  const escolhaNaTabela: EscolhaNaTabela | undefined = escolha
    ? {
        sai: escolha.etapa === 'colega' ? escolha.sai.alocacaoId : null,
        motivos: escolha.etapa === 'colega' ? motivos : null,
        aoTravado: (motivo) => setAvisoDaFaixa(motivo),
        aoClicar: (bloco, linha) => {
          if (escolha.etapa === 'sai') return void escolherSai(bloco.alocacaoId, linha.militarId);
          // clicar de novo no que saiu desfaz a escolha; num serviço aceso, abre a janela com os dois
          if (bloco.alocacaoId === escolha.sai.alocacaoId) return voltarAoPrimeiroPasso();
          setJanela({ sai: escolha.sai.alocacaoId, colega: bloco.alocacaoId });
        },
      }
    : undefined;
  const painelAberto = escolhida !== null || (modoPermutas && permutaAberta !== null);
  // Esc recolhe a tela cheia; com o painel do dia aberto (ou uma janela por cima) o Esc é dele
  useEffect(() => {
    if (!cheia) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || painelAberto || escolha !== null || document.querySelector('[role="dialog"]:not([data-ajuda])')) return;
      void navigate({ search: (s) => ({ ...s, cheia: undefined }) });
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [cheia, painelAberto, escolha, navigate]);
  /** Liga ou desliga uma equipe; sem nenhuma ligada, ou com todas, a seleção some ("Todas"). */
  function alternar(chave: string | undefined) {
    if (!grade) return;
    const ligadas = new Set(equipes);
    if (chave !== undefined) (ligadas.has(chave) ? ligadas.delete(chave) : ligadas.add(chave));
    const nova = chave === undefined ? [] : grade.grupos.filter((g) => ligadas.has(g.chave)).map((g) => g.chave);
    void navigate({ search: (s) => ({ ...s, equipes: nova.length === 0 || nova.length === grade.grupos.length ? undefined : nova }) });
  }
  function buscar(valor: string) {
    setTexto(valor);
    void navigate({ search: (s) => ({ ...s, busca: valor.trim() ? valor : undefined }), replace: true });
  }
  function buscarOutro(valor: string) {
    setTexto2(valor);
    void navigate({ search: (s) => ({ ...s, busca2: valor.trim() ? valor : undefined }), replace: true });
  }
  // ao escolher uma célula, a grade rola só o necessário para ela continuar à vista ao lado do painel
  const militarEscolhido = escolhida?.militarId;
  const diaEscolhido = escolhida?.dia;
  const linhaEscolhida = escolhida?.linha;
  const gradeCarregada = !!grade;
  useEffect(() => {
    if (!militarEscolhido || !diaEscolhido || !linhaEscolhida || !gradeCarregada) return;
    const celula = celulaDaLinha(militarEscolhido, linhaEscolhida, diaEscolhido);
    // no celular o painel é uma folha que cobre quase dois terços da tela (6.70): a tabela sobe para o alto da tela e a linha escolhida rola para logo abaixo do cabeçalho dos dias
    const caixa = celula?.closest<HTMLElement>('[data-rolagem]');
    const linha = celula?.closest('tr');
    if (celular && caixa && linha) {
      document.querySelector<HTMLElement>('[data-grade]')?.scrollIntoView?.({ block: 'start' });
      const cabecalho = caixa.querySelector('thead')?.getBoundingClientRect().height ?? 0;
      caixa.scrollTo?.({ top: caixa.scrollTop + linha.getBoundingClientRect().top - caixa.getBoundingClientRect().top - cabecalho });
    }
    celula?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
  }, [militarEscolhido, diaEscolhido, linhaEscolhida, gradeCarregada, celular]);

  return (
    <Moldura
      titulo="Grade geral"
      ajuda="grade"
      tituloOculto={cheia}
      acaoPrincipal={!cheia && grade ? <Button type="button" variant="secundario" onClick={alternarCheia}><Maximize2 aria-hidden />Expandir grade</Button> : undefined}
    >
      {cheia && (
        <section aria-label="Barra da tela cheia" className="flex min-w-0 items-center gap-3">
          <span className="flex shrink-0 items-center overflow-hidden rounded-controle border border-encaixe bg-superficie">
            <Button type="button" variant="discreto" size="icon" className="rounded-none max-md:size-9" aria-label="Mês anterior" onClick={() => trocarMes(somarMeses(mes, -1))}>
              <ChevronLeft aria-hidden />
            </Button>
            <span className="min-w-24 px-2 text-center font-cond text-nome font-semibold max-md:min-w-0 max-md:px-0.5">{mesCurto(mes)}</span>
            <Button type="button" variant="discreto" size="icon" className="rounded-none max-md:size-9" aria-label="Próximo mês" onClick={() => trocarMes(somarMeses(mes, 1))}>
              <ChevronRight aria-hidden />
            </Button>
          </span>
          <span className="min-w-0 flex-1 truncate text-apoio font-medium text-apagado">
            {grade && equipes.length ? grade.grupos.filter((g) => equipes.includes(g.chave)).map(nomeDoGrupo).join(', ') : porUnidades(grade?.grupos) ? 'Todas as unidades' : 'Todas as equipes'}
            {[texto, texto2].map((t) => t.trim()).filter(Boolean).map((t) => `, "${t}"`).join('')}
          </span>
          <Button type="button" variant="secundario" className="shrink-0 max-md:px-2.5" onClick={alternarCheia}><Minimize2 aria-hidden />Recolher grade</Button>
        </section>
      )}
      {!cheia && <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="gg-mes">Mês</Label>
          <CampoDeMes id="gg-mes" valor={mes} aoMudar={trocarMes} />
        </div>
        {grade && (
          <div className="grid gap-1.5">
            <Label htmlFor="gg-busca">Buscar militar</Label>
            <Input id="gg-busca" type="search" value={texto} onChange={(e) => buscar(e.target.value)} placeholder="Nome ou matrícula" className="w-56" />
          </div>
        )}
        {grade && (
          <div className="grid gap-1.5">
            <Label htmlFor="gg-busca2">Buscar outro militar</Label>
            <Input id="gg-busca2" type="search" value={texto2} onChange={(e) => buscarOutro(e.target.value)} placeholder="Nome ou matrícula" className="w-56" />
          </div>
        )}
        {grade && podePermutar && (
          <div className="ml-auto flex flex-wrap items-center gap-2 self-end">
            <Button type="button" variant="secundario" data-botao-lote aria-pressed={lote.ligado} onClick={() => (lote.ligado ? lote.concluir() : lote.ligar())} className="aria-pressed:border-tinta aria-pressed:bg-tinta aria-pressed:text-white aria-pressed:hover:bg-tinta">
              <ListChecks aria-hidden />
              Em lote
            </Button>
            <BotaoPermutas pendentes={pendentes} ligado={modoPermutas} aoAlternar={alternarModo} />
            {modoPermutas && <Button type="button" data-registrar-permuta onClick={ligarEscolha}>Registrar permuta</Button>}
            {/* a ajuda das permutas só existe com o modo ligado (e, abaixo, na faixa de registrar, quando ela veio do painel do dia sem o modo) */}
            {modoPermutas && <BotaoDeAjuda chave="permutas" />}
          </div>
        )}
        {grade && temUnidadesAbaixo && <BotaoDeBaixo valor={deBaixo} aoMudar={mudarDeBaixo} />}
        {grade && grade.grupos.length > 1 && <FiltroDeEquipes grupos={grade.grupos} ligadas={equipes} aoAlternar={alternar} />}
        {grade && grade.grupos.some((g) => g.linhas.some((l) => l.afastamentos.length > 0)) && (
          <label className="flex h-(--altura-controle) cursor-pointer items-center gap-2 text-corpo">
            <Checkbox checked={esconderAfastados} onChange={(e) => void navigate({ search: (s) => ({ ...s, esconderAfastados: e.target.checked ? true : undefined }) })} />
            Esconder quem está afastado o mês todo
          </label>
        )}
      </div>}

      {comum && <p className="text-apagado">A grade geral é dos auxiliares administrativos e gestores.</p>}
      {!comum && dados.isPending && <Espera />}
      {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}
      {erroDaBusca && <p role="alert" className="text-alerta">{mensagemDe(erroDaBusca)}</p>}
      {grade && grade.grupos.length === 0 && grupos.length === 0 && <p className="text-apagado">Ninguém para mostrar neste mês.</p>}
      {grade && grade.grupos.length > 0 && grupos.length === 0 && !procurando && <p className="text-apagado">Ninguém com esse nome nas equipes escolhidas.</p>}
      {grade && grupos.length > 0 && semOsAfastados.length === 0 && <p className="text-apagado">Ninguém para mostrar: todos estão afastados o mês todo.</p>}
      {grade && semOsAfastados.length > 0 && (
        <div className={cn('grid items-start gap-4', (lote.historico || (modoPermutas ? permutaDoPainel : escolhida)) && 'lg:grid-cols-[minmax(0,1fr)_380px]')}>
          {/* no celular o painel do dia (e o da permuta, 6.109) cobre a tela: a grade atrás fica inerte (nem o leitor de tela nem o teclado chegam nela) */}
          <div data-grade inert={celular && (modoPermutas ? !!permutaDoPainel : !!escolhida)} className="min-w-0 overflow-hidden rounded-xl border border-linha bg-superficie">
            {/* a legenda fica numa linha acima da tabela, onde se olha (6.70) */}
            <LegendaDaGrade grupos={semOsAfastados} filtro={filtro} aoFiltrar={setFiltro} />
            {podePermutar && lote.ligado && <FaixaDoLote campos={lote.campos} aoMudar={lote.mudar} aoAlternarHistorico={lote.alternarHistorico} aoConcluir={lote.concluir} />}
            {podePermutar && escolha && <FaixaDaGrade texto={escolha.etapa === 'sai' ? 'Clique no serviço que sai.' : 'Agora o serviço do colega.'} aviso={avisoDaFaixa} aoCancelar={cancelarEscolha} acoes={modoPermutas ? undefined : <BotaoDeAjuda chave="permutas" />} />}
            <TabelaDaGrade
              grade={grade}
              grupos={semOsAfastados}
              maximos={maximosDaGrade(grade.grupos)}
              escolhida={modoPermutas || escolha || lote.ligado ? null : escolhida}
              permutas={modoPermutas && !escolha ? { mapa: mapaDePermutas, aberta: permutaAberta, aoAbrir: setPermutaAberta } : undefined}
              escolha={escolhaNaTabela}
              lote={lote.tabela}
              diaMarcado={diaMarcado}
              aoMarcarDia={(data) => setDiaMarcado((atual) => (atual === data ? null : data))}
              filtro={filtro}
              aoEscolher={(militar, dia, unidade) => void navigate({ search: (s) => ({ ...s, militar, dia, linha: unidade === eu.unidade.id ? undefined : unidade }) })}
              aoAbrirFicha={eu.soConsulta ? undefined : (militar) => void navigate({ search: (s) => ({ ...s, ficha: militar }) })}
              recolhidas={recolhidasNaTela}
              aoAlternar={alternarRecolhida}
              cheia={cheia}
            />
          </div>
          {diaMarcado && grade.dias.some((d) => d.data === diaMarcado) && (
            <ResumoDoDia
              data={diaMarcado}
              dias={grade.dias.map((d) => d.data)}
              grupos={gruposAbertos(semOsAfastados, recolhidasNaTela)}
              filtro={filtro}
              filtradoPor={filtro ? nomeDoFiltro(filtro) : undefined}
              aoMudarDia={setDiaMarcado}
              aoFechar={() => setDiaMarcado(null)}
            />
          )}
          {lote.historico && <HistoricoDoLote {...lote.historico} />}
          {modoPermutas && permutaDoPainel && <PainelDaPermuta key={permutaDoPainel.id} permuta={permutaDoPainel} gestor={ehGestor} aoFechar={() => setPermutaAberta(null)} />}
          {!modoPermutas && !lote.ligado && escolhida && (
            <PainelDoDia
              key={`${escolhida.linha}|${escolhida.militarId}|${escolhida.dia}`}
              unidadeId={escolhida.linha}
              daGrade={escolhida.linha === eu.unidade.id || externoDeBaixo ? undefined : eu.unidade.id}
              aoPermutar={podePermutar ? (s) => { ligarEscolha(); void escolherSai(s.alocacaoId, escolhida.militarId); } : undefined}
              militarId={escolhida.militarId}
              data={escolhida.dia}
              aoFechar={() => {
                void navigate({ search: (s) => ({ ...s, militar: undefined, dia: undefined }) });
                // o foco volta à célula que abriu o painel
                setTimeout(() => celulaDaLinha(escolhida.militarId, escolhida.linha, escolhida.dia)?.focus(), 0);
              }}
            />
          )}
        </div>
      )}
      {lote.menu && <MenuDeVagas {...lote.menu} />}
      {janela && grade && (
        <RegistrarPermuta
          mes={mes}
          linhas={grade.grupos.flatMap((g) => g.linhas)}
          gestor={ehGestor}
          sai={janela.sai}
          colega={janela.colega}
          motivos={motivos}
          aoTrocar={(lado) => {
            if (lado === 'sai') return voltarAoPrimeiroPasso();
            // "Trocar" o colega: no celular a janela fica e volta à procura; no computador a faixa volta a pedir o serviço do colega
            if (celular) setJanela({ ...janela, colega: null });
            else setJanela(null);
          }}
          aoEscolherColega={(id) => setJanela({ ...janela, colega: id })}
          aoFechar={() => setJanela(null)}
          aoRegistrada={encerrarEscolha}
        />
      )}
      {busca.ficha && !eu.soConsulta && <FichaNaGrade militarId={busca.ficha} eu={eu} aoFechar={() => void navigate({ search: (s) => ({ ...s, ficha: undefined }) })} />}
    </Moldura>
  );
}

/** A célula do dia na linha do militar na unidade (o mesmo militar pode ter mais de uma linha, 6.121); sem linha nessa unidade (um endereço antigo), a primeira dele. */
const celulaDaLinha = (militarId: string, unidadeId: string, dia: string) =>
  document.querySelector<HTMLElement>(`tr[data-militar="${militarId}"][data-unidade="${unidadeId}"] [data-data="${dia}"]`) ?? document.querySelector<HTMLElement>(`tr[data-militar="${militarId}"] [data-data="${dia}"]`);

/** A Grade está agrupada por unidade (6.111)? O filtro se chama "Unidade". */
const porUnidades = (grupos: GrupoDaGrade[] | undefined) => !!grupos?.some((g) => g.chave.startsWith('unidade:'));

/** "Unidades subordinadas" (6.111; o nome, 6.121): liga e desliga; ligado, "Por unidade" ou "Por equipe". */
function BotaoDeBaixo({ valor, aoMudar }: { valor: UnidadesDeBaixo; aoMudar: (v: UnidadesDeBaixo) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 self-end max-md:w-full">
      <Button type="button" variant="secundario" aria-pressed={valor.ligado} onClick={() => aoMudar({ ...valor, ligado: !valor.ligado })} className="max-md:h-11 aria-pressed:border-tinta aria-pressed:bg-tinta aria-pressed:text-white aria-pressed:hover:bg-tinta">
        <Network aria-hidden />
        Unidades subordinadas
      </Button>
      {valor.ligado && (
        <span role="group" aria-label="Agrupar" className="inline-flex overflow-hidden rounded-controle border border-encaixe">
          {(['unidade', 'equipe'] as const).map((a) => (
            <button key={a} type="button" aria-pressed={valor.agrupar === a} onClick={() => aoMudar({ ...valor, agrupar: a })} className="h-(--altura-controle) bg-superficie px-3 font-cond text-corpo font-semibold transition-colors hover:bg-passa aria-pressed:bg-tinta aria-pressed:text-white max-md:h-11">
              {a === 'unidade' ? 'Por unidade' : 'Por equipe'}
            </button>
          ))}
        </span>
      )}
    </div>
  );
}

/**
 * O grupo de filtro das equipes (6.46; Manual, "Grupo de filtro"): o rótulo em cima e os segmentos numa caixa só (quando não cabem numa linha, quebram dentro dela, 6.95). Mais de um pode ficar marcado; o
 * marcado tem fundo `tinta`, texto branco e um visto antes do nome, e não muda de largura (o lugar do visto é guardado, e no não marcado o mesmo espaço vale dos dois lados, para o nome
 * ficar no centro). "Todas" é o primeiro segmento, marcado quando nenhum outro está. Abaixo de 768 px (o corte do resto do site), três por linha, com 44 px, e a última linha estica até o fim.
 */
function FiltroDeEquipes({ grupos, ligadas, aoAlternar }: { grupos: GrupoDaGrade[]; ligadas: string[]; aoAlternar: (chave: string | undefined) => void }) {
  const rotulo = porUnidades(grupos) ? 'Unidade' : 'Equipe';
  // com sete ou mais equipes (6.70; prepara as equipes do cadastro, 6.64) os botões não cabem lado a lado: um botão "Equipes" abre a lista de marcação
  if (grupos.length > 6) return <ListaDeEquipes rotulo={rotulo} grupos={grupos} ligadas={ligadas} aoAlternar={aoAlternar} />;
  const segmentos: { chave: string | undefined; nome: string }[] = [{ chave: undefined, nome: 'Todas' }, ...grupos.map((g) => ({ chave: g.chave, nome: nomeDoGrupo(g) }))];
  // no celular (três por linha, numa grade de seis colunas): o que sobra na última linha estica até o fim
  const sobra = segmentos.length % 3;
  const estica = (i: number) => (sobra === 1 && i === segmentos.length - 1 ? 'max-md:col-span-6' : sobra === 2 && i >= segmentos.length - 2 ? 'max-md:col-span-3' : '');
  return (
    <div className="grid max-w-full min-w-0 gap-1.5 max-md:w-full">
      <span id="gg-equipe" className="text-corpo font-medium">{rotulo}</span>
      <div role="group" aria-labelledby="gg-equipe" className="grid grid-cols-6 gap-px overflow-hidden rounded-controle border border-encaixe bg-linha md:flex md:flex-wrap">
        {segmentos.map((s, i) => {
          const ligado = s.chave === undefined ? ligadas.length === 0 : ligadas.includes(s.chave);
          return (
            <button
              key={s.chave ?? 'todas'}
              type="button"
              aria-pressed={ligado}
              onClick={() => aoAlternar(s.chave)}
              className={cn(
                'col-span-2 inline-flex h-11 items-center justify-center gap-1.5 bg-superficie px-3 font-cond text-corpo font-semibold whitespace-nowrap uppercase transition-colors hover:bg-passa focus-visible:-outline-offset-2 aria-pressed:bg-tinta aria-pressed:text-white aria-pressed:focus-visible:outline-white md:h-(--altura-controle) md:grow',
                estica(i),
              )}
            >
              <Check aria-hidden className={cn('size-3.5 shrink-0', !ligado && 'invisible')} strokeWidth={2.5} />
              {s.nome}
              {/* no segmento não marcado o espaço do visto vale dos dois lados: o nome fica no centro */}
              {!ligado && <span aria-hidden data-espaco-do-visto className="size-3.5 shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A lista de marcação das equipes (sete ou mais): o botão "Equipes" diz quantas valem; "Todas" fica marcada quando nenhuma está. */
function ListaDeEquipes({ rotulo, grupos, ligadas, aoAlternar }: { rotulo: 'Equipe' | 'Unidade'; grupos: GrupoDaGrade[]; ligadas: string[]; aoAlternar: (chave: string | undefined) => void }) {
  const itens: { chave: string | undefined; nome: string }[] = [{ chave: undefined, nome: 'Todas' }, ...grupos.map((g) => ({ chave: g.chave, nome: nomeDoGrupo(g) }))];
  return (
    <div className="grid gap-1.5 max-md:w-full">
      <span className="text-corpo font-medium">{rotulo}</span>
      <Popover.Root>
        <Popover.Trigger className="inline-flex h-11 items-center justify-between gap-2 rounded-controle border border-encaixe bg-superficie px-3 font-cond text-corpo font-semibold hover:bg-passa md:h-(--altura-controle)">
          {`${rotulo}s`}
          {ligadas.length > 0 && <span className="rounded-full bg-tinta px-1.5 text-apoio text-white">{ligadas.length}</span>}
          <ChevronDown aria-hidden className="size-4 text-apagado" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="start" sideOffset={4} collisionPadding={16} className="z-50 max-h-72 w-64 overflow-auto rounded-lg border border-linha bg-superficie p-2 shadow-lg">
            <div role="group" aria-label={`${rotulo}s`} className="grid gap-0.5">
              {itens.map((i) => {
                const marcada = i.chave === undefined ? ligadas.length === 0 : ligadas.includes(i.chave);
                return (
                  <label key={i.chave ?? 'todas'} className="flex cursor-pointer items-center gap-2 rounded-controle px-2 py-2 text-corpo hover:bg-passa">
                    <Checkbox checked={marcada} onChange={() => aoAlternar(i.chave)} aria-label={i.nome} />
                    {i.nome}
                  </label>
                );
              })}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
