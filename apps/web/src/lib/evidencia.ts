import type { ImagemDoModulo, ModuloComBloco, ModuloDaInicial } from 'contratos';

/** O dia do "até" no selo: `aaaa-mm-dd` vira `dd/mm` ("Em evidência até 20/12"). */
export const ddmm = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;

/** O endereço da foto de um módulo na unidade de trabalho; `v` (a hora em que foi posta) troca o endereço quando a foto muda, e o cache do navegador não segura a antiga. */
export const enderecoDaFoto = (modulo: ModuloComBloco, unidadeId: string, postaEm: string) => `/api/modulos/${modulo}/imagem?unidade=${encodeURIComponent(unidadeId)}&v=${encodeURIComponent(postaEm)}`;

/** A foto em vigor do módulo (a da unidade ou a herdada), ou `undefined` quando vale a arte do sistema. */
export function fotoDoModulo(imagens: ImagemDoModulo[] | undefined, modulo: ModuloDaInicial, unidadeId: string): string | undefined {
  const i = imagens?.find((x) => x.modulo === modulo);
  return i && i.origem !== 'arte' && i.postaEm ? enderecoDaFoto(i.modulo, unidadeId, i.postaEm) : undefined;
}
