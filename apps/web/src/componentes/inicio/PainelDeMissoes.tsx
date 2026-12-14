import { SeloDeEvidencia } from '@/componentes/inicio/SeloDeEvidencia';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { MinhasMissoes, MissaoAutomatica, MissaoCadastrada } from 'contratos';
import { ChevronRight } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import type { Eu } from '@/api/eu';
import { atualizarMissoes, consultaMissoes, consultaMissoesAutomaticas, desmarcarMissao, marcarMissao } from '@/api/missoes';
import { FaixaRefletiva } from '@/componentes/FaixaRefletiva';
import { JanelaDaMissao } from '@/componentes/missoes/JanelaDaMissao';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { hoje } from '@/lib/meses';
import { chaveDaAutomatica, linkDaAutomatica, origemDaMissao, textoDaAutomatica } from '@/lib/missoes';
import { MODULOS } from '@/lib/modulos';
import { sentir } from '@/lib/sensacao';
import { pedeMenosMovimento } from '@/lib/transicao-login/regra';
import { cn } from '@/lib/utils';
import { Carimbo } from './Carimbo';
import { Losango } from './Losango';

/** Quanto o carimbo fica sobre a linha antes de ela descer para as cumpridas: o bate e o tremor, menos de um segundo ao todo. */
const TEMPO_DO_CARIMBO = 700;

/**
 * As missões da tela inicial (6.102.4): as cadastradas e as automáticas, em consultas à parte (as automáticas demoram mais e o painel não espera). A instrução por ler só aparece a quem vê o módulo.
 */
export function useMissoes(eu: Eu) {
  const minhas = useQuery(consultaMissoes);
  const automaticas = useQuery(consultaMissoesAutomaticas(eu.unidade.id));
  const veInstrucoes = MODULOS.find((m) => m.id === 'instrucoes')!.ve(eu);
  const lista = Array.isArray(automaticas.data) ? automaticas.data.filter((m) => m.tipo !== 'instrucao' || veInstrucoes) : [];
  const dados = Array.isArray(minhas.data?.abertas) ? minhas.data : undefined;
  const estado: 'esperando' | 'pronto' | 'fora' = dados ? 'pronto' : minhas.isPending ? 'esperando' : 'fora';
  return { estado, dados, automaticas: lista, automaticasSabidas: automaticas.isSuccess && Array.isArray(automaticas.data) };
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * A coluna "Missões" (6.183.1): o título com o losango do número; as automáticas, que levam à tela que as resolve; as cadastradas, com a origem, o selo "Atrasada" e "Marcar como cumprida"; as cumpridas nas
 * últimas 24 horas, cada uma com o carimbo "Cumprida"; e "Ver todas as missões", que abre a tela de Missões. Ao cumprir, o carimbo bate na linha, ela treme, o número desce e a missão vai para as cumpridas;
 * quando tudo zera, "Tudo em dia" e a faixa refletiva passa uma vez.
 */
export function PainelDeMissoes({ eu, dados, automaticas, automaticasSabidas, emEvidenciaAte }: { eu: Eu; dados: MinhasMissoes; automaticas: MissaoAutomatica[]; automaticasSabidas: boolean; /** 6.183: a coluna está em evidência até este dia: o selo vai no cabeçalho (o fogo é do invólucro) */ emEvidenciaAte?: string }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const titulo = useId();
  const cumpridasTitulo = useId();
  const secao = useRef<HTMLElement>(null);
  const [batida, setBatida] = useState<string | null>(null);
  const [gravando, setGravando] = useState<string | null>(null);
  const [voz, setVoz] = useState('');
  const [chegou, setChegou] = useState<string | null>(null);
  const [zerouAgora, setZerouAgora] = useState(false);
  const [cadastrando, setCadastrando] = useState(false);
  const focarProxima = useRef(false);
  const total = automaticas.length + dados.abertas.length;
  const calmo = pedeMenosMovimento();
  const dia = hoje();

  useLayoutEffect(() => {
    if (!focarProxima.current) return;
    focarProxima.current = false;
    (secao.current?.querySelector<HTMLElement>('[data-marcar]') ?? secao.current)?.focus();
  }, [dados]);

  async function cumprir(m: MissaoCadastrada) {
    if (gravando) return;
    setGravando(m.id);
    setVoz('');
    try {
      await marcarMissao(m.id);
      // o baque do carimbo (6.102.9) é de cumprir a missão, e não do desenho: com menos movimento o carimbo grande nem chega a aparecer, e o som sai do mesmo jeito (só a chave decide)
      sentir('carimbo');
      setBatida(m.id);
      if (!pedeMenosMovimento()) await espera(TEMPO_DO_CARIMBO);
      await queryClient.cancelQueries({ queryKey: consultaMissoes.queryKey });
      focarProxima.current = true;
      setChegou(m.id);
      setZerouAgora(total === 1);
      setVoz(`Missão cumprida: ${m.texto}`);
      // a linha desce para as cumpridas na hora; a resposta de depois confirma
      queryClient.setQueryData(consultaMissoes.queryKey, (agora) =>
        agora && { ...agora, abertas: agora.abertas.filter((x) => x.id !== m.id), cumpridas: [{ ...m, cumpridaEm: new Date().toISOString(), atrasada: false, possoDesmarcar: true }, ...agora.cumpridas.filter((x) => x.id !== m.id)] },
      );
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
    } finally {
      setBatida(null);
      setGravando(null);
      void atualizarMissoes(queryClient);
    }
  }

  async function desmarcar(m: MissaoCadastrada) {
    if (gravando) return;
    setGravando(m.id);
    setZerouAgora(false);
    setVoz('');
    try {
      await desmarcarMissao(m.id);
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
    } finally {
      await atualizarMissoes(queryClient);
      setGravando(null);
    }
  }

  /** "Cumprida por …", na "uma vez basta" cumprida por outra pessoa (sem o nome, se o militar foi apagado). */
  const quemCumpriu = (m: MissaoCadastrada) => {
    if (m.modo !== 'uma_vez') return null;
    if (!m.cumpridaPor) return null;
    const euMesmo = m.cumpridaPor.posto === eu.militar.postoGrad && m.cumpridaPor.nomeGuerra === eu.militar.nomeGuerra;
    return euMesmo ? null : `Cumprida por ${m.cumpridaPor.posto} ${m.cumpridaPor.nomeGuerra}`;
  };

  return (
    // o carimbo bate ampliado: o painel corta o que passa dele (sem isso a página ganharia rolagem para o lado por um instante)
    <section ref={secao} tabIndex={-1} aria-labelledby={titulo} className="quinas-vermelhas chanfrado grid min-w-0 content-start gap-1 overflow-clip bg-casco px-4 py-3.5 outline-offset-[-4px]">
      <header className="flex min-h-[var(--altura-controle)] flex-wrap items-center gap-2">
        <h2 id={titulo} className="font-cond text-nome font-semibold">Missões</h2>
        {total > 0 && <Losango key={total} n={total} className={chegou && !calmo ? 'losango-pop' : undefined} />}
        {emEvidenciaAte && <SeloDeEvidencia ate={emEvidenciaAte} />}
        {dados.podeCadastrar && (
          <Button type="button" variant="link" className="ml-auto min-h-[var(--altura-controle)] px-1 text-apoio text-apagado hover:text-tinta" onClick={() => setCadastrando(true)}>
            Nova missão
          </Button>
        )}
      </header>

      {total > 0 && (
        <ul className="grid">
          {automaticas.map((m) => (
            <li key={chaveDaAutomatica(m)} className="border-t border-linha first:border-t-0">
              <Link {...linkDaAutomatica(m)} className="group grid min-h-11 grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 rounded-xs py-2 hover:bg-casco2">
                <span className="text-corpo font-semibold">{textoDaAutomatica(m)}</span>
                <ChevronRight aria-hidden className="size-4 text-apagado group-hover:text-tinta" />
                {m.tipo === 'vagas' && (
                  <span className="col-span-2 flex items-center gap-2">
                    <span aria-hidden className="h-1 min-w-0 flex-1 overflow-hidden bg-casco3">
                      <span className="block h-full bg-linear-to-r from-alerta to-brasa" style={{ width: `${m.obrigatorias ? Math.round((100 * m.preenchidas) / m.obrigatorias) : 0}%` }} />
                    </span>
                    <span className="font-numero text-corpo leading-none font-bold text-brasa tabular-nums">{`${m.preenchidas}/${m.obrigatorias}`}</span>
                  </span>
                )}
              </Link>
            </li>
          ))}
          {dados.abertas.map((m) => (
            <li key={m.id} className={cn('relative border-t border-linha py-2.5 first:border-t-0', batida === m.id && !calmo && 'linha-batida')}>
              <div className="grid gap-1">
                <p className={cn('text-corpo font-semibold [overflow-wrap:anywhere]', batida === m.id && 'text-apagado')}>{m.texto}</p>
                <p className="flex flex-wrap items-center gap-x-2 text-apoio text-apagado">
                  <span>{origemDaMissao(m, dia)}</span>
                  {m.atrasada && <span className="rounded-xs bg-pendencia-fundo px-1.5 font-semibold text-pendencia">Atrasada</span>}
                </p>
                <Button type="button" data-marcar variant="secundario" size="sm" className="mt-0.5 h-[var(--altura-controle)] justify-self-start" aria-disabled={gravando !== null} onClick={() => void cumprir(m)}>
                  Marcar como cumprida
                </Button>
              </div>
              {batida === m.id && <Carimbo tamanho="grande" className="pointer-events-none absolute top-1/2 right-3 -mt-7" />}
            </li>
          ))}
        </ul>
      )}

      {total === 0 && automaticasSabidas && (
        <div className="grid gap-1 pt-1 pb-2">
          <span className="relative mb-2 block overflow-hidden rounded-full">
            <FaixaRefletiva modo="cheia" tamanho="fina" />
            {zerouAgora && !calmo && <span aria-hidden data-faixa-passa className="faixa-passa" />}
          </span>
          <b className="font-cond text-bloco font-bold">Tudo em dia</b>
          <small className="text-apoio text-apagado">Nenhuma missão pendente</small>
        </div>
      )}

      {dados.cumpridas.length > 0 && (
        <div className="mt-1 border-t border-dashed border-linha pt-2">
          <h3 id={cumpridasTitulo} className="text-apoio text-apagado">Cumpridas nas últimas 24 horas</h3>
          <ul aria-labelledby={cumpridasTitulo} className="grid">
            {dados.cumpridas.map((m) => {
              const por = quemCumpriu(m);
              return (
                <li key={m.id} className={cn('flex min-h-8 items-center gap-2 py-0.5', chegou === m.id && !calmo && 'linha-chega')}>
                  {/* o carimbo da lista diz a palavra (6.183.1); o grande, que bate na linha ao cumprir, segue desenho */}
                  <span data-carimbo="pequeno" className="flex-none -rotate-[4deg] rounded-xs border-[1.5px] border-alerta px-1.5 font-cond text-apoio leading-4 font-bold text-alerta">
                    Cumprida
                  </span>
                  <span className="grid min-w-0 flex-1 text-apoio text-apagado">
                    <span className="[overflow-wrap:anywhere]">{m.texto}</span>
                    {por && <small className="text-apoio">{por}</small>}
                  </span>
                  {m.possoDesmarcar && (
                    <Button type="button" variant="link" className="min-h-[var(--altura-controle)] flex-none px-1 text-apoio text-apagado hover:text-tinta" aria-disabled={gravando !== null} onClick={() => void desmarcar(m)}>
                      Desmarcar
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {dados.cadastrei && (
        <Link to="/missoes" search={{ aba: 'cadastrei' }} className="inline-flex min-h-[var(--altura-controle)] items-center justify-self-start rounded-xs text-apoio text-apagado underline underline-offset-4 hover:text-tinta">
          Acompanhar as que cadastrei
        </Link>
      )}
      <Link to="/missoes" className="inline-flex min-h-[var(--altura-controle)] items-center justify-self-start rounded-xs text-apoio text-apagado underline underline-offset-4 hover:text-tinta">
        Ver todas as missões
      </Link>
      <span role="status" className="sr-only">{voz}</span>
      {cadastrando && <JanelaDaMissao eu={eu} aoFechar={() => setCadastrando(false)} />}
    </section>
  );
}
