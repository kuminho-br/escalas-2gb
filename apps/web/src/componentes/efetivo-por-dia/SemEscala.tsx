import type { SemEscalaNoEfetivo } from 'contratos';
import { useId } from 'react';
import { Placa } from '@/componentes/Placa';
import { textoDaVinda } from '@/lib/efetivo';
import { ApagadoDeOntem } from './ApagadoDeOntem';
import { horaDoTurno, horarioDoTurno } from '@/lib/horario';

/**
 * O bloco "Sem escala" (6.106), depois das guarnições: um grupo por serviço sem escala e turno, e em cada linha a placa do militar com a seção dele. É só para ver: quem põe e tira é o painel
 * do dia da Grade. O turno que começou no dia anterior (6.133, item 139, forma B) fica no fim da lista, apagado como nos cartões: o grupo diz "do dia 6, até 07h" e cada militar é só a patente e o
 * nome; o clique leva ao dia em que o turno começou. O número do título conta só quem é do dia. Sem ninguém, o bloco não aparece.
 */
export function SemEscala({ grupos, aoIrParaODia }: { grupos: SemEscalaNoEfetivo[]; aoIrParaODia: (data: string) => void }) {
  const titulo = useId();
  if (grupos.length === 0) return null;
  const total = grupos.reduce((n, g) => n + (g.vemDoDia ? 0 : g.militares.length), 0);
  // os de hoje na ordem da API (por hora de início) e, depois deles, os que vêm de ontem
  const ordenados = [...grupos.filter((g) => !g.vemDoDia), ...grupos.filter((g) => g.vemDoDia)];
  return (
    <section aria-labelledby={titulo} className="grid gap-2 rounded-xl border border-linha bg-superficie p-3">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id={titulo} className="text-corpo font-semibold">Sem escala</h2>
        {total > 0 && <span className="rounded-full bg-passa px-2 text-apoio font-medium">{total}</span>}
      </header>
      <div className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))]">
        {ordenados.map((g) => {
          const vem = g.vemDoDia;
          const vinda = vem ? `${textoDaVinda(vem)}, até ${horaDoTurno(g.fim, true)}` : '';
          return (
            <div key={`${vem ?? ''}|${g.servico.id}|${g.inicio}|${g.militares[0]?.alocacaoId}`} data-grupo-sem-escala={g.servico.nome} className="grid content-start gap-1.5 p-1.5">
              <p className="flex flex-wrap items-baseline gap-x-2 font-cond text-sm font-semibold">
                <span className={vem ? 'font-medium text-ontem' : undefined}>{g.servico.nome}</span>
                <span className={vem ? 'font-normal text-ontem' : 'font-normal text-apagado'}>{vem ? `do dia ${Number(vem.slice(8))}, até ${horaDoTurno(g.fim, true)}` : horarioDoTurno(g.inicio, g.fim)}</span>
              </p>
              <ul className="grid gap-1.5">
                {g.militares.map((m) => (
                  <li key={m.alocacaoId}>
                    {vem ? (
                      <ApagadoDeOntem
                        patente={m.posto}
                        nome={m.nomeGuerra}
                        rotuloAcessivel={`${m.posto} ${m.nomeGuerra}, ${vinda}`}
                        dica={`${m.posto} ${m.nomeGuerra}, ${g.servico.nome}, ${vinda}. Toque para ver aquele dia.`}
                        aoClicar={() => aoIrParaODia(vem)}
                        className="min-h-8 py-1"
                      />
                    ) : (
                      <Placa
                        patente={m.posto}
                        nome={m.nomeGuerra}
                        servico={{ nome: g.servico.nome, cor: g.servico.cor }}
                        semNomeDoServico
                        dica={[`${m.posto} ${m.nomeGuerra}`, g.servico.nome, m.lotacao].filter(Boolean).join(', ')}
                        extra={m.lotacao || undefined}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
