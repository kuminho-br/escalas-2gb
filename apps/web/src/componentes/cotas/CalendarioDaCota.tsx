import { useQuery, useQueryClient } from '@tanstack/react-query';
import { corLegivel } from '@/lib/cores';
import { mesPorExtenso, nomeDoMes, somarMeses, type Cota, type DiaDaCota } from 'contratos';
import { diaDaSemana, diasDoMes } from 'dominio';
import { Popover } from 'radix-ui';
import { useState } from 'react';
import { mensagemComCampo, mensagemDe } from '@/api/cliente';
import { atualizarCotas, consultaCotas, trocarDiasDaCota } from '@/api/cotas';
import { consultaFeriados } from '@/api/feriados';
import { Button } from '@/componentes/ui/button';
import { Contador } from '@/componentes/ui/contador';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { mesmaCota } from '@/lib/cotas';
import { useAviso } from '@/componentes/resposta/useAviso';
import { diaDaSemanaPorExtenso } from '@/lib/meses';
import { cn } from '@/lib/utils';

const SEMANA = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
type Rascunho = Record<string, { minimo: number; maximo: number | null }>;

const doRascunho = (dias: DiaDaCota[]): Rascunho => Object.fromEntries(dias.map((d) => [d.data, { minimo: d.minimo, maximo: d.maximo }]));
const paraLista = (r: Rascunho): DiaDaCota[] => Object.keys(r).sort().map((data) => ({ data, minimo: r[data]!.minimo, maximo: r[data]!.maximo }));
const igual = (a: DiaDaCota[], b: DiaDaCota[]) => JSON.stringify(a) === JSON.stringify(b);

/**
 * "Dias da cota" (6.81): um calendário pequeno e flutuante do mês. Cada dia mostra a meta (o mínimo de militares naquele dia); clicar num dia abre ali, embaixo da semana dele,
 * o "− n +" da meta e o máximo (opcional). O "−" até zero tira a meta e o máximo do dia. O que se muda fica no rascunho e só grava no "Salvar"; "Cancelar" desfaz, e fechar de outro jeito (clicar fora,
 * Esc) com mudança pergunta se descarta (6.207). Com erro, o calendário continua aberto com a frase do servidor. O "+" para quando a soma das metas chega à cota disponível, a do mês mais a sobra recebida do mês anterior (6.259); a soma que já passou dela (cópia do
 * mês anterior, cota reduzida ou sobra que encolheu depois) só deixa o "Metas" âmbar. O fim de semana e o feriado da unidade aparecem marcados.
 */
export function CalendarioDaCota({ unidadeId, cota }: { unidadeId: string; cota: Cota & { id: string } }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const [aberto, setAberto] = useState(false);
  const [rascunho, setRascunho] = useState<Rascunho>({});
  // os dias de quando o calendário abriu: "mudou" compara com eles, não com a lista da tela de agora (que pode se atualizar com o calendário aberto, e aí fechar sem mexer desfaria a gravação)
  const [aoAbrir, setAoAbrir] = useState<DiaDaCota[]>([]);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [situacao, setSituacao] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [copiando, setCopiando] = useState(false);
  // fechar com mudança: a pergunta toma o lugar dos botões, dentro do próprio calendário
  const [perguntando, setPerguntando] = useState(false);
  const feriados = useQuery({ ...consultaFeriados(unidadeId, Number(cota.mes.slice(0, 4))), enabled: aberto });
  const feriadoDe = new Map((feriados.data ?? []).map((f) => [f.data, f.descricao]));

  const lista = paraLista(rascunho);
  const mudou = !igual(lista, aoAbrir);
  const soma = lista.reduce((total, d) => total + d.minimo, 0);

  function aoMudarAberto(v: boolean) {
    if (v) {
      setRascunho(doRascunho(cota.dias));
      setAoAbrir(cota.dias);
      setEscolhido(null);
      setErro(null);
      setSituacao(null);
      setPerguntando(false);
      setAberto(true);
      return;
    }
    if (salvando) return;
    if (!mudou) {
      setAberto(false);
      return;
    }
    setPerguntando(true);
  }

  async function gravar() {
    setErro(null);
    setSalvando(true);
    try {
      const gravada = await trocarDiasDaCota(cota.id, lista);
      // a lista da tela já recebe a cota gravada: reabrir logo em seguida mostra os dias novos, sem esperar a lista voltar do servidor
      queryClient.setQueryData(consultaCotas(unidadeId, cota.mes).queryKey, (atual) => atual?.map((c) => (c.id === gravada.id ? gravada : c)));
      atualizarCotas(queryClient);
      avisar({ texto: `Dias da cota de ${cota.servico} salvos.` });
      setAberto(false);
    } catch (err) {
      setErro(mensagemComCampo(err));
    } finally {
      setSalvando(false);
    }
  }

  function mudarMeta(data: string, n: number) {
    setRascunho((atual) => {
      const { [data]: anterior, ...resto } = atual;
      if (n <= 0) return resto;
      // o máximo nunca fica abaixo da meta: subir a meta por cima dele leva o máximo junto
      const maximo = anterior?.maximo != null && anterior.maximo < n ? n : (anterior?.maximo ?? null);
      return { ...resto, [data]: { minimo: n, maximo } };
    });
  }

  /** Ao sair do campo: o máximo que ficou abaixo da meta (ou fora do que o servidor aceita) volta a ser a meta. */
  function acertarMaximo(data: string) {
    setRascunho((atual) => {
      const d = atual[data];
      if (!d || d.maximo === null || (Number.isInteger(d.maximo) && d.maximo >= d.minimo)) return atual;
      return { ...atual, [data]: { ...d, maximo: d.minimo } };
    });
  }

  function mudarMaximo(data: string, texto: string) {
    setRascunho((atual) => (atual[data] ? { ...atual, [data]: { ...atual[data]!, maximo: texto === '' ? null : Number(texto) } } : atual));
  }

  async function copiarDoMesAnterior() {
    const anterior = somarMeses(cota.mes, -1);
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
      const novos: Rascunho = {};
      let deFora = 0;
      let jaTinham = 0;
      for (const d of deAntes) {
        const data = `${cota.mes}-${d.data.slice(8, 10)}`;
        if (!existentes.has(data)) deFora++;
        else if (rascunho[data]) jaTinham++;
        else novos[data] = { minimo: d.minimo, maximo: d.maximo };
      }
      const copiados = Object.keys(novos).length;
      setRascunho((atual) => ({ ...novos, ...atual }));
      const partes = [
        copiados > 0 ? `${copiados} ${copiados === 1 ? 'dia copiado' : 'dias copiados'} de ${mesPorExtenso(anterior)}.` : `Nenhum dia novo: os dias de ${mesPorExtenso(anterior)} já têm meta aqui ou não existem em ${mesPorExtenso(cota.mes)}.`,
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
  while (celulas.length % 7 !== 0) celulas.push(null);
  const semanas = Array.from({ length: celulas.length / 7 }, (_, i) => celulas.slice(i * 7, i * 7 + 7));

  return (
    // modal: o clique fora não chega à página (a seta do mês ou o menu trocariam a tela junto com a pergunta, e o rascunho se perderia)
    <Popover.Root modal open={aberto} onOpenChange={aoMudarAberto}>
      <Popover.Trigger asChild>
        <Button type="button" size="sm" variant="secundario" aria-label={`Dias da cota de ${cota.servico}`}>
          Dias da cota
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={16}
          sticky="always"
          aria-label={`Dias da cota de ${cota.servico}`}
          onInteractOutside={(e) => salvando && e.preventDefault()}
          // com a pergunta na tela, o Esc volta à edição
          onEscapeKeyDown={(e) => {
            if (!perguntando) return;
            e.preventDefault();
            setPerguntando(false);
          }}
          className="z-50 grid max-h-(--radix-popover-content-available-height) w-[min(22rem,calc(100vw-2rem))] gap-3 overflow-y-auto rounded-controle border border-linha bg-superficie p-3 font-sans text-tinta shadow-por-cima"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div>
              <p className="font-cond text-nome font-semibold">{cota.servico}</p>
              <p className="text-apoio text-apagado">{mesPorExtenso(cota.mes)}</p>
            </div>
            <span className={cn('text-corpo font-medium', soma > cota.disponivel ? 'text-pendencia' : 'text-apagado')}>{`Metas: ${soma} de ${cota.disponivel}${cota.sobra ? ` (${cota.quantidade} do mês + ${cota.sobra.quantidade} de ${nomeDoMes(cota.sobra.mes)})` : ''}`}</span>
          </div>
          <Button type="button" size="sm" variant="secundario" disabled={copiando || salvando} onClick={() => void copiarDoMesAnterior()}>
            Copiar do mês anterior
          </Button>

          <div>
            <div aria-hidden className="grid grid-cols-7 pb-1 text-center text-apoio text-apagado">
              {SEMANA.map((s) => <span key={s}>{s}</span>)}
            </div>
            <div className="grid gap-1">
              {semanas.map((semana, i) => (
                <div key={i} className="grid gap-1">
                  <div className="grid grid-cols-7 gap-1">
                    {semana.map((data, j) => (data ? <Dia key={data} data={data} meta={rascunho[data]?.minimo ?? 0} cor={cota.cor} feriado={feriadoDe.get(data)} escolhido={escolhido === data} aoEscolher={() => setEscolhido((atual) => (atual === data ? null : data))} /> : <span key={`b${j}`} />))}
                  </div>
                  {escolhido && semana.includes(escolhido) && (
                    <ControleDoDia data={escolhido} dia={rascunho[escolhido]} falta={Math.max(0, cota.disponivel - soma)} feriado={feriadoDe.get(escolhido)} aoMudarMeta={(n) => mudarMeta(escolhido, n)} aoMudarMaximo={(t) => mudarMaximo(escolhido, t)} aoSairDoMaximo={() => acertarMaximo(escolhido)} />
                  )}
                </div>
              ))}
            </div>
          </div>

          {situacao && <p role="status" className="text-apoio text-apagado">{situacao}</p>}
          {erro && <p role="alert" className="text-apoio text-alerta">{erro}</p>}

          {/* o pé fica à vista com o mês rolado */}
          <div className="sticky -bottom-3 -mx-3 -mb-3 flex flex-wrap items-center justify-end gap-2 border-t border-linha bg-superficie px-3 py-2">
            {perguntando ? (
              <>
                <p role="status" className="mr-auto text-apoio font-medium">Descartar as mudanças dos dias?</p>
                <Button type="button" size="sm" variant="secundario" autoFocus onClick={() => setPerguntando(false)}>Continuar editando</Button>
                <Button type="button" size="sm" variant="perigoso" onClick={() => setAberto(false)}>Descartar</Button>
              </>
            ) : (
              <>
                <Button type="button" size="sm" variant="discreto" disabled={salvando} onClick={() => setAberto(false)}>Cancelar</Button>
                <Button type="button" size="sm" disabled={salvando || !mudou} onClick={() => void gravar()}>Salvar</Button>
              </>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Dia({ data, meta, cor, feriado, escolhido, aoEscolher }: { data: string; meta: number; cor: string; feriado: string | undefined; escolhido: boolean; aoEscolher: () => void }) {
  const n = Number(data.slice(8, 10));
  const fimDeSemana = [0, 6].includes(diaDaSemana(data));
  const nome = `Dia ${n}, ${diaDaSemanaPorExtenso(data)}${feriado ? `, feriado: ${feriado}` : ''}${meta > 0 ? `, meta ${meta}` : ''}`;
  return (
    <button
      type="button"
      aria-label={nome}
      aria-pressed={escolhido}
      title={feriado}
      onClick={aoEscolher}
      className={cn(
        'relative flex h-11 flex-col items-center justify-center rounded-controle border border-transparent text-corpo outline-none transition-colors hover:border-encaixe focus-visible:ring-2 focus-visible:ring-tinta',
        fimDeSemana && 'bg-passa',
        feriado && 'bg-alerta-fundo',
        escolhido && 'border-tinta',
      )}
    >
      <span aria-hidden className={cn(meta > 0 ? 'absolute top-0.5 left-1 text-xs' : '', feriado ? 'font-medium text-alerta' : meta > 0 ? 'text-apagado' : '')}>{n}</span>
      {meta > 0 && (
        <>
          <span aria-hidden className="font-cond text-nome font-semibold tabular-nums">{meta}</span>
          <span aria-hidden className="absolute inset-x-1.5 bottom-0.5 h-0.5 rounded-full" style={{ backgroundColor: corLegivel(cor).fundo }} />
        </>
      )}
    </button>
  );
}

/** O controle do dia escolhido, logo abaixo da semana dele: o "− n +" da meta e o máximo (que só existe com meta). */
function ControleDoDia({ data, dia, falta, feriado, aoMudarMeta, aoMudarMaximo, aoSairDoMaximo }: { data: string; dia: { minimo: number; maximo: number | null } | undefined; /** quanto a soma das metas ainda pode subir até a cota */ falta: number; feriado: string | undefined; aoMudarMeta: (n: number) => void; aoMudarMaximo: (texto: string) => void; aoSairDoMaximo: () => void }) {
  const n = Number(data.slice(8, 10));
  const meta = dia?.minimo ?? 0;
  return (
    <div className="grid gap-2 rounded-controle border border-linha bg-fundo p-2">
      <p className="text-apoio text-apagado">{`Dia ${n}, ${diaDaSemanaPorExtenso(data)}.${feriado ? ` Feriado: ${feriado}.` : ''}`}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Contador rotulo={`Meta do dia ${n}`} valor={meta} minimo={0} maximo={Math.min(10000, meta + falta)} aoMudar={aoMudarMeta} />
        <div className="flex items-center gap-2">
          <Label htmlFor={`maximo-${data}`} className="text-apoio text-apagado">Máximo</Label>
          <Input
            id={`maximo-${data}`}
            type="number"
            min={Math.max(1, meta)}
            max={10000}
            className="w-20"
            placeholder="sem limite"
            aria-label={`Máximo do dia ${n}`}
            disabled={meta === 0}
            value={dia?.maximo ?? ''}
            onChange={(e) => aoMudarMaximo(e.target.value)}
            onBlur={aoSairDoMaximo}
          />
        </div>
      </div>
      {falta === 0 && <p className="text-apoio text-pendencia">A soma das metas chegou à cota do mês.</p>}
    </div>
  );
}
