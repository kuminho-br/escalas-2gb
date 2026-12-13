import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { PERIODOS_DAS_MISSOES, SITUACOES_DAS_MISSOES, type MissaoAutomatica, type MissaoCadastrada, type PeriodoDasMissoes, type SituacaoDasMissoes } from 'contratos';
import { useId, useState, type ReactNode } from 'react';
import { mensagemDe } from '@/api/cliente';
import { atualizarMissoes, consultaMissoesParaMim, desmarcarMissao, marcarMissao } from '@/api/missoes';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Label } from '@/componentes/ui/label';
import { chaveDaAutomatica, diaEMes, diaEMesDoInstante, linkDaAutomatica, textoDaAutomatica } from '@/lib/missoes';
import { cn } from '@/lib/utils';

const SITUACOES: Record<SituacaoDasMissoes, string> = { pendentes: 'Pendentes', atrasadas: 'Atrasadas', cumpridas: 'Cumpridas', todas: 'Todas' };
const PERIODOS: Record<PeriodoDasMissoes, string> = { '7d': 'Últimos 7 dias', '30d': 'Últimos 30 dias', mes: 'Este mês', tudo: 'Todo o período' };

/** O botão da linha: baixo como no mockup (32 px no computador; 44 px no celular, para o dedo). */
const ACAO = 'h-8 px-3 text-apoio max-md:h-11';

type Selo = 'pendente' | 'atrasada' | 'cumprida';
const SELOS: Record<Selo, { rotulo: string; classe: string }> = {
  pendente: { rotulo: 'Pendente', classe: 'border border-linha bg-passa text-tinta' },
  atrasada: { rotulo: 'Atrasada', classe: 'bg-pendencia-fundo text-pendencia' },
  cumprida: { rotulo: 'Cumprida', classe: 'bg-aprovado-fundo text-aprovado' },
};

/** O prazo, ou o cumprimento, como a linha de baixo diz. */
function quandoDaMissao(m: MissaoCadastrada): string {
  if (m.cumpridaEm) return `cumprida em ${diaEMesDoInstante(m.cumpridaEm)}${m.cumpridaPor ? `, por ${m.cumpridaPor.posto} ${m.cumpridaPor.nomeGuerra}` : ''}`;
  if (!m.prazo) return 'sem prazo';
  return m.atrasada ? `venceu em ${diaEMes(m.prazo)}` : `até ${diaEMes(m.prazo)}`;
}

/**
 * A aba "Para mim" da tela de Missões (6.183.1): a situação (com a contagem de cada uma) e o período, a lista e o que se faz em cada missão. As automáticas (as que o sistema junta sozinho) só aparecem em
 * "Pendentes" e em "Todas", sem passar pelo período, e entram na contagem dessas duas. O período olha o prazo nas pendentes e a data do cumprimento nas cumpridas: quem corta é a API.
 */
export function MissoesParaMim({ automaticas, automaticasSabidas }: { automaticas: MissaoAutomatica[]; automaticasSabidas: boolean }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const ids = useId();
  const [situacao, setSituacao] = useState<SituacaoDasMissoes>('pendentes');
  const [periodo, setPeriodo] = useState<PeriodoDasMissoes>('30d');
  const [gravando, setGravando] = useState<string | null>(null);
  const consulta = useQuery({ ...consultaMissoesParaMim({ situacao, periodo }), placeholderData: keepPreviousData });
  const dados = consulta.data;
  const dasAutomaticas = automaticasSabidas ? automaticas.length : 0;
  const comAutomaticas = situacao === 'pendentes' || situacao === 'todas';
  const mostradas = comAutomaticas ? automaticas : [];

  async function agir(id: string, acao: () => Promise<unknown>) {
    if (gravando) return;
    setGravando(id);
    try {
      await acao();
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
    } finally {
      await atualizarMissoes(queryClient);
      setGravando(null);
    }
  }

  const contagem = (s: SituacaoDasMissoes) => (dados ? dados.contagens[s] + (s === 'pendentes' || s === 'todas' ? dasAutomaticas : 0) : null);

  return (
    <div className="grid gap-3.5">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <div className="grid gap-1">
          <span id={`${ids}-situacao`} className="text-apoio font-semibold text-apagado">Situação</span>
          <span role="group" aria-labelledby={`${ids}-situacao`} className="inline-flex flex-wrap rounded-controle border border-encaixe bg-superficie p-[3px]">
            {SITUACOES_DAS_MISSOES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={situacao === s}
                onClick={() => setSituacao(s)}
                className="inline-flex min-h-8 items-center rounded-xs px-3 text-apoio font-medium text-tinta transition-colors hover:bg-passa aria-pressed:bg-tinta aria-pressed:text-white max-md:min-h-11"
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
                quando={quandoDaMissao(m)}
                acao={
                  m.cumpridaEm ? (
                    m.possoDesmarcar ? <Button type="button" variant="secundario" size="sm" className={ACAO} aria-disabled={gravando !== null} onClick={() => void agir(m.id, () => desmarcarMissao(m.id))}>Desmarcar</Button> : null
                  ) : (
                    <Button type="button" variant="secundario" size="sm" className={ACAO} aria-disabled={gravando !== null} onClick={() => void agir(m.id, () => marcarMissao(m.id))}>Marcar como cumprida</Button>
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

function LinhaDaLista({ texto, selo, origem, quando, acao }: { texto: string; selo: Selo; origem: string; quando: string | null; acao: ReactNode }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 not-first:border-t not-first:border-linha max-md:grid-cols-1">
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
