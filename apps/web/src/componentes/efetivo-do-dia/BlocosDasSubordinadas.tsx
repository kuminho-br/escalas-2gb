import { useQueries, useQuery } from '@tanstack/react-query';
import type { EfetivoDaCorporacao } from 'contratos';
import { ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaArvoreDoEfetivo, consultaBlocoDoEfetivo } from '@/api/visualizacao';
import { Espera } from '@/componentes/resposta/Espera';
import { Checkbox } from '@/componentes/ui/checkbox';
import { TurnoDoDia } from '@/componentes/visualizacao/TurnoDoDia';
import { alternarMarca, blocosDaArvore, estadoDaMarca, unidadesDoPdf, type BlocosDaArvore, type NoDaArvore } from '@/lib/efetivo-subordinadas';
import { cn } from '@/lib/utils';

const VAZIO = new Set<string>();

/**
 * As unidades de baixo do Efetivo do dia (6.255) e a marca "entra no PDF" de cada uma: lê só a árvore (as unidades com as guarnições do dia de cada uma); o efetivo de cada bloco só é lido quando ele é aberto.
 * As marcas começam todas ligadas e valem para o dia e a unidade da tela.
 */
export function useSubordinadas(unidadeId: string | undefined, dia: string) {
  const arvore = useQuery({ ...consultaArvoreDoEfetivo(unidadeId ?? '', dia), enabled: Boolean(unidadeId) });
  const blocos = useMemo<BlocosDaArvore | null>(() => (arvore.data && unidadeId ? blocosDaArvore(arvore.data, unidadeId) : null), [arvore.data, unidadeId]);
  const chave = `${unidadeId}|${dia}`;
  const [tiradas, setTiradas] = useState<{ chave: string; set: Set<string> }>({ chave, set: VAZIO });
  // trocar de dia ou de unidade volta tudo a ligado
  const desmarcadas = tiradas.chave === chave ? tiradas.set : VAZIO;
  return {
    blocos,
    /** a árvore ainda vem: o botão do PDF espera (o pedido sairia sem as de baixo) */
    carregando: Boolean(unidadeId) && arvore.isPending,
    /** a unidade de cima entra no PDF se tem guarnição no dia de serviço (a mesma conta do servidor) */
    proprias: arvore.data?.proprias ?? 0,
    /** a conta confecciona na unidade: só ela vê a marca "entra no PDF" e o botão */
    podeGerarPdf: arvore.data?.podeGerarPdf ?? false,
    /** a unidade tem alguma de baixo (com ou sem guarnição no dia): só então a tela ganha os blocos e a marca do PDF */
    temSubordinadas: Boolean(blocos && (blocos.raizes.length > 0 || blocos.semGuarnicao.length > 0)),
    /** sem guarnição própria na unidade de cima, mas com guarnições nas de baixo: a tela abre direto nos blocos */
    comBlocos: Boolean(blocos && blocos.raizes.length > 0),
    desmarcadas,
    alternar: (no: NoDaArvore) => setTiradas({ chave, set: alternarMarca(no, desmarcadas) }),
    /** as unidades de baixo que entram no PDF, na ordem da tela */
    doPdf: blocos ? unidadesDoPdf(blocos.raizes, desmarcadas) : [],
  };
}

/** As unidades do bloco (ele e as de dentro) que têm guarnição no dia: as que o efetivo abre. */
const comGuarnicao = (n: NoDaArvore): NoDaArvore[] => [...(n.guarnicoes > 0 ? [n] : []), ...n.filhos.flatMap(comGuarnicao)];

/**
 * Os efetivos dos blocos já lidos (6.266): a lista "Motoristas do dia" junta a unidade da tela e os blocos abertos. Observa o cache das mesmas chaves do bloco, sem ler nada (`enabled: false`): a unidade fechada não é lida
 * por causa da lista, e a lista se refaz quando um bloco abre. `haFechados`: alguma unidade de baixo com guarnição ainda não foi lida.
 */
export function useEfetivosDosBlocos(blocos: BlocosDaArvore | null, dia: string): { efetivos: EfetivoDaCorporacao[]; haFechados: boolean } {
  const nos = useMemo(() => (blocos ? blocos.raizes.flatMap(comGuarnicao) : []), [blocos]);
  const leituras = useQueries({ queries: nos.map((n) => ({ ...consultaBlocoDoEfetivo(n.id, dia), enabled: false })) });
  const lidos = leituras.map((l) => l.data);
  const efetivos = useMemo(() => lidos.filter((d): d is EfetivoDaCorporacao => d !== undefined), [leituras.map((l) => l.dataUpdatedAt).join('|'), dia]);
  return { efetivos, haFechados: lidos.some((d) => d === undefined) };
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O efetivo de uma unidade de baixo, só para ler (o mesmo cartão de turno e guarnição da Visualização). Só existe com o bloco aberto: é ele que faz a leitura. */
function EfetivoDoBloco({ unidadeId, sigla, dia }: { unidadeId: string; sigla: string; dia: string }) {
  const dados = useQuery(consultaBlocoDoEfetivo(unidadeId, dia));
  if (dados.isPending) return <Espera />;
  if (dados.error) return <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>;
  const e: EfetivoDaCorporacao = dados.data;
  if (e.turnos.length === 0) return <p role="status" className="text-apagado">{`Nenhuma escala da ${sigla} está aberta para você neste dia.`}</p>;
  let cartoesAntes = 0;
  return (
    <div className="grid gap-4">
      {e.turnos.map((t) => {
        const primeiroCartao = cartoesAntes;
        cartoesAntes += t.guarnicoes.length;
        return <TurnoDoDia key={`${t.inicio}|${t.fim}|${t.letra}`} turno={t} dia={e.dia} primeiroCartao={primeiroCartao} />;
      })}
    </div>
  );
}

/** Um bloco: a marca do PDF (se a conta gera), a sigla com as guarnições do dia e a seta que abre. Aberto, mostra o efetivo da unidade e, dentro, os blocos das de baixo dela (fechados). */
function BlocoDaUnidade({ no, dia, marcavel, desmarcadas, aoAlternar }: { no: NoDaArvore; dia: string; marcavel: boolean; desmarcadas: Set<string>; aoAlternar: (no: NoDaArvore) => void }) {
  // só as unidades logo abaixo da pedida aparecem abertas; as de dentro abrem quando a pessoa abre
  const [aberto, setAberto] = useState(no.nivel === 1);
  const estado = estadoDaMarca(no, desmarcadas);
  return (
    <section aria-label={no.sigla} data-bloco-da-unidade={no.id} className={cn('rounded-superficie border border-linha bg-superficie', no.nivel > 1 && 'bg-fundo')}>
      <header className="flex items-center gap-2.5 px-3 py-2">
        {marcavel && (
          <Checkbox
            aria-label={`${no.sigla} entra no PDF`}
            checked={estado === 'marcado'}
            ref={(el) => {
              if (el) el.indeterminate = estado === 'parcial';
            }}
            onChange={() => aoAlternar(no)}
          />
        )}
        <button type="button" aria-expanded={aberto} onClick={() => setAberto((x) => !x)} className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-2 text-left">
          <ChevronRight aria-hidden className={cn('size-4 shrink-0 self-center transition-transform motion-reduce:transition-none', aberto && 'rotate-90')} strokeWidth={2} />
          <b className="font-cond text-bloco leading-tight font-semibold">{no.sigla}</b>
          {no.guarnicoes > 0 && <span className="text-apoio text-apagado">{plural(no.guarnicoes, 'guarnição', 'guarnições')}</span>}
        </button>
      </header>
      {aberto && (
        <div className="grid gap-4 px-3 pb-3">
          {no.guarnicoes > 0 && <EfetivoDoBloco unidadeId={no.id} sigla={no.sigla} dia={dia} />}
          {no.filhos.map((f) => (
            <BlocoDaUnidade key={f.id} no={f} dia={dia} marcavel={marcavel} desmarcadas={desmarcadas} aoAlternar={aoAlternar} />
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * Os blocos das unidades de baixo (6.255), um por unidade, uns dentro dos outros, só para ler (a meta, o "Adicionar guarnição" e o escalar ficam na tela de cada unidade). No fim, a linha das que não têm
 * nada no dia, sem bloco. \`marcavel\`: a conta gera PDF, então cada bloco tem a marca "entra no PDF".
 */
export function BlocosDasSubordinadas({ blocos, dia, marcavel, desmarcadas, aoAlternar }: { blocos: BlocosDaArvore; dia: string; marcavel: boolean; desmarcadas: Set<string>; aoAlternar: (no: NoDaArvore) => void }) {
  return (
    <section aria-label="Unidades de baixo" className="grid gap-3">
      {blocos.raizes.map((r) => (
        <BlocoDaUnidade key={r.id} no={r} dia={dia} marcavel={marcavel} desmarcadas={desmarcadas} aoAlternar={aoAlternar} />
      ))}
      {blocos.semGuarnicao.length > 0 && <p className="text-apoio text-apagado">Sem guarnição neste dia: {blocos.semGuarnicao.join(', ')}.</p>}
    </section>
  );
}
