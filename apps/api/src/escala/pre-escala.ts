// Pré-escala (entrega 3.1; 6.40): a equipe do dia 1, a prévia do que entra e as alocações que a gravação criaria. Só os turnos do Pronto (sem guarnição) e o expediente do Adm.
// O banco é traduzido para o que o motor recebe (matrícula = id do militar, equipe = nome do ciclo ALFA…DELTA pela ordem do ciclo).
import { idsParaLeitura } from '../cadastros/heranca.ts';
import { avisoMaisAntigoQueOAdjunto, mesParaData, nenhumaGuarnicaoComAFuncao, SEM_FUNCAO_DO_ADJUNTO, vagaDoAdjuntoVazia, type PadraoDoMilitar, type PreviaDaPreEscala, type VagaDoPadrao } from 'contratos';
import { cnhParaEscala, compararAntiguidade, rotuloDoCiclo, detectarEquipeInicial, diaDaSemana, diasDoMes, equipeDoDia, equipeNoDia, intervaloDoTurno, mesAnterior, mesVizinho, normalizar, PRE_ESCALA, type Militar } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { agoraRecife } from '../datas.ts';
import { feriadosDoAno } from '../cadastros/feriados.ts';
import { metaDoDia } from '../efetivo/meta.ts';
import { configDoAdjunto } from '../instrucoes/cronograma.ts';
import { alcancesQueCobrem, competenciasDeEscalas, noAlcance } from './alcance-de-escalas.ts';
import { cabeMaisUm } from './alocacoes.ts';
import { avaliarFaixa, JA_ESCALADO, porAntiguidade, type Avaliado } from './elegibilidade.ts';
import { padroesDoMesComContexto, type ContextoDosPadroes } from './funcoes-padrao.ts';
import { jaComecou } from './passado.ts';
import { chaveDaFaixa, guarnicoesPorFaixa } from './leitura.ts';
import { ancoraQueVale } from './ancora-do-ciclo.ts';
import { tamanhoDoCiclo } from './ciclo-do-pronto.ts';
import { PODE_SER_ESCALADO, SO_QBMG_OU_SEM_QUADRO } from './quadros-da-escala.ts';

export { tamanhoDoCiclo };
export const MSG_CICLO_MUDOU = 'O ciclo do Pronto mudou de tamanho neste mês: escolha a equipe do dia 1.';

/** `escalaId` nulo: o expediente do Adm, que não entra em nenhuma escala (6.40). */
export type AlocacaoPlanejada = { militarId: string; data: string; servicoId: string; turnoId: string; guarnicaoId: string | null; funcaoId: string | null; escalaId?: null };
/** A alocação que a pré-escala já tinha posto no turno, sem guarnição, e que recebe a vaga do adjunto de dia (6.163): a gravação só preenche a guarnição e a função. */
export type AtualizacaoDoAdjunto = { alocacaoId: string; data: string; turnoId: string; guarnicaoId: string; funcaoId: string };
/** 6.192: um acúmulo a gravar na alocação do militar no dia e turno, que está na vaga principal (`principal`) do padrão dele. */
export type AcumuloPlanejado = { militarId: string; data: string; turnoId: string; guarnicaoId: string; funcaoId: string; principal: { guarnicaoId: string; funcaoId: string } };
/**
 * 6.193: a alocação que a pré-escala tinha posto e tira (o titular afastado, quando a reserva assume). `militarId`, `g` e `f` são o que o plano viu (a gravação só apaga se ainda for assim), e `reserva` é
 * quem tem de estar na vaga dele ao fim da gravação (senão, tudo é desfeito).
 */
export type SaidaPlanejada = { alocacaoId: string; data: string; turnoId: string; militarId: string; g: string | null; f: string | null; reserva: VagaDoPadrao & { militarId: string } };
/** 6.193: a alocação da reserva, que sai da própria vaga (`de`) para a do titular (`para`); os acúmulos que o plano viu (`acumulos`, "guarnição|função") saem junto. */
export type MovidaPlanejada = { alocacaoId: string; data: string; turnoId: string; de: VagaDoPadrao; para: VagaDoPadrao; acumulos: string[] };
/**
 * O serviço que a reserva nunca mexe: o de uma permuta vigente e o que está no mural (com oferta aberta, ou respondendo a uma). Apagar levaria a oferta e as respostas junto. `a` é a alocação da consulta.
 */
export const EM_PERMUTA_OU_NO_MURAL = `(exists (select 1 from permuta_item i where i.alocacao_id = a.id and i.vigente)
  or exists (select 1 from oferta_de_permuta o where o.alocacao_id = a.id and o.situacao = 'aberta')
  or exists (select 1 from resposta_a_oferta r join oferta_de_permuta o on o.id = r.oferta_id where r.alocacao_id = a.id and o.situacao = 'aberta'))`;
/** O que um militar já tem num dia e turno desta escala. */
type Posta = { id: string; militarId: string; g: string | null; f: string | null; origem: string; naPermuta: boolean; acumulos: string[] };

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
  /** 6.193: a hora de Recife: o turno que já começou não é mexido pela reserva */
  agora = agoraRecife(),
): Promise<{ previa: PreviaDaPreEscala; novas: AlocacaoPlanejada[]; atualizar: AtualizacaoDoAdjunto[]; acumulos: AcumuloPlanejado[]; saem: SaidaPlanejada[]; movem: MovidaPlanejada[]; conflito: string | null }> {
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
    naFuncaoPadrao: 0,
    acumulos: 0,
    semFuncao: { total: 0, semPadrao: 0 },
    naoCouberam: [],
    adjuntoTrocado: [],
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
    return { previa, novas: [], atualizar: [], acumulos: [], saem: [], movem: [], conflito: null };
  }
  if (noMes && noMes.id !== usada.id) {
    const conflito = `O Pronto deste mês já começa com a equipe ${noMes.nome} no dia 1. Gerar com outra equipe poria duas equipes no mesmo dia.`;
    previa.avisos.push(conflito);
    return { previa, novas: [], atualizar: [], acumulos: [], saem: [], movem: [], conflito };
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
    return { previa, novas: [], atualizar: [], acumulos: [], saem: [], movem: [], conflito: null };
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
  else if (!adjunto.porTurno.size) previa.avisos.push(nenhumaGuarnicaoComAFuncao(adjunto.funcao));
  /** por dia, o adjunto que a pré-escala põe em cada turno (na ordem dos turnos) */
  const adjuntosDoDia = new Map<string, CandidatoAoAdjunto[]>();
  /** por dia, quem concorreu à vaga (posto agora ou já posto pela pré-escala): não é "o já escalado mais antigo" */
  const concorreram = new Map<string, Set<string>>();
  const diasComAVagaVazia = new Set<string>();
  const atualizar: AtualizacaoDoAdjunto[] = [];

  const novas: AlocacaoPlanejada[] = [];
  const acumulos: AcumuloPlanejado[] = [];
  const saem: SaidaPlanejada[] = [];
  const movem: MovidaPlanejada[] = [];
  const cicloDoDia1 = cicloDaEquipe(usada);
  // 6.182 (RN-144): com padrões gravados ou copiados do mês anterior, cada um entra na guarnição e na função padrão; sem padrões no mês nem no anterior, tudo como antes (decisão J)
  const padroes = await prepararPadroes(c, escalaId, unidadeId, mes, turnosDoPronto, agora);
  for (const [i, data] of diasDoMes(mes).entries()) {
    const daEquipe = equipes.find((e) => cicloDaEquipe(e) === equipeDoDia(cicloDoDia1, i, tamanho));
    for (const t of turnosDoPronto) {
      const candidatos: Avaliado[] = [];
      /** quem da equipe do dia não entra neste turno, e por quê (só para o adjunto padrão indisponível) */
      const foraDoTurno = new Map<string, string>();
      if (daEquipe) {
        // só a própria unidade: o Pronto segue as equipes dela, e o efetivo do alcance entra pela mão do escalante (6.95)
        const { avaliados } = await avaliarFaixa(c, { escalaId, unidadeId, data, inicio: t.inicio, fim: t.fim, guarnicaoId: null, funcaoId: null }, undefined, { soDaUnidade: true });
        for (const a of avaliados) {
          // o externo (de outra unidade, trazido pelo gestor) é lançado só à mão: a pré-escala do Pronto nunca o põe
          if (a.externo || a.candidato.jornada !== 'pronto' || a.candidato.equipe !== daEquipe.nome) continue;
          if (a.militarMotivo !== null) {
            foraDoTurno.set(a.candidato.militarId, a.militarMotivo);
            continue;
          }
          const doTurno = a.porTurno.find((p) => p.turno.turnoId === t.turno_id)?.motivo ?? null;
          if (doTurno !== null) {
            foraDoTurno.set(a.candidato.militarId, doTurno);
            continue;
          }
          if (removidos.has(`${a.candidato.militarId}|${data}|${t.turno_id}`)) {
            previa.removidosQueNaoVoltam++;
            foraDoTurno.set(a.candidato.militarId, 'Removido');
            continue;
          }
          candidatos.push(a);
        }
        candidatos.sort(porAntiguidade);
      }
      if (padroes) {
        const colocados = await padroes.colocar(data, t, daEquipe?.id ?? null, candidatos.map(doAvaliado), foraDoTurno);
        for (const x of colocados.novas) novas.push({ militarId: x.militarId, data, servicoId: t.servico_id, turnoId: t.turno_id, guarnicaoId: x.guarnicaoId, funcaoId: x.funcaoId });
        atualizar.push(...colocados.atualizar);
        acumulos.push(...colocados.acumulos);
        saem.push(...colocados.saem);
        movem.push(...colocados.movem);
        continue;
      }
      // a vaga do adjunto, coberta pela guarnição e livre no dia e turno: vai ao mais antigo que cabe nela (a CNH, quando ela exige), entre os que a pré-escala põe agora e os que ela
      // mesma já tinha posto no turno, sem guarnição; quem foi lançado à mão nunca é movido (decisão B), e com a vaga ocupada nada muda
      const vaga = adjunto?.porTurno.get(t.turno_id);
      let escolhido: CandidatoAoAdjunto | undefined;
      if (vaga && !adjunto!.ocupadas.has(`${data}|${chaveDaFaixa(t.inicio, t.fim)}`)) {
        const concorrem = [...candidatos.map(doAvaliado), ...(adjunto!.jaPostos.get(`${data}|${t.turno_id}`) ?? [])].sort(porAntiguidadeDoCandidato);
        concorreram.set(data, new Set([...(concorreram.get(data) ?? []), ...concorrem.map((x) => x.militarId)]));
        escolhido = concorrem.find((x) => !vaga.cnhExigida || x.cnh.includes(vaga.cnhExigida));
        if (!escolhido) diasComAVagaVazia.add(data);
        else {
          adjuntosDoDia.set(data, [...(adjuntosDoDia.get(data) ?? []), escolhido]);
          if (escolhido.alocacaoId) atualizar.push({ alocacaoId: escolhido.alocacaoId, data, turnoId: t.turno_id, guarnicaoId: vaga.guarnicaoId, funcaoId: adjunto!.funcaoId });
        }
      }
      // os outros, a pré-escala só põe no turno: sem guarnição e sem função (o escalante move cada um para uma vaga, à mão)
      for (const a of candidatos) {
        const ehOAdjunto = !escolhido?.alocacaoId && escolhido?.militarId === a.candidato.militarId;
        novas.push({ militarId: a.candidato.militarId, data, servicoId: t.servico_id, turnoId: t.turno_id, guarnicaoId: ehOAdjunto ? vaga!.guarnicaoId : null, funcaoId: ehOAdjunto ? adjunto!.funcaoId : null });
      }
    }
  }
  previa.entramNoTurno = novas.length;
  previa.adjuntos = padroes ? padroes.diasComAdjunto() : adjuntosDoDia.size;
  if (padroes) padroes.fechar(previa, adjunto?.funcao ?? null);
  if (adjunto) {
    if (diasComAVagaVazia.size) previa.avisos.push(vagaDoAdjuntoVazia(diasComAVagaVazia.size, adjunto.funcao));
    previa.avisos.push(...(await maisAntigosJaEscalados(c, unidadeId, adjunto, adjuntosDoDia, concorreram)));
  }
  const expediente = await planejarExpediente(c, unidadeId, mes, previa);
  previa.entramNoExpediente = expediente.length;
  previa.acumulos = acumulos.length;
  return { previa, novas: [...novas, ...expediente], atualizar, acumulos, saem, movem, conflito: null };
}

type TurnoDoPronto = { servico_id: string; turno_id: string; letra: string; inicio: string; fim: string };
type MotivoDoPadrao = 'sem_o_turno' | 'inativa_no_dia' | 'vaga_ocupada' | 'cnh';
/** Um aviso da prévia sobre o padrão que não coube: os dias, quem entrou sem função por isso e quantos serviços. */
type AvisoDoPadrao = { motivo: MotivoDoPadrao; acumulo: boolean; frase: (dias: number[], pessoas: string[]) => string; dias: Set<number>; pessoas: Map<string, string>; servicos: number };
/** Quem ocupa uma vaga num dia e faixa: o nome (com o posto) e se foi a pré-escala que o pôs (senão, foi à mão). */
type Ocupante = { nome: string; daPreEscala: boolean };
/** A vaga que já estava ocupada, por turno: um item por quem ocupa e por quem entra sem função (os turnos com os mesmos dias se juntam na prévia). */
/** `ocupantes` nulo: ninguém na vaga, e mesmo assim não cabe (a função que não aceita ninguém, máximo 0). */
type VagaOcupada = { sujeito: string; ocupantes: string | null; pessoa: string; acumulo: boolean; letra: string; dias: Set<number>; servicos: number };

const feminino = (nome: string) => /a$/i.test(nome.trim());
const doDa = (nome: string) => (feminino(nome) ? 'da' : 'do');
const listaE = (itens: string[]) => (itens.length <= 1 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`);
/** Os nomes de uma frase: até 6, e "e mais N" depois. */
const pessoasDaFrase = (nomes: string[]) => (nomes.length > 6 ? `${nomes.slice(0, 5).join(', ')} e mais ${nomes.length - 5}` : listaE(nomes));
/** "Dia 9", "Dias 18 a 22" (só os dias seguidos se juntam), "Dias 3, 5 e 7" e "Dias 3 a 5 e 9". */
export function textoDosDias(dias: number[]): string {
  const ordem = [...new Set(dias)].sort((x, y) => x - y);
  const partes: string[] = [];
  for (let i = 0; i < ordem.length; ) {
    let j = i;
    while (j + 1 < ordem.length && ordem[j + 1] === ordem[j]! + 1) j++;
    // dois seguidos se dizem um a um ("18 e 19"); o intervalo é de três em diante
    if (j > i + 1) partes.push(`${ordem[i]} a ${ordem[j]}`);
    else partes.push(...ordem.slice(i, j + 1).map(String));
    i = j + 1;
  }
  return `${ordem.length === 1 ? 'Dia' : 'Dias'} ${listaE(partes)}`;
}
/** "no dia 6" e "nos dias 6 e 22"; o verbo concorda com quantos entram sem função. */
const noDia = (dias: number[]) => (dias.length === 1 ? `no dia ${dias[0]}` : `nos dias ${listaE(dias.map(String))}`);
const entram = (pessoas: string[]) => (pessoas.length === 1 ? 'entra' : 'entram');
const ficam = (pessoas: string[]) => (pessoas.length === 1 ? 'fica' : 'ficam');
const mesmoPadrao = (a: VagaDoPadrao | undefined | null, b: VagaDoPadrao | null) => !!a && !!b && a.guarnicaoId === b.guarnicaoId && a.funcaoId === b.funcaoId;

/**
 * As funções padrão na pré-escala (6.182, RN-144), lidas uma vez para o mês. Nulo quando o mês não tem padrões gravados nem copiados do mês anterior: a pré-escala faz o que fazia (decisão J, e a regra do
 * adjunto de dia da 6.163 segue valendo). `colocar` decide um dia e turno: o adjunto padrão primeiro (ou o próximo mais antigo da equipe, se ele não está disponível) e os outros do mais antigo ao mais moderno,
 * cada um na vaga padrão se ela cabe (a faixa, a meta do dia, a vaga cheia contando quem acabou de ser posto, e a CNH); o que não cabe entra no turno sem função, e a prévia diz por quê. Quem a pré-escala já
 * tinha posto sem função e agora cabe vira atualização; o que já está numa vaga nunca é movido.
 *
 * 6.192: depois de todas as principais do dia e turno, os acúmulos do padrão, militar por militar do mais antigo ao mais moderno, cada um na ordem gravada, com as mesmas conferências; o que não cabe deixa o
 * militar só na principal, com o aviso. Só acumula quem está na vaga principal do próprio padrão: o que a pré-escala põe agora e o que ela mesma já tinha posto (nunca o lançado ou movido à mão).
 *
 * 6.193: antes das principais dos outros (e depois do adjunto), a reserva do titular afastado no dia entra na vaga dele e sai da própria, sem acumular; o que fica sem ninguém por isso vai nos avisos da prévia.
 */
async function prepararPadroes(c: Consulta, escalaId: string, unidadeId: string, mes: string, turnos: TurnoDoPronto[], agora: { dia: string; minutos: number }) {
  const ctx: ContextoDosPadroes = await padroesDoMesComContexto(c, escalaId, unidadeId, mes);
  if (ctx.origem === 'primeiro') return null;
  const inicio = mesParaData(mes);
  const fim = mesParaData(mesVizinho(mes, 1));
  const padraoDe = new Map<string, PadraoDoMilitar>(ctx.equipes.flatMap((e) => e.militares.flatMap((m) => (m.padrao ? [[m.militarId, m.padrao] as [string, PadraoDoMilitar]] : []))));
  const guarnicoes = new Map(ctx.guarnicoes.map((g) => [g.guarnicaoId, g]));
  const funcaoDe = (p: VagaDoPadrao) => guarnicoes.get(p.guarnicaoId)?.funcoes.find((f) => f.funcaoId === p.funcaoId);
  // quem a pré-escala já ocupou em cada vaga (as alocações e os acúmulos da escala), por dia, faixa, guarnição e função
  const ocupacao = new Map<string, number>();
  const ocupacaoDaFuncao = new Map<string, number>();
  const ocupantes = new Map<string, Ocupante[]>();
  const ocupantesDaFuncao = new Map<string, Ocupante[]>();
  /** "data|faixa|guarnição|função|militar" de quem já está na vaga */
  const naVagaDe = new Set<string>();
  for (const r of (
    await c.query<{ data: string; inicio: string; fim: string; g: string; f: string; nome: string; origem: string; militar_id: string }>(
      `select to_char(a.data, 'YYYY-MM-DD') as data, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, q.g, q.f, p.sigla || ' ' || m.nome_guerra as nome, a.origem, a.militar_id
         from (select a.id, a.guarnicao_id as g, a.funcao_id as f from alocacao a where a.escala_id = $1 and a.unidade_id = $2 and a.data >= $3::date and a.data < $4::date and a.guarnicao_id is not null
               union all
               select a.id, x.guarnicao_id, x.funcao_id from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id where a.escala_id = $1 and a.unidade_id = $2 and a.data >= $3::date and a.data < $4::date) q
         join alocacao a on a.id = q.id join turno t on t.id = a.turno_id join militar m on m.id = a.militar_id join posto_grad p on p.id = m.posto_grad_id
        order by a.data, m.nome_guerra`,
      [escalaId, unidadeId, inicio, fim],
    )
  ).rows) {
    const chave = `${r.data}|${chaveDaFaixa(r.inicio, r.fim)}|${r.g}|${r.f}`;
    ocupacao.set(chave, (ocupacao.get(chave) ?? 0) + 1);
    naVagaDe.add(`${chave}|${r.militar_id}`);
    ocupantes.set(chave, [...(ocupantes.get(chave) ?? []), { nome: r.nome, daPreEscala: r.origem === 'pre_escala' }]);
    // a função do adjunto de dia é uma só por dia e faixa, em qualquer guarnição da unidade (RN-139): quem já a ocupa, à mão ou por acúmulo, fecha a vaga do adjunto
    const daFuncao = `${r.data}|${chaveDaFaixa(r.inicio, r.fim)}|${r.f}`;
    ocupacaoDaFuncao.set(daFuncao, (ocupacaoDaFuncao.get(daFuncao) ?? 0) + 1);
    ocupantesDaFuncao.set(daFuncao, [...(ocupantesDaFuncao.get(daFuncao) ?? []), { nome: r.nome, daPreEscala: r.origem === 'pre_escala' }]);
  }
  // o que a pré-escala já tinha posto sem função (e não está afastado): entra na fila de quem pode ir para a vaga padrão
  const jaPostos = new Map<string, CandidatoAoAdjunto[]>();
  for (const r of (
    await c.query<{ id: string; militar_id: string; data: string; turno_id: string; matricula: string; nome_guerra: string; posto: string; posto_ordem: number; antiguidade: number | null; motorista: boolean; cnh: string[] }>(
      `select a.id, a.militar_id, to_char(a.data, 'YYYY-MM-DD') as data, a.turno_id, m.matricula, m.nome_guerra, p.sigla as posto, p.ordem as posto_ordem, m.antiguidade, m.motorista, m.cnh
         from alocacao a join militar m on m.id = a.militar_id join posto_grad p on p.id = m.posto_grad_id
        where a.escala_id = $1 and a.unidade_id = $2 and a.data >= $3::date and a.data < $4::date and a.turno_id = any($5::uuid[])
          and a.origem = 'pre_escala' and a.guarnicao_id is null and a.funcao_id is null
          and not exists (select 1 from afastamento f where f.militar_id = a.militar_id and f.inicio <= a.data and f.fim >= a.data)`,
      [escalaId, unidadeId, inicio, fim, turnos.map((t) => t.turno_id)],
    )
  ).rows) {
    const k = `${r.data}|${r.turno_id}`;
    jaPostos.set(k, [...(jaPostos.get(k) ?? []), { militarId: r.militar_id, nome: `${r.posto} ${r.nome_guerra}`, mat: r.matricula, posto: r.posto, postoOrdem: r.posto_ordem, antig: r.antiguidade, cnh: cnhParaEscala({ motorista: r.motorista, cnh: r.cnh }), alocacaoId: r.id }]);
  }
  // 6.192: quem a pré-escala já tinha posto na vaga principal do próprio padrão (e não está afastado), por dia e turno: recebe o acúmulo que faltar
  const naPrincipal = new Map<string, CandidatoAoAdjunto[]>();
  // os acúmulos que cada militar já tem no dia e turno (postos antes, pela pré-escala ou à mão) e os que foram tirados à mão: a pré-escala não os põe de novo
  const jaAcumula = new Set<string>();
  for (const r of (
    await c.query<{ militar_id: string; data: string; turno_id: string; matricula: string; nome_guerra: string; posto: string; posto_ordem: number; antiguidade: number | null; motorista: boolean; cnh: string[]; g: string; f: string; acumulos: string[] }>(
      `select a.militar_id, to_char(a.data, 'YYYY-MM-DD') as data, a.turno_id, m.matricula, m.nome_guerra, p.sigla as posto, p.ordem as posto_ordem, m.antiguidade, m.motorista, m.cnh, a.guarnicao_id as g, a.funcao_id as f,
              array(select x.guarnicao_id::text || '|' || x.funcao_id::text from alocacao_acumulo x where x.alocacao_id = a.id
                    union select y.guarnicao_id::text || '|' || y.funcao_id::text from alocacao_acumulo_retirado y where y.alocacao_id = a.id) as acumulos
         from alocacao a join militar m on m.id = a.militar_id join posto_grad p on p.id = m.posto_grad_id
        where a.escala_id = $1 and a.unidade_id = $2 and a.data >= $3::date and a.data < $4::date and a.turno_id = any($5::uuid[])
          and a.origem = 'pre_escala' and a.guarnicao_id is not null
          and not exists (select 1 from afastamento f where f.militar_id = a.militar_id and f.inicio <= a.data and f.fim >= a.data)`,
      [escalaId, unidadeId, inicio, fim, turnos.map((t) => t.turno_id)],
    )
  ).rows) {
    for (const chave of r.acumulos) jaAcumula.add(`${r.data}|${r.turno_id}|${r.militar_id}|${chave}`);
    if (!mesmoPadrao(padraoDe.get(r.militar_id), { guarnicaoId: r.g, funcaoId: r.f })) continue;
    const k = `${r.data}|${r.turno_id}`;
    naPrincipal.set(k, [...(naPrincipal.get(k) ?? []), { militarId: r.militar_id, nome: `${r.posto} ${r.nome_guerra}`, mat: r.matricula, posto: r.posto, postoOrdem: r.posto_ordem, antig: r.antiguidade, cnh: cnhParaEscala({ motorista: r.motorista, cnh: r.cnh }) }]);
  }
  // o nome das guarnições dos padrões que já não cabem na escala (o aviso diz qual é)
  const nomesDeFora = new Map(
    (await c.query<{ id: string; nome: string }>('select id, nome from guarnicao where id = any($1::uuid[])', [[...new Set([...ctx.invalidos.values(), ...[...ctx.acumulosDeFora.values()].flat()].map((p) => p.guarnicaoId))]])).rows.map((g) => [g.id, g.nome]),
  );
  // os afastamentos de quem tem o padrão do adjunto: o texto da prévia diz o tipo
  const donos = ctx.adjunto ? ctx.equipes.flatMap((e) => e.militares.filter((m) => mesmoPadrao(m.padrao, ctx.adjunto))).map((m) => m.militarId) : [];
  // 6.193: e os dos titulares com reserva e das reservas
  const comReserva = ctx.equipes.flatMap((e) => e.militares).flatMap((m) => (m.padrao?.reservaId ? [m.militarId, m.padrao.reservaId] : []));
  const dosAfastamentos = [...new Set([...donos, ...comReserva])];
  const afastamentos = dosAfastamentos.length
    ? (
        await c.query<{ militar_id: string; tipo: string; inicio: string; fim: string }>(
          `select f.militar_id, t.nome as tipo, to_char(f.inicio, 'YYYY-MM-DD') as inicio, to_char(f.fim, 'YYYY-MM-DD') as fim
             from afastamento f join tipo_afastamento t on t.id = f.tipo_afastamento_id where f.militar_id = any($1::uuid[]) and f.inicio < $3::date and f.fim >= $2::date order by f.inicio, f.id`,
          [dosAfastamentos, inicio, fim],
        )
      ).rows
    : [];
  /** "data|turno|militar": o que os titulares com reserva e as reservas já têm nesta escala */
  const postas = new Map<string, Posta>();
  if (comReserva.length) {
    for (const r of (
      await c.query<{ id: string; militar_id: string; data: string; turno_id: string; g: string | null; f: string | null; origem: string; na_permuta: boolean; acumulos: string[] }>(
        `select a.id, a.militar_id, to_char(a.data, 'YYYY-MM-DD') as data, a.turno_id, a.guarnicao_id as g, a.funcao_id as f, a.origem,
                ${EM_PERMUTA_OU_NO_MURAL} as na_permuta,
                array(select x.guarnicao_id::text || '|' || x.funcao_id::text from alocacao_acumulo x where x.alocacao_id = a.id) as acumulos
           from alocacao a
          where a.escala_id = $1 and a.unidade_id = $2 and a.data >= $3::date and a.data < $4::date and a.turno_id = any($5::uuid[]) and a.militar_id = any($6::uuid[])`,
        [escalaId, unidadeId, inicio, fim, turnos.map((t) => t.turno_id), [...new Set(comReserva)]],
      )
    ).rows) postas.set(`${r.data}|${r.turno_id}|${r.militar_id}`, { id: r.id, militarId: r.militar_id, g: r.g, f: r.f, origem: r.origem, naPermuta: r.na_permuta, acumulos: r.acumulos });
  }
  /** Tira das contas deste dia e turno o que a alocação ocupava (a vaga principal e os acúmulos): ela sai ou muda de vaga. */
  const tirarDasContas = (a: Posta, nome: string, data: string, t: TurnoDoPronto) => {
    const faixa = chaveDaFaixa(t.inicio, t.fim);
    for (const [g, f] of [...(a.g ? [[a.g, a.f!]] : []), ...a.acumulos.map((x) => x.split('|'))]) {
      const chave = `${data}|${faixa}|${g}|${f}`;
      const daFuncao = `${data}|${faixa}|${f}`;
      ocupacao.set(chave, Math.max(0, (ocupacao.get(chave) ?? 0) - 1));
      ocupacaoDaFuncao.set(daFuncao, Math.max(0, (ocupacaoDaFuncao.get(daFuncao) ?? 0) - 1));
      naVagaDe.delete(`${chave}|${a.militarId}`);
      ocupantes.set(chave, (ocupantes.get(chave) ?? []).filter((o) => o.nome !== nome));
      ocupantesDaFuncao.set(daFuncao, (ocupantesDaFuncao.get(daFuncao) ?? []).filter((o) => o.nome !== nome));
    }
  };
  const afastadoNo = (militarId: string, data: string) => afastamentos.some((a) => a.militar_id === militarId && a.inicio <= data && a.fim >= data);
  const metas = new Map<string, Set<string> | null>();
  const naMeta = async (data: string) => {
    if (!metas.has(data)) {
      const lista = (await metaDoDia(c, unidadeId, data)).guarnicoes;
      // sem meta nenhuma (nem a padrão, nem a do dia), nenhuma guarnição está inativa: a restrição só vale onde há meta
      metas.set(data, lista.length ? new Set(lista.map((g) => g.guarnicaoId)) : null);
    }
    return metas.get(data)!;
  };

  const avisos = new Map<string, AvisoDoPadrao>();
  // o aviso conta só o que a pré-escala põe agora sem função (`servico`): quem ela já tinha posto antes sem função e continua sem caber não entra de novo, e o motivo dele não vira "0 serviços"
  const avisar = (chave: string, motivo: MotivoDoPadrao, frase: AvisoDoPadrao['frase'], data: string, x: CandidatoAoAdjunto, servico: boolean, acumulo: boolean) => {
    if (!servico) return;
    if (acumulo) chave = `acumulo|${chave}`;
    const a = avisos.get(chave) ?? { motivo, acumulo, frase, dias: new Set<number>(), pessoas: new Map<string, string>(), servicos: 0 };
    a.dias.add(Number(data.slice(8, 10)));
    a.pessoas.set(x.militarId, x.nome);
    a.servicos++;
    avisos.set(chave, a);
  };
  const ocupadas = new Map<string, VagaOcupada>();
  const avisarVagaOcupada = (sujeito: string, quem: Ocupante[], data: string, letra: string, x: CandidatoAoAdjunto, servico: boolean, acumulo: boolean) => {
    if (!servico) return;
    const ocupantesTexto = quem.length ? listaE(quem.map((o) => `o ${o.nome}, posto ${o.daPreEscala ? 'pela pré-escala' : 'à mão'}`)) : null;
    const chave = `${sujeito}|${letra}|${ocupantesTexto}|${x.militarId}|${acumulo}`;
    const a = ocupadas.get(chave) ?? { sujeito, ocupantes: ocupantesTexto, pessoa: x.nome, acumulo, letra, dias: new Set<number>(), servicos: 0 };
    a.dias.add(Number(data.slice(8, 10)));
    a.servicos++;
    ocupadas.set(chave, a);
  };
  const trocas: { data: string; dono: string; equipe: string; motivo: string; substituto: string }[] = [];
  const diasComAdjunto = new Set<string>();
  const diasComAVagaVazia = new Set<string>();
  let naFuncao = 0;
  const semFuncao = { total: 0, semPadrao: 0 };
  // 6.193: os avisos da reserva, pela frase sem os dias; cada dia guarda o fim dela (o que ficou sem ninguém; um turno que ficou vazio vale o dia) e os turnos em que foi dita (6.206)
  const daReserva = new Map<string, Map<number, { fim: string; turnos: Set<string> }>>();
  const avisarReserva = (frase: string, data: string, turno: string, fim = '') => {
    const dias = daReserva.get(frase) ?? new Map<number, { fim: string; turnos: Set<string> }>();
    const dia = Number(data.slice(8, 10));
    const d = dias.get(dia) ?? { fim: '', turnos: new Set<string>() };
    d.fim = fim || d.fim;
    d.turnos.add(turno);
    dias.set(dia, d);
    daReserva.set(frase, dias);
  };
  /** A guarnição da vaga existe neste dia e turno? (tem o turno e não está inativa pela meta) */
  const existeNoTurno = async (p: VagaDoPadrao, data: string, t: TurnoDoPronto) => {
    const g = guarnicoes.get(p.guarnicaoId);
    if (!g || !funcaoDe(p) || !g.turnos.includes(t.letra as 'A' | 'B')) return false;
    const meta = await naMeta(data);
    return !meta || meta.has(p.guarnicaoId);
  };
  const nomeDaVaga = (p: VagaDoPadrao) => `${funcaoDe(p)!.funcao}, ${guarnicoes.get(p.guarnicaoId)!.nome}`;
  const quantosNaVaga = (p: VagaDoPadrao, data: string, t: TurnoDoPronto) => ocupacao.get(`${data}|${chaveDaFaixa(t.inicio, t.fim)}|${p.guarnicaoId}|${p.funcaoId}`) ?? 0;

  /** A vaga (a principal ou um acúmulo) cabe neste dia e turno? Se cabe, é ocupada (para o próximo da fila contar); se não, o motivo já vai para a prévia. */
  const conferir = async (x: CandidatoAoAdjunto, p: VagaDoPadrao, data: string, t: TurnoDoPronto, servico: boolean, acumulo = false): Promise<boolean> => {
    // 6.192: o que não coube é dito como o que o militar perde: a função (entra sem) ou o acúmulo (fica sem)
    const ficaSem = (quem: string[]) => (acumulo ? `${ficam(quem)} sem o acúmulo` : `${entram(quem)} sem função`);
    const g = guarnicoes.get(p.guarnicaoId);
    const f = funcaoDe(p);
    if (!g || !f || !g.turnos.includes(t.letra as 'A' | 'B')) {
      const nome = g?.nome ?? nomesDeFora.get(p.guarnicaoId) ?? 'A guarnição';
      avisar(g ? `turno|${p.guarnicaoId}|${t.letra}` : `fora|${p.guarnicaoId}`, 'sem_o_turno', (_d, quem) => (g ? `${nome} não tem o turno ${t.letra}. ${pessoasDaFrase(quem)} ${ficaSem(quem)} nesse turno.` : `${nome} não está mais no Pronto desta escala. ${pessoasDaFrase(quem)} ${ficaSem(quem)}.`), data, x, servico, acumulo);
      return false;
    }
    const meta = await naMeta(data);
    if (meta && !meta.has(p.guarnicaoId)) {
      avisar(`inativa|${p.guarnicaoId}`, 'inativa_no_dia', (dias, quem) => `${g.nome} está inativ${feminino(g.nome) ? 'a' : 'o'} ${noDia(dias)}. ${pessoasDaFrase(quem)} ${ficaSem(quem)} ${dias.length === 1 ? 'nesse dia' : 'nesses dias'}.`, data, x, servico, acumulo);
      return false;
    }
    const faixa = chaveDaFaixa(t.inicio, t.fim);
    const chave = `${data}|${faixa}|${p.guarnicaoId}|${p.funcaoId}`;
    if (!cabeMaisUm(ocupacao.get(chave) ?? 0, f.maximo)) {
      avisarVagaOcupada(`${f.funcao} ${doDa(g.nome)} ${g.nome}`, ocupantes.get(chave) ?? [], data, t.letra, x, servico, acumulo);
      return false;
    }
    const daFuncao = `${data}|${faixa}|${p.funcaoId}`;
    if (ctx.adjunto && p.funcaoId === ctx.adjunto.funcaoId && (ocupacaoDaFuncao.get(daFuncao) ?? 0) > 0) {
      // o adjunto de dia é um só por dia e faixa, em qualquer guarnição: quem ocupa pode estar em outra
      avisarVagaOcupada(f.funcao, ocupantesDaFuncao.get(daFuncao) ?? [], data, t.letra, x, servico, acumulo);
      return false;
    }
    if (f.cnhExigida && !x.cnh.includes(f.cnhExigida)) {
      const tem = ctx.equipes.flatMap((e) => e.militares).find((m) => m.militarId === x.militarId)?.cnh ?? [];
      avisar(`cnh|${x.militarId}|${p.guarnicaoId}|${p.funcaoId}`, 'cnh', () => `Sem a CNH. ${x.nome} ${acumulo ? 'acumularia como' : 'está como'} ${f.funcao} ${doDa(g.nome)} ${g.nome}, que pede CNH ${f.cnhExigida}, e no cadastro ${tem.length ? `tem ${tem.join(', ')}` : 'não tem CNH'}.`, data, x, servico, acumulo);
      return false;
    }
    const posto: Ocupante = { nome: x.nome, daPreEscala: true };
    ocupacao.set(chave, (ocupacao.get(chave) ?? 0) + 1);
    ocupantes.set(chave, [...(ocupantes.get(chave) ?? []), posto]);
    ocupacaoDaFuncao.set(daFuncao, (ocupacaoDaFuncao.get(daFuncao) ?? 0) + 1);
    ocupantesDaFuncao.set(daFuncao, [...(ocupantesDaFuncao.get(daFuncao) ?? []), posto]);
    return true;
  };

  return {
    async colocar(data: string, t: TurnoDoPronto, equipeId: string | null, candidatos: CandidatoAoAdjunto[], foraDoTurno: Map<string, string>) {
      const novas: { militarId: string; guarnicaoId: string | null; funcaoId: string | null }[] = [];
      const atualizar: AtualizacaoDoAdjunto[] = [];
      /** as vagas "guarnição|função" que existem neste turno, das que a reserva pode deixar vazias */
      const existentes = new Set<string>();
      const equipeHoje = ctx.equipes.find((e) => e.equipeId === equipeId)?.militares ?? [];
      const nomeDe = (militarId: string) => {
        const m = equipeHoje.find((x) => x.militarId === militarId);
        return m ? `${m.posto} ${m.nomeGuerra}` : 'o militar';
      };
      const comecou = jaComecou(data, t.inicio, agora);
      const fila = [...candidatos, ...(jaPostos.get(`${data}|${t.turno_id}`) ?? [])].sort(porAntiguidadeDoCandidato);
      // 6.197: o afastamento apagado depois de a reserva cobrir: a que a pré-escala pôs no lugar fica, o titular não volta à vaga sozinho (entra sem função, ou segue sem ela), e a prévia diz
      const cobertos = new Set<string>();
      for (const titular of equipeHoje) {
        const p = titular.padrao;
        if (!p?.reservaId || afastadoNo(titular.militarId, data) || !fila.some((x) => x.militarId === titular.militarId)) continue;
        const dele = postas.get(`${data}|${t.turno_id}|${titular.militarId}`);
        if (dele && (dele.g !== null || dele.origem !== 'pre_escala')) continue;
        const dela = postas.get(`${data}|${t.turno_id}|${p.reservaId}`);
        if (!dela || dela.origem !== 'pre_escala' || dela.g !== p.guarnicaoId || dela.f !== p.funcaoId || mesmoPadrao(padraoDe.get(p.reservaId), p) || !(await existeNoTurno(p, data, t))) continue;
        cobertos.add(titular.militarId);
        avisarReserva(`${nomeDe(p.reservaId)} cobre ${nomeDe(titular.militarId)}, que não está mais afastado; troque à mão se quiser`, data, t.letra);
      }
      const adj = ctx.adjunto;
      // o adjunto: quem tem o padrão do adjunto de dia e está disponível; senão, o próximo mais antigo da equipe, com a CNH da vaga, só nos dias dele (a vaga padrão de quem assumiu fica sem ele)
      let adjunto: CandidatoAoAdjunto | undefined = adj ? fila.find((x) => mesmoPadrao(padraoDe.get(x.militarId), adj)) : undefined;
      if (adj && !adjunto) {
        const dono = ctx.equipes.find((e) => e.equipeId === equipeId)?.militares.find((m) => mesmoPadrao(m.padrao, adj));
        const fAdj = funcaoDe(adj);
        const vagaLivre = fAdj && cabeMaisUm(ocupacao.get(`${data}|${chaveDaFaixa(t.inicio, t.fim)}|${adj.guarnicaoId}|${adj.funcaoId}`) ?? 0, fAdj.maximo) && (ocupacaoDaFuncao.get(`${data}|${chaveDaFaixa(t.inicio, t.fim)}|${adj.funcaoId}`) ?? 0) === 0;
        if (dono && vagaLivre) {
          const substituto = fila.find((x) => x.militarId !== dono.militarId && !cobertos.has(x.militarId) && (!fAdj.cnhExigida || x.cnh.includes(fAdj.cnhExigida)));
          if (substituto) {
            adjunto = substituto;
            const tipo = afastamentos.find((a) => a.militar_id === dono.militarId && a.inicio <= data && a.fim >= data)?.tipo;
            const equipe = ctx.equipes.find((e) => e.equipeId === equipeId)!.nome;
            trocas.push({ data, dono: `${dono.posto} ${dono.nomeGuerra}`, equipe, motivo: tipo ? `está afastado (${tipo})` : `não está disponível (${foraDoTurno.get(dono.militarId) ?? 'sem serviço neste turno'})`, substituto: substituto.nome });
          } else diasComAVagaVazia.add(data);
        }
      }
      // 6.192: quem fica na vaga principal do próprio padrão neste turno; `novo` é o que ainda não está nela (o aviso do acúmulo que não cabe só sai para ele)
      const acumulam: { x: CandidatoAoAdjunto; novo: boolean }[] = (naPrincipal.get(`${data}|${t.turno_id}`) ?? []).map((x) => ({ x, novo: false }));
      /** Grava o que a conferência decidiu: na vaga (`p`) ou, se não coube, no turno sem função. `daPropria` é a vaga principal do padrão dele, a única que acumula. */
      const registrar = (x: CandidatoAoAdjunto, p: VagaDoPadrao | undefined, cabe: boolean, daPropria: boolean) => {
        const novo = !x.alocacaoId;
        if (cabe && p) {
          if (daPropria) acumulam.push({ x, novo: true });
          naFuncao++;
          if (x === adjunto) diasComAdjunto.add(data);
          if (novo) novas.push({ militarId: x.militarId, guarnicaoId: p.guarnicaoId, funcaoId: p.funcaoId });
          else atualizar.push({ alocacaoId: x.alocacaoId!, data, turnoId: t.turno_id, guarnicaoId: p.guarnicaoId, funcaoId: p.funcaoId });
        } else if (novo) {
          semFuncao.total++;
          if (!p) semFuncao.semPadrao++;
          novas.push({ militarId: x.militarId, guarnicaoId: null, funcaoId: null });
        }
      };
      const porNaVagaDoPadrao = async (x: CandidatoAoAdjunto) => {
        const p = x === adjunto ? adj! : padraoDe.get(x.militarId) ?? ctx.invalidos.get(x.militarId);
        // o substituto do adjunto não está na vaga do próprio padrão: não acumula
        registrar(x, p, p ? await conferir(x, p, data, t, !x.alocacaoId) : false, mesmoPadrao(padraoDe.get(x.militarId), p ?? null));
      };
      if (adjunto) await porNaVagaDoPadrao(adjunto);

      // 6.193: as reservas dos titulares afastados, do titular mais antigo ao mais moderno, antes das principais dos outros
      const cobrindo = new Map<string, string>();
      const depois: (() => void)[] = [];
      /** quem saiu ou mudou de vaga neste turno: não acumula o que tinha como principal */
      const mexidos = new Set<string>();
      const saem: SaidaPlanejada[] = [];
      const movem: MovidaPlanejada[] = [];
      /** os titulares que já têm o aviso "continua na vaga" */
      const ditos = new Set<string>();
      for (const titular of equipeHoje) {
        const p = titular.padrao;
        if (!p?.reservaId || !afastadoNo(titular.militarId, data) || !(await existeNoTurno(p, data, t))) continue;
        const reservaId = p.reservaId;
        const f = funcaoDe(p)!;
        const naVaga = (militarId: string) => naVagaDe.has(`${data}|${chaveDaFaixa(t.inicio, t.fim)}|${p.guarnicaoId}|${p.funcaoId}|${militarId}`);
        const dele = postas.get(`${data}|${t.turno_id}|${titular.militarId}`);
        const dela = postas.get(`${data}|${t.turno_id}|${reservaId}`);
        // o turno em andamento (ou passado) com o titular escalado não muda
        if (dele && comecou) continue;
        // sai o que a própria pré-escala pôs, na vaga do padrão dele ou sem vaga; o lançado ou movido à mão e o que está numa permuta ficam
        const sai = !!dele && dele.origem === 'pre_escala' && !dele.naPermuta && (dele.g === null || (dele.g === p.guarnicaoId && dele.f === p.funcaoId));
        const noLugar = naVaga(titular.militarId);
        const jaEsta = naVaga(reservaId);
        const propria = padraoDe.get(reservaId);
        const mesma = mesmoPadrao(propria, p);
        // a reserva já cobre, e não há quem tirar
        if (jaEsta && !sai) continue;
        // a vaga cheia sem contar o titular que sai: não há o que cobrir
        if (!jaEsta && !(noLugar && !sai) && !cabeMaisUm(quantosNaVaga(p, data, t) - (sai && dele.g ? 1 : 0), f.maximo)) continue;
        const dono = nomeDe(titular.militarId);
        const reserva = nomeDe(reservaId);
        // a reserva que ainda não está no turno (ou está sem vaga, posta pela pré-escala, e o turno não começou)
        const x = fila.find((y) => y.militarId === reservaId && !(y.alocacaoId && comecou));
        // ou a que a pré-escala pôs na própria vaga e pode sair dela: sem acúmulo posto à mão, e fora do adjunto
        const muda = !!dela && !comecou && !mesma && dela.origem === 'pre_escala' && !dela.naPermuta && !!propria && dela.g === propria.guarnicaoId && dela.f === propria.funcaoId
          && dela.f !== ctx.funcaoDoAdjuntoId && dela.acumulos.every((a) => propria.acumulos.some((b) => `${b.guarnicaoId}|${b.funcaoId}` === a));
        const membro = equipeHoje.find((m) => m.militarId === reservaId);
        const cnhDela = x ? x.cnh : membro ? cnhParaEscala({ motorista: membro.motorista, cnh: membro.cnh }) : [];
        const outro = cobrindo.get(reservaId);
        const motivo = foraDoTurno.get(reservaId) ?? JA_ESCALADO;
        let porque: string | null = null;
        // estas valem mesmo com ela já na vaga (por um acúmulo): ninguém é tirado para deixar no lugar quem não vai estar
        if (afastadoNo(reservaId, data)) porque = `${dono} e a reserva ${reserva} afastados`;
        else if ((x && x === adjunto) || (!!dela && dela.f === ctx.funcaoDoAdjuntoId)) porque = `${dono} afastado e a reserva ${reserva} é o adjunto de dia`;
        else if (outro) porque = `${dono} afastado e a reserva ${reserva} já cobre ${outro}`;
        else if (!jaEsta || mesma) {
          // a reserva que já tem essa função como principal não sai do lugar (nem perde os acúmulos dela): a função fica com um a menos
          if (mesma && (x || jaEsta)) porque = `${dono} afastado e a reserva ${reserva} já está nessa função`;
          else if (!x && !muda && motivo === JA_ESCALADO) porque = `${dono} afastado e a reserva ${reserva} já está escalada neste horário (mova-a à mão)`;
          else if (!x && !muda) porque = `${dono} afastado e a reserva ${reserva} não está disponível (${motivo.charAt(0).toLowerCase()}${motivo.slice(1)})`;
          else if (f.cnhExigida && !cnhDela.includes(f.cnhExigida)) porque = `${dono} afastado e a reserva ${reserva} não tem a CNH ${f.cnhExigida}`;
        }
        if (porque) {
          // sem quem assuma, ninguém é tirado: o titular que continua na vaga é dito
          if (noLugar) ditos.add(titular.militarId);
          depois.push(() => avisarReserva(noLugar ? `${porque}; ${dono} continua na vaga ${nomeDaVaga(p)}: tire-o` : `${porque}; ${nomeDaVaga(p)} ficou ${quantosNaVaga(p, data, t) === 0 ? 'sem ninguém' : 'com um a menos'}`, data, t.letra));
          continue;
        }
        if (noLugar && !sai) {
          ditos.add(titular.militarId);
          depois.push(() => avisarReserva(`${dono} está afastado e continua na vaga ${nomeDaVaga(p)}: tire-o e gere de novo para a reserva ${reserva} entrar`, data, t.letra));
          continue;
        }
        if (sai) {
          tirarDasContas(dele, dono, data, t);
          mexidos.add(titular.militarId);
          saem.push({ alocacaoId: dele.id, data, turnoId: t.turno_id, militarId: titular.militarId, g: dele.g, f: dele.f, reserva: { militarId: reservaId, guarnicaoId: p.guarnicaoId, funcaoId: p.funcaoId } });
          depois.push(() => avisarReserva(`${dono} sai, afastado; ${reserva} assume ${nomeDaVaga(p)}`, data, t.letra));
        }
        cobrindo.set(reservaId, dono);
        if (!jaEsta) {
          if (x) {
            if (await conferir(x, p, data, t, false)) registrar(x, p, true, false);
          } else {
            tirarDasContas(dela!, reserva, data, t);
            mexidos.add(reservaId);
            movem.push({ alocacaoId: dela!.id, data, turnoId: t.turno_id, de: { guarnicaoId: dela!.g!, funcaoId: dela!.f! }, para: { guarnicaoId: p.guarnicaoId, funcaoId: p.funcaoId }, acumulos: dela!.acumulos });
            await conferir({ militarId: reservaId, nome: reserva, mat: '', posto: '', postoOrdem: 0, antig: null, cnh: cnhDela }, p, data, t, false);
            naFuncao++;
          }
          // o que ficou sem ninguém só se sabe depois de todos colocados
          depois.push(() => {
            const saiu = propria && !mesmoPadrao(propria, p) && existentes.has(`${propria.guarnicaoId}|${propria.funcaoId}`) && quantosNaVaga(propria, data, t) === 0;
            avisarReserva(`${reserva} cobriu ${nomeDaVaga(p)} de ${dono}, afastado`, data, t.letra, saiu ? `; a vaga ${nomeDaVaga(propria!)} de ${reserva} ficou sem ninguém` : '');
            for (const [acumulos, de, onde] of [[p.acumulos, dono, 'está afastado'], [propria?.acumulos ?? [], reserva, `está na vaga de ${dono}`]] as const) {
              for (const a of acumulos) {
                if (existentes.has(`${a.guarnicaoId}|${a.funcaoId}`) && quantosNaVaga(a, data, t) === 0) avisarReserva(`${nomeDaVaga(a)} ficou sem ninguém: é acúmulo de ${de}, que ${onde}`, data, t.letra);
              }
            }
          });
          // as vagas que existem neste turno, entre as que a cobertura pode deixar vazias
          for (const v of [propria, ...(propria?.acumulos ?? []), ...p.acumulos]) if (v && (await existeNoTurno(v, data, t))) existentes.add(`${v.guarnicaoId}|${v.funcaoId}`);
        }
      }

      // 6.197: o titular afastado que fica neste turno (movido à mão, sem vaga, ou a vaga já cheia) e não saiu nem tem o aviso da vaga
      for (const titular of equipeHoje) {
        if (!titular.padrao?.reservaId || comecou || !afastadoNo(titular.militarId, data) || !postas.has(`${data}|${t.turno_id}|${titular.militarId}`)) continue;
        if (!mexidos.has(titular.militarId) && !ditos.has(titular.militarId)) depois.push(() => avisarReserva(`${nomeDe(titular.militarId)} está afastado e continua na escala; tire à mão`, data, t.letra));
      }

      for (const x of fila) {
        if (x === adjunto || cobrindo.has(x.militarId)) continue;
        if (!cobertos.has(x.militarId)) await porNaVagaDoPadrao(x);
        else if (!x.alocacaoId) {
          semFuncao.total++;
          novas.push({ militarId: x.militarId, guarnicaoId: null, funcaoId: null });
        }
      }
      for (const avisar of depois) avisar();
      // 6.192: os acúmulos, só depois de todas as principais; a vaga do adjunto de dia não recebe acúmulo de ninguém
      const acumulos: AcumuloPlanejado[] = [];
      for (const { x, novo } of acumulam.sort((a, b) => porAntiguidadeDoCandidato(a.x, b.x))) {
        if (mexidos.has(x.militarId)) continue;
        const p = padraoDe.get(x.militarId)!;
        for (const a of [...p.acumulos, ...(ctx.acumulosDeFora.get(x.militarId) ?? [])]) {
          if (a.funcaoId === ctx.funcaoDoAdjuntoId || jaAcumula.has(`${data}|${t.turno_id}|${x.militarId}|${a.guarnicaoId}|${a.funcaoId}`)) continue;
          if (await conferir(x, a, data, t, novo, true)) acumulos.push({ militarId: x.militarId, data, turnoId: t.turno_id, guarnicaoId: a.guarnicaoId, funcaoId: a.funcaoId, principal: { guarnicaoId: p.guarnicaoId, funcaoId: p.funcaoId } });
        }
      }
      return { novas, atualizar, acumulos, saem, movem };
    },
    diasComAdjunto: () => diasComAdjunto.size,
    /** Escreve na prévia o que o mês deu: as contas, os motivos do que não coube e o adjunto trocado. */
    fechar(previa: PreviaDaPreEscala, funcaoDoAdjunto: string | null) {
      previa.naFuncaoPadrao = naFuncao;
      // 6.193: um aviso por frase, com os dias juntos. 6.206: no dia em que outro aviso vale só em outros turnos, cada um diz o seu, para não parecerem repetidos
      const doDia = new Map<number, Set<string>[]>();
      for (const dias of daReserva.values()) for (const [dia, { turnos }] of dias) doDia.set(dia, [...(doDia.get(dia) ?? []), turnos]);
      for (const [frase, dias] of daReserva) {
        const grupos = new Map<string, { turno: string; fim: string; dias: number[] }>();
        for (const [dia, { fim, turnos }] of dias) {
          const separa = doDia.get(dia)!.some((outros) => ![...outros].some((x) => turnos.has(x)));
          const turno = separa ? `, ${turnos.size === 1 ? 'turno' : 'turnos'} ${listaE([...turnos].sort())}` : '';
          const grupo = grupos.get(`${turno}|${fim}`) ?? { turno, fim, dias: [] };
          grupo.dias.push(dia);
          grupos.set(`${turno}|${fim}`, grupo);
        }
        for (const g of grupos.values()) previa.avisos.push(`${textoDosDias(g.dias)}${g.turno}: ${frase}${g.fim}.`);
      }
      previa.semFuncao = semFuncao;
      const doMotivo = [...avisos.values()].map((a) => ({
        motivo: a.motivo,
        ...(a.acumulo ? { acumulo: true as const } : {}),
        texto: a.frase([...a.dias].sort((x, y) => x - y), [...a.pessoas.values()]),
        servicos: a.servicos,
      }));
      // a vaga já ocupada: os turnos que têm os mesmos dias, o mesmo ocupante e quem fica sem função viram um item só ("turnos A e B")
      const juntas = new Map<string, { sujeito: string; ocupantes: string | null; pessoa: string; acumulo: boolean; letras: string[]; dias: number[]; servicos: number }>();
      for (const o of ocupadas.values()) {
        const dias = [...o.dias].sort((x, y) => x - y);
        const chave = `${o.sujeito}|${o.ocupantes}|${o.pessoa}|${o.acumulo}|${dias.join(',')}`;
        const j = juntas.get(chave) ?? { sujeito: o.sujeito, ocupantes: o.ocupantes, pessoa: o.pessoa, acumulo: o.acumulo, letras: [], dias, servicos: 0 };
        j.letras.push(o.letra);
        j.servicos += o.servicos;
        juntas.set(chave, j);
      }
      const daVaga = [...juntas.values()].map((j) => ({
        motivo: 'vaga_ocupada' as const,
        ...(j.acumulo ? { acumulo: true as const } : {}),
        // sem ninguém na vaga, a frase é a do painel do dia: a função está completa
        texto: `${j.ocupantes ? 'Vaga já ocupada' : 'Função completa'}. ${textoDosDias(j.dias)}, ${j.letras.length === 1 ? 'turno' : 'turnos'} ${listaE(j.letras.sort())}: ${j.ocupantes ? `${j.sujeito} já tem ${j.ocupantes}` : `a função ${j.sujeito} já está completa`}. ${j.pessoa} ${j.acumulo ? 'fica sem o acúmulo' : 'entra sem função'}.`,
        servicos: j.servicos,
      }));
      // na ordem do mockup: o turno que a guarnição não tem, a guarnição inativa, a vaga ocupada e a CNH
      const ordemDosMotivos: MotivoDoPadrao[] = ['sem_o_turno', 'inativa_no_dia', 'vaga_ocupada', 'cnh'];
      // os de quem entra sem função primeiro, e depois os de quem fica sem o acúmulo (6.192)
      previa.naoCouberam = [...doMotivo, ...daVaga].sort((x, y) => Number(!!x.acumulo) - Number(!!y.acumulo) || ordemDosMotivos.indexOf(x.motivo) - ordemDosMotivos.indexOf(y.motivo));
      // um texto por trecho (o mesmo dono substituído pelo mesmo militar pelo mesmo motivo), com os dias dele: seguidos se juntam, e os soltos se listam
      const trechos: { dono: string; equipe: string; motivo: string; substituto: string; dias: number[] }[] = [];
      for (const t of trocas) {
        const dia = Number(t.data.slice(8, 10));
        const ultimo = trechos.at(-1);
        if (ultimo && ultimo.dono === t.dono && ultimo.substituto === t.substituto && ultimo.motivo === t.motivo) {
          if (!ultimo.dias.includes(dia)) ultimo.dias.push(dia);
        } else trechos.push({ dono: t.dono, equipe: t.equipe, motivo: t.motivo, substituto: t.substituto, dias: [dia] });
      }
      previa.adjuntoTrocado = trechos.map((t) => `${textoDosDias(t.dias)}: o ${t.dono}, adjunto padrão da ${t.equipe}, ${t.motivo}. O adjunto é o ${t.substituto}.`);
      if (diasComAVagaVazia.size && funcaoDoAdjunto) previa.avisos.push(vagaDoAdjuntoVazia(diasComAVagaVazia.size, funcaoDoAdjunto));
    },
  };
}

/** Quem concorre à vaga do adjunto: o candidato que a pré-escala põe agora, ou quem ela mesma já tinha posto no turno, sem guarnição (`alocacaoId`). */
type CandidatoAoAdjunto = { militarId: string; nome: string; mat: string; posto: string; postoOrdem: number; antig: number | null; cnh: string[]; alocacaoId?: string };

const doAvaliado = (a: Avaliado): CandidatoAoAdjunto => ({
  militarId: a.candidato.militarId, nome: `${a.candidato.posto} ${a.candidato.nomeGuerra}`, mat: a.candidato.matricula, posto: a.candidato.posto, postoOrdem: a.postoOrdem, antig: a.antig, cnh: a.cnh,
});
/** A ordem da pré-escala (`compararAntiguidade`, a mesma de `porAntiguidade`). */
const comoMilitar = (x: { mat: string; posto: string; postoOrdem: number; antig: number | null }) => ({ mat: x.mat, m: { mat: x.mat, posto: x.posto, postoOrdem: x.postoOrdem, antig: x.antig } as Militar });
const porAntiguidadeDoCandidato = (x: CandidatoAoAdjunto, y: CandidatoAoAdjunto) => compararAntiguidade(comoMilitar(x), comoMilitar(y));

type VagasDoAdjunto = {
  funcaoId: string;
  funcao: string;
  /** a vaga em cada turno do Pronto (pelo id do turno): a primeira guarnição da faixa, na ordem da Escala do mês, que tem a função na composição */
  porTurno: Map<string, { guarnicaoId: string; cnhExigida: string | null }>;
  /** "data|início|fim" das faixas do mês em que a função já tem ocupante na unidade (titular ou por acúmulo) */
  ocupadas: Set<string>;
  /** por dia, quem ocupa a função na unidade (o adjunto lançado à mão, ou o de antes): nunca é "o já escalado mais antigo" */
  ocupantes: Map<string, Set<string>>;
  /** "data|turno": quem a pré-escala já tinha posto no turno do Pronto desta escala, sem guarnição e sem função, e não está afastado no dia */
  jaPostos: Map<string, CandidatoAoAdjunto[]>;
};

/**
 * A vaga do adjunto de dia no mês (6.163, RN-139): a função cadastrada nas Instruções (da unidade ou herdada da de cima), a guarnição de cada turno do Pronto que a tem, as faixas em que ela já
 * está ocupada e quem a pré-escala já tinha posto nos turnos. Nulo quando a função não está cadastrada: ninguém é posto nela.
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
  const inicio = mesParaData(mes);
  const fim = mesParaData(mesVizinho(mes, 1));
  const ocupadas = new Set<string>();
  const ocupantes = new Map<string, Set<string>>();
  for (const r of (
    await c.query<{ data: string; inicio: string; fim: string; militar_id: string }>(
      `select to_char(a.data, 'YYYY-MM-DD') as data, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, a.militar_id
         from alocacao a join turno t on t.id = a.turno_id
        where a.unidade_id = $1 and a.data >= $2::date and a.data < $3::date
          and (a.funcao_id = $4 or exists (select 1 from alocacao_acumulo x where x.alocacao_id = a.id and x.funcao_id = $4))`,
      [unidadeId, inicio, fim, funcaoId],
    )
  ).rows) {
    ocupadas.add(`${r.data}|${chaveDaFaixa(r.inicio, r.fim)}`);
    ocupantes.set(r.data, new Set([...(ocupantes.get(r.data) ?? []), r.militar_id]));
  }
  const jaPostos = new Map<string, CandidatoAoAdjunto[]>();
  for (const r of (
    await c.query<{ id: string; militar_id: string; data: string; turno_id: string; matricula: string; nome_guerra: string; posto: string; posto_ordem: number; antiguidade: number | null; motorista: boolean; cnh: string[] }>(
      `select a.id, a.militar_id, to_char(a.data, 'YYYY-MM-DD') as data, a.turno_id, m.matricula, m.nome_guerra, p.sigla as posto, p.ordem as posto_ordem, m.antiguidade, m.motorista, m.cnh
         from alocacao a join militar m on m.id = a.militar_id join posto_grad p on p.id = m.posto_grad_id
        where a.escala_id = $1 and a.unidade_id = $2 and a.data >= $3::date and a.data < $4::date and a.turno_id = any($5::uuid[])
          and a.origem = 'pre_escala' and a.guarnicao_id is null and a.funcao_id is null
          and not exists (select 1 from afastamento f where f.militar_id = a.militar_id and f.inicio <= a.data and f.fim >= a.data)`,
      [escalaId, unidadeId, inicio, fim, turnos.map((t) => t.turno_id)],
    )
  ).rows) {
    const k = `${r.data}|${r.turno_id}`;
    jaPostos.set(k, [...(jaPostos.get(k) ?? []), {
      militarId: r.militar_id, nome: `${r.posto} ${r.nome_guerra}`, mat: r.matricula, posto: r.posto, postoOrdem: r.posto_ordem, antig: r.antiguidade, cnh: cnhParaEscala({ motorista: r.motorista, cnh: r.cnh }), alocacaoId: r.id,
    }]);
  }
  return { funcaoId, funcao, porTurno, ocupadas, ocupantes, jaPostos };
}

/**
 * O aviso da prévia (6.163, decisão B): no dia em que a pré-escala põe o adjunto, quem já estava escalado (em qualquer serviço menos o expediente) e é mais antigo que o adjunto de um turno não é
 * movido, e a prévia diz quem, uma vez por dia (contra o adjunto do primeiro turno de que ele é mais antigo). Não contam: os oficiais (QOC e QOA), o afastado no dia, quem é adjunto no dia
 * (posto agora ou ocupando a função) e quem concorreu à vaga. A ordem é a da pré-escala; a mesma frase não se repete.
 */
async function maisAntigosJaEscalados(c: Consulta, unidadeId: string, adjunto: VagasDoAdjunto, adjuntosDoDia: Map<string, CandidatoAoAdjunto[]>, concorreram: Map<string, Set<string>>): Promise<string[]> {
  if (!adjuntosDoDia.size) return [];
  const { rows } = await c.query<{ data: string; militar_id: string; matricula: string; nome_guerra: string; posto: string; posto_ordem: number; antiguidade: number | null }>(
    `select distinct to_char(a.data, 'YYYY-MM-DD') as data, m.id as militar_id, m.matricula, m.nome_guerra, p.sigla as posto, p.ordem as posto_ordem, m.antiguidade
       from alocacao a join servico s on s.id = a.servico_id join militar m on m.id = a.militar_id join posto_grad p on p.id = m.posto_grad_id
      where a.unidade_id = $1 and a.data = any($2::date[]) and lower(btrim(s.nome)) <> 'expediente'
        and not exists (select 1 from afastamento f where f.militar_id = a.militar_id and f.inicio <= a.data and f.fim >= a.data)
        and not exists (select 1 from rastreio r join quadro q on q.id = r.quadro_id where r.militar_id = a.militar_id and q.oficial and r.desde <= a.data and (r.ate is null or r.ate >= a.data))
      order by data`,
    [unidadeId, [...adjuntosDoDia.keys()]],
  );
  const avisos = new Set<string>();
  for (const r of rows) {
    const doDia = adjuntosDoDia.get(r.data)!;
    if (doDia.some((x) => x.militarId === r.militar_id) || adjunto.ocupantes.get(r.data)?.has(r.militar_id) || concorreram.get(r.data)?.has(r.militar_id)) continue;
    const dele = comoMilitar({ mat: r.matricula, posto: r.posto, postoOrdem: r.posto_ordem, antig: r.antiguidade });
    const maisNovo = doDia.find((x) => compararAntiguidade(dele, comoMilitar(x)) < 0);
    if (maisNovo) avisos.add(avisoMaisAntigoQueOAdjunto(`${r.posto} ${r.nome_guerra}, já escalado,`, adjunto.funcao, maisNovo.nome));
  }
  return [...avisos];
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
