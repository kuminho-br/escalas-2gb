// Pré-escala (entrega 3.1; 6.40): a equipe do dia 1, a prévia do que entra e as alocações que a gravação criaria. Só os turnos do Pronto (sem guarnição) e o expediente do Adm.
// O banco é traduzido para o que o motor recebe (matrícula = id do militar, equipe = nome do ciclo ALFA…DELTA pela ordem do ciclo).
import { idsParaLeitura } from '../cadastros/heranca.ts';
import { avisoMaisAntigoQueOAdjunto, mesParaData, SEM_FUNCAO_DO_ADJUNTO, type PreviaDaPreEscala } from 'contratos';
import { compararAntiguidade, rotuloDoCiclo, detectarEquipeInicial, diaDaSemana, diasDoMes, equipeDoDia, equipeNoDia, intervaloDoTurno, mesAnterior, mesVizinho, normalizar, PRE_ESCALA, type Militar } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { feriadosDoAno } from '../cadastros/feriados.ts';
import { configDoAdjunto } from '../instrucoes/cronograma.ts';
import { alcancesQueCobrem, competenciasDeEscalas, noAlcance } from './alcance-de-escalas.ts';
import { avaliarFaixa, porAntiguidade, type Avaliado } from './elegibilidade.ts';
import { chaveDaFaixa, guarnicoesPorFaixa } from './leitura.ts';
import { ancoraQueVale } from './ancora-do-ciclo.ts';
import { tamanhoDoCiclo } from './ciclo-do-pronto.ts';
import { PODE_SER_ESCALADO, SO_QBMG_OU_SEM_QUADRO } from './quadros-da-escala.ts';

export { tamanhoDoCiclo };
export const MSG_CICLO_MUDOU = 'O ciclo do Pronto mudou de tamanho neste mês: escolha a equipe do dia 1.';

/** `escalaId` nulo: o expediente do Adm, que não entra em nenhuma escala (6.40). */
export type AlocacaoPlanejada = { militarId: string; data: string; servicoId: string; turnoId: string; guarnicaoId: string | null; funcaoId: string | null; escalaId?: null };

export const SEM_EXPEDIENTE = 'Sem o serviço Expediente na unidade: o expediente não foi gerado.';

/** O que o escalante pediu não cabe nesta seção (a rota devolve 400). */
export class PreEscalaInvalida extends Error {}

type EquipeDoCiclo = { id: string; nome: string; ordem: number };
type CicloDoMes = { tamanho: number; equipes: EquipeDoCiclo[]; foraDoCiclo: EquipeDoCiclo[]; /** quantas equipes do Pronto a unidade tem ativas (no ciclo ou fora dele), sem as desligadas */ ativas: number };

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
const cicloDaEquipe = (e: EquipeDoCiclo) => rotuloDoCiclo(e.ordem);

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
    await c.query<{ militar_id: string; dia: string; nome: string; letra: string }>(
      `select a.militar_id, to_char(a.data, 'YYYY-MM-DD') as dia, s.nome, t.letra
         from alocacao a join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id
        where a.unidade_id = $1 and t.letra = 'A' and a.data >= $2::date and a.data < $3::date`,
      [unidadeId, mesParaData(mesAnterior(mes)), mesParaData(mes)],
    )
  ).rows.map((r) => ({ mat: r.militar_id, dia: r.dia, servico: normalizar(r.nome) === normalizar(PRE_ESCALA.SERVICO) ? PRE_ESCALA.SERVICO : r.nome, turno: r.letra }));
  const detectada = detectarEquipeInicial(alocacoes, militares, { mes, tamanho });
  const equipe = detectada.equipe ? equipes.find((e) => cicloDaEquipe(e) === detectada.equipe) : undefined;
  return { equipeId: equipe?.id ?? null, motivo: equipe ? '' : detectada.motivo || 'A equipe do dia 1 não está no ciclo deste mês: escolha a equipe do dia 1.' };
}

/**
 * A equipe do dia 1 que o Pronto já gravado neste mês implica: cada Pronto A de um militar de uma equipe do ciclo num dia vota na
 * equipe que estaria no dia 1; empate não decide. Vale antes da detecção pelo mês anterior (gerar de novo não pode mudar de equipe).
 */
async function equipeJaNoMes(c: Consulta, unidadeId: string, mes: string, equipes: EquipeDoCiclo[], tamanho: number): Promise<EquipeDoCiclo | null> {
  const { rows } = await c.query<{ dia: number; equipe_id: string; nome: string }>(
    `select extract(day from a.data)::int as dia, l.equipe_id, s.nome
       from alocacao a join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id
       join rastreio l on l.militar_id = a.militar_id and l.unidade_id = $1 and l.jornada = 'pronto' and l.desde <= a.data and (l.ate is null or l.ate >= a.data)
      where a.unidade_id = $1 and t.letra = 'A' and a.data >= $2::date and a.data < $3::date`,
    [unidadeId, mesParaData(mes), mesParaData(mesVizinho(mes, 1))],
  );
  const votos = new Map<string, number>();
  for (const r of rows) {
    if (normalizar(r.nome) !== normalizar(PRE_ESCALA.SERVICO)) continue;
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

/**
 * Os militares do Pronto lotados na seção em algum dia do mês (mesmo filtro de situação e de quadro da pré-escala) que, nesse período, não têm equipe do ciclo:
 * a pré-escala só põe no turno quem tem. "Posto NOME", do posto mais alto ao mais baixo e depois pelo nome.
 */
async function militaresDoProntoSemEquipe(c: Consulta, unidadeId: string, equipes: EquipeDoCiclo[], inicioDoMes: string, inicioDoSeguinte: string): Promise<string[]> {
  const { rows } = await c.query<{ sigla: string; nome_guerra: string }>(
    `select p.sigla, m.nome_guerra
       from militar m join posto_grad p on p.id = m.posto_grad_id
      where exists (
        select 1 from rastreio l
         where l.militar_id = m.id and l.unidade_id = $1 and l.jornada = 'pronto' and ${PODE_SER_ESCALADO} and ${SO_QBMG_OU_SEM_QUADRO}
           and (l.equipe_id is null or not (l.equipe_id = any($4::uuid[]))) and l.desde < $3::date and (l.ate is null or l.ate >= $2::date))
      order by p.ordem, m.nome_guerra`,
    [unidadeId, inicioDoMes, inicioDoSeguinte, equipes.map((e) => e.id)],
  );
  return rows.map((r) => `${r.sigla} ${r.nome_guerra}`);
}

/**
 * A prévia da pré-escala do Pronto e as alocações que a gravação criaria. Nunca mexe no que já está escalado: a vaga ocupada
 * (inclusive por acúmulo) sai da lista, quem já está no horário não é candidato e quem o escalante removeu não volta ao dia e turno de onde saiu.
 * `equipeDia1Id` nulo vale a equipe que já está no Pronto do mês e, sem ela, a detectada pelo mês anterior; sem nenhuma, a prévia vem
 * vazia e pede a escolha. Outra equipe que a do Pronto já gravado no mês dá `conflito` (a gravação recusa: seriam duas equipes por dia).
 */
export async function planejarPreEscala(
  c: Consulta,
  escalaId: string,
  mes: string,
  equipeDia1Id: string | null,
  /** 6.98.4: a unidade do mês: as equipes, o ciclo, os militares e os candidatos são os dela */
  unidadeId: string,
): Promise<{ previa: PreviaDaPreEscala; novas: AlocacaoPlanejada[]; conflito: string | null }> {
  const { equipes, foraDoCiclo, ativas, tamanho } = await equipesDoCiclo(c, unidadeId, mes);
  if (equipeDia1Id && !equipes.some((e) => e.id === equipeDia1Id)) throw new PreEscalaInvalida('Esta equipe não é do ciclo desta seção.');
  const detectada = await equipeDoDia1(c, unidadeId, mes);
  const noMes = await equipeJaNoMes(c, unidadeId, mes, equipes, tamanho);
  const usada = equipes.find((e) => e.id === (equipeDia1Id ?? noMes?.id ?? detectada.equipeId));
  const previa: PreviaDaPreEscala = {
    mes,
    equipes: equipes.map((e) => ({ id: e.id, nome: e.nome })),
    equipeDetectada: detectada,
    equipeNoMes: noMes ? { id: noMes.id, nome: noMes.nome } : null,
    equipeUsada: usada ? { id: usada.id, nome: usada.nome } : null,
    entramNoTurno: 0,
    entramNoExpediente: 0,
    removidosQueNaoVoltam: 0,
    adjuntos: 0,
    funcaoDoAdjunto: null,
    avisos: [],
  };
  // o ciclo e as equipes desencontrados só avisam: o escalante não é bloqueado
  if (ativas !== tamanho) previa.avisos.push(`O ciclo do Pronto tem ${tamanho} equipes, mas a unidade tem ${ativas} equipes do Pronto ativas.`);
  // o ciclo e as equipes têm o mesmo número, mas uma posição ficou sem equipe (a desligada): os dias dela ficam sem Pronto
  if (ativas === tamanho) {
    for (let p = 1; p <= tamanho; p++) if (!equipes.some((e) => e.ordem === p)) previa.avisos.push(`Ninguém na posição ${p} do ciclo: os dias dela ficam sem Pronto.`);
  }
  for (const e of foraDoCiclo) previa.avisos.push(`A equipe ${e.nome} está na posição ${e.ordem}, fora do ciclo de ${tamanho}: a pré-escala não a escala.`);
  if (!usada) {
    previa.avisos.push('Escolha a equipe do dia 1.');
    return { previa, novas: [], conflito: null };
  }
  if (noMes && noMes.id !== usada.id) {
    const conflito = `O Pronto deste mês já começa com a equipe ${noMes.nome} no dia 1. Gerar com outra equipe poria duas equipes no mesmo dia.`;
    previa.avisos.push(conflito);
    return { previa, novas: [], conflito };
  }

  // o Pronto da escala: o serviço ordinário com esse nome e os turnos A e B dele
  const turnosDoPronto = (
    await c.query<{ servico_id: string; nome: string; turno_id: string; letra: string; inicio: string; fim: string }>(
      `select s.id as servico_id, s.nome, t.id as turno_id, t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim
         from servicos_da_escala($1, $3, $4::date) es join servico s on s.id = es.servico_id join turno t on t.servico_id = s.id
        where s.tipo = 'ordinario' and t.letra = any($2) order by t.letra`,
      [escalaId, PRE_ESCALA.TURNOS, unidadeId, mesParaData(mes)],
    )
  ).rows.filter((t) => normalizar(t.nome) === normalizar(PRE_ESCALA.SERVICO));
  if (!turnosDoPronto.length) {
    previa.avisos.push('Esta escala não tem o serviço Pronto: não há o que gerar.');
    return { previa, novas: [], conflito: null };
  }

  const inicioDoMes = mesParaData(mes);
  const inicioDoSeguinte = mesParaData(mesVizinho(mes, 1));
  const membros = (
    await c.query<{ equipe_id: string; n: number }>(
      `select l.equipe_id, count(distinct l.militar_id)::int as n from rastreio l join militar m on m.id = l.militar_id
        where l.unidade_id = $1 and l.jornada = 'pronto' and ${PODE_SER_ESCALADO} and ${SO_QBMG_OU_SEM_QUADRO} and l.desde < $3::date and (l.ate is null or l.ate >= $2::date) group by l.equipe_id`,
      [unidadeId, inicioDoMes, inicioDoSeguinte],
    )
  ).rows;
  for (const e of equipes) {
    if (!membros.some((m) => m.equipe_id === e.id)) previa.avisos.push(`A equipe ${e.nome} não tem militares do Pronto na seção; nenhum serviço foi gerado para os dias dela.`);
  }
  const semEquipe = await militaresDoProntoSemEquipe(c, unidadeId, equipes, inicioDoMes, inicioDoSeguinte);
  if (semEquipe.length) previa.avisos.push(semEquipe.length === 1 ? `1 militar do Pronto está sem equipe e não entra na pré-escala: ${semEquipe[0]}.` : `${semEquipe.length} militares do Pronto estão sem equipe e não entram na pré-escala: ${semEquipe.join(', ')}.`);

  const removidos = new Set(
    (
      await c.query<{ militar_id: string; data: string; turno_id: string }>(
        // a remoção vale para militar, dia, serviço e turno, em qualquer escala que tenha o mesmo Pronto (adendo de 17/11)
        `select militar_id, to_char(data, 'YYYY-MM-DD') as data, turno_id from remocao where servico_id = any($1) and data >= $2::date and data < $3::date`,
        [[...new Set(turnosDoPronto.map((t) => t.servico_id))], inicioDoMes, inicioDoSeguinte],
      )
    ).rows.map((r) => `${r.militar_id}|${r.data}|${r.turno_id}`),
  );

  // 6.163 (RN-139): a vaga do adjunto de dia em cada turno do Pronto, lida uma vez para o mês
  const adjunto = await vagasDoAdjunto(c, escalaId, mes, unidadeId, turnosDoPronto);
  previa.funcaoDoAdjunto = adjunto?.funcao ?? null;
  if (!adjunto) previa.avisos.push(SEM_FUNCAO_DO_ADJUNTO);
  const adjuntoDoDia = new Map<string, Avaliado>();

  const novas: AlocacaoPlanejada[] = [];
  const cicloDoDia1 = cicloDaEquipe(usada);
  for (const [i, data] of diasDoMes(mes).entries()) {
    const daEquipe = equipes.find((e) => cicloDaEquipe(e) === equipeDoDia(cicloDoDia1, i, tamanho));
    if (!daEquipe) continue;
    for (const t of turnosDoPronto) {
      // só a própria unidade: o Pronto segue as equipes dela, e o efetivo do alcance entra pela mão do escalante (6.95)
      const { avaliados } = await avaliarFaixa(c, { escalaId, unidadeId, data, inicio: t.inicio, fim: t.fim, guarnicaoId: null, funcaoId: null }, undefined, { soDaUnidade: true });
      const candidatos: Avaliado[] = [];
      for (const a of avaliados) {
        // o externo (de outra unidade, trazido pelo gestor) é lançado só à mão: a pré-escala do Pronto nunca o põe
        if (a.externo || a.candidato.jornada !== 'pronto' || a.candidato.equipe !== daEquipe.nome || a.militarMotivo !== null) continue;
        if (a.porTurno.find((p) => p.turno.turnoId === t.turno_id)?.motivo !== null) continue;
        if (removidos.has(`${a.candidato.militarId}|${data}|${t.turno_id}`)) {
          previa.removidosQueNaoVoltam++;
          continue;
        }
        candidatos.push(a);
      }
      candidatos.sort(porAntiguidade);
      // o mais antigo que cabe na vaga do adjunto (a CNH, quando ela exige) a recebe, se ela está livre no dia e turno (a pré-escala nunca mexe no que já está escalado: decisão B)
      const vaga = adjunto?.porTurno.get(t.turno_id);
      const doAdjunto = vaga && !adjunto!.ocupadas.has(`${data}|${chaveDaFaixa(t.inicio, t.fim)}`) ? candidatos.find((a) => !vaga.cnhExigida || a.cnh.includes(vaga.cnhExigida)) : undefined;
      if (doAdjunto && !adjuntoDoDia.has(data)) adjuntoDoDia.set(data, doAdjunto);
      // os outros, a pré-escala só põe no turno: sem guarnição e sem função (o escalante move cada um para uma vaga, à mão)
      for (const a of candidatos) {
        const ehOAdjunto = a === doAdjunto;
        novas.push({ militarId: a.candidato.militarId, data, servicoId: t.servico_id, turnoId: t.turno_id, guarnicaoId: ehOAdjunto ? vaga!.guarnicaoId : null, funcaoId: ehOAdjunto ? adjunto!.funcaoId : null });
      }
    }
  }
  previa.entramNoTurno = novas.length;
  previa.adjuntos = adjuntoDoDia.size;
  if (adjunto) previa.avisos.push(...(await maisAntigosJaEscalados(c, unidadeId, mes, adjunto.funcao, adjuntoDoDia)));
  const expediente = await planejarExpediente(c, unidadeId, mes, previa);
  previa.entramNoExpediente = expediente.length;
  return { previa, novas: [...novas, ...expediente], conflito: null };
}

type VagasDoAdjunto = {
  funcaoId: string;
  funcao: string;
  /** a vaga em cada turno do Pronto (pelo id do turno): a primeira guarnição da faixa, na ordem da Escala do mês, que tem a função na composição */
  porTurno: Map<string, { guarnicaoId: string; cnhExigida: string | null }>;
  /** "data|início|fim" das faixas do mês em que a função já tem ocupante na unidade (titular ou por acúmulo) */
  ocupadas: Set<string>;
};

/**
 * A vaga do adjunto de dia no mês (6.163, RN-139): a função cadastrada nas Instruções (da unidade ou herdada da de cima), a guarnição de cada turno do Pronto que a tem e as faixas em que ela já
 * está ocupada. Nulo quando a função não está cadastrada: ninguém é posto nela.
 */
async function vagasDoAdjunto(c: Consulta, escalaId: string, mes: string, unidadeId: string, turnos: { turno_id: string; inicio: string; fim: string }[]): Promise<VagasDoAdjunto | null> {
  const funcaoId = (await configDoAdjunto(c, unidadeId)).funcaoAdjuntoId;
  if (!funcaoId) return null;
  const funcao = (await c.query<{ nome: string }>('select nome from funcao where id = $1', [funcaoId])).rows[0]?.nome ?? '';
  const porFaixa = await guarnicoesPorFaixa(c, escalaId, mes, unidadeId);
  const porTurno = new Map<string, { guarnicaoId: string; cnhExigida: string | null }>();
  for (const t of turnos) {
    for (const g of porFaixa.get(chaveDaFaixa(t.inicio, t.fim)) ?? []) {
      const f = g.composicao.find((x) => x.funcaoId === funcaoId);
      if (f) {
        porTurno.set(t.turno_id, { guarnicaoId: g.guarnicaoId, cnhExigida: f.cnhExigida });
        break;
      }
    }
  }
  const ocupadas = new Set(
    (
      await c.query<{ chave: string }>(
        `select to_char(a.data, 'YYYY-MM-DD') || '|' || to_char(t.inicio, 'HH24:MI') || '|' || to_char(t.fim, 'HH24:MI') as chave
           from alocacao a join turno t on t.id = a.turno_id
          where a.unidade_id = $1 and a.data >= $2::date and a.data < $3::date
            and (a.funcao_id = $4 or exists (select 1 from alocacao_acumulo x where x.alocacao_id = a.id and x.funcao_id = $4))`,
        [unidadeId, mesParaData(mes), mesParaData(mesVizinho(mes, 1)), funcaoId],
      )
    ).rows.map((r) => r.chave),
  );
  return { funcaoId, funcao, porTurno, ocupadas };
}

/**
 * O aviso da prévia (6.163, decisão B): no dia em que a pré-escala põe o adjunto, quem já estava escalado (em qualquer serviço menos o expediente) e é mais antigo que ele não é movido, e a
 * prévia diz quem. Os oficiais (QOC e QOA) e o afastado no dia não contam. A ordem é a da pré-escala (`compararAntiguidade`).
 */
async function maisAntigosJaEscalados(c: Consulta, unidadeId: string, mes: string, funcao: string, adjuntoDoDia: Map<string, Avaliado>): Promise<string[]> {
  if (!adjuntoDoDia.size) return [];
  const { rows } = await c.query<{ data: string; militar_id: string; matricula: string; nome_guerra: string; posto: string; posto_ordem: number; antiguidade: number | null }>(
    `select distinct to_char(a.data, 'YYYY-MM-DD') as data, m.id as militar_id, m.matricula, m.nome_guerra, p.sigla as posto, p.ordem as posto_ordem, m.antiguidade
       from alocacao a join servico s on s.id = a.servico_id join militar m on m.id = a.militar_id join posto_grad p on p.id = m.posto_grad_id
      where a.unidade_id = $1 and a.data = any($2::date[]) and lower(btrim(s.nome)) <> 'expediente'
        and not exists (select 1 from afastamento f where f.militar_id = a.militar_id and f.inicio <= a.data and f.fim >= a.data)
        and not exists (select 1 from rastreio r join quadro q on q.id = r.quadro_id where r.militar_id = a.militar_id and q.oficial and r.desde <= a.data and (r.ate is null or r.ate >= a.data))
      order by data`,
    [unidadeId, [...adjuntoDoDia.keys()]],
  );
  const avisos: string[] = [];
  for (const r of rows) {
    const adj = adjuntoDoDia.get(r.data)!;
    if (r.militar_id === adj.candidato.militarId) continue;
    const dele = { mat: r.matricula, m: { mat: r.matricula, posto: r.posto, postoOrdem: r.posto_ordem, antig: r.antiguidade } as Militar };
    const doAdjunto = { mat: adj.candidato.matricula, m: { mat: adj.candidato.matricula, posto: adj.candidato.posto, postoOrdem: adj.postoOrdem, antig: adj.antig } as Militar };
    if (compararAntiguidade(dele, doAdjunto) < 0) avisos.push(avisoMaisAntigoQueOAdjunto(`${r.posto} ${r.nome_guerra}, já escalado,`, funcao, `${adj.candidato.posto} ${adj.candidato.nomeGuerra}`));
  }
  return avisos;
}

/**
 * O expediente do Adm (6.40): uma alocação do serviço Expediente, sem escala, em cada dia útil, para cada militar lotado na unidade com jornada Adm no período que vale no dia
 * (mesmo filtro de situação e de quadro do Pronto). Não vai no fim de semana, no feriado da unidade (nem no de uma unidade de cima), no dia de afastamento, no dia em que ele já
 * tem expediente nem no dia em que já tem, no horário do expediente, um serviço que tira do expediente (o Saldo). O expediente que o escalante removeu não volta.
 * 6.95 (decisão do usuário de 3/12): além dos daqui, os Adm do alcance da competência Escalas cuja unidade de lotação não tem pré-escala própria, nos dias em que a competência vale.
 */
async function planejarExpediente(c: Consulta, unidadeId: string, mes: string, previa: PreviaDaPreEscala): Promise<AlocacaoPlanejada[]> {
  const exp = (
    await c.query<{ servico_id: string; turno_id: string; inicio: string; fim: string }>(
      `select s.id as servico_id, t.id as turno_id, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim
         from servico s join turno t on t.servico_id = s.id where s.id = any($1::uuid[]) and lower(btrim(s.nome)) = 'expediente' and t.letra = 'A'`,
      // 6.98.5: o Expediente é procurado pelo nome entre os serviços que a unidade enxerga (o próprio encobre o de cima)
      [await idsParaLeitura(c, 'servico', unidadeId, mes)],
    )
  ).rows[0];
  if (!exp) {
    previa.semExpediente = SEM_EXPEDIENTE;
    previa.avisos.push(SEM_EXPEDIENTE);
    return [];
  }
  const horario = intervaloDoTurno(exp.inicio, exp.fim);
  const inicioDoMes = mesParaData(mes);
  const inicioDoSeguinte = mesParaData(mesVizinho(mes, 1));
  const daqui = (
    await c.query<{ militar_id: string; desde: string; ate: string | null }>(
      `select l.militar_id, to_char(l.desde, 'YYYY-MM-DD') as desde, to_char(l.ate, 'YYYY-MM-DD') as ate
         from rastreio l join militar m on m.id = l.militar_id
        where l.unidade_id = $1 and l.jornada = 'adm' and ${PODE_SER_ESCALADO} and ${SO_QBMG_OU_SEM_QUADRO} and l.desde < $3::date and (l.ate is null or l.ate >= $2::date)`,
      [unidadeId, inicioDoMes, inicioDoSeguinte],
    )
  ).rows;
  const dias = diasDoMes(mes);
  const competencias = await competenciasDeEscalas(c, unidadeId, dias[0]!, dias.at(-1)!);
  const doAlcance = competencias.length
    ? (
        await c.query<{ militar_id: string; desde: string; ate: string | null; cobertas: number[] }>(
          `select l.militar_id, to_char(l.desde, 'YYYY-MM-DD') as desde, to_char(l.ate, 'YYYY-MM-DD') as ate, ${alcancesQueCobrem('l.unidade_id', 4, 5)} as cobertas
             from rastreio l join militar m on m.id = l.militar_id
            where l.unidade_id <> $1 and ${noAlcance('l.unidade_id', 4, 5)} and l.jornada = 'adm' and ${PODE_SER_ESCALADO} and ${SO_QBMG_OU_SEM_QUADRO}
              and l.desde < $3::date and (l.ate is null or l.ate >= $2::date)
              and not exists (select 1 from escala e where e.unidade_id = l.unidade_id and e.ativa and e.distribuicao = 'pre_escala')`,
          [unidadeId, inicioDoMes, inicioDoSeguinte, competencias.map((k) => k.unidadeId), competencias.map((k) => k.incluiAbaixo)],
        )
      ).rows
    : [];
  const periodos: { militar_id: string; desde: string; ate: string | null; cobertas?: number[] }[] = [...daqui, ...doAlcance];
  if (!periodos.length) return [];
  const cobreODia = (p: { desde: string; ate: string | null }, data: string) => p.desde <= data && (p.ate === null || p.ate >= data);
  const vale = (p: (typeof periodos)[number], data: string) => cobreODia(p, data) && (!p.cobertas || p.cobertas.some((i) => cobreODia(competencias[i]!, data)));
  const ids = [...new Set(periodos.map((p) => p.militar_id))];
  const afastamentos = (
    await c.query<{ militar_id: string; inicio: string; fim: string }>(
      "select militar_id, to_char(inicio, 'YYYY-MM-DD') as inicio, to_char(fim, 'YYYY-MM-DD') as fim from afastamento where militar_id = any($1::uuid[]) and inicio < $3::date and fim >= $2::date",
      [ids, inicioDoMes, inicioDoSeguinte],
    )
  ).rows;
  // o que já está lançado (em qualquer escala e unidade) do dia anterior ao seguinte: o expediente que já existe e os serviços que tiram do expediente
  const lancados = (
    await c.query<{ militar_id: string; data: string; expediente: boolean; tira: boolean; inicio: string; fim: string }>(
      `select a.militar_id, to_char(a.data, 'YYYY-MM-DD') as data, lower(btrim(s.nome)) = 'expediente' as expediente, s.tira_do_expediente as tira,
              to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim
         from alocacao a join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id
        where a.militar_id = any($1::uuid[]) and a.data >= $2::date - 1 and a.data <= $3::date and (lower(btrim(s.nome)) = 'expediente' or s.tira_do_expediente)`,
      [ids, inicioDoMes, inicioDoSeguinte],
    )
  ).rows;
  const removidos = new Set(
    (
      await c.query<{ militar_id: string; data: string }>(
        "select militar_id, to_char(data, 'YYYY-MM-DD') as data from remocao where servico_id = $1 and data >= $2::date and data < $3::date",
        [exp.servico_id, inicioDoMes, inicioDoSeguinte],
      )
    ).rows.map((r) => `${r.militar_id}|${r.data}`),
  );
  const feriados = new Set((await feriadosDoAno(c, unidadeId, Number(mes.slice(0, 4)))).map((f) => f.data));
  const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86400000);

  const novas: AlocacaoPlanejada[] = [];
  for (const data of dias) {
    if (diaDaSemana(data) < 1 || diaDaSemana(data) > 5 || feriados.has(data)) continue;
    for (const id of ids) {
      if (!periodos.some((p) => p.militar_id === id && vale(p, data))) continue;
      if (afastamentos.some((a) => a.militar_id === id && a.inicio <= data && a.fim >= data)) continue;
      const dele = lancados.filter((l) => l.militar_id === id);
      if (dele.some((l) => l.expediente && l.data === data)) continue;
      // um serviço que tira do expediente, no horário dele: o turno do dia anterior que passa da meia-noite também conta
      const cobre = dele.some((l) => {
        if (!l.tira) return false;
        const i = intervaloDoTurno(l.inicio, l.fim);
        const d = diasEntre(data, l.data) * 1440;
        return i.inicio + d < horario.fim && horario.inicio < i.fim + d;
      });
      if (cobre) continue;
      if (removidos.has(`${id}|${data}`)) {
        previa.removidosQueNaoVoltam++;
        continue;
      }
      novas.push({ militarId: id, data, servicoId: exp.servico_id, turnoId: exp.turno_id, guarnicaoId: null, funcaoId: null, escalaId: null });
    }
  }
  return novas;
}
