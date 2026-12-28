import type { EscalaDosOficiais, ServicoDaRodada } from 'contratos';
import { cn } from '@/lib/utils';

interface Props {
  servico: ServicoDaRodada;
  aoMudar: (s: ServicoDaRodada) => void;
  /** O serviço lançado antes da escala (com vários, o primeiro) e a cota dele no mês; null se a escala não tem. Sem ele, só o Saldo se escolhe. */
  lancadoAntes: EscalaDosOficiais['lancadosAntes'][number] | null;
}

/**
 * "Escalar: <lançado antes> | Saldo": o serviço que os próximos cliques lançam (o nome do lançado antes vem do cadastro da escala). Com ele escolhido, diz quantos ainda restam na cota da unidade no mês; sem cota
 * cadastrada, avisa; com a cota acabada, o número fica âmbar e avisa (nada impede de lançar).
 */
export function SeletorDeServico({ servico, aoMudar, lancadoAntes }: Props) {
  const temJes = lancadoAntes !== null;
  const nome = lancadoAntes?.servico.nome ?? 'JES';
  const NOME = { jes: nome, saldo: 'Saldo' } as const;
  // 6.200: a sobra do mês que o seguinte já usou não resta mais
  const restam = !lancadoAntes || lancadoAntes.cota === null ? null : lancadoAntes.cota - lancadoAntes.usados - lancadoAntes.usadaPeloSeguinte;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex items-center gap-2">
        <span id="escalar-rotulo" className="text-corpo font-medium">Escalar:</span>
        <div role="radiogroup" aria-labelledby="escalar-rotulo" className="inline-flex overflow-hidden rounded-md border border-encaixe">
          {(['jes', 'saldo'] as const).map((s) => {
            const escolhido = servico === s;
            const desligado = s === 'jes' && !temJes;
            return (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={escolhido}
                disabled={desligado}
                title={desligado ? 'A escala não tem o serviço JES.' : undefined}
                onClick={() => aoMudar(s)}
                className={cn(
                  'h-9 min-w-16 px-3.5 text-corpo font-medium transition-colors focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta',
                  escolhido ? 'bg-tinta text-superficie' : 'bg-superficie text-tinta hover:bg-passa',
                  desligado && 'cursor-not-allowed bg-linha text-apagado hover:bg-linha',
                  s === 'saldo' && 'border-l border-encaixe',
                )}
              >
                {NOME[s]}
              </button>
            );
          })}
        </div>
      </div>
      {servico === 'jes' && temJes && (
        <p role="status" className="text-corpo">
          {restam === null ? (
            <span className="text-apagado">Sem cota de {nome} cadastrada no mês.</span>
          ) : (
            <>
              <span>{nome} restam </span>
              <b className={cn('font-cond text-nome font-semibold tabular-nums', restam <= 0 ? 'rounded bg-pendencia-fundo px-1.5 text-pendencia' : 'text-tinta')}>{Math.max(restam, 0)}</b>
              <span> de {lancadoAntes!.cota}</span>
              {restam <= 0 && <span className="ml-2 text-apoio font-medium text-pendencia">A cota de {nome} do mês acabou.</span>}
            </>
          )}
        </p>
      )}
    </div>
  );
}
