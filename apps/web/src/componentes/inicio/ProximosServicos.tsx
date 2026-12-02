import { Link } from '@tanstack/react-router';
import { LIMITE_DE_PROXIMOS, type MeuServico } from 'contratos';
import { useId } from 'react';
import { diaDaSemanaCurto, diaDoMes, emServicoAgora, horarioCurto, rotuloDoCartao } from '@/lib/proximos-servicos';
import { cn } from '@/lib/utils';

/**
 * Os próximos serviços do militar (6.55, em placas desde a 6.102.1), logo abaixo do alto da tela inicial: uma placa por serviço, com o dia da semana, o dia do mês,
 * o serviço, o horário e o fio de cima na cor do serviço (a do cadastro). A do serviço que está acontecendo agora fica acesa, e a de uma escala em prévia diz
 * "Em prévia". Até seis, rolando de lado.
 */
export function ProximosServicos({ servicos, agora }: { servicos: MeuServico[]; agora: Date }) {
  const titulo = useId();
  return (
    <section aria-labelledby={titulo} className="grid min-w-0 gap-2.5">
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
        // a folga em volta (-m e p iguais) é para o brilho da placa acesa e o contorno do foco não serem cortados pela rolagem
        <ol className="-m-2 flex gap-2.5 overflow-x-auto p-2 max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden">
          {servicos.slice(0, LIMITE_DE_PROXIMOS).map((s) => {
            const acesa = emServicoAgora(s, agora);
            // a escala ainda em prévia pode mudar: a placa diz, para ninguém tomar o serviço por certo
            const previa = s.estado === 'previa';
            return (
              <li key={s.alocacaoId} className={cn('relative grid w-[136px] flex-none content-start overflow-hidden rounded-controle border border-linha bg-superficie px-3 pt-3.5 pb-3', acesa && 'placa-acesa border-brasa')}>
                <span aria-hidden data-fio className="absolute inset-x-0 top-0 h-1" style={{ background: s.cor }} />
                {/* o rótulo é um texto só para a leitura de tela (o aria-label de um <li> nem todo leitor lê); o desenho da placa fica escondido dela */}
                <span className="sr-only">{`${rotuloDoCartao(s)}${acesa ? ', em serviço agora' : ''}${previa ? ', em prévia, pode mudar' : ''}`}</span>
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
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
