import { useEffect, useId, useRef } from 'react';
import type { QuadroDeAvisos as Quadro } from 'contratos';
import { diaEMesBr } from '@/lib/meses';
import { cn } from '@/lib/utils';
import type { CaixasDoPainel } from '@/api/mural';
import { CaixasDoMural } from './CaixasDoMural';
import type { ModoDaJanela } from './JanelaDoAviso';

export type PainelDosAvisos = {
  aoAbrirJanela: (modo: ModoDaJanela) => void;
  /** o aviso recém-publicado: quem publica passa a vê-lo, mesmo que ele fique fora da parte à vista da lista */
  mostrar?: string | null;
  /** as caixas "Das unidades acima", "Da minha unidade" e "Das unidades abaixo" (6.228): só para quem tem nível de acesso; o militar comum não as vê */
  caixas?: CaixasDoPainel;
};

const acao = 'inline-flex min-h-[var(--altura-controle)] items-center rounded-xs text-apoio font-medium text-apagado underline underline-offset-4 hover:text-tinta';

/**
 * O painel de avisos (6.56, em lista desde a 6.102.1), ao lado da foto: todos os avisos empilhados, o fixado primeiro com a marca em brasa; o painel
 * rola por dentro quando não cabem. Cada aviso mostra o título, o texto e "{posto} {nome de guerra}, {dd/mm}, {unidade}"; quem pode alterar vê
 * "Editar" e "Retirar" nele. Quem pode publicar em alguma unidade vê "Novo aviso". Sem aviso, o painel só existe para quem pode publicar. A janela
 * mora fora do painel (`aoAbrirJanela`).
 */
export function QuadroDeAvisos({ quadro, aoAbrirJanela, mostrar, caixas, className }: { quadro: Quadro; className?: string } & PainelDosAvisos) {
  const titulo = useId();
  const lista = useRef<HTMLUListElement>(null);
  const total = quadro.avisos.length;
  const chegou = !!mostrar && quadro.avisos.some((a) => a.id === mostrar);
  useEffect(() => {
    if (chegou) lista.current?.querySelector(`[data-aviso="${mostrar}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [chegou, mostrar]);
  // com as caixas à mão o painel não some mesmo vazio: é nele que se marcam de novo
  if (total === 0 && !quadro.podePublicar && !caixas) return null;

  return (
    // o painel recebe o foco quando um aviso é retirado (o botão "Retirar" saiu da tela)
    <section aria-labelledby={titulo} data-painel-de-avisos tabIndex={-1} className={cn('flex min-h-0 min-w-0 flex-col gap-2 rounded-superficie border border-linha bg-superficie px-4 pt-2 pb-4 text-tinta', className)}>
      <header className="flex items-center gap-2">
        <h2 id={titulo} className="font-cond text-nome leading-none font-semibold">Avisos</h2>
        {total > 0 && <span data-quantos-avisos className="rounded-full bg-alerta px-1.5 text-apoio font-semibold text-white">{total}</span>}
        {quadro.podePublicar && (
          <button type="button" onClick={() => aoAbrirJanela({ tipo: 'publicar' })} className={cn(acao, 'ml-auto')}>
            Novo aviso
          </button>
        )}
        {!quadro.podePublicar && <span aria-hidden className="min-h-[var(--altura-controle)]" />}
      </header>
      {caixas && <CaixasDoMural assunto="avisos" rotulo="De onde vêm os avisos" origens={caixas.origens} comAbaixo={caixas.comAbaixo} aoMudar={caixas.mudar} />}
      {total === 0 ? (
        <p className="text-corpo text-apagado">{caixas && caixas.origens.length === 0 ? 'Ligue uma das fichas para ver os avisos.' : 'Nenhum aviso.'}</p>
      ) : (
        <ul ref={lista} className="min-h-0 flex-1 overflow-y-auto [scrollbar-color:var(--color-encaixe)_transparent] [scrollbar-width:thin]">
          {quadro.avisos.map((a) => (
            <li key={a.id} data-aviso={a.id} className="grid gap-1 border-t border-linha py-3 first:border-t-0 first:pt-0 last:pb-0">
              <b id={`${titulo}-${a.id}`} className="font-cond text-nome leading-5 font-semibold break-words">
                {a.fixado && (
                  <>
                    <span aria-hidden data-marca-do-fixado className="mr-1.5 inline-block size-2 rounded-xs bg-brasa align-[1px]" />
                    <span className="sr-only">Fixado: </span>
                  </>
                )}
                {a.titulo}
              </b>
              <p className="text-apoio break-words whitespace-pre-line text-apagado">{a.texto}</p>
              <small className="text-apoio text-apagado">{`${a.autor.patente} ${a.autor.nomeGuerra}, ${diaEMesBr(a.publicadoEm)}, ${a.unidadeSigla}`}</small>
              {a.podeAlterar && (
                <div className="flex gap-4">
                  <button type="button" aria-describedby={`${titulo}-${a.id}`} onClick={() => aoAbrirJanela({ tipo: 'editar', aviso: a })} className={acao}>Editar</button>
                  <button type="button" aria-describedby={`${titulo}-${a.id}`} onClick={() => aoAbrirJanela({ tipo: 'retirar', aviso: a })} className={acao}>Retirar</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
