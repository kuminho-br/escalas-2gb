// 6.323: os tons da Visão do mês do voluntariado. Cada bloco do dia leva a cor da concentração de livres: três tons de uma cor só, repartidos em terços iguais entre 1 e o maior número
// do mês na visão (com a chave "Só voluntários PJES", o maior da contagem dos PJES); o 0 fica à parte, no alerta. Nada a configurar.

export type Tom = 0 | 1 | 2 | 3;

/** Os limites dos terços: o tom 1 vai até `um`, o tom 2 até `dois`, e o tom 3, até o maior. */
const tercos = (max: number) => ({ um: Math.floor(max / 3), dois: Math.floor((2 * max) / 3) });

/** O tom de um número de livres: 0 para o 0 e, de 1 ao maior do mês, os terços do maior (o maior do mês cai sempre no tom mais escuro). */
export function tomDe(n: number, max: number): Tom {
  if (n <= 0) return 0;
  const { um, dois } = tercos(max);
  return n <= um ? 1 : n <= dois ? 2 : 3;
}

/** As faixas da legenda, só as que têm número: "1–3", e "2" quando a faixa tem um número só. Sem ninguém livre no mês (o maior em 0), nenhuma. */
export function faixasDosTons(max: number): { tom: 1 | 2 | 3; texto: string }[] {
  const { um, dois } = tercos(max);
  const texto = (de: number, ate: number) => (de === ate ? `${de}` : `${de}–${ate}`);
  const faixas: { tom: 1 | 2 | 3; de: number; ate: number }[] = [
    { tom: 1, de: 1, ate: um },
    { tom: 2, de: um + 1, ate: dois },
    { tom: 3, de: dois + 1, ate: max },
  ];
  return faixas.filter((f) => f.ate >= f.de).map((f) => ({ tom: f.tom, texto: texto(f.de, f.ate) }));
}

/**
 * O fundo e a cor do número de cada tom, das variáveis `--tom-*` de `estilo.css` (os dois temas, com o contraste do número conferido em `tons-da-visao.test.tsx`). As classes ficam escritas por
 * inteiro para o Tailwind as encontrar.
 */
export const CLASSE_DO_TOM: Record<Tom, string> = {
  0: 'bg-[var(--tom-0)] text-[var(--tom-0-texto)]',
  1: 'bg-[var(--tom-1)] text-[var(--tom-1-texto)]',
  2: 'bg-[var(--tom-2)] text-[var(--tom-2-texto)]',
  3: 'bg-[var(--tom-3)] text-[var(--tom-3-texto)]',
};
