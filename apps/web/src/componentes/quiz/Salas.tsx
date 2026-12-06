import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { MSG_SALA_ABERTA, type EstadoDaSessao, type SalaAberta, type TemaDoQuiz } from 'contratos';
import { useState } from 'react';
import { ErroApi, foiCancelado, mensagemDe } from '@/api/cliente';
import { consultaMinhasInstrucoes } from '@/api/instrucoes';
import { abrirSala, consultaSalasAbertas, consultaTema, consultaTemas } from '@/api/quiz';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { Button } from '@/componentes/ui/button';

const SITUACAO: Record<EstadoDaSessao, string> = { sala_aberta: 'esperando a primeira pergunta', pergunta_no_ar: 'em andamento', respostas: 'em andamento', placar: 'em andamento', podio: 'no pódio', encerrada: 'encerrada' };

/** Quiz da instrução › Salas (6.118): as salas abertas que a pessoa vê e, para quem pode conduzir, abrir a de um baralho. */
export function Salas({ unidadeId }: { unidadeId: string }) {
  return (
    <div className="grid max-w-3xl gap-8">
      <Abertas />
      <Abrir unidadeId={unidadeId} />
    </div>
  );
}

function Abertas() {
  const salas = useQuery(consultaSalasAbertas());
  return (
    <section aria-labelledby="salas-abertas" className="grid gap-3">
      <h2 id="salas-abertas" className="font-cond text-bloco font-semibold">Salas abertas</h2>
      {salas.isPending && <Espera />}
      {salas.error && <p role="alert" className="text-alerta">{mensagemDe(salas.error)}</p>}
      {salas.data?.length === 0 && <p className="text-corpo text-apagado">Nenhuma sala aberta agora. A sala de quem está de serviço aparece aqui e na tela inicial.</p>}
      <ul className="grid gap-2">
        {salas.data?.map((s) => <Sala key={s.id} s={s} />)}
      </ul>
    </section>
  );
}

function Sala({ s }: { s: SalaAberta }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-superficie border border-linha bg-superficie p-4">
      <div className="min-w-0 grow basis-56">
        <h3 className="font-cond text-nome font-semibold">{s.baralho}</h3>
        <p className="text-corpo text-apagado">{`${s.unidadeSigla}, ${SITUACAO[s.estado]}`}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {s.conduzo ? (
          <>
            <Button asChild><Link to="/quiz/conduzir/$id" params={{ id: s.id }}>Conduzir</Link></Button>
            <Button asChild variant="secundario"><Link to="/quiz/projetar/$id" params={{ id: s.id }}>Tela projetada</Link></Button>
            <Button asChild variant="discreto"><Link to="/quiz/sala/$id" params={{ id: s.id }}>Entrar para jogar</Link></Button>
          </>
        ) : (
          <Button asChild><Link to="/quiz/sala/$id" params={{ id: s.id }}>Entrar na sala</Link></Button>
        )}
      </div>
    </li>
  );
}

function Abrir({ unidadeId }: { unidadeId: string }) {
  const temas = useQuery(consultaTemas(unidadeId));
  // quem não pode conduzir nesta unidade recebe a recusa dos temas: a parte inteira não aparece
  if (!temas.data) return null;
  return <Baralhos temas={temas.data} />;
}

function Baralhos({ temas }: { temas: TemaDoQuiz[] }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const { salvando, travar } = useTrava();
  const detalhes = useQueries({ queries: temas.filter((t) => t.baralhos > 0).map((t) => consultaTema(t.id)) });
  const vigentes = useQuery(consultaMinhasInstrucoes()).data?.vigentes ?? [];
  // sem escolha, a primeira instrução vigente: o horário dela decide quem está de serviço
  const [escolha, setEscolha] = useState<string | null>(null);
  const instrucaoId = escolha ?? vigentes[0]?.id ?? '';
  /** `cuida`: quem cuida da Instrução do tema pode encerrar a sala que ficou aberta (esquecida, ou o celular de quem conduzia morreu). */
  const abrir = travar(async (baralhoId: string, cuida: boolean) => {
    const pedido = { baralhoId, ...(instrucaoId ? { instrucaoId } : {}) };
    const entrar = ({ id }: { id: string }) => navigate({ to: '/quiz/conduzir/$id', params: { id } });
    try {
      try {
        await entrar(await abrirSala(queryClient, pedido));
      } catch (e) {
        if (!(cuida && e instanceof ErroApi && e.message === MSG_SALA_ABERTA)) throw e;
        if (!(await confirmar({ titulo: 'Há uma sala aberta nesta unidade', texto: 'Encerrar aquela e abrir esta? O que já foi respondido lá continua contando.', verbo: 'Encerrar e abrir' }))) return;
        await entrar(await abrirSala(queryClient, { ...pedido, substituir: true }));
      }
    } catch (e) {
      if (!foiCancelado(e)) avisar({ texto: mensagemDe(e), erro: true });
    }
  });
  const comBaralhos = detalhes.flatMap((d) => (d.data ? [d.data] : []));
  return (
    <section aria-labelledby="abrir-sala" className="grid gap-3">
      <h2 id="abrir-sala" className="font-cond text-bloco font-semibold">Abrir uma sala</h2>
      <p className="text-corpo text-apagado">A sala abre para quem está de serviço no horário da instrução; sem instrução escolhida, no horário de agora.</p>
      {vigentes.length > 0 && (
        <label className="grid max-w-md gap-1 text-corpo">
          Quiz de qual instrução
          <select value={instrucaoId} onChange={(x) => setEscolha(x.target.value)} className="h-(--altura-controle) rounded-controle border border-encaixe bg-superficie px-2">
            {vigentes.map((i) => <option key={i.id} value={i.id}>{i.titulo}</option>)}
            <option value="">Nenhuma: vale o horário de agora</option>
          </select>
        </label>
      )}
      {temas.every((t) => t.baralhos === 0) && <p className="text-corpo text-apagado">Nenhum baralho no acervo desta unidade ainda.</p>}
      {detalhes.some((d) => d.isPending) && <Espera />}
      {comBaralhos.map((t) => (
        <div key={t.id} className="grid gap-2">
          <h3 className="font-cond text-nome font-semibold">{t.nome}</h3>
          <ul className="divide-y divide-linha rounded-superficie border border-linha bg-superficie">
            {t.baralhos.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-corpo font-medium">{b.nome}</span>
                  <span className="block text-apoio text-apagado">{b.cartoes === 0 ? 'sem perguntas' : `${b.cartoes} ${b.cartoes === 1 ? 'pergunta' : 'perguntas'}`}</span>
                </span>
                <Button type="button" variant="secundario" disabled={salvando || b.cartoes === 0} aria-label={`Abrir a sala com ${b.nome}`} onClick={() => void abrir(b.id, t.podeMexer)}>Abrir a sala</Button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
