// O módulo Instruções, etapa 1 "Instrução do dia" (6.88): o cronograma da unidade, o material (arquivo ou link), a leitura, o registro do adjunto de dia e o painel.
import { z } from 'zod';
import { Data, Id } from './comum.ts';

/** O depósito de arquivos: no máximo 4 MB (o corpo de um pedido na Vercel vai até 4,5 MB) e estes tipos. */
export const LIMITE_DO_ARQUIVO = 4 * 1024 * 1024;
export const MSG_ARQUIVO_GRANDE = 'O arquivo passa de 4 MB.';
export const MSG_ARQUIVO_TIPO = 'Este tipo de arquivo não é aceito. Envie PDF, Word, Excel, PowerPoint, JPG ou PNG.';
/** As extensões que o depósito aceita (para o campo de arquivo e a conferência antes de enviar). */
export const EXTENSOES_DO_ARQUIVO = ['pdf', 'docx', 'xlsx', 'pptx', 'jpg', 'jpeg', 'png'] as const;

const Titulo = z.string().trim().min(1, 'Informe o tema.').max(200, 'Use no máximo 200 caracteres.');

/** Uma instrução: tema e período livres (uma semana é o comum); quem ministra é texto livre (um militar, o adjunto de dia, alguém de fora…). */
export const NovaInstrucao = z.object({
  titulo: Titulo,
  objetivo: z.string().trim().max(1000, 'Use no máximo 1000 caracteres.').default(''),
  inicio: Data,
  fim: Data,
  quemMinistra: z.string().trim().min(2, 'Diga quem ministra.').max(200, 'Use no máximo 200 caracteres.'),
});
export type NovaInstrucao = z.infer<typeof NovaInstrucao>;
/** Mudar a instrução: só o que vier é mudado. */
export const AlteracaoDaInstrucao = z
  .object({ titulo: Titulo, objetivo: z.string().trim().max(1000, 'Use no máximo 1000 caracteres.'), inicio: Data, fim: Data, quemMinistra: NovaInstrucao.shape.quemMinistra })
  .partial()
  .strict()
  .refine((d) => Object.keys(d).length > 0, 'Informe o que mudar.');
export type AlteracaoDaInstrucao = z.infer<typeof AlteracaoDaInstrucao>;

/** Um material da instrução: o do acervo (6.245.1). Link solto e arquivo não entram mais; os antigos continuam abrindo como estão. */
export const MaterialNovo = z.object({ acervoMaterialId: Id });
export type MaterialNovo = z.infer<typeof MaterialNovo>;

export type MaterialDaInstrucao = {
  id: string;
  titulo: string;
  link: string | null;
  arquivo: { id: string; nome: string; tipo: string; tamanho: number } | null;
  /** O arquivo foi apagado do depósito: o material fica, sem ele. */
  arquivoApagado: boolean;
  /** O material veio do acervo (o link e o título são os de lá, que mudam com ele). */
  acervoMaterialId: string | null;
  /** O material do acervo foi apagado: a instrução guarda o título e fica sem o link. */
  materialApagado: boolean;
};

export type Instrucao = {
  id: string;
  unidade: { id: string; sigla: string };
  titulo: string;
  objetivo: string;
  inicio: string;
  fim: string;
  quemMinistra: string;
  materiais: MaterialDaInstrucao[];
  /** Se o militar da conta já marcou que leu; nulo quando quem olha é o cronograma (não é leitura de ninguém). */
  lidaPorMim: boolean | null;
  /** "O período cruza com outra instrução desta unidade.", sem impedir de salvar. */
  avisos: string[];
};

export const AVISO_PERIODO_CRUZADO = 'O período cruza com outra instrução desta unidade.';

/** O que o militar vê (Esta semana): a vigente hoje (mais de uma, se os períodos se cruzam), as próximas e quantos materiais ele ainda não leu. */
export type MinhasInstrucoes = {
  vigentes: Instrucao[];
  proximas: { id: string; titulo: string; inicio: string; fim: string; quemMinistra: string }[];
  /** Quantas das instruções vigentes ele ainda não marcou como lidas (a marca âmbar do cartão). */
  naoLidas: number;
  /** Hoje ele é o adjunto de dia escalado na unidade dele e há instrução vigente: o cartão leva a "Registrar a instrução de hoje" (`enviado`: o registro de hoje já foi enviado, e o cartão volta ao normal). */
  registrarHoje: { unidadeId: string; data: string; enviado: boolean } | null;
  /** Hoje ele está de serviço na unidade da lotação (6.117): o menu das Instruções leva a "Registrar a instrução de hoje". */
  deServicoHoje: { unidadeId: string } | null;
};

/** A função do adjunto de dia, por unidade; herdada da unidade de cima mais próxima que tenha escolhido. */
export const ConfigDoAdjuntoNova = z.object({ funcaoAdjuntoId: Id.nullable() });
export type ConfigDoAdjuntoNova = z.infer<typeof ConfigDoAdjuntoNova>;
export type ConfigDoAdjunto = {
  /** A função que vale (a própria, ou a herdada); nula sem nenhuma. */
  funcaoAdjuntoId: string | null;
  /** A que esta unidade escolheu; nula quando ela usa a de cima. */
  propria: string | null;
  /** De que unidade vem a que vale. */
  daUnidade: { id: string; sigla: string } | null;
};

/** "Registrar a leitura" por quem não criou o acesso (a SICT, por ele). */
export const LeituraPorOutro = z.object({ militarId: Id });
export type LeituraPorOutro = z.infer<typeof LeituraPorOutro>;

// ---- O registro do adjunto de dia e o painel ----
/** Quem está de serviço no dia (o `nome` é o posto e o nome de guerra). Quem manteve o serviço num afastamento no dia não está de serviço (6.181): sai daqui e vem em `sairamPorAfastamento`. */
export type PessoaDeServico = { militarId: string; nome: string };
/** Uma linha da lista de presença: quem estava de serviço no horário (o serviço só vem da escala de agora, e não do registro guardado). */
export type ItemDaPresenca = { militarId: string; nome: string; servico: string | null; presente: boolean; motivo: string | null };
/**
 * Quem cobre o horário na escala, mas saiu da função por um afastamento no dia da instrução (6.181, item 190): não está de serviço, não entra na lista de presença nem na do adjunto, e a tela o mostra no fim
 * da lista, num quadro, com a função "(vago)". `afastamento` é o nome do tipo ("Curso"); `guarnicao` e `funcao` são os da alocação dele no horário, nulos quando ele está sem posto.
 */
export type SaiuPorAfastamento = { militarId: string; posto: string; nomeGuerra: string; afastamento: string; guarnicao: string | null; funcao: string | null };
export type RegistroDoAdjunto = { horario: string; quemMinistrou: string; adjuntoId: string | null; observacao: string | null; registradaPor: string | null; enviadaEm: string; /** As fotos de comprovação (6.204), as apagadas inclusive. */ fotos: FotoDaAplicacao[] };
/** Uma foto do registro (6.204): `apagadaEm` ('aaaa-mm-dd') quando o conteúdo foi apagado; a linha fica. */
export type FotoDaAplicacao = { id: string; enviadaEm: string; enviadaPor: string | null; apagadaEm: string | null };
export const MSG_SEM_FOTO = 'Ponha pelo menos uma foto da instrução.';
export const MSG_TIPO_DA_FOTO = 'Envie a foto em JPG ou PNG.';
/** Os meses com fotos numa unidade e nas de baixo (6.204), para o zeramento pela SICT. */
export type FotosDaUnidade = { meses: { mes: string; fotos: number }[] };
export const MesDasFotos = z.object({ mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Escolha o mês.') });
export type MesDasFotos = z.infer<typeof MesDasFotos>;

/** A tela "Registrar a instrução de hoje": as instruções vigentes no dia, o registro já enviado (se há) e a lista de presença no horário. */
export type AplicacaoDoDia = {
  data: string;
  instrucoes: Instrucao[];
  /** A instrução do registro (a escolhida, ou a primeira vigente). */
  instrucaoId: string | null;
  /** O adjunto ainda pode corrigir o registro (até o fim do dia da aplicação); o gestor sempre pode. */
  podeCorrigir: boolean;
  /** Se quem abre a tela apaga fotos (6.204): o gestor da unidade ou a SICT. */
  podeApagarFoto: boolean;
  /** O escalado na função do adjunto de dia, que vem pré-marcado no campo "Adjunto de dia". */
  adjuntoEscalado: PessoaDeServico | null;
  /** Os militares de serviço no dia, para trocar o adjunto. */
  deServicoNoDia: PessoaDeServico[];
  registro: RegistroDoAdjunto | null;
  lista: ItemDaPresenca[];
  /** O dia do calendário do horário da lista, só quando é a madrugada seguinte à `data`, o dia de serviço (6.204). */
  diaDoHorario?: string;
  /** Quem saiu da função por afastamento no horário da lista (vazia sem horário): fora da lista, da contagem e do adjunto. */
  sairamPorAfastamento: SaiuPorAfastamento[];
  /** O adjunto guardado no registro que hoje saiu por afastamento no dia (6.184): a tela diz isso embaixo da lista e pede outro. Nulo sem registro, ou com o adjunto de serviço. */
  adjuntoQueSaiu: { posto: string; nomeGuerra: string } | null;
};

export const NovoRegistroDoAdjunto = z.object({
  instrucaoId: Id,
  data: Data,
  horario: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Escreva o horário, como 10:00.'),
  quemMinistrou: z.string().trim().max(200, 'Use no máximo 200 caracteres.'),
  adjuntoId: Id.nullable(),
  observacao: z.string().trim().max(500, 'Use no máximo 500 caracteres.').optional(),
  /** As fotos enviadas antes e ainda não anexadas (6.204); as que o registro já tem continuam nele. */
  fotos: z.array(Id).default([]),
  participacao: z.array(z.object({ militarId: Id, presente: z.boolean(), motivo: z.string().trim().max(300, 'Use no máximo 300 caracteres.').optional() })).max(400).refine((p) => new Set(p.map((x) => x.militarId)).size === p.length, 'Cada militar aparece uma vez na lista.'),
});
export type NovoRegistroDoAdjunto = z.infer<typeof NovoRegistroDoAdjunto>;

/** O painel de uma semana, por unidade: só lê, nunca guarda dado próprio. */
export type PainelDaInstrucao = {
  id: string;
  titulo: string;
  inicio: string;
  fim: string;
  /** Quantos dos militares da unidade (e das de baixo, sem os afastados o período todo) já leram. */
  leitura: { leram: number; total: number };
  /** Os dias da semana que a instrução cobre; "sem registro" é `registrado: false`. */
  dias: { data: string; registrado: boolean }[];
  pendentes: {
    naoLeram: { militarId: string; nome: string; semAcesso: boolean }[];
    ausentes: { militarId: string; nome: string; data: string; motivo: string | null }[];
  };
};
export type PainelDaSemana = { semana: { de: string; ate: string }; instrucoes: PainelDaInstrucao[] };
/**
 * Um registro do dia, como o Painel o mostra (6.270, item 207): só para ler. A presença é a lista gravada no envio (não se recalcula: quem saiu da unidade depois continua nela); `adjunto` é o posto e o
 * nome de guerra do adjunto guardado.
 */
export type RegistroDoDiaNoPainel = {
  unidadeId: string; sigla: string; horario: string; quemMinistrou: string; adjunto: string | null; observacao: string | null; registradaPor: string | null; enviadaEm: string;
  presentes: { nome: string }[]; ausentes: { nome: string; motivo: string | null }[]; fotos: FotoDaAplicacao[];
};
/** Os registros de uma instrução num dia, na unidade e nas de baixo, na ordem da sigla; vazio se o dia não tem registro. */
export type RegistrosDoDia = { data: string; registros: RegistroDoDiaNoPainel[] };
