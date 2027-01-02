// As funções padrão do Pronto (6.182): a guarnição e a função em que a pré-escala põe cada militar do Pronto nos turnos A e B, por escala, unidade e mês; e o que o "Zerar escala" apaga.
import { z } from 'zod';
import { Id } from './comum.ts';

/**
 * Uma vaga: o modelo da guarnição e a função. `guarnicaoId` (9.1.2) é a guarnição (ABS - SEDE, do modelo ABS); sem ela vale a única guarnição ativa do modelo na unidade, e a API recusa se há mais de
 * uma. A guarnição é obrigatória na tela a partir da 9.1.4 (a função padrão escolhe a guarnição, e não o modelo).
 */
export type VagaDoPadrao = { modeloId: string; guarnicaoId?: string; funcaoId: string };
/** A guarnição e a função padrão de um militar, as que ele acumula (6.192, na ordem em que foram postas) e a reserva dele (6.193, da mesma equipe); "sem padrão" é `null`. */
export type PadraoDoMilitar = VagaDoPadrao & { acumulos: VagaDoPadrao[]; reservaId: string | null };
/** Até quantas funções um militar acumula além da principal (6.192). */
export const MAXIMO_DE_ACUMULOS = 3;

/**
 * Os padrões de um mês, para a janela "Funções padrão". `origem`: `gravado` (o mês tem linhas gravadas), `copiado` (sem linhas, mas o mês anterior tem: a janela abre com elas, e só grava em "Salvar padrões")
 * ou `primeiro` (nenhum mês tem). Ninguém vem sugerido: a vaga do adjunto de dia é uma vaga como as outras (6.312). As equipes seguem a ordem do ciclo; os
 * militares, do mais antigo ao mais moderno. `guarnicoes` são só as do Pronto desta escala no mês, com os turnos em que cada uma existe; `minimo` é quantos a função pede e `maximo` nulo é a função sem limite; `afastamento` é o texto do
 * afastamento que toca o mês ("férias de 1 a 15/1"), e `afastadoOMesInteiro` diz se os afastamentos cobrem todos os dias dele; `motorista` e `cnh` (as categorias do cadastro) dizem se ele serve a uma função que pede CNH (só quem está no quadro de motoristas serve); `avisoCnh` diz quando o padrão pede uma CNH que o militar não tem (ele entra sem função até a troca); `avisoGuarnicao` diz quando o padrão guardado era de uma guarnição que saiu do Pronto da escala (ele volta sem padrão até a troca); `acumulosQueSairam` são os acúmulos guardados que não valem mais por outro motivo ("Função, Guarnição"; 6.197).
 */
export type PadroesDoMes = {
  mes: string;
  origem: 'gravado' | 'copiado' | 'primeiro';
  copiadoDe: string | null;
  guarnicoes: { modeloId: string; nome: string; sigla: string | null; turnos: ('A' | 'B')[]; funcoes: { funcaoId: string; funcao: string; minimo: number; maximo: number | null; cnhExigida: string | null }[] }[];
  equipes: {
    equipeId: string;
    nome: string;
    militares: { militarId: string; posto: string; nomeGuerra: string; matricula: string; cnh: string[]; motorista: boolean; afastamento: string | null; afastadoOMesInteiro: boolean; padrao: PadraoDoMilitar | null; avisoCnh: string | null; avisoGuarnicao: string | null; acumulosQueSairam: string[] }[];
  }[];
};

/**
 * O que o "Zerar escala" faria no mês (6.182): `pode` e, quando não, o `motivo`; `saem` os serviços da pré-escala (o Pronto, inclusive o que já está numa função, e o expediente) que saem; `remocoes` as
 * remoções do mês dos serviços do Pronto e do expediente da escala, que são esquecidas; `ficam` o que foi lançado à mão (o que não é da pré-escala, e a alocação de uma permuta vigente), por tipo: PJES,
 * diárias e o resto ("trocas"). `expedienteFica`: o expediente e as remoções dele ficam, porque outra escala da unidade também gerou a pré-escala no mês (o expediente é da unidade, e não de uma escala só).
 */
export type PreviaDoZerar = { pode: boolean; motivo: string | null; saem: number; remocoes: number; expedienteFica: boolean; ficam: { total: number; pjes: number; diarias: number; trocas: number } };

/** O corpo do PUT: a lista completa do mês (quem não está nela fica sem padrão). */
export const NovosPadroes = z.object({
  padroes: z
    .array(z.object({ militarId: Id, modeloId: Id, guarnicaoId: Id.optional(), funcaoId: Id, acumulos: z.array(z.object({ modeloId: Id, guarnicaoId: Id.optional(), funcaoId: Id })).max(MAXIMO_DE_ACUMULOS, `Até ${MAXIMO_DE_ACUMULOS} acúmulos por militar.`).default([]), reservaId: Id.nullable().default(null) }))
    .max(2000),
});
export type NovosPadroes = z.infer<typeof NovosPadroes>;
