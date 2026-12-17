// O acervo de conteúdo das Instruções (6.245.1, item 222): uma árvore de pastas que desce na hierarquia, com material só por link e os baralhos do Quiz dentro das pastas.
import { z } from 'zod';
import { Id } from './comum.ts';

const Texto = (limite: number, obrigatorio: string) => z.string().trim().min(1, obrigatorio).max(limite, `Use no máximo ${limite} caracteres.`);

/** As tags fixas do acervo (exceção ao cadastro, ponto 10): zero ou mais por material. Provisório: o usuário ainda vai conferir. */
export const TAGS_DO_ACERVO = ['operacionalidade', 'administrativo', 'militarismo'] as const;
export type TagDoAcervo = (typeof TAGS_DO_ACERVO)[number];
export const ROTULO_DA_TAG: Record<TagDoAcervo, string> = { operacionalidade: 'Operacionalidade', administrativo: 'Administrativo', militarismo: 'Militarismo' };
export const TagDoAcervo = z.enum(TAGS_DO_ACERVO, { error: 'Escolha tags da lista.' });

export const MSG_PASTA_DE_CIMA = 'Esta pasta é de uma unidade acima.';
export const MSG_MATERIAL_DE_CIMA = 'Este material é de uma unidade acima.';
export const MSG_PASTA_CHEIA = 'A pasta tem subpastas, materiais ou baralhos.';
export const MSG_LINK = 'Use um link que comece com http:// ou https://.';
export const MSG_ADAPTACAO_TRAVADA = 'A adaptação desta pasta está travada.';
export const MSG_PASTA_DA_UNIDADE = 'Esta pasta é da própria unidade: use Renomear.';
export const MSG_SO_DE_BAIXO = 'Só dá para espalhar o que é de uma unidade abaixo.';

const Link = z.string().trim().min(1, 'Informe o link.').max(2000, 'Use no máximo 2000 caracteres.').refine((l) => /^https?:\/\/\S+$/i.test(l), MSG_LINK);
const Tags = z.array(TagDoAcervo).max(TAGS_DO_ACERVO.length).transform((t) => [...new Set(t)]);

export const NovaPasta = z.object({ nome: Texto(80, 'Dê um nome à pasta.'), pastaPaiId: Id.nullable() });
export type NovaPasta = z.infer<typeof NovaPasta>;
export const NomeDaPasta = z.object({ nome: Texto(80, 'Dê um nome à pasta.') });

export const NovoMaterial = z.object({
  pastaId: Id,
  titulo: Texto(120, 'Dê um título ao material.'),
  link: Link,
  descricao: z.string().trim().max(300, 'Use no máximo 300 caracteres.').nullish().transform((d) => (d ? d : null)),
  tags: Tags.default([]),
});
export type NovoMaterial = z.infer<typeof NovoMaterial>;

export const MudarMaterial = z
  .object({ titulo: Texto(120, 'Dê um título ao material.'), link: Link, descricao: z.string().trim().max(300, 'Use no máximo 300 caracteres.').nullable().transform((d) => (d ? d : null)), tags: Tags })
  .partial()
  .refine((d) => Object.keys(d).length > 0, 'Informe o que mudar.');
export type MudarMaterial = z.infer<typeof MudarMaterial>;

/** Espalhar: uma pasta ou um material (um só dos dois). */
export const Espalhar = z.object({ pastaId: Id.optional(), materialId: Id.optional() }).refine((d) => (d.pastaId ? 1 : 0) + (d.materialId ? 1 : 0) === 1, 'Escolha uma pasta ou um material.');
export type Espalhar = z.infer<typeof Espalhar>;

export const OrdemDosMateriais = z.object({ ids: z.array(Id).min(1) });
export type OrdemDosMateriais = z.infer<typeof OrdemDosMateriais>;

/** "<posto sem BM> <nome de guerra>" e a sigla da unidade dona; `pessoa` vazia quando a conta saiu. */
export type QuemCriou = { pessoa: string | null; unidade: string };

export type PastaNoAcervo = {
  id: string;
  /** O nome que vale para quem lê (o adaptado, 6.245.2). */
  nome: string;
  /** O nome da dona, quando o nome mostrado é adaptado. */
  nomeOriginal: string | null;
  adaptadoPor: string | null;
  /** O nome adaptado que vale é o da própria unidade (e ela pode voltar ao nome de cima). */
  adaptadaAqui: boolean;
  /** A sigla da unidade dona. */
  dona: string;
  quemCriou: QuemCriou;
  /** É de uma unidade abaixo da que monta: só aparece para quem monta (e serve para espalhar). */
  deBaixo: boolean;
  /** A sigla de quem espalhou a pasta para a unidade (a pasta espalhada continua da dona). */
  espalhadaPor: string | null;
  /** O registro de espalhar que a própria unidade fez (para deixar de espalhar); null se não espalhou. */
  espalhadaAquiId: string | null;
  podeMudar: boolean;
  /** A adaptação desta pasta está travada para a unidade por uma de cima (travadaPor, a sigla). */
  travada: boolean;
  travadaPor: string | null;
  /** A própria unidade travou a adaptação (vale para as de baixo). */
  travadaAqui: boolean;
  /** Quem monta pode dar outro nome à pasta que não é dela (de cima ou espalhada por ela), se a adaptação não está travada. */
  podeAdaptar: boolean;
};

export type MaterialNoAcervo = {
  id: string;
  titulo: string;
  link: string;
  descricao: string | null;
  tags: TagDoAcervo[];
  quemCriou: QuemCriou;
  deBaixo: boolean;
  espalhadoPor: string | null;
  espalhadoAquiId: string | null;
  podeMudar: boolean;
};

/** `podeMudar`: quem pede cuida da Instrução da unidade dona do baralho (ver as perguntas e carregar a planilha). */
export type BaralhoNoAcervo = { id: string; nome: string; quemCriou: QuemCriou; podeMudar: boolean };

/** O que se abre ao entrar numa pasta (ou na raiz, com `pasta` nulo): só os filhos diretos. */
export type ConteudoDaPasta = {
  pasta: PastaNoAcervo | null;
  caminho: { id: string; nome: string }[];
  pastas: PastaNoAcervo[];
  materiais: MaterialNoAcervo[];
  baralhos: BaralhoNoAcervo[];
  /** Quem lê como a unidade monta o acervo dela: mostra os botões de criar. */
  podeMontar: boolean;
};

/** `pastaId`: a pasta que se abre para ver o achado (a própria pasta, ou a que guarda o material ou o baralho); `caminho`: onde ele está ("Pasta › Subpasta"). */
/** `deBaixo`: é de uma unidade abaixo da que busca (só quem monta o acha); a instrução não aceita o material de baixo. */
export type AchadoNoAcervo = { tipo: 'pasta' | 'material' | 'baralho'; id: string; nome: string; pastaId: string; caminho: string; deBaixo: boolean };

// `URL` existe no navegador e no Node; este pacote não carrega os tipos de nenhum dos dois (só o que `tipoDoLink` lê dela)
declare const URL: { new (endereco: string): { protocol: string; hostname: string; pathname: string; searchParams: { get(nome: string): string | null } } };

export type TipoDoLink = 'youtube' | 'drive' | 'imagem' | 'pdf' | 'outro';

const ID_DE_VIDEO = /^[A-Za-z0-9_-]{6,20}$/;
const ID_DO_ARQUIVO = /^[A-Za-z0-9_-]+$/;
const IMAGEM = /\.(png|jpe?g|gif|webp)$/i;

/**
 * O que o link do material é, pelo endereço (6.245.3): YouTube (watch?v=, youtu.be e shorts) e arquivo do Drive viram o endereço de incorporar; imagem e PDF pela extensão do caminho (sem a query);
 * o resto é "outro" e só abre em nova aba. O servidor tem de ser o do YouTube ou o do Drive (não vale só parecer), e só vale http e https. `embutir` é o endereço que a tela põe no quadro (ou na imagem).
 */
export function tipoDoLink(link: string): { tipo: TipoDoLink; embutir: string | null } {
  const outro = { tipo: 'outro' as const, embutir: null };
  let u: InstanceType<typeof URL>;
  try {
    u = new URL(link);
  } catch {
    return outro;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return outro;
  const servidor = u.hostname.toLowerCase().replace(/^(www|m)\./, '');
  const partes = u.pathname.split('/').slice(1);
  if (servidor === 'youtube.com') {
    const id = partes[0] === 'watch' ? u.searchParams.get('v') : partes[0] === 'shorts' ? partes[1] : null;
    return id && ID_DE_VIDEO.test(id) ? { tipo: 'youtube', embutir: `https://www.youtube-nocookie.com/embed/${id}` } : outro;
  }
  if (servidor === 'youtu.be') return partes[0] && ID_DE_VIDEO.test(partes[0]) ? { tipo: 'youtube', embutir: `https://www.youtube-nocookie.com/embed/${partes[0]}` } : outro;
  if (servidor === 'drive.google.com') {
    return partes[0] === 'file' && partes[1] === 'd' && partes[2] && ID_DO_ARQUIVO.test(partes[2]) ? { tipo: 'drive', embutir: `https://drive.google.com/file/d/${partes[2]}/preview` } : outro;
  }
  if (IMAGEM.test(u.pathname)) return { tipo: 'imagem', embutir: link };
  if (/\.pdf$/i.test(u.pathname)) return { tipo: 'pdf', embutir: link };
  return outro;
}

/** Uma instrução em andamento ou futura que usa o material (para avisar antes de apagá-lo). */
export type InstrucaoDoMaterial = { id: string; titulo: string; inicio: string; fim: string; unidade: string };
export const MSG_MATERIAL_EM_USO = 'Este material está em instruções em andamento ou futuras.';
