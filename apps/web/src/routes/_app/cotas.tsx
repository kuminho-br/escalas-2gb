import { useTravadoPor } from '@/api/travas';
import { AvisoDeTrava } from '@/componentes/AvisoDeTrava';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, useBlocker } from '@tanstack/react-router';
import { mesPorExtenso, nomeDoMes, somarMeses, type Cota, Mes } from 'contratos';
import { Copy, Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { mensagemComCampo, mensagemDe } from '@/api/cliente';
import { atualizarCotas, consultaCotas, consultaCotasAbaixo, copiarCotas, criarCota, editarCota, removerCota } from '@/api/cotas';
import { consultaServicos } from '@/api/servicos';
import { registrarPendencia, useTrava } from '@/componentes/AlteracoesPendentes';
import { CotasDeBaixo } from '@/componentes/cotas/CotasDeBaixo';
import { DetalheDaCota } from '@/componentes/cotas/DetalheDaCota';
import { FalhaDeCarga, SemCotas } from '@/componentes/cotas/EstadosDasCotas';
import { ExportarCotas } from '@/componentes/cotas/ExportarCotas';
import { ListaDasCotas } from '@/componentes/cotas/ListaDasCotas';
import { PerguntaDeDescarte } from '@/componentes/cotas/PerguntaDeDescarte';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { ImportarPlanilha } from '@/componentes/ImportarPlanilha';
import { Selecao } from '@/componentes/Selecao';
import { useDescartarDigitado } from '@/componentes/DescartarDigitado';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { useLarguraDe } from '@/lib/use-largura';
import { lembrarMes, mesLembrado } from '@/lib/mes-de-trabalho';
import { mesAtual } from '@/lib/meses';
import { Moldura } from '@/componentes/Moldura';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Espera } from '@/componentes/resposta/Espera';
import { cn } from '@/lib/utils';

/** Abaixo desta largura (da própria tela, e não da janela) a lista e a cota viram duas telas; abaixo da média, a lista estreita. */
const LARGURA_DO_CELULAR = 760;
const LARGURA_MEDIA = 1100;
const CHAVE_DA_PENDENCIA = 'cotas-dias';

export const Route = createFileRoute('/_app/cotas')({
  // o "Cotas do mês" do Painel do mês abre no mês que se estava vendo (6.139); a cota aberta é o serviço (6.297), para a mesma cota continuar aberta ao trocar de mês
  validateSearch: (s: Record<string, unknown>): { mes?: string; cota?: string } => ({
    mes: typeof s.mes === 'string' && Mes.safeParse(s.mes).success ? s.mes : undefined,
    cota: typeof s.cota === 'string' && s.cota !== '' ? s.cota : undefined,
  }),
  component: Cotas,
});

function Cotas() {
  const { eu } = Route.useRouteContext();
  // numa unidade só de consulta as cotas se veem e não se alteram: sem importar, copiar, adicionar, editar nem remover
  // travada por uma unidade de cima (6.98.2), a tela também vira só de consulta
  const travado = useTravadoPor(eu.unidade.id, 'cotas');
  const soConsulta = eu.soConsulta || travado !== null;
  const queryClient = useQueryClient();
  // abre no último mês visto, como a Escala do mês (6.207); o mês do endereço vence. O mês e a cota ficam no endereço (6.297)
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  const mes = busca.mes ?? mesLembrado() ?? mesAtual();
  const cotas = useQuery(consultaCotas(eu.unidade.id, mes));
  // 6.202: as das unidades de baixo, só para ver; pedem o nível nesta unidade (na só de consulta, nem se pedem)
  const abaixo = useQuery({ ...consultaCotasAbaixo(eu.unidade.id, mes), enabled: !eu.soConsulta });
  const [dialogo, setDialogo] = useState<{ cota?: Cota } | null>(null);
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const anterior = somarMeses(mes, -1);
  const [refDaLargura, largura] = useLarguraDe<HTMLDivElement>();
  // sem medida (o primeiro desenho, ou o teste sem layout) vale a tela larga
  const estreita = largura !== null && largura < LARGURA_DO_CELULAR;
  const media = largura !== null && largura < LARGURA_MEDIA;

  // a cota aberta: a do endereço, se existe neste mês; senão, no computador, a primeira da lista; no celular, nenhuma (abre a lista)
  const doMes = cotas.data ?? [];
  const escolhida = doMes.find((c) => c.servicoId === busca.cota) ?? (estreita ? undefined : doMes[0]);
  const escolhidaRef = useRef(escolhida);
  escolhidaRef.current = escolhida;
  // a cota que a tela abriu sozinha (a primeira) passa a ser a do endereço: uma cota nova de prioridade menor, ou a janela que estreita, não a trocam por baixo de quem edita
  useEffect(() => {
    if (escolhida && escolhida.servicoId !== busca.cota) void navigate({ search: (s) => ({ ...s, cota: escolhida.servicoId }), replace: true });
  }, [escolhida, busca.cota, navigate]);

  // com mudanças nos dias da cota aberta, trocar de cota, de mês ou voltar à lista pergunta antes (a janela da pergunta é a da página)
  const [temMudancas, setTemMudancas] = useState(false);
  // sair da tela (o menu, a seta de voltar do navegador) com dias mexidos e não salvos também pergunta; a pergunta de trocar de cota ou de mês, na página, já tirou a pendência antes
  const sujaRef = useRef(false);
  useEffect(() => {
    sujaRef.current = temMudancas;
    registrarPendencia(CHAVE_DA_PENDENCIA, temMudancas);
  }, [temMudancas]);
  useEffect(() => () => registrarPendencia(CHAVE_DA_PENDENCIA, false), []);
  const bloquear = useCallback(
    async () => (sujaRef.current ? !(await confirmar({ titulo: 'Sair sem salvar os dias?', texto: `Os dias de ${escolhidaRef.current?.servico ?? 'a cota'} têm mudanças que não foram salvas.`, verbo: 'Sair mesmo assim' })) : false),
    [confirmar],
  );
  useBlocker({ shouldBlockFn: bloquear, enableBeforeUnload: () => sujaRef.current });
  const [perguntando, setPerguntando] = useState<{ fazer: () => void } | null>(null);
  const [campoDoMes, setCampoDoMes] = useState(0);
  function pedirTroca(fazer: () => void) {
    if (temMudancas) setPerguntando({ fazer });
    else fazer();
  }
  const abrirCota = (servicoId: string | undefined) => void navigate({ search: (s) => ({ ...s, cota: servicoId }) });
  const escolherCota = (servicoId: string) => {
    if (servicoId === escolhida?.servicoId) return;
    pedirTroca(() => abrirCota(servicoId));
  };
  const trocarMes = (m: string) =>
    pedirTroca(() => {
      lembrarMes(m);
      void navigate({ search: (s) => ({ ...s, mes: m }) });
    });

  const { salvando: copiando, travar } = useTrava();
  // travada: dois cliques seguidos mandam um pedido só, e o botão fica apagado enquanto copia
  const copiar = travar(async () => {
    try {
      const { copiados, puladas } = await copiarCotas(eu.unidade.id, anterior, mes);
      atualizarCotas(queryClient);
      const deAntes = mesPorExtenso(anterior);
      const deFora = puladas === 1 ? '1 de serviço desativado ficou de fora' : `${puladas} de serviço desativado ficaram de fora`;
      let texto: string;
      if (copiados > 0) texto = `${copiados} ${copiados === 1 ? 'cota copiada' : 'cotas copiadas'} de ${deAntes}.${puladas > 0 ? ` ${deFora}.` : ''}`;
      // só diz o que ficou de fora: o mês pode ter outras cotas que o destino já tinha, então não afirma que "todas" são de serviço desativado
      else if (puladas > 0) texto = `Nenhuma cota copiada: ${deFora}. Reative o serviço na tela de Turnos para ${puladas === 1 ? 'copiá-la' : 'copiá-las'}.`;
      else texto = `Nenhuma cota nova: ${deAntes} não tem cotas, ou elas já estão em ${mesPorExtenso(mes)}.`;
      avisar({ texto });
    } catch (err) {
      avisar({ texto: mensagemDe(err), erro: true });
    }
  });

  async function remover(c: Cota & { id: string }) {
    if (!(await confirmar({ titulo: 'Remover a cota?', texto: `Cota de ${c.servico} de ${mesPorExtenso(mes)}.`, verbo: 'Remover', perigoso: true }))) return;
    try {
      await removerCota(c.id);
      atualizarCotas(queryClient);
      avisar({ texto: `Cota de ${c.servico} removida.` });
    } catch (err) {
      avisar({ texto: mensagemDe(err), erro: true });
    }
  }

  return (
    <Moldura
      titulo="Cotas"
      ajuda="cotas"
      aviso={<AvisoDeTrava assunto="cotas" unidadeId={eu.unidade.id} />}
      contexto={
        <>
          <Label htmlFor="cotas-mes" className="sr-only">Mês</Label>
          <CampoDeMes key={campoDoMes} id="cotas-mes" valor={mes} aoMudar={trocarMes} />
        </>
      }
      acaoPrincipal={
        <div className="flex flex-wrap gap-2">
          {!soConsulta && (
            <>
              <Button variant="secundario" disabled={copiando} onClick={() => void copiar()}>
                <Copy aria-hidden />
                {`Copiar cotas de ${nomeDoMes(anterior)}`}
              </Button>
              <ImportarPlanilha cadastro="cotas" rotulo="as cotas" soIcone={estreita} aoConcluir={() => atualizarCotas(queryClient)} />
            </>
          )}
          {/* quem só consulta também exporta (a planilha é de leitura) */}
          <ExportarCotas unidadeId={eu.unidade.id} mes={mes} cotas={cotas.data} abaixo={abaixo.data} soIcone={estreita} />
          {!soConsulta && (
            <Button onClick={() => setDialogo({})}>
              <Plus aria-hidden />
              Adicionar cota
            </Button>
          )}
        </div>
      }
    >
      <div ref={refDaLargura} className="grid gap-4">
        {cotas.isPending && <Espera />}
        {cotas.error && !cotas.data && <FalhaDeCarga mes={mesPorExtenso(mes)} frase={mensagemDe(cotas.error)} buscando={cotas.isFetching} aoTentar={() => void cotas.refetch()} />}
        {cotas.data && cotas.data.length === 0 && (
          <SemCotas
            mes={mesPorExtenso(mes)}
            mesAnterior={nomeDoMes(anterior)}
            motivo={soConsulta ? (travado ? `O ${travado.rotulo} ainda não lançou as cotas deste mês.` : 'Não há cotas neste mês.') : undefined}
            copiando={copiando}
            aoCopiar={() => void copiar()}
            aoAdicionar={() => setDialogo({})}
          />
        )}
        {/* sem cota própria no mês, as das unidades de baixo ainda se veem (e se exportam) */}
        {cotas.data && cotas.data.length === 0 && (abaixo.data?.length ?? 0) > 0 && (
          <div className="rounded-superficie border border-linha bg-superficie py-1">
            <CotasDeBaixo unidades={abaixo.data ?? []} aberto />
          </div>
        )}
        {cotas.data && cotas.data.length > 0 && (
          <div className={cn('grid items-start gap-4', estreita ? 'grid-cols-1' : media ? 'grid-cols-[minmax(16rem,18.75rem)_minmax(0,1fr)]' : 'grid-cols-[minmax(18.75rem,23.75rem)_minmax(0,1fr)]')}>
            {(!estreita || !escolhida) && (
              <ListaDasCotas cotas={cotas.data} escolhida={escolhida?.servicoId ?? null} aoEscolher={escolherCota} mes={mes} destino={soConsulta ? undefined : eu.unidade.sigla} rodape={<CotasDeBaixo unidades={abaixo.data ?? []} />} />
            )}
            {escolhida && (
              <DetalheDaCota
                key={`${mes}|${escolhida.servicoId}`}
                cota={escolhida}
                unidadeId={eu.unidade.id}
                soLeitura={soConsulta}
                comFeriados={!eu.soConsulta}
                estreita={estreita}
                media={media}
                aoEditar={() => setDialogo({ cota: escolhida })}
                aoRemover={() => escolhida.id !== null && void remover(escolhida as Cota & { id: string })}
                aoVoltar={() => pedirTroca(() => abrirCota(undefined))}
                aoMudarMudancas={setTemMudancas}
              />
            )}
          </div>
        )}

        {abaixo.error && <p role="alert" className="text-alerta">{mensagemDe(abaixo.error)}</p>}
      </div>

      {dialogo && (
        <CotaDialogo
          key={dialogo.cota?.id ?? 'nova'}
          unidadeId={eu.unidade.id}
          mes={mes}
          cota={dialogo.cota}
          proximaPrioridade={Math.max(0, ...(cotas.data ?? []).map((c) => c.prioridade)) + 1}
          aoFechar={(servicoId) => {
            const editada = dialogo.cota;
            setDialogo(null);
            // a cota editada trocou de serviço: a tela a acompanha
            if (editada && servicoId && servicoId !== editada.servicoId && editada.servicoId === escolhida?.servicoId) abrirCota(servicoId);
          }}
        />
      )}
      {perguntando && (
        <PerguntaDeDescarte
          servico={escolhida?.servico ?? ''}
          aoContinuar={() => {
            setPerguntando(null);
            // o campo do mês pode ter ficado no mês que se tentou: volta ao da tela
            setCampoDoMes((n) => n + 1);
          }}
          aoDescartar={() => {
            const { fazer } = perguntando;
            setPerguntando(null);
            // as mudanças foram descartadas: a navegação seguinte não é a "sair da tela" do bloqueio
            sujaRef.current = false;
            setTemMudancas(false);
            fazer();
          }}
        />
      )}
    </Moldura>
  );
}

function CotaDialogo({ unidadeId, mes, cota, proximaPrioridade, aoFechar }: { unidadeId: string; mes: string; cota?: Cota; proximaPrioridade: number; /** `servicoId`: o serviço gravado, quando a janela terminou em gravação */ aoFechar: (servicoId?: string) => void }) {
  const queryClient = useQueryClient();
  const descarte = useDescartarDigitado(() => aoFechar());
  const servicos = useQuery(consultaServicos(unidadeId));
  // cota só existe para serviço PJES ou diária; o da cota que se edita entra mesmo se foi desativado
  const opcoes = (servicos.data ?? []).filter((s) => s.tipo !== 'ordinario' && (s.ativo || s.id === cota?.servicoId));
  const [servicoId, setServicoId] = useState(cota?.servicoId ?? '');
  const [quantidade, setQuantidade] = useState(cota ? String(cota.quantidade) : '');
  const [prioridade, setPrioridade] = useState(String(cota?.prioridade ?? proximaPrioridade));
  // a cota nova nasce com a opção ligada (6.178): o que faltar escalar neste mês entra no mês seguinte
  const [acumula, setAcumula] = useState(cota?.acumula ?? true);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const escolhido = servicoId || opcoes[0]?.id || '';

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvando(true);
    const dados = { servicoId: escolhido, quantidade: Number(quantidade), prioridade: Number(prioridade), acumula };
    try {
      if (cota?.id) await editarCota(cota.id, dados);
      else await criarCota(unidadeId, { mes, ...dados });
      atualizarCotas(queryClient);
      aoFechar(dados.servicoId);
    } catch (err) {
      setErro(mensagemComCampo(err));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open onOpenChange={descarte.aoMudarAberto}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{cota ? 'Editar cota' : 'Adicionar cota'}</DialogTitle>
          <DialogDescription>Cota de {mesPorExtenso(mes)}. A prioridade 1 é preenchida primeiro.</DialogDescription>
        </DialogHeader>
        <form ref={descarte.ref} onSubmit={salvar} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="ct-servico">Serviço</Label>
            <Selecao id="ct-servico" value={escolhido} onChange={(e) => setServicoId(e.target.value)}>
              {opcoes.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </Selecao>
            {servicos.data && opcoes.length === 0 && <p className="text-xs text-alerta">Cadastre um serviço PJES ou diária na tela de Turnos.</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="ct-quantidade">Quantidade</Label>
              <Input id="ct-quantidade" type="number" min={1} max={10000} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} required />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ct-prioridade">Prioridade</Label>
              <Input id="ct-prioridade" type="number" min={1} max={1000} value={prioridade} onChange={(e) => setPrioridade(e.target.value)} required />
            </div>
          </div>
          <div className="grid gap-1">
            <label className="flex items-center gap-2 text-corpo">
              <Checkbox checked={acumula} aria-describedby="ct-acumula-apoio" onChange={(e) => setAcumula(e.target.checked)} />
              Acumula para o mês seguinte
            </label>
            <p id="ct-acumula-apoio" className="pl-7 text-apoio text-apagado">O que faltar escalar neste mês entra no mês seguinte.</p>
          </div>
          {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="submit" disabled={salvando || !escolhido}>Salvar</Button>
          </DialogFooter>
        </form>
        {descarte.confirmacao}
      </DialogContent>
    </Dialog>
  );
}
