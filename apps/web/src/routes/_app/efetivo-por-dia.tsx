import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Data, FRASE_DO_LIMITE_DO_PDF, type DesfazerDesativacao, type FuncaoNoEfetivo, type GuarnicaoNoEfetivo, type OpcaoDaVaga, type TrechoNoEfetivo } from 'contratos';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { consultaEfetivoDoDia, desativar, desfazerDesativacao, gravarMetaDoDia, voltarMetaAoPadrao } from '@/api/efetivo-do-dia';
import { CotasRestantes } from '@/componentes/CotasRestantes';
import { DarFuncao, useDarFuncao } from '@/componentes/dar-funcao/DarFuncao';
import { AdicionarGuarnicao } from '@/componentes/efetivo-por-dia/AdicionarGuarnicao';
import { AlocadosSemFuncao } from '@/componentes/efetivo-por-dia/AlocadosSemFuncao';
import { AlocacoesDoTrecho } from '@/componentes/efetivo-por-dia/AlocacoesDoTrecho';
import { CardDoEfetivo } from '@/componentes/efetivo-por-dia/CardDoEfetivo';
import { useAtalhosDoDia } from '@/lib/atalhos-do-dia';
import { medidorDoNavegador } from '@/lib/medida-do-texto';
import { arrumarPaineis } from '@/lib/paineis-do-efetivo';
import { cn } from '@/lib/utils';
import { useLarguraDe, useTelaLarga } from '@/lib/use-largura';
import { EscolherHorarioDaVaga } from '@/componentes/efetivo-por-dia/EscolherHorarioDaVaga';
import { SemEscala } from '@/componentes/efetivo-por-dia/SemEscala';
import type { VagaDaTela } from '@/componentes/escala-do-mes/CardDaGuarnicao';
import { EscolherMilitar } from '@/componentes/escala-do-mes/EscolherMilitar';
import { AvisoDesfazer } from '@/componentes/efetivo-por-dia/AvisoDesfazer';
import { ConfirmarVoltarAoPadrao } from '@/componentes/efetivo-por-dia/ConfirmarVoltarAoPadrao';
import { Desativadas } from '@/componentes/efetivo-por-dia/Desativadas';
import { DesativarGuarnicao } from '@/componentes/efetivo-por-dia/DesativarGuarnicao';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { GerarPdf } from '@/componentes/documento/GerarPdf';
import { BlocosDasSubordinadas, useSubordinadas } from '@/componentes/efetivo-do-dia/BlocosDasSubordinadas';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { guardarUltimoDia, janelaDoDia, ultimoDiaVisto } from '@/lib/efetivo';
import { passouDoLimite } from '@/lib/efetivo-subordinadas';
import { lembrarMes, mesLembrado } from '@/lib/mes-de-trabalho';
import { diaDaSemanaPorExtenso, hoje, mesAtual, somarDias } from '@/lib/meses';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { Vazio } from '@/componentes/resposta/Vazio';

export const Route = createFileRoute('/_app/efetivo-por-dia')({
  validateSearch: (s: Record<string, unknown>): { data?: string } => ({ data: typeof s.data === 'string' && Data.safeParse(s.data).success ? s.data : undefined }),
  component: EfetivoPorDia,
});

type VagaClicada = { g: GuarnicaoNoEfetivo; funcao: FuncaoNoEfetivo; trecho: TrechoNoEfetivo };

/** 6.287 (item 246): os atalhos do dia ficam desligados enquanto há um militar pego (o provedor do dar função diz quem). Não desenha nada. */
function AtalhosDoDia(props: { anterior(): void; seguinte(): void; abrirCalendario(): void }) {
  const { pego } = useDarFuncao();
  useAtalhosDoDia({ ...props, desligado: pego !== null });
  return null;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** A tela de trabalho do escalante: navegar pelos dias e escalar com a visão diária, atravessando todas as escalas da área. */
function EfetivoPorDia() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  // numa unidade só de consulta o dia se vê e não se altera: sem voltar ao padrão, adicionar, desativar, reativar, mover, escalar nem remover
  const soConsulta = eu.soConsulta;
  // sem data no endereço, abre no último dia visto nesta tela (guardado no navegador); sem ele, hoje. Com um mês lembrado (6.89), o último dia só vale se é desse mês; senão abre no dia 1 dele, ou em hoje quando ele é o atual
  const [inicial] = useState(() => {
    const ultimo = ultimoDiaVisto();
    const lembrado = mesLembrado();
    if (!lembrado) return ultimo ?? hoje();
    if (ultimo?.startsWith(lembrado)) return ultimo;
    return lembrado === mesAtual() ? hoje() : `${lembrado}-01`;
  });
  const data = busca.data ?? inicial;
  // o mês só é lembrado quando a pessoa troca de dia: abrir a tela (pelo menu ou por um link com ?data=) não grava, para não prender as outras telas num mês velho
  const primeiroDia = useRef(data);
  useEffect(() => {
    guardarUltimoDia(data);
    if (data !== primeiroDia.current) lembrarMes(data.slice(0, 7));
  }, [data]);
  const dados = useQuery(consultaEfetivoDoDia(eu.unidade.id, data));
  // 6.255: as unidades de baixo, em blocos só para ler; sem elas a tela é a de sempre
  const subordinadas = useSubordinadas(eu.unidade.id, data);
  const [adicionando, setAdicionando] = useState(false);
  const [desativando, setDesativando] = useState<GuarnicaoNoEfetivo | null>(null);
  const [voltando, setVoltando] = useState(false);
  // o que a última desativação tirou, para o "Desfazer" (some em 10 s, ao trocar de dia ou na próxima ação de meta)
  const [aviso, setAviso] = useState<{ texto: string; desfazer: DesfazerDesativacao } | null>(null);
  const [erroDoAviso, setErroDoAviso] = useState<string | null>(null);
  useEffect(() => {
    setAviso(null);
    setErroDoAviso(null);
  }, [data]);
  const limparAviso = () => {
    setAviso(null);
    setErroDoAviso(null);
  };
  // o erro de uma gravação feita num diálogo aparece no próprio diálogo (achado da revisão final)
  const [erroNoDialogo, setErroNoDialogo] = useState<string | null>(null);
  // escalar: a vaga clicada (e, quando ela cai em mais de uma escala, a escolhida); remover: o trecho ocupado clicado
  const [vaga, setVaga] = useState<VagaClicada | null>(null);
  const [opcao, setOpcao] = useState<OpcaoDaVaga | null>(null);
  const [ocupado, setOcupado] = useState<{ funcao: string; trecho: TrechoNoEfetivo } | null>(null);
  const fecharVaga = () => {
    setVaga(null);
    setOpcao(null);
  };
  const clicarVaga = (g: GuarnicaoNoEfetivo) => (funcao: FuncaoNoEfetivo, trecho: TrechoNoEfetivo) => {
    setVaga({ g, funcao, trecho });
    setOpcao(trecho.opcoes.length === 1 ? trecho.opcoes[0]! : null);
  };
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();
  const irPara = (d: string) => void navigate({ search: (s) => ({ ...s, data: d }) });
  // o Espaço foca o seletor do dia e abre o calendário; o navegador que não deixa abrir só fica com o campo focado
  const campoDaData = useRef<HTMLInputElement>(null);
  const abrirCalendario = () => {
    const campo = campoDaData.current;
    if (!campo) return;
    campo.focus();
    try {
      campo.showPicker?.();
    } catch {
      // sem permissão para abrir o calendário: o campo focado basta
    }
  };

  const voltarAoPadrao = travar(async () => {
    setErro(null);
    setErroNoDialogo(null);
    limparAviso();
    try {
      await voltarMetaAoPadrao(queryClient, eu.unidade.id, data);
      setVoltando(false);
    } catch (e) {
      setErroNoDialogo(mensagemDe(e));
    }
  });

  const e = dados.data;
  const janela = e ? janelaDoDia(e.guarnicoes) : null;
  // 6.281: a grade de cartões mede a própria largura; a tela estreita (< 640 px) tem uma coluna só
  const [refDaGrade, larguraDaGrade] = useLarguraDe<HTMLDivElement>();
  const telaLarga = useTelaLarga();
  const guarnicoesDaGrade = (e?.guarnicoes ?? []).filter((g) => !g.foraDaCota);
  // 6.287 (itens 245 e 247): a largura de cada placa vem do texto dela; a fonte da tela chega depois do primeiro desenho, e então se mede de novo
  const [fontesProntas, setFontesProntas] = useState(0);
  useEffect(() => {
    void document.fonts?.ready.then(() => setFontesProntas((n) => n + 1));
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const medir = useMemo(medidorDoNavegador, [fontesProntas]);
  const arrumacao = arrumarPaineis(guarnicoesDaGrade, janela, larguraDaGrade, !telaLarga, medir);
  // a meta do dia muda pela própria tela (decisão de 20/11/2026): subir, descer, adicionar e tirar gravam a lista do dia
  const naMeta = (e?.guarnicoes ?? []).filter((g) => g.ordem !== null).map((g) => g.guarnicaoId);
  const gravarMeta = travar(async (lista: string[], noDialogo = false) => {
    setErro(null);
    setErroNoDialogo(null);
    limparAviso();
    try {
      await gravarMetaDoDia(queryClient, eu.unidade.id, data, lista);
      setAdicionando(false);
    } catch (x) {
      (noDialogo ? setErroNoDialogo : setErro)(foiCancelado(x) ? null : mensagemDe(x));
    }
  });
  // 6.258: a guarnição fora da cota segue na meta mas não se desenha; subir e descer trocam com a vizinha que se vê (a posição dela na lista inteira é a que se grava)
  const escondidas = new Set((e?.guarnicoes ?? []).filter((g) => g.foraDaCota).map((g) => g.guarnicaoId));
  const vizinhaVisivel = (i: number, passo: -1 | 1) => {
    for (let j = i + passo; j >= 0 && j < naMeta.length; j += passo) if (!escondidas.has(naMeta[j]!)) return j;
    return -1;
  };
  const mover = (i: number, passo: -1 | 1) => {
    const j = vizinhaVisivel(i, passo);
    if (j < 0) return;
    const lista = [...naMeta];
    [lista[i], lista[j]] = [lista[j]!, lista[i]!];
    void gravarMeta(lista);
  };
  const desativarGuarnicao = travar(async (g: GuarnicaoNoEfetivo, noDialogo = false) => {
    setErro(null);
    setErroNoDialogo(null);
    limparAviso();
    try {
      const r = await desativar(queryClient, eu.unidade.id, data, g.guarnicaoId);
      setDesativando(null);
      setAviso({ texto: `${g.nome} desativada.`, desfazer: r.desfazer });
    } catch (x) {
      (noDialogo ? setErroNoDialogo : setErro)(foiCancelado(x) ? null : mensagemDe(x));
    }
  });
  const desfazerUltima = travar(async () => {
    if (!aviso) return;
    setErroDoAviso(null);
    try {
      await desfazerDesativacao(queryClient, eu.unidade.id, data, aviso.desfazer);
      limparAviso();
    } catch (x) {
      setErroDoAviso(foiCancelado(x) ? null : mensagemDe(x));
    }
  });
  const controlesDa = (g: GuarnicaoNoEfetivo) => {
    const i = naMeta.indexOf(g.guarnicaoId);
    if (i < 0) return undefined;
    return {
      aoMoverAntes: vizinhaVisivel(i, -1) >= 0 ? () => mover(i, -1) : undefined,
      aoMoverDepois: vizinhaVisivel(i, 1) >= 0 ? () => mover(i, 1) : undefined,
      // sem ninguém escalado no dia, desativa direto; com gente, pergunta
      aoDesativar: () => {
        setErroNoDialogo(null);
        if (g.alocados === 0) void desativarGuarnicao(g);
        else setDesativando(g);
      },
      salvando,
    };
  };
  // 6.255: o PDF da unidade de cima (se ela tem guarnição no dia) e das de baixo que seguem marcadas, na ordem da tela
  const paraOPdf = [...(subordinadas.proprias > 0 ? [eu.unidade.id] : []), ...subordinadas.doPdf];
  const corpo = (
    // 6.229: o "Gerar PDF" do dia é de quem confecciona; quem só consulta não o vê. 6.255: com unidades de baixo, o PDF junta a unidade (se tem guarnição) e as que estão marcadas, e o botão diz quantas
    <Moldura
      titulo="Efetivo do dia"
      ajuda="efetivo-por-dia"
      acaoPrincipal={
        soConsulta ? undefined : subordinadas.temSubordinadas && subordinadas.podeGerarPdf ? (
          <GerarPdf
            pedido={{ tipo: 'efetivo_do_dia', unidadeId: eu.unidade.id, dia: data, unidades: paraOPdf }}
            unidadeSigla={eu.unidade.sigla}
            quantas={paraOPdf.length}
            desligado={!e || paraOPdf.length === 0}
            motivoDesligado={passouDoLimite(paraOPdf.length) ? FRASE_DO_LIMITE_DO_PDF : undefined}
          />
        ) : (
          <GerarPdf pedido={{ tipo: 'efetivo_do_dia', unidadeId: eu.unidade.id, dia: data }} unidadeSigla={eu.unidade.sigla} desligado={!e || subordinadas.carregando} />
        )
      }
    >
      <AtalhosDoDia anterior={() => irPara(somarDias(data, -1))} seguinte={() => irPara(somarDias(data, 1))} abrirCalendario={abrirCalendario} />
      <div className="flex flex-wrap items-end gap-3">
        <Button type="button" variant="secundario" size="icon" aria-label="Dia anterior (←)" title="Dia anterior (←)" onClick={() => irPara(somarDias(data, -1))}>
          <ChevronLeft aria-hidden />
        </Button>
        <div className="grid gap-1.5">
          <Label htmlFor="ed-data">Dia</Label>
          <Input id="ed-data" ref={campoDaData} type="date" value={data} aria-label="Abrir o calendário (Espaço)" title="Abrir o calendário (Espaço)" onChange={(ev) => ev.target.value && irPara(ev.target.value)} className="w-44" />
        </div>
        <Button type="button" variant="secundario" size="icon" aria-label="Dia seguinte (→)" title="Dia seguinte (→)" onClick={() => irPara(somarDias(data, 1))}>
          <ChevronRight aria-hidden />
        </Button>
        <p className="text-sm text-apagado">{diaDaSemanaPorExtenso(data)}</p>
      </div>

      {dados.isPending && <Espera />}
      {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}
      {erro && <p role="alert" className="text-alerta">{erro}</p>}
      {e && (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="font-medium">
              Meta do dia: {e.meta.total === 0 ? 'nenhuma guarnição' : `${plural(e.meta.total, 'guarnição', 'guarnições')}, ${plural(e.meta.ativadas, 'ativada', 'ativadas')}`}
            </p>
            {e.meta.origem === 'dia' && <span className="rounded-full bg-pendencia-fundo px-2 py-0.5 text-xs font-medium text-pendencia">Meta alterada neste dia</span>}
            {!soConsulta && (
              <Button
                type="button"
                variant="secundario"
                size="sm"
                disabled={salvando || e.meta.origem === 'padrao'}
                onClick={() => {
                  setErroNoDialogo(null);
                  setVoltando(true);
                }}
              >
                Voltar ao padrão
              </Button>
            )}
          </div>
          <CotasRestantes cotas={e.cotas} />
          {/* 6.76: quem está sem função no dia, por turno; só quem pode escalar vê a faixa (é de onde se arrasta) */}
          {!soConsulta && <AlocadosSemFuncao grupos={e.semFuncao} data={data} />}
          {aviso && <AvisoDesfazer texto={aviso.texto} erro={erroDoAviso} salvando={salvando} aoDesfazer={() => void desfazerUltima()} aoSumir={limparAviso} />}
          {e.guarnicoes.length === 0 ? (
            // a unidade de cima sem guarnição própria, mas com as de baixo: a tela abre direto nos blocos, sem o "vazio"
            subordinadas.comBlocos || subordinadas.carregando ? null : <Vazio titulo="Nenhuma guarnição neste dia" frase="Nenhuma está na meta nem escalada." />
          ) : e.guarnicoes.every((g) => g.foraDaCota) ? (
            // 6.258 (item 204): todas as guarnições são de escala de cota fora da cota neste dia; elas seguem na meta, só não se desenham
            <Vazio titulo="Nenhuma guarnição neste dia" frase="Neste dia não há meta de cota para as escalas de cota." />
          ) : (
            // 6.281: os painéis ficam lado a lado, quantos couberem; o que precisa de mais espaço ocupa mais colunas e, se nem a grade toda basta, rola de lado. Sem a largura medida, como antes
            <div
              ref={refDaGrade}
              data-cards-do-efetivo
              className={cn('grid items-start gap-4', !arrumacao && 'grid-cols-1 lg:grid-cols-2')}
              style={arrumacao ? { gridTemplateColumns: `repeat(${arrumacao.colunas}, minmax(0, 1fr))`, gridAutoFlow: 'row dense' } : undefined}
            >
              {guarnicoesDaGrade.map((g) => (
                <CardDoEfetivo
                  key={g.guarnicaoId}
                  g={g}
                  janela={janela}
                  arrumacao={arrumacao?.paineis.get(g.guarnicaoId)}
                  acoes={soConsulta ? { soLeitura: true, aoIrParaODia: irPara } : { dar: { data }, aoClicarVaga: clicarVaga(g), aoClicarOcupado: (funcao, trecho) => setOcupado({ funcao: funcao.funcao, trecho }), aoIrParaODia: irPara }}
                  meta={soConsulta ? undefined : controlesDa(g)}
                />
              ))}
            </div>
          )}
          <Desativadas guarnicoes={e.desativadas} salvando={salvando} aoReativar={soConsulta ? undefined : (id) => void gravarMeta([...naMeta, id])} />
          {!soConsulta && (
            <div>
              <Button
                type="button"
                variant="secundario"
                disabled={salvando}
                onClick={() => {
                  setErroNoDialogo(null);
                  setAdicionando(true);
                }}
              >
                Adicionar guarnição
              </Button>
            </div>
          )}
          {/* 6.106: depois das guarnições, quem está no dia sem escala nem guarnição */}
          <SemEscala grupos={e.semEscala} aoIrParaODia={irPara} />
          {/* 6.255: as unidades de baixo, só para ler; a meta, o "Adicionar guarnição" e o escalar ficam na tela de cada uma */}
          {subordinadas.blocos && subordinadas.temSubordinadas && (
            <BlocosDasSubordinadas blocos={subordinadas.blocos} dia={data} marcavel={!soConsulta && subordinadas.podeGerarPdf} desmarcadas={subordinadas.desmarcadas} aoAlternar={subordinadas.alternar} />
          )}
          {vaga && !opcao && vaga.trecho.opcoes.length > 1 && <EscolherHorarioDaVaga opcoes={vaga.trecho.opcoes} aoEscolher={setOpcao} aoFechar={fecharVaga} />}
          {vaga && opcao && (
            <EscolherMilitar
              escalaId={opcao.escalaId}
              unidadeId={eu.unidade.id}
              vaga={{
                data, inicio: opcao.inicio, fim: opcao.fim, guarnicaoId: vaga.g.guarnicaoId, guarnicao: vaga.g.nome,
                funcaoId: vaga.funcao.funcaoId, funcao: vaga.funcao.funcao, cnhExigida: vaga.funcao.cnhExigida as VagaDaTela['cnhExigida'],
              }}
              aoFechar={fecharVaga}
            />
          )}
          {ocupado && <AlocacoesDoTrecho funcao={ocupado.funcao} trecho={ocupado.trecho} aoFechar={() => setOcupado(null)} />}
          {adicionando && (
            <AdicionarGuarnicao
              unidadeId={eu.unidade.id}
              data={data}
              naMeta={naMeta}
              salvando={salvando}
              erro={erroNoDialogo}
              aoEscolher={(id) => void gravarMeta([...naMeta, id], true)}
              aoFechar={() => setAdicionando(false)}
            />
          )}
          {desativando && (
            <DesativarGuarnicao nome={desativando.nome} salvando={salvando} erro={erroNoDialogo} aoDesativar={() => void desativarGuarnicao(desativando, true)} aoFechar={() => setDesativando(null)} />
          )}
          {voltando && <ConfirmarVoltarAoPadrao salvando={salvando} erro={erroNoDialogo} aoVoltar={() => void voltarAoPadrao()} aoFechar={() => setVoltando(false)} />}
        </>
      )}
    </Moldura>
  );
  // as alocações do trecho de quem está pego: "Ver alocações" abre o painel de antes (remover, ver os acúmulos), que o clique no trecho abria
  const alocacoesDe = (alocacaoId: string) => {
    for (const g of e?.guarnicoes ?? []) {
      for (const f of g.funcoes) {
        for (const linha of f.linhas) {
          const trecho = linha.find((t) => t.ocupante?.alocacoes.some((a) => a.alocacaoId === alocacaoId));
          if (trecho) return { funcao: f.funcao, trecho };
        }
      }
    }
    return null;
  };
  // quem pode escalar dá função arrastando (6.76); numa unidade só de consulta nada se arrasta
  return soConsulta ? (
    corpo
  ) : (
    <DarFuncao
      aoMudar={() => void dados.refetch()}
      barraExtra={(pego, cancelar) => {
        const dele = alocacoesDe(pego.alocacaoId);
        if (!dele) return null;
        return (
          <Button type="button" variant="secundario" size="sm" onClick={() => { cancelar(); setOcupado(dele); }}>
            Ver alocações
          </Button>
        );
      }}
    >
      {corpo}
    </DarFuncao>
  );
}
