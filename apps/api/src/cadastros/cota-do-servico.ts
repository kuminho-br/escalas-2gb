// A cota de um serviço PJES ou diária num mês, lida do banco para conferir se cabe mais um militar (6.72). A regra em si é `conferirCota`, do motor; aqui só se
// contam os escalados (as alocações do serviço no mês lançadas pela unidade, com escala ou sem ela (6.106): a mesma contagem das "distribuídas" da tela Cotas) e se escrevem as frases.
import { mesParaData, mesPorExtenso, somarMeses, type DiaDaCota } from 'contratos';
import { conferirCota, type RecusaDaCota as MotivoDoMotor } from 'dominio';
import type { Consulta } from '../banco/banco.ts';

/**
 * `id` é nulo quando o mês não tem cota do serviço e só a sobra do mês anterior vale (6.178); `quantidade` é o disponível: a recebida mais a sobra. `limiteDoSeguinte` (6.178.1) é o máximo de escalados
 * no mês que ainda deixa ao mês seguinte o que ele já usou da sobra desta cota; nulo quando o seguinte não usou nada dela (sem cota no mês, cota que não acumula, sem sobra própria ou sobra intacta).
 */
export type CotaDoServico = { id: string | null; quantidade: number; dias: DiaDaCota[]; limiteDoSeguinte: number | null };

/** O que sobrou da cota do mês anterior e entra no mês: `mes` é o mês anterior (`aaaa-mm`), `servicoId` e `prioridade` são os da cota dele, e `servico` e `cor` são os do serviço em vigor no mês (6.178.1). */
export type SobraDaCota = { quantidade: number; mes: string; servicoId: string; servico: string; cor: string; prioridade: number };

/**
 * As sobras que entram no mês `mes` (RN-143): a cota do mês anterior com a opção "Acumula" ligada deixa o que faltou escalar (a quantidade recebida menos as alocações do mês anterior, pelo
 * serviço que valia naquele mês), nunca negativa e sem encadear (a sobra que o mês anterior recebeu não passa adiante). A chave do mapa é o serviço em vigor em `mes`, onde a sobra vale (6.98.6);
 * só entram as sobras maiores que zero e de serviço ativo (a cota de serviço desativado é recusada, RN-35). Com `servicoId`, só a do serviço em vigor desse serviço (a trava lê uma sobra por vez).
 */
export async function sobrasDoMesAnterior(c: Consulta, unidadeId: string, mes: string, servicoId?: string): Promise<Map<string, SobraDaCota>> {
  const anterior = somarMeses(mes, -1);
  const { rows } = await c.query<{ servico_id: string; quantidade: number; prioridade: number; servico: string; cor: string; vale_antes: string; vale_agora: string }>(
    `select c.servico_id, c.quantidade, c.prioridade, sa.nome as servico, sa.cor,
            servico_em_vigor(c.servico_id, c.unidade_id, c.mes) as vale_antes, servico_em_vigor(c.servico_id, c.unidade_id, $3::date) as vale_agora
       from cota c join servico s on s.id = c.servico_id
       join servico sa on sa.id = servico_em_vigor(c.servico_id, c.unidade_id, $3::date) and sa.ativo
      where c.unidade_id = $1 and c.mes = $2::date and c.acumula
        and ($4::uuid is null or servico_em_vigor(c.servico_id, c.unidade_id, $3::date) = servico_em_vigor($4::uuid, c.unidade_id, $3::date))
      order by c.prioridade, s.nome`,
    [unidadeId, mesParaData(anterior), mesParaData(mes), servicoId ?? null],
  );
  const sobras = new Map<string, SobraDaCota>();
  if (!rows.length) return sobras;
  const escalados = await escaladosDosServicos(c, unidadeId, [...new Set(rows.map((r) => r.vale_antes))], anterior);
  for (const r of rows) {
    const quantidade = Math.max(0, r.quantidade - (escalados.get(r.vale_antes)?.total ?? 0));
    // duas cotas do mês anterior que dão no mesmo serviço de agora somam as sobras (6.178.1); o resto (a cota de origem e a prioridade) é o da primeira, a de maior prioridade
    const antes = sobras.get(r.vale_agora);
    if (antes) antes.quantidade += quantidade;
    else if (quantidade > 0) sobras.set(r.vale_agora, { quantidade, mes: anterior, servicoId: r.servico_id, servico: r.servico, cor: r.cor, prioridade: r.prioridade });
  }
  return sobras;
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
async function cotaRecebida(c: Consulta, unidadeId: string, servicoId: string, mes: string): Promise<{ id: string; quantidade: number } | undefined> {
  return (
    await c.query<{ id: string; quantidade: number }>(
      'select id, quantidade from cota where unidade_id = $1 and mes = $3::date and servico_em_vigor(servico_id, $1, $3::date) = servico_em_vigor($2, $1, $3::date) order by (servico_id = $2) desc limit 1',
      [unidadeId, servicoId, mesParaData(mes)],
    )
  ).rows[0];
}

/**
 * O limite de escalados no mês `mes` que ainda deixa ao mês seguinte o que ele já usou da sobra (6.178.1, RN-143): a sobra é calculada na hora, e escalar mais no mês a diminui; sem este limite o seguinte
 * passaria do total sem aviso. É `escalados + max(0, sobra para o seguinte − o que o seguinte já usou dela)`, e o que o seguinte usou é o que escalou além da cota que recebeu (nunca abaixo de zero). Nulo
 * quando não há sobra a proteger: a cota do mês não acumula, não tem sobra própria (a recebida menos os escalados, ou a linha só da sobra, que não passa nada adiante) ou o seguinte não a usou.
 */
async function limiteDoSeguinte(c: Consulta, unidadeId: string, servicoId: string, mes: string): Promise<number | null> {
  const seguinte = somarMeses(mes, 1);
  const sobra = [...(await sobrasDoMesAnterior(c, unidadeId, seguinte, servicoId)).values()][0]?.quantidade ?? 0;
  if (sobra <= 0) return null;
  // uma consulta só (o mapa do lote da Grade tem teto de consultas): o que o seguinte escalou no serviço em vigor nele, o que recebeu e o que este mês já escalou
  const { rows } = await c.query<{ do_seguinte: number; recebida: number; do_mes: number; propria: number | null; acumula: boolean | null }>(
    `select (select count(*)::int from alocacao a where a.unidade_id = $1 and a.servico_id = v.vale and a.data >= $3::date and a.data < ($3::date + interval '1 month')) as do_seguinte,
            coalesce((select x.quantidade from cota x where x.unidade_id = $1 and x.mes = $3::date and servico_em_vigor(x.servico_id, $1, $3::date) = v.vale order by (x.servico_id = $2) desc limit 1), 0)::int as recebida,
            (select count(*)::int from alocacao a where a.unidade_id = $1 and a.servico_id = $2 and a.data >= $4::date and a.data < ($4::date + interval '1 month')) as do_mes,
            m.quantidade as propria, m.acumula
       from (select servico_em_vigor($2, $1, $3::date) as vale) v
       left join lateral (select x.quantidade, x.acumula from cota x where x.unidade_id = $1 and x.mes = $4::date and servico_em_vigor(x.servico_id, $1, $4::date) = servico_em_vigor($2, $1, $4::date) order by (x.servico_id = $2) desc limit 1) m on true`,
    [unidadeId, servicoId, mesParaData(seguinte), mesParaData(mes)],
  );
  const { do_seguinte, recebida, do_mes, propria, acumula } = rows[0]!;
  // a sobra do seguinte soma as cotas do mês que passam para o mesmo serviço (decisão F), mas escalar este serviço só diminui a da cota dele: sem cota que acumule e sem sobra própria, nada a proteger
  if (!acumula || (propria ?? 0) - do_mes <= 0) return null;
  const usado = Math.max(0, do_seguinte - recebida);
  return usado === 0 ? null : do_mes + Math.max(0, sobra - usado);
}

/**
 * A cota do serviço no mês (uma só por unidade, mês e serviço), com os dias; `quantidade` é o disponível (a recebida mais a sobra do mês anterior, 6.178). Sem cota no mês e com sobra, a cota
 * não tem id e só a sobra vale; sem cota e sem sobra, null.
 */
export async function cotaDoServico(c: Consulta, unidadeId: string, servicoId: string, mes: string): Promise<CotaDoServico | null> {
  const cota = await cotaRecebida(c, unidadeId, servicoId, mes);
  const sobra = [...(await sobrasDoMesAnterior(c, unidadeId, mes, servicoId)).values()][0]?.quantidade ?? 0;
  if (!cota) return sobra > 0 ? { id: null, quantidade: sobra, dias: [], limiteDoSeguinte: null } : null;
  return { ...cota, quantidade: cota.quantidade + sobra, dias: (await diasDasCotas(c, [cota.id])).get(cota.id) ?? [], limiteDoSeguinte: await limiteDoSeguinte(c, unidadeId, servicoId, mes) };
}

/** Quantos já estão escalados em cada serviço no mês, e em cada dia (as alocações da unidade, também as do serviço sem escala). */
export async function escaladosDosServicos(c: Consulta, unidadeId: string, servicoIds: string[], mes: string): Promise<Map<string, { total: number; porDia: Record<string, number> }>> {
  const resultado = new Map<string, { total: number; porDia: Record<string, number> }>();
  if (!servicoIds.length) return resultado;
  const { rows } = await c.query<{ servico_id: string; data: string; n: number }>(
    `select a.servico_id, to_char(a.data, 'YYYY-MM-DD') as data, count(*)::int as n
       from alocacao a
      where a.unidade_id = $1 and a.servico_id = any($2::uuid[]) and a.data >= $3::date and a.data < ($3::date + interval '1 month')
      group by a.servico_id, a.data`,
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

/** Por que a cota não deixa pôr mais um militar (6.147): sem cota cadastrada no mês, uma das razões do motor (esgotada, máximo do dia, reservada para os dias com meta) ou a sobra que o mês seguinte já usou (6.178.1). */
export type MotivoDaCota = 'sem_cota' | MotivoDoMotor | 'sobra_usada';

/** O que o "Desfazer" precisa da recusa da cota: o serviço, o mês, o motivo e o dia. */
export type RecusaParaDesfazer = { servico: string; mes: string; motivo: MotivoDaCota; data: string };

/**
 * A frase do "Desfazer" que passaria da cota (6.81, 6.147): uma para cada motivo, dizendo o que fazer. O serviço entra com o nome, o mês por extenso e, no máximo do dia, o dia (dd/mm).
 */
export function fraseDoDesfazer(e: RecusaParaDesfazer): string {
  const mes = mesPorExtenso(e.mes);
  if (e.motivo === 'sem_cota') return `Não dá para desfazer: não há cota de ${e.servico} em ${mes}. Cadastre a cota na tela Cotas.`;
  if (e.motivo === 'esgotada') return `Não dá para desfazer: a cota de ${e.servico} em ${mes} acabou. Aumente a cota na tela Cotas.`;
  if (e.motivo === 'maximo_do_dia') return `Não dá para desfazer: ${e.servico} já tem o máximo da cota em ${ddmm(e.data)}. Aumente o máximo desse dia na tela Cotas.`;
  if (e.motivo === 'sobra_usada') return `Não dá para desfazer: o que sobrou de ${e.servico} em ${mes} já foi escalado em ${mesPorExtenso(somarMeses(e.mes, 1))}. Aumente a cota de ${mes} na tela Cotas.`;
  return `Não dá para desfazer: o que resta da cota de ${e.servico} está reservado para os dias com meta. Aumente a cota na tela Cotas.`;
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
  if (motivo === 'esgotada') return `A cota de ${d.nomeDoServico} em ${mes} acabou. Para escalar mais, aumente a cota na tela Cotas.`;
  if (motivo === 'maximo_do_dia') return `${d.nomeDoServico} já tem o máximo da cota em ${ddmm(d.data)}.`;
  if (motivo === 'sobra_usada') return `O que sobrou de ${d.nomeDoServico} em ${mes} já foi escalado em ${mesPorExtenso(somarMeses(d.data.slice(0, 7), 1))}. Para escalar mais, aumente a cota de ${mes} na tela Cotas.`;
  return `O que resta da cota de ${d.nomeDoServico} está reservado para os dias com meta. Para escalar mais, aumente a cota na tela Cotas.`;
}

/** A mesma conferência sobre a cota e a contagem já lidas (o mapa do lote, 6.84, confere o mês inteiro lendo a cota uma vez só). */
export function frasePelaCota(cota: CotaDoServico | null, escalados: { total: number; porDia: Record<string, number> }, d: { nomeDoServico: string; data: string }): string | null {
  const motivo = motivoPelaCota(cota, escalados, d);
  return motivo ? fraseDaRecusa(motivo, d) : null;
}
