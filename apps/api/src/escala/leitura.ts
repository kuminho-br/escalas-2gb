// Leitura da escala do mês: dia > faixa de horário > cards de guarnição > função > ocupantes (RN da tela "Escala do mês").
import {
  mesParaData,
  type CardDaGuarnicao,
  type DiaDaEscala,
  type EscalaDoMes,
  type FaixaDoDia,
  type FuncaoNoCard,
  type MetaAbaixo,
  type OcupanteDaVaga,
} from 'contratos';
import { diaDaSemana, diasDoMes } from 'dominio';
import { GESTAO, temPapel } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { vinculosDaEscala } from '../cadastros/escalas.ts';
import { chaveDaCotaSql } from '../cadastros/chave-da-cota.ts';
import { ehDoPapelSql } from '../cadastros/servico-do-papel.ts';
import { diasDasCotas, escaladosDosServicos } from '../cadastros/cota-do-servico.ts';
import { cotasParaEsconder, datasForaDaCota, type LinhaDeCota } from '../cadastros/dias-fora-da-cota.ts';
import { feriadosDoAno } from '../cadastros/feriados.ts';
import { versaoNoMes } from '../cadastros/guarnicoes-regras.ts';
import { novoMemoDoPedido, versoesDasGuarnicoes, type MemoDoPedido } from '../cadastros/guarnicoes.ts';
import { antesDasPermutas } from '../permutas/antes-das-permutas.ts';
import { permutasAutorizadas } from '../permutas/permutas.ts';
import { cotasDeSaldo } from './cota-de-saldo.ts';
import { ordemDoMes } from './ordem-do-mes.ts';
import { estadoDoMes } from './estado.ts';
import { remessaDoMes } from './remessa.ts';
import { previaDoZerar } from './zerar.ts';
import { sequenciaDePreenchimento } from './ordem.ts';
import { nomeDaVaga } from './vagas.ts';

type TurnoDaEscala = { id: string; servicoId: string; servico: string; cor: string; letra: 'A' | 'B' | 'C'; inicio: string; fim: string };
type AlocacaoDoMes = OcupanteDaVaga & { data: string; turnoId: string; guarnicaoId: string | null; funcaoId: string | null };
type RemocaoDoMes = { remocaoId: string; militarId: string; nomeGuerra: string; servico: string; data: string; turnoId: string };

export const chaveDaFaixa = (inicio: string, fim: string) => `${inicio}|${fim}`;
/** Atravessa a meia-noite (o fim é antes ou igual ao início) ou começa às 18h ou depois. */
const ehNoturna = (inicio: string, fim: string) => fim <= inicio || inicio >= '18:00';

function frasesDoQueFalta(funcoes: FuncaoNoCard[]): string[] {
  return funcoes.flatMap((f) => {
    const falta = f.minimo - f.ocupantes.length;
    if (falta <= 0) return [];
    return [`${falta === 1 ? 'Falta 1' : `Faltam ${falta}`} ${f.funcao}${f.cnhExigida ? ` (CNH ${f.cnhExigida})` : ''}`];
  });
}

/** Uma guarnição vinculada a uma faixa da escala no mês, com a versão do mês (a composição na ordem gravada). */
export type ModeloNaFaixa = { guarnicaoId: string; nome: string; viatura: string | null; prioridade: number | null; composicao: { funcaoId: string; funcao: string; minimo: number; maximo: number | null; cnhExigida: string | null }[] };

/**
 * As guarnições de cada faixa da escala no mês, pela chave "início|fim" (`chaveDaFaixa`): as do vínculo vigente cuja versão no mês está ativa, na ordem dos cards da Escala do mês.
 * É a fonte das vagas da Escala do mês e das funções padrão do Pronto (6.182).
 */
export async function guarnicoesPorFaixa(c: Consulta, escalaId: string, mes: string, unidadeId: string, memo: MemoDoPedido = novoMemoDoPedido()): Promise<Map<string, ModeloNaFaixa[]>> {
  // vínculo vigente no mês (a maior vigência até ele) e a versão de cada guarnição no mês; o vínculo já traz as versões (6.213: uma leitura só, que a ordem de escalação, logo abaixo, reaproveita)
  const vinculo = (await vinculosDaEscala(c, escalaId, { unidadeId, mes }, memo)).find((v) => v.vigencia <= mes);
  const versoes = await versoesDasGuarnicoes(c, [...new Set((vinculo?.itens ?? []).map((i) => i.guarnicaoId))], memo);
  const modeloPorFaixa = new Map<string, ModeloNaFaixa[]>();
  for (const it of vinculo?.itens ?? []) {
    const v = versaoNoMes(versoes.get(it.guarnicaoId) ?? [], mes);
    if (!v?.ativa) continue;
    const k = chaveDaFaixa(it.inicio, it.fim);
    modeloPorFaixa.set(k, [...(modeloPorFaixa.get(k) ?? []), { guarnicaoId: it.guarnicaoId, nome: it.guarnicao, viatura: v.viatura, prioridade: v.prioridade, composicao: v.composicao }]);
  }
  // os cards seguem a ordem de escalação: a guarnição vale pela primeira vez das vagas dela (sem ordem cadastrada: prioridade e nome, como sempre)
  const vezDaGuarnicao = new Map<string, number>();
  sequenciaDePreenchimento((await ordemDoMes(c, escalaId, mes, unidadeId, memo)).vagas).forEach((v, i) => {
    if (!vezDaGuarnicao.has(v.guarnicaoId)) vezDaGuarnicao.set(v.guarnicaoId, i);
  });
  const ultima = Number.MAX_SAFE_INTEGER;
  for (const lista of modeloPorFaixa.values()) {
    lista.sort((a, b) => (vezDaGuarnicao.get(a.guarnicaoId) ?? ultima) - (vezDaGuarnicao.get(b.guarnicaoId) ?? ultima) || a.nome.localeCompare(b.nome, 'pt-BR'));
  }
  return modeloPorFaixa;
}

/**
 * `usuarioId`: quem pede (para `podeAlterarPassado`); sem ele, falso. `unidadeId`: a unidade do mês (6.98.4: a dona da escala ou uma abaixo dela); só as alocações, remoções, cotas, feriados e o estado dela entram.
 * `opcoes.antesDasPermutas` (6.321): cada serviço sai com quem estava nele antes da permuta autorizada, na vaga original, e sem a marca da permuta (o PDF da escala do mês e a prévia); sem ela, a leitura traz quem entrou.
 */
export async function montarEscalaDoMes(c: Consulta, escalaId: string, mes: string, usuarioId: string | undefined, unidadeId: string, opcoes: { antesDasPermutas?: boolean } = {}): Promise<EscalaDoMes> {
  const escala = (await c.query<{ id: string; nome: string }>('select id, nome from escala where id = $1', [escalaId])).rows[0]!;
  const servicos = (
    // 6.258: o tipo e a chave da cota de cada serviço vêm junto, para a conta dos dias fora da cota; 6.300: e se ele é o Serviço Operacional da unidade (hoje o Saldo, com a cota de saldo à vista)
    await c.query<{ id: string; nome: string; cor: string; tipo: string; vale: string; operacional: boolean }>(
      `select s.id, s.nome, s.cor, s.tipo, ${chaveDaCotaSql('s.id', '$2::uuid', '$3::date')} as vale, ${ehDoPapelSql('operacional', 's.id', '$2::uuid')} as operacional from servicos_da_escala($1, $2, $3::date) es join servico s on s.id = es.servico_id order by es.ordem`,
      [escalaId, unidadeId, mesParaData(mes)],
    )
  ).rows;
  const turnos: TurnoDaEscala[] = servicos.length
    ? (
        await c.query<{ id: string; servico_id: string; letra: 'A' | 'B' | 'C'; inicio: string; fim: string }>(
          `select id, servico_id, letra, to_char(inicio, 'HH24:MI') as inicio, to_char(fim, 'HH24:MI') as fim from turno where servico_id = any($1)`,
          [servicos.map((s) => s.id)],
        )
      ).rows.map((t) => {
        const s = servicos.find((x) => x.id === t.servico_id)!;
        return { id: t.id, servicoId: s.id, servico: s.nome, cor: s.cor, letra: t.letra, inicio: t.inicio, fim: t.fim };
      })
    : [];

  // faixas: horários distintos dos turnos, em ordem de início e depois de fim; turnos na ordem dos serviços da escala
  const ordemDoServico = new Map(servicos.map((s, i) => [s.id, i]));
  const turnosPorFaixa = new Map<string, TurnoDaEscala[]>();
  for (const t of [...turnos].sort((a, b) => ordemDoServico.get(a.servicoId)! - ordemDoServico.get(b.servicoId)! || a.letra.localeCompare(b.letra))) {
    const k = chaveDaFaixa(t.inicio, t.fim);
    turnosPorFaixa.set(k, [...(turnosPorFaixa.get(k) ?? []), t]);
  }
  const faixas = [...turnosPorFaixa.entries()]
    .map(([k, ts]) => ({ k, inicio: ts[0]!.inicio, fim: ts[0]!.fim, ts }))
    .sort((a, b) => a.inicio.localeCompare(b.inicio) || a.fim.localeCompare(b.fim));
  const faixaDoTurno = new Map(turnos.map((t) => [t.id, chaveDaFaixa(t.inicio, t.fim)]));

  const modeloPorFaixa = await guarnicoesPorFaixa(c, escalaId, mes, unidadeId);

  const inicioDoMes = mesParaData(mes);
  const alocacoes = (
    await c.query<{
      id: string; militar_id: string; data: string; turno_id: string; guarnicao_id: string | null; funcao_id: string | null;
      nome_guerra: string; matricula: string; posto: string; motorista: boolean; cnh: OcupanteDaVaga['cnh'];
    }>(
      `select a.id, a.militar_id, to_char(a.data, 'YYYY-MM-DD') as data, a.turno_id, a.guarnicao_id, a.funcao_id,
              m.nome_guerra, m.matricula, p.sigla as posto, m.motorista, m.cnh
         from alocacao a join militar m on m.id = a.militar_id join posto_grad p on p.id = m.posto_grad_id
        where a.escala_id = $1 and a.unidade_id = $3 and a.data >= $2::date and a.data < ($2::date + interval '1 month')
        -- 6.180 (RN-101): na mesma guarnição e função, do mais antigo ao mais moderno: o posto mais antigo, a antiguidade menor (quem não tem número, no fim) e a matrícula. O acúmulo herda a posição do militar
        order by p.ordem desc, m.antiguidade asc nulls last, m.matricula`,
      [escalaId, inicioDoMes, unidadeId],
    )
  ).rows.flatMap((a): AlocacaoDoMes[] => {
    const t = turnos.find((x) => x.id === a.turno_id);
    if (!t) return [];
    return [{
      alocacaoId: a.id, acumuloId: null, acumulaCom: [], militarId: a.militar_id, posto: a.posto, nomeGuerra: a.nome_guerra, matricula: a.matricula, motorista: a.motorista, cnh: a.cnh,
      servico: { id: t.servicoId, nome: t.servico, cor: t.cor }, letra: t.letra, data: a.data, turnoId: a.turno_id, guarnicaoId: a.guarnicao_id, funcaoId: a.funcao_id,
    }];
  });
  // 6.321: com a opção, a alocação volta ao militar e à vaga de antes da permuta autorizada; ela já está como antes, então não leva a marca da permuta
  const voltaram = new Set<string>();
  if (opcoes.antesDasPermutas) {
    const antes = await antesDasPermutas(c, alocacoes.map((a) => a.alocacaoId));
    for (const a of alocacoes) {
      const o = antes.get(a.alocacaoId);
      if (!o) continue;
      Object.assign(a, { militarId: o.militarId, posto: o.posto, nomeGuerra: o.nomeGuerra, matricula: o.matricula, motorista: o.motorista, cnh: o.cnh, guarnicaoId: o.guarnicaoId, funcaoId: o.funcaoId });
      voltaram.add(a.alocacaoId);
    }
  }
  // 6.97: o serviço numa permuta autorizada leva o número e quem o deixou (como a Grade e o Efetivo do dia)
  const permutas = await permutasAutorizadas(c, alocacoes.map((a) => a.alocacaoId));
  for (const a of alocacoes) {
    const p = permutas.get(a.alocacaoId);
    if (p && !voltaram.has(a.alocacaoId)) a.permuta = { numero: p.numero, deixou: { posto: p.original.posto, nomeGuerra: p.original.nomeGuerra } };
  }
  // 6.175: o afastamento que cobre o dia da alocação dá ao serviço que ficou a marca do tipo (uma consulta só, dos afastamentos dos escalados que tocam o mês); o acúmulo da mesma alocação a leva junto
  if (alocacoes.length) {
    const afastamentos = (
      await c.query<{ militar_id: string; inicio: string; fim: string; tipo: string }>(
        `select a.militar_id, to_char(a.inicio, 'YYYY-MM-DD') as inicio, to_char(a.fim, 'YYYY-MM-DD') as fim, t.nome as tipo
           from afastamento a join tipo_afastamento t on t.id = a.tipo_afastamento_id
          where a.militar_id = any($1::uuid[]) and a.inicio < ($2::date + interval '1 month') and a.fim >= $2::date order by a.inicio, a.id`,
        [[...new Set(alocacoes.map((a) => a.militarId))], inicioDoMes],
      )
    ).rows;
    for (const a of alocacoes) {
      const cobre = afastamentos.find((x) => x.militar_id === a.militarId && x.inicio <= a.data && x.fim >= a.data);
      if (cobre) a.afastamento = cobre.tipo;
    }
  }
  // acúmulos: cada um vira mais um ocupante (na vaga acumulada) do mesmo militar e da mesma alocação
  const acumulos = alocacoes.length
    ? (
        await c.query<{ id: string; alocacao_id: string; guarnicao_id: string; funcao_id: string }>(
          'select id, alocacao_id, guarnicao_id, funcao_id from alocacao_acumulo where alocacao_id = any($1)',
          [alocacoes.map((a) => a.alocacaoId)],
        )
      ).rows
    : [];
  const modeloDaGuarnicao = new Map([...modeloPorFaixa.values()].flat().map((g) => [g.guarnicaoId, g]));
  // posição de uma vaga na faixa: guarnições na ordem dos cards, funções na ordem da composição (só vale o que aparece num card dessa faixa)
  const posicaoNaFaixa = (k: string, guarnicaoId: string | null, funcaoId: string | null): number | null => {
    const modelos = modeloPorFaixa.get(k) ?? [];
    const gi = modelos.findIndex((g) => g.guarnicaoId === guarnicaoId);
    const fi = gi < 0 ? -1 : modelos[gi]!.composicao.findIndex((f) => f.funcaoId === funcaoId);
    return gi < 0 || fi < 0 ? null : gi * 1000 + fi;
  };
  const nomeDaVagaNaFaixa = (k: string, guarnicaoId: string, funcaoId: string): string => {
    const m = (modeloPorFaixa.get(k) ?? []).find((g) => g.guarnicaoId === guarnicaoId)!;
    return nomeDaVaga(m.nome, m.composicao.find((f) => f.funcaoId === funcaoId)!.funcao, m.composicao.length);
  };
  const ocupantes: AlocacaoDoMes[] = alocacoes.flatMap((a) => {
    const k = faixaDoTurno.get(a.turnoId)!;
    const vagas = [
      { acumuloId: null as string | null, guarnicaoId: a.guarnicaoId, funcaoId: a.funcaoId },
      ...acumulos.filter((x) => x.alocacao_id === a.alocacaoId).flatMap((x) => (posicaoNaFaixa(k, x.guarnicao_id, x.funcao_id) === null ? [] : [{ acumuloId: x.id, guarnicaoId: x.guarnicao_id as string | null, funcaoId: x.funcao_id as string | null }])),
    ];
    // as vagas do militar na faixa que aparecem num card, na ordem dos cards: "acumula com" lista as outras
    const comCard = vagas.flatMap((v) => {
      const pos = posicaoNaFaixa(k, v.guarnicaoId, v.funcaoId);
      return pos === null ? [] : [{ ...v, pos, nome: nomeDaVagaNaFaixa(k, v.guarnicaoId!, v.funcaoId!) }];
    }).sort((x, y) => x.pos - y.pos);
    return vagas.map((v) => ({
      ...a,
      acumuloId: v.acumuloId,
      guarnicaoId: v.guarnicaoId,
      funcaoId: v.funcaoId,
      acumulaCom: comCard.filter((o) => o.acumuloId !== v.acumuloId).map((o) => o.nome),
    }));
  });
  // a cota de saldo à vista (6.38): o ocupante de Saldo do Adm traz o "2/6" para a placa
  const operacionais = new Set(servicos.filter((s) => s.operacional).map((s) => s.id));
  const doSaldo = ocupantes.filter((o) => operacionais.has(o.servico.id));
  if (doSaldo.length) {
    const cotas = await cotasDeSaldo(c, unidadeId, doSaldo.map((o) => o.militarId), mes);
    for (const o of doSaldo) o.saldos = cotas.get(o.militarId)!;
  }
  const remocoes: RemocaoDoMes[] = (
    await c.query<{ id: string; militar_id: string; nome_guerra: string; servico: string; data: string; turno_id: string }>(
      `select r.id, r.militar_id, m.nome_guerra, s.nome as servico, to_char(r.data, 'YYYY-MM-DD') as data, r.turno_id
         from remocao r join militar m on m.id = r.militar_id join servico s on s.id = r.servico_id
        where r.escala_id = $1 and r.unidade_id = $3 and r.data >= $2::date and r.data < ($2::date + interval '1 month') order by m.nome_guerra`,
      [escalaId, inicioDoMes, unidadeId],
    )
  ).rows.map((r) => ({ remocaoId: r.id, militarId: r.militar_id, nomeGuerra: r.nome_guerra, servico: r.servico, data: r.data, turnoId: r.turno_id }));
  const feriados = new Map<string, string>();
  for (const f of await feriadosDoAno(c, unidadeId, Number(mes.slice(0, 4)))) if (!feriados.has(f.data)) feriados.set(f.data, f.descricao);

  // 6.72: as metas dos dias da cota (dos serviços desta escala) que ainda não foram cumpridas: a contagem é a do serviço no mês, em todas as escalas da unidade
  const metasAbaixoPorDia = new Map<string, MetaAbaixo[]>();
  let cotasDaEscala: LinhaDeCota[] = [];
  if (servicos.length) {
    const cotas = (
      await c.query<{ id: string; servico_id: string; servico: string; quantidade: number; vale: string }>(
        // 6.98.6: a cota casa com o serviço que vale para a unidade no mês (a lançada no de cima vale para o adaptado); 6.211: e o JES lançado no de cima vale para o JES desta escala (a chave da cota)
        `select c.id, s.id as servico_id, s.nome as servico, c.quantidade, ${chaveDaCotaSql('c.servico_id', 'c.unidade_id', 'c.mes')} as vale from cota c join servico s on s.id = any($3::uuid[])
          where c.unidade_id = $1 and c.mes = $2::date and ${chaveDaCotaSql('c.servico_id', 'c.unidade_id', 'c.mes')} = ${chaveDaCotaSql('s.id', 'c.unidade_id', 'c.mes')} order by s.nome`,
        [unidadeId, inicioDoMes, servicos.map((s) => s.id)],
      )
    ).rows;
    const diasDasCotasDoMes = await diasDasCotas(c, cotas.map((x) => x.id));
    const escalados = await escaladosDosServicos(c, unidadeId, cotas.map((x) => x.servico_id), mes);
    for (const cota of cotas) {
      for (const d of diasDasCotasDoMes.get(cota.id) ?? []) {
        // 6.296: o dia sem cota (meta 0) nunca está abaixo da meta
        const feitos = escalados.get(cota.servico_id)?.porDia[d.data] ?? 0;
        if (feitos < d.minimo) metasAbaixoPorDia.set(d.data, [...(metasAbaixoPorDia.get(d.data) ?? []), { servico: cota.servico, minimo: d.minimo, escalados: feitos }]);
      }
    }
    // 6.258: a mesma cota pode casar com mais de um serviço da escala (o JES de cima e o da escala): uma linha por cota, com os serviços que contam nela
    const porCota = new Map<string, LinhaDeCota>();
    for (const x of cotas) {
      const linha = porCota.get(x.id) ?? { servicoIds: [], quantidade: x.quantidade, vale: x.vale, dias: diasDasCotasDoMes.get(x.id) ?? [] };
      linha.servicoIds.push(x.servico_id);
      porCota.set(x.id, linha);
    }
    cotasDaEscala = [...porCota.values()];
  }
  // 6.258 (item 204): os dias sem meta, quando as metas fecham a cota toda do mês (RN-180); o dia que já tem alguém escalado nesta escala nunca some
  const diasForaDaCota = datasForaDaCota(
    servicos, await cotasParaEsconder(c, unidadeId, mes, cotasDaEscala, servicos), diasDoMes(mes), new Set(alocacoes.map((a) => a.data)),
  );

  let obrigatorias = 0;
  let preenchidas = 0;
  let obrigatoriasVazias = 0;
  const dias: DiaDaEscala[] = diasDoMes(mes).map((data) => {
    let vaziasDoDia = 0;
    // 6.258: o dia fora da cota não aparece na tela, e as vagas dele não entram no resumo
    let obrigatoriasDoDia = 0;
    let preenchidasDoDia = 0;
    const doDia = ocupantes.filter((a) => a.data === data);
    const faixasDoDia: FaixaDoDia[] = faixas.map((f) => {
      const daFaixa = doDia.filter((a) => faixaDoTurno.get(a.turnoId) === f.k);
      const guarnicoes: CardDaGuarnicao[] = (modeloPorFaixa.get(f.k) ?? []).map((g) => {
        const funcoes: FuncaoNoCard[] = g.composicao.map((fn) => ({
          funcaoId: fn.funcaoId, funcao: fn.funcao, minimo: fn.minimo, maximo: fn.maximo, cnhExigida: fn.cnhExigida as FuncaoNoCard['cnhExigida'],
          ocupantes: daFaixa.filter((a) => a.guarnicaoId === g.guarnicaoId && a.funcaoId === fn.funcaoId).map(({ data: _d, turnoId: _t, guarnicaoId, funcaoId, ...o }) => (guarnicaoId && funcaoId ? { ...o, posicaoGravada: { guarnicaoId, funcaoId } } : o)),
        }));
        for (const fn of funcoes) {
          obrigatoriasDoDia += fn.minimo;
          // a função sem limite (6.134) preenche tudo o que tem: o escalante acrescenta quantos precisar
          preenchidasDoDia += fn.maximo === null ? fn.ocupantes.length : Math.min(fn.ocupantes.length, fn.maximo);
          vaziasDoDia += Math.max(0, fn.minimo - fn.ocupantes.length);
        }
        const faltam = frasesDoQueFalta(funcoes);
        return { guarnicaoId: g.guarnicaoId, nome: g.nome, viatura: g.viatura, prioridade: g.prioridade, funcoes, completa: faltam.length === 0, faltam };
      });
      // quem está na faixa sem vaga num card (sem guarnição, ou guarnição que já não aparece aqui) fica em "sem posto"
      const noCard = new Set(guarnicoes.flatMap((g) => g.funcoes.flatMap((fn) => fn.ocupantes.map((o) => `${o.alocacaoId}|${o.acumuloId}`))));
      return {
        inicio: f.inicio,
        fim: f.fim,
        noturna: ehNoturna(f.inicio, f.fim),
        turnos: f.ts.map((t) => ({ turnoId: t.id, servicoId: t.servicoId, servico: t.servico, cor: t.cor, letra: t.letra })),
        guarnicoes,
        semPosto: daFaixa.filter((a) => a.acumuloId === null && !noCard.has(`${a.alocacaoId}|${a.acumuloId}`)).map(({ data: _d, turnoId: _t, guarnicaoId, funcaoId, ...o }) => (guarnicaoId && funcaoId ? { ...o, posicaoGravada: { guarnicaoId, funcaoId } } : o)),
        removidos: remocoes.filter((r) => r.data === data && faixaDoTurno.get(r.turnoId) === f.k).map((r) => ({ remocaoId: r.remocaoId, militarId: r.militarId, nomeGuerra: r.nomeGuerra, servico: r.servico })),
      };
    });
    if (!diasForaDaCota.has(data)) {
      obrigatorias += obrigatoriasDoDia;
      preenchidas += preenchidasDoDia;
      obrigatoriasVazias += vaziasDoDia;
    }
    return { data, diaDaSemana: diaDaSemana(data), feriado: feriados.get(data) ?? null, faixas: faixasDoDia, obrigatoriasVazias: vaziasDoDia, metasAbaixo: metasAbaixoPorDia.get(data) ?? [] };
  });
  const estado = await estadoDoMes(c, escalaId, mes, unidadeId);
  // 6.182: nas escalas com pré-escala, os botões Zerar e Funções padrão precisam saber quanto a pré-escala pôs e se dá para zerar
  const comPreEscala = (await c.query<{ distribuicao: string }>('select distribuicao from escala where id = $1', [escalaId])).rows[0]?.distribuicao === 'pre_escala';
  const zerar = comPreEscala ? await previaDoZerar(c, escalaId, unidadeId, mes, estado) : null;
  // quem pede é do nível de gestão da unidade: publica, republica e altera o passado
  const ehGestor = usuarioId ? await temPapel(c, usuarioId, unidadeId, GESTAO, hojeRecife()) : false;
  return {
    escalaId, unidadeId, nome: escala.nome, mes, dias, diasForaDaCota: [...diasForaDaCota].sort(), resumo: { preenchidas, obrigatorias, obrigatoriasVazias },
    estado,
    ...(zerar ? { preEscala: { gerados: zerar.saem, zerar: zerar.pode ? { pode: true as const } : { pode: false as const, motivo: zerar.motivo! } } } : {}),
    podePublicar: ehGestor,
    podeAlterarPassado: ehGestor,
    remessa: await remessaDoMes(c, { escalaId, unidadeId, mes, estado: estado.estado, usuarioId, gestor: ehGestor }),
  };
}
