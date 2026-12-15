import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import type { MissaoEnviada } from 'contratos';
import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import type { Eu } from '@/api/eu';
import { atualizarMissoes, cancelarMissao, consultaMissoesEnviadas, desmarcarMissao, marcarMissao, tirarDestinatario } from '@/api/missoes';
import { useMissoes } from '@/componentes/inicio/PainelDeMissoes';
import { JanelaDaMissao } from '@/componentes/missoes/JanelaDaMissao';
import { MissoesParaMim } from '@/componentes/missoes/MissoesParaMim';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { Button } from '@/componentes/ui/button';
import { hoje } from '@/lib/meses';
import { prazoPorExtenso } from '@/lib/missoes';
import { cn } from '@/lib/utils';

const ABAS = [['para-mim', 'Para mim'], ['cadastrei', 'Que cadastrei']] as const;
type Aba = (typeof ABAS)[number][0];

export const Route = createFileRoute('/_app/missoes')({
  component: Missoes,
  validateSearch: (s: Record<string, unknown>): { aba?: Aba } => ({ aba: ABAS.find(([a]) => a === s.aba)?.[0] }),
});

/**
 * A tela de Missões (6.183.1), com duas abas: "Para mim" (o que a pessoa recebeu, com o filtro por situação e período) e "Que cadastrei" (a tela de antes, 6.102.4). "Nova missão" fica no alto, para quem pode cadastrar.
 * A aba vem do endereço (`?aba=`): sem ela, "Para mim".
 */
function Missoes() {
  const { eu } = Route.useRouteContext();
  const { aba = 'para-mim' } = Route.useSearch();
  const navegar = Route.useNavigate();
  const { dados, automaticas, automaticasSabidas } = useMissoes(eu);
  const [cadastrando, setCadastrando] = useState(false);
  return (
    <Moldura titulo="Missões" leitura acaoPrincipal={dados?.podeCadastrar ? <Button type="button" onClick={() => setCadastrando(true)}>Nova missão</Button> : undefined}>
      <nav aria-label="De quem">
        <span role="group" className="inline-flex flex-wrap rounded-controle border border-encaixe bg-superficie p-[3px]">
          {ABAS.map(([chave, rotulo]) => (
            <button
              key={chave}
              type="button"
              aria-pressed={aba === chave}
              onClick={() => void navegar({ search: { aba: chave } })}
              className="inline-flex min-h-8 items-center rounded-xs px-3 text-apoio font-medium text-tinta transition-colors hover:bg-passa aria-pressed:bg-tinta aria-pressed:text-superficie max-md:min-h-11"
            >
              {rotulo}
            </button>
          ))}
        </span>
      </nav>
      {aba === 'para-mim' ? <MissoesParaMim eu={eu} automaticas={automaticas} automaticasSabidas={automaticasSabidas} /> : <MissoesQueCadastrei eu={eu} />}
      {cadastrando && <JanelaDaMissao eu={eu} aoFechar={() => setCadastrando(false)} />}
    </Moldura>
  );
}

/** "Que cadastrei" (6.102.4): para quem foi cada uma, quanto andou e quem falta; o autor marca por alguém, tira da lista, edita o texto e o prazo ou cancela. */
function MissoesQueCadastrei({ eu }: { eu: Eu }) {
  const lista = useQuery(consultaMissoesEnviadas);
  const [editando, setEditando] = useState<MissaoEnviada | null>(null);
  return (
    <>
      {lista.isPending && <Espera />}
      {lista.isError && <p role="alert" className="text-corpo text-alerta">{mensagemDe(lista.error)}</p>}
      {lista.data?.length === 0 && <p className="py-6 text-corpo text-apagado">Você não cadastrou nenhuma missão.</p>}
      {!!lista.data?.length && (
        <div className="grid gap-3">
          {lista.data.map((m) => <CartaoDaMissao key={m.id} missao={m} aoEditar={() => setEditando(m)} />)}
        </div>
      )}
      {editando && <JanelaDaMissao eu={eu} missao={editando} aoFechar={() => setEditando(null)} />}
    </>
  );
}

function CartaoDaMissao({ missao: m, aoEditar }: { missao: MissaoEnviada; aoEditar: () => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const titulo = useId();
  const pessoas = useId();
  const [aberta, setAberta] = useState(false);
  const [gravando, setGravando] = useState(false);
  const unica = m.modo === 'uma_vez';
  const cumpriram = m.destinatarios.filter((d) => d.cumpridaEm).length;

  async function fazer(acao: () => Promise<unknown>) {
    if (gravando) return;
    setGravando(true);
    try {
      await acao();
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
    } finally {
      await atualizarMissoes(queryClient);
      setGravando(false);
    }
  }
  const tirar = async (militarId: string, nome: string) => {
    if (await confirmar({ titulo: 'Tirar da lista', texto: `${nome} deixa de ver a missão. Ninguém entra depois: para mandar de novo, cadastre outra.`, verbo: 'Tirar da lista', perigoso: true })) await fazer(() => tirarDestinatario(m.id, militarId));
  };
  const cancelar = async () => {
    if (await confirmar({ titulo: 'Cancelar missão', texto: `"${m.texto}" sai das telas de todos.`, verbo: 'Cancelar missão', perigoso: true })) await fazer(() => cancelarMissao(m.id));
  };

  return (
    <article aria-labelledby={titulo} className="grid gap-2 rounded-superficie border border-linha bg-superficie p-4">
      <header className="grid gap-0.5">
        <h2 id={titulo} className="font-cond text-nome font-semibold [overflow-wrap:anywhere]">{m.texto}</h2>
        <p className="flex flex-wrap items-center gap-x-2 text-apoio text-apagado">
          <span>{`Para ${m.paraQuem}, ${m.prazo ? `até ${prazoPorExtenso(m.prazo, hoje())}` : 'sem prazo'}`}</span>
          {m.atrasada && <span className="rounded-xs bg-pendencia-fundo px-1.5 font-semibold text-pendencia">Atrasada</span>}
        </p>
      </header>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-corpo font-medium">
          {unica ? (m.cumpridaEm ? (m.cumpridaPor ? `Cumprida por ${m.cumpridaPor.posto} ${m.cumpridaPor.nomeGuerra}` : 'Cumprida') : 'Aguardando') : `${cumpriram} de ${m.destinatarios.length} cumpriram`}
        </p>
        {!unica && (
          <span aria-hidden className="h-1.5 w-32 overflow-hidden rounded-full bg-passa">
            <span className="block h-full bg-tinta" style={{ width: `${m.destinatarios.length ? Math.round((100 * cumpriram) / m.destinatarios.length) : 0}%` }} />
          </span>
        )}
        {/* quem cumpriu foi apagado: o autor desfaz pela missão */}
        {unica && m.possoDesmarcar && !m.cumpridaPor && <Button type="button" variant="link" aria-disabled={gravando} onClick={() => void fazer(() => desmarcarMissao(m.id))}>Desmarcar</Button>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secundario" aria-expanded={aberta} aria-controls={pessoas} onClick={() => setAberta((v) => !v)}>
          <ChevronDown aria-hidden className={cn('transition-transform motion-reduce:transition-none', aberta && 'rotate-180')} />
          {aberta ? 'Esconder as pessoas' : 'Ver as pessoas'}
        </Button>
        <Button type="button" variant="secundario" onClick={aoEditar}>Editar</Button>
        <Button type="button" variant="perigoso" className="ml-auto" aria-disabled={gravando} onClick={() => void cancelar()}>Cancelar missão</Button>
      </div>
      <div id={pessoas} hidden={!aberta}>
        {aberta && (
          <ul className="grid border-t border-linha">
            {m.destinatarios.map((d) => {
              const nome = `${d.posto} ${d.nomeGuerra}`;
              return (
                <li key={d.militarId} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-linha py-1.5 last:border-b-0">
                  <span className="min-w-0 flex-1 text-corpo font-medium">{nome}</span>
                  {d.cumpridaEm && <span className="text-apoio text-apagado">Cumprida</span>}
                  {!d.cumpridaEm && !(unica && m.cumpridaEm) && <Button type="button" variant="secundario" aria-disabled={gravando} onClick={() => void fazer(() => marcarMissao(m.id, d.militarId))}>Marcar como cumprida</Button>}
                  {d.cumpridaEm && d.possoDesmarcar && <Button type="button" variant="secundario" aria-disabled={gravando} onClick={() => void fazer(() => desmarcarMissao(m.id, d.militarId))}>Desmarcar</Button>}
                  {/* tirar todos é cancelar a missão */}
                  {m.destinatarios.length > 1 && <Button type="button" variant="discreto" aria-disabled={gravando} onClick={() => void tirar(d.militarId, nome)}>Tirar da lista</Button>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </article>
  );
}
