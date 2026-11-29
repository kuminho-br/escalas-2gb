import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { consultaMinhasInstrucoes } from '@/api/instrucoes';
import { EstaSemana } from '@/componentes/instrucoes/EstaSemana';
import { Moldura } from '@/componentes/Moldura';
import { Button } from '@/componentes/ui/button';

export const Route = createFileRoute('/_app/instrucoes')({ component: InstrucoesDaSemana });

/** Instruções › Esta semana (6.88): para todo militar com conta. O adjunto de dia, no dia dele, ganha o caminho para "Registrar a instrução de hoje". */
function InstrucoesDaSemana() {
  const registrar = useQuery(consultaMinhasInstrucoes()).data?.registrarHoje;
  return (
    <Moldura titulo="Instruções" acaoPrincipal={registrar ? <Button asChild><Link to="/instrucoes/registrar">Registrar a instrução de hoje</Link></Button> : undefined}>
      <EstaSemana />
    </Moldura>
  );
}
