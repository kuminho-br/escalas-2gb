import type { CampoDoPedido, MeuPedidoDaFicha } from 'contratos';
import { campoEspera, campoPedeCiente, diaEMes, estadoDoCampo, nomeDoCampo, type EstadoDoCampo } from '@/lib/pedido-da-ficha';
import { cn } from '@/lib/utils';

const frase = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const NOME_DO_ESTADO: Record<EstadoDoCampo, string> = { aguarda: 'aguardando', analise: 'em análise', aprovado: 'aprovado', recusado: 'recusado' };
// o fio à esquerda do aviso e o ponto de cada campo: âmbar (aguardando), azul (em análise), verde (aprovado), vermelho (recusado)
const FIO: Record<EstadoDoCampo, string> = { aguarda: 'shadow-[inset_4px_0_0_var(--color-ambar)]', analise: 'shadow-[inset_4px_0_0_var(--color-analise)]', aprovado: 'shadow-[inset_4px_0_0_var(--color-aprovado)]', recusado: 'shadow-[inset_4px_0_0_var(--color-alerta)]' };
const PONTO: Record<EstadoDoCampo, string> = { aguarda: 'bg-ambar', analise: 'bg-superficie shadow-[inset_0_0_0_2px_var(--color-analise)]', aprovado: 'bg-aprovado', recusado: 'bg-alerta' };

/** Os campos que o aviso resume: os do pedido que espera; sem ele, os do último concluído. Só entram os que esperam ou que ainda pedem o "Ciente". */
function camposDoAviso(pedido: MeuPedidoDaFicha) {
  const de = pedido.aguardando ?? pedido.ultimo;
  if (!de) return null;
  const campos = de.campos.filter((c) => campoEspera(c) || campoPedeCiente(c));
  return campos.length ? { de, campos } : null;
}

/**
 * O aviso do pedido de atualização, no alto de "Minha ficha" (mockup aprovado, 6.127): "Seu pedido de dd/mm: N campos" (ou "foi analisado em dd/mm"), quantos campos estão em cada estado e um atalho para o lugar de cada campo.
 * Fica até o último "Ciente"; sem pedido (ou com tudo já com ciente), nada aparece.
 */
export function PedidoDaMinhaFicha({ pedido, aoIr }: { pedido: MeuPedidoDaFicha; aoIr: (c: CampoDoPedido) => void }) {
  const resumo = camposDoAviso(pedido);
  if (!resumo) return null;
  const { de, campos } = resumo;
  const n = { aguarda: 0, analise: 0, aprovado: 0, recusado: 0 };
  for (const c of campos) n[estadoDoCampo(c)]++;
  const aberto = de.situacao === 'aguardando';
  const tom: EstadoDoCampo = n.analise ? 'analise' : n.aguarda ? 'aguarda' : n.recusado ? 'recusado' : 'aprovado';
  const partes = [
    n.aguarda && frase(n.aguarda, 'aguardando', 'aguardando'),
    n.analise && frase(n.analise, 'em análise', 'em análise'),
    n.aprovado && frase(n.aprovado, 'aprovado', 'aprovados'),
    n.recusado && frase(n.recusado, 'recusado', 'recusados'),
  ].filter(Boolean) as string[];
  const titulo = aberto ? `Seu pedido de ${diaEMes(de.pedidoEm)}: ${frase(campos.length, 'campo', 'campos')}` : `Seu pedido de ${diaEMes(de.pedidoEm)} foi analisado em ${diaEMes(de.concluidoEm ?? de.pedidoEm)}`;
  const texto = `${partes.join(', ').replace(/, ([^,]*)$/, ' e $1')}.${n.recusado ? ' O motivo da recusa está no campo.' : ''}${n.aprovado + n.recusado ? ' Marque "Ciente" em cada campo decidido para tirar a marca.' : ''}`;
  return (
    <section aria-label="Seu pedido" className={cn('grid gap-2.5 rounded-superficie border border-linha bg-superficie px-4.5 py-3.5', FIO[tom])}>
      <div>
        <h2 className="font-cond text-nome font-semibold">{titulo}</h2>
        <p className="text-apoio text-apagado">{texto}</p>
      </div>
      <ul className="flex flex-wrap gap-1.5">
        {campos.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => aoIr(c)}
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-linha bg-superficie px-2.5 text-apoio leading-none font-medium text-tinta hover:border-tinta"
            >
              <span>{nomeDoCampo(c.campo)}</span>
              <i aria-hidden className={cn('size-2 rounded-full', PONTO[estadoDoCampo(c)])} />
              <span className="sr-only">, {NOME_DO_ESTADO[estadoDoCampo(c)]}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
