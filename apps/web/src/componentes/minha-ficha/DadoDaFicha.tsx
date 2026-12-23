import type { CampoDoPedido, MinhaFicha } from 'contratos';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { SeloQueAbre } from '@/componentes/pedido-da-ficha/SeloDoEstado';
import { Button } from '@/componentes/ui/button';
import { dataBr } from '@/lib/meses';
import { voluntarioPjesNaFicha } from '@/lib/voluntario-pjes';
import { campoEspera, campoPedeCiente, diaEMes, estadoDoCampo, estaVazio, nomeDoCampo, textoDoValor, valorDaFicha } from '@/lib/pedido-da-ficha';
import { cn } from '@/lib/utils';

/** O texto de um valor para dentro de uma frase ("sem registro", em minúsculas, quando não há). */
const naFrase = (campo: string, valor: unknown) => (estaVazio(campo, valor) ? 'sem registro' : textoDoValor(campo, valor));

/**
 * Um dado da ficha, para consulta (mockup aprovado, 6.127): o rótulo, o valor e, se o campo tem pedido, o selo do estado. O valor pedido fica no lugar do registrado enquanto espera ou depois de aprovado; o recusado
 * volta ao valor registrado. O valor atual, o valor antigo e o motivo da recusa abrem ao tocar no selo. O campo aprovado ou recusado ganha o "Ciente", que tira a marca daquele campo (`aoCiente`).
 */
export function DadoDaFicha({ campo, ficha, doPedido, largo = false, aoCiente }: { campo: string; ficha: MinhaFicha; doPedido: CampoDoPedido | null; largo?: boolean; aoCiente: (c: CampoDoPedido) => Promise<void> }) {
  const rotulo = nomeDoCampo(campo);
  const registrado = valorDaFicha(ficha, campo);
  // o campo decidido em que o militar já deu "Ciente" volta a ser só o valor da ficha
  const marcado = doPedido && (campoEspera(doPedido) || campoPedeCiente(doPedido)) ? doPedido : null;
  const mostrado = marcado && marcado.situacao !== 'recusado' ? marcado.pedido : registrado;
  const vazio = estaVazio(campo, mostrado);
  const [saindo, setSaindo] = useState(false);
  const dar = async () => {
    if (!marcado) return;
    setSaindo(true);
    try {
      await aoCiente(marcado);
    } catch {
      setSaindo(false);
    }
  };
  return (
    <div data-campo-da-ficha={campo} className={cn('grid min-w-0 content-start gap-0.5 rounded-controle', largo && 'col-span-full')}>
      <dt className="flex min-h-5 items-center gap-2 text-apoio text-apagado">{rotulo}</dt>
      <dd className="m-0 grid min-w-0 justify-items-start gap-1">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className={cn('font-medium [overflow-wrap:anywhere]', vazio && 'font-normal text-apagado')}>{textoDoValor(campo, mostrado)}</span>
          {marcado && (
            <>
              <span className={cn('inline-flex transition-opacity duration-200', saindo && 'opacity-0')}>
                <SeloQueAbre
                  estado={estadoDoCampo(marcado)}
                  rotulo={`Detalhes de ${rotulo}`}
                  texto={textoDoSelo(marcado)}
                  detalhes={detalhesDoSelo(campo, marcado, registrado)}
                />
              </span>
              {campoPedeCiente(marcado) && (
                <Button
                  type="button"
                  variant="secundario"
                  size="xs"
                  disabled={saindo}
                  aria-label={`Ciente: ${rotulo} ${marcado.situacao === 'aprovado' ? 'aprovado' : 'recusado'}`}
                  onClick={() => void dar()}
                  className={cn('px-2 transition-opacity duration-200 has-[>svg]:px-2 [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:px-2.5', saindo && 'opacity-0')}
                >
                  <Check aria-hidden className="size-3.25" />
                  Ciente
                </Button>
              )}
            </>
          )}
        </span>
        {/* 6.295 (item 256): o processo de entrada fica na ficha; de quem saiu, apagado, com o dia da saída (quem saiu antes de o dia ser gravado só tem o processo) */}
        {campo === 'voluntarioPjes' && <ProcessoDoVoluntariado ficha={ficha} />}
      </dd>
    </div>
  );
}

/** O processo e o dia da saída, embaixo do "Sim" ou do "Não"; a regra é a da folha impressa (`voluntarioPjesNaFicha`). */
function ProcessoDoVoluntariado({ ficha }: { ficha: MinhaFicha }) {
  const v = voluntarioPjesNaFicha(ficha);
  if (!v.processo && !v.saiuEm) return null;
  return (
    <span data-processo-do-voluntariado className={cn('grid text-apoio [overflow-wrap:anywhere]', v.apagado && 'text-apagado')}>
      {v.processo && <span>Processo {v.processo}</span>}
      {v.saiuEm && <span>Saiu em {dataBr(v.saiuEm)}</span>}
    </span>
  );
}

function textoDoSelo(c: CampoDoPedido): string {
  if (c.situacao === 'pendente') return c.emAnalise ? `Em análise por ${c.emAnalise.por} desde ${diaEMes(c.emAnalise.desde)}` : 'Aguardando';
  return `${c.situacao === 'aprovado' ? 'Aprovado' : 'Recusado'} em ${diaEMes(c.decididoEm ?? '')}`;
}

/** O que abre ao tocar no selo: o valor atual (enquanto espera: o que a ficha tem agora), o valor antigo (aprovado) ou o que foi pedido e o motivo (recusado). */
function detalhesDoSelo(campo: string, c: CampoDoPedido, registrado: unknown): string {
  if (c.situacao === 'pendente') return `Valor atual: ${naFrase(campo, registrado)}.`;
  if (c.situacao === 'aprovado') return `Valor antigo: ${naFrase(campo, c.noPedido)}. O novo já vale.`;
  return `Você pediu ${textoDoValor(campo, c.pedido)}. Motivo: ${c.motivo ?? ''}`.trim();
}
