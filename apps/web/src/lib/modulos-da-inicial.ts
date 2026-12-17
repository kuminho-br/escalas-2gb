import type { ModuloDaInicial } from 'contratos';
import { MODULOS } from '@/lib/modulos';

/** O nome de cada módulo da tela inicial (6.183): o de `lib/modulos.ts`, mais o Laboratório e as colunas Missões e Publicações, que não têm bloco. */
export function nomeDoModulo(modulo: ModuloDaInicial): string {
  if (modulo === 'laboratorio') return 'Laboratório';
  if (modulo === 'missoes') return 'Missões';
  // o Quiz não tem bloco desde a 6.244.3 (é do menu das Instruções); o nome serve a uma evidência antiga
  if (modulo === 'quiz') return 'Quiz da instrução';
  if (modulo === 'publicacoes') return 'Publicações';
  return MODULOS.find((m) => m.id === modulo)?.nome ?? modulo;
}

/** "da 1ª SB", "do 2º GB": o artigo da sigla da unidade (as ordinais femininas, como as seções, levam "da"; as masculinas, "do"; o resto, "da"). */
export const daUnidade = (sigla: string) => `${sigla.includes('º') ? 'do' : 'da'} ${sigla}`;
