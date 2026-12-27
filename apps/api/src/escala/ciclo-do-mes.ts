// O ciclo do Pronto no mês (6.234): as equipes do ciclo, a equipe do dia 1 e a posição que trabalha em cada dia. Saiu da pré-escala para a lista de candidatos poder usar sem ciclo de imports.
import { mesParaData } from 'contratos';
import { equipeNoDia, mesAnterior, mesVizinho, PRE_ESCALA, detectarEquipeInicial, rotuloDoCiclo, type Militar } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { ehDoPapelSql } from '../cadastros/servico-do-papel.ts';
import { parametroEmVigor } from '../cadastros/configuracoes.ts';
import { ancoraQueVale } from './ancora-do-ciclo.ts';
import { tamanhoDoCiclo } from './ciclo-do-pronto.ts';
import { SO_QBMG_OU_SEM_QUADRO } from './quadros-da-escala.ts';

export const MSG_CICLO_MUDOU = 'O ciclo do Pronto mudou de tamanho neste mês: escolha a equipe do dia 1.';

export type EquipeDoCiclo = { id: string; nome: string; ordem: number };
export type CicloDoMes = { tamanho: number; equipes: EquipeDoCiclo[]; foraDoCiclo: EquipeDoCiclo[]; /** quantas equipes do Pronto a unidade tem ativas (no ciclo ou fora dele), sem as desligadas */ ativas: number };

/**
 * As equipes do ciclo que a seção vê (6.64) no mês: as do tipo Pronto, de qualquer nível visível a ela (as padrão são da corporação), nas posições de 1 até o tamanho do ciclo do mês
 * (6.98.1: a regra "Equipes no ciclo do Pronto"). O motor usa a posição, nunca o nome cadastrado: renomear a equipe 1 não muda o cálculo. As que a unidade ou uma acima desligou no mês
 * ficam de fora, e as de posição maior que o ciclo vêm à parte (`foraDoCiclo`): a pré-escala não as escala.
 */
export async function equipesDoCiclo(c: Consulta, unidadeId: string, mes: string): Promise<CicloDoMes> {
  const tamanho = await tamanhoDoCiclo(c, unidadeId, mes);
  const { rows } = await c.query<{ id: string; nome: string; posicao_ciclo: number; ativa: boolean }>(
    `select e.id, e.nome, e.posicao_ciclo, e.ativa from equipe e join unidade un on un.id = e.unidade_id join unidade alvo on alvo.id = $1
      where un.caminho @> alvo.caminho and e.tipo = 'pronto'
        and not exists (select 1 from equipe_desligada d join unidade du on du.id = d.unidade_id
                         where d.equipe_id = e.id and du.caminho @> alvo.caminho and d.desde <= $2::date and (d.ate is null or d.ate > $2::date))
      order by e.posicao_ciclo`,
    [unidadeId, mesParaData(mes)],
  );
  const dela = (e: (typeof rows)[number]): EquipeDoCiclo => ({ id: e.id, nome: e.nome, ordem: e.posicao_ciclo });
  return {
    tamanho,
    equipes: rows.filter((e) => e.posicao_ciclo <= tamanho).map(dela),
    foraDoCiclo: rows.filter((e) => e.posicao_ciclo > tamanho && e.ativa).map(dela),
    ativas: rows.filter((e) => e.ativa).length,
  };
}
export const cicloDaEquipe = (e: EquipeDoCiclo) => rotuloDoCiclo(e.ordem);

/**
 * A equipe que trabalha no dia 1 do mês: pela âncora do ciclo, a da unidade ou a de cima (6.111); sem âncora que sirva, descoberta pelo Pronto turno A dos últimos dias do mês anterior. Sem saber,
 * `equipeId` nulo e o motivo.
 */
export async function equipeDoDia1(c: Consulta, unidadeId: string, mes: string): Promise<{ equipeId: string | null; motivo: string }> {
  const tamanho = await tamanhoDoCiclo(c, unidadeId, mes);
  const ancora = await ancoraQueVale(c, unidadeId, mes);
  if (ancora && 'posicao' in ancora) {
    const posicao = equipeNoDia(ancora, mesParaData(mes), tamanho);
    const equipe = (await equipesDoCiclo(c, unidadeId, mes)).equipes.find((e) => e.ordem === posicao);
    return equipe ? { equipeId: equipe.id, motivo: '' } : { equipeId: null, motivo: `Ninguém na posição ${posicao} do ciclo no dia 1: escolha a equipe do dia 1.` };
  }
  // o rodízio de outro tamanho não se descobre pelo mês anterior: a equipe do dia 1 é escolha do escalante
  if (tamanho !== (await tamanhoDoCiclo(c, unidadeId, mesAnterior(mes)))) return { equipeId: null, motivo: MSG_CICLO_MUDOU };
  const { equipes } = await equipesDoCiclo(c, unidadeId, mes);
  const cicloPorId = new Map(equipes.map((e) => [e.id, cicloDaEquipe(e)]));
  const lotados = (
    await c.query<{ id: string; equipe_id: string }>(
      `select distinct on (m.id) m.id, l.equipe_id from rastreio l join militar m on m.id = l.militar_id
        where l.unidade_id = $1 and l.jornada = 'pronto' and l.equipe_id is not null and ${SO_QBMG_OU_SEM_QUADRO} order by m.id, l.desde desc`,
      [unidadeId],
    )
  ).rows;
  const militares: Militar[] = lotados.filter((r) => cicloPorId.has(r.equipe_id)).map((r) => ({ mat: r.id, jornada: 'PRONTO', equipe: cicloPorId.get(r.equipe_id)! }));
  const alocacoes = (
    await c.query<{ militar_id: string; dia: string; nome: string; letra: string; rodizio: boolean }>(
      // 6.307.1: o Pronto é o serviço do papel do rodízio na unidade da alocação, e não o de nome "Pronto"; o motor o conhece pelo nome padrão
      `select a.militar_id, to_char(a.data, 'YYYY-MM-DD') as dia, s.nome, t.letra, ${ehDoPapelSql('rodizio', 'a.servico_id', 'a.unidade_id')} as rodizio
         from alocacao a join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id
        where a.unidade_id = $1 and t.letra = 'A' and a.data >= $2::date and a.data < $3::date`,
      [unidadeId, mesParaData(mesAnterior(mes)), mesParaData(mes)],
    )
  ).rows.map((r) => ({ mat: r.militar_id, dia: r.dia, servico: r.rodizio ? PRE_ESCALA.SERVICO : r.nome, turno: r.letra }));
  const detectada = detectarEquipeInicial(alocacoes, militares, { mes, tamanho });
  const equipe = detectada.equipe ? equipes.find((e) => cicloDaEquipe(e) === detectada.equipe) : undefined;
  return { equipeId: equipe?.id ?? null, motivo: equipe ? '' : detectada.motivo || 'A equipe do dia 1 não está no ciclo deste mês: escolha a equipe do dia 1.' };
}

/**
 * A equipe do dia 1 que o Pronto já gravado neste mês implica: cada Pronto A de um militar de uma equipe do ciclo num dia vota na
 * equipe que estaria no dia 1; empate não decide. Vale antes da detecção pelo mês anterior (gerar de novo não pode mudar de equipe).
 */
export async function equipeJaNoMes(c: Consulta, unidadeId: string, mes: string, equipes: EquipeDoCiclo[], tamanho: number): Promise<EquipeDoCiclo | null> {
  const { rows } = await c.query<{ dia: number; equipe_id: string; rodizio: boolean }>(
    `select extract(day from a.data)::int as dia, l.equipe_id, ${ehDoPapelSql('rodizio', 'a.servico_id', 'a.unidade_id')} as rodizio
       from alocacao a join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id
       join rastreio l on l.militar_id = a.militar_id and l.unidade_id = $1 and l.jornada = 'pronto' and l.desde <= a.data and (l.ate is null or l.ate >= a.data)
      where a.unidade_id = $1 and t.letra = 'A' and a.data >= $2::date and a.data < $3::date`,
    [unidadeId, mesParaData(mes), mesParaData(mesVizinho(mes, 1))],
  );
  const votos = new Map<string, number>();
  for (const r of rows) {
    if (!r.rodizio) continue;
    const e = equipes.find((x) => x.id === r.equipe_id);
    if (!e) continue;
    const n = tamanho;
    const doDia1 = rotuloDoCiclo((((e.ordem - 1 - (r.dia - 1)) % n) + n) % n + 1);
    votos.set(doDia1, (votos.get(doDia1) ?? 0) + 1);
  }
  const ordem = [...votos.entries()].sort((a, b) => b[1] - a[1]);
  if (!ordem.length || (ordem.length > 1 && ordem[0]![1] === ordem[1]![1])) return null;
  return equipes.find((e) => cicloDaEquipe(e) === ordem[0]![0]) ?? null;
}

/** O ciclo da unidade no mês, pronto para dizer qual posição trabalha em cada dia: a posição do dia 1 e a de cada equipe do ciclo. */
export type CicloDoDia = {
  posicaoDoDia1: number;
  tamanho: number;
  /** equipe_id → posição, só as equipes do ciclo da unidade no mês */
  posicoes: Map<string, number>;
};
/** Os ciclos já lidos num pedido, por `${unidadeId}|${mes}`; guarda a promessa, e duas leituras ao mesmo tempo viram uma. */
export type CiclosLidos = Map<string, Promise<CicloDoDia | null>>;
export const novosCiclosLidos = (): CiclosLidos => new Map();

/**
 * A posição do ciclo que trabalha no dia 1 e a de cada equipe, na mesma ordem da pré-escala quando o escalante não escolhe: o Pronto já gravado no mês (6.64) manda; sem ele, a âncora do
 * ciclo e, sem ela, o mês anterior (`equipeDoDia1`). `null` quando nenhum dos três sabe (a lista de candidatos fica como antes).
 */
export async function cicloDoDia(c: Consulta, unidadeId: string, mes: string): Promise<CicloDoDia | null> {
  // 6.293 (RN-167): desligada na unidade (herdada de cima), não há rodízio a conferir
  if ((await parametroEmVigor(c, unidadeId, 'PRONTO_SO_NO_DIA_DA_EQUIPE', mes)) !== true) return null;
  const { equipes, tamanho } = await equipesDoCiclo(c, unidadeId, mes);
  const noMes = await equipeJaNoMes(c, unidadeId, mes, equipes, tamanho);
  let posicaoDoDia1 = noMes?.ordem;
  if (posicaoDoDia1 === undefined) {
    const detectada = await equipeDoDia1(c, unidadeId, mes);
    posicaoDoDia1 = equipes.find((e) => e.id === detectada.equipeId)?.ordem;
  }
  if (posicaoDoDia1 === undefined) return null;
  return { posicaoDoDia1, tamanho, posicoes: new Map(equipes.map((e) => [e.id, e.ordem])) };
}

/** `cicloDoDia` lembrado no pedido: a unidade e o mês são lidos uma vez só. */
export function lerCiclo(c: Consulta, lidos: CiclosLidos, unidadeId: string, mes: string): Promise<CicloDoDia | null> {
  const chave = `${unidadeId}|${mes}`;
  let lido = lidos.get(chave);
  if (!lido) {
    lido = cicloDoDia(c, unidadeId, mes);
    lidos.set(chave, lido);
  }
  return lido;
}

/** A posição do ciclo que trabalha em `data` ('aaaa-mm-dd', do mesmo mês do ciclo). */
export function posicaoNoDia(ciclo: CicloDoDia, data: string): number {
  const dia = Number(data.slice(8, 10));
  return ((ciclo.posicaoDoDia1 - 1 + (dia - 1)) % ciclo.tamanho) + 1;
}

/** O militar é de uma equipe do ciclo e não é a dela que trabalha em `data`? Sem ciclo, sem equipe ou com equipe fora do ciclo, `false`: a lista não esconde ninguém. */
export function foraDoDiaDaEquipe(ciclo: CicloDoDia | null, equipeId: string | null, data: string): boolean {
  if (!ciclo || !equipeId) return false;
  const posicao = ciclo.posicoes.get(equipeId);
  return posicao !== undefined && posicao !== posicaoNoDia(ciclo, data);
}
