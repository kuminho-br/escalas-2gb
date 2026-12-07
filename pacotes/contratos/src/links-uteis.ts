// Os links úteis da tela inicial (6.102.3): os atalhos que cada pessoa monta para outros sistemas, com o ícone da galeria, as iniciais com cor ou um PNG enviado.
import { z } from 'zod';

export const LIMITE_DE_LINKS = 20;
export const MSG_LIMITE_DE_LINKS = `Você já tem ${LIMITE_DE_LINKS} links. Tire um para adicionar outro.`;
export const MSG_LINK_NAO_ENCONTRADO = 'Link não encontrado.';

/** A galeria de ícones, na ordem da tela. A mesma lista está no banco (0070). */
export const GALERIA = ['documento', 'email', 'portal', 'link', 'dinheiro', 'jornal', 'telefone', 'calendario', 'mapa', 'pasta', 'escudo', 'cruz', 'chama', 'conversa'] as const;
export type IconeDaGaleria = (typeof GALERIA)[number];

/** As cores das iniciais; a letra é branca. A mesma lista está no banco (0070). */
export const CORES_DAS_INICIAIS = ['#8E1B1B', '#2F6FB0', '#2F8F5B', '#6E56A8', '#C08A1E', '#4A5765'] as const;
export type CorDasIniciais = (typeof CORES_DAS_INICIAIS)[number];

// o PNG: quadrado (com até 2 px de diferença), de 32 a 256 px, até 100 KB. A tela confere antes de enviar, e o servidor de novo, com as mesmas frases
export const PNG_BYTES_MAXIMOS = 100 * 1024;
export const PNG_LADO_MINIMO = 32;
export const PNG_LADO_MAXIMO = 256;
export const PNG_FOLGA_DO_QUADRADO = 2;
export const MSG_PRECISA_SER_PNG = 'A imagem precisa ser PNG.';
export const MSG_ESCOLHA_UM_PNG = 'Escolha um PNG, ou use a galeria ou as iniciais.';

/** A recusa pelo tamanho do arquivo; null quando cabe. */
export function recusaDoPeso(bytes: number): string | null {
  return bytes > PNG_BYTES_MAXIMOS ? `A imagem tem ${Math.ceil(bytes / 1024)} KB; o limite é ${PNG_BYTES_MAXIMOS / 1024} KB.` : null;
}

/** A recusa pelas medidas; null quando servem. */
export function recusaDasMedidas(largura: number, altura: number): string | null {
  const lado = (n: number) => n >= PNG_LADO_MINIMO && n <= PNG_LADO_MAXIMO;
  if (lado(largura) && lado(altura) && Math.abs(largura - altura) <= PNG_FOLGA_DO_QUADRADO) return null;
  return `A imagem tem ${largura}×${altura} px; ela precisa ser quadrada, de ${PNG_LADO_MINIMO} a ${PNG_LADO_MAXIMO} px.`;
}

export const NomeDoLink = z.string().trim().min(1, 'Informe o nome.').max(40, 'Use no máximo 40 caracteres.');
export const EnderecoDoLink = z
  .string()
  .trim()
  .url('Use um endereço completo, com https://.')
  .max(500, 'Use no máximo 500 caracteres.')
  .refine((l) => l.toLowerCase().startsWith('http://') || l.toLowerCase().startsWith('https://'), 'Use um endereço com http:// ou https://.');

/** Um link novo com ícone da galeria ou iniciais (JSON). O PNG vai por multipart, com os campos `nome`, `endereco` e `imagem`. */
export const NovoLink = z.object({
  nome: NomeDoLink,
  endereco: EnderecoDoLink,
  icone: z.discriminatedUnion('tipo', [z.object({ tipo: z.literal('galeria'), galeria: z.enum(GALERIA) }), z.object({ tipo: z.literal('iniciais'), cor: z.enum(CORES_DAS_INICIAIS) })]),
});
export type NovoLink = z.infer<typeof NovoLink>;

export type IconeDoLinkUtil = { tipo: 'galeria'; galeria: IconeDaGaleria } | { tipo: 'iniciais'; iniciais: string; cor: string } | { tipo: 'imagem' };
export type LinkUtil = { id: string; nome: string; endereco: string; icone: IconeDoLinkUtil };

/**
 * As iniciais do ícone: a primeira letra da primeira palavra e a da última (uma palavra só: as duas primeiras letras), em maiúsculas. "da", "de", "do" e outras palavras de até 2 letras em minúsculas não
 * contam; o hífen e a pontuação também não. A tela mostra a prévia com a mesma conta que o servidor guarda.
 */
export function iniciaisDoNome(nome: string): string {
  const palavras = nome.trim().split(/\s+/).map((p) => p.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  const contam = palavras.filter((p) => !(p.length <= 2 && p === p.toLocaleLowerCase('pt-BR') && p !== p.toLocaleUpperCase('pt-BR')));
  const usadas = contam.length ? contam : palavras;
  const letras = (p: string, n: number) => Array.from(p).slice(0, n).join('');
  // um nome sem letra nem número (só um símbolo) fica com o próprio começo
  const iniciais = usadas.length === 0 ? letras(nome.trim(), 2) : usadas.length === 1 ? letras(usadas[0]!, 2) : letras(usadas[0]!, 1) + letras(usadas.at(-1)!, 1);
  return Array.from(iniciais.toLocaleUpperCase('pt-BR')).slice(0, 2).join('');
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
// Os links da unidade (6.128): públicos, descem na hierarquia como os avisos; quem cadastra é quem tem alcance de cadastro (hierarquia e competência). O ícone, as validações e o PNG são os dos pessoais.

export const LIMITE_DE_LINKS_DA_UNIDADE = 20;
export const MSG_LINK_FORA_DO_ALCANCE = 'Você não tem nível de acesso nesta unidade.';
export const MSG_UNIDADE_EXTINTA = 'Esta unidade não existe mais.';
export const MSG_UNIDADE_NAO_ENCONTRADA = 'Unidade não encontrada.';
/** "A 1ª SB já tem 20 links. Tire um para adicionar outro." */
export const msgLimiteDeLinksDaUnidade = (sigla: string) => `A ${sigla} já tem ${LIMITE_DE_LINKS_DA_UNIDADE} links. Tire um para adicionar outro.`;

/** O link da unidade, como o vê quem está nela ou abaixo: de que unidade veio (a sigla) e se a conta pode editá-lo e retirá-lo (só quem tem alcance sobre a unidade dele). */
/** `versaoDaImagem`: só nos links de PNG, um resumo da imagem que muda quando ela é trocada (a tela o põe no endereço da imagem, para o navegador não reaproveitar a antiga). */
export type LinkDaUnidade = LinkUtil & { unidadeId: string; unidadeSigla: string; podeAlterar: boolean; versaoDaImagem?: string };

/** Um link da unidade novo com ícone da galeria ou iniciais (JSON): os campos de `NovoLink` e a unidade. Com PNG, vai por multipart, com os campos `unidadeId`, `nome`, `endereco` e `imagem`. */
export const NovoLinkDaUnidade = NovoLink.extend({ unidadeId: z.uuid('Identificador inválido.') });
export type NovoLinkDaUnidade = z.infer<typeof NovoLinkDaUnidade>;

/** Editar: o nome e o endereço, e o ícone se mudar (sem `icone`, o atual fica; as iniciais se refazem pelo nome novo). A unidade não muda. Com PNG novo, vai por multipart (`nome`, `endereco`, `imagem`). */
export const MudarLinkDaUnidade = z.object({ nome: NomeDoLink, endereco: EnderecoDoLink, icone: NovoLink.shape.icone.optional() });
export type MudarLinkDaUnidade = z.infer<typeof MudarLinkDaUnidade>;

/** Uma unidade em que a conta pode cadastrar link da unidade (o alcance dela), para a escolha no formulário. */
export type UnidadeParaLink = { unidadeId: string; sigla: string; nome: string; maeId: string | null };
