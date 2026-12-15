import { createFileRoute } from '@tanstack/react-router';
import { MapaDeOcorrencias } from '@/componentes/ocorrencias/MapaDeOcorrencias';

export const Route = createFileRoute('/_app/ocorrencias/mapa')({ component: Mapa });

/** Ocorrências › Mapa (6.210.3): as ocorrências do serviço no Google Maps, que só carrega a pedido. */
function Mapa() {
  return <MapaDeOcorrencias />;
}
