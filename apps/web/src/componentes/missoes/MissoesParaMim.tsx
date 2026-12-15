import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { PERIODOS_DAS_MISSOES, SITUACOES_DAS_MISSOES, type MissaoAutomatica, type MissaoCadastrada, type PeriodoDasMissoes, type SituacaoDasMissoes } from 'contratos';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { mensagemDe } from '@/api/cliente';
import type { Eu } from '@/api/eu';
import { atualizarMissoes, consultaMissoesParaMim, desmarcarMissao, marcarMissao } from '@/api/missoes';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Label } from '@/componentes/ui/label';
import { chaveDaAutomatica, diaEMes, diaEMesDoInstante, linkDaAutomatica, textoDaAutomatica } from '@/lib/missoes';
import { cn } from '@/lib/utils';

const SITUACOES: Record<SituacaoDasMissoes, string> = { pendentes: 'Pendentes', atrasadas: 'Atrasadas', cumpridas: 'Cumpridas', todas: 'Todas' };
/** O título da lista, só para o leitor de tela: é para onde o foco vai quando não sobra outro botão. */
const TITULOS: Record<SituacaoDasMissoes, string> = { pendentes: 'Missões pendentes', atrasadas: 'Missões atrasadas', cumpridas: 'Missões cumpridas', todas: 'Todas as missões' };
const PERIODOS: Record<PeriodoDasMissoes, string> = { '7d': 'Últimos 7 dias', '30d': 'Últimos 30 dias', mes: 'Este mês', tudo: 'Todo o período' };

/** O botão da linha: baixo como no mockup (32 px no computador; 44 px no celular, para o dedo). */
const ACAO = 'h-8 px-3 text-apoio max-md:h-11';

type Selo = 'pendente' | 'atrasada' | 'cumprida';
const SELOS: Record<Selo, { rotulo: string; classe: string }> = {
  pendente: { rotulo: 'Pendente', classe: 'border border-linha bg-passa text-tinta' },
  atrasada: { rotulo: 'Atrasada', classe: 'bg-pendencia-fundo text-pendencia' },
  cumprida: { rotulo: 'Cumprida', classe: 'bg-aprovado-fundo text-aprovado' },
};

/** O prazo, ou o cumprimento, como a linha de baixo diz. "Por <nome>" só na "uma vez basta" cumprida por outra pessoa: a própria pessoa não se vê citada (como na coluna da tela inicial). */
function quandoDaMissao(m: MissaoCadastrada, eu: Eu): string {
  if (m.cumpridaEm) {
    const euMesmo = !!m.cumpridaPor && m.cumpridaPor.posto === eu.militar.postoGrad && m.cumpridaPor.nomeGuerra === eu.militar.nomeGuerra;
    return `cumprida em ${diaEMesDoInstante(m.cumpridaEm)}${m.cumpridaPor && !euMesmo ? `, por ${m.cumpridaPor.posto} ${m.cumpridaPor.nomeGuerra}` : ''}`;
  }
  if (!m.prazo) return 'sem prazo';
  return m.atrasada ? `venceu em ${diaEMes(m.prazo)}` : `até ${diaEMes(m.prazo)}`;
}

/**
 * A aba "Para mim" da tela de Missões (6.183.1): a situação (com a contagem de cada uma) e o período, a lista e o que se faz em cada missão. As automáticas (as que o sistema junta sozinho) só aparecem em
 * "Pendentes" e em "Todas", sem passar pelo período, e entram na contagem dessas duas. O período olha o prazo nas pendentes e a data do cumprimento nas cumpridas: quem corta é a API.
 */
export function MissoesParaMim({ eu, automaticas, automaticasSabidas }: { eu: Eu; automaticas: MissaoAutomatica[]; automaticasSabidas: boolean }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const ids = useId();
  const [situacao, setSituacao] = useState<SituacaoDasMissoes>('pendentes');
  const [periodo, setPeriodo] = useState<PeriodoDasMissoes>('30d');
  const [gravando, setGravando] = useState<string | null>(null);
  // o que o leitor de tela ouve depois de marcar ou desmarcar, e para onde o foco vai (a missão da linha seguinte, ou o título da lista)
  const [voz, setVoz] = useState('');
  const [foco, setFoco] = useState<{ proxima: string | null } | null>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const tituloDaLista = useRef<HTMLHeadingElement>(null);
  const consulta = useQuery({ ...consultaMissoesParaMim({ situacao, periodo }), placeholderData: keepPreviousData });
  const dados = consulta.data;
  const dasAutomaticas = automaticasSabidas ? automaticas.length : 0;
  const comAutomaticas = situacao === 'pendentes' || situacao === 'todas';
  const mostradas = comAutomaticas ? automaticas : [];

  // depois de gravar, o foco vai ao botão da missão seguinte da lista; sem ela, ao título da lista (a linha que foi marcada pode sair da lista, e o foco não pode ficar solto)
  useEffect(() => {
    if (!foco) return;
    setFoco(null);
    const proximo = foco.proxima ? raiz.current?.querySelector<HTMLElement>(`[data-missao="${foco.proxima}"] [data-acao]`) : null;
    (proximo ?? tituloDaLista.current)?.focus();
  }, [foco]);

  /** `anuncio`: a frase para o leitor de tela, dita só quando a gravação deu certo. */
  async function agir(m: MissaoCadastrada, acao: () => Promise<unknown>, anuncio: string) {
    if (gravando) return;
    setGravando(m.id);
    setVoz('');
    // o botão seguinte: o da próxima missão da lista que tem um (a da API, que é a que a tela mostra)
    const itens = dados?.itens ?? [];
    const proxima = itens.slice(itens.findIndex((x) => x.id === m.id) + 1).find((x) => x.cumpridaEm ? x.possoDesmarcar : true)?.id ?? null;
    let deuCerto = false;
    try {
      await acao();
      deuCerto = true;
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
    } finally {
      await atualizarMissoes(queryClient);
      setGravando(null);
    }
    if (deuCerto) {
      setVoz(anuncio);
      setFoco({ proxima });
    }
  }

  const contagem = (s: SituacaoDasMissoes) => (dados ? dados.contagens[s] + (s === 'pendentes' || s === 'todas' ? dasAutomaticas : 0) : null);

  return (
    <div ref={raiz} className="grid gap-3.5">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <div className="grid gap-1">
          <span id={`${ids}-situacao`} className="text-apoio font-semibold text-apagado">Situação</span>
          <span role="group" aria-labelledby={`${ids}-situacao`} className="inline-flex flex-wrap rounded-controle border border-encaixe bg-superficie p-[3px]">
            {SITUACOES_DAS_MISSOES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={situacao === s}
                aria-label={`${SITUACOES[s]}${contagem(s) === null ? '' : `, ${contagem(s)}`}`}
                onClick={() => setSituacao(s)}
                className="inline-flex min-h-8 items-center rounded-xs px-3 text-apoio font-medium text-tinta transition-colors hover:bg-passa aria-pressed:bg-tinta aria-pressed:text-superficie max-md:min-h-11"
              >
                {SITUACOES[s]}
                <span className="ml-1.5 opacity-70 tabular-nums">{contagem(s)}</span>
              </button>
            ))}
          </span>
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${ids}-periodo`} className="text-apoio font-semibold text-apagado">Período</Label>
          <Selecao id={`${ids}-periodo`} value={periodo} onChange={(e) => setPeriodo(e.target.value as PeriodoDasMissoes)} className="w-auto">
            {PERIODOS_DAS_MISSOES.map((p) => <option key={p} value={p}>{PERIODOS[p]}</option>)}
          </Selecao>
        </div>
      </div>

      <h2 ref={tituloDaLista} tabIndex={-1} className="sr-only focus-visible:not-sr-only focus-visible:text-apoio focus-visible:font-semibold focus-visible:text-apagado">{TITULOS[situacao]}</h2>
      <span role="status" className="sr-only">{voz}</span>
      {consulta.isPending && <Espera />}
      {consulta.isError && !dados && <p role="alert" className="text-corpo text-alerta">{mensagemDe(consulta.error)}</p>}
      {dados && (
        dados.itens.length + mostradas.length === 0 ? (
          <p className="rounded-superficie border border-linha bg-superficie px-4 py-7 text-center text-corpo text-apagado">Nenhuma missão nesta situação e neste período.</p>
        ) : (
          <ul aria-busy={consulta.isPlaceholderData} className={cn('overflow-hidden rounded-superficie border border-linha bg-superficie', consulta.isPlaceholderData && 'opacity-70')}>
            {mostradas.map((m) => (
              <LinhaDaLista key={chaveDaAutomatica(m)} texto={textoDaAutomatica(m)} selo="pendente" origem="Automática" quando={null} acao={<Link {...linkDaAutomatica(m)} className="inline-flex h-8 items-center rounded-controle border border-encaixe bg-superficie px-3 text-apoio font-medium hover:border-tinta max-md:h-11">Resolver</Link>} />
            ))}
            {dados.itens.map((m) => (
              <LinhaDaLista
                key={m.id}
                texto={m.texto}
                selo={m.cumpridaEm ? 'cumprida' : m.atrasada ? 'atrasada' : 'pendente'}
                origem={`Do ${m.autor.posto} ${m.autor.nomeGuerra}`}
                quando={quandoDaMissao(m, eu)}
                id={m.id}
                acao={
                  m.cumpridaEm ? (
                    m.possoDesmarcar ? <Button type="button" variant="secundario" size="sm" data-acao className={ACAO} aria-disabled={gravando !== null} onClick={() => void agir(m, () => desmarcarMissao(m.id), `Missão desmarcada: ${m.texto}.`)}>Desmarcar</Button> : null
                  ) : (
                    <Button type="button" variant="secundario" size="sm" data-acao className={ACAO} aria-disabled={gravando !== null} onClick={() => void agir(m, () => marcarMissao(m.id), `Missão cumprida: ${m.texto}.`)}>Marcar como cumprida</Button>
                  )
                }
              />
            ))}
          </ul>
        )
      )}
    </div>
  );
}

function LinhaDaLista({ id, texto, selo, origem, quando, acao }: { id?: string; texto: string; selo: Selo; origem: string; quando: string | null; acao: ReactNode }) {
  return (
    <li data-missao={id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 not-first:border-t not-first:border-linha max-md:grid-cols-1">
      <b className="text-corpo font-semibold [overflow-wrap:anywhere]">{texto}</b>
      {acao && <span className="row-span-2 max-md:row-auto max-md:justify-self-start">{acao}</span>}
      <small className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-apoio text-apagado">
        <span className={cn('inline-flex rounded-xs px-1.5 text-apoio font-semibold', SELOS[selo].classe)}>{SELOS[selo].rotulo}</span>
        <span>{origem}</span>
        {quando && <span>{quando}</span>}
      </small>
    </li>
  );
}
