// Regras da escala (porte de prototipo/regras_escala.js, sem as funções da planilha).
// Cada regra olha a lista de alocações e devolve as que a violam:
//   RN-174 (6.265): a jornada vem da marca "Quem tira" do serviço (`violacoesDaJornada`), que cobre o que a RN-03 dizia pelo nome (Saldo só para o Adm, Pronto nunca para o Adm). Desde a 6.307.3 as
//          verificações pelo nome (`ehSaldo`, `ehPronto`, `violacoesSaldo`, `violacoesProntoAdm`, `violacoesDeRegras`) saíram do motor: o nome do serviço não decide nada;
//   RN-36  no máximo uma diária por militar por dia, contada pelo dia em que o turno começa
//          (RN-37: a dobradinha 16h–00h + 00h–08h começa em dias diferentes e é permitida);
//   RN-46  JES só para militar voluntário JES.
// ctx: { adm: { mat: true }, tipos: { 'Serviço': 'Tipo' }, voluntariosJes: { mat: true } | null }
// (voluntariosJes null = o cadastro não informa; a RN-46 fica desligada).
import { chaveAloc, normalizar, TIPO_DIARIA } from './nucleo.ts';

export interface AlocRegra { mat: string; dia: string; servico: string; turno: string; implicito?: boolean }
export interface ContextoRegras {
  adm?: Record<string, unknown> | null;
  tipos?: Record<string, string> | null;
  voluntariosJes?: Record<string, unknown> | null;
}
export interface Violacao { chave: string; mat: string; dia: string; servico: string; turno: string; rn: string; texto: string }

/** 6.265 (RN-174): quem tira o serviço, marca do cadastro dele: só o militar do Pronto, só o do Adm, ou os dois. */
export type QuemTira = 'pronto' | 'adm' | 'ambas';
export type JornadaDoMilitar = 'pronto' | 'adm';
export const MSG_SO_ADM = 'Este serviço é só para militar do ADM.';
export const MSG_SO_PRONTO = 'Este serviço é só para militar do Pronto.';

/** O motivo de a jornada do militar não tirar o serviço, ou `null` (com "as duas" e quando não há jornada: o externo e o militar sem rastreio no dia). */
export function motivoDaJornada(quemTira: QuemTira, jornada: JornadaDoMilitar | null): string | null {
  if (quemTira === 'adm' && jornada === 'pronto') return MSG_SO_ADM;
  if (quemTira === 'pronto' && jornada === 'adm') return MSG_SO_PRONTO;
  return null;
}

const violacao = (a: AlocRegra, rn: string, texto: string, chave = chaveAloc(a)): Violacao => ({
  chave, mat: a.mat, dia: a.dia, servico: a.servico, turno: a.turno, rn, texto,
});

/**
 * RN-174 (6.265): cada alocação leva a marca "Quem tira" do serviço e a jornada do militar no dia; a que a marca não aceita é violação, com a frase da regra. É a regra do sistema novo (a elegibilidade e as marcas
 * da Grade); fica fora dos casos gravados do protótipo, que não a conhecem.
 */
export function violacoesDaJornada(alocs: (AlocRegra & { quemTira: QuemTira; jornada: JornadaDoMilitar | null })[]): Violacao[] {
  const res: Violacao[] = [];
  alocs.forEach((a) => {
    const texto = motivoDaJornada(a.quemTira, a.jornada);
    if (texto) res.push(violacao(a, 'RN-174', texto));
  });
  return res;
}

/** RN-36 / RN-37: duas diárias do mesmo militar com início no mesmo dia (todas são apontadas). */
export function violacoesDiariaUnica(alocs: AlocRegra[], ctx: ContextoRegras): Violacao[] {
  const tipos = ctx.tipos || {};
  const grupos: Record<string, Record<string, AlocRegra>> = Object.create(null);
  alocs.forEach((a) => {
    if (normalizar(tipos[a.servico] || '') !== TIPO_DIARIA) return;
    const g = `${a.mat}|${a.dia}`;
    const k = chaveAloc(a);
    if (!grupos[g]) grupos[g] = Object.create(null);
    if (!(k in grupos[g])) grupos[g][k] = a;
  });
  const res: Violacao[] = [];
  Object.keys(grupos).forEach((g) => {
    const chaves = Object.keys(grupos[g]);
    if (chaves.length < 2) return;
    chaves.forEach((k) => res.push(violacao(grupos[g][k], 'RN-36', 'Duas diárias começando no mesmo dia (RN-36)', k)));
  });
  return res;
}

// serviços que só militar voluntário pode cumprir (RN-46)
export const SERVICOS_SO_VOLUNTARIOS = ['JES'];

export function exigeVoluntarioJes(servico: unknown): boolean {
  return SERVICOS_SO_VOLUNTARIOS.indexOf(normalizar(servico)) >= 0;
}

/** RN-46: JES lançado para militar que não é voluntário. Sem a informação (null) a regra não age. */
export function violacoesJesVoluntario(alocs: AlocRegra[], ctx: ContextoRegras): Violacao[] {
  const vol = ctx.voluntariosJes;
  if (!vol) return [];
  const res: Violacao[] = [];
  alocs.forEach((a) => {
    if (!exigeVoluntarioJes(a.servico) || vol[a.mat]) return;
    res.push(violacao(a, 'RN-46', 'JES só para militar voluntário (VOLUNTÁRIO JES = sim) (RN-46)'));
  });
  return res;
}

/**
 * RN-46: separa as linhas do voluntariado de quem não é voluntário JES ("ignoradas" = não valem
 * para o JES). voluntariosJes null: nenhuma é separada.
 */
export function separarVoluntariado<T extends { mat: string }>(linhas: T[], voluntariosJes?: Record<string, unknown> | null) {
  if (!voluntariosJes) return { linhas: linhas.slice(), ignoradas: {} as Record<string, number> };
  const ignoradas: Record<string, number> = Object.create(null);
  const validas: T[] = [];
  linhas.forEach((l) => {
    if (voluntariosJes[l.mat]) validas.push(l);
    else ignoradas[l.mat] = (ignoradas[l.mat] || 0) + 1;
  });
  return { linhas: validas, ignoradas };
}
