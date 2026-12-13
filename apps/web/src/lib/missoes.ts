import type { LinkProps } from '@tanstack/react-router';
import type { MissaoAutomatica, MissaoCadastrada } from 'contratos';
import { mesPorExtenso } from './saudacao';

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** O prazo como se diz: no mês corrente, o dia da semana e o dia ("sexta, 4"); fora dele, "4/1". */
export function prazoPorExtenso(prazo: string, hoje: string): string {
  const dia = Number(prazo.slice(8, 10));
  return prazo.slice(0, 7) === hoje.slice(0, 7) ? `${DIAS[new Date(`${prazo}T12:00:00Z`).getUTCDay()]}, ${dia}` : `${dia}/${Number(prazo.slice(5, 7))}`;
}

/** "13/12" de "2026-12-13". */
export const diaEMes = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;

/** O dia de Recife de um instante, como "13/12" (o cumprimento vem em UTC). */
export const diaEMesDoInstante = (instante: string) => new Date(instante).toLocaleDateString('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit' });

/** De onde veio a missão cadastrada. */
export const origemDaMissao = (m: Pick<MissaoCadastrada, 'autor' | 'prazo'>, hoje: string) => `Cadastrada por ${m.autor.posto} ${m.autor.nomeGuerra}, ${m.prazo ? `até ${prazoPorExtenso(m.prazo, hoje)}` : 'sem prazo'}`;

const nomeDoMes = (mes: string) => mesPorExtenso(new Date(`${mes}-15T12:00:00Z`));

export function textoDaAutomatica(m: MissaoAutomatica): string {
  if (m.tipo === 'vagas') return `Preencher as vagas vazias de ${nomeDoMes(m.mes)}`;
  if (m.tipo === 'permuta') return `Aprovar a permuta nº ${m.numero}`;
  if (m.tipo === 'instrucao') return `Ler a instrução "${m.titulo}"`;
  return 'Atualizar o telefone na ficha';
}

/** A tela que resolve a missão. */
export function linkDaAutomatica(m: MissaoAutomatica): LinkProps {
  if (m.tipo === 'vagas') return { to: '/escala-do-mes', search: { escala: m.escalaId, mes: m.mes } as never };
  if (m.tipo === 'permuta') return { to: '/grade', search: { mes: m.mes, permuta: m.permutaId } as never };
  if (m.tipo === 'instrucao') return { to: '/instrucoes' };
  return { to: '/minha-ficha' };
}

export const chaveDaAutomatica = (m: MissaoAutomatica) => (m.tipo === 'vagas' ? `vagas-${m.mes}` : m.tipo === 'permuta' ? m.permutaId : m.tipo === 'instrucao' ? m.instrucaoId : 'telefone');

export const pendentesPorExtenso = (n: number) => (n === 1 ? '1 missão pendente' : `${n} missões pendentes`);
