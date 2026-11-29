import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Instrucao } from 'contratos';
import { Check } from 'lucide-react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { consultaMinhasInstrucoes, desfazerLeitura, marcarLeitura } from '@/api/instrucoes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { MateriaisDaInstrucao } from '@/componentes/instrucoes/MateriaisDaInstrucao';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { diaEMes, periodoCurto } from '@/lib/instrucoes';

/** "Esta semana" (6.88): para todo militar com conta. A instrução vigente (o tema, o objetivo, quem ministra, o material, "Li o material" e "Desfazer") e, ao lado, as próximas. */
export function EstaSemana() {
  const dados = useQuery(consultaMinhasInstrucoes());
  if (dados.isPending) return <Espera />;
  if (dados.error) return <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>;
  const { vigentes, proximas } = dados.data;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid gap-4">
        {vigentes.length === 0 && <p className="max-w-xl text-apagado">Nenhuma instrução para esta semana.</p>}
        {vigentes.map((i) => <InstrucaoDaSemana key={i.id} i={i} />)}
      </div>
      <aside className="rounded-xl border border-linha bg-superficie p-4" aria-labelledby="proximas">
        <h2 id="proximas" className="font-cond text-nome font-semibold">Próximas</h2>
        {proximas.length === 0 ? (
          <p className="mt-2 text-corpo text-apagado">Nada marcado para as próximas semanas.</p>
        ) : (
          <ul className="mt-2 grid gap-2">
            {proximas.map((p) => (
              <li key={p.id} className="flex gap-3 text-corpo"><span className="w-12 shrink-0 font-cond font-semibold text-apagado">{diaEMes(p.inicio)}</span><span>{p.titulo}</span></li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

function InstrucaoDaSemana({ i }: { i: Instrucao }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const agir = travar(async (fazer: () => Promise<unknown>) => {
    try {
      await fazer();
    } catch (e) {
      if (!foiCancelado(e)) avisar({ texto: mensagemDe(e), erro: true });
    }
  });
  return (
    <section aria-labelledby={`i-${i.id}`} className="grid gap-3 rounded-xl border border-linha bg-superficie p-4">
      <div className="flex flex-wrap items-center gap-2 text-corpo text-apagado">
        <span className="rounded-controle bg-passa px-2 py-0.5 text-apoio font-medium text-tinta">Esta semana</span>
        <span>{periodoCurto(i.inicio, i.fim)}</span>
        {i.unidade.sigla && <span>· {i.unidade.sigla}</span>}
      </div>
      <h2 id={`i-${i.id}`} className="font-cond text-bloco leading-tight font-semibold">{i.titulo}</h2>
      {i.objetivo && <p className="text-corpo">{i.objetivo}</p>}
      <p className="text-corpo text-apagado">Quem ministra: <b className="font-semibold text-tinta">{i.quemMinistra}</b></p>
      <h3 className="font-cond text-nome font-semibold">Material</h3>
      <MateriaisDaInstrucao materiais={i.materiais} />
      <div className="flex flex-wrap items-center gap-3 border-t border-linha pt-3">
        {i.lidaPorMim ? (
          <>
            <p className="flex items-center gap-2 text-corpo"><Check aria-hidden className="size-5 text-tinta" />Você marcou que leu.</p>
            <Button type="button" variant="discreto" className="max-sm:min-h-11" disabled={salvando} onClick={() => void agir(() => desfazerLeitura(queryClient, i.id))}>Desfazer</Button>
          </>
        ) : (
          <>
            <Button type="button" className="max-sm:min-h-11" disabled={salvando} onClick={() => void agir(() => marcarLeitura(queryClient, i.id))}>Li o material</Button>
            <p className="text-corpo text-apagado">Abra o material e marque aqui quando terminar.</p>
          </>
        )}
      </div>
    </section>
  );
}
