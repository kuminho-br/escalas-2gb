// O andamento em linha do tempo (6.210.2), o mais novo primeiro. Um registro não se edita nem se apaga.
import type { AndamentoDaOcorrencia } from 'contratos';
import { diaDeServico } from 'dominio';
import { usePendentes } from '@/api/ocorrencias';
import { diaCurto, hora } from './formatos';
import { SeloNaoEnviado } from './SemSinal';

export function LinhaDoTempo({ andamentos, dia }: { andamentos: AndamentoDaOcorrencia[]; dia: string }) {
  const naoEnviados = usePendentes().andamentos;
  const novos = [...andamentos].sort((a, b) => Date.parse(b.quando) - Date.parse(a.quando));
  return (
    <ol className="grid">
      {novos.map((a, i) => {
        const doDia = diaDeServico(new Date(a.quando));
        const dados: [string, string | null][] = [
          ['Ações realizadas', a.acoes],
          ['Riscos que continuam', a.riscos],
          ['Apoio de outras instituições', a.apoio],
          ['Previsão', a.previsao],
          ['Reforço', a.precisaReforco ? 'Precisa de reforço' : null],
        ];
        return (
          <li key={a.id} className="relative pb-3.5 pl-5">
            <span aria-hidden className="absolute top-1.5 left-0 size-2.5 rounded-full bg-ambar" />
            {i < novos.length - 1 && <span aria-hidden className="absolute top-4 -bottom-1 left-1 w-0.5 bg-linha" />}
            <div className="flex flex-wrap items-baseline gap-x-2">
              <b className="font-cond text-nome font-bold">
                {doDia !== dia && `${diaCurto(doDia)} `}
                {hora(a.quando)}
              </b>
              <span className="text-apoio text-apagado">{a.registradoPor}</span>
              {naoEnviados.has(a.id) && <SeloNaoEnviado />}
            </div>
            {a.situacao && <p>{a.situacao}</p>}
            <dl className="mt-1.5 grid gap-1 text-apoio">
              {dados.filter(([, v]) => v).map(([r, v]) => (
                <div key={r} className="grid grid-cols-[minmax(0,10.5em)_minmax(0,1fr)] gap-2">
                  <dt className="text-apagado">{r}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </li>
        );
      })}
    </ol>
  );
}
