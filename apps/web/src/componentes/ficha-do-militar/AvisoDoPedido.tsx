import type { CampoDoPedido, PedidoDaFicha } from 'contratos';
import { diaEMes, nomeDoCampo } from '@/lib/pedido-da-ficha';
import { cn } from '@/lib/utils';

const frase = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * O aviso do pedido do militar no alto da ficha (mockup aprovado, 6.130): "O militar pediu atualização de N campos, em dd/mm", quantos esperam e quantos estão em análise, e um atalho para o lugar de cada campo.
 * Só entram os campos que esperam a decisão e que esta ficha mostra (a das Escalas, só as Habilitações). `fila`: quem decide também acha a fila "Atualizações pedidas".
 */
export function AvisoDoPedido({ pedido, campos, podeDecidir, comFila, aoIr }: { pedido: PedidoDaFicha; campos: CampoDoPedido[]; podeDecidir: boolean; comFila: boolean; aoIr: (c: CampoDoPedido) => void }) {
  if (!campos.length) return null;
  const emAnalise = campos.filter((c) => c.emAnalise).length;
  const aguardam = campos.length - emAnalise;
  const partes = [aguardam && frase(aguardam, 'aguardando', 'aguardando'), emAnalise && frase(emAnalise, 'em análise', 'em análise')].filter(Boolean).join(' e ');
  const orientacao = podeDecidir ? `Aprove ou recuse em cada campo${comFila ? ', ou na fila "Atualizações pedidas"' : ''}.` : 'Quem cuida do Pecúlio decide cada campo.';
  return (
    <section
      aria-label="Pedido do militar"
      className={cn('grid gap-2.5 rounded-superficie border border-linha bg-superficie px-4.5 py-3.5', emAnalise ? 'shadow-[inset_4px_0_0_var(--color-analise)]' : 'shadow-[inset_4px_0_0_var(--color-ambar)]')}
    >
      <div>
        <h3 className="font-cond text-nome font-semibold">O militar pediu atualização de {frase(campos.length, 'campo', 'campos')}, em {diaEMes(pedido.pedidoEm)}</h3>
        <p className="text-apoio text-apagado">{partes}. {orientacao}</p>
      </div>
      <ul className="flex flex-wrap gap-1.5">
        {campos.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => aoIr(c)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-linha bg-superficie px-2.5 text-apoio leading-none font-medium text-tinta hover:border-tinta"
            >
              <span>{nomeDoCampo(c.campo)}</span>
              <i aria-hidden className={cn('size-2 rounded-full', c.emAnalise ? 'bg-superficie shadow-[inset_0_0_0_2px_var(--color-analise)]' : 'bg-ambar')} />
              <span className="sr-only">, {c.emAnalise ? 'em análise' : 'aguardando'}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
