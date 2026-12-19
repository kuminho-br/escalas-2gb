import type { EstadoDaEscala } from 'contratos';
import { Etiqueta } from '@/componentes/ui/etiqueta';

const NOMES: Record<EstadoDaEscala, string> = { rascunho: 'Rascunho', previa: 'Prévia', publicada: 'Publicada', retificada: 'Retificada', remessada: 'Remessada' };

/**
 * O estado de uma escala para quem a lê (7.5): "Prévia", "Publicada", "Retificada" ou "Remessada", mais a etiqueta "Escala em retificação" quando é o caso. `naoPublicada` (6.274): a prévia de um mês que já terminou
 * leva "Não publicada", no tom de atenção, no lugar de "Prévia": falta publicar e remessar.
 */
export function EtiquetaDoEstado({ estado, emRetificacao, naoPublicada = false }: { estado: EstadoDaEscala; emRetificacao: boolean; naoPublicada?: boolean }) {
  return (
    <>
      {naoPublicada && estado === 'previa' ? <Etiqueta tipo="falta">Não publicada</Etiqueta> : <Etiqueta tipo="neutra">{NOMES[estado]}</Etiqueta>}
      {emRetificacao && <Etiqueta tipo="falta">Escala em retificação</Etiqueta>}
    </>
  );
}
