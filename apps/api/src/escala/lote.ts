// O mapa do lote (6.84): para um serviço e um turno escolhidos na Grade geral, o estado de cada célula (militar e dia) no mês. Livre ou travada, com o motivo. A trava é só do lote:
// todo motivo que a elegibilidade dá (afastado, choque, CNH, voluntário PJES, voluntariado, o descanso depois do PJES, a cota) trava a célula, e o painel do dia continua sem bloquear nada.
// 6.196: quem está neste turno desta escala sem guarnição (6.40) não está travado para uma vaga: o clique o move para ela, sem gastar cota.
// 6.203: fora do rascunho, o turno que já começou trava para todos: a gravação dele pede justificativa (`passado.ts`), que o lote não manda.
// 6.206: na escala remessada, o que não começou trava com a frase que o clique daria a quem clica; e o Remover, que não tem mapa, recebe as travas na própria Grade.
import { mesParaData, type CelulaDoLote, type GradeDoMes, type MapaDoLote, type VagaDoLote } from 'contratos';
import { diasDoMes, motivoDaCnh } from 'dominio';
import { ehAdministrador } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { cotaDoServico, escaladosDosServicos, fraseDaRecusa, frasePelaCota } from '../cadastros/cota-do-servico.ts';
import { agoraRecife, hojeRecife } from '../datas.ts';
import { cabeMaisUm } from './alocacoes.ts';
import { novosCiclosLidos } from './ciclo-do-mes.ts';
import { avaliarFaixa, JA_ESCALADO, lerLeiturasDoMes, SEM_VOLUNTARIADO, turnosDaFaixa } from './elegibilidade.ts';
import { estadoDoMes } from './estado.ts';
import { chaveDaFaixa, guarnicoesPorFaixa } from './leitura.ts';
import { jaComecou, MSG_DIGA_O_MOTIVO, MSG_SO_ADMINISTRADOR } from './passado.ts';

export const JA_NO_TURNO = 'Já está neste turno.';
export const JA_COMECOU_NO_LOTE = 'Turno que já começou: use o painel do dia.';

/** A frase da escala remessada, a que o clique receberia (o lote não manda justificativa): `conferirPassado` recusa primeiro quem não é administrador e, depois, a falta do motivo. */
const recusaDaRemessa = async (c: Consulta, usuarioId: string | undefined) => (usuarioId && (await ehAdministrador(c, usuarioId, hojeRecife())) ? MSG_DIGA_O_MOTIVO : MSG_SO_ADMINISTRADOR);

/**
 * 6.206: o Remover do lote não tem mapa. Cada serviço de escala da `grade` leva por que o clique que o tira seria recusado fora do rascunho: o turno que já começou ou a escala remessada.
 * O serviço sem escala (fora da trava do passado) e o de outra unidade (que o lote não tira) ficam sem a marca. Muda e devolve a própria `grade`. `agora`: a hora de Recife, para o teste.
 */
export async function marcarTravasDoRemover(c: Consulta, usuarioId: string, grade: GradeDoMes, agora = agoraRecife()): Promise<GradeDoMes> {
  const blocos = grade.grupos.flatMap((g) => g.linhas).flatMap((l) => Object.values(l.dias).flat()).filter((b) => !b.deOutraUnidade);
  if (!blocos.length) return grade;
  // o estado é da escala, da unidade do serviço e do mês (6.98.4); sem linha é rascunho
  const { rows } = await c.query<{ id: string; data: string; inicio: string; remessada: boolean }>(
    `select a.id, to_char(a.data, 'YYYY-MM-DD') as data, to_char(t.inicio, 'HH24:MI') as inicio, k.estado = 'remessada' as remessada
       from alocacao a join turno t on t.id = a.turno_id
       join escala_estado k on k.escala_id = a.escala_id and k.unidade_id = a.unidade_id and k.mes = date_trunc('month', a.data)::date
      where a.id = any($1::uuid[])`,
    [blocos.map((b) => b.alocacaoId)],
  );
  if (!rows.length) return grade;
  const daRemessa = rows.some((r) => r.remessada) ? await recusaDaRemessa(c, usuarioId) : '';
  const travas = new Map(rows.map((r) => [r.id, jaComecou(r.data, r.inicio, agora) ? JA_COMECOU_NO_LOTE : r.remessada ? daRemessa : null] as const));
  for (const b of blocos) {
    const trava = travas.get(b.alocacaoId);
    if (trava) b.travaNoLote = trava;
  }
  return grade;
}

/** A frase do lote para quem não tem a CNH da vaga diz qual ela pede; os outros motivos passam como vêm. */
const fraseDaCnh = (motivo: string | null, exigida: string | null | undefined) => (motivo === 'Sem a CNH exigida' ? `pede CNH ${exigida}` : motivo);

/**
 * O mapa do lote no mês, ou null se o turno não é de um serviço desta escala. As células são as dos militares que a seção tem no mês (os mesmos que a Grade mostra) em cada dia. O que vale para o mês
 * é lido uma vez (6.103); `semLeiturasDoMes` é o caminho dia a dia, para o teste comparar os dois.
 * `vaga` (6.187): o mês visto numa função de guarnição (a CNH que ela pede e o dia em que ela já está completa); null também se a vaga não é deste turno no mês.
 * `agora`: a hora de Recife, para o teste. `usuarioId` (6.206): quem vai clicar, para a frase da escala remessada.
 */
export async function mapaDoLote(c: Consulta, escalaId: string, mes: string, turnoId: string, unidadeId: string, opcoes: { semLeiturasDoMes?: boolean; vaga?: { guarnicaoId: string; funcaoId: string }; agora?: { dia: string; minutos: number }; usuarioId?: string } = {}): Promise<MapaDoLote | null> {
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
  const funcoes = guarnicoes.flatMap((g) => g.composicao.map((f) => ({ guarnicaoId: g.guarnicaoId, funcaoId: f.funcaoId, rotulo: `${f.funcao}, ${g.nome}`, maximo: f.maximo, cnhExigida: f.cnhExigida })));
  const vagas: VagaDoLote[] = funcoes.map(({ guarnicaoId, funcaoId, rotulo }) => ({ guarnicaoId, funcaoId, rotulo }));
  const { vaga } = opcoes;
  const funcao = vaga ? funcoes.find((f) => f.guarnicaoId === vaga.guarnicaoId && f.funcaoId === vaga.funcaoId) : undefined;
  if (vaga && !funcao) return null;
  // quem já está neste turno, em qualquer dia do mês (a "Já escalado neste horário" da elegibilidade vale para o horário; aqui o que importa é o turno do lote); `solto` é a linha desta escala sem guarnição
  const noTurno = (
    await c.query<{ id: string; militar_id: string; data: string; solto: boolean | null }>(
      `select id, militar_id, to_char(data, 'YYYY-MM-DD') as data, (escala_id = $4 and guarnicao_id is null) as solto from alocacao
        where turno_id = $1 and unidade_id = $3 and data >= $2::date and data < ($2::date + interval '1 month')`,
      [turnoId, mesParaData(mes), unidadeId, escalaId],
    )
  ).rows;
  const jaNoTurno = new Set(noTurno.map((r) => `${r.militar_id}|${r.data}`));
  // 6.196: quem pode ser movido para uma vaga (sem vaga no turno, ninguém)
  const soltos = new Map<string, string>(funcoes.length ? noTurno.filter((r) => r.solto).map((r) => [`${r.militar_id}|${r.data}`, r.id] as const) : []);
  // quantos já ocupam cada vaga em cada dia do mês (o acúmulo ocupa como qualquer outro): uma leitura só, e só quando há vaga a conferir
  const ocupados = new Map<string, number>();
  if (vaga || soltos.size) {
    const { rows } = await c.query<{ guarnicao_id: string; funcao_id: string; data: string; n: number }>(
      `select x.guarnicao_id, x.funcao_id, to_char(x.data, 'YYYY-MM-DD') as data, count(*)::int as n from (
         select a.data, a.guarnicao_id, a.funcao_id from alocacao a join turno t on t.id = a.turno_id
          where a.escala_id = $1 and a.unidade_id = $2 and t.inicio = $3::time and t.fim = $4::time
         union all
         select a.data, ac.guarnicao_id, ac.funcao_id from alocacao_acumulo ac join alocacao a on a.id = ac.alocacao_id join turno t on t.id = a.turno_id
          where a.escala_id = $1 and a.unidade_id = $2 and t.inicio = $3::time and t.fim = $4::time
       ) x where x.guarnicao_id is not null and x.data >= $5::date and x.data < ($5::date + interval '1 month') group by x.guarnicao_id, x.funcao_id, x.data`,
      [escalaId, unidadeId, turno.inicio, turno.fim, mesParaData(mes)],
    );
    for (const r of rows) ocupados.set(`${r.guarnicao_id}|${r.funcao_id}|${r.data}`, r.n);
  }
  const cheia = (f: (typeof funcoes)[number], data: string) => !cabeMaisUm(ocupados.get(`${f.guarnicaoId}|${f.funcaoId}|${data}`) ?? 0, f.maximo);
  // para a elegibilidade dizer o que vale para quem se move, ela precisa olhar uma vaga (6.40): sem vaga no pedido, qualquer uma serve, porque a CNH e a lotação da vaga são conferidas aqui
  const olhada = vaga ?? (soltos.size ? funcoes[0] : undefined);
  // a cota (PJES e diária) é lida uma vez só para o mês inteiro; cada dia só confere
  const daCota = turno.tipo === 'ordinario' ? null : await cotaDoServico(c, unidadeId, turno.servico_id, mes);
  const escalados = turno.tipo === 'ordinario' ? { total: 0, porDia: {} } : ((await escaladosDosServicos(c, unidadeId, [turno.servico_id], mes)).get(turno.servico_id) ?? { total: 0, porDia: {} });
  // em rascunho o passado não trava (o clique grava); na remessada, o que não começou também é recusado (6.206)
  const { estado } = await estadoDoMes(c, escalaId, mes, unidadeId);
  const travaOPassado = estado !== 'rascunho';
  const daRemessa = estado === 'remessada' ? await recusaDaRemessa(c, opcoes.usuarioId) : null;
  const agora = opcoes.agora ?? agoraRecife();
  // por dia ficam só os turnos e os candidatos: os dias vão em blocos de seis ao mesmo tempo (só leituras), e as células voltam na ordem dos dias
  const leituras = opcoes.semLeiturasDoMes ? undefined : await lerLeiturasDoMes(c, unidadeId, mes);
  // 6.215: os turnos da faixa valem para o mês (o serviço em vigor é o do mês): uma leitura, e não uma por dia
  const turnosDaFaixaNoMes = await turnosDaFaixa(c, escalaId, unidadeId, turno.inicio, turno.fim, mesParaData(mes));
  // 6.234 (RN-167): o ciclo de cada lotação é lido uma vez por mês e não por dia; no mapa do lote o militar de outra equipe fica travado no turno do Pronto
  const equipeDoDia = novosCiclosLidos();
  const doDia = async (data: string): Promise<MapaDoLote['celulas']> => {
    const { avaliados } = await avaliarFaixa(
      c,
      { escalaId, turnos: turnosDaFaixaNoMes, unidadeId, data, inicio: turno.inicio, fim: turno.fim, guarnicaoId: olhada?.guarnicaoId ?? null, funcaoId: olhada?.funcaoId ?? null },
      undefined,
      { doMes: leituras, cnhExigida: funcao?.cnhExigida ?? null, equipeDoDia },
    );
    // a cota (PJES e diária): sem cota no mês, esgotada, no máximo do dia ou com o que resta reservado, toda célula livre do dia trava com a frase da cota
    const recusaDaCotaNoDia = turno.tipo === 'ordinario' ? null : frasePelaCota(daCota, escalados, { nomeDoServico: turno.servico, data });
    const doPassado = travaOPassado && jaComecou(data, turno.inicio, agora) ? JA_COMECOU_NO_LOTE : daRemessa;
    return avaliados.map((a): CelulaDoLote => {
      const id = a.candidato.militarId;
      // nem o movimento para a vaga (6.196) é oferecido
      if (doPassado) return { militarId: id, data, motivo: doPassado };
      const chave = `${id}|${data}`;
      const solto = soltos.get(chave);
      const doTurno = a.porTurno.find((t) => t.turno.turnoId === turnoId);
      // com vaga, a elegibilidade deixa passar quem está no horário sem guarnição (o painel o move para a vaga); no lote isso só vale para este turno, e o de outro serviço continua travado
      const noOutro = a.noTurno && a.noTurno.turnoId !== turnoId ? JA_ESCALADO : null;
      const daElegibilidade = a.militarMotivo ?? noOutro ?? doTurno?.motivo ?? (doTurno ? null : 'Este turno não faz parte desta faixa.');
      // a célula: o que trava o militar e, depois, o que trava o dia para qualquer um (a vaga completa ou a cota)
      const celula = (dele: string | null, doDiaTodo: string | null): CelulaDoLote => {
        const motivo = fraseDaCnh(dele, funcao?.cnhExigida) ?? doDiaTodo;
        return { militarId: id, data, motivo, ...(motivo === SEM_VOLUNTARIADO ? { motivoSemVoluntariado: doDiaTodo } : {}) };
      };
      if (funcao) {
        // quem está no turno sem guarnição vai para a vaga: não é "já está neste turno" nem gasta cota
        const doDiaTodo = cheia(funcao, data) ? `${funcao.rotulo} já preenchido` : solto ? null : recusaDaCotaNoDia;
        return { ...celula(!solto && jaNoTurno.has(chave) ? JA_NO_TURNO : daElegibilidade, doDiaTodo), ...(solto ? { moverAlocacaoId: solto } : {}) };
      }
      const semVaga = celula(jaNoTurno.has(chave) ? JA_NO_TURNO : daElegibilidade, recusaDaCotaNoDia);
      // 6.196: sem vaga no pedido ("sem função" continua travado); para o "escolher a cada clique" vão as vagas em que ele cabe no dia
      if (!solto) return semVaga;
      const podeOcupar = (f: (typeof funcoes)[number]) => !f.cnhExigida || !motivoDaCnh(a.habilitacao, f.cnhExigida);
      // o que o trava como militar (o afastamento, por exemplo) vale para qualquer vaga: nenhuma é oferecida
      const livres = a.militarMotivo ? [] : funcoes.filter((f) => !cheia(f, data) && podeOcupar(f));
      // 6.198: sem vaga em que caiba, o motivo das vagas: a primeira que ele poderia ocupar está cheia; se a CNH o barra em todas, o que a primeira pede
      const dasVagas = () => {
        const cheiaDele = funcoes.find(podeOcupar);
        if (cheiaDele) return `${cheiaDele.rotulo} já preenchido`;
        const { cnhExigida } = funcoes[0]!;
        return fraseDaCnh(motivoDaCnh(a.habilitacao, cnhExigida!), cnhExigida);
      };
      // o que trava o militar vem antes das vagas; com vaga livre, só o dele
      const { motivo, motivoSemVoluntariado } = celula(daElegibilidade, livres.length ? null : dasVagas());
      return {
        ...semVaga,
        moverAlocacaoId: solto!,
        aoEscolher: { motivo, ...(motivoSemVoluntariado !== undefined ? { motivoSemVoluntariado } : {}), vagas: livres.map(({ guarnicaoId, funcaoId, rotulo }) => ({ guarnicaoId, funcaoId, rotulo })) },
      };
    });
  };
  const celulas: MapaDoLote['celulas'] = [];
  for (let i = 0; i < dias.length; i += 6) celulas.push(...(await Promise.all(dias.slice(i, i + 6).map(doDia))).flat());
  const cota: MapaDoLote['cota'] = daCota ? { quantidade: daCota.quantidade, usadas: escalados.total + daCota.usadaPeloSeguinte, fraseEsgotada: fraseDaRecusa('esgotada', { nomeDoServico: turno.servico, data: `${mes}-01` }) } : null;
  // 6.279: a vaga escolhida, com o que já foi lido (os ocupados por vaga e dia): nenhuma consulta a mais
  const daVaga = funcao
    ? { maximo: funcao.maximo, ocupados: Object.fromEntries([...ocupados].flatMap(([k, n]) => (k.startsWith(`${funcao.guarnicaoId}|${funcao.funcaoId}|`) ? [[k.slice(k.lastIndexOf('|') + 1), n] as const] : []))) }
    : undefined;
  return { turnoId, servico: turno.servico, cota, celulas, vagas, ...(daVaga ? { vaga: daVaga } : {}) };
}
