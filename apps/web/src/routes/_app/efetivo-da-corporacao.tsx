import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Data, FRASE_DO_LIMITE_DO_PDF, type EfetivoDaCorporacao } from 'contratos';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaUnidadesDaBusca } from '@/api/consulta';
import { consultaEfetivoDaCorporacao } from '@/api/visualizacao';
import { EscolherUnidade } from '@/componentes/EscolherUnidade';
import { GerarPdf } from '@/componentes/documento/GerarPdf';
import { BlocosDasSubordinadas, useEfetivosDosBlocos, useSubordinadas } from '@/componentes/efetivo-do-dia/BlocosDasSubordinadas';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Label } from '@/componentes/ui/label';
import { MotoristasDoDia } from '@/componentes/visualizacao/MotoristasDoDia';
import { PainelDoDocumento } from '@/componentes/visualizacao/PainelDoDocumento';
import { TurnoDoDia } from '@/componentes/visualizacao/TurnoDoDia';
import { montarArvore, todosOsNos } from '@/lib/arvore-de-unidades';
import { diaCurto, diaDeServicoEmCurso, diaPorExtenso, fimDoDiaDeServico, textoDoEstado } from '@/lib/efetivo-da-corporacao';
import { passouDoLimite } from '@/lib/efetivo-subordinadas';
import { somarDias } from '@/lib/meses';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/_app/efetivo-da-corporacao')({
  validateSearch: (s: Record<string, unknown>): { dia?: string; unidade?: string } => ({
    dia: typeof s.dia === 'string' && Data.safeParse(s.dia).success ? s.dia : undefined,
    unidade: typeof s.unidade === 'string' && s.unidade ? s.unidade : undefined,
  }),
  component: EfetivoDaCorporacaoTela,
});

const ROTULO = 'text-apoio leading-4 font-medium text-apagado';

/** As três contas de relance: guarnições ativadas, militares de serviço (cada pessoa uma vez só, mesmo no acúmulo) e, só quando existem, as vagas abertas. */
function contas(e: EfetivoDaCorporacao) {
  const cartoes = e.turnos.flatMap((t) => t.guarnicoes);
  const linhas = cartoes.flatMap((g) => g.linhas);
  return {
    ativadas: cartoes.filter((g) => g.ativada).length,
    militares: new Set(linhas.flatMap((l) => (l.vaga ? [] : [l.matricula]))).size,
    vagas: linhas.filter((l) => l.vaga).length,
  };
}

/** Os estilos da etiqueta da escala no pé, por estado: a prévia em âmbar e a retificação em alerta; as outras, a etiqueta de serviço de sempre. */
const estiloDaEtiquetaDoPe = (estado: EfetivoDaCorporacao['escalas'][number]['estado'], emRetificacao: boolean) =>
  estado === 'previa' ? 'border-transparent bg-pendencia-fundo font-semibold text-pendencia' : emRetificacao ? 'border-transparent bg-alerta-fundo font-semibold text-alerta' : undefined;

/**
 * Efetivo do dia (6.158): a foto do dia de serviço (das 08h de um dia às 08h do seguinte) de uma unidade, com todas as escalas que a conta pode ver juntas: um bloco por turno, um cartão por
 * guarnição, uma linha por função. Toda conta, só leitura. Abre na lotação da pessoa (sem ela, na primeira unidade da árvore) e no dia de serviço em curso; o dia e a unidade vão no endereço.
 */
function EfetivoDaCorporacaoTela() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  const emCurso = diaDeServicoEmCurso();
  const dia = busca.dia ?? emCurso;
  const unidades = useQuery(consultaUnidadesDaBusca);
  const primeira = useMemo(() => todosOsNos(montarArvore(unidades.data ?? [])).find((n) => !n.passagem)?.id, [unidades.data]);
  const unidadeId = busca.unidade ?? eu.lotacao?.id ?? primeira;
  const dados = useQuery({ ...consultaEfetivoDaCorporacao(unidadeId ?? '', dia), enabled: Boolean(unidadeId) });
  const e = dados.data;
  // 6.255: as unidades de baixo da unidade escolhida, em blocos; o PDF é de quem confecciona (o servidor confere), e a marca só aparece para essa conta
  const subordinadas = useSubordinadas(unidadeId, dia);
  const dosBlocos = useEfetivosDosBlocos(subordinadas.blocos, dia);
  // 6.266: a lista dos motoristas junta a unidade da tela e os blocos abertos; só a lê, não abre nenhum
  const paraOsMotoristas = useMemo(() => [...(e ? [e] : []), ...dosBlocos.efetivos], [e, dosBlocos.efetivos]);
  const geraPdf = !eu.soConsulta && subordinadas.podeGerarPdf;
  const paraOPdf = [...(subordinadas.proprias > 0 && unidadeId ? [unidadeId] : []), ...subordinadas.doPdf];
  const irPara = (d: string | undefined) => void navigate({ search: (s) => ({ ...s, dia: d }) });
  const fimDeSemana = [0, 6].includes(new Date(`${dia}T00:00:00Z`).getUTCDay());
  const previas = e?.escalas.filter((x) => x.estado === 'previa').length ?? 0;
  const c = e ? contas(e) : null;
  const vazio = e !== undefined && e.turnos.length === 0;
  let cartoesAntes = 0;

  const campos = (
    <>
      <div className="grid gap-1 max-md:min-w-32 max-md:flex-[1_1_9rem]">
        <Label htmlFor="ec-unidade" className={ROTULO}>Unidade</Label>
        <EscolherUnidade id="ec-unidade" rotulo="Unidade" unidades={unidades.data ?? []} valor={unidadeId ?? ''} aoEscolher={(id) => void navigate({ search: (s) => ({ ...s, unidade: id }) })} textoDoValor={e?.unidadeSigla ?? eu.lotacao?.sigla} className="max-md:w-full max-md:justify-between" />
      </div>
      <div className="relative grid gap-1 max-md:min-w-40 max-md:flex-[1.2_1_9.5rem]">
        <span id="ec-dia-rotulo" className={ROTULO}>Dia de serviço</span>
        <div className="flex items-center gap-2">
          <div role="group" aria-labelledby="ec-dia-rotulo" className="inline-flex h-(--altura-controle) items-stretch overflow-hidden rounded-controle border border-encaixe bg-superficie max-md:flex-1">
            <button type="button" aria-label="Dia anterior" onClick={() => irPara(somarDias(dia, -1))} className="grid w-(--altura-controle) place-items-center text-tinta hover:bg-passa max-md:w-9">
              <ChevronLeft aria-hidden className="size-4" />
            </button>
            <b className={cn('grid min-w-0 flex-1 place-items-center border-x border-linha px-2.5 text-center font-cond text-nome font-semibold md:min-w-37.5', fimDeSemana && 'text-vinho-texto')}>{diaCurto(dia).replace(/^./, (x) => x.toUpperCase())}</b>
            <button type="button" aria-label="Dia seguinte" onClick={() => irPara(somarDias(dia, 1))} className="grid w-(--altura-controle) place-items-center text-tinta hover:bg-passa max-md:w-9">
              <ChevronRight aria-hidden className="size-4" />
            </button>
          </div>
          {dia !== emCurso && (
            // no celular o "Hoje" sobe para a linha do rótulo, à direita: ao lado do dia ele espremeria o nome do dia
            <Button type="button" variant="link" className="text-vinho-texto max-md:absolute max-md:-top-1 max-md:right-0 max-md:h-6 max-md:px-0 max-md:text-apoio" onClick={() => irPara(undefined)}>
              Hoje
            </Button>
          )}
        </div>
      </div>
    </>
  );

  return (
    <Moldura
      titulo="Efetivo do dia"
      contexto={campos}
      classeDoContexto="max-md:w-full max-md:items-end"
      // 6.229: a lista dos PDFs deste dia; gerar é da Confecção
      acaoPrincipal={
        unidadeId ? (
          <>
            <PainelDoDocumento alvo={{ tipo: 'dia', unidadeId, dia }} unidadeSigla={e?.unidadeSigla ?? eu.lotacao?.sigla ?? ''} />
            {geraPdf && subordinadas.temSubordinadas && (
              <GerarPdf
                pedido={{ tipo: 'efetivo_do_dia', unidadeId, dia, unidades: paraOPdf }}
                unidadeSigla={e?.unidadeSigla ?? eu.lotacao?.sigla ?? ''}
                quantas={paraOPdf.length}
                desligado={!e || paraOPdf.length === 0}
                motivoDesligado={passouDoLimite(paraOPdf.length) ? FRASE_DO_LIMITE_DO_PDF : undefined}
              />
            )}
          </>
        ) : undefined
      }
    >
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-corpo">
        <span className="font-cond text-bloco leading-snug font-semibold">{diaPorExtenso(dia)}</span>
        <span className="text-apagado">{fimDoDiaDeServico(dia)}</span>
        {previas > 0 && !vazio && <Etiqueta tipo="falta" className="font-semibold">{previas === 1 ? 'Uma escala em prévia' : `${previas} escalas em prévia`}</Etiqueta>}
      </div>

      {(dados.isPending || (!unidadeId && unidades.isPending)) && <Espera />}
      {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}

      {e && vazio && !subordinadas.comBlocos && (
        <div role="status" className="grid gap-1.5 rounded-superficie border border-dashed border-encaixe px-5 py-7 text-center text-apagado">
          <b className="font-cond text-nome leading-tight font-semibold text-tinta">{`Nenhuma escala da ${e.unidadeSigla} está aberta para você neste dia.`}</b>
          <span>A prévia só aparece para a unidade e as de baixo; a publicada, para toda a corporação.</span>
        </div>
      )}

      {e && !vazio && c && (
        // o dia e a unidade na chave: ao trocar de dia, os cartões chegam de novo em cascata e a régua cresce outra vez
        <div key={`${e.unidadeId}|${e.dia}`} className="grid gap-4">
          <div data-testid="resumo-do-dia" className="flex flex-wrap gap-x-5.5 gap-y-1.5 text-corpo text-apagado">
            <span><ContaDoResumo n={c.ativadas} um="guarnição ativada" varios="guarnições ativadas" /></span>
            <span><ContaDoResumo n={c.militares} um="militar de serviço" varios="militares de serviço" /></span>
            {c.vagas > 0 && <span className="[&_b]:text-pendencia"><ContaDoResumo n={c.vagas} um="vaga aberta" varios="vagas abertas" /></span>}
          </div>
          {e.turnos.map((t) => {
            const primeiroCartao = cartoesAntes;
            cartoesAntes += t.guarnicoes.length;
            return <TurnoDoDia key={`${t.inicio}|${t.fim}|${t.letra}`} turno={t} dia={e.dia} primeiroCartao={primeiroCartao} />;
          })}
          <div data-testid="escalas-do-dia" className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-apoio text-apagado">
            <span>Escalas do dia:</span>
            {e.escalas.map((x) => (
              <Etiqueta key={x.escalaId} tipo="servico" cor={x.cor} className={estiloDaEtiquetaDoPe(x.estado, x.emRetificacao)}>
                {`${x.nome} · ${textoDoEstado(x.estado, x.emRetificacao)}`}
              </Etiqueta>
            ))}
          </div>
        </div>
      )}
      {/* 6.255: as unidades de baixo, em blocos só para ler, abaixo do efetivo da unidade escolhida */}
      {subordinadas.blocos && subordinadas.temSubordinadas && (
        <BlocosDasSubordinadas blocos={subordinadas.blocos} dia={dia} marcavel={geraPdf} desmarcadas={subordinadas.desmarcadas} aoAlternar={subordinadas.alternar} />
      )}
      {/* 6.266 (item 235): no fim do efetivo, quem é do quadro de motoristas; só entram as unidades já lidas */}
      <MotoristasDoDia efetivos={paraOsMotoristas} haFechados={dosBlocos.haFechados} />
    </Moldura>
  );
}

/** Uma conta do resumo: o número em destaque e o rótulo (no plural certo) logo depois. */
function ContaDoResumo({ n, um, varios }: { n: number; um: string; varios: string }) {
  return (
    <>
      <b className="font-cond text-bloco leading-none font-bold text-tinta">{n}</b> {n === 1 ? um : varios}
    </>
  );
}
