import { Link } from '@tanstack/react-router';
import { mesPorExtenso, type GrupoDaGrade } from 'contratos';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Dialog, Popover } from 'radix-ui';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/componentes/ui/button';
import { estiloDaCor } from '@/lib/cores';
import { diaDaSemanaPorExtenso } from '@/lib/meses';
import { resumoDoDia, type FiltroDaLegenda, type TipoDeServico } from '@/lib/resumo-do-dia';
import { useEhCelular } from '@/lib/useEhCelular';

const NOME_DO_TIPO: Record<TipoDeServico, string> = { ordinario: 'Ordinário', pjes: 'PJES', diaria: 'Diária' };

/** O clique nestes não fecha o resumo: o número de um dia (ele troca ou fecha) e a legenda (o resumo acompanha o filtro). */
const NAO_FECHA = '[data-dia-do-resumo], [data-legenda]';

/** A altura do resumo no computador, em px: no máximo 576; com menos de 240 livres debaixo do número do dia, ele vira para cima. */
const MAXIMO = 576;
const MINIMO_DEBAIXO = 240;

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "Quinta-feira, 3 de dezembro" */
export function tituloDoDia(data: string): string {
  const semana = diaDaSemanaPorExtenso(data);
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${Number(data.slice(8))} de ${mesPorExtenso(data.slice(0, 7)).split(' de ')[0]}`;
}

const botaoDoDia = (data: string) => document.querySelector<HTMLElement>(`[data-dia-do-resumo="${data}"]`);

/**
 * O resumo do dia marcado na Grade (6.110): quantos estão escalados, por tipo e por serviço, os motoristas e os afastados, contando o que a Grade mostra. No computador fica
 * preso ao número do dia; no celular é uma folha que sobe de baixo. Só lê.
 */
export function ResumoDoDia({ data, dias, grupos, filtro = null, filtradoPor, aoMudarDia, aoFechar }: {
  data: string;
  /** os dias do mês da Grade, em ordem: as setas não saem dele */
  dias: string[];
  /** o que a Grade mostra: os grupos abertos, já com a equipe e a busca aplicadas */
  grupos: GrupoDaGrade[];
  filtro?: FiltroDaLegenda | null;
  /** o nome do item da legenda que filtra */
  filtradoPor?: string;
  aoMudarDia: (data: string) => void;
  aoFechar: () => void;
}) {
  const celular = useEhCelular();
  const titulo = tituloDoDia(data);
  const conteudo = useRef<HTMLDivElement>(null);
  const saiuPorFora = useRef(false);
  const dataAtual = useRef(data);
  dataAtual.current = data;
  const [ancora, setAncora] = useState<{ botao: HTMLElement; livre: number } | null>(null);
  useLayoutEffect(() => {
    const botao = botaoDoDia(data);
    // trocando pelas setas, a coluna do dia vem para a vista
    botao?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    setAncora(botao ? { botao, livre: window.innerHeight - botao.getBoundingClientRect().bottom - 16 } : null);
  }, [data]);
  const i = dias.indexOf(data);
  const anterior = dias[i - 1];
  const seguinte = dias[i + 1];
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
      e.preventDefault();
      const destino = e.key === 'ArrowLeft' ? anterior : seguinte;
      if (destino) aoMudarDia(destino);
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [anterior, seguinte, aoMudarDia]);

  /** O foco vai para o resumo (as setas já valem), e, ao fechar pelo teclado ou pelo próprio resumo, volta ao número do dia. */
  const foco = {
    onOpenAutoFocus: (e: Event) => {
      e.preventDefault();
      conteudo.current?.focus();
    },
    onCloseAutoFocus: (e: Event) => {
      e.preventDefault();
      if (!saiuPorFora.current) botaoDoDia(dataAtual.current)?.focus();
    },
  };
  const seta = (destino: string | undefined, rotulo: string, icone: ReactNode) => (
    <Button type="button" variant="discreto" size="icon" aria-label={rotulo} disabled={!destino} onClick={() => destino && aoMudarDia(destino)}>
      {icone}
    </Button>
  );
  const cabecalho = (nome: ReactNode) => (
    <div className="flex items-center gap-1 border-b border-linha px-2 py-1.5">
      {seta(anterior, 'Dia anterior', <ChevronLeft aria-hidden />)}
      <div className="min-w-0 flex-1 text-center font-cond text-nome font-semibold">{nome}</div>
      {seta(seguinte, 'Próximo dia', <ChevronRight aria-hidden />)}
      {celular && (
        <Button type="button" variant="discreto" size="icon" aria-label="Fechar o resumo do dia" onClick={aoFechar}>
          <X aria-hidden />
        </Button>
      )}
    </div>
  );
  const corpo = <Corpo data={data} grupos={grupos} filtro={filtro} filtradoPor={filtradoPor} />;

  if (celular) {
    return (
      <Dialog.Root open onOpenChange={(aberto) => !aberto && aoFechar()}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-veu/45" />
          <Dialog.Content
            ref={conteudo}
            tabIndex={-1}
            aria-describedby={undefined}
            data-folha-de-baixo=""
            {...foco}
            className="fixed inset-x-0 bottom-0 z-50 flex max-h-[75dvh] flex-col rounded-t-2xl border-t border-linha bg-superficie text-tinta shadow-por-cima outline-none"
          >
            <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-linha" />
            {cabecalho(<Dialog.Title className="truncate">{titulo}</Dialog.Title>)}
            <div className="overflow-y-auto">{corpo}</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }
  if (!ancora) return null;
  return (
    <Popover.Root open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <Popover.Anchor virtualRef={{ current: ancora.botao }} />
      <Popover.Portal>
        <Popover.Content
          ref={conteudo}
          tabIndex={-1}
          side="bottom"
          align="center"
          sideOffset={6}
          collisionPadding={8}
          aria-label={titulo}
          {...foco}
          // debaixo do número do dia, sem cobrir a legenda: a altura é a que cabe ali, com a rolagem por dentro (com pouco espaço, ele vira para cima)
          style={ancora.livre >= MINIMO_DEBAIXO ? { maxHeight: Math.min(ancora.livre, MAXIMO) } : undefined}
          onInteractOutside={(e) => {
            if (e.target instanceof Element && e.target.closest(NAO_FECHA)) e.preventDefault();
            else saiuPorFora.current = true;
          }}
          className="z-50 flex max-h-(--radix-popover-content-available-height) w-80 flex-col rounded-superficie border border-linha bg-superficie font-sans text-tinta shadow-por-cima outline-none"
        >
          {cabecalho(<h2 className="truncate">{titulo}</h2>)}
          <div className="overflow-y-auto">{corpo}</div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Corpo({ data, grupos, filtro, filtradoPor }: { data: string; grupos: GrupoDaGrade[]; filtro: FiltroDaLegenda | null; filtradoPor?: string }) {
  const r = resumoDoDia(grupos, data, filtro);
  return (
    <div className="grid gap-3 px-4 py-3">
      <div>
        <p className="flex items-baseline gap-2 text-corpo text-apagado">
          <strong className="font-cond text-titulo font-bold text-tinta">{r.total}</strong>
          {r.total === 1 ? ' militar escalado' : ' militares escalados'}
        </p>
        {filtradoPor && <p className="text-apoio text-apagado">Filtrado por: {filtradoPor}</p>}
        {r.madrugadaDeFora && <p className="text-apoio text-apagado">A madrugada do dia 1º fica de fora: ela está no mês seguinte.</p>}
      </div>
      {r.porTipo.map((t) => (
        <div key={t.tipo} role="group" aria-label={`${NOME_DO_TIPO[t.tipo]}: ${t.total}`} className="grid gap-1">
          <div className="flex items-baseline justify-between font-cond text-corpo font-semibold">
            <span>{NOME_DO_TIPO[t.tipo]}</span>
            <span>{t.total}</span>
          </div>
          {/* o comprimento é a parte do tipo no total do dia; as cores dividem a barra entre os serviços dele */}
          <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-passa">
            <span className="flex h-full gap-px" style={{ width: `${(t.total / r.total) * 100}%` }}>
              {t.servicos.map((s) => (
                <span key={s.id} style={{ flexGrow: s.total, backgroundColor: estiloDaCor(s.cor).backgroundColor }} />
              ))}
            </span>
          </span>
          <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-apoio text-apagado">
            {t.servicos.map((s) => (
              <li key={s.id} className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-sm" style={estiloDaCor(s.cor)} />
                {s.nome} {s.total}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {r.motoristas.length > 0 && (
        <div className="grid gap-1 border-t border-linha pt-3">
          <h3 className="font-cond text-corpo font-semibold">Motoristas</h3>
          <ul aria-label="Motoristas" className="grid gap-1.5">
            {r.motoristas.map((m, i) => (
              <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-corpo">
                <span className="truncate font-semibold">{m.nome}</span>
                <span className="text-right">{m.servico}</span>
                <span className="text-apoio text-apagado">{m.cnh ? `CNH ${m.cnh}` : 'CNH não informada'}</span>
                <span className="text-right text-apoio text-apagado">{m.inicio}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-linha pt-3">
        <p className="text-corpo text-apagado">{plural(r.afastados, 'afastado no dia', 'afastados no dia')}</p>
        <Link to="/efetivo-por-dia" search={{ data }} className="text-corpo font-semibold text-vinho-texto underline underline-offset-2">
          Abrir o Efetivo do dia
        </Link>
      </div>
    </div>
  );
}
