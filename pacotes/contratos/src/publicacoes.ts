// As publicações da tela inicial (6.102.5): textos maiores, com capa e um anexo (documento ou link), que o gestor e o auxiliar publicam para uma unidade; os lotados nela e nas de baixo as veem.
import { z } from 'zod';
import { Id } from './comum.ts';

export const LIMITE_DO_TITULO_DA_PUBLICACAO = 120;
export const LIMITE_DO_RESUMO = 200;
export const LIMITE_DO_TEXTO_DA_PUBLICACAO = 20000;
const LIMITE_DO_NOME_DO_ANEXO = 120;

export const MSG_PUBLICACAO_RETIRADA = 'Esta publicação foi retirada.';
export const MSG_PUBLICACAO_NAO_ENCONTRADA = 'Publicação não encontrada.';
export const MSG_SEM_NIVEL_PARA_PUBLICAR = 'Você não tem nível de acesso nesta unidade.';
export const MSG_CAPA_PNG_OU_JPG = 'A capa precisa ser PNG ou JPG.';

const Titulo = z.string().trim().min(1, 'Dê um título à publicação.').max(LIMITE_DO_TITULO_DA_PUBLICACAO, `O título tem até ${LIMITE_DO_TITULO_DA_PUBLICACAO} caracteres.`);
const Resumo = z.string().trim().min(1, 'Escreva o resumo.').max(LIMITE_DO_RESUMO, `O resumo tem até ${LIMITE_DO_RESUMO} caracteres.`);
// o texto é corrido: as quebras de linha ficam (as do Windows viram as do resto)
const Texto = z.string().transform((t) => t.replace(/\r\n?/g, '\n').trim()).pipe(z.string().min(1, 'Escreva o texto.').max(LIMITE_DO_TEXTO_DA_PUBLICACAO, 'O texto tem até 20 000 caracteres.'));

/** O anexo por link: o nome que aparece e o endereço, só http ou https (a mesma regra do material da instrução). */
export const AnexoPorLink = z.object({
  nome: z.string().trim().min(1, 'Dê um nome ao link.').max(LIMITE_DO_NOME_DO_ANEXO, `O nome tem até ${LIMITE_DO_NOME_DO_ANEXO} caracteres.`),
  link: z
    .string()
    .trim()
    .url('Use um endereço completo, com https://.')
    .max(500, 'Use no máximo 500 caracteres.')
    .refine((l) => l.toLowerCase().startsWith('http://') || l.toLowerCase().startsWith('https://'), 'Use um endereço com http:// ou https://.'),
});
export type AnexoPorLink = z.infer<typeof AnexoPorLink>;

/** Publicar. A capa e o anexo por arquivo vão depois, em pedidos próprios. */
export const NovaPublicacao = z.object({ unidadeId: Id, titulo: Titulo, resumo: Resumo, texto: Texto, anexoLink: AnexoPorLink.nullable() }).strict();
export type NovaPublicacao = z.input<typeof NovaPublicacao>;

/** Alterar: só o que muda. `anexoLink` troca o anexo pelo link (null tira o link); `tirarAnexo` tira o anexo, seja qual for; `tirarCapa`, a capa. A unidade e o endereço não mudam. */
export const MudarPublicacao = z
  .object({ titulo: Titulo, resumo: Resumo, texto: Texto, anexoLink: AnexoPorLink.nullable(), tirarCapa: z.literal(true), tirarAnexo: z.literal(true) })
  .partial()
  .strict();
export type MudarPublicacao = z.input<typeof MudarPublicacao>;

export type AnexoDaPublicacao = { tipo: 'link'; nome: string; link: string } | { tipo: 'arquivo'; nome: string; mime: string; tamanho: number } | { tipo: 'apagado'; nome: string };

export type ResumoDaPublicacao = {
  id: string;
  endereco: string;
  titulo: string;
  resumo: string;
  autor: { posto: string; nomeGuerra: string };
  /** instante (ISO, UTC) */
  publicadaEm: string;
  temCapa: boolean;
  anexo: 'documento' | 'link' | null;
  /** a pessoa ainda não abriu (a conta sem militar nunca tem "Nova") */
  nova: boolean;
};

export type PublicacaoAberta =
  | { retirada: true }
  | ({ retirada: false } & Omit<ResumoDaPublicacao, 'anexo'> & {
      texto: string;
      unidadeId: string;
      unidadeSigla: string;
      atualizadaEm: string | null;
      anexo: AnexoDaPublicacao | null;
      podeAlterar: boolean;
      /** quantos militares abriram; só para quem pode alterar */
      abertaPor: number | null;
    });

export type ListaDePublicacoes = { publicacoes: ResumoDaPublicacao[]; ondePublicar: { id: string; rotulo: string }[] };
