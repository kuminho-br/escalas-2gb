import { useQuery } from '@tanstack/react-query';
import { GraduationCap } from 'lucide-react';
import { consultaMinhasInstrucoes } from '@/api/instrucoes';
import { CartaDoModulo } from '@/componentes/inicio/CartaDoModulo';
import type { TamanhoDaCarta } from '@/lib/cartas-da-inicial';
import { diaEMes } from '@/lib/instrucoes';
import { SITUACAO_EM_DESENVOLVIMENTO } from '@/lib/modulos';

export const ARTE_DAS_INSTRUCOES = { foto: null, Icone: GraduationCap } as const;

/**
 * A carta "Instruções" da tela inicial (6.88): diz o que há de novo para a pessoa; a marca âmbar conta as instruções que ela ainda não leu. Para o adjunto de dia, no dia do serviço dele,
 * a carta ganha o contorno aceso e leva direto a "Registrar a instrução de hoje" (e volta ao normal quando o registro é enviado).
 */
export function AtalhoDeInstrucoes({ tamanho, acessos, fotoDaUnidade, emEvidenciaAte, emDesenvolvimento }: { tamanho: TamanhoDaCarta; acessos?: number; fotoDaUnidade?: string; emEvidenciaAte?: string; /** 6.244.2: o módulo está em desenvolvimento para esta conta (liberada): a carta não consulta o real, que o recusa */ emDesenvolvimento?: boolean }) {
  const dados = useQuery({ ...consultaMinhasInstrucoes(), enabled: !emDesenvolvimento }).data;
  const registrar = dados?.registrarHoje && !dados.registrarHoje.enviado ? dados.registrarHoje : null;
  // `?.`: resposta fora do formato (aba antiga, erro no caminho) não pode derrubar a tela inicial
  const vigente = dados?.vigentes?.[0];
  const situacao = registrar
    ? `Registrar a instrução de hoje, ${diaEMes(registrar.data)}.`
    : emDesenvolvimento
      ? SITUACAO_EM_DESENVOLVIMENTO
      : vigente
      ? `Esta semana: ${vigente.titulo}. ${dados!.naoLidas > 0 ? 'Falta ler.' : 'Você já leu.'}`
      : 'Nenhuma instrução para esta semana.';
  const marca = dados?.naoLidas ?? 0;
  return (
    <CartaDoModulo
      chave="instrucoes"
      nome="Instruções"
      situacao={situacao}
      {...ARTE_DAS_INSTRUCOES}
      modulo="instrucoes"
      fotoDaUnidade={fotoDaUnidade}
      emEvidenciaAte={emEvidenciaAte}
      tamanho={tamanho}
      acessos={acessos}
      destaque={!!registrar}
      para={registrar ? '/instrucoes/registrar' : '/instrucoes'}
      marca={marca > 0 && <span role="img" aria-label={`${marca} para ler`} className="v5-contador grid h-5 min-w-5 place-items-center rounded-full bg-falta px-1.5 text-apoio leading-none font-semibold text-black">{marca}</span>}
    />
  );
}
