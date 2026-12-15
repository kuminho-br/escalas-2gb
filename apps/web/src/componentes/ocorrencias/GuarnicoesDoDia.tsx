// As guarnições do dia (6.210.2): disponível, empenhada (cartão escuro, sem as cores dos estados das ocorrências) ou indisponível (tracejado, com o motivo). Quem está em
// cada uma vem da escala.
import type { CatalogosDeOcorrencias, GuarnicaoDoDia, Ocorrencia } from 'contratos';
import { Clock3, MessageCircle, Phone } from 'lucide-react';
import type { ReactNode } from 'react';
import { usePendentes } from '@/api/ocorrencias';
import { Button } from '@/componentes/ui/button';
import { cn } from '@/lib/utils';
import { atalhosDoTelefone, faseComHora, hora, tituloDe } from './formatos';
import { IconeDaViatura } from './pecas';
import { SeloNaoEnviado } from './SemSinal';

export const nomeDaGuarnicao = (g: { viatura: string | null; nome: string }) => g.viatura ?? g.nome;

export function contarGuarnicoes(guarnicoes: GuarnicaoDoDia[]) {
  const n = (tipo: GuarnicaoDoDia['situacao']['tipo']) => guarnicoes.filter((g) => g.situacao.tipo === tipo).length;
  return { disponivel: n('disponivel'), empenhada: n('empenhada'), indisponivel: n('indisponivel') };
}

/** "Guarnições agora": as três contagens, e o caminho para o painel quando não se está nele. */
export function ResumoDasGuarnicoes({ guarnicoes, children }: { guarnicoes: GuarnicaoDoDia[]; children?: ReactNode }) {
  const c = contarGuarnicoes(guarnicoes);
  const numero = 'ml-2 font-cond text-bloco leading-none font-bold text-tinta';
  return (
    <div role="group" aria-label="Guarnições agora" className="flex flex-wrap items-baseline gap-x-1.5 text-apoio text-apagado">
      <span className="mr-1 font-semibold text-tinta">Guarnições agora</span>{' '}
      <span className="whitespace-nowrap">
        <b className={cn(numero, 'text-aprovado')}>{c.disponivel}</b> disponíveis
      </span>{' '}
      <span className="whitespace-nowrap">
        <b className={numero}>{c.empenhada}</b> empenhadas
      </span>{' '}
      <span className="whitespace-nowrap">
        <b className={numero}>{c.indisponivel}</b> indisponíveis
      </span>{' '}
      {children}
    </div>
  );
}

/** A frase da baixa: o motivo, desde quando e a previsão. */
export const textoDaBaixa = (b: NonNullable<GuarnicaoDoDia['baixa']>) => `${b.motivo}, desde ${hora(b.desde)}.${b.previsaoDeVolta ? ` Volta prevista às ${hora(b.previsaoDeVolta)}.` : ''}`;

export function PainelDasGuarnicoes({ guarnicoes, ocorrencias, unidades, aoBaixar, aoVoltar, voltando }: {
  guarnicoes: GuarnicaoDoDia[];
  ocorrencias: Ocorrencia[];
  unidades: CatalogosDeOcorrencias['unidades'];
  aoBaixar: (g: GuarnicaoDoDia) => void;
  aoVoltar: (g: GuarnicaoDoDia) => void;
  voltando: (g: GuarnicaoDoDia) => boolean;
}) {
  // as SBs na ordem do catálogo; a que não estiver nele vai para o fim, pela sigla
  const ordem = (sigla: string) => {
    const i = unidades.findIndex((u) => u.sigla === sigla);
    return i < 0 ? unidades.length : i;
  };
  const siglas = [...new Set(guarnicoes.map((g) => g.unidadeSigla))].sort((a, b) => ordem(a) - ordem(b) || a.localeCompare(b, 'pt-BR', { numeric: true }));
  return (
    <div className="grid gap-4.5">
      {siglas.map((sigla) => (
        <section key={sigla} aria-label={sigla} className="grid gap-3 border-t border-linha pt-3.5 md:grid-cols-[6rem_minmax(0,1fr)] md:items-start">
          <h2 className="font-cond text-bloco leading-6 font-semibold">{sigla}</h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(14.5rem,1fr))] gap-2.5">
            {guarnicoes
              .filter((g) => g.unidadeSigla === sigla)
              .map((g) => (
                <CartaoDaGuarnicaoDoDia key={g.id} guarnicao={g} ocorrencias={ocorrencias} aoBaixar={aoBaixar} aoVoltar={aoVoltar} voltando={voltando(g)} />
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function CartaoDaGuarnicaoDoDia({ guarnicao: g, ocorrencias, aoBaixar, aoVoltar, voltando }: { guarnicao: GuarnicaoDoDia; ocorrencias: Ocorrencia[]; aoBaixar: (g: GuarnicaoDoDia) => void; aoVoltar: (g: GuarnicaoDoDia) => void; voltando: boolean }) {
  const viatura = nomeDaGuarnicao(g);
  const s = g.situacao;
  const escura = s.tipo === 'empenhada';
  const fora = s.tipo === 'indisponivel';
  const naoEnviada = usePendentes().guarnicoes.has(g.id);
  const daOcorrencia = s.tipo === 'empenhada' ? ocorrencias.find((o) => o.id === s.ocorrenciaId) : undefined;
  return (
    <li
      aria-label={viatura}
      data-situacao={s.tipo}
      className={cn('grid min-w-0 content-start gap-1.5 rounded-superficie border px-3 py-2.5', escura ? 'border-tinta bg-tinta text-superficie' : fora ? 'border-dashed border-encaixe bg-passa' : 'border-linha bg-superficie')}
    >
      <div className={cn('flex items-center gap-2', fora && 'text-apagado')}>
        <IconeDaViatura tipo={g.tipoViatura} />
        <b className="font-cond text-bloco leading-6 font-semibold">{viatura}</b>{' '}
        {naoEnviada && <SeloNaoEnviado />}
        <span className={cn('ml-auto text-apoio font-semibold', s.tipo === 'disponivel' && 'text-aprovado', escura && 'rounded-full bg-superficie px-2 py-px text-tinta')}>
          {s.tipo === 'disponivel' && <i aria-hidden className="mr-1.5 inline-block size-2 rounded-full bg-aprovado" />}
          {s.tipo === 'disponivel' ? 'Disponível' : escura ? 'Empenhada' : g.baixa ? 'Baixada' : 'Indisponível'}
        </span>
      </div>
      {s.tipo === 'empenhada' && (
        <>
          <p className="text-apoio">
            {daOcorrencia ? (
              <>
                <b>{tituloDe(daOcorrencia)}</b>, {daOcorrencia.municipio.nome}
              </>
            ) : (
              <b>{s.natureza}</b>
            )}
          </p>
          <p className="flex items-center gap-1.5 font-cond text-corpo font-semibold">
            <Clock3 aria-hidden className="size-3.5 shrink-0" />
            {faseComHora(s.fase, s.desde)}
          </p>
        </>
      )}
      {s.tipo === 'indisponivel' && <p className="text-apoio text-apagado">{g.baixa ? textoDaBaixa(g.baixa) : s.motivo}</p>}
      {g.baixa && g.podeBaixar && (
        <Button variant="secundario" size="sm" className="justify-self-start max-md:h-11" disabled={voltando} onClick={() => aoVoltar(g)}>
          Voltou ao serviço
        </Button>
      )}
      {s.tipo === 'disponivel' && g.podeBaixar && (
        <Button variant="link" size="sm" className="-ml-3 justify-self-start text-apoio max-md:h-11" aria-label={`Baixar a ${viatura}`} onClick={() => aoBaixar(g)}>
          Baixar
        </Button>
      )}
      {g.escalados.length > 0 && (
        <p className="flex flex-wrap gap-x-3 font-cond text-apoio font-semibold">
          {g.escalados.slice(0, 2).map((m) => (
            <span key={m.militarId}>
              {m.nome} <small className="ml-1 font-sans font-normal opacity-75">{m.funcao}</small>{' '}
            </span>
          ))}
          {g.escalados.length > 2 && <span className="font-normal opacity-75">e mais {g.escalados.length - 2}</span>}
        </p>
      )}
      {g.telefoneFuncional && (
        <div className={cn('mt-0.5 flex items-center gap-1 border-t pt-1.5', escura ? 'border-superficie/20' : 'border-linha')}>
          <a href={atalhosDoTelefone(g.telefoneFuncional).ligar} aria-label={`Ligar para a ${viatura}`} className="inline-flex min-h-8 items-center gap-1.5 rounded-controle px-1.5 text-apoio whitespace-nowrap max-md:min-h-11">
            <Phone aria-hidden className="size-3.5" />
            {g.telefoneFuncional}
          </a>
          <a href={atalhosDoTelefone(g.telefoneFuncional).mensagem} target="_blank" rel="noreferrer" aria-label={`Mandar mensagem para a ${viatura}`} className="ml-auto inline-grid size-8 place-items-center rounded-controle max-md:size-11">
            <MessageCircle aria-hidden className="size-3.5" />
          </a>
        </div>
      )}
    </li>
  );
}
