// O mapa do lote (6.84): para um serviço e um turno escolhidos na Grade geral, o estado de cada célula (militar e dia) no mês. Livre ou travada, com o motivo. A trava é só do lote:
// todo motivo que a elegibilidade dá (afastado, choque, CNH, voluntário PJES, voluntariado, o descanso depois do PJES, a cota) trava a célula, e o painel do dia continua sem bloquear nada.
import { mesParaData, type MapaDoLote, type VagaDoLote } from 'contratos';
import { diasDoMes } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { cotaDoServico, escaladosDosServicos, frasePelaCota } from '../cadastros/cota-do-servico.ts';
import { cabeMaisUm } from './alocacoes.ts';
import { avaliarFaixa, JA_ESCALADO, lerLeiturasDoMes, SEM_VOLUNTARIADO } from './elegibilidade.ts';
import { chaveDaFaixa, guarnicoesPorFaixa } from './leitura.ts';

export const JA_NO_TURNO = 'Já está neste turno.';

/**
 * O mapa do lote no mês, ou null se o turno não é de um serviço desta escala. As células são as dos militares que a seção tem no mês (os mesmos que a Grade mostra) em cada dia. O que vale para o mês
 * é lido uma vez (6.103); `semLeiturasDoMes` é o caminho dia a dia, para o teste comparar os dois.
 * `vaga` (6.187): o mês visto numa função de guarnição (a CNH que ela pede e o dia em que ela já está completa); null também se a vaga não é deste turno no mês.
 */
export async function mapaDoLote(c: Consulta, escalaId: string, mes: string, turnoId: string, unidadeId: string, opcoes: { semLeiturasDoMes?: boolean; vaga?: { guarnicaoId: string; funcaoId: string } } = {}): Promise<MapaDoLote | null> {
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
  // as vagas das guarnições da faixa do turno, na ordem dos cards da Escala do mês (as mesmas do painel do dia)
  const guarnicoes = (await guarnicoesPorFaixa(c, escalaId, mes, unidadeId)).get(chaveDaFaixa(turno.inicio, turno.fim)) ?? [];
  const vagas: VagaDoLote[] = guarnicoes.flatMap((g) => g.composicao.map((f) => ({ guarnicaoId: g.guarnicaoId, funcaoId: f.funcaoId, rotulo: `${f.funcao}, ${g.nome}` })));
  const { vaga } = opcoes;
  const funcao = vaga ? guarnicoes.find((g) => g.guarnicaoId === vaga.guarnicaoId)?.composicao.find((f) => f.funcaoId === vaga.funcaoId) : undefined;
  if (vaga && !funcao) return null;
  const rotulo = vagas.find((v) => v.guarnicaoId === vaga?.guarnicaoId && v.funcaoId === vaga.funcaoId)?.rotulo;
  // quantos já ocupam a vaga em cada dia do mês (o acúmulo ocupa como qualquer outro): uma leitura só
  const cheios = new Set<string>();
  if (vaga && funcao) {
    const { rows } = await c.query<{ data: string; n: number }>(
      `select to_char(x.data, 'YYYY-MM-DD') as data, count(*)::int as n from (
         select a.data from alocacao a join turno t on t.id = a.turno_id
          where a.escala_id = $1 and a.unidade_id = $2 and a.guarnicao_id = $3 and a.funcao_id = $4 and t.inicio = $5::time and t.fim = $6::time
         union all
         select a.data from alocacao_acumulo ac join alocacao a on a.id = ac.alocacao_id join turno t on t.id = a.turno_id
          where a.escala_id = $1 and a.unidade_id = $2 and ac.guarnicao_id = $3 and ac.funcao_id = $4 and t.inicio = $5::time and t.fim = $6::time
       ) x where x.data >= $7::date and x.data < ($7::date + interval '1 month') group by x.data`,
      [escalaId, unidadeId, vaga.guarnicaoId, vaga.funcaoId, turno.inicio, turno.fim, mesParaData(mes)],
    );
    for (const r of rows) if (!cabeMaisUm(r.n, funcao.maximo)) cheios.add(r.data);
  }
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
    const { avaliados } = await avaliarFaixa(
      c,
      { escalaId, unidadeId, data, inicio: turno.inicio, fim: turno.fim, guarnicaoId: vaga?.guarnicaoId ?? null, funcaoId: vaga?.funcaoId ?? null },
      undefined,
      { doMes: leituras, cnhExigida: funcao?.cnhExigida ?? null },
    );
    // a cota (PJES e diária): sem cota no mês, esgotada, no máximo do dia ou com o que resta reservado, toda célula livre do dia trava com a frase da cota
    const recusaDaCotaNoDia = turno.tipo === 'ordinario' ? null : frasePelaCota(daCota, escalados, { nomeDoServico: turno.servico, data });
    return avaliados.map((a) => {
      const id = a.candidato.militarId;
      const doTurno = a.porTurno.find((t) => t.turno.turnoId === turnoId);
      // com vaga, a elegibilidade deixa passar quem está no horário sem guarnição (o painel o move para a vaga); no lote isso só vale para este turno, e o de outro serviço continua travado
      const noOutro = a.noTurno && a.noTurno.turnoId !== turnoId ? JA_ESCALADO : null;
      const dele = jaNoTurno.has(`${id}|${data}`) ? JA_NO_TURNO : (a.militarMotivo ?? noOutro ?? doTurno?.motivo ?? (doTurno ? null : 'Este turno não faz parte desta faixa.'));
      // o que trava o dia para qualquer um: a vaga completa ou a cota
      const doDiaTodo = cheios.has(data) ? `${rotulo} já preenchido` : recusaDaCotaNoDia;
      const motivo = (dele === 'Sem a CNH exigida' ? `pede CNH ${funcao?.cnhExigida}` : dele) ?? doDiaTodo;
      return { militarId: id, data, motivo, ...(motivo === SEM_VOLUNTARIADO ? { motivoSemVoluntariado: doDiaTodo } : {}) };
    });
  };
  const celulas: MapaDoLote['celulas'] = [];
  for (let i = 0; i < dias.length; i += 6) celulas.push(...(await Promise.all(dias.slice(i, i + 6).map(doDia))).flat());
  const cota: MapaDoLote['cota'] = daCota ? { quantidade: daCota.quantidade, usadas: escalados.total } : null;
  return { turnoId, servico: turno.servico, cota, celulas, vagas };
}
