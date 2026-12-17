import { useQueryClient } from '@tanstack/react-query';
import type { BaralhoDeBaixo } from 'contratos';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { copiarBaralho } from '@/api/quiz';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { daUnidade, quantas } from './textos';

/** "Ver e pegar" (decisões 6 e 8): os baralhos das unidades de baixo; pegar faz uma cópia própria na pasta aberta, que guarda de onde veio. */
export function BaralhosDeBaixo({ pasta, unidadeId, baralhos, aoFechar }: { pasta: { id: string; nome: string }; unidadeId: string; baralhos: BaralhoDeBaixo[]; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const pegar = travar(async (b: BaralhoDeBaixo) => {
    try {
      await copiarBaralho(queryClient, b.id, pasta.id, unidadeId);
      avisar({ texto: `Cópia criada em ${pasta.nome}.` });
      aoFechar();
    } catch (e) {
      if (!foiCancelado(e)) avisar({ texto: mensagemDe(e), erro: true });
    }
  });
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Baralhos das unidades de baixo</DialogTitle>
          <DialogDescription>{`Pegar faz uma cópia sua em ${pasta.nome}. Mudar a cópia não muda o original.`}</DialogDescription>
        </DialogHeader>
        <ul className="divide-y divide-linha">
          {baralhos.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <div className="min-w-0 flex-1">
                <b className="block font-cond text-nome font-semibold">{b.nome}</b>
                <span className="text-apoio text-apagado">{`${quantas(b.cartoes)}, ${b.unidadeSigla}${b.mesmaPasta ? '' : `, pasta ${b.pasta}`}`}</span>
                {b.jaCopiado && <Etiqueta tipo="neutra" className="ml-2">já copiado</Etiqueta>}
              </div>
              <Button type="button" variant="secundario" disabled={salvando} aria-label={`Pegar ${b.nome}, ${daUnidade(b.unidadeSigla)}`} onClick={() => void pegar(b)}>Pegar</Button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
