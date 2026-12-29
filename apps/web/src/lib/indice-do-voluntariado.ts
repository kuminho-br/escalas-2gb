// Os textos do índice do voluntariado e das horas no "Escolher militar" (6.320, item 272). Os números vêm da API em minutos; a conta do índice é do motor (`indiceDoVoluntariado`), com os minutos exatos, e
// as horas que a tela mostra são arredondadas para a hora mais próxima.
import { nomeDoMes, type VoluntariadoDoCandidato } from 'contratos';
import { indiceDoVoluntariado } from 'dominio';

const horas = (minutos: number): number => Math.round(minutos / 60);

/** "4,0": o índice com uma casa decimal e vírgula. Sem voluntariado, "0,0". */
export const textoDoIndice = (v: VoluntariadoDoCandidato): string =>
  indiceDoVoluntariado(v.marcado, v.escalado).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "96h · 32h": as horas de voluntariado do mês e, depois, as que caem em dias vermelhos. */
export const textoDasHoras = (v: VoluntariadoDoCandidato): string => `${horas(v.marcado)}h · ${horas(v.emDiasVermelhos)}h`;

/**
 * A dica (e o nome acessível) do índice: a conta por extenso, com o mês `aaaa-mm` por extenso em minúsculas. Sem hora escalada, diz que a conta divide por 1.
 */
export function dicaDoIndice(v: VoluntariadoDoCandidato, mes: string): string {
  const indice = textoDoIndice(v);
  const vermelhos = `${horas(v.emDiasVermelhos)} h em dias vermelhos (fins de semana e feriados).`;
  return v.escalado > 0
    ? `Índice ${indice}: ${horas(v.marcado)} h de voluntariado ÷ ${horas(v.escalado)} h escaladas em PJES e Diária em ${nomeDoMes(mes)}. ${vermelhos}`
    : `Índice ${indice}: ${horas(v.marcado)} h de voluntariado, sem horas escaladas em PJES e Diária em ${nomeDoMes(mes)} (a conta divide por 1). ${vermelhos}`;
}
