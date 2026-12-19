import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PainelDaInstrucao } from 'contratos';
import { ChevronLeft, ChevronRight, CircleAlert, Check } from 'lucide-react';
import { useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { consultaPainel, registrarLeituraDe } from '@/api/instrucoes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { RegistroDoDia } from '@/componentes/instrucoes/RegistroDoDia';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { diaDaSemanaEMes, diaEMes, periodoCurto, somarDiasDe } from '@/lib/instrucoes';
import { hoje } from '@/lib/meses';
import { cn } from '@/lib/utils';

/**
 * O painel da semana (6.88): quantos leram, os dias com registro do adjunto (o dia sem registro fica "sem registro", sem prazo nem aviso) e os pendentes. Quem ainda não criou o acesso aparece marcado, com
 * "Registrar a leitura" (a gestão registra por ele). O painel só mostra: nada aqui trava a escala.
 */
export function PainelDaSemana({ unidadeId, semana, aoMudarSemana, podeRegistrarLeitura }: { unidadeId: string; semana: string; aoMudarSemana: (s: string) => void; podeRegistrarLeitura: boolean }) {
  const painel = useQuery(consultaPainel(unidadeId, semana));
  const p = painel.data;
  return (
    <div className="grid gap-4">
      <div role="group" aria-label="Semana" className="flex w-fit items-center gap-2">
        <Button type="button" variant="secundario" size="icon" className="max-sm:size-11" aria-label="Semana anterior" onClick={() => aoMudarSemana(somarDiasDe(semana, -7))}><ChevronLeft aria-hidden /></Button>
        <b className="min-w-32 text-center font-cond text-nome font-semibold">{p ? periodoCurto(p.semana.de, p.semana.ate) : '…'}</b>
        <Button type="button" variant="secundario" size="icon" className="max-sm:size-11" aria-label="Próxima semana" onClick={() => aoMudarSemana(somarDiasDe(semana, 7))}><ChevronRight aria-hidden /></Button>
      </div>
      {painel.isPending && <Espera />}
      {painel.error && <p role="alert" className="text-alerta">{mensagemDe(painel.error)}</p>}
      {p && p.instrucoes.length === 0 && <p className="max-w-xl text-apagado">Nenhuma instrução nesta semana.</p>}
      {p?.instrucoes.map((i) => <InstrucaoNoPainel key={i.id} i={i} unidadeId={unidadeId} podeRegistrarLeitura={podeRegistrarLeitura} />)}
      <p className="text-apoio text-apagado">O painel só mostra: nada aqui trava a escala. Quem conta é quem estava de serviço, pela escala do dia, no horário da instrução.</p>
    </div>
  );
}

function InstrucaoNoPainel({ i, unidadeId, podeRegistrarLeitura }: { i: PainelDaInstrucao; unidadeId: string; podeRegistrarLeitura: boolean }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const dia = hoje();
  // os 10 primeiros que ainda não leram; o resto, a pedido (6.117)
  const [todos, setTodos] = useState(false);
  // o dia aberto na janela do registro (6.270)
  const [aberto, setAberto] = useState<string | null>(null);
  const registrar = travar(async (militarId: string) => {
    try {
      await registrarLeituraDe(queryClient, i.id, militarId);
      avisar({ texto: 'Leitura registrada.' });
    } catch (e) {
      if (!foiCancelado(e)) avisar({ texto: mensagemDe(e), erro: true });
    }
  });
  const decorridos = i.dias.filter((d) => d.data <= dia);
  const comRegistro = decorridos.filter((d) => d.registrado).length;
  const porcento = i.leitura.total ? Math.round((i.leitura.leram / i.leitura.total) * 100) : 0;
  return (
    <section aria-labelledby={`p-${i.id}`} className="grid gap-3">
      <h2 id={`p-${i.id}`} className="font-cond text-bloco font-semibold">{i.titulo} <small className="font-sans text-corpo font-normal text-apagado">{periodoCurto(i.inicio, i.fim)}</small></h2>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="grid gap-2 rounded-xl border border-linha bg-superficie p-4">
          <h3 className="text-corpo text-apagado">Leitura</h3>
          <p className="font-cond text-titulo leading-none font-semibold">{i.leitura.leram} de {i.leitura.total} <small className="font-sans text-corpo font-normal text-apagado">leram o material</small></p>
          <div role="img" aria-label={`${i.leitura.leram} de ${i.leitura.total}, ${porcento}%`} className="h-2 overflow-hidden rounded-full bg-linha"><i className="block h-full bg-vinho-texto" style={{ width: `${porcento}%` }} /></div>
        </div>
        <div className="grid gap-2 rounded-xl border border-linha bg-superficie p-4">
          <h3 className="text-corpo text-apagado">Participação</h3>
          <p className="font-cond text-titulo leading-none font-semibold">{comRegistro} de {decorridos.length} <small className="font-sans text-corpo font-normal text-apagado">dias de serviço com registro</small></p>
          <ul aria-label="Dias da semana" className="flex flex-wrap gap-1.5">
            {i.dias.map((d) => {
              const estado = d.registrado ? 'Registrado' : d.data > dia ? 'A vir' : 'sem registro';
              const miolo = (
                <>
                  <span>{diaDaSemanaEMes(d.data).split(',')[0]}</span>
                  <b className="font-cond text-nome">{Number(d.data.slice(8))}</b>
                  {d.registrado ? <Check aria-hidden className="size-4" /> : d.data <= dia ? <CircleAlert aria-hidden className="size-4" /> : null}
                  <span className="sr-only">{estado}</span>
                  {!d.registrado && d.data <= dia && <small aria-hidden>sem registro</small>}
                </>
              );
              const caixa = 'grid min-w-14 justify-items-center rounded-controle border px-2 py-1 text-apoio';
              // o dia registrado abre o registro (6.270): botão de 44 px no celular, na mesma cor de antes
              return d.registrado ? (
                <li key={d.data}>
                  <button type="button" aria-label={`Ver o registro de ${diaDaSemanaEMes(d.data)}`} className={cn(caixa, 'min-h-11 w-full cursor-pointer border-linha bg-passa transition-colors hover:border-vinho-texto focus-visible:outline-2 focus-visible:outline-vinho-texto')} onClick={() => setAberto(d.data)}>{miolo}</button>
                </li>
              ) : (
                <li key={d.data} className={cn(caixa, d.data > dia ? 'border-dashed border-encaixe text-apagado' : 'border-pendencia text-pendencia')}>{miolo}</li>
              );
            })}
          </ul>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <section aria-labelledby={`nl-${i.id}`} className="grid content-start gap-2 rounded-xl border border-linha bg-superficie p-4">
          <h3 id={`nl-${i.id}`} className="font-cond text-nome font-semibold">Ainda não leram <span className="rounded-controle bg-pendencia-fundo px-2 text-apoio text-pendencia">{i.pendentes.naoLeram.length}</span></h3>
          {i.pendentes.naoLeram.length === 0 ? <p className="text-corpo text-apagado">Todos leram.</p> : (
            <ul className="grid gap-1.5">
              {i.pendentes.naoLeram.slice(0, todos ? undefined : 10).map((m) => (
                <li key={m.militarId} className="flex min-h-11 items-center justify-between gap-2">
                  <span className="text-corpo">{m.nome}{m.semAcesso && <small className="block text-apoio text-apagado">ainda não criou o acesso</small>}</span>
                  {m.semAcesso && podeRegistrarLeitura && <Button type="button" variant="secundario" size="sm" className="max-sm:h-11" disabled={salvando} aria-label={`Registrar a leitura de ${m.nome}`} onClick={() => void registrar(m.militarId)}>Registrar a leitura</Button>}
                </li>
              ))}
            </ul>
          )}
          {!todos && i.pendentes.naoLeram.length > 10 && <Button type="button" variant="secundario" size="sm" className="justify-self-start max-sm:h-11" onClick={() => setTodos(true)}>Ver todos ({i.pendentes.naoLeram.length})</Button>}
        </section>
        <section aria-labelledby={`au-${i.id}`} className="grid content-start gap-2 rounded-xl border border-linha bg-superficie p-4">
          <h3 id={`au-${i.id}`} className="font-cond text-nome font-semibold">Estiveram de serviço e não participaram <span className="rounded-controle bg-pendencia-fundo px-2 text-apoio text-pendencia">{i.pendentes.ausentes.length}</span></h3>
          {i.pendentes.ausentes.length === 0 ? <p className="text-corpo text-apagado">Ninguém faltou nos dias registrados.</p> : (
            <ul className="grid gap-1.5">
              {i.pendentes.ausentes.map((a) => (
                <li key={`${a.militarId}|${a.data}`} className="text-corpo">{a.nome}<small className="block text-apoio text-apagado">{diaDaSemanaEMes(a.data)}: {a.motivo ?? 'sem motivo'}</small></li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {aberto && <RegistroDoDia unidadeId={unidadeId} instrucaoId={i.id} titulo={i.titulo} data={aberto} aoFechar={() => setAberto(null)} />}
      {i.dias.some((d) => !d.registrado && d.data <= dia) && <p className="text-apoio text-apagado">{i.dias.filter((d) => !d.registrado && d.data <= dia).map((d) => diaEMes(d.data)).join(', ')}: sem registro do adjunto.</p>}
    </section>
  );
}
