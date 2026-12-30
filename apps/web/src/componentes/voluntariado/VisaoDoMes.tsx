import type { VisaoDoVoluntariado } from 'contratos';
import { diaDaSemana } from 'dominio';
import { horarioDoTurno } from '@/lib/horario';
import { CLASSE_DO_TOM, faixasDosTons, tomDe, type Tom } from '@/lib/tons-da-visao';
import { cn } from '@/lib/utils';

const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const minutosDe = (hora: string): number => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
const hh = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}h`;

/** Uma célula da visão: um dia e uma faixa (o horário em "HH:MM"; o fim "24:00" é o fim do dia). */
export type CelulaDaVisao = { data: string; inicio: string; fim: string };

/** "2026-12-05" vira "05/12". */
export const diaEMes = (data: string): string => `${data.slice(8)}/${data.slice(5, 7)}`;

const livresPorExtenso = (n: number): string => `${n} ${n === 1 ? 'livre' : 'livres'}`;

/**
 * Um bloco da barra do dia: a cor é o tom da concentração de livres (`data-tom`), em largura pela duração. O número vai dentro quando o bloco tem largura para dois algarismos (consulta de
 * contêiner: o próprio bloco é o contêiner); senão, só a dica e o nome o dizem ("05/12, 8h às 20h: 3 livres"). O 0 fica no alerta (`data-zero`); o escolhido leva o contorno e `aria-pressed`.
 */
function Bloco({ data, inicio, fim, n, tom, escolhido, aoEscolher, alto }: CelulaDaVisao & { n: number; tom: Tom; escolhido: boolean; aoEscolher: () => void; alto: boolean }) {
  const nome = `${diaEMes(data)}, ${horarioDoTurno(inicio, fim)}: ${livresPorExtenso(n)}`;
  return (
    <button
      type="button"
      aria-pressed={escolhido}
      aria-label={nome}
      title={nome}
      data-tom={tom}
      data-zero={n === 0 ? '' : undefined}
      onClick={aoEscolher}
      style={{ flex: minutosDe(fim) - minutosDe(inicio) }}
      className={cn(
        // o vão entre os blocos (o cartão do dia aparece) e o fio de cada um: a divisória tem de se ver entre dois blocos do mesmo tom, senão a barra vira um bloco só
        '@container relative flex min-w-0 items-center justify-center rounded-sm border border-tinta/25 font-cond font-semibold hover:[filter:brightness(0.92)] focus-visible:z-10',
        // no computador o bloco é estreito (o 2º GB tem seis por dia): o número é pequeno para caber; no celular a barra é larga e o toque é alto
        alto ? 'min-h-11 text-sm' : 'min-h-7 text-xs',
        CLASSE_DO_TOM[tom],
        escolhido && 'z-10 outline-2 outline-offset-1 outline-tinta',
      )}
    >
      {/* o número cabe quando o bloco tem largura para os algarismos dele: um (de 0 a 9, o 0 inclusive) ou dois */}
      <span className={n < 10 ? '@max-[0.625rem]:hidden' : '@max-[1rem]:hidden'}>{n}</span>
    </button>
  );
}

/**
 * A Visão do mês (6.319, 6.323): um calendário do mês, no molde do calendário do militar. Cada dia é um cartão com o número e a barra do dia, cortada nos horários das seções (os blocos em largura pela
 * duração), e cada bloco tem a cor da concentração de livres daquele dia e horário (do próprio mês: três tons, de 1 ao maior número). No computador são sete colunas (domingo a sábado); no celular, os
 * dias ficam um embaixo do outro, sob a régua dos cortes parada no topo. A legenda traz as faixas dos tons e o 0. `soPjes` troca a contagem pela dos que têm o atributo "Voluntário PJES" (e refaz as
 * cores e a legenda). Tocar num bloco chama `aoEscolher`; o que ele mostra (a lista dos livres) é da tela.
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
  const numerosDe = (d: VisaoDoVoluntariado['dias'][number]) => (soPjes ? d.livresPjes : d.livres);
  // o maior número do mês na visão (com a chave, o dos PJES) reparte os três tons
  const max = Math.max(0, ...visao.dias.flatMap(numerosDe));
  // os cortes do dia, para a régua do celular: as pontas das faixas (o último, a meia-noite do dia seguinte, é "00h")
  const cortes = [...new Set(visao.faixas.flatMap((f) => [minutosDe(f.inicio), minutosDe(f.fim)]))].sort((a, b) => a - b);
  const brancos = visao.dias[0] ? diaDaSemana(visao.dias[0].data) : 0;
  // os rótulos da régua: o que se encostaria no anterior (menos de ~9% do dia, uns 25 px no celular: o corte de 7h e o de 8h) vai para uma segunda linha; só se a segunda também estiver ocupada some
  const ultimoDaLinha: Record<1 | 2, number | null> = { 1: null, 2: null };
  const rotulos = cortes.flatMap((c, i) => {
    const posicao = c / 1440;
    const linha = ([1, 2] as const).find((l) => ultimoDaLinha[l] === null || posicao - ultimoDaLinha[l]! >= 0.09);
    if (!linha) return [];
    ultimoDaLinha[linha] = posicao;
    return [{ c, i, linha }];
  });
  const duasLinhas = rotulos.some((r) => r.linha === 2);

  return (
    <div className="grid gap-3">
      {/* só no celular: a régua dos cortes, parada no topo da rolagem, com as mesmas colunas e bordas das linhas dos dias (no computador, o horário de cada bloco está na dica e no nome) */}
      {celular && (
        <div aria-hidden className="sticky top-[calc(var(--faixa)+3.5rem)] z-10 grid gap-1 bg-superficie">
          <div className="grid grid-cols-[3.5rem_1fr] gap-x-2 rounded-md border border-transparent p-1.5">
            <span />
            <div data-regua-dos-cortes className={cn('relative text-xs text-apagado', duasLinhas ? 'h-8' : 'h-4')}>
              {rotulos.map(({ c, i, linha }) => {
                // as pontas ficam na borda da barra; os do meio, centrados no corte
                const ultimo = i === cortes.length - 1;
                return (
                  <span key={c} data-linha-da-regua={linha} className={cn('absolute', linha === 2 && 'top-4', i > 0 && !ultimo && '-translate-x-1/2')} style={ultimo ? { right: 0 } : { left: `${(c / 1440) * 100}%` }}>{hh(c % 1440)}</span>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div role="group" aria-label="Calendário da visão do mês" data-disposicao={celular ? 'linhas' : 'calendario'} className={cn(celular ? 'grid gap-2' : 'grid grid-cols-7 gap-2')}>
        {!celular && SEMANA.map((s) => <span key={s} aria-hidden className="text-center text-xs text-apagado">{s}</span>)}
        {!celular && Array.from({ length: brancos }, (_, i) => <span key={`b${i}`} data-branco aria-hidden />)}
        {visao.dias.map((d) => {
          const numeros = numerosDe(d);
          return (
            <div
              key={d.data}
              id={`vm-${d.data}`}
              data-dia-da-visao={d.data}
              className={cn(
                celular ? 'grid grid-cols-[3.5rem_1fr] items-center gap-x-2 rounded-md border border-linha p-1.5' : 'grid content-start gap-1.5 rounded-md border border-linha p-1.5',
                ehFimDeSemana(d.data) && 'bg-realce/[0.03]',
              )}
            >
              <span data-numero-do-dia className="font-cond text-base font-semibold">
                {Number(d.data.slice(8))}
                {celular && <span className="ml-1 text-xs font-normal text-apagado">{SEMANA[diaDaSemana(d.data)]}</span>}
              </span>
              <div className="flex gap-0.5" style={{ touchAction: 'manipulation' }}>
                {visao.faixas.map((f, i) => {
                  const n = numeros[i] ?? 0;
                  return <Bloco key={`${f.inicio}-${f.fim}`} data={d.data} inicio={f.inicio} fim={f.fim} n={n} tom={tomDe(n, max)} escolhido={ehEscolhida(d.data, f)} aoEscolher={() => aoEscolher({ data: d.data, ...f })} alto={celular} />;
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* a legenda: as faixas do mês (só as que têm número) e o 0, cada uma com a amostra do tom */}
      <ul aria-label="Cores por número de livres" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-apoio">
        {faixasDosTons(max).map((f) => (
          <li key={f.tom} data-tom={f.tom} className="inline-flex items-center gap-1.5">
            <span aria-hidden className={cn('size-4 rounded border border-linha', CLASSE_DO_TOM[f.tom])} />
            {f.texto}
          </li>
        ))}
        <li data-tom="0" className="inline-flex items-center gap-1.5">
          <span aria-hidden className={cn('size-4 rounded border border-linha', CLASSE_DO_TOM[0])} />
          0
        </li>
      </ul>
    </div>
  );
}
