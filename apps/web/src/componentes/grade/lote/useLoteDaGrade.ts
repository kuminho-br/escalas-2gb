import { useQueries, useQueryClient } from '@tanstack/react-query';
import type { BlocoDaGrade, CelulaDoLote, LinhaDaGrade, Servico, VagaDoLote } from 'contratos';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaEscalas } from '@/api/escalas';
import { desfazerEscalada, devolverRemocao, escalarNoLote, removerAlocacao, voltarAoTurno } from '@/api/escala-do-mes';
import { consultaPainelDoDia, gradeAbertaDe } from '@/api/grade';
import { consultaMapaDoLote } from '@/api/lote-da-grade';
import { consultaServicos } from '@/api/servicos';
import { useAviso } from '@/componentes/resposta/useAviso';
import type { CamposDoLote } from './FaixaDoLote';
import type { Plaquinha } from './MenuDeVagas';
import { ajustesVazios, motivoAcertado, restaDaCota, vagaCheia, type Ajustes } from './ajustes-do-lote';
import { MOTIVO_FORA_DO_VINCULO, type EstadoDaCelulaDoLote, type ItemDoHistorico, type LoteNaTabela } from './lote';

type Vaga = { guarnicaoId: string | null; funcaoId: string | null; rotulo: string };
const MOTIVO_DE_OUTRA_ESCALA = 'Esta escala não é da unidade deste militar.';
const SEM_FUNCAO: Vaga = { guarnicaoId: null, funcaoId: null, rotulo: 'sem função' };
/** `vaga` (6.187): sem função, escolher a cada clique, ou uma função de guarnição escolhida antes, em que cada clique grava direto. */
type Configuracao = { modo: 'escalar' | 'remover'; servico: string; turno: string; vaga: 'sem' | 'cada' | VagaDoLote; ignorarVoluntariado: boolean; /** no Remover (6.187): "Serviço: Todos", o padrão; senão, o serviço e o turno escolhidos */ todos: boolean };
export const chaveDaVaga = (v: { guarnicaoId: string; funcaoId: string }) => `${v.guarnicaoId}|${v.funcaoId}`;
type Menu = { linha: LinhaDaGrade; data: string; elemento: HTMLElement; vagas: Vaga[] | null };
const CLIQUE_NO_QUADRADINHO = 'Clique no quadradinho do serviço que sai.';

const chaveDa = (militarId: string, data: string) => `${militarId}|${data}`;
const quemDe = (l: LinhaDaGrade) => `${l.posto} ${l.nomeGuerra}`;

/**
 * O lote da Grade geral (6.84): o escalante escolhe um serviço e um turno e vai clicando nas células; cada clique escala ou remove na hora, e o histórico guarda cada um com o "Desfazer".
 * A trava é só do lote: quem diz se a célula está livre é o mapa da API (todo motivo trava), e o painel do dia continua sem bloquear. Este gancho guarda o estado e devolve o que a faixa, a tabela,
 * o histórico e o menu de vagas desenham. \`aoLigar\` é o gancho da tela para desligar o modo Permutas e fechar o painel do dia (o lote e as permutas desligam um ao outro).
 */
export function useLoteDaGrade({ unidadeId, unidades, mes, aoLigar }: { unidadeId: string; /** as unidades das linhas da Grade, a da Grade primeiro (6.111) */ unidades: { id: string; sigla: string }[]; mes: string; aoLigar: () => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const [ligado, setLigado] = useState(false);
  const [config, setConfig] = useState<Configuracao>({ modo: 'escalar', servico: '', turno: '', vaga: 'sem', ignorarVoluntariado: false, todos: true });
  const [historico, setHistorico] = useState<ItemDoHistorico[]>([]);
  const [historicoAberto, setHistoricoAberto] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [avisoDoHistorico, setAvisoDoHistorico] = useState<string | null>(null);
  const [ocupadoDoHistorico, setOcupadoDoHistorico] = useState(false);
  const [atualizandoAGrade, setAtualizandoAGrade] = useState(false);
  // as células com pedido em andamento e as que a API recusou no meio do lote (a cota usada por outra pessoa, por exemplo): travam com a frase
  const pendentes = useRef(new Set<string>());
  const [, desenhar] = useState(0);
  // chave: militar, dia e turno (a recusa de um turno não trava a célula em outro)
  const [travadas, setTravadas] = useState<Map<string, string>>(new Map());
  const [menu, setMenu] = useState<Menu | null>(null);
  const proximoId = useRef(1);
  const pedidoDoMenu = useRef(0);
  // a remoção devolvida volta como alocação nova: id antigo → id que voltou. Fica no ref (e não nos itens) porque o "Desfazer tudo" percorre uma cópia do histórico
  const idsDevolvidos = useRef(new Map<string, string>());
  // 6.279: o que o lote escalou (ou desfez) desde a leitura do mapa, por unidade (a cota e a vaga são dela); zera quando o mapa é lido de novo
  const [ajustesLidos, setAjustesLidos] = useState<Map<string, { versao: number; a: Ajustes }>>(new Map());
  // a versão do mapa de cada unidade (quantas vezes foi lido): vale em cada clique, que só conta se nenhum mapa foi lido de novo enquanto o pedido ia
  const versoes = useRef(new Map<string, number>());

  // 6.111: as escalas e os serviços de cada unidade das linhas; a escala que desce vale em todas as que a leem
  const escalas = useQueries({ queries: unidades.map((u) => ({ ...consultaEscalas(u.id), enabled: ligado })) });
  const servicos = useQueries({ queries: unidades.map((u) => ({ ...consultaServicos(u.id), enabled: ligado })) });
  // os serviços de cada escala de pré-escala ativa (as de rodada de cotas são dos oficiais); um item por escala e serviço. A lista de escalas traz os nomes; o nome do serviço é único na unidade.
  // O item que a unidade da Grade não lê leva a sigla de quem o lê
  const porItem = new Map<string, { chave: string; escalaId: string; servicoId: string; rotulo: string; turnos: Servico['turnos']; unidades: string[] }>();
  unidades.forEach((u, i) => {
    for (const e of (escalas[i]?.data ?? []).filter((x) => x.ativa && x.distribuicao === 'pre_escala')) {
      for (const nome of e.servicos) {
        const s = (servicos[i]?.data ?? []).find((x) => x.nome === nome && x.ativo);
        if (!s?.turnos.length) continue;
        const chave = `${e.id}|${s.id}`;
        const item = porItem.get(chave) ?? { chave, escalaId: e.id, servicoId: s.id, rotulo: s.nome, turnos: s.turnos, unidades: [] };
        item.unidades.push(u.id);
        porItem.set(chave, item);
      }
    }
  });
  const siglas = new Map(unidades.map((u) => [u.id, u.sigla]));
  const opcoes = [...porItem.values()].map((o) => ({ ...o, nome: o.rotulo, rotulo: o.unidades.includes(unidadeId) ? o.rotulo : `${o.rotulo} (${o.unidades.map((u) => siglas.get(u)).join(', ')})` }));
  // o que vale agora: o escolhido, ou o primeiro serviço e o primeiro turno dele (o padrão ao ligar)
  const atual = opcoes.find((o) => o.chave === config.servico) ?? opcoes[0] ?? null;
  const turno = atual?.turnos.find((t) => t.id === config.turno) ?? atual?.turnos[0] ?? null;
  // o mapa de cada unidade que lê a escala escolhida
  const unidadesDoMapa = atual?.unidades ?? [];
  const vagaDeFuncao = typeof config.vaga === 'object' ? config.vaga : null;
  const mapas = useQueries({ queries: unidadesDoMapa.map((u) => ({ ...consultaMapaDoLote(atual?.escalaId ?? '', u, mes, turno?.id ?? '', vagaDeFuncao), enabled: ligado && config.modo === 'escalar' && !!atual && !!turno })) });
  const porChave = new Map<string, CelulaDoLote>(unidadesDoMapa.flatMap((u, i) => (mapas[i]?.data?.celulas ?? []).map((c) => [`${u}|${chaveDa(c.militarId, c.data)}`, c] as const)));
  const mapaDa = (u: string) => mapas[unidadesDoMapa.indexOf(u)]?.data;
  // a leitura do mapa de uma unidade zera os ajustes dela: o que o mapa traz já vale por tudo o que o lote fez até então
  // (quantas vezes o mapa foi lido: a hora da leitura não serve, ela pode repetir)
  versoes.current = new Map(unidadesDoMapa.map((u) => [u, queryClient.getQueryState(consultaMapaDoLote(atual?.escalaId ?? '', u, mes, turno?.id ?? '', vagaDeFuncao).queryKey)?.dataUpdateCount ?? 0]));
  const ajustesDa = (u: string): Ajustes => {
    const dela = ajustesLidos.get(u);
    return dela && dela.versao === versoes.current.get(u) ? dela.a : ajustesVazios();
  };
  /** Soma a escalada que deu certo; se o mapa da unidade foi lido de novo desde o clique (`versao`), ele já traz (ou não) a escalada e a conta se perde: o servidor confere. */
  const somarAjuste = (u: string, versao: number, { cota = 0, vaga }: { cota?: number; vaga?: string }) => {
    if (versoes.current.get(u) !== versao) return;
    setAjustesLidos((antes) => {
      const dela = antes.get(u);
      const a = dela && dela.versao === versao ? dela.a : ajustesVazios();
      const vagaPorDia = new Map(a.vagaPorDia);
      if (vaga) vagaPorDia.set(vaga, (vagaPorDia.get(vaga) ?? 0) + 1);
      return new Map(antes).set(u, { versao, a: { cota: a.cota + cota, vagaPorDia } });
    });
  };
  const daVagaEscolhida = (v: { guarnicaoId: string | null; funcaoId: string | null }) => !!vagaDeFuncao && v.guarnicaoId === vagaDeFuncao.guarnicaoId && v.funcaoId === vagaDeFuncao.funcaoId;
  const erroDoMapaDa = (u: string) => mapas[unidadesDoMapa.indexOf(u)]?.error;
  // as vagas por função da lista: as que os mapas deste serviço e turno trouxeram, guardadas por unidade. Assim a lista não encolhe enquanto o mapa de uma vaga é buscado, nem quando o mapa da
  // outra unidade recusa a vaga escolhida (6.206)
  const vagasVistas = useRef<{ de: string; porUnidade: Map<string, VagaDoLote[]> }>({ de: '', porUnidade: new Map() });
  const deAgora = `${atual?.chave}|${turno?.id}|${mes}`;
  if (vagasVistas.current.de !== deAgora) vagasVistas.current = { de: deAgora, porUnidade: new Map() };
  const porVaga = new Map<string, { vaga: VagaDoLote; unidades: string[] }>();
  unidadesDoMapa.forEach((u, i) => {
    const vindas = mapas[i]?.data?.vagas;
    if (vindas) vagasVistas.current.porUnidade.set(u, vindas);
    for (const v of vagasVistas.current.porUnidade.get(u) ?? []) porVaga.set(chaveDaVaga(v), { vaga: v, unidades: [...(porVaga.get(chaveDaVaga(v))?.unidades ?? []), u] });
  });
  const vagasDaLista = [...porVaga.values()].map((x) => x.vaga);
  // o mesmo rótulo em guarnições de unidades diferentes diz de qual unidade é cada uma (6.206)
  const unidadesDaVaga = (chave: string) => (porVaga.get(chave)?.unidades ?? []).map((u) => siglas.get(u)).join(', ');
  const rotuloNaLista = (v: VagaDoLote) => {
    const minhas = unidadesDaVaga(chaveDaVaga(v));
    const repetido = [...porVaga].some(([chave, x]) => x.vaga.rotulo === v.rotulo && unidadesDaVaga(chave) !== minhas);
    return repetido && minhas ? `${v.rotulo} (${minhas})` : v.rotulo;
  };
  // a escolhida continua na lista mesmo que o mapa dela falhe
  const vagasComAEscolhida = vagaDeFuncao && !vagasDaLista.some((v) => chaveDaVaga(v) === chaveDaVaga(vagaDeFuncao)) ? [...vagasDaLista, vagaDeFuncao] : vagasDaLista;
  // as células "feitas": no Escalar (e no mover, 6.196), só as do turno de agora (em outro turno do mesmo dia quem diz é o mapa); no Remover, as do que foi removido
  const feitasDoEscalar = useMemo(() => new Set(historico.filter((i) => i.estado === 'feito' && i.tipo !== 'removeu' && i.turnoId === turno?.id).map((i) => chaveDa(i.militarId, i.data))), [historico, turno?.id]);
  const feitasDoRemover = useMemo(() => new Set(historico.filter((i) => i.estado === 'feito' && i.tipo === 'removeu').map((i) => chaveDa(i.militarId, i.data))), [historico]);
  // as alocações já removidas neste lote: até a Grade ser relida elas ainda aparecem, e um segundo clique não deve mandar o mesmo DELETE
  const [removidas, setRemovidas] = useState<Set<string>>(new Set());

  const marcar = (chave: string, ligar: boolean) => {
    if (ligar) pendentes.current.add(chave);
    else pendentes.current.delete(chave);
    desenhar((n) => n + 1);
  };
  const guardar = (item: Omit<ItemDoHistorico, 'id' | 'estado' | 'erro'>) => setHistorico((h) => [...h, { ...item, id: proximoId.current++, estado: 'feito', erro: null }]);
  // 6.279: a recusa do servidor também fica no histórico, para o escalante ver o que não entrou
  const recusado = (tipo: ItemDoHistorico['tipo'], linha: LinhaDaGrade, data: string, frase: string) =>
    setHistorico((h) => [
      ...h,
      { id: proximoId.current++, tipo, militarId: linha.militarId, unidadeId: linha.unidadeId, quem: quemDe(linha), data, servico: '', vaga: null, alocacaoId: null, turnoId: null, vagaIds: { guarnicaoId: null, funcaoId: null }, remocaoId: null, alocacaoRemovida: null, estado: 'nao-gravado', erro: frase },
    ]);

  function ligar() {
    if (ligado) return;
    aoLigar();
    setConfig({ modo: 'escalar', servico: '', turno: '', vaga: 'sem', ignorarVoluntariado: false, todos: true });
    setHistorico([]);
    idsDevolvidos.current.clear();
    setHistoricoAberto(false);
    setAviso(null);
    setTravadas(new Map());
    setRemovidas(new Set());
    // 6.279: o mapa lido numa vez anterior não vale: o lote o lê de novo ao ligar
    queryClient.removeQueries({ queryKey: ['lote'] });
    setAjustesLidos(new Map());
    setLigado(true);
  }
  /** Fecha o lote: tira os contornos e, se algo foi feito, avisa quantos. Esc faz o mesmo. */
  const concluir = useCallback(() => {
    const ativos = historico.filter((i) => i.estado === 'feito');
    // quem foi movido do turno para a vaga (6.196) conta como escalado
    const escalados = ativos.filter((i) => i.tipo !== 'removeu').length;
    const removidos = ativos.filter((i) => i.tipo === 'removeu').length;
    setLigado(false);
    setHistorico([]);
    setHistoricoAberto(false);
    setMenu(null);
    setAviso(null);
    setTravadas(new Map());
    pendentes.current.clear();
    if (escalados + removidos > 0) avisar({ texto: `Lote concluído: ${escalados} escalados e ${removidos} removidos.` });
  }, [historico, avisar]);
  // trocar de mês fecha o lote (com o aviso do que foi feito): o mapa e os serviços escolhidos são do mês anterior
  const concluirRef = useRef(concluir);
  concluirRef.current = concluir;
  useEffect(() => {
    if (ligado) concluirRef.current();
    // só a troca de mês conta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mes]);

  function mudar({ servico: pedido, ...parcial }: Partial<Pick<CamposDoLote, 'modo' | 'servico' | 'turno' | 'vaga' | 'ignorarVoluntariado'>>) {
    setMenu(null);
    setAviso(null);
    // as recusas do servidor valem para o turno em que vieram; trocar de serviço, turno ou modo recomeça do que o mapa diz
    setTravadas(new Map());
    // 6.279: o que o lote escalou vale para o mapa lido em cada escolha: trocar de escolha recomeça a conta
    if (parcial.modo !== undefined || pedido !== undefined || parcial.turno !== undefined || parcial.vaga !== undefined) setAjustesLidos(new Map());
    // 6.279: trocar de modo desliga a leitura do mapa sem soltá-lo: ao voltar para o Escalar ele é lido de novo (o Remover pode ter mudado a cota e as vagas)
    if (parcial.modo !== undefined) queryClient.removeQueries({ queryKey: ['lote'] });
    setConfig((c) => {
      const { vaga: escolhida, ...resto } = parcial;
      // "Todos" (só no Remover) não troca o serviço: ao voltar para o Escalar, ele é o de antes
      const escolhido = pedido === 'todos' ? undefined : pedido;
      const novo = { ...c, ...resto, servico: escolhido ?? (c.servico || atual?.chave || ''), turno: parcial.turno ?? (c.turno || turno?.id || '') };
      if (pedido !== undefined) novo.todos = pedido === 'todos';
      // o Remover abre sempre em "Todos"
      if (parcial.modo === 'remover') novo.todos = true;
      if (escolhida !== undefined) novo.vaga = escolhida === 'sem' || escolhida === 'cada' ? escolhida : (vagasComAEscolhida.find((v) => chaveDaVaga(v) === escolhida) ?? 'sem');
      // a vaga por função é do serviço e do turno: trocando um deles, volta a "sem função"
      if ((escolhido !== undefined || parcial.turno !== undefined) && typeof novo.vaga === 'object') novo.vaga = 'sem';
      // "Ignorar voluntariado" nasce desligada ao abrir e ao trocar de modo
      if (parcial.modo !== undefined) novo.ignorarVoluntariado = false;
      // trocar o serviço leva ao primeiro turno dele; o histórico fica (é do lote inteiro) e as células são recalculadas pelo mapa
      if (escolhido !== undefined && parcial.turno === undefined) novo.turno = '';
      return novo;
    });
  }

  /** A célula clicada: no Escalar grava (ou abre o menu de vagas); no Remover tira o único serviço aceso (com mais de um, o clique é no quadradinho). A célula travada só diz o motivo na faixa (no toque não há dica). */
  function aoClicar(linha: LinhaDaGrade, data: string, elemento: HTMLElement) {
    setAviso(null);
    const e = estadoDaCelula(linha, data, (linha.dias[data] ?? []).filter((b) => !b.deOutraUnidade));
    // o pedido da célula está em andamento (clique duplo): o segundo clique não faz nada, nem avisa
    if (e.ocupada) return;
    if (e.tipo === 'travada') return setAviso(e.motivo);
    if (e.tipo !== 'livre' && e.tipo !== 'alvo') return;
    if (config.modo === 'escalar') {
      if (config.vaga === 'sem') return void escalarNa(linha, data, SEM_FUNCAO);
      const celula = porChave.get(`${linha.unidadeId}|${chaveDa(linha.militarId, data)}`);
      if (vagaDeFuncao) return void escalarNa(linha, data, vagaDeFuncao);
      // 6.196: quem está no turno sem função só tem as vagas para onde pode ir, que o mapa já traz (e nada de "Sem função")
      if (celula?.aoEscolher) {
        pedidoDoMenu.current++;
        return setMenu({ linha, data, elemento, vagas: celula.aoEscolher.vagas });
      }
      // escolher a cada clique: o menu abre colado na célula e busca as vagas livres do dia (o painel do dia já as lê, com a CNH e as vagas ocupadas)
      const meu = ++pedidoDoMenu.current;
      setMenu({ linha, data, elemento, vagas: null });
      void queryClient
        // o lote lança na unidade da linha: as vagas são as dela, sem as da Grade de cima (6.121)
        .fetchQuery({ ...consultaPainelDoDia(linha.unidadeId, mes, linha.militarId, data), staleTime: 0 })
        .then((painel) => {
          if (meu !== pedidoDoMenu.current) return;
          const doTurno = painel.opcoes.filter((o) => o.escalaId === atual?.escalaId && o.servicos.some((s) => s.turnoId === turno?.id));
          const vagas: Vaga[] = doTurno.filter((o) => o.guarnicaoId && o.funcaoId).map((o) => ({ guarnicaoId: o.guarnicaoId, funcaoId: o.funcaoId, rotulo: `${o.funcao}, ${o.guarnicao}` }));
          setMenu((m) => (m && meu === pedidoDoMenu.current ? { ...m, vagas: [SEM_FUNCAO, ...vagas] } : m));
        })
        .catch(() => setMenu((m) => (m && meu === pedidoDoMenu.current ? { ...m, vagas: [SEM_FUNCAO] } : m)));
      return;
    }
    const acesos = e.acesos ? (linha.dias[data] ?? []).filter((b) => e.acesos!.has(b.alocacaoId)) : [];
    if (acesos.length > 1) return setAviso(CLIQUE_NO_QUADRADINHO);
    if (acesos[0]) void removerNa(linha, data, acesos[0]);
  }

  /** O quadradinho aceso clicado no Remover (6.187): tira só aquele serviço. */
  function aoClicarNoBloco(linha: LinhaDaGrade, data: string, alocacaoId: string) {
    setAviso(null);
    const b = (linha.dias[data] ?? []).find((x) => x.alocacaoId === alocacaoId);
    if (b) void removerNa(linha, data, b);
  }

  async function escalarNa(linha: LinhaDaGrade, data: string, vaga: Vaga) {
    if (!atual || !turno) return;
    const chave = chaveDa(linha.militarId, data);
    // clique duplo: a célula trava enquanto o pedido está em andamento, e o segundo clique não grava
    if (pendentes.current.has(chave)) return;
    marcar(chave, true);
    const versao = versoes.current.get(linha.unidadeId) ?? 0;
    try {
      const { alocacaoId, movida, aviso } = await escalarNoLote(queryClient, atual.escalaId, linha.unidadeId, { militarId: linha.militarId, data, turnoId: turno.id, guarnicaoId: vaga.guarnicaoId, funcaoId: vaga.funcaoId });
      // quem é mais antigo que o adjunto de dia (6.163): a escalada vale, e a tela avisa em atenção
      if (aviso) avisar({ texto: aviso, atencao: true });
      // quem diz se moveu é a API, na própria gravação (6.198): o mapa desta tela pode estar velho, e desfazer como "escalou" apagaria o serviço que outra pessoa pôs
      const tipo = movida ? 'moveu' : 'escalou';
      // 6.279: a cota gasta (quem só ganhou a função não gasta) e a vaga que encheu, sem ler o mapa de novo
      somarAjuste(linha.unidadeId, versao, { cota: tipo === 'escalou' ? 1 : 0, ...(daVagaEscolhida(vaga) ? { vaga: data } : {}) });
      guardar({ tipo, militarId: linha.militarId, unidadeId: linha.unidadeId, quem: quemDe(linha), data, servico: `${atual.nome} ${turno.letra}`, vaga: vaga.rotulo, alocacaoId, turnoId: turno.id, vagaIds: { guarnicaoId: vaga.guarnicaoId, funcaoId: vaga.funcaoId }, remocaoId: null, alocacaoRemovida: null });
    } catch (err) {
      // a recusa do servidor (a cota que outra pessoa usou, um choque novo…) fica na faixa, e a célula trava com a frase
      const frase = mensagemDe(err);
      setAviso(frase);
      setTravadas((t) => new Map(t).set(`${chave}|${turno.id}`, frase));
      recusado('escalou', linha, data, frase);
      // quase sempre outra pessoa mexeu antes (a cota, o choque): o mapa é lido de novo, que é o que traz o estado de agora
      void queryClient.invalidateQueries({ queryKey: ['lote', atual.escalaId] });
    } finally {
      marcar(chave, false);
    }
  }

  async function removerNa(linha: LinhaDaGrade, data: string, b: BlocoDaGrade) {
    const chave = `${chaveDa(linha.militarId, data)}|remover`;
    if (pendentes.current.has(chave)) return;
    marcar(chave, true);
    try {
      const { remocaoId } = await removerAlocacao(queryClient, b.alocacaoId, { doLote: { militarId: linha.militarId } });
      setRemovidas((r) => new Set(r).add(b.alocacaoId));
      guardar({ tipo: 'removeu', militarId: linha.militarId, unidadeId: linha.unidadeId, quem: quemDe(linha), data, servico: `${b.servico.nome} ${b.letra}`, vaga: null, alocacaoId: null, turnoId: null, vagaIds: { guarnicaoId: null, funcaoId: null }, remocaoId, alocacaoRemovida: b.alocacaoId });
    } catch (err) {
      const frase = mensagemDe(err);
      setAviso(frase);
      recusado('removeu', linha, data, frase);
    } finally {
      marcar(chave, false);
    }
  }

  async function desfazerUm(item: ItemDoHistorico): Promise<boolean> {
    try {
      // sem o id do que foi gravado não há como desfazer: fica como "não desfeita"
      if (item.tipo !== 'removeu') {
        if (!item.alocacaoId) throw new Error('A escala mudou desde então. Não dá mais para desfazer.');
        // se a alocação foi removida e devolvida neste lote, ela voltou com outro id; devolvida mais de uma vez, o id passou por vários: segue a cadeia até o último
        let id = item.alocacaoId;
        while (idsDevolvidos.current.has(id)) id = idsDevolvidos.current.get(id)!;
        // 6.196: quem foi movido volta ao turno sem função; quem foi escalado sai
        if (item.tipo === 'moveu') await voltarAoTurno(queryClient, id, { guarnicaoId: item.vagaIds.guarnicaoId!, funcaoId: item.vagaIds.funcaoId! }, { militarId: item.militarId });
        else await desfazerEscalada(queryClient, id, item.vagaIds, { militarId: item.militarId });
      } else {
        if (!item.remocaoId) throw new Error('A escala mudou desde então. Não dá mais para desfazer.');
        const { alocacaoId } = await devolverRemocao(queryClient, item.remocaoId, { militarId: item.militarId });
        if (item.alocacaoRemovida && alocacaoId && alocacaoId !== item.alocacaoRemovida) idsDevolvidos.current.set(item.alocacaoRemovida, alocacaoId);
      }
      setHistorico((h) => h.map((i) => (i.id === item.id ? { ...i, estado: 'desfeito' } : i)));
      return true;
    } catch (err) {
      // a escala mudou desde então: o item fica riscado como "não desfeito", com a frase
      const frase = mensagemDe(err);
      setHistorico((h) => h.map((i) => (i.id === item.id ? { ...i, estado: 'nao-desfeito', erro: frase } : i)));
      setAvisoDoHistorico(frase);
      return false;
    }
  }
  /** 6.279: o Desfazer devolve cota, vaga e a própria célula (que deixa de ser "feita"): o mapa é lido uma vez de novo, ao fim do desfazer, e não a cada item. */
  function lerOMapaDeNovo() {
    if (atual) void queryClient.invalidateQueries({ queryKey: ['lote', atual.escalaId] });
  }
  /**
   * "Atualizar o mapa" (6.279, e no Remover desde a 6.294): no Escalar relê o mapa do lote; no Remover não há mapa (o que acende é a própria Grade), então relê a Grade, para ver o que outra pessoa lançou. Não grava nada.
   */
  async function atualizarOMapa() {
    if (config.modo !== 'remover') {
      lerOMapaDeNovo();
      return;
    }
    setAtualizandoAGrade(true);
    try {
      // só a Grade aberta (a deste mês e desta unidade, no agrupamento em que está): as outras leituras sob ['grade'] (o painel do dia, a busca, as Grades de outros meses) ficam como estão
      const aberta = gradeAbertaDe(queryClient, unidadeId, mes);
      await queryClient.invalidateQueries(aberta ? { queryKey: aberta, exact: true } : { queryKey: ['grade'] });
    } finally {
      setAtualizandoAGrade(false);
    }
  }
  async function desfazerEste(item: ItemDoHistorico) {
    setAvisoDoHistorico(null);
    setOcupadoDoHistorico(true);
    await desfazerUm(item);
    lerOMapaDeNovo();
    setOcupadoDoHistorico(false);
  }
  /** Do mais novo ao mais antigo; para no primeiro que falhar, mostrando a frase. */
  async function desfazerTudo() {
    setAvisoDoHistorico(null);
    setOcupadoDoHistorico(true);
    for (const item of [...historico].reverse()) {
      if (item.estado !== 'feito') continue;
      if (!(await desfazerUm(item))) break;
    }
    lerOMapaDeNovo();
    setOcupadoDoHistorico(false);
  }

  /** A escolha no menu de vagas: grava e fecha. */
  function escolherNoMenu(chave: string) {
    const m = menu;
    setMenu(null);
    if (!m) return;
    void escalarNa(m.linha, m.data, (m.vagas ?? [SEM_FUNCAO]).find((v) => `${v.guarnicaoId ?? 'sem'}|${v.funcaoId ?? 'sem'}` === chave) ?? SEM_FUNCAO);
  }

  const estadoDaCelula = (linha: LinhaDaGrade, data: string, blocos: BlocoDaGrade[]): EstadoDaCelulaDoLote => {
    const chave = chaveDa(linha.militarId, data);
    const ocupada = pendentes.current.has(chave) || pendentes.current.has(`${chave}|remover`);
    // o dia fora do vínculo sem serviço desta unidade (6.95, 6.99): no lote, travado com o motivo
    const foraDoVinculo = !!linha.foraDoVinculo?.includes(data) && blocos.length === 0;
    if (config.modo === 'remover') {
      // com "Todos", acendem todos os serviços; com um serviço escolhido, só os daquele serviço e turno (o resto apaga)
      const doFiltro = blocos.filter((b) => !removidas.has(b.alocacaoId) && (config.todos || (b.servico.id === atual?.servicoId && b.letra === turno?.letra)));
      // o que o servidor recusaria no clique (o turno que já começou, a escala remessada) não acende: a Grade traz o motivo (6.206)
      const acesos = new Set(doFiltro.filter((b) => !b.travaNoLote).map((b) => b.alocacaoId));
      if (ocupada) return { tipo: 'travada', motivo: 'Gravando…', ocupada, acesos };
      if (feitasDoRemover.has(chave) && acesos.size === 0) return { tipo: 'feita', motivo: null, ocupada, acesos };
      if (foraDoVinculo) return { tipo: 'travada', motivo: MOTIVO_FORA_DO_VINCULO, ocupada, acesos };
      if (acesos.size > 0) return { tipo: 'alvo', motivo: null, ocupada, acesos };
      return doFiltro.length ? { tipo: 'travada', motivo: doFiltro[0]!.travaNoLote!, ocupada, acesos } : { tipo: 'apagada', motivo: null, ocupada, acesos };
    }
    if (ocupada) return { tipo: 'travada', motivo: 'Gravando…', ocupada, acesos: null };
    if (feitasDoEscalar.has(chave)) return { tipo: 'feita', motivo: null, ocupada, acesos: null };
    if (foraDoVinculo) return { tipo: 'travada', motivo: MOTIVO_FORA_DO_VINCULO, ocupada, acesos: null };
    if (atual && !atual.unidades.includes(linha.unidadeId)) return { tipo: 'travada', motivo: MOTIVO_DE_OUTRA_ESCALA, ocupada, acesos: null };
    const erroDoMapa = erroDoMapaDa(linha.unidadeId);
    if (!mapaDa(linha.unidadeId)) return { tipo: 'travada', motivo: erroDoMapa ? mensagemDe(erroDoMapa) : 'Buscando o mapa do lote…', ocupada, acesos: null };
    // quem o mapa não traz num dia fora do vínculo (6.103: o escalado aqui sem vínculo, mesmo com serviço no dia) diz o mesmo motivo do painel
    const semCelula = linha.foraDoVinculo?.includes(data) ? MOTIVO_FORA_DO_VINCULO : 'Este militar não está no lote.';
    const noMapa = `${linha.unidadeId}|${chave}`;
    const celula = porChave.get(noMapa);
    // 6.196: no "escolher a cada clique", quem está no turno sem função e cabe em alguma vaga vale pelo que trava o movimento
    const vale = (config.vaga === 'cada' ? celula?.aoEscolher : undefined) ?? celula;
    // com "Ignorar voluntariado" (6.187), quem só o voluntariado trava fica com o que sobra sem ele (a vaga cheia, a cota, ou nada)
    const doMapa = !vale ? semCelula : config.ignorarVoluntariado && vale.motivoSemVoluntariado !== undefined ? vale.motivoSemVoluntariado : vale.motivo;
    // 6.279: a cota e a vaga cheia valem pelo que o lote fez desde a leitura do mapa (quem só ganha a função não gasta cota)
    const doDaLinha = mapaDa(linha.unidadeId);
    const ajustes = ajustesDa(linha.unidadeId);
    const acertado = motivoAcertado(doMapa, {
      fraseEsgotada: doDaLinha?.cota?.fraseEsgotada ?? null,
      resta: restaDaCota(doDaLinha?.cota ?? null, ajustes),
      // sem a contagem da vaga no mapa, o que ele disse da vaga fica como está
      rotuloDaVaga: doDaLinha?.vaga ? (vagaDeFuncao?.rotulo ?? null) : null,
      cheia: vagaCheia(doDaLinha?.vaga, data, ajustes),
      pagaCota: !celula?.moverAlocacaoId,
    });
    const motivo = travadas.get(`${chave}|${turno?.id}`) ?? acertado;
    return motivo === null ? { tipo: 'livre', motivo: null, ocupada, acesos: null } : { tipo: 'travada', motivo, ocupada, acesos: null };
  };

  const feitos = historico.filter((i) => i.estado === 'feito' && (config.modo === 'escalar') === (i.tipo !== 'removeu')).length;
  // a cota é da unidade: com a escala lida por mais de uma, vale a da unidade da Grade
  const unidadeDaCota = unidadesDoMapa.includes(unidadeId) ? unidadeId : unidadesDoMapa.length === 1 ? unidadesDoMapa[0]! : '';
  const cota = mapaDa(unidadeDaCota)?.cota ?? null;
  const resta = config.modo === 'escalar' ? restaDaCota(cota, ajustesDa(unidadeDaCota)) : null;
  const campos: CamposDoLote = {
    modo: config.modo,
    servicos: [...(config.modo === 'remover' ? [{ chave: 'todos', nome: 'Todos' }] : []), ...opcoes.map((o) => ({ chave: o.chave, nome: o.rotulo }))],
    servico: config.modo === 'remover' && config.todos ? 'todos' : (atual?.chave ?? ''),
    turnos: (atual?.turnos ?? []).map((t) => ({ id: t.id, texto: `Turno ${t.letra}, ${t.inicio} às ${t.fim}` })),
    turno: turno?.id ?? '',
    vaga: typeof config.vaga === 'object' ? chaveDaVaga(config.vaga) : config.vaga,
    vagas: vagasComAEscolhida.map((v) => ({ chave: chaveDaVaga(v), rotulo: rotuloNaLista(v) })),
    ignorarVoluntariado: config.ignorarVoluntariado,
    feitos,
    resta,
    aviso,
    historicoAberto,
    atualizandoOMapa: config.modo === 'remover' ? atualizandoAGrade : mapas.some((m) => m.isFetching),
  };
  const tabela: LoteNaTabela | undefined = ligado ? { estado: estadoDaCelula, aoClicar, aoClicarNoBloco } : undefined;
  const plaquinhas: Plaquinha[] = (menu?.vagas ?? []).map((v) => ({ chave: `${v.guarnicaoId ?? 'sem'}|${v.funcaoId ?? 'sem'}`, texto: v.rotulo === 'sem função' ? 'Sem função' : v.rotulo, tracejada: v.guarnicaoId === null }));

  return {
    ligado,
    ligar,
    concluir,
    mudar,
    campos,
    tabela,
    menu: menu ? { nome: 'Escolher a vaga', ancora: menu.elemento, plaquinhas, carregando: menu.vagas === null, aoEscolher: escolherNoMenu, aoFechar: () => setMenu(null) } : null,
    // 6.279: o mapa só é lido de novo quando se pede (ou quando o servidor recusa um clique)
    atualizarOMapa,
    alternarHistorico: () => setHistoricoAberto((v) => !v),
    historico: historicoAberto ? { itens: historico, ocupado: ocupadoDoHistorico, aviso: avisoDoHistorico, aoDesfazer: desfazerEste, aoDesfazerTudo: desfazerTudo, aoFechar: () => setHistoricoAberto(false) } : null,
  };
}
