import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { MilitarExterno } from 'contratos';
import { Search } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { mensagemComCampo, mensagemDe } from '@/api/cliente';
import { consultaParaTrazer } from '@/api/consulta';
import { consultaExternos, mudarPeriodoDoExterno, tirarExterno, trazerExterno } from '@/api/externos';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { dataBr } from '@/componentes/militares/Secao';
import { useAviso } from '@/componentes/resposta/useAviso';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { hoje } from '@/lib/meses';

const MSG_CURTA = 'Digite pelo menos 3 letras.';
const MSG_HA_MAIS = 'Há mais militares. Refine a busca.';

/**
 * Os militares de outras unidades na escala (6.36), na aba "De outras unidades" de Militares (6.96): quem foi trazido aparece na Grade (em "Externos") e pode ser escalado à mão
 * em qualquer serviço da escala, até alguém tirar ou o período terminar (6.121). A lotação dele não muda. Trazer, mudar o período e tirar são de quem escala na unidade: a aba só aparece para ele.
 */
export function MilitaresDeOutrasUnidades({ unidadeId, sigla }: { unidadeId: string; sigla: string }) {
  const externos = useQuery(consultaExternos(unidadeId));
  return (
    <section aria-labelledby="externos-titulo" className="min-h-0 flex-1 scroll-pt-28 overflow-y-auto overscroll-contain">
      <header className="border-b border-linha px-4 py-3">
        <h3 id="externos-titulo" className="font-cond text-lg font-semibold">Militares de outras unidades</h3>
        <p className="text-sm text-apagado">Quem for trazido para a escala de {sigla} aparece na Grade e pode ser escalado à mão em qualquer serviço daqui, até alguém tirar ou o período terminar. A lotação dele não muda.</p>
      </header>
      {/* 6.290 (item 251): a busca para trazer um militar vem logo depois do cabeçalho, presa ao rolar; o resultado fica logo abaixo dela e a lista dos já trazidos, depois. `scroll-pt-28` é a folga da barra presa para o foco (Shift+Tab). No celular e no tablet (abaixo de lg) a coluna não tem altura própria e quem rola é a página: ali a busca fica no topo, sem prender */}
      <BuscaParaTrazer unidadeId={unidadeId} sigla={sigla} jaNaEscala={new Set((externos.data ?? []).map((e) => e.militarId))} />
      {externos.isPending && <Espera className="py-6" />}
      {externos.error && <p role="alert" className="px-4 py-3 text-alerta">{mensagemDe(externos.error)}</p>}
      {externos.data && <ListaDosExternos externos={externos.data} unidadeId={unidadeId} sigla={sigla} />}
    </section>
  );
}

const nomeDe = (posto: string, nomeGuerra: string) => `${posto} ${nomeGuerra}`;

/** "Desde 10/11/2026", "A partir de 01/12/2026 até 31/12/2026": o período do vínculo, como a linha o diz (6.121). */
const periodoDe = ({ desde, ate }: MilitarExterno, dia: string) => `${desde > dia ? 'A partir de' : 'Desde'} ${dataBr(desde)}${ate ? ` até ${dataBr(ate)}` : ''}`;

function ListaDosExternos({ externos, unidadeId, sigla }: { externos: MilitarExterno[]; unidadeId: string; sigla: string }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const { salvando, travar } = useTrava();
  const tirar = travar(async (e: MilitarExterno) => {
    const quem = nomeDe(e.posto, e.nomeGuerra);
    if (!(await confirmar({ titulo: `Tirar ${quem} da escala de ${sigla}?`, texto: 'Os serviços já lançados ficam.', verbo: 'Tirar' }))) return;
    try {
      await tirarExterno(queryClient, unidadeId, e.vinculoId);
      avisar({ texto: `${quem} saiu da escala de ${sigla}.` });
    } catch (err) {
      avisar({ texto: mensagemDe(err), erro: true });
    }
  });
  if (externos.length === 0) return <p className="px-4 py-4 text-apagado">{`Nenhum militar de outra unidade na escala de ${sigla}.`}</p>;
  return (
    <ul aria-label="Militares de outras unidades na escala" className="divide-y divide-linha">
      {externos.map((e) => (
        <LinhaDoExterno key={e.vinculoId} externo={e} unidadeId={unidadeId} tirando={salvando} aoTirar={() => void tirar(e)} />
      ))}
    </ul>
  );
}

/** Um externo na lista: quem é, de onde é e o período; os botões ficam sempre embaixo (a coluna é estreita, e ao lado só caberiam em alguns nomes), e "Mudar período" abre o formulário ali (6.121). */
function LinhaDoExterno({ externo, unidadeId, tirando, aoTirar }: { externo: MilitarExterno; unidadeId: string; tirando: boolean; aoTirar: () => void }) {
  const [mudando, setMudando] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);
  const quem = nomeDe(externo.posto, externo.nomeGuerra);
  const fechar = () => {
    setMudando(false);
    botao.current?.focus();
  };
  return (
    <li className="px-4 py-3">
      <div className="grid min-w-0 gap-0.5">
        <span className="flex items-baseline gap-2">
          <span className="font-cond text-apoio text-apagado">{externo.posto}</span>
          <span className="font-cond text-base font-semibold">{externo.nomeGuerra}</span>
        </span>
        <span className="text-xs text-apagado">{`${externo.matricula} · lotado em ${externo.lotacao}`}</span>
        <span className="text-xs text-apagado">{periodoDe(externo, hoje())}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button ref={botao} type="button" variant="secundario" size="sm" aria-label={`Mudar período de ${quem}`} aria-expanded={mudando} onClick={() => setMudando((v) => !v)}>Mudar período</Button>
        <Button type="button" variant="secundario" size="sm" disabled={tirando} aria-label={`Tirar ${quem}`} onClick={aoTirar}>Tirar</Button>
      </div>
      {mudando && <FormDoPeriodo externo={externo} unidadeId={unidadeId} aoFechar={fechar} />}
    </li>
  );
}

/** O "Desde" e o "Até" do vínculo (6.121). Vazio no "Até" é até alguém tirar. Qualquer dia vale, inclusive no passado: só a visibilidade muda. */
function FormDoPeriodo({ externo, unidadeId, aoFechar }: { externo: MilitarExterno; unidadeId: string; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const [desde, setDesde] = useState(externo.desde);
  const [ate, setAte] = useState(externo.ate ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();
  const quem = nomeDe(externo.posto, externo.nomeGuerra);
  const id = `periodo-${externo.vinculoId}`;
  const salvar = travar(async () => {
    setErro(null);
    try {
      await mudarPeriodoDoExterno(queryClient, unidadeId, externo.vinculoId, { desde, ate: ate || null });
      // o que já terminou sai da lista: o aviso diz, para a linha não sumir sem explicação
      avisar({ texto: ate && ate < hoje() ? `Período de ${quem} salvo. O período já terminou: ${quem} saiu desta lista.` : `Período de ${quem} salvo.` });
      aoFechar();
    } catch (e) {
      setErro(mensagemComCampo(e));
    }
  });
  return (
    <form
      aria-label={`Período de ${quem}`}
      onSubmit={(e) => {
        e.preventDefault();
        void salvar();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') aoFechar();
      }}
      className="mt-3 grid gap-3 border-t border-dashed border-linha pt-3 sm:grid-cols-[repeat(2,minmax(0,12rem))]"
    >
      <div className="grid content-start gap-1.5">
        <Label htmlFor={`${id}-desde`}>Desde</Label>
        <Input id={`${id}-desde`} type="date" value={desde} onChange={(e) => setDesde(e.target.value)} required autoFocus />
      </div>
      <div className="grid content-start gap-1.5">
        <Label htmlFor={`${id}-ate`}>Até</Label>
        <Input id={`${id}-ate`} type="date" value={ate} onChange={(e) => setAte(e.target.value)} aria-describedby={`${id}-dica`} />
        <p id={`${id}-dica`} className="text-xs text-apagado">Vazio: até alguém tirar</p>
      </div>
      {erro && <p role="alert" className="text-sm text-alerta sm:col-span-2">{erro}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={salvando}>Salvar período</Button>
        <Button type="button" variant="secundario" size="sm" onClick={aoFechar}>Cancelar</Button>
      </div>
    </form>
  );
}

function BuscaParaTrazer({ unidadeId, sigla, jaNaEscala }: { unidadeId: string; sigla: string; jaNaEscala: Set<string> }) {
  const [campo, setCampo] = useState('');
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const buscar = (e: FormEvent) => {
    e.preventDefault();
    if (campo.trim().length < 3) {
      setErro(MSG_CURTA);
      return;
    }
    setErro(null);
    setTexto(campo.trim());
  };
  return (
    <>
      {/* o campo e o botão ficam presos no alto da área que rola (com a altura que têm, sem `min-h`: no celular não cobrem a lista); o resultado, abaixo, rola com a lista */}
      <div className="sticky top-0 z-10 border-b border-linha bg-superficie px-4 py-3">
        <form onSubmit={buscar} role="search" className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="grid gap-1.5">
            <Label htmlFor="externo-busca">Buscar militar de outra unidade por nome ou matrícula</Label>
            <Input id="externo-busca" value={campo} onChange={(e) => setCampo(e.target.value)} autoComplete="off" aria-invalid={erro ? true : undefined} aria-describedby={erro ? 'externo-busca-erro' : undefined} />
          </div>
          <Button type="submit" variant="secundario">
            <Search aria-hidden />
            Buscar
          </Button>
          {erro && <p id="externo-busca-erro" role="alert" className="text-sm text-alerta sm:col-span-2">{erro}</p>}
        </form>
      </div>
      {texto && (
        <div className="border-b border-linha px-4 pb-3">
          <ResultadoDaBusca texto={texto} unidadeId={unidadeId} sigla={sigla} jaNaEscala={jaNaEscala} />
        </div>
      )}
    </>
  );
}

function ResultadoDaBusca({ texto, unidadeId, sigla, jaNaEscala }: { texto: string; unidadeId: string; sigla: string; jaNaEscala: Set<string> }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const busca = useQuery(consultaParaTrazer(texto, unidadeId));
  const trazer = travar(async (id: string, quem: string) => {
    try {
      await trazerExterno(queryClient, unidadeId, id);
      avisar({ texto: `${quem} agora está na escala de ${sigla}.` });
    } catch (err) {
      avisar({ texto: mensagemDe(err), erro: true });
    }
  });
  if (busca.isPending) return <p className="mt-3 text-apagado">Buscando…</p>;
  if (busca.error) return <p role="alert" className="mt-3 text-alerta">{mensagemDe(busca.error)}</p>;
  const { militares, haMais } = busca.data;
  if (militares.length === 0) return <p className="mt-3 text-apagado">Nenhum militar encontrado. Confira o nome ou a matrícula.</p>;
  return (
    <div className="mt-3">
      {haMais && <p role="status" className="mb-2 rounded-md bg-pendencia-fundo px-3 py-2 text-sm text-pendencia">{MSG_HA_MAIS}</p>}
      <ul aria-label="Resultado da busca" className="divide-y divide-linha rounded-lg border border-linha">
        {militares.map((m) => {
          const quem = nomeDe(m.postoGrad, m.nomeGuerra);
          return (
            <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="grid min-w-0 gap-0.5">
                <span className="flex items-baseline gap-2">
                  <span className="font-cond text-apoio text-apagado">{m.postoGrad}</span>
                  <span className="font-cond text-base font-semibold">{m.nomeGuerra}</span>
                </span>
                <span className="text-xs text-apagado">{`${m.matricula} · ${m.lotacao ? `lotado em ${m.lotacao}` : 'sem lotação hoje'}`}</span>
              </span>
              {m.daUnidade ? (
                <span className="shrink-0 text-sm text-apagado">Já é desta unidade.</span>
              ) : m.noAlcance ? (
                <span className="shrink-0 text-sm text-apagado">Já pode ser escalado aqui.</span>
              ) : jaNaEscala.has(m.id) ? (
                <span className="shrink-0 text-sm text-apagado">Já está na escala.</span>
              ) : (
                <Button type="button" variant="secundario" size="sm" disabled={salvando} aria-label={`Trazer ${quem}`} onClick={() => void trazer(m.id, quem)}>Trazer</Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
