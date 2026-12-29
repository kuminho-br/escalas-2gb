import type { VisaoDoVoluntariado } from 'contratos';
import { diaDaSemana } from 'dominio';
import { horarioDoTurno } from '@/lib/horario';
import { cn } from '@/lib/utils';

const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** Uma célula da visão: um dia e uma faixa (o horário em "HH:MM"; o fim "24:00" é o fim do dia). */
export type CelulaDaVisao = { data: string; inicio: string; fim: string };

/** "2026-12-05" vira "05/12". */
export const diaEMes = (data: string): string => `${data.slice(8)}/${data.slice(5, 7)}`;

const livresPorExtenso = (n: number): string => `${n} ${n === 1 ? 'livre' : 'livres'}`;

/**
 * Uma célula: o número de livres, e só ele. O zero é o que se procura e fica no tom de alerta (`data-zero`); a célula escolhida leva o contorno do militar aberto na lista do Voluntariado
 * (`aria-pressed`). O nome diz o dia, o horário e a conta ("05/12, 8h às 20h: 3 livres").
 */
function Celula({ data, inicio, fim, n, escolhida, aoEscolher, className, horario }: CelulaDaVisao & { n: number; escolhida: boolean; aoEscolher: () => void; className?: string; horario?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={escolhida}
      aria-label={`${diaEMes(data)}, ${horarioDoTurno(inicio, fim)}: ${livresPorExtenso(n)}`}
      data-zero={n === 0 ? '' : undefined}
      onClick={aoEscolher}
      className={cn(
        'rounded-md border font-cond text-base font-semibold transition-colors',
        n === 0 ? 'border-transparent bg-alerta-fundo text-alerta hover:border-alerta' : 'border-transparent hover:bg-accent',
        escolhida && (n === 0 ? 'border-vinho-texto' : 'border-vinho-texto bg-vinho-texto/5'),
        className,
      )}
    >
      {horario && <span className="text-xs font-normal">{horarioDoTurno(inicio, fim)}</span>}
      <span>{n}</span>
    </button>
  );
}

/**
 * A Visão do mês (6.319): quantos voluntários estão livres em cada dia e faixa. No computador, uma tabela com uma coluna por faixa e uma linha por dia; no celular, cada dia é um bloco com as
 * faixas em linha. `soPjes` troca a contagem pela dos que têm o atributo "Voluntário PJES". Tocar numa célula chama `aoEscolher`; o que ela mostra (a lista) é da tela.
 */
export function VisaoDoMes({ visao, soPjes, escolhida, aoEscolher, celular }: {
  visao: VisaoDoVoluntariado;
  soPjes: boolean;
  escolhida: CelulaDaVisao | null;
  aoEscolher: (celula: CelulaDaVisao) => void;
  celular: boolean;
}) {
  const ehEscolhida = (data: string, f: { inicio: string; fim: string }) => escolhida?.data === data && escolhida.inicio === f.inicio && escolhida.fim === f.fim;
  const ehFimDeSemana = (data: string) => [0, 6].includes(diaDaSemana(data));
  const numeroDe = (d: VisaoDoVoluntariado['dias'][number], i: number) => (soPjes ? d.livresPjes : d.livres)[i] ?? 0;

  if (celular) {
    return (
      <div className="grid gap-2">
        {visao.dias.map((d) => (
          <div key={d.data} id={`vm-${d.data}`} data-dia-da-visao={d.data} className={cn('grid grid-cols-[3.5rem_1fr] items-center gap-x-2 rounded-md border border-linha p-1.5', ehFimDeSemana(d.data) && 'bg-realce/[0.03]')}>
            <span className="font-cond text-base font-semibold">
              {d.data.slice(8)}
              <span className="ml-1 text-xs font-normal text-apagado">{SEMANA[diaDaSemana(d.data)]}</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {visao.faixas.map((f, i) => (
                <Celula key={`${f.inicio}-${f.fim}`} data={d.data} inicio={f.inicio} fim={f.fim} n={numeroDe(d, i)} escolhida={ehEscolhida(d.data, f)} aoEscolher={() => aoEscolher({ data: d.data, ...f })} horario className="flex min-h-11 min-w-24 flex-1 items-baseline justify-between gap-2 px-2.5" />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <table className="w-full table-fixed border-collapse text-sm">
      <thead>
        <tr>
          <th scope="col" className="sticky top-[calc(var(--faixa)+3.5rem)] z-10 w-20 border-b border-linha bg-superficie px-2 py-2 text-left text-xs font-medium text-apagado">Dia</th>
          {visao.faixas.map((f) => (
            <th key={`${f.inicio}-${f.fim}`} scope="col" className="sticky top-[calc(var(--faixa)+3.5rem)] z-10 border-b border-linha bg-superficie px-1 py-2 text-center text-xs font-medium text-apagado">{horarioDoTurno(f.inicio, f.fim)}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {visao.dias.map((d) => (
          <tr key={d.data} id={`vm-${d.data}`} className={cn(ehFimDeSemana(d.data) && 'bg-realce/[0.03]')}>
            <th scope="row" className="border-b border-grade-linha px-2 py-1 text-left font-cond text-base font-semibold">
              <span>{d.data.slice(8)}</span>{' '}
              <span className="text-xs font-normal text-apagado">{SEMANA[diaDaSemana(d.data)]}</span>
            </th>
            {visao.faixas.map((f, i) => (
              <td key={`${f.inicio}-${f.fim}`} className="border-b border-grade-linha p-0.5">
                <Celula data={d.data} inicio={f.inicio} fim={f.fim} n={numeroDe(d, i)} escolhida={ehEscolhida(d.data, f)} aoEscolher={() => aoEscolher({ data: d.data, ...f })} className="h-9 w-full" />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
