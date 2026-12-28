import { motoristasDoDia, TITULO_MOTORISTAS, type TurnoNaCorporacao } from 'contratos';
import { useMemo } from 'react';
import { horarioDoTurno } from '@/lib/horario';

/** O que a lista lê de cada efetivo: a sigla da unidade e os turnos (a página tem o da unidade da tela e os dos blocos abertos). */
export type EfetivoParaMotoristas = { unidadeSigla: string; turnos: TurnoNaCorporacao[] };

const COLUNAS = ['Horário', 'Militar', 'CNH', 'Guarnição', 'Função', 'SB'] as const;

/**
 * "Motoristas do dia" (6.266, item 235): no fim do Efetivo do dia, quem é do quadro de motoristas e está no efetivo, com o horário, a CNH e onde está, para saber de relance quem pode dirigir. A lista sai do que a
 * tela já leu (nenhuma consulta nova). `haFechados`: há unidades de baixo ainda fechadas, que não entram; a linha embaixo do título avisa. Sem motorista no dia, nada aparece: nem título, nem quadro vazio.
 * No celular, cada linha vira um cartão: o horário e o militar em cima, o resto embaixo.
 */
export function MotoristasDoDia({ efetivos, haFechados = false }: { efetivos: EfetivoParaMotoristas[]; haFechados?: boolean }) {
  const linhas = useMemo(() => motoristasDoDia(efetivos, horarioDoTurno), [efetivos]);
  if (linhas.length === 0) return null;
  return (
    <section aria-label={TITULO_MOTORISTAS} data-testid="motoristas-do-dia" className="grid gap-2.5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b-2 border-tinta pb-1.5">
        <h2 className="font-cond text-bloco leading-none font-bold">{TITULO_MOTORISTAS}</h2>
        <span className="ml-auto text-apoio text-apagado">{linhas.length === 1 ? '1 serviço' : `${linhas.length} serviços`}</span>
      </div>
      {haFechados && <p className="text-apoio text-apagado">Inclui as unidades abertas acima.</p>}
      <table className="w-full border-collapse text-corpo">
        <thead className="max-md:sr-only">
          <tr className="border-b border-linha text-left">
            {COLUNAS.map((c) => (
              <th key={c} scope="col" className="px-2 py-1.5 text-apoio font-medium text-apagado first:pl-0">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, i) => (
            <tr key={`${l.sb}|${l.horario}|${l.guarnicao}|${l.funcao}|${l.matricula}|${i}`} className="border-b border-linha max-md:grid max-md:grid-cols-[auto_1fr] max-md:gap-x-3 max-md:gap-y-0.5 max-md:py-2">
              <td className="px-2 py-2 whitespace-nowrap tabular-nums first:pl-0 max-md:p-0">{l.horario}</td>
              <td className="px-2 py-2 max-md:p-0">
                <b className="font-cond text-nome font-semibold">{l.militar}</b> <span className="text-apoio text-apagado">{l.matricula}</span>
              </td>
              <td className="px-2 py-2 whitespace-nowrap max-md:col-span-2 max-md:p-0 max-md:text-apoio max-md:text-apagado">
                <span className="md:hidden">CNH </span>{l.cnh}
              </td>
              <td className="px-2 py-2 max-md:col-span-2 max-md:p-0 max-md:text-apoio max-md:text-apagado">{l.guarnicao}</td>
              <td className="px-2 py-2 max-md:col-span-2 max-md:p-0 max-md:text-apoio max-md:text-apagado">{l.funcao}</td>
              <td className="px-2 py-2 whitespace-nowrap max-md:col-span-2 max-md:p-0 max-md:text-apoio max-md:text-apagado">{l.sb}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
