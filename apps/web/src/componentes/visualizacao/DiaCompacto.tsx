import type { DiaDaEscala, FaixaDoDia, OcupanteDaVaga } from 'contratos';
import { cn } from '@/lib/utils';

const SEMANA_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
/** '07:00' -> '7h'; '07:30' -> '7h30' (o painel não leva o zero da frente, como no mockup). */
const hora = (hhmm: string) => {
  const [h, m] = hhmm.split(':');
  return `${Number(h)}h${m && m !== '00' ? m : ''}`;
};
const quem = (o: OcupanteDaVaga) => `${o.posto} ${o.nomeGuerra}`;

/** Uma linha do turno: a função, apagada, e quem está nela; sem ninguém, "Sem escalado". */
function Linha({ funcao, nome }: { funcao: string; nome: string | null }) {
  return (
    <div data-testid="linha-do-turno" className="grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-1.5 text-apoio leading-[22px]">
      <span className="break-words text-apagado">{funcao}</span>
      {nome ? <b className="font-cond text-corpo leading-[18px] font-semibold break-words">{nome}</b> : <b className="font-cond text-corpo leading-[18px] font-normal text-encaixe">Sem escalado</b>}
    </div>
  );
}

/**
 * Uma faixa do dia (decisões A, B e C da 6.160.1): "1º turno · 7h às 19h" e uma linha por pessoa, guarnição por guarnição. Com duas ou mais guarnições, o nome de cada uma vem antes das linhas
 * dela; com uma, não aparece (como no mockup). Quem está no turno sem posto entra no fim, com "Sem função". A permuta não ganha marca (o mockup não tem).
 */
function Faixa({ faixa, n }: { faixa: FaixaDoDia; n: number }) {
  const comNome = faixa.guarnicoes.length > 1;
  return (
    <div className="grid gap-1">
      <small className="text-[12px] leading-[22px] text-apagado">{`${n}º turno · ${hora(faixa.inicio)} às ${hora(faixa.fim)}`}</small>
      {faixa.guarnicoes.map((g) => (
        <div key={g.guarnicaoId} className="grid gap-1">
          {comNome && <small className="text-[12px] leading-[22px] font-semibold text-apagado">{g.nome}</small>}
          {g.funcoes.flatMap((f) => (f.ocupantes.length ? f.ocupantes.map((o) => <Linha key={`${f.funcaoId}-${o.alocacaoId}-${o.acumuloId ?? ''}`} funcao={f.funcao} nome={quem(o)} />) : [<Linha key={f.funcaoId} funcao={f.funcao} nome={null} />]))}
        </div>
      ))}
      {faixa.semPosto.map((o) => <Linha key={`sem-${o.alocacaoId}`} funcao="Sem função" nome={quem(o)} />)}
    </div>
  );
}

/**
 * O dia da escala aberta no painel compacto (6.160.1, o mockup aprovado em 09/12): o número (o feriado em alerta, com o nome embaixo) e o dia da semana curto, a barra, e as faixas do dia.
 * O fim de semana muda o fundo. As entrelinhas de 22 px são as que o mockup herda do corpo da página. Só leitura: as metas, os removidos, as faltas da guarnição e os controles do cartão da montagem não vêm. `indice` é o da entrada em cascata.
 */
export function DiaCompacto({ dia, indice }: { dia: DiaDaEscala; indice: number }) {
  const n = Number(dia.data.slice(8));
  const fds = dia.diaDaSemana === 0 || dia.diaDaSemana === 6;
  return (
    <section
      aria-label={`Dia ${n}`}
      data-fim-de-semana={fds ? '' : undefined}
      className={cn('grid grid-cols-[52px_6px_minmax(0,1fr)] gap-2.5 rounded-superficie border border-linha p-2.5 motion-safe:animate-chega', fds ? 'bg-passa' : 'bg-superficie')}
      style={{ animationDelay: `${Math.min(indice, 31) * 25}ms` }}
    >
      <div className="min-w-0">
        <b className={cn('block font-cond text-[32px] leading-none font-semibold', dia.feriado && 'text-alerta')}>{n}</b>
        <small className="block text-[12px] leading-[22px] text-apagado">{SEMANA_CURTA[dia.diaDaSemana]}</small>
        {dia.feriado && <small className="block text-[12px] leading-[22px] font-semibold break-words text-alerta">{dia.feriado}</small>}
      </div>
      <div aria-hidden className="self-stretch rounded-[3px] bg-linha" />
      <div className="grid min-w-0 content-start gap-2.5">
        {dia.faixas.map((f, i) => <Faixa key={`${f.inicio}-${f.fim}`} faixa={f} n={i + 1} />)}
      </div>
    </section>
  );
}
