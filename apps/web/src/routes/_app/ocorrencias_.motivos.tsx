import { createFileRoute } from '@tanstack/react-router';
import { Moldura } from '@/componentes/Moldura';
import { Motivos } from '@/componentes/ocorrencias/Motivos';

export const Route = createFileRoute('/_app/ocorrencias_/motivos')({ component: Tela });

/** Ocorrências › Motivos de finalização (6.210.1): do administrador. */
function Tela() {
  return (
    <Moldura titulo="Motivos de finalização" subtitulo="Cada motivo diz como a ocorrência conta no Mapa. Só o administrador altera.">
      <Motivos />
    </Moldura>
  );
}
