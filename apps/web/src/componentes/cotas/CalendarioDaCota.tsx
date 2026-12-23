import { useQuery, useQueryClient } from '@tanstack/react-query';
import { corLegivel } from '@/lib/cores';
import { mesPorExtenso, nomeDoMes, somarMeses, type Cota, type DiaDaCota } from 'contratos';
import { diaDaSemana, diasDoMes } from 'dominio';
import { Copy, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaCotas, escaladosNoDia } from '@/api/cotas';
import { consultaFeriados } from '@/api/feriados';
import { PainelDoDia } from '@/componentes/cotas/PainelDoDia';
import type { RascunhoDosDias } from '@/componentes/cotas/useRascunhoDosDias';
import { Button } from '@/componentes/ui/button';
import { mesmaCota } from '@/lib/cotas';
import { fraseDoDiaSemCotaComEscalados } from '@/lib/dia-sem-cota';
import { diaDaSemanaPorExtenso } from '@/lib/meses';
import { cn } from '@/lib/utils';

const SEMANA = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

/**
 * "Dias da cota" (6.81, fixo no detalhe da cota desde a 6.297): o calendário do mês. Cada dia mostra a reserva (o mínimo de militares naquele dia, que se chamava meta) numa marca embaixo do número do
 * dia, sem número: um traço por militar, na cor do serviço, e acima de 8 um número pequeno antes de quatro traços. O número exato fica no painel do dia, que se abre tocando no dia (a reserva com o
 * menos e o mais, o máximo, e a caixa "Sem cota neste dia"): ao lado, embaixo do calendário na tela média, ou como folha no celular. O que se muda fica no rascunho do detalhe e só grava
 * na barra "Salvar os dias". O "+" para quando a soma das reservas chega à cota disponível, a do mês mais a sobra recebida do mês anterior (6.259); a soma que já passou dela (cópia do mês
 * anterior, cota reduzida ou sobra que encolheu depois) só deixa o "Reservas" âmbar. O fim de semana e o feriado da unidade aparecem marcados, com a legenda embaixo do mês; o dia mudado leva uma marca.
 * `soLeitura`: quem só consulta vê as reservas e o painel só para ler, sem copiar. `comFeriados`: quem só consulta não tem acesso aos feriados da unidade.
 */
export function CalendarioDaCota({ unidadeId, cota, rascunho: r, soLeitura, comFeriados, estreita, media }: { unidadeId: string; cota: Cota; rascunho: RascunhoDosDias; soLeitura: boolean; comFeriados: boolean; estreita: boolean; media: boolean }) {
  const queryClient = useQueryClient();
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [situacao, setSituacao] = useState<string | null>(null);
  const [copiando, setCopiando] = useState(false);
  // "Sem cota neste dia" confere antes quem está escalado no dia: a frase da recusa (ou do erro) é do dia aberto
  const [recusa, setRecusa] = useState<{ data: string; texto: string } | null>(null);
  const [conferindo, setConferindo] = useState(false);
  const feriados = useQuery({ ...consultaFeriados(unidadeId, Number(cota.mes.slice(0, 4))), enabled: comFeriados });
  const feriadoDe = new Map((feriados.data ?? []).map((f) => [f.data, f.descricao]));
  const anterior = somarMeses(cota.mes, -1);
  const soma = r.lista.reduce((total, d) => total + d.minimo, 0);
  const semMetas = r.lista.length === 0;
  // a cota sem nada a distribuir (quantidade 0 e sem sobra, item 260) não tem o que reservar; o dia sem cota continua valendo
  const semNadaAReservar = cota.disponivel === 0;

  /** Marcar confere antes quem está escalado no dia (6.296): com gente, a caixa não marca e o painel diz quem; desmarcar e o dia que já estava salvo como sem cota não conferem. */
  async function marcarSemCota(data: string, sim: boolean) {
    setRecusa(null);
    if (!sim || r.eraSemCota(data) || cota.id === null) {
      r.marcarSemCota(data, sim);
      return;
    }
    setConferindo(true);
    try {
      const { servico, nomes } = await escaladosNoDia(cota.id, data);
      if (nomes.length > 0) setRecusa({ data, texto: fraseDoDiaSemCotaComEscalados(servico, nomes) });
      else r.marcarSemCota(data, true);
    } catch (err) {
      setRecusa({ data, texto: mensagemDe(err) });
    } finally {
      setConferindo(false);
    }
  }

  async function copiarDoMesAnterior() {
    setErro(null);
    setSituacao(null);
    setCopiando(true);
    try {
      const cotas = await queryClient.fetchQuery(consultaCotas(unidadeId, anterior));
      // a cota do mês anterior se acha pela chave: o JES de cima e o próprio são o mesmo serviço para a cota (6.218)
      // (a do próprio serviço vem antes: com duas na mesma chave, dado de antes da 6.211, vale a que já era a desta)
      const deAntes = (cotas.find((c) => c.servicoId === cota.servicoId) ?? cotas.find((c) => mesmaCota(c, cota)))?.dias ?? [];
      if (deAntes.length === 0) {
        setSituacao(`Nenhum dia para copiar: ${mesPorExtenso(anterior)} não tem dias com reserva em ${cota.servico}.`);
        return;
      }
      // o dia 31 de um mês de 30 dias não existe: fica de fora. O dia que já tem meta aqui não é trocado.
      const existentes = new Set(diasDoMes(cota.mes));
      const novos: DiaDaCota[] = [];
      let deFora = 0;
      let jaTinham = 0;
      for (const d of deAntes) {
        const data = `${cota.mes}-${d.data.slice(8, 10)}`;
        if (!existentes.has(data)) deFora++;
        else if (r.rascunho[data]) jaTinham++;
        else novos.push({ ...d, data });
      }
      r.copiarDias(novos);
      const partes = [
        novos.length > 0 ? `${novos.length} ${novos.length === 1 ? 'dia copiado' : 'dias copiados'} de ${mesPorExtenso(anterior)}.` : `Nenhum dia novo: os dias de ${mesPorExtenso(anterior)} já têm reserva aqui ou não existem em ${mesPorExtenso(cota.mes)}.`,
        deFora > 0 ? `${deFora} ${deFora === 1 ? 'ficou' : 'ficaram'} de fora: o dia não existe em ${mesPorExtenso(cota.mes)}.` : '',
        jaTinham > 0 ? `${jaTinham} já ${jaTinham === 1 ? 'tinha reserva e ficou como estava' : 'tinham reserva e ficaram como estavam'}.` : '',
      ];
      setSituacao(partes.filter(Boolean).join(' '));
    } catch (err) {
      setErro(mensagemDe(err));
    } finally {
      setCopiando(false);
    }
  }

  // a grade do mês, de segunda a domingo: os brancos antes do dia 1 e as semanas em linhas de sete
  const dias = diasDoMes(cota.mes);
  const brancos = dias[0] ? (diaDaSemana(dias[0]) + 6) % 7 : 0;
  const celulas: (string | null)[] = [...Array<null>(brancos).fill(null), ...dias];
  const painel = escolhido && (
    <PainelDoDia
      data={escolhido}
      dia={r.rascunho[escolhido]}
      falta={Math.max(0, cota.disponivel - soma)}
      feriado={feriadoDe.get(escolhido)}
      soLeitura={soLeitura}
      folha={estreita}
      recusa={recusa?.data === escolhido ? recusa.texto : null}
      conferindo={conferindo}
      aoFechar={() => { setEscolhido(null); setRecusa(null); }}
      aoMudarMeta={(n) => r.mudarMeta(escolhido, n)}
      aoMudarMaximo={(t) => r.mudarMaximo(escolhido, t)}
      aoSairDoMaximo={() => r.acertarMaximo(escolhido)}
      aoMarcarSemCota={(sim) => void marcarSemCota(escolhido, sim)}
    />
  );
  // no celular o painel sobe de baixo (fora da grade); na tela média, embaixo do calendário; na larga, ao lado
  const ladoALado = Boolean(escolhido) && !estreita && !media;

  return (
    <section aria-label={`Dias da cota de ${cota.servico}`} className={cn('grid gap-3 px-4 py-3.5', estreita && escolhido && 'pb-64')}>
      <header className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <h3 className="font-cond text-bloco font-semibold">Dias da cota</h3>
        <span className={cn('mr-auto text-apoio', soma > cota.disponivel ? 'font-semibold text-pendencia' : soma === cota.disponivel && soma > 0 ? 'font-semibold text-tinta' : 'text-apagado')}>
          {`Reservas: ${soma} de ${cota.disponivel}${cota.sobra ? ` (${cota.quantidade} do mês + ${cota.sobra.quantidade} de ${nomeDoMes(cota.sobra.mes)})` : ''}`}
        </span>
        {!soLeitura && !semNadaAReservar && (
          <Button type="button" size="sm" variant="secundario" disabled={copiando || r.salvando} onClick={() => void copiarDoMesAnterior()}>
            <Copy aria-hidden />
            {`Copiar dias de ${nomeDoMes(anterior)}`}
          </Button>
        )}
      </header>
      {semNadaAReservar && (
        <p className="flex items-start gap-2.5 rounded-controle bg-pendencia-fundo px-3 py-2.5 text-apoio text-pendencia">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
          {`Esta cota tem 0 do mês e nenhuma sobra de ${nomeDoMes(anterior)}: não há o que reservar nos dias.`}
        </p>
      )}
      {semMetas && !semNadaAReservar && <p className="text-apoio text-apagado">{soLeitura ? 'Sem reservas, a cota vale para qualquer dia do mês.' : 'Sem reservas, a cota vale para qualquer dia do mês. Toque num dia para reservar militares nele ou tirá-lo da cota.'}</p>}

      <div className={cn('grid items-start gap-3.5', ladoALado ? 'grid-cols-[minmax(0,1fr)_15.625rem]' : 'grid-cols-1')}>
        <div>
          <div aria-hidden className="grid grid-cols-7 pb-1 text-center text-xs text-apagado">
            {SEMANA.map((s) => <span key={s}>{s}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {celulas.map((data, i) =>
              data ? (
                <Dia
                  key={data}
                  data={data}
                  dia={r.rascunho[data]}
                  cor={cota.cor}
                  feriado={feriadoDe.get(data)}
                  escolhido={escolhido === data}
                  mudou={r.mudou(data)}
                  estreita={estreita}
                  aoEscolher={() => { setRecusa(null); setEscolhido((atual) => (atual === data ? null : data)); }}
                />
              ) : (
                <span key={`b${i}`} />
              ),
            )}
          </div>
          <Legenda cor={cota.cor} />
        </div>
        {ladoALado && painel}
      </div>
      {escolhido && !ladoALado && painel}

      {situacao && <p role="status" className="text-apoio text-apagado">{situacao}</p>}
      {erro && <p role="alert" className="text-apoio text-alerta">{erro}</p>}
    </section>
  );
}

/** O sem cota do dia (6.296): listrado, igual na célula e na legenda. */
const LISTRADO = 'repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-linha) 60%, var(--color-superficie)) 0 5px, var(--color-superficie) 5px 10px)';

/**
 * A marca da reserva na célula do dia (emenda de 22/12): um traço por militar, na cor do serviço, até 8; acima de 8, o número pequeno (10 px, na cor do serviço) antes de quatro traços. Fica
 * embaixo do número do dia, que não muda de lugar nem de tamanho. É só desenho: o rótulo do botão e o painel do dia dizem o número. `solta`: sem posição própria (a legenda).
 */
function MarcaDaReserva({ reserva, cor, estreita = false, solta = false }: { reserva: number; cor: string; estreita?: boolean; solta?: boolean }) {
  const muitos = reserva > 8;
  const fundo = corLegivel(cor).fundo;
  return (
    <span aria-hidden className={cn('pointer-events-none flex h-2.75 flex-nowrap justify-center gap-0.5 overflow-hidden', muitos ? 'items-center' : 'items-end', !solta && cn('absolute', estreita ? 'right-0.75 bottom-1.25 left-0.75' : 'right-1.5 bottom-1.5 left-1.5'))}>
      {/* o número pequeno é de 10 px (9 no celular), menor que qualquer tamanho do estilo: vai à mão, como a emenda pediu */}
      {muitos && <em className="mr-0.5 leading-none font-semibold not-italic" style={{ color: fundo, fontSize: estreita ? 9 : 10 }}>{reserva}</em>}
      {Array.from({ length: muitos ? 4 : reserva }, (_, i) => (
        <i key={i} data-traco className={cn('block rounded-xs', estreita ? 'h-2 w-0.5' : 'h-2.25 w-0.75')} style={{ backgroundColor: fundo }} />
      ))}
    </span>
  );
}

/** A legenda embaixo do mês: a marca da reserva, o dia sem cota, o fim de semana e o feriado. */
function Legenda({ cor }: { cor: string }) {
  const caixa = 'inline-block h-3 w-4 rounded-xs border border-linha';
  return (
    <p data-legenda aria-hidden className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-apagado">
      <span className="inline-flex items-center gap-1.5">
        <MarcaDaReserva reserva={3} cor={cor} solta />
        reserva do dia, um traço por militar
      </span>
      <span className="inline-flex items-center gap-1.5"><i className={caixa} style={{ backgroundImage: LISTRADO }} />sem cota</span>
      <span className="inline-flex items-center gap-1.5"><i className={cn(caixa, 'bg-passa')} />fim de semana</span>
      <span className="inline-flex items-center gap-1.5"><i className={cn(caixa, 'bg-alerta-fundo')} />feriado</span>
    </p>
  );
}

function Dia({ data, dia, cor, feriado, escolhido, mudou, estreita, aoEscolher }: { data: string; dia: { minimo: number; maximo: number | null } | undefined; cor: string; feriado: string | undefined; escolhido: boolean; mudou: boolean; estreita: boolean; aoEscolher: () => void }) {
  const n = Number(data.slice(8, 10));
  const fimDeSemana = [0, 6].includes(diaDaSemana(data));
  const semCota = dia?.maximo === 0;
  const reserva = semCota ? 0 : (dia?.minimo ?? 0);
  const nome = `Dia ${n}, ${diaDaSemanaPorExtenso(data)}${feriado ? `, feriado: ${feriado}` : ''}${semCota ? ', sem cota' : reserva > 0 ? `, reserva de ${reserva}` : ''}`;
  return (
    <button
      type="button"
      aria-label={nome}
      aria-pressed={escolhido}
      data-mudou={mudou ? '' : undefined}
      title={feriado}
      onClick={aoEscolher}
      className={cn(
        'relative flex flex-col items-center justify-center rounded-controle border border-transparent text-corpo outline-none transition-colors hover:border-encaixe focus-visible:ring-2 focus-visible:ring-tinta',
        estreita ? 'h-12.5' : 'h-13',
        fimDeSemana && 'bg-passa',
        feriado && 'bg-alerta-fundo',
        escolhido && 'border-2 border-tinta',
      )}
      style={semCota ? { backgroundImage: LISTRADO } : undefined}
    >
      {/* o número do dia fica sempre no meio, do mesmo tamanho, com ou sem reserva */}
      <span aria-hidden className={cn('leading-none', estreita ? '-translate-y-1' : '-translate-y-0.5', reserva > 0 && 'font-semibold', semCota ? 'text-apagado line-through decoration-2' : feriado && 'text-alerta')}>{n}</span>
      {reserva > 0 && <MarcaDaReserva reserva={reserva} cor={cor} estreita={estreita} />}
      {mudou && <span aria-hidden className={cn('absolute rounded-full bg-vinho', estreita ? 'top-1 right-1 size-1.5' : 'top-1.25 right-1.25 size-1.75')} />}
    </button>
  );
}
