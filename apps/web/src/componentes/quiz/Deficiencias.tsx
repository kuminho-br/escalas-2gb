import { useQuery } from '@tanstack/react-query';
import type { DeficienciasDoQuiz } from 'contratos';
import { mensagemDe } from '@/api/cliente';
import { consultaDeficiencias, consultaMilitaresDoQuiz } from '@/api/quiz';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { cn } from '@/lib/utils';

/** Abaixo disto o acerto do tema aparece em alerta: é onde a instrução precisa insistir. */
const FRACO = 50;

/** Quiz da instrução › Deficiências (6.118, decisão 10): o acerto por tema e as perguntas que mais erra. As dele; quem cuida da Instrução escolhe de quem. */
export function Deficiencias({ unidadeId, militar, aoEscolher }: { unidadeId: string; militar: string | undefined; aoEscolher: (militarId: string | undefined) => void }) {
  const militares = useQuery(consultaMilitaresDoQuiz(unidadeId)).data;
  const dados = useQuery(consultaDeficiencias(militar));
  return (
    <Moldura
      titulo="Deficiências"
      contexto={
        militares && militares.length > 0 && (
          <label className="flex items-center gap-2 text-corpo">
            De quem
            <select value={militar ?? ''} onChange={(e) => aoEscolher(e.target.value || undefined)} className="h-(--altura-controle) rounded-controle border border-encaixe bg-superficie px-2">
              <option value="">As minhas</option>
              {militares.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </label>
        )
      }
    >
      {dados.isPending && <Espera />}
      {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}
      {dados.data && <Lidas d={dados.data} />}
    </Moldura>
  );
}

function Lidas({ d }: { d: DeficienciasDoQuiz }) {
  return (
    <div className="grid max-w-4xl gap-4">
      <h2 className="font-cond text-bloco font-semibold">{`${d.militar.nome}, últimos ${d.meses} meses`}</h2>
      {d.porTema.length === 0 ? (
        <p className="text-corpo text-apagado">{`Nenhuma resposta nos últimos ${d.meses} meses.`}</p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <section className="grid gap-3 rounded-superficie border border-linha bg-superficie p-4">
            <h3 id="acerto-por-tema" className="font-cond text-nome font-semibold">Acerto por tema</h3>
            <ul aria-labelledby="acerto-por-tema" className="grid gap-2">
              {d.porTema.map((t) => (
                <li key={t.tema} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_3rem] items-center gap-3 text-corpo">
                  <span>{t.tema}</span>
                  <span aria-hidden className="h-2.5 overflow-hidden rounded-full bg-passa">
                    <span className={cn('block h-full rounded-full', t.acerto < FRACO ? 'bg-alerta' : 'bg-tinta')} style={{ width: `${t.acerto}%` }} />
                  </span>
                  <span className={cn('text-right font-numero text-nome', t.acerto < FRACO && 'text-alerta')}>{t.acerto}%</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="grid gap-3 rounded-superficie border border-linha bg-superficie p-4">
            <h3 id="o-que-mais-erra" className="font-cond text-nome font-semibold">O que mais erra</h3>
            {d.maisErra.length === 0 ? (
              <p className="text-corpo text-apagado">Nenhum erro no período.</p>
            ) : (
              <ol aria-labelledby="o-que-mais-erra" className="divide-y divide-linha">
                {d.maisErra.map((p) => (
                  <li key={`${p.tema}|${p.pergunta}`} className="py-2">
                    <p className="text-corpo">{p.pergunta}</p>
                    <p className="text-apoio text-apagado">{`${p.tema}, errou ${p.errou} de ${p.de}`}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
