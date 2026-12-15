// O trilho dos horários da guarnição (6.210.2), a peça central: os pontos cheios são os horários marcados e o anel marca a fase de agora. O hospital só aparece para quem
// foi para lá. Deitado no detalhe; em pé no celular do chefe.
import type { EmpenhoDaOcorrencia, HorarioDaGuarnicao } from 'contratos';
import { cn } from '@/lib/utils';
import { hora, ROTULO_DO_HORARIO, ultimoMarcado } from './formatos';

type Passo = HorarioDaGuarnicao | 'acionada';
const PASSOS: Passo[] = ['acionada', 'saiu_do_quartel', 'chegou_ao_local', 'saiu_do_local', 'chegou_ao_hospital', 'saiu_do_hospital', 'chegou_no_zero'];
const CURTO: Record<Passo, string> = { acionada: 'Acionada', saiu_do_quartel: 'Saiu do quartel', chegou_ao_local: 'No local', saiu_do_local: 'Saiu do local', chegou_ao_hospital: 'No hospital', saiu_do_hospital: 'Saiu do hospital', chegou_no_zero: 'No zero' };

export function TrilhoDosHorarios({ empenho, emPe }: { empenho: EmpenhoDaOcorrencia; emPe?: boolean }) {
  const comHospital = !!(empenho.tempos.chegou_ao_hospital || empenho.tempos.saiu_do_hospital);
  const passos = PASSOS.filter((p) => comHospital || (p !== 'chegou_ao_hospital' && p !== 'saiu_do_hospital'));
  const quando = (p: Passo) => (p === 'acionada' ? empenho.empenhadaEm : empenho.tempos[p]);
  const atual: Passo = ultimoMarcado(empenho) ?? 'acionada';
  const viatura = empenho.guarnicao.viatura ?? empenho.guarnicao.nome;
  return (
    <ol aria-label={`Horários da ${viatura}`} className={emPe ? 'grid rounded-superficie border border-linha bg-superficie px-3 py-1.5' : 'grid auto-cols-fr grid-flow-col'}>
      {passos.map((p, i) => {
        const em = quando(p);
        const agora = p === atual && p !== 'chegou_no_zero';
        const ponto = <span aria-hidden className={cn('absolute size-3 rounded-full', emPe ? 'top-1/2 left-0.75 -mt-1.5' : 'top-0 left-1/2 -ml-1.5', em ? 'bg-tinta' : 'border-2 border-encaixe bg-superficie', agora && 'ring-2 ring-tinta ring-offset-2 ring-offset-superficie')} />;
        const fio = i > 0 && <span aria-hidden className={cn('absolute', emPe ? '-top-1/2 bottom-1/2 left-2 w-0.5' : 'top-1.25 right-1/2 -left-1/2 h-0.5', em ? 'bg-tinta' : 'bg-linha')} />;
        return (
          <li key={p} aria-current={agora ? 'step' : undefined} className={cn('relative', emPe ? 'flex min-h-9.5 items-center justify-between gap-2.5 pl-7' : 'grid justify-items-center gap-0.5 pt-4 text-center')}>
            {fio}
            {ponto}
            <span className={cn(emPe ? 'text-corpo' : 'min-h-9 text-apoio leading-4', agora ? 'font-semibold text-tinta' : em && emPe ? 'text-tinta' : 'text-apagado')}>{emPe ? (p === 'acionada' ? 'Acionada' : ROTULO_DO_HORARIO[p]) : CURTO[p]}</span>{' '}
            <b className={cn('font-cond tabular-nums', emPe ? 'text-nome' : 'text-apoio', em ? 'font-semibold' : 'font-normal text-encaixe')}>{em ? hora(em) : emPe ? '' : '·'}</b>
          </li>
        );
      })}
    </ol>
  );
}
