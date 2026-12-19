import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Data, Mes, MSG_RASCUNHO_NAO_EXPORTA, type OcupanteDaVaga } from 'contratos';
import { Info } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { foiCancelado, justificativa, mensagemDe } from '@/api/cliente';
import { consultaCotas } from '@/api/cotas';
import { acumular, consultaEscalaDoMes, desfazerRemocao, devolverRemocao, removerAlocacao, tirarAcumulo } from '@/api/escala-do-mes';
import { restantesPorServico } from '@/lib/cotas';
import { listaComE } from '@/lib/escala';
import { consultaEscalas } from '@/api/escalas';
import { consultaHistoricoDoEse } from '@/api/ese';
import type { VagaDaTela } from '@/componentes/escala-do-mes/CardDaGuarnicao';

// a vaga de uma placa, sem o dia e a faixa (a tela só precisa de quem e de onde)
type DaVaga = Omit<VagaDaTela, 'data' | 'inicio' | 'fim'>;
import { DarFuncao } from '@/componentes/dar-funcao/DarFuncao';
import { DiaDaEscalaVista } from '@/componentes/escala-do-mes/DiaDaEscala';
import { EscolherMilitar } from '@/componentes/escala-do-mes/EscolherMilitar';
import { EstadoDaEscala } from '@/componentes/escala-do-mes/EstadoDaEscala';
import { ExportarParaOEse } from '@/componentes/escala-do-mes/ExportarParaOEse';
import { FuncoesPadrao } from '@/componentes/escala-do-mes/FuncoesPadrao';
import { GerarPreEscala } from '@/componentes/escala-do-mes/GerarPreEscala';
import { ID_DO_MOTIVO_DO_ZERAR, motivoDoZerar, ZerarEscala } from '@/componentes/escala-do-mes/ZerarEscala';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { CotasRestantes } from '@/componentes/CotasRestantes';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Label } from '@/componentes/ui/label';
import { mesAtual } from '@/lib/meses';
import { cn } from '@/lib/utils';
import { GerarPdf } from '@/componentes/documento/GerarPdf';
import { Moldura } from '@/componentes/Moldura';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Espera } from '@/componentes/resposta/Espera';
import { escalaLembrada, lembrarEscala, lembrarMes, mesLembrado } from '@/lib/mes-de-trabalho';
import { Vazio } from '@/componentes/resposta/Vazio';

/** O id da linha do motivo (abaixo da barra) que o botão "Exportar para o ESE" desligado aponta com `aria-describedby`. */
const ID_DO_MOTIVO_DO_ESE = 'motivo-do-ese';

export const Route = createFileRoute('/_app/escala-do-mes')({
  validateSearch: (s: Record<string, unknown>): { escala?: string; mes?: string; dia?: string } => ({
    escala: typeof s.escala === 'string' ? s.escala : undefined,
    mes: typeof s.mes === 'string' && Mes.safeParse(s.mes).success ? s.mes : undefined,
    // o atalho do Efetivo do dia: a escala abre já rolada até este dia
    dia: typeof s.dia === 'string' && Data.safeParse(s.dia).success ? s.dia : undefined,
  }),
  component: EscalaDoMes,
});

function EscalaDoMes() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  // o mês lembrado é lido uma vez, ao abrir a tela (outra aba que grave outro mês não muda o mês desta no meio do trabalho)
  const [lembradoAoAbrir] = useState(mesLembrado);
  const mes = busca.mes ?? lembradoAoAbrir ?? mesAtual();
  // a última escala aberta nesta unidade (6.146): lida ao abrir e de novo só se a unidade trocar; a de outra unidade não vale aqui
  const escalaLembradaAqui = useMemo(() => escalaLembrada(eu.unidade.id), [eu.unidade.id]);
  // a lista é a do mês da tela (6.98.6); ao trocar de mês, a anterior fica à vista enquanto a nova chega
  const escalas = useQuery({ ...consultaEscalas(eu.unidade.id, mes), placeholderData: keepPreviousData });
  // numa unidade só de consulta a escala se vê e não se altera: sem gerar a pré-escala, escolher militar, remover nem permitir de novo
  const soConsulta = eu.soConsulta;
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const [trocando, setTrocando] = useState<{ texto: string; desfazer: () => Promise<void> } | null>(null);
  // o motivo que o "Trocar militar" já pediu ao tirar (num turno passado): o escalar que vem em seguida o leva, e a pessoa não digita de novo
  const [motivoDaTroca, setMotivoDaTroca] = useState<string | undefined>(undefined);
  const [soVazias, setSoVazias] = useState(false);
  const [vaga, setVaga] = useState<VagaDaTela | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [editandoPadroes, setEditandoPadroes] = useState(false);
  const [gravadas, setGravadas] = useState<{ gravadas: number; acumulos: number } | null>(null);
  // a escala de rodada de cotas (a dos oficiais) é montada na Escala dos oficiais: não aparece aqui
  // a adaptação fora dos meses em que vale não se oferece (6.98.6)
  const daPreEscala = escalas.data?.filter((e) => e.distribuicao === 'pre_escala' && (!e.adaptacao || (e.adaptacao.desde <= mes && (!e.adaptacao.ate || mes <= e.adaptacao.ate)))) ?? [];
  const ativas = daPreEscala.filter((e) => e.ativa);
  // ao abrir: o `?escala=` do endereço, se está na lista desta unidade (6.98.5; um endereço de outra unidade abre a escala padrão); depois a última escala aberta nesta unidade (6.146),
  // desde que esteja ativa e valha no mês; depois a escala do ordinário (a que tem o serviço Pronto, reconhecido pelo nome como os outros serviços fixos), a da própria unidade antes da de cima; sem ela, a primeira ativa.
  const comPronto = ativas.filter((e) => e.servicos.some((s) => s.trim().toLowerCase() === 'pronto'));
  // a guardada pela trava de cima (6.98.6) não é a que abre
  const doOrdinario = comPronto.find((e) => !e.herdadoDe && !e.guardadoPor) ?? comPronto.find((e) => !e.guardadoPor) ?? comPronto[0];
  const escalaId = daPreEscala.find((e) => e.id === busca.escala)?.id ?? ativas.find((e) => e.id === escalaLembradaAqui)?.id ?? doOrdinario?.id ?? ativas[0]?.id;
  // a escala aberta vira a lembrada (a que a pessoa escolheu no seletor, ou a que o endereço pediu, ou a padrão que abriu)
  useEffect(() => {
    if (escalaId) lembrarEscala(eu.unidade.id, escalaId);
  }, [escalaId, eu.unidade.id]);
  const dados = useQuery({ ...consultaEscalaDoMes(escalaId ?? '', eu.unidade.id, mes), enabled: Boolean(escalaId) });
  const cotas = useQuery({ ...consultaCotas(eu.unidade.id, mes), enabled: Boolean(escalaId) });
  // 6.264.2: quem só consulta vê o link das exportações para o ESE quando houver alguma (quem altera a escala lê o histórico dentro da janela)
  const historicoDoEse = useQuery({ ...consultaHistoricoDoEse(escalaId ?? '', eu.unidade.id, mes), enabled: Boolean(escalaId) && soConsulta });
  const opcoes = daPreEscala.filter((e) => e.ativa || e.id === escalaId);
  // rola uma vez ao carregar a escala (não a cada gravação, que troca os dados mas não a escala nem o mês)
  const carregada = dados.data ? `${dados.data.escalaId}|${dados.data.mes}` : null;
  useEffect(() => {
    if (busca.dia && carregada) document.getElementById(`dia-${busca.dia}`)?.scrollIntoView({ block: 'start' });
  }, [busca.dia, carregada]);

  /** O que saiu da vaga e como desfazer: o aviso diz quem saiu de onde, e "Desfazer" devolve à mesma vaga (a API recusa se a escala mudou desde então). */
  async function tirar(o: OcupanteDaVaga, guarnicao: string, daVaga?: DaVaga): Promise<{ texto: string; desfazer: () => Promise<void> }> {
    const texto = daVaga ? `${o.posto} ${o.nomeGuerra} saiu de ${daVaga.funcao} da ${guarnicao}.` : `${o.posto} ${o.nomeGuerra} saiu do turno.`;
    if (o.acumuloId !== null) {
      // um acúmulo sai sozinho (o militar continua na vaga original)
      await tirarAcumulo(queryClient, o.acumuloId);
      return { texto, desfazer: async () => void (await acumular(queryClient, o.alocacaoId, { guarnicaoId: daVaga!.guarnicaoId, funcaoId: daVaga!.funcaoId })) };
    }
    const { remocaoId } = await removerAlocacao(queryClient, o.alocacaoId);
    return { texto, desfazer: async () => void (await devolverRemocao(queryClient, remocaoId)) };
  }
  async function remover(o: OcupanteDaVaga, guarnicao: string, _dia: number, _vaga: string, daVaga?: DaVaga) {
    setErro(null);
    try {
      avisar(await tirar(o, guarnicao, daVaga));
    } catch (e) {
      if (!foiCancelado(e)) avisar({ texto: mensagemDe(e), erro: true });
    }
  }
  // "Trocar militar": tira quem está na vaga (sem perguntar: a pessoa acabou de escolher trocar) e abre a escolha da mesma vaga em seguida;
  // se a pessoa desistir da escolha, a vaga fica vazia e o aviso de quem saiu, com o "Desfazer", aparece
  async function trocar(o: OcupanteDaVaga, guarnicao: string, daVaga: VagaDaTela) {
    setErro(null);
    try {
      const antes = justificativa.ultimo()?.n;
      setTrocando(await tirar(o, guarnicao, daVaga));
      const depois = justificativa.ultimo();
      setMotivoDaTroca(depois && depois.n !== antes ? depois.texto : undefined);
      setVaga(daVaga);
    } catch (e) {
      if (!foiCancelado(e)) avisar({ texto: mensagemDe(e), erro: true });
    }
  }
  async function desfazer(remocaoId: string, quem: { nomeGuerra: string; horario: string }) {
    setErro(null);
    try {
      await desfazerRemocao(queryClient, remocaoId);
      // 6.125: o aviso curto diz o que "Permitir de novo" faz (e o que não faz)
      avisar({ texto: `${quem.nomeGuerra} poderá ser escalado de novo nas ${quem.horario} pela pré-escala. Ele não volta para a vaga agora.` });
    } catch (e) {
      setErro(foiCancelado(e) ? null : mensagemDe(e));
    }
  }

  if (escalas.isPending) return <Espera />;
  if (escalas.error) return <p role="alert" className="text-alerta">{mensagemDe(escalas.error)}</p>;
  if (!escalaId) {
    return (
      <Moldura titulo="Escala do mês" ajuda="escala-do-mes">
        {/* numa unidade só de consulta a pessoa não cria escala: sem o caminho */}
        <Vazio titulo="Nenhuma escala ativa" frase={soConsulta ? 'Esta unidade ainda não tem escala ativa.' : 'Crie uma escala para montar o mês.'} acao={soConsulta ? undefined : { rotulo: 'Ir para Escalas', para: '/escalas' }} />
      </Moldura>
    );
  }

  const resumo = dados.data?.resumo;
  // 6.264.2: o rascunho não exporta para o ESE
  const noRascunho = dados.data?.estado.estado === 'rascunho';
  // as cotas dos serviços que aparecem nos turnos das faixas do mês
  const servicosDaEscala = [...new Set((dados.data?.dias ?? []).flatMap((d) => d.faixas.flatMap((f) => f.turnos.map((t) => t.servicoId))))];
  // 6.258 (item 204): os dias sem meta somem quando as metas fecham a cota toda do mês (o servidor já tira os que têm gente escalada)
  const foraDaCota = new Set(dados.data?.diasForaDaCota ?? []);
  const diasDaTela = (dados.data?.dias ?? []).filter((d) => !foraDaCota.has(d.data));
  const corpo = (
    // 6.229: o "Gerar PDF" do mês é de quem confecciona; quem só consulta não o vê. O servidor não gera PDF de rascunho
    <Moldura
      titulo="Escala do mês"
      ajuda="escala-do-mes"
      acaoPrincipal={
        soConsulta ? undefined : (
          <GerarPdf
            pedido={{ tipo: 'escala_do_mes', escalaId, mes, unidadeId: eu.unidade.id }}
            unidadeSigla={eu.unidade.sigla}
            desligado={!dados.data}
            motivoDesligado={dados.data?.estado.estado === 'rascunho' ? 'O PDF sai quando a escala sair do rascunho.' : undefined}
          />
        )
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="em-escala">Escala</Label>
          <Selecao id="em-escala" value={escalaId} onChange={(e) => void navigate({ search: (s) => ({ ...s, escala: e.target.value }) })} className="w-56">
            {opcoes.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </Selecao>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="em-mes">Mês</Label>
          <CampoDeMes id="em-mes" valor={mes} aoMudar={(m) => {
            lembrarMes(m);
            void navigate({ search: (s) => ({ ...s, mes: m }) });
          }} />
        </div>
        {resumo && (
          <p className="text-sm">
            {resumo.obrigatorias - resumo.obrigatoriasVazias} de {resumo.obrigatorias} vagas obrigatórias preenchidas,{' '}
            <span className={cn(resumo.obrigatoriasVazias > 0 && 'font-medium text-pendencia')}>{resumo.obrigatoriasVazias} vazias</span>
          </p>
        )}
        {!soConsulta && (
          <div className="ml-auto flex flex-wrap gap-2">
            <Button type="button" variant="secundario" onClick={() => setEditandoPadroes(true)}>Funções padrão</Button>
            <Button type="button" variant="secundario" disabled={!dados.data || noRascunho} aria-describedby={noRascunho ? ID_DO_MOTIVO_DO_ESE : undefined} onClick={() => setExportando(true)}>Exportar para o ESE</Button>
            <ZerarEscala escalaId={escalaId} unidadeId={eu.unidade.id} mes={mes} preEscala={dados.data?.preEscala} />
            <Button type="button" onClick={() => setGerando(true)}>Gerar pré-escala</Button>
          </div>
        )}
        {soConsulta && Boolean(historicoDoEse.data?.length) && <Button type="button" variant="discreto" onClick={() => setExportando(true)}>Exportações para o ESE</Button>}
        <Button type="button" variant="secundario" aria-pressed={soVazias} onClick={() => setSoVazias(!soVazias)} className={soConsulta ? 'ml-auto' : undefined}>
          Ocultar guarnições completas
        </Button>
      </div>
      {/* 6.182: o motivo do "Zerar escala" desligado, numa linha abaixo da barra (o botão aponta para ela) */}
      {!soConsulta && motivoDoZerar(dados.data?.preEscala) && (
        <p id={ID_DO_MOTIVO_DO_ZERAR} className="-mt-1 flex items-start justify-end gap-1.5 text-right text-apoio leading-[18px] text-apagado">
          <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>{motivoDoZerar(dados.data?.preEscala)}</span>
        </p>
      )}

      {/* 6.264.2: o motivo do "Exportar para o ESE" desligado, na mesma linha de aviso do "Zerar escala" */}
      {!soConsulta && noRascunho && (
        <p id={ID_DO_MOTIVO_DO_ESE} className="-mt-1 flex items-start justify-end gap-1.5 text-right text-apoio leading-[18px] text-apagado">
          <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>{MSG_RASCUNHO_NAO_EXPORTA}</span>
        </p>
      )}

      {dados.data && <EstadoDaEscala escala={dados.data} soConsulta={soConsulta} />}
      <CotasRestantes cotas={restantesPorServico(cotas.data ?? [], servicosDaEscala)} />
      {gravadas !== null && <p role="status" className="text-sm text-apagado">Pré-escala gravada: {gravadas.gravadas} {gravadas.gravadas === 1 ? 'serviço' : 'serviços'}{gravadas.acumulos > 0 && ` e ${gravadas.acumulos} ${gravadas.acumulos === 1 ? 'acúmulo' : 'acúmulos'}`}.</p>}
      {erro && <p role="alert" className="text-alerta">{erro}</p>}
      {dados.isPending && <Espera />}
      {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}
      {foraDaCota.size > 0 && <p className="text-apoio text-apagado">{foraDaCota.size === 1 ? '1 dia sem meta ficou de fora' : `${foraDaCota.size} dias sem meta ficaram de fora`}: as metas já usam toda a cota do mês.</p>}
      {dados.data && (
        // um turno por dia em todo o mês (Defensoria, CPRH): os dias ficam lado a lado; basta um dia com mais de uma faixa para o mês todo ter um dia por linha
        <div
          data-dias-em-grade={diasDaTela.length > 0 && diasDaTela.every((d) => d.faixas.length <= 1) ? '' : undefined}
          className={cn('grid gap-3', diasDaTela.length > 0 && diasDaTela.every((d) => d.faixas.length <= 1) && 'grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] items-start')}
        >
          {diasDaTela.map((d) => <DiaDaEscalaVista key={d.data} dia={d} escalaId={soConsulta ? undefined : escalaId} soVazias={soVazias} aoEscolher={soConsulta ? undefined : setVaga} aoRemover={soConsulta ? undefined : (o, g, n, v, daVaga) => void remover(o, g, n, v, daVaga)} aoTrocar={soConsulta ? undefined : (o, g, _n, _v, daVaga) => void trocar(o, g, daVaga)} aoDesfazer={soConsulta ? undefined : (id, quem) => void desfazer(id, quem)} />)}
        </div>
      )}
      {editandoPadroes && <FuncoesPadrao escalaId={escalaId} unidadeId={eu.unidade.id} mes={mes} nomeDaEscala={dados.data?.nome ?? ''} aoFechar={() => setEditandoPadroes(false)} />}
      {exportando && <ExportarParaOEse escalaId={escalaId} unidadeId={eu.unidade.id} mes={mes} soConsulta={soConsulta} aoFechar={() => setExportando(false)} />}
      {gerando && <GerarPreEscala escalaId={escalaId} unidadeId={eu.unidade.id} mes={mes} aoFechar={() => setGerando(false)} aoGravar={setGravadas} aoAbrirPadroes={() => { setGerando(false); setEditandoPadroes(true); }} />}
      {vaga && (
        <EscolherMilitar
          key={`${vaga.data}|${vaga.inicio}|${vaga.guarnicaoId}|${vaga.funcaoId}`}
          escalaId={escalaId}
          unidadeId={eu.unidade.id}
          vaga={vaga}
          justificativa={motivoDaTroca}
          aoFechar={(escolheu) => {
            setVaga(null);
            setMotivoDaTroca(undefined);
            // desistiu da escolha depois de "Trocar militar": a vaga ficou vazia, e o aviso oferece o "Desfazer"
            if (trocando && !escolheu) avisar(trocando);
            setTrocando(null);
          }}
        />
      )}
    </Moldura>
  );
  // quem pode escalar dá função arrastando (6.76); numa unidade só de consulta nada se arrasta
  return soConsulta ? corpo : <DarFuncao aoMudar={() => void dados.refetch()}>{corpo}</DarFuncao>;
}
