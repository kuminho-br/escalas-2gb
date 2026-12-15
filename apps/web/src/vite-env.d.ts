/** A versão no ar, posta pelo build (vite.config.ts): o commit curto (null fora da hospedagem) e o dia do build, em Recife ('aaaa-mm-dd'). */
declare const __VERSAO__: { commit: string | null; data: string };

/** A fonte dos números grandes (6.102.1): o pacote não traz tipo para o caminho sem a extensão. */
declare module '@fontsource/big-shoulders-display/700';

/** As variáveis públicas do mapa (6.210.3): a chave do Google Maps, restrita ao domínio do sistema no Google Cloud, e o código do estilo do mapa (opcional). Ficam na hospedagem, nunca no repositório (docs/google-maps.md). */
interface ImportMetaEnv {
  readonly VITE_GOOGLE_MAPS_KEY?: string;
  readonly VITE_GOOGLE_MAPS_MAP_ID?: string;
}
