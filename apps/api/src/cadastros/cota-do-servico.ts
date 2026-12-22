// A cota de um serviço PJES ou diária num mês, lida do banco para conferir se cabe mais um militar (6.72). A regra em si é `conferirCota`, do motor; aqui só se
// contam os escalados (as alocações do serviço no mês lançadas pela unidade, com escala ou sem ela (6.106): a mesma contagem das "distribuídas" da tela Cotas) e se escrevem as frases.
import { mesParaData, mesPorExtenso, somarMeses, type DiaDaCota } from 'contratos';
import { conferirCota, type RecusaDaCota as MotivoDoMotor } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { chaveDaCota, chaveDaCotaSql, contaComoSql, fixoDaCadeiaSql } from './chave-da-cota.ts';

/**
 * `id` é nulo quando o mês não tem cota do serviço e só a sobra do mês anterior vale (6.178); `quantidade` é o disponível: a recebida mais a sobra. `limiteDoSeguinte` (6.178.1) é o máximo de escalados
 * no mês que ainda deixa ao mês seguinte o que ele já usou da sobra desta cota; nulo quando o seguinte não usou nada dela (sem cota no mês, cota que não acumula, sem sobra própria ou sobra intacta).
 * `usadaPeloSeguinte` (6.200) é quanto da sobra própria o seguinte já tomou: o que as telas descontam do que resta.
 */
export type CotaDoServico = { id: string | null; quantidade: number; dias: DiaDaCota[]; limiteDoSeguinte: number | null; usadaPeloSeguinte: number };

/** O que sobrou da cota do mês anterior e entra no mês: `mes` é o mês anterior (`aaaa-mm`), `servicoId` e `prioridade` são os da cota dele, e `servico` e `cor` são os do serviço em vigor no mês (6.178.1). */
export type SobraDaCota = { quantidade: number; mes: string; servicoId: string; servico: string; cor: string; prioridade: number };

type CotaNaConta = { servicoId: string; mes: string; quantidade: number; prioridade: number; acumula: boolean; vale: string; valeSeguinte: string; servico: string; cor: string; ativo: boolean };

/**
 * A conta das cotas de uma unidade (RN-143), lida de uma vez (duas consultas: todas as cotas e os escalados por serviço e mês) e calculada mês a mês. Nada disso é gravado.
 *
 * O que se escala num mês conta primeiro contra a sobra recebida do mês anterior, que vence no fim do mês, e só depois contra a cota própria (decisão de 14/12/2026). Passa ao seguinte o que resta da cota
 * própria, se ela tem "Acumula" ligado: a recebida menos o que passou da sobra recebida, nunca negativo. A sobra vale no serviço em vigor no mês que a recebe (6.98.6).
 */
export async function lerContaDasCotas(c: Consulta, unidadeId: string) {
  // nada antes da primeira cota que passa sobra muda a conta; e só o serviço que alguém adapta precisa perguntar qual está em vigor (os outros são eles mesmos)
  const { rows: cotas } = await c.query<CotaNaConta>(
    `select c.servico_id as "servicoId", to_char(c.mes, 'YYYY-MM') as mes, c.quantidade, c.prioridade, c.acumula,
            v.vale, sa.id as "valeSeguinte", sa.nome as servico, sa.cor, sa.ativo
       from cota c join servico s on s.id = c.servico_id
       cross join lateral (select exists (select 1 from servico x where x.adapta_id = c.servico_id) as ha) ad
       -- 6.211: a chave da cota: o fixo da cadeia da unidade (o JES de cima e o da escala são o mesmo serviço) ou o serviço em vigor
       cross join lateral (select ${fixoDaCadeiaSql('c.servico_id', 'c.unidade_id')} as fixo) fx
       cross join lateral (select coalesce(fx.fixo, case when ad.ha then servico_em_vigor(c.servico_id, c.unidade_id, c.mes) else c.servico_id end) as vale,
                                  coalesce(fx.fixo, case when ad.ha then servico_em_vigor(c.servico_id, c.unidade_id, (c.mes + interval '1 month')::date) else c.servico_id end) as seguinte) v
       join servico sa on sa.id = v.seguinte
      where c.unidade_id = $1 and c.mes >= (select min(y.mes) from cota y where y.unidade_id = $1 and y.acumula)
      order by c.mes, c.prioridade, s.nome`,
    [unidadeId],
  );
  const contagem = new Map<string, number>();
  if (cotas.length) {
    const { rows } = await c.query<{ servico_id: string; mes: string; n: number }>(
      // as alocações contam no serviço da chave: as do JES de cima e as do da escala somam no mesmo (6.211); o serviço que não é fixo conta no próprio, como sempre
      // agrupa primeiro por serviço e mês e só então calcula o serviço da chave de cada par (a contagem não roda a consulta da cadeia por alocação)
      `select k.servico_id, x.mes, sum(x.n)::int as n
         from (select a.servico_id, to_char(a.data, 'YYYY-MM') as mes, count(*)::int as n from alocacao a where a.unidade_id = $1 and a.data >= $3::date group by 1, 2) x
         cross join lateral (select ${contaComoSql('x.servico_id', '$1::uuid')} as servico_id) k
        where k.servico_id = any($2::uuid[]) group by 1, 2`,
      [unidadeId, [...new Set(cotas.flatMap((x) => [x.vale, x.valeSeguinte]))], mesParaData(cotas[0]!.mes)],
    );
    for (const r of rows) contagem.set(`${r.servico_id}|${r.mes}`, r.n);
  }
  const escalados = (servicoId: string, mes: string) => contagem.get(`${servicoId}|${mes}`) ?? 0;

  const porMes = new Map<string, Map<string, SobraDaCota>>();
  /** As sobras que o mês recebe, pelo serviço em vigor nele; só as maiores que zero e de serviço ativo (a cota de serviço desativado é recusada, RN-35). */
  function sobras(mes: string): Map<string, SobraDaCota> {
    const pronta = porMes.get(mes);
    if (pronta) return pronta;
    const recebidas = new Map<string, SobraDaCota>();
    porMes.set(mes, recebidas);
    // antes da primeira cota não há o que receber: a volta no tempo para aqui
    if (!cotas.length || mes <= cotas[0]!.mes) return recebidas;
    const anterior = somarMeses(mes, -1);
    for (const x of cotas) {
      if (x.mes !== anterior || !x.acumula || !x.ativo) continue;
      const quantidade = Math.max(0, x.quantidade - Math.max(0, escalados(x.vale, anterior) - (sobras(anterior).get(x.vale)?.quantidade ?? 0)));
      // duas cotas do mês anterior que dão no mesmo serviço de agora somam as sobras (6.178.1); o resto (a cota de origem e a prioridade) é o da primeira, a de maior prioridade
      const antes = recebidas.get(x.valeSeguinte);
      if (antes) antes.quantidade += quantidade;
      else if (quantidade > 0) recebidas.set(x.valeSeguinte, { quantidade, mes: anterior, servicoId: x.servicoId, servico: x.servico, cor: x.cor, prioridade: x.prioridade });
    }
    return recebidas;
  }

  /** A cota própria do mês que vale no serviço (a do próprio serviço pedido primeiro). */
  const cotaDe = (vale: string, mes: string, preferida?: string) => {
    const doMes = cotas.filter((x) => x.mes === mes && x.vale === vale);
    return doMes.find((x) => x.servicoId === (preferida ?? vale)) ?? doMes[0];
  };

  /**
   * Quanto o mês precisa receber de sobra para o que já está escalado nele e nos seguintes caber: o que passa da cota dele, somado ao que o mês de depois precisa dele. O mês sem cota (ou cuja cota não
   * acumula) não passa nada adiante, e a cadeia para nele.
   */
  function precisa(vale: string, mes: string): number {
    const propria = cotaDe(vale, mes);
    const adiante = propria?.acumula && propria.ativo ? Math.min(precisa(propria.valeSeguinte, somarMeses(mes, 1)), propria.quantidade) : 0;
    return Math.max(0, escalados(vale, mes) - (propria?.quantidade ?? 0) + adiante);
  }

  /**
   * O que os meses seguintes já usaram da sobra da cota própria deste mês. `usada` é o que não resta mais aqui: as telas descontam e a trava não deixa escalar. `limite` é o máximo de escalados no mês
   * que ainda deixa aos seguintes o que eles usaram (o disponível menos o usado); nulo quando nada foi usado. A sobra para o seguinte soma as cotas que passam para o mesmo serviço (decisão F): só
   * desconta desta o que as outras não cobrem.
   */
  function doSeguinte(vale: string, mes: string, preferida?: string): { limite: number | null; usada: number } {
    const nada = { limite: null, usada: 0 };
    const propria = cotaDe(vale, mes, preferida);
    // o serviço desativado não passa sobra (`sobras`): não há o que proteger
    if (!propria?.acumula || !propria.ativo) return nada;
    const recebida = sobras(mes).get(vale)?.quantidade ?? 0;
    const resta = Math.max(0, propria.quantidade - Math.max(0, escalados(vale, mes) - recebida));
    if (resta === 0) return nada;
    const seguinte = somarMeses(mes, 1);
    const outras = (sobras(seguinte).get(propria.valeSeguinte)?.quantidade ?? 0) - resta;
    const usada = Math.max(0, Math.min(resta, precisa(propria.valeSeguinte, seguinte) - outras));
    return usada === 0 ? nada : { limite: propria.quantidade + recebida - usada, usada };
  }

  return { sobras, doSeguinte };
}

/** O serviço que vale para a unidade no mês no lugar deste (6.98.6) e, nos fixos, o da cadeia da unidade que conta como ele (6.211): a chave da cota. */
const servicoEmVigor = chaveDaCota;

/**
 * As sobras que entram no mês `mes` (RN-143), pelo serviço em vigor nele. Com `servicoId`, só a do serviço em vigor desse serviço.
 */
export async function sobrasDoMesAnterior(c: Consulta, unidadeId: string, mes: string, servicoId?: string): Promise<Map<string, SobraDaCota>> {
  const sobras = (await lerContaDasCotas(c, unidadeId)).sobras(mes);
  if (servicoId === undefined) return sobras;
  const vale = await servicoEmVigor(c, unidadeId, servicoId, mes);
  const dele = sobras.get(vale);
  return new Map(dele ? [[vale, dele]] : []);
}

/** Os dias de cada cota, em ordem de data. */
export async function diasDasCotas(c: Consulta, cotaIds: string[]): Promise<Map<string, DiaDaCota[]>> {
  const porCota = new Map<string, DiaDaCota[]>();
  if (!cotaIds.length) return porCota;
  const { rows } = await c.query<{ cota_id: string; data: string; minimo: number; maximo: number | null }>(
    "select cota_id, to_char(data, 'YYYY-MM-DD') as data, minimo, maximo from cota_dia where cota_id = any($1::uuid[]) order by data",
    [cotaIds],
  );
  for (const r of rows) porCota.set(r.cota_id, [...(porCota.get(r.cota_id) ?? []), { data: r.data, minimo: r.minimo, maximo: r.maximo }]);
  return porCota;
}

/** A cota que o serviço tem no mês (6.98.6: casa pelo serviço que vale para a unidade no mês, a do próprio serviço pedido primeiro): o id e a quantidade recebida, sem a sobra. */
async function cotaRecebida(c: Consulta, unidadeId: string, servicoId: string, mes: string): Promise<{ id: string; quantidade: number; servicoId: string } | undefined> {
  const linha = (
    await c.query<{ id: string | null; quantidade: number | null; servicoId: string | null }>(
      // 6.211: duas cotas na mesma chave (dado de antes da regra nova) somam; o id e o serviço são os da do próprio serviço pedido, ou da de maior prioridade
      `select (array_agg(id order by (servico_id = $2) desc, prioridade, id::text))[1] as id, sum(quantidade)::int as quantidade, (array_agg(servico_id order by (servico_id = $2) desc, prioridade, id::text))[1] as "servicoId"
         from cota where unidade_id = $1 and mes = $3::date and ${chaveDaCotaSql('servico_id', '$1', '$3::date')} = ${chaveDaCotaSql('$2', '$1', '$3::date')}`,
      [unidadeId, servicoId, mesParaData(mes)],
    )
  ).rows[0];
  return linha?.id ? { id: linha.id, quantidade: linha.quantidade ?? 0, servicoId: linha.servicoId! } : undefined;
}

/** A sobra que o serviço recebe no mês e o que os meses seguintes já usaram da sobra dele (6.200), numa leitura só. */
export async function contaDoServico(c: Consulta, unidadeId: string, servicoId: string, mes: string, preferida: string = servicoId): Promise<{ sobra: number; limite: number | null; usada: number }> {
  const conta = await lerContaDasCotas(c, unidadeId);
  const vale = await servicoEmVigor(c, unidadeId, servicoId, mes);
  return { sobra: conta.sobras(mes).get(vale)?.quantidade ?? 0, ...conta.doSeguinte(vale, mes, preferida) };
}

/**
 * A cota do serviço no mês (uma só por unidade, mês e serviço), com os dias; `quantidade` é o disponível (a recebida mais a sobra do mês anterior, 6.178). Sem cota no mês e com sobra, a cota
 * não tem id e só a sobra vale; sem cota e sem sobra, null.
 */
export async function cotaDoServico(c: Consulta, unidadeId: string, servicoId: string, mes: string): Promise<CotaDoServico | null> {
  const cota = await cotaRecebida(c, unidadeId, servicoId, mes);
  const { sobra, limite, usada } = await contaDoServico(c, unidadeId, servicoId, mes, cota?.servicoId);
  if (!cota) return sobra > 0 ? { id: null, quantidade: sobra, dias: [], limiteDoSeguinte: null, usadaPeloSeguinte: 0 } : null;
  return { id: cota.id, quantidade: cota.quantidade + sobra, dias: (await diasDasCotas(c, [cota.id])).get(cota.id) ?? [], limiteDoSeguinte: limite, usadaPeloSeguinte: usada };
}

/** Quantos já estão escalados em cada serviço no mês, e em cada dia (as alocações da unidade, também as do serviço sem escala). */
export async function escaladosDosServicos(c: Consulta, unidadeId: string, servicoIds: string[], mes: string): Promise<Map<string, { total: number; porDia: Record<string, number> }>> {
  const resultado = new Map<string, { total: number; porDia: Record<string, number> }>();
  if (!servicoIds.length) return resultado;
  // 6.211: cada serviço pedido conta as alocações do serviço da chave dele (as do JES de cima e as do da escala somam); o que não é fixo conta só no próprio
  const { rows } = await c.query<{ servico_id: string; data: string; n: number }>(
    `select p.id as servico_id, to_char(x.data, 'YYYY-MM-DD') as data, sum(x.n)::int as n
       from unnest($2::uuid[]) as p(id)
       cross join lateral (select ${contaComoSql('p.id', '$1::uuid')} as chave) pc
       cross join (select a.servico_id, a.data, count(*)::int as n from alocacao a
                    where a.unidade_id = $1 and a.data >= $3::date and a.data < ($3::date + interval '1 month') group by 1, 2) x
       cross join lateral (select ${contaComoSql('x.servico_id', '$1::uuid')} as chave) xc
      where xc.chave = pc.chave
      group by p.id, x.data`,
    [unidadeId, servicoIds, mesParaData(mes)],
  );
  for (const r of rows) {
    const x = resultado.get(r.servico_id) ?? { total: 0, porDia: {} };
    x.total += r.n;
    x.porDia[r.data] = r.n;
    resultado.set(r.servico_id, x);
  }
  return resultado;
}

const ddmm = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;

/** Por que a cota não deixa pôr mais um militar (6.147): sem cota cadastrada no mês, uma das razões do motor (dia sem cota, esgotada, máximo do dia, reservada para os dias com meta) ou a sobra que o mês seguinte já usou (6.178.1). */
export type MotivoDaCota = 'sem_cota' | MotivoDoMotor | 'sobra_usada';

/** O que o "Desfazer" precisa da recusa da cota: o serviço, o mês, o motivo e o dia. */
export type RecusaParaDesfazer = { servico: string; mes: string; motivo: MotivoDaCota; data: string };

/**
 * A frase do "Desfazer" que passaria da cota (6.81, 6.147): uma para cada motivo, dizendo o que fazer. O serviço entra com o nome, o mês por extenso e, no máximo do dia, o dia (dd/mm).
 */
export function fraseDoDesfazer(e: RecusaParaDesfazer): string {
  const mes = mesPorExtenso(e.mes);
  if (e.motivo === 'sem_cota') return `Não dá para desfazer: não há cota de ${e.servico} em ${mes}. Cadastre a cota na tela Cotas.`;
  if (e.motivo === 'sem_cota_no_dia') return `Não dá para desfazer: ${e.servico} está sem cota em ${ddmm(e.data)}.`;
  if (e.motivo === 'esgotada') return `Não dá para desfazer: a cota de ${e.servico} em ${mes} acabou. Aumente a cota na tela Cotas.`;
  if (e.motivo === 'maximo_do_dia') return `Não dá para desfazer: ${e.servico} já tem o máximo da cota em ${ddmm(e.data)}. Aumente o máximo desse dia na tela Cotas.`;
  if (e.motivo === 'sobra_usada') return `Não dá para desfazer: o que sobrou de ${e.servico} em ${mes} já foi escalado em ${mesPorExtenso(somarMeses(e.mes, 1))}. Aumente a cota de ${mes} na tela Cotas.`;
  return `Não dá para desfazer: o que resta da cota de ${e.servico} está guardado para as reservas dos dias. Aumente a cota na tela Cotas.`;
}

/**
 * A frase da recusa de pôr mais um militar neste serviço neste dia, ou null se cabe. Sem cota do serviço no mês vale cota zero (6.72.1): o escalante não cria
 * cota do nada, o caminho é cadastrá-la na tela Cotas. Só se chama para serviço PJES ou diária. `nomeDoServico` entra nas frases.
 */
export async function recusaDaCota(c: Consulta, d: { unidadeId: string; servicoId: string; nomeDoServico: string; data: string }): Promise<string | null> {
  return (await recusaDaCotaComMotivo(c, d))?.frase ?? null;
}

/** A mesma recusa, com o motivo (6.147): quem desfaz uma remoção troca a frase do escalar pela do desfazer, que depende do motivo. */
export async function recusaDaCotaComMotivo(c: Consulta, d: { unidadeId: string; servicoId: string; nomeDoServico: string; data: string }): Promise<{ frase: string; motivo: MotivoDaCota } | null> {
  const mes = d.data.slice(0, 7);
  const cota = await cotaDoServico(c, d.unidadeId, d.servicoId, mes);
  const escalados = cota ? ((await escaladosDosServicos(c, d.unidadeId, [d.servicoId], mes)).get(d.servicoId) ?? { total: 0, porDia: {} }) : { total: 0, porDia: {} };
  const motivo = motivoPelaCota(cota, escalados, d);
  return motivo ? { frase: fraseDaRecusa(motivo, d), motivo } : null;
}

/** O motivo da recusa pela cota e pela contagem já lidas, ou null se cabe. */
export function motivoPelaCota(cota: CotaDoServico | null, escalados: { total: number; porDia: Record<string, number> }, d: { data: string }): MotivoDaCota | null {
  if (!cota) return 'sem_cota';
  const doMotor = conferirCota({ quantidade: cota.quantidade, dias: cota.dias, escaladosNoMes: escalados.total, escaladosPorDia: escalados.porDia, data: d.data });
  if (doMotor) return doMotor;
  // 6.178.1: depois do motor, que tem a palavra primeiro; este limite protege a sobra que o mês seguinte já usou
  return cota.limiteDoSeguinte !== null && escalados.total + 1 > cota.limiteDoSeguinte ? 'sobra_usada' : null;
}

/** A frase de cada motivo, ao escalar. */
export function fraseDaRecusa(motivo: MotivoDaCota, d: { nomeDoServico: string; data: string }): string {
  const mes = mesPorExtenso(d.data.slice(0, 7));
  if (motivo === 'sem_cota') return `Não há cota de ${d.nomeDoServico} em ${mes}. Cadastre na tela Cotas.`;
  if (motivo === 'sem_cota_no_dia') return `${d.nomeDoServico} está sem cota em ${ddmm(d.data)}.`;
  if (motivo === 'esgotada') return `A cota de ${d.nomeDoServico} em ${mes} acabou. Para escalar mais, aumente a cota na tela Cotas.`;
  if (motivo === 'maximo_do_dia') return `${d.nomeDoServico} já tem o máximo da cota em ${ddmm(d.data)}.`;
  if (motivo === 'sobra_usada') return `O que sobrou de ${d.nomeDoServico} em ${mes} já foi escalado em ${mesPorExtenso(somarMeses(d.data.slice(0, 7), 1))}. Para escalar mais, aumente a cota de ${mes} na tela Cotas.`;
  return `O que resta da cota de ${d.nomeDoServico} está guardado para as reservas dos dias. Para escalar mais, aumente a cota na tela Cotas.`;
}

/** A mesma conferência sobre a cota e a contagem já lidas (o mapa do lote, 6.84, confere o mês inteiro lendo a cota uma vez só). */
export function frasePelaCota(cota: CotaDoServico | null, escalados: { total: number; porDia: Record<string, number> }, d: { nomeDoServico: string; data: string }): string | null {
  const motivo = motivoPelaCota(cota, escalados, d);
  return motivo ? fraseDaRecusa(motivo, d) : null;
}
