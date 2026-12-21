import { X } from 'lucide-react';
import { Button } from '@/componentes/ui/button';
import { cn } from '@/lib/utils';
import type { ItemDoHistorico } from './lote';

const VERBO = { escalou: 'Escalou:', moveu: 'Moveu', removeu: 'Removeu:' } as const;
const descricao = (i: ItemDoHistorico) => {
  const dia = `dia ${Number(i.data.slice(8))}`;
  // 6.196: quem já estava no turno só ganhou a função: "Moveu SD ALFA para Motorista, ABT"
  return i.tipo === 'moveu' ? `${i.quem} para ${i.vaga}, ${dia}` : `${i.quem}, ${dia}, ${i.servico}${i.vaga ? `, ${i.vaga}` : ''}`;
};

/**
 * O histórico do lote (6.84): cada clique numa linha (quem, que dia, que serviço, que vaga), o mais novo em cima, cada um com o seu "Desfazer"; embaixo, "Desfazer tudo", que vai do mais novo
 * ao mais antigo e para no primeiro que falhar. O desfeito fica riscado; o que não deu para desfazer (a escala mudou) fica riscado com a frase. Vale para escalar e para remover.
 * No computador fica à direita da Grade; no celular, por cima dela.
 */
export function HistoricoDoLote({ itens, ocupado, aviso, aoDesfazer, aoDesfazerTudo, aoFechar }: { itens: ItemDoHistorico[]; ocupado: boolean; aviso: string | null; aoDesfazer: (i: ItemDoHistorico) => void; aoDesfazerTudo: () => void; aoFechar: () => void }) {
  const novos = [...itens].reverse();
  const podeDesfazer = itens.some((i) => i.estado === 'feito');
  return (
    <aside
      aria-label="Feito neste lote"
      className="grid max-h-[calc(100dvh-8rem)] min-w-0 content-start gap-2 overflow-y-auto rounded-xl border border-linha bg-superficie p-3 max-lg:fixed max-lg:inset-x-2 max-lg:bottom-2 max-lg:z-40 max-lg:max-h-[60dvh] max-lg:shadow-por-cima"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-cond text-nome font-semibold">Feito neste lote</h2>
        <Button type="button" size="icon" variant="discreto" aria-label="Fechar o histórico" className="max-md:size-11" onClick={aoFechar}>
          <X aria-hidden />
        </Button>
      </div>
      {novos.length === 0 && <p className="text-apoio text-apagado">Nada feito ainda.</p>}
      <ol className="grid gap-1.5">
        {novos.map((i) => (
          <li key={i.id} data-estado={i.estado} className="grid gap-1 rounded-controle border border-linha p-2">
            {i.estado === 'nao-gravado' ? (
              // 6.279: o que o servidor recusou: não foi feito, então não há o que desfazer
              <p className="text-corpo text-alerta">
                <span className="font-medium">Não gravado: </span>
                {`${i.quem}, dia ${i.data.slice(8)}, ${i.erro}`}
              </p>
            ) : (
              <p className={cn('text-corpo', i.estado !== 'feito' && 'text-apagado line-through')}>
                <span className="font-medium">{VERBO[i.tipo]} </span>
                {descricao(i)}
              </p>
            )}
            {i.estado === 'desfeito' && <p className="text-apoio text-apagado">desfeito</p>}
            {i.estado === 'nao-desfeito' && <p role="alert" className="text-apoio text-alerta">não desfeita: {i.erro}</p>}
            {i.estado === 'feito' && (
              <Button type="button" size="sm" variant="secundario" className="justify-self-start max-md:h-11" disabled={ocupado} aria-label={`Desfazer: ${descricao(i)}`} onClick={() => aoDesfazer(i)}>
                Desfazer
              </Button>
            )}
          </li>
        ))}
      </ol>
      {aviso && <p role="alert" className="text-apoio text-alerta">{aviso}</p>}
      <Button type="button" variant="secundario" disabled={ocupado || !podeDesfazer} className="max-md:h-11" onClick={aoDesfazerTudo}>Desfazer tudo</Button>
    </aside>
  );
}
