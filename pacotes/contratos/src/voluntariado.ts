// Voluntariado lançado à mão por faixa de horário: o que a tela lê (lista do mês e disponibilidade de um militar) e o que ela grava (o mês de um militar).
import { z } from 'zod';
import { Data, Hora } from './comum.ts';

/** Hora de fim de uma faixa: como `Hora`, e "24:00" (o fim do dia). */
export const Hora24 = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, 'Use a hora no formato HH:MM.');
const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));

/** Um trecho do dia em que o militar pode: do início ao fim (fim "24:00" = até o fim do dia). */
export const FaixaDeDisponibilidade = z
  .object({ data: Data, inicio: Hora, fim: Hora24 })
  .refine((f) => minutos(f.fim) > minutos(f.inicio), { message: 'O fim precisa ser depois do início.', path: ['fim'] });
export type FaixaDeDisponibilidade = z.infer<typeof FaixaDeDisponibilidade>;

/** Um dia que mudou: as faixas novas do dia inteiro (lista vazia apaga o dia). */
export const DiaDoVoluntariado = z.object({
  data: Data,
  faixas: z.array(z.object({ inicio: Hora, fim: Hora24 }).refine((f) => minutos(f.fim) > minutos(f.inicio), { message: 'O fim precisa ser depois do início.', path: ['fim'] })),
});
export type DiaDoVoluntariado = z.infer<typeof DiaDoVoluntariado>;

/** Gravar só os dias que mudaram (6.186). Pelo menos um; dias repetidos não valem. */
export const AlteracaoDoVoluntariado = z.object({
  dias: z
    .array(DiaDoVoluntariado)
    .min(1)
    .refine((dias) => new Set(dias.map((d) => d.data)).size === dias.length, { message: 'Cada dia aparece uma vez só.' }),
});
export type AlteracaoDoVoluntariado = z.infer<typeof AlteracaoDoVoluntariado>;

export type MilitarDoVoluntariado = {
  militarId: string;
  posto: string;
  nomeGuerra: string;
  matricula: string;
  /** nome da equipe do Pronto; null para o Adm ou sem equipe */
  equipe: string | null;
  jornada: 'pronto' | 'adm';
  voluntarioPjes: boolean;
  /** já houve lançamento no mês (mesmo com zero horas) */
  lancado: boolean;
  /** dias do mês com alguma faixa marcada */
  dias: number;
  /** o mês foi preenchido pelo próprio militar (na área pessoal) */
  peloMilitar: boolean;
  /** quantas vezes o escalante corrigiu o que o militar marcou neste mês (as linhas do registro) */
  correcoes: number;
  /** a seção do militar no mês: a lotação que cobre o maior trecho (6.247) */
  secao: SecaoDoVoluntariado;
  /** puxado de outra unidade para as escalas da árvore, só para ver: a sigla da lotação dele no mês */
  externo?: { origem: string };
};

/** Uma seção da lista do Voluntariado: a unidade da lotação. */
export type SecaoDoVoluntariado = { unidadeId: string; sigla: string };

/** `secoes`: os grupos da lista, na ordem da tela (a unidade do seletor primeiro; depois as de baixo e as do alcance, por sigla), sem o bloco dos externos. */
export type VoluntariadoDoMes = { mes: string; militares: MilitarDoVoluntariado[]; secoes: SecaoDoVoluntariado[] };

/** Um serviço em que o militar está escalado, recortado no dia (o que passa da meia-noite aparece nos dois dias). Em `servicos` só a partir da prévia da escala (RN-146); o do rascunho vem à parte, em `servicosEmRascunho` (6.276). */
export type ServicoNoVoluntariado = {
  data: string;
  /** "HH:MM" */
  inicio: string;
  /** "HH:MM"; "24:00" = fim do dia */
  fim: string;
  servico: string;
  cor: string;
  /** "Pronto 8h às 8h" no dia em que começa; "Pronto até 8h" no dia seguinte */
  rotulo: string;
  /** o serviço considera o voluntariado (RN-141): a marca no horário dele fica travada; senão, o horário só fica ocupado */
  consideraVoluntariado: boolean;
};

/**
 * Um horário marcado no mês, com quem o marcou (6.262): o do militar é `militar`; o do escalante, o importado e o de autor desconhecido são `escalante`. Só se unem os pedaços vizinhos de mesma origem e
 * mesmo autor. `quem` é o posto e o nome de guerra de quem marcou ("Cb FONSECA") e `em` o dia da marcação (aaaa-mm-dd); os dois são null quando não se sabe (linhas antigas, importadas, ou do militar).
 */
export type MarcacaoDoVoluntariado = { data: string; inicio: string; fim: string; por: 'militar' | 'escalante'; quem: string | null; em: string | null };

export type VoluntariadoDoMilitar = {
  militarId: string;
  mes: string;
  /** unidas e em ordem de data */
  faixas: FaixaDeDisponibilidade[];
  /** as mesmas marcações do mês, separadas por quem as fez (a tela desenha o cheio e o listrado por elas), em ordem de data */
  marcacoes: MarcacaoDoVoluntariado[];
  doMesAnterior: FaixaDeDisponibilidade[];
  /** os blocos do dia, tirados dos horários dos serviços da seção que pedem voluntariado (fim "24:00" = fim do dia) */
  blocos: { inicio: string; fim: string }[];
  /** dias do mês em que a equipe dele não está de serviço; null se for do Adm, sem equipe do ciclo ou se a equipe do dia 1 não pôde ser descoberta */
  folgas: string[] | null;
  /** os serviços em que ele está escalado no mês (6.186) */
  servicos: ServicoNoVoluntariado[];
  /** os serviços de escalas ainda em rascunho (6.276): só se desenham, marcados; não ocupam, não travam e não apagam marca (RN-146); sai daqui e entra em `servicos` quando a escala lança a prévia. Ausente: nenhum */
  servicosEmRascunho?: ServicoNoVoluntariado[];
  /** a janela que se edita neste mês: null se nada do mês se edita (mês passado ou depois do seguinte) */
  editavel: { de: string; ate: string } | null;
  podeEditar: boolean;
  /** a linha do motivo, pronta: "Você pode editar: o Sd FONSECA é da sua seção." etc. (null no próprio militar) */
  motivoDaEdicao: string | null;
  militar: { posto: string; nomeGuerra: string; matricula: string; lotacao: string };
};

/** Uma coluna da Visão do mês (6.319): um bloco do dia de alguma seção da lista. "HH:MM"; fim "24:00" = fim do dia. */
export type FaixaDaVisao = { inicio: string; fim: string };

/** Um dia da visão: quantos estão livres em cada faixa, na ordem de `faixas`; `livresPjes` conta só quem tem o atributo "Voluntário PJES". */
export type DiaDaVisao = { data: string; livres: number[]; livresPjes: number[] };

/** `dias`: todos os dias do mês, em ordem (vazio quando não há ninguém na lista). */
export type VisaoDoVoluntariado = { mes: string; faixas: FaixaDaVisao[]; dias: DiaDaVisao[] };

/** Um militar livre numa faixa. `secao`: a sigla da seção da lotação dele no mês (a do externo é a de origem, como na lista). */
export type LivreNaFaixa = { militarId: string; posto: string; nomeGuerra: string; secao: string; voluntarioPjes: boolean };

/** Um resultado de "Ver o voluntariado de". */
export type MilitarParaVerVoluntariado = { militarId: string; posto: string; nomeGuerra: string; matricula: string; lotacao: string; podeEditar: boolean };

/** O que o militar vê do próprio voluntariado na área pessoal. `podeMarcar` é "o mês tem janela de edição" (6.186); falso vem com o `motivo` em texto pronto. */
export type MeuVoluntariado = VoluntariadoDoMilitar & {
  podeMarcar: boolean;
  motivo: string | null;
  voluntarioPjes: boolean;
  /** A seção em que o militar fica no mês, pelo rótulo da 6.92 ("1ª SB / 2º GB"). */
  lotacao: string;
};

/** Uma linha do registro das exceções (correção do voluntariado; marca apagada por um serviço, 6.186; alteração no passado da escala, na fase 7.3). `texto` é a frase pronta para a tela. */
export type RegistroDeAlteracao = {
  id: string;
  em: string;
  por: { patente: string; nomeGuerra: string } | null;
  tipo: 'voluntariado_corrigido' | 'voluntariado_apagado' | 'escala_no_passado' | 'remessa_desfeita';
  data: string | null;
  antes: unknown;
  depois: unknown;
  justificativa: string | null;
  texto: string;
};
