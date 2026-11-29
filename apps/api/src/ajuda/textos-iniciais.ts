// Os textos iniciais da ajuda (6.91): o que a tela mostra enquanto nenhuma unidade tiver escrito o seu. Ficam todos aqui, num lugar só, para o usuário rever.
// Texto simples: linhas em branco separam parágrafos, e cada linha começando com "1.", "2." ou "- " é um item. Nada de HTML nem de Markdown.
import { CHAVES_DE_AJUDA, ROTULO_DA_AJUDA, type ChaveDeAjuda } from 'contratos';

export const TEXTOS_INICIAIS: Record<ChaveDeAjuda, string> = Object.fromEntries(
  CHAVES_DE_AJUDA.map((c) => [c, `Ajuda de ${ROTULO_DA_AJUDA[c]}.\n\nEste texto pode ser mudado em Configurações da escala.`]),
) as Record<ChaveDeAjuda, string>;
