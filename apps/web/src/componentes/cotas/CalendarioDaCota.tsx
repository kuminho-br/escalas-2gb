import { useQuery, useQueryClient } from '@tanstack/react-query';
import { corLegivel } from '@/lib/cores';
import { mesPorExtenso, nomeDoMes, somarMeses, type Cota, type DiaDaCota } from 'contratos';
import { diaDaSemana, diasDoMes } from 'dominio';
import { Copy } from 'lucide-react';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaCotas } from '@/api/cotas';
import { consultaFeriados } from '@/api/feriados';
import { PainelDoDia } from '@/componentes/cotas/PainelDoDia';
import type { RascunhoDosDias } from '@/componentes/cotas/useRascunhoDosDias';
import { Button } from '@/componentes/ui/button';
import { mesmaCota } from '@/lib/cotas';
import { diaDaSemanaPorExtenso } from '@/lib/meses';
import { cn } from '@/lib/utils';

const SEMANA = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

/**
 * "Dias da cota" (6.81, fixo no detalhe da cota desde a 6.297): o calendário do mês. Cada dia mostra a meta (o mínimo de militares naquele dia); tocar num dia abre o painel dele (a meta com o
 * menos e o mais, o máximo, e a caixa "Sem cota neste dia"): ao lado, embaixo do calendário na tela média, ou como folha no celular. O que se muda fica no rascunho do detalhe e só grava
 * na barra "Salvar os dias". O "+" para quando a soma das metas chega à cota disponível, a do mês mais a sobra recebida do mês anterior (6.259); a soma que já passou dela (cópia do mês
 * anterior, cota reduzida ou sobra que encolheu depois) só deixa o "Metas" âmbar. O fim de semana e o feriado da unidade aparecem marcados; o dia mudado leva uma marca.
 * `soLeitura`: quem só consulta vê as metas e o painel só para ler, sem copiar. `comFeriados`: quem só consulta não tem acesso aos feriados da unidade.
 */
export function CalendarioDaCota({ unidadeId, cota, rascunho: r, soLeitura, comFeriados, estreita, media }: { unidadeId: string; cota: Cota; rascunho: RascunhoDosDias; soLeitura: boolean; comFeriados: boolean; estreita: boolean; media: boolean }) {
  const queryClient = useQueryClient();
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [situacao, setSituacao] = useState<string | null>(null);
  const [copiando, setCopiando] = useState(false);
  const feriados = useQuery({ ...consultaFeriados(unidadeId, Number(cota.mes.slice(0, 4))), enabled: comFeriados });
  const feriadoDe = new Map((feriados.data ?? []).map((f) => [f.data, f.descricao]));
  const anterior = somarMeses(cota.mes, -1);
  const soma = r.lista.reduce((total, d) => total + d.minimo, 0);
  const semMetas = r.lista.length === 0;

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
        setSituacao(`Nenhum dia para copiar: ${mesPorExtenso(anterior)} não tem dias com meta em ${cota.servico}.`);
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
        novos.length > 0 ? `${novos.length} ${novos.length === 1 ? 'dia copiado' : 'dias copiados'} de ${mesPorExtenso(anterior)}.` : `Nenhum dia novo: os dias de ${mesPorExtenso(anterior)} já têm meta aqui ou não existem em ${mesPorExtenso(cota.mes)}.`,
        deFora > 0 ? `${deFora} ${deFora === 1 ? 'ficou' : 'ficaram'} de fora: o dia não existe em ${mesPorExtenso(cota.mes)}.` : '',
        jaTinham > 0 ? `${jaTinham} já ${jaTinham === 1 ? 'tinha meta e ficou como estava' : 'tinham meta e ficaram como estavam'}.` : '',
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
      aoFechar={() => setEscolhido(null)}
      aoMudarMeta={(n) => r.mudarMeta(escolhido, n)}
      aoMudarMaximo={(t) => r.mudarMaximo(escolhido, t)}
      aoSairDoMaximo={() => r.acertarMaximo(escolhido)}
      aoMarcarSemCota={(sim) => r.marcarSemCota(escolhido, sim)}
    />
  );
  // no celular o painel sobe de baixo (fora da grade); na tela média, embaixo do calendário; na larga, ao lado
  const ladoALado = Boolean(escolhido) && !estreita && !media;

  return (
    <section aria-label={`Dias da cota de ${cota.servico}`} className="grid gap-3 px-4 py-3.5">
      <header className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <h3 className="font-cond text-bloco font-semibold">Dias da cota</h3>
        <span className={cn('mr-auto text-apoio', soma > cota.disponivel ? 'font-semibold text-pendencia' : soma === cota.disponivel && soma > 0 ? 'font-semibold text-tinta' : 'text-apagado')}>
          {`Metas: ${soma} de ${cota.disponivel}${cota.sobra ? ` (${cota.quantidade} do mês + ${cota.sobra.quantidade} de ${nomeDoMes(cota.sobra.mes)})` : ''}`}
        </span>
        {!soLeitura && (
          <Button type="button" size="sm" variant="secundario" disabled={copiando || r.salvando} onClick={() => void copiarDoMesAnterior()}>
            <Copy aria-hidden />
            {`Copiar dias de ${nomeDoMes(anterior)}`}
          </Button>
        )}
      </header>
      {semMetas && <p className="text-apoio text-apagado">{soLeitura ? 'Sem metas, a cota vale para qualquer dia do mês.' : 'Sem metas, a cota vale para qualquer dia do mês. Toque num dia para pôr uma meta.'}</p>}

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
                  aoEscolher={() => setEscolhido((atual) => (atual === data ? null : data))}
                />
              ) : (
                <span key={`b${i}`} />
              ),
            )}
          </div>
        </div>
        {ladoALado && painel}
      </div>
      {escolhido && !ladoALado && painel}

      {situacao && <p role="status" className="text-apoio text-apagado">{situacao}</p>}
      {erro && <p role="alert" className="text-apoio text-alerta">{erro}</p>}
    </section>
  );
}

function Dia({ data, dia, cor, feriado, escolhido, mudou, estreita, aoEscolher }: { data: string; dia: { minimo: number; maximo: number | null } | undefined; cor: string; feriado: string | undefined; escolhido: boolean; mudou: boolean; estreita: boolean; aoEscolher: () => void }) {
  const n = Number(data.slice(8, 10));
  const fimDeSemana = [0, 6].includes(diaDaSemana(data));
  const semCota = dia?.maximo === 0;
  const meta = semCota ? 0 : (dia?.minimo ?? 0);
  const nome = `Dia ${n}, ${diaDaSemanaPorExtenso(data)}${feriado ? `, feriado: ${feriado}` : ''}${semCota ? ', sem cota' : meta > 0 ? `, meta ${meta}` : ''}`;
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
        estreita ? 'h-11' : 'h-13',
        fimDeSemana && 'bg-passa',
        feriado && 'bg-alerta-fundo',
        escolhido && 'border-2 border-tinta',
      )}
      style={semCota ? { backgroundImage: 'repeating-linear-gradient(135deg, var(--color-passa) 0 5px, var(--color-superficie) 5px 10px)' } : undefined}
    >
      <span aria-hidden className={cn(meta > 0 ? 'absolute top-0.5 left-1.5 text-xs' : '', semCota ? 'text-apagado line-through' : feriado ? 'font-medium text-alerta' : meta > 0 ? 'text-apagado' : '')}>{n}</span>
      {meta > 0 && (
        <>
          <span aria-hidden className="font-cond text-bloco leading-none font-semibold tabular-nums">{meta}</span>
          <span aria-hidden className="absolute inset-x-2 bottom-1 h-0.5 rounded-full" style={{ backgroundColor: corLegivel(cor).fundo }} />
        </>
      )}
      {semCota && <span aria-hidden className="absolute inset-x-0 bottom-0.5 text-center text-xs leading-3 text-apagado">sem cota</span>}
      {mudou && <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-vinho" />}
    </button>
  );
}
