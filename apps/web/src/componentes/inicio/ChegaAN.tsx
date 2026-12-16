import { useQuery } from '@tanstack/react-query';
import { consultaAlcanceDoMural } from '@/api/mural';

/**
 * "Chega a N militares lotados na <sigla> e nas unidades de baixo." (6.228): quantos militares uma publicação ou um aviso na unidade escolhida alcança, relido ao trocar de unidade.
 * Com N zero, o aviso de que só quem tem nível de acesso vai ver; ele não bloqueia a publicação. Sem a resposta (ou com falha), nada aparece.
 */
export function ChegaAN({ unidadeId, sigla }: { unidadeId: string; sigla: string }) {
  const alcance = useQuery({ ...consultaAlcanceDoMural(unidadeId), enabled: Boolean(unidadeId) });
  const n = alcance.data?.militares;
  if (typeof n !== 'number') return null;
  const frase = n === 0 ? 'Ninguém está lotado nessa unidade nem abaixo dela: só quem tem nível de acesso vai ver.' : `Chega a ${n} ${n === 1 ? 'militar lotado' : 'militares lotados'} na ${sigla} e nas unidades de baixo.`;
  return <p role="status" data-chega-a={n} className={n === 0 ? 'text-apoio text-pendencia' : 'text-apoio text-apagado'}>{frase}</p>;
}
