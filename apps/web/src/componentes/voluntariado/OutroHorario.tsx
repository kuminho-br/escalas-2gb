import type { ServicoNoVoluntariado } from 'contratos';
import type { Faixa } from 'dominio';
import { Clock, Plus, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useId, useState } from 'react';
import { Button } from '@/componentes/ui/button';
import { horaDe, validarHorario } from '@/lib/voluntariado';
import { cn } from '@/lib/utils';
import { horarioDoTurno } from '@/lib/horario';

type Linha = { inicio: string; fim: string; tocadoInicio: boolean; tocadoFim: boolean };
/** Só números: a pessoa digita "0930" e a tela escreve "09:30" (o teclado do celular não tem os dois-pontos). */
const mascarar = (texto: string): string => {
  const digitos = texto.replace(/\D/g, '').slice(0, 4);
  return digitos.length > 2 ? `${digitos.slice(0, 2)}:${digitos.slice(2)}` : digitos;
};
const vazia = (l: Linha) => l.inicio === '' && l.fim === '';
const deFaixa = (f: Faixa): Linha => ({ inicio: horaDe(f.inicio), fim: horaDe(f.fim), tocadoInicio: true, tocadoFim: true });

/**
 * O que a linha tem de errado: o texto por campo, e se a linha tem erro de qualquer forma (mesmo o que ainda não vale mostrar: a pessoa está digitando). `conflito` diz o que o horário bate com um serviço
 * (6.186.1); o horário que o dia já tinha (`jaTinha`) não é recusado.
 */
function conferir(l: Linha, conflito?: (f: Faixa) => string | null, jaTinha?: Faixa[]) {
  if (vazia(l)) return { erroInicio: null, erroFim: null, faixa: null, erra: false };
  // a hora de dentro de um serviço é acusada no campo dela, sem esperar o outro (6.191): o começo vale o minuto seguinte, e o fim, o anterior
  const doInicio = conflito && !jaTinha?.some((f) => horaDe(f.inicio) === l.inicio) ? validarHorario(l.inicio, '24:00').faixa : null;
  const doFim = conflito && !jaTinha?.some((f) => (f.fim === 1440 ? '24:00' : horaDe(f.fim)) === l.fim) ? validarHorario('00:00', l.fim).faixa : null;
  const noInicio = doInicio ? conflito!({ inicio: doInicio.inicio, fim: doInicio.inicio + 1 }) : null;
  const noFim = doFim ? conflito!({ inicio: doFim.fim - 1, fim: doFim.fim }) : null;
  if (noInicio || noFim) return { erroInicio: noInicio, erroFim: noFim, faixa: null, erra: true };
  const v = validarHorario(l.inicio, l.fim);
  const bate = v.faixa && conflito && !jaTinha?.some((f) => f.inicio === v.faixa!.inicio && f.fim === v.faixa!.fim) ? conflito(v.faixa) : null;
  if (bate) return { erroInicio: bate, erroFim: null, faixa: null, erra: true };
  // o erro só aparece quando o campo foi deixado ou já tem o tamanho de uma hora; enquanto digita, não pisca
  const mostrar = (texto: string, tocado: boolean) => tocado || texto.length >= 5;
  return {
    erroInicio: v.erroInicio && mostrar(l.inicio, l.tocadoInicio) ? v.erroInicio : null,
    erroFim: v.erroFim && mostrar(l.fim, l.tocadoFim) ? v.erroFim : null,
    faixa: v.faixa,
    erra: v.faixa === null,
  };
}

/**
 * O botão "Outro horário" de um dia e o painel dele (7.2): horários fora dos blocos, "das HH:MM às HH:MM", um ou mais. `faixas` são as do dia que não são feitas de blocos
 * inteiros; cada mudança certa vai ao calendário na hora (`aoMudar`), e o calendário não deixa salvar enquanto houver horário com erro. Só para ver (`soLeitura`): o painel
 * mostra os horários e não muda nada.
 */
export function OutroHorario({ dia, faixas, aoMudar, soLeitura = false, celular = false, servicos = [], conflito }: { dia: number; faixas: Faixa[]; aoMudar: (faixas: Faixa[], comErro: boolean) => void; soLeitura?: boolean; celular?: boolean; /** os serviços do dia: a marca que um deles usa não se tira daqui */ servicos?: ServicoNoVoluntariado[]; conflito?: (f: Faixa) => string | null }) {
  const [aberto, setAberto] = useState(false);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const id = useId();
  // o que o dia já tinha ao abrir o painel: esses horários não são recusados por bater com um serviço (a marca travada é deles)
  const [jaTinha, setJaTinha] = useState<Faixa[]>(faixas);
  const conferida = (l: Linha) => conferir(l, conflito, jaTinha);
  const comErro = linhas.some((l) => conferida(l).erra);
  const abrirOuFechar = (v: boolean) => {
    // ao abrir, o painel mostra o que o dia tem; um rascunho com erro fica como a pessoa deixou
    if (v && !comErro) {
      setLinhas(faixas.map(deFaixa));
      setJaTinha(faixas);
    }
    // ao fechar, toda linha conta como vista: ao reabrir, o erro da que ficou pela metade aparece no campo
    if (!v) setLinhas((ls) => ls.map((l) => ({ ...l, tocadoInicio: true, tocadoFim: true })));
    setAberto(v);
  };
  const mudar = (novas: Linha[]) => {
    setLinhas(novas);
    aoMudar(novas.flatMap((l) => conferida(l).faixa ?? []), novas.some((l) => conferida(l).erra));
  };
  const editar = (i: number, campo: 'inicio' | 'fim', texto: string) => mudar(linhas.map((l, k) => (k === i ? { ...l, [campo]: texto } : l)));
  const deixar = (i: number, campo: 'inicio' | 'fim') => setLinhas((ls) => ls.map((l, k) => (k === i ? { ...l, [campo === 'inicio' ? 'tocadoInicio' : 'tocadoFim']: true } : l)));
  if (soLeitura && faixas.length === 0) return null;
  return (
    <Popover.Root open={aberto} onOpenChange={abrirOuFechar}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`Outro horário do dia ${dia}`}
          title="Outro horário"
          className={cn(
            'grid shrink-0 place-items-center justify-self-end rounded-controle text-apagado hover:bg-accent hover:text-tinta',
            celular ? 'size-11' : 'size-7',
            (faixas.length > 0 || comErro) && 'text-tinta',
            comErro && 'ring-2 ring-alerta',
          )}
        >
          <Clock aria-hidden className="size-4" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={4} collisionPadding={16} aria-label={`Horários extras do dia ${dia}`} className="z-50 grid w-[min(20rem,calc(100vw-2rem))] gap-3 rounded-lg border border-linha bg-superficie p-3 shadow-lg">
          <p className="font-cond text-base font-semibold">{`Outro horário, dia ${dia}`}</p>
          {!soLeitura && servicos.length > 0 && (
            <p className="text-apoio text-apagado">{`Não dá para marcar: ${servicos.map((s) => `${horarioDoTurno(s.inicio, s.fim)} (${s.rotulo})`).join('; ')}.`}</p>
          )}
          {linhas.length === 0 && <p className="text-sm text-apagado">{soLeitura ? 'Nenhum horário fora dos blocos.' : 'Nenhum horário fora dos blocos. Adicione um para marcar, por exemplo, das 09:30 às 11:00.'}</p>}
          <ul className="grid gap-2">
            {linhas.map((l, i) => {
              const c = conferida(l);
              // o horário que um serviço voluntário usa (marca travada) não se tira
              const travada = c.faixa !== null && servicos.some((x) => x.consideraVoluntariado && c.faixa!.inicio < (x.fim === '24:00' ? 1440 : Number(x.fim.slice(0, 2)) * 60 + Number(x.fim.slice(3))) && Number(x.inicio.slice(0, 2)) * 60 + Number(x.inicio.slice(3)) < c.faixa!.fim);
              const idErro = `${id}-erro-${i}`;
              return (
                <li key={i} className="grid gap-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-apagado">das</span>
                    <input
                      aria-label={`Início do horário ${i + 1}`}
                      inputMode="numeric"
                      maxLength={5}
                      placeholder="08:00"
                      value={l.inicio}
                      readOnly={soLeitura}
                      aria-invalid={c.erroInicio ? true : undefined}
                      aria-describedby={c.erroInicio ? idErro : undefined}
                      onChange={(e) => editar(i, 'inicio', mascarar(e.target.value))}
                      onBlur={() => deixar(i, 'inicio')}
                      className={cn('h-(--altura-controle) w-20 rounded-controle border border-encaixe bg-superficie px-2 text-center text-corpo', c.erroInicio && 'border-alerta')}
                    />
                    <span className="text-sm text-apagado">às</span>
                    <input
                      aria-label={`Fim do horário ${i + 1}`}
                      inputMode="numeric"
                      maxLength={5}
                      placeholder="12:00"
                      value={l.fim}
                      readOnly={soLeitura}
                      aria-invalid={c.erroFim ? true : undefined}
                      aria-describedby={c.erroFim ? idErro : undefined}
                      onChange={(e) => editar(i, 'fim', mascarar(e.target.value))}
                      onBlur={() => deixar(i, 'fim')}
                      className={cn('h-(--altura-controle) w-20 rounded-controle border border-encaixe bg-superficie px-2 text-center text-corpo', c.erroFim && 'border-alerta')}
                    />
                    {!soLeitura && !travada && (
                      <button type="button" aria-label={`Tirar o horário ${i + 1}`} onClick={() => mudar(linhas.filter((_, k) => k !== i))} className="grid size-9 shrink-0 place-items-center rounded-controle text-apagado hover:bg-accent hover:text-tinta">
                        <X aria-hidden className="size-4" />
                      </button>
                    )}
                  </div>
                  {(c.erroInicio ?? c.erroFim) && <p id={idErro} role="alert" className="text-sm text-alerta">{c.erroInicio ?? c.erroFim}</p>}
                </li>
              );
            })}
          </ul>
          {!soLeitura && (
            <Button type="button" size="sm" variant="secundario" className="justify-self-start" onClick={() => setLinhas([...linhas, { inicio: '', fim: '', tocadoInicio: false, tocadoFim: false }])}>
              <Plus aria-hidden className="size-4" />
              Adicionar horário
            </Button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
