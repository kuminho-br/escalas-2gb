// O mapa do lote (6.84): para um serviço e um turno escolhidos na Grade geral, o estado de cada célula (militar e dia) no mês. Livre ou travada, com o motivo. A trava é só do lote:
// todo motivo que a elegibilidade dá (afastado, choque, CNH, voluntário PJES, voluntariado, o descanso depois do PJES, a cota) trava a célula, e o painel do dia continua sem bloquear nada.
import { mesParaData, type MapaDoLote } from 'contratos';
import { diasDoMes } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { cotaDoServico, escaladosDosServicos, frasePelaCota } from '../cadastros/cota-do-servico.ts';
import { avaliarFaixa, lerLeiturasDoMes } from './elegibilidade.ts';

export const JA_NO_TURNO = 'Já está neste turno.';

/**
 * O mapa do lote no mês, ou null se o turno não é de um serviço desta escala. As células são as dos militares que a seção tem no mês (os mesmos que a Grade mostra) em cada dia. O que vale para o mês
 * é lido uma vez (6.103); `semLeiturasDoMes` é o caminho dia a dia, para o teste comparar os dois.
 */
export async function mapaDoLote(c: Consulta, escalaId: string, mes: string, turnoId: string, unidadeId: string, opcoes: { semLeiturasDoMes?: boolean } = {}): Promise<MapaDoLote | null> {
  const turno = (
    await c.query<{ servico_id: string; servico: string; tipo: string; inicio: string; fim: string }>(
      `select s.id as servico_id, s.nome as servico, s.tipo, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim
         from servicos_da_escala($1, $3, $4::date) es join servico s on s.id = es.servico_id join turno t on t.servico_id = s.id
        where t.id = $2`,
      [escalaId, turnoId, unidadeId, mesParaData(mes)],
    )
  ).rows[0];
  if (!turno) return null;
  const dias = diasDoMes(mes);
  // quem já está neste turno, em qualquer dia do mês (a "Já escalado neste horário" da elegibilidade vale para o horário; aqui o que importa é o turno do lote)
  const jaNoTurno = new Set(
    (
      await c.query<{ militar_id: string; data: string }>(
        `select militar_id, to_char(data, 'YYYY-MM-DD') as data from alocacao where turno_id = $1 and unidade_id = $3 and data >= $2::date and data < ($2::date + interval '1 month')`,
        [turnoId, mesParaData(mes), unidadeId],
      )
    ).rows.map((r) => `${r.militar_id}|${r.data}`),
  );
  // a cota (PJES e diária) é lida uma vez só para o mês inteiro; cada dia só confere
  const daCota = turno.tipo === 'ordinario' ? null : await cotaDoServico(c, unidadeId, turno.servico_id, mes);
  const escalados = turno.tipo === 'ordinario' ? { total: 0, porDia: {} } : ((await escaladosDosServicos(c, unidadeId, [turno.servico_id], mes)).get(turno.servico_id) ?? { total: 0, porDia: {} });
  // por dia ficam só os turnos e os candidatos: os dias vão em blocos de seis ao mesmo tempo (só leituras), e as células voltam na ordem dos dias
  const leituras = opcoes.semLeiturasDoMes ? undefined : await lerLeiturasDoMes(c, unidadeId, mes);
  const doDia = async (data: string): Promise<MapaDoLote['celulas']> => {
    const { avaliados } = await avaliarFaixa(c, { escalaId, unidadeId, data, inicio: turno.inicio, fim: turno.fim, guarnicaoId: null, funcaoId: null }, undefined, { doMes: leituras });
    // a cota (PJES e diária): sem cota no mês, esgotada, no máximo do dia ou com o que resta reservado, toda célula livre do dia trava com a frase da cota
    const recusaDaCotaNoDia = turno.tipo === 'ordinario' ? null : frasePelaCota(daCota, escalados, { nomeDoServico: turno.servico, data });
    return avaliados.map((a) => {
      const id = a.candidato.militarId;
      const doTurno = a.porTurno.find((t) => t.turno.turnoId === turnoId);
      const motivo = jaNoTurno.has(`${id}|${data}`) ? JA_NO_TURNO : (a.militarMotivo ?? doTurno?.motivo ?? (doTurno ? null : 'Este turno não faz parte desta faixa.'));
      return { militarId: id, data, motivo: motivo ?? recusaDaCotaNoDia };
    });
  };
  const celulas: MapaDoLote['celulas'] = [];
  for (let i = 0; i < dias.length; i += 6) celulas.push(...(await Promise.all(dias.slice(i, i + 6).map(doDia))).flat());
  const cota: MapaDoLote['cota'] = daCota ? { quantidade: daCota.quantidade, usadas: escalados.total } : null;
  return { turnoId, servico: turno.servico, cota, celulas };
}
