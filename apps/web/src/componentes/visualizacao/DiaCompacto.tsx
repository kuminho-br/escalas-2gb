import { nomeComAfastamento, type DiaDaEscala, type FaixaDoDia, type OcupanteDaVaga } from 'contratos';
import { cn } from '@/lib/utils';
import { anelDaCor } from '@/lib/cores';

const SEMANA_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
/** '07:00' -> '7h'; '07:30' -> '7h30' (o painel não leva o zero da frente, como no mockup). */
const hora = (hhmm: string) => {
  const [h, m] = hhmm.split(':');
  return `${Number(h)}h${m && m !== '00' ? m : ''}`;
};
/** O posto e o nome; quem manteve o serviço num afastamento leva o tipo entre parênteses (6.175.1). */
const quem = (o: OcupanteDaVaga) => nomeComAfastamento(`${o.posto} ${o.nomeGuerra}`, o.afastamento);

/**
 * Uma linha do turno: a função, apagada, e quem está nela; sem ninguém, "Sem escalado". `permuta`: quem está entrou por permuta, e a marca vem depois do nome (6.203). `servico`: só quando a faixa mistura serviços (o Pronto e o Saldo), o serviço de quem está nela,
 * com a cor cadastrada (revisão final da 6.160.1: sem isso, não se sabe quem é Saldo).
 */
function Linha({ funcao, nome, permuta, servico }: { funcao: string; nome: string | null; permuta?: boolean; servico?: { nome: string; cor: string } }) {
  return (
    <div data-testid="linha-do-turno" className="grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-1.5 text-apoio leading-[22px]">
      <span className="break-words text-apagado">{funcao}</span>
      {nome ? (
        <b className="font-cond text-corpo leading-[18px] font-semibold break-words">
          {nome}
          {permuta && <span className="ml-1.5 font-sans text-apoio leading-4 font-normal text-apagado">permuta</span>}
          {servico && (
            <span className="ml-1.5 inline-flex items-center gap-1 align-baseline font-sans text-apoio leading-4 font-normal whitespace-nowrap text-apagado">
              <i aria-hidden className="inline-block size-2 rounded-xs" style={{ background: servico.cor, ...anelDaCor(servico.cor) }} />
              {servico.nome}
            </span>
          )}
        </b>
      ) : (
        <b className="font-cond text-corpo leading-[18px] font-normal text-encaixe">Sem escalado</b>
      )}
    </div>
  );
}

/**
 * Uma faixa do dia (decisões A, B e C da 6.160.1): "1º turno · 7h às 19h" e uma linha por pessoa, guarnição por guarnição. Com duas ou mais guarnições, o nome de cada uma (com a viatura) vem
 * antes das linhas dela; com uma, não aparece (como no mockup). Quem está no turno sem posto entra no fim, com "Sem função".
 * "Sem escalado" só onde falta gente (6.203): a função opcional (mínimo 0) vazia não vem e, com "só os escalados no documento", nenhuma vazia; a guarnição sem linha some com o nome.
 */
function Faixa({ faixa, n, soEscalados }: { faixa: FaixaDoDia; n: number; soEscalados: boolean }) {
  const comNome = faixa.guarnicoes.length > 1;
  const guarnicoes = faixa.guarnicoes
    .map((g) => ({ ...g, funcoes: g.funcoes.filter((f) => f.ocupantes.length > 0 || (!soEscalados && f.minimo > 0)) }))
    .filter((g) => g.funcoes.length > 0);
  // a faixa que mistura serviços diz o de cada pessoa; com um só (o caso do mockup), não
  const mista = new Set(faixa.turnos.map((t) => t.servicoId)).size > 1;
  const servicoDe = (o: OcupanteDaVaga) => (mista ? { nome: o.servico.nome, cor: o.servico.cor } : undefined);
  return (
    <div className="grid gap-1">
      <small className="text-apoio leading-[22px] text-apagado">{`${n}º turno · ${hora(faixa.inicio)} às ${hora(faixa.fim)}`}</small>
      {guarnicoes.map((g) => (
        <div key={g.guarnicaoId} className="grid gap-1">
          {comNome && <small className="text-apoio leading-[22px] font-semibold text-apagado">{g.viatura ? `${g.nome} · ${g.viatura}` : g.nome}</small>}
          {g.funcoes.flatMap((f) =>
            f.ocupantes.length
              ? f.ocupantes.map((o) => <Linha key={`${f.funcaoId}-${o.alocacaoId}-${o.acumuloId ?? ''}`} funcao={f.funcao} nome={quem(o)} permuta={!!o.permuta} servico={servicoDe(o)} />)
              : [<Linha key={f.funcaoId} funcao={f.funcao} nome={null} />],
          )}
        </div>
      ))}
      {faixa.semPosto.map((o) => <Linha key={`sem-${o.alocacaoId}`} funcao="Sem função" nome={quem(o)} permuta={!!o.permuta} servico={servicoDe(o)} />)}
    </div>
  );
}

/**
 * O dia da escala aberta no painel compacto (6.160.1, o mockup aprovado em 09/12): o número (o feriado em alerta, com o nome embaixo) e o dia da semana curto, a barra, e as faixas do dia.
 * O fim de semana muda o fundo. As entrelinhas de 22 px são as que o mockup herda do corpo da página. Só leitura: as metas, os removidos, as faltas da guarnição e os controles do cartão da montagem não vêm. `indice` é o da entrada em cascata.
 */
export function DiaCompacto({ dia, indice, soEscalados = false }: { dia: DiaDaEscala; indice: number; /** o cadastro do documento pede "só os escalados" (6.203) */ soEscalados?: boolean }) {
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
        <b className={cn('block font-cond text-placa leading-none font-semibold', dia.feriado && 'text-alerta')}>{n}</b>
        <small className="block text-apoio leading-[22px] text-apagado">{SEMANA_CURTA[dia.diaDaSemana]}</small>
        {dia.feriado && <small className="block text-apoio leading-[22px] font-semibold break-words text-alerta">{dia.feriado}</small>}
      </div>
      <div aria-hidden className="self-stretch rounded-full bg-linha" />
      <div className="grid min-w-0 content-start gap-2.5">
        {dia.faixas.map((f, i) => <Faixa key={`${f.inicio}-${f.fim}`} faixa={f} n={i + 1} soEscalados={soEscalados} />)}
      </div>
    </section>
  );
}
