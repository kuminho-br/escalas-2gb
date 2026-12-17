// As notas do militar (6.130): um recado sobre o militar, escrito no Pecúlio ou nas Escalas, com prazo opcional e, se quiser, quem lembrar. Cada lembrete vira uma Missão (6.102.4) no painel de quem recebe.
// O militar não vê as notas sobre ele: as rotas recusam a conta dele.
import { z } from 'zod';
import { Data, Id } from './comum.ts';
import { artigoDaSigla } from './estrutura.ts';
import { LIMITE_DA_MISSAO } from './missoes.ts';

/** O texto da nota vira o texto da Missão, que tem este limite. */
export const LIMITE_DA_NOTA = LIMITE_DA_MISSAO;
/** Quantos lembretes uma nota leva de uma vez. */
export const LIMITE_DE_LEMBRETES = 20;

export const MSG_SEM_NOTAS_DO_PROPRIO = 'As notas sobre você não aparecem para você.';
export const MSG_NOTA_NAO_ENCONTRADA = 'Nota não encontrada.';
export const MSG_NOTA_JA_ENCERRADA = 'Esta nota já foi encerrada.';
export const MSG_SEM_PODER_NO_PECULIO = 'Quem cuida do Pecúlio encerra esta nota.';
export const MSG_SEM_PODER_NAS_ESCALAS = 'Quem escala o militar encerra esta nota.';
export const MSG_SEM_PODER_PARA_ESCREVER: Record<'peculio' | 'escalas', string> = {
  peculio: 'Você não cuida do Pecúlio deste militar.',
  escalas: 'Você não escala este militar.',
};
export const MSG_NAO_LEMBRAR_O_PROPRIO = 'Não lembre o próprio militar: ele não vê as notas sobre ele.';
export const MSG_PESSOA_LEMBRADA_SUMIU = 'Uma das pessoas escolhidas não existe mais. Escolha de novo.';
export const MSG_UNIDADE_LEMBRADA_SUMIU = 'Uma das unidades escolhidas não existe mais. Escolha de novo.';

/** O módulo em que a nota foi escrita: o Pecúlio ou as Escalas. */
export const ModuloDaNota = z.enum(['peculio', 'escalas']);
export type ModuloDaNota = z.infer<typeof ModuloDaNota>;

/** "Pecúlio da 1ª SB" e "Escalante do 2º GB": como o "Lembrar" chama a unidade por assunto. */
export const rotuloDoLembrete = (assunto: ModuloDaNota, sigla: string): string => `${assunto === 'peculio' ? 'Pecúlio' : 'Escalante'} ${artigoDaSigla(sigla)} ${sigla}`;
/** O subtexto: "Quem cuida do Pecúlio na 1ª SB" e "Quem escala no 2º GB". */
export const detalheDoLembrete = (assunto: ModuloDaNota, sigla: string): string => {
  const em = artigoDaSigla(sigla) === 'do' ? 'no' : 'na';
  return assunto === 'peculio' ? `Quem cuida do Pecúlio ${em} ${sigla}` : `Quem escala ${em} ${sigla}`;
};

/** Quem a nota lembra: uma pessoa, ou uma unidade por um assunto ("Pecúlio da 1ª SB" lembra quem cuida do Pecúlio nela; "Escalante da 1ª SB", quem escala nela). */
export const LembreteNovo = z.union([z.object({ pessoa: Id }).strict(), z.object({ unidade: Id, assunto: ModuloDaNota }).strict()]);
export type LembreteNovo = z.infer<typeof LembreteNovo>;

/** Escrever: o texto, o prazo (opcional: sem prazo a nota fica só na ficha ou lembra sem data), o módulo e quem lembrar. */
export const NovaNota = z
  .object({
    texto: z.string().trim().min(1, 'Escreva a nota.').max(LIMITE_DA_NOTA, `Use no máximo ${LIMITE_DA_NOTA} caracteres.`),
    prazo: Data.nullable().default(null),
    modulo: ModuloDaNota,
    lembrar: z.array(LembreteNovo).max(LIMITE_DE_LEMBRETES, `Lembre até ${LIMITE_DE_LEMBRETES} de cada vez.`).default([]),
  })
  .strict();
export type NovaNota = z.infer<typeof NovaNota>;

/** Encerrar: o que foi feito, se a pessoa quiser dizer. */
export const EncerramentoDaNota = z.object({ como: z.string().trim().max(LIMITE_DA_NOTA, `Use no máximo ${LIMITE_DA_NOTA} caracteres.`).nullable().optional() }).strict();
export type EncerramentoDaNota = z.infer<typeof EncerramentoDaNota>;

/** A nota gravada: o id e as unidades (pelo nome do "Lembrar") em que ninguém recebia o lembrete hoje, que ficaram sem lembrete. */
export type NotaGravada = { id: string; semDestinatarios: string[] };

/** Um lembrete da nota, com a situação da Missão dele. Na pessoa, se ela já cumpriu; na unidade, quantas pessoas receberam e quantas já cumpriram. */
export type LembreteDaNota =
  | { tipo: 'pessoa'; missaoId: string; militarId: string; nome: string; cumpriu: boolean; /** o dia em que cumpriu (aaaa-mm-dd, de Recife); null enquanto não cumpriu */ cumpridaEm: string | null }
  | { tipo: 'unidade'; missaoId: string; unidadeId: string; sigla: string; assunto: ModuloDaNota; rotulo: string; destinatarios: number; cumpriram: number };

/** Uma nota do militar, como a ficha a mostra. As datas são dias de Recife (aaaa-mm-dd). */
export type NotaDoMilitar = {
  id: string;
  texto: string;
  prazo: string | null;
  modulo: ModuloDaNota;
  /** "2º SGT QUIRINO", o posto sem " BM" e o nome de guerra; null se a conta de quem escreveu saiu do sistema. */
  autor: string | null;
  /** O usuário que escreveu (para a tela dizer "você"); null se saiu do sistema. */
  autorId: string | null;
  criadaEm: string;
  lembretes: LembreteDaNota[];
  /** Quem tem poder sobre o módulo em que a nota foi escrita pode encerrá-la. */
  podeEncerrar: boolean;
  /** Preenchida só nas notas encerradas. */
  encerrada: { em: string; por: string | null; como: string | null } | null;
};

/** O que "Lembrar" sugere: pessoas com acesso ao sistema e unidades, cada unidade por assunto, com quantas pessoas recebem hoje. */
export type SugestoesDeLembrete = {
  pessoas: { militarId: string; nome: string; detalhe: string }[];
  unidades: { unidadeId: string; sigla: string; assunto: ModuloDaNota; rotulo: string; detalhe: string; pessoas: number }[];
};

/** Os militares que a tela mostra, para saber quais têm nota aberta (6.237). Sem lista não há consulta: a Grade de um GB manda centenas. */
export const PedidoDeMarcasDeNota = z.object({ militarIds: z.array(Id).max(2000) });
export type PedidoDeMarcasDeNota = z.infer<typeof PedidoDeMarcasDeNota>;

/** A marca de nota de um militar (a bolinha da Grade e das listas): quantas notas abertas e o texto e o prazo da primeira (a de `notasDoMilitar`). `prazo` em aaaa-mm-dd. */
export type MarcaDeNota = { abertas: number; primeira: string; prazo: string | null };
/** Só os militares com nota aberta que quem pergunta pode ver pelas Escalas, pelo id. */
export type MarcasDeNota = Record<string, MarcaDeNota>;
