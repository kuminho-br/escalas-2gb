import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import type { ChaveDeAjuda } from 'contratos';
import { consultaAjuda } from '@/api/ajuda';
import { Button } from '@/componentes/ui/button';
import { useAjuda } from './ProvedorDeAjuda';

/**
 * O botão "?" da ajuda (6.91), ao lado do título da tela: abre a janela flutuante com o texto daquela chave. Só aparece quando o texto da chave chegou (nunca há botão sem texto) e
 * há a janela para abri-lo. O nome acessível é "Ajuda: {nome da tela}" e a dica, "Ajuda".
 */
export function BotaoDeAjuda({ chave }: { chave: ChaveDeAjuda }) {
  const unidadeId = useRouteContext({ from: '/_app', select: (c) => c.eu.unidade.id });
  const ajuda = useAjuda();
  const lista = useQuery(consultaAjuda(unidadeId));
  const texto = lista.data?.find((t) => t.chave === chave);
  if (!ajuda || !texto) return null;
  const aberta = ajuda.aberta === chave;
  return (
    <Button
      type="button"
      variant="discreto"
      size="icon-sm"
      aria-label={`Ajuda: ${texto.rotulo}`}
      title="Ajuda"
      aria-haspopup="dialog"
      aria-expanded={aberta}
      className="shrink-0 rounded-full border border-encaixe text-apagado aria-expanded:border-tinta aria-expanded:text-tinta max-md:size-11"
      onClick={(e) => ajuda.alternar(chave, e.currentTarget)}
    >
      <span aria-hidden className="font-cond text-corpo font-bold">?</span>
    </Button>
  );
}
