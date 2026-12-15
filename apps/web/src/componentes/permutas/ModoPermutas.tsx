import { ArrowLeftRight } from 'lucide-react';
import { Button } from '@/componentes/ui/button';

/** O mapa do modo Permutas (6.85): por alocação, a permuta e se ela já vale (autorizada) ou espera (pendente). Só entram as permutas vigentes. */
export type MapaDePermutas = Map<string, { id: string; numero: string; pendente: boolean }>;
/** O que a tabela da Grade precisa no modo: o mapa, a permuta aberta (o par ganha contorno) e o que fazer ao clicar numa célula com permuta. */
export type ModoDaTabela = { mapa: MapaDePermutas; aberta: string | null; aoAbrir: (permutaId: string) => void };

/** O botão "Permutas" (do tamanho dos outros, na ponta direita, logo abaixo de "Expandir grade"): liga o modo e leva a contagem das que aguardam a aprovação. */
export function BotaoPermutas({ pendentes, ligado, aoAlternar }: { pendentes: number; ligado: boolean; aoAlternar: () => void }) {
  return (
    <Button type="button" variant="secundario" data-botao-permutas aria-pressed={ligado} onClick={aoAlternar} className="aria-pressed:border-tinta aria-pressed:bg-tinta aria-pressed:text-superficie aria-pressed:hover:bg-tinta">
      <ArrowLeftRight aria-hidden />
      Permutas
      {pendentes > 0 && (
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-pendencia-fundo px-1.5 text-apoio leading-none font-semibold text-pendencia">
          <span aria-hidden>{pendentes}</span>
          <span className="sr-only">{`, ${pendentes} aguardando aprovação`}</span>
        </span>
      )}
    </Button>
  );
}
