import { Link } from '@tanstack/react-router';
import { LIMITE_DE_PROXIMOS, type MeuServico } from 'contratos';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { DetalheDoServico } from '@/componentes/inicio/DetalheDoServico';
import { estiloDaMarca } from '@/lib/cores';
import { sentir } from '@/lib/sensacao';
import { diaDaSemanaCurto, diaDoMes, emServicoAgora, horarioCurto, rotuloDoCartao } from '@/lib/proximos-servicos';
import { cn } from '@/lib/utils';

const calmo = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Os próximos serviços do militar (6.55, em placas desde a 6.102.1), logo abaixo do alto da tela inicial: uma placa por serviço, com o dia da semana, o dia do mês,
 * o serviço, o horário e o fio de cima na cor do serviço (a do cadastro). A do serviço que está acontecendo agora fica acesa, e a de uma escala em prévia diz
 * "Em prévia". Até seis, rolando de lado.
 *
 * Desde a 6.136 (item 150, forma B) a placa é um botão: abre o detalhe do serviço num painel logo abaixo das placas, com o bico apontando para ela. Outra placa troca o
 * conteúdo; a mesma placa, Esc ou "Fechar" fecham e devolvem o foco à placa. Se o serviço aberto sai da lista, o painel fecha.
 */
export function ProximosServicos({ servicos, agora }: { servicos: MeuServico[]; agora: Date }) {
  const titulo = useId();
  const idDoTitulo = useId();
  const idDaRegiao = useId();
  const [abertoId, setAbertoId] = useState<string | null>(null);
  // a direção da troca (outra placa à direita ou à esquerda) e a chave que reinicia o embarque
  const [troca, setTroca] = useState<{ dir: 1 | -1; n: number }>({ dir: 1, n: 0 });
  const placas = useRef(new Map<string, HTMLButtonElement>());
  const painel = useRef<HTMLDivElement>(null);
  const [bicoX, setBicoX] = useState(60);
  // ao fechar, o conteúdo recolhe junto com o painel e só depois sai
  const [saindo, setSaindo] = useState<MeuServico | null>(null);
  useEffect(() => {
    if (!saindo) return;
    const t = setTimeout(() => setSaindo(null), 320);
    return () => clearTimeout(t);
  }, [saindo]);
  const visiveis = servicos.slice(0, LIMITE_DE_PROXIMOS);
  const aberto = abertoId ? visiveis.find((s) => s.alocacaoId === abertoId) : undefined;
  const mostrado = aberto ?? saindo;
  const ordem = visiveis.map((s) => s.alocacaoId).join('|');

  // o serviço aberto saiu da lista (passou, ou a escala mudou): o painel fecha, sem erro e sem mostrar o de outra placa
  useEffect(() => {
    if (abertoId && !visiveis.some((s) => s.alocacaoId === abertoId)) setAbertoId(null);
  }, [abertoId, visiveis]);

  const fechar = (devolverFoco = true) => {
    const id = abertoId;
    setSaindo(visiveis.find((s) => s.alocacaoId === id) ?? null);
    setAbertoId(null);
    if (devolverFoco && id) placas.current.get(id)?.focus({ preventScroll: true });
  };

  const alternar = (s: MeuServico) => {
    if (abertoId === s.alocacaoId) { fechar(); return; }
    const antes = abertoId ? visiveis.findIndex((x) => x.alocacaoId === abertoId) : -1;
    const depois = visiveis.findIndex((x) => x.alocacaoId === s.alocacaoId);
    setTroca((t) => ({ dir: antes >= 0 && depois < antes ? -1 : 1, n: t.n + 1 }));
    setSaindo(null);
    setAbertoId(s.alocacaoId);
    sentir('abrir');
  };

  // o bico desliza até o meio da placa aberta (e acompanha a rolagem do trilho)
  const posicionarBico = useCallback(() => {
    if (!abertoId) return;
    const placa = placas.current.get(abertoId);
    const pn = painel.current;
    if (!placa || !pn) return;
    const a = placa.getBoundingClientRect();
    const b = pn.getBoundingClientRect();
    if (!b.width) return;
    setBicoX(Math.max(14, Math.min(b.width - 14, a.left + a.width / 2 - b.left)));
  }, [abertoId]);
  // também quando a lista muda com o painel aberto (a placa aberta muda de lugar)
  useLayoutEffect(() => { posicionarBico(); }, [posicionarBico, troca.n, ordem]);
  useEffect(() => {
    if (!abertoId) return;
    window.addEventListener('resize', posicionarBico);
    return () => window.removeEventListener('resize', posicionarBico);
  }, [abertoId, posicionarBico]);
  // como no mockup: na primeira abertura, depois de o painel descer, a página rola (só para baixo); a placa aberta fica logo abaixo do cabeçalho fixo (56 px), com o painel embaixo. Trocar de placa não rola
  const jaEstavaAberto = useRef(false);
  useEffect(() => {
    const primeira = abertoId !== null && !jaEstavaAberto.current;
    jaEstavaAberto.current = abertoId !== null;
    if (!primeira) return;
    const t = setTimeout(() => {
      const placa = placas.current.get(abertoId!);
      if (!placa) return;
      const topo = placa.getBoundingClientRect().top - 72;
      if (topo > 0) window.scrollBy({ top: topo, behavior: calmo() ? 'auto' : 'smooth' });
    }, 340);
    return () => clearTimeout(t);
  }, [abertoId]);

  const aoTeclar = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && abertoId) { e.preventDefault(); fechar(); }
  };

  return (
    <section aria-labelledby={titulo} className="grid min-w-0 gap-2.5" onKeyDown={aoTeclar}>
      <header className="flex items-center gap-3">
        <h2 id={titulo} className="font-cond text-nome font-semibold whitespace-nowrap">Seus próximos serviços</h2>
        <span aria-hidden className="h-px min-w-3 flex-1 bg-linear-to-r from-linha to-transparent" />
        <Link to="/minha-escala" className="inline-flex min-h-[var(--altura-controle)] items-center rounded-xs text-apoio whitespace-nowrap text-apagado underline underline-offset-4 hover:text-tinta">
          Ver a minha escala
        </Link>
      </header>
      {servicos.length === 0 ? (
        <p className="text-corpo text-apagado">Nenhum serviço marcado para você.</p>
      ) : (
        <>
          {/* a folga em volta (-m e p iguais) é para o brilho da placa acesa e o contorno do foco não serem cortados pela rolagem */}
          <ol onScroll={posicionarBico} className="-m-2 flex gap-2.5 overflow-x-auto p-2 max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden">
            {visiveis.map((s) => {
              const acesa = emServicoAgora(s, agora);
              // a escala ainda em prévia pode mudar: a placa diz, para ninguém tomar o serviço por certo
              const previa = s.estado === 'previa';
              const estaAberta = abertoId === s.alocacaoId;
              return (
                <li key={s.alocacaoId} className="flex-none">
                  <button
                    type="button"
                    ref={(el) => { if (el) placas.current.set(s.alocacaoId, el); else placas.current.delete(s.alocacaoId); }}
                    aria-expanded={estaAberta}
                    aria-controls={estaAberta ? idDaRegiao : undefined}
                    aria-label={`${rotuloDoCartao(s)}${acesa ? ', em serviço agora' : ''}${previa ? ', em prévia, pode mudar' : ''}. Abrir o serviço`}
                    onClick={() => alternar(s)}
                    style={{ '--cor': estiloDaMarca(s.cor).backgroundColor } as CSSProperties}
                    className={cn('placa-com-peso relative grid w-[136px] content-start overflow-hidden rounded-controle border border-linha bg-superficie px-3 pt-3.5 pb-3 text-left', acesa && 'placa-acesa border-brasa')}
                  >
                    <span aria-hidden data-fio className="absolute inset-x-0 top-0 h-1" style={estiloDaMarca(s.cor)} />
                    <div aria-hidden className="grid min-w-0 gap-1">
                      <div className="flex items-baseline justify-between gap-1.5">
                        <b className="font-numero text-placa font-bold tabular-nums">{diaDoMes(s.data)}</b>
                        <small className="text-apoio font-medium text-apagado">{diaDaSemanaCurto(s.data)}</small>
                      </div>
                      <span className="truncate font-cond text-corpo font-semibold">{s.servico}</span>
                      <span className="text-apoio whitespace-nowrap text-apagado">{horarioCurto(s.inicio, s.fim)}</span>
                      {previa && <span className="text-apoio font-medium whitespace-nowrap text-pendencia">Em prévia</span>}
                      {acesa && (
                        <span className="mt-0.5 flex items-center gap-1.5 text-apoio font-semibold whitespace-nowrap text-brasa">
                          <span data-lampada className="lampada size-2 flex-none rounded-full bg-brasa motion-safe:animate-lampada" />
                          <span>Em serviço agora</span>
                        </span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>
          {/* o painel do serviço (forma B): desce sob as placas, com o bico na placa aberta; some da leitura de tela quando fechado */}
          <div ref={painel} data-painel data-aberto={aberto ? '' : undefined} aria-hidden={aberto ? undefined : true} inert={!aberto} style={{ '--cor': mostrado ? estiloDaMarca(mostrado.cor).backgroundColor : 'transparent', '--x': `${bicoX}px`, '--dir': troca.dir } as CSSProperties} className="detalhe-painel -mt-0.5">
            <div>
              <div aria-hidden className="detalhe-bico"><i /></div>
              {mostrado && (
                <section
                  key={troca.n}
                  id={idDaRegiao}
                  role="region"
                  aria-labelledby={idDoTitulo}
                  className={cn('detalhe-casca detalhe-embarca overflow-hidden bg-superficie', troca.n > 1 && 'detalhe-troca')}
                >
                  <DetalheDoServico s={mostrado} agora={agora} aoFechar={() => fechar()} idDoTitulo={idDoTitulo} />
                </section>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
