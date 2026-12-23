import type { MinhaFicha } from 'contratos';

/**
 * O voluntariado PJES como a ficha o mostra (6.295 e 6.298), para a tela da Minha ficha e para a folha impressa: "Sim" ou "Não"; o número do processo quando há; e, de quem saiu, o dia da saída
 * (quem saiu antes de o dia ser gravado só tem o processo). `apagado`: quem saiu leva o processo e o dia em cinza. Quem voltou a ser voluntário mostra "Sim" e o processo novo, sem "Saiu em"; quem
 * nunca foi voluntário (sem processo e sem dia) fica só com "Não".
 */
export function voluntarioPjesNaFicha(f: Partial<Pick<MinhaFicha, 'voluntarioPjes' | 'voluntarioPjesProcesso' | 'voluntarioPjesSaiuEm'>>): { valor: 'Sim' | 'Não'; processo: string | null; saiuEm: string | null; apagado: boolean } {
  const voluntario = Boolean(f.voluntarioPjes);
  const processo = f.voluntarioPjesProcesso || null;
  const saiuEm = !voluntario ? f.voluntarioPjesSaiuEm || null : null;
  return { valor: voluntario ? 'Sim' : 'Não', processo, saiuEm, apagado: !voluntario && (processo !== null || saiuEm !== null) };
}
