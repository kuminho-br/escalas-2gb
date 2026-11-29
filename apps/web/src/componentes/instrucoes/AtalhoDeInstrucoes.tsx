import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { GraduationCap } from 'lucide-react';
import { consultaMinhasInstrucoes } from '@/api/instrucoes';
import { diaEMes } from '@/lib/instrucoes';

/**
 * O cartão "Instruções" da tela inicial (6.88, só no Laboratório): diz o que há de novo para a pessoa; a marca âmbar conta as instruções que ela ainda não leu. Para o adjunto de dia, no dia do serviço dele,
 * o cartão ganha o contorno vinho e leva direto a "Registrar a instrução de hoje" (e volta ao normal quando o registro é enviado).
 */
export function AtalhoDeInstrucoes({ className }: { className: string }) {
  const dados = useQuery(consultaMinhasInstrucoes()).data;
  const registrar = dados?.registrarHoje && !dados.registrarHoje.enviado ? dados.registrarHoje : null;
  const vigente = dados?.vigentes[0];
  const situacao = registrar
    ? `Registrar a instrução de hoje, ${diaEMes(registrar.data)}.`
    : vigente
      ? `Esta semana: ${vigente.titulo}. ${dados!.naoLidas > 0 ? 'Falta ler.' : 'Você já leu.'}`
      : 'Nenhuma instrução para esta semana.';
  const marca = dados?.naoLidas ?? 0;
  return (
    <Link to={registrar ? '/instrucoes/registrar' : '/instrucoes'} data-acao={registrar ? '' : undefined} className={`${className} relative [&>svg]:text-vinho ${registrar ? 'border-2 border-vinho' : ''}`}>
      <GraduationCap aria-hidden className="row-span-2 size-[22px] justify-self-center" />
      <b className="font-cond text-nome leading-5 font-semibold">Instruções</b>
      <small className="text-apoio leading-[18px] text-apagado md:truncate">{situacao}</small>
      {marca > 0 && <span role="img" aria-label={`${marca} para ler`} className="absolute top-1.5 right-2 grid h-5 min-w-5 place-items-center rounded-full bg-pendencia-fundo px-1.5 text-apoio leading-none font-semibold text-pendencia">{marca}</span>}
    </Link>
  );
}
