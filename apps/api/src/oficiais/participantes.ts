// Quem pode participar da escala dos oficiais num mês (o elegível): militar dos quadros QOC e QOA (pelo período) com situação que deixa escalar e
// rastreio na unidade (ou abaixo dela) em algum dia do mês, ou o oficial de outra unidade que o gestor trouxe por vínculo (6.313.2, externos.ts). A presença vem do motor (`diasPresentes`). Quem participa de fato é o elegível que o
// gestor marcou (`marcadosDoMes`).
import { diasPresentes } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { hojeRecife } from '../datas.ts';
import { QUADROS_DE_OFICIAL_EM_SQL } from '../escala/quadros-da-escala.ts';

export interface AfastamentoDoMes {
  inicio: string;
  fim: string;
  tipo: string;
}

export interface Participante {
  militarId: string;
  matricula: string;
  posto: string;
  /** Menor = posto mais alto (o motor ordena do menor para o maior). */
  postoOrdem: number;
  nomeGuerra: string;
  antiguidade: number | null;
  voluntarioPjes: boolean;
  quadro: 'QOC' | 'QOA';
  lotacao: string;
  afastamentos: AfastamentoDoMes[];
  dias: number;
}

/** 'CAP BM' -> 'CAP': o texto das telas não carrega o "BM". */
export const postoCurto = (sigla: string) => sigla.replace(/\s*BM$/i, '');

export function limitesDoMes(mes: string): { inicio: string; fim: string } {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { inicio: `${mes}-01`, fim: `${mes}-${String(ultimo).padStart(2, '0')}` };
}

/** Afastamentos que tocam o mês, por militar. */
export async function afastamentosDoMes(c: Consulta, ids: string[], mes: string): Promise<Map<string, AfastamentoDoMes[]>> {
  const { inicio, fim } = limitesDoMes(mes);
  const mapa = new Map<string, AfastamentoDoMes[]>();
  if (ids.length === 0) return mapa;
  const { rows } = await c.query<{ militar_id: string; inicio: string; fim: string; tipo: string }>(
    `select a.militar_id, to_char(a.inicio, 'YYYY-MM-DD') as inicio, to_char(a.fim, 'YYYY-MM-DD') as fim, t.nome as tipo
       from afastamento a join tipo_afastamento t on t.id = a.tipo_afastamento_id
      where a.militar_id = any($1::uuid[]) and a.inicio <= $3::date and a.fim >= $2::date
      order by a.inicio`,
    [ids, inicio, fim],
  );
  for (const r of rows) mapa.set(r.militar_id, [...(mapa.get(r.militar_id) ?? []), { inicio: r.inicio, fim: r.fim, tipo: r.tipo }]);
  return mapa;
}

type Rastreio = { militar_id: string; desde: string; ate: string | null; unidade_id: string; sigla: string; quadro: 'QOC' | 'QOA' };

/**
 * Os períodos de quadro QOC ou QOA, com situação que deixa escalar, que tocam o mês: os lotados na unidade ou abaixo dela (`unidadeId`) ou, para os oficiais trazidos de fora, de qualquer unidade (`militarIds`).
 */
async function rastreiosDosOficiais(c: Consulta, inicio: string, fim: string, alvo: { unidadeId: string } | { militarIds: string[] }): Promise<Rastreio[]> {
  const daUnidade = 'unidadeId' in alvo;
  const { rows } = await c.query<Rastreio>(
    `select r.militar_id, to_char(r.desde, 'YYYY-MM-DD') as desde, to_char(r.ate, 'YYYY-MM-DD') as ate, un.id as unidade_id, un.sigla, q.sigla as quadro
       from rastreio r
       join unidade un on un.id = r.unidade_id
       ${daUnidade ? 'join unidade alvo on alvo.id = $3' : ''}
       join quadro q on q.id = r.quadro_id and q.sigla in (${QUADROS_DE_OFICIAL_EM_SQL})
       join situacao_militar sm on sm.id = r.situacao_id and sm.escalavel
      where ${daUnidade ? 'un.caminho <@ alvo.caminho' : 'r.militar_id = any($3::uuid[])'} and r.desde <= $2::date and (r.ate is null or r.ate >= $1::date)
      order by r.desde`,
    [inicio, fim, daUnidade ? alvo.unidadeId : alvo.militarIds],
  );
  return rows;
}

/**
 * Os elegíveis do mês (AAAA-MM), sem ordem definida: quem ordena é `ordemDeEscolha`. É elegível quem tem, na unidade ou abaixo dela, período com quadro QOC ou QOA e situação que deixa escalar;
 * só os dias desses períodos contam (o quadro e a situação valem por período). Mais, 6.313.2: os oficiais de outras unidades que o gestor trouxe para a escala (`escalaId`, `oficiais_externo`) com vínculo que
 * toca o mês; a presença deles são os dias do vínculo dentro do mês (junto com os dias de lotação na unidade, se virarem da casa no meio do mês: cada dia conta uma vez só). `escalaId` null: só os da casa.
 */
export async function elegiveisDoMes(c: Consulta, unidadeId: string, mes: string, escalaId: string | null): Promise<Participante[]> {
  const { inicio, fim } = limitesDoMes(mes);
  const dacasa = await rastreiosDosOficiais(c, inicio, fim, { unidadeId });
  const vinculos = escalaId
    ? (
        await c.query<{ militar_id: string; desde: string; ate: string | null }>(
          `select militar_id, to_char(desde, 'YYYY-MM-DD') as desde, to_char(ate, 'YYYY-MM-DD') as ate from oficiais_externo
            where escala_id = $1 and desde <= $3::date and (ate is null or ate >= $2::date)`,
          [escalaId, inicio, fim],
        )
      ).rows
    : [];
  // o oficial trazido só vale nos dias do vínculo em que ainda é oficial em situação de ser escalado (a regra única, o QOC ou o QOA): a presença é o vínculo cortado pelos períodos dele; sem nenhum dia, não entra
  const deFora = vinculos.length ? await rastreiosDosOficiais(c, inicio, fim, { militarIds: [...new Set(vinculos.map((v) => v.militar_id))] }) : [];
  const diasDoVinculo = new Map<string, { desde: string; ate: string | null }[]>();
  for (const v of vinculos) {
    for (const r of deFora.filter((x) => x.militar_id === v.militar_id)) {
      const desde = v.desde > r.desde ? v.desde : r.desde;
      const ate = v.ate === null ? r.ate : r.ate === null ? v.ate : v.ate < r.ate ? v.ate : r.ate;
      if (ate === null || desde <= ate) diasDoVinculo.set(v.militar_id, [...(diasDoVinculo.get(v.militar_id) ?? []), { desde, ate }]);
    }
  }
  const rastreios = [...dacasa, ...deFora.filter((r) => diasDoVinculo.has(r.militar_id) && !dacasa.some((d) => d.militar_id === r.militar_id && d.desde === r.desde && d.unidade_id === r.unidade_id))].sort((a, b) => a.desde.localeCompare(b.desde));
  if (rastreios.length === 0) return [];
  const ids = [...new Set(rastreios.map((r) => r.militar_id))];
  const { rows: militares } = await c.query<{ id: string; matricula: string; posto: string; posto_ordem: number; nome_guerra: string; antiguidade: number | null; voluntario_pjes: boolean }>(
    `select m.id, m.matricula, p.sigla as posto, -p.ordem as posto_ordem, m.nome_guerra, m.antiguidade, m.voluntario_pjes
       from militar m join posto_grad p on p.id = m.posto_grad_id where m.id = any($1::uuid[])`,
    [ids],
  );
  const afast = await afastamentosDoMes(c, ids, mes);
  // a lotação de cada oficial pelo rótulo da 6.92 (a do último período do mês), lida de uma vez
  const rotulos = await rotuloDaLotacao(c, rastreios.map((r) => r.unidade_id), hojeRecife());
  return militares.map((m) => {
    const periodos = rastreios.filter((r) => r.militar_id === m.id);
    const afastamentos = afast.get(m.id) ?? [];
    // a presença: os períodos de lotação na unidade e os dias do vínculo em que ele é oficial escalável; um dia nos dois conta uma vez
    const presenca = [...dacasa.filter((r) => r.militar_id === m.id), ...(diasDoVinculo.get(m.id) ?? [])];
    return {
      militarId: m.id,
      matricula: m.matricula,
      posto: postoCurto(m.posto),
      postoOrdem: m.posto_ordem,
      nomeGuerra: m.nome_guerra,
      antiguidade: m.antiguidade,
      voluntarioPjes: m.voluntario_pjes,
      quadro: periodos.at(-1)!.quadro,
      lotacao: rotulos.get(periodos.at(-1)!.unidade_id) ?? periodos.at(-1)!.sigla,
      afastamentos,
      dias: diasPresentes(mes, presenca.map((p) => ({ desde: p.desde, ate: p.ate })), afastamentos),
    };
  });
}

/** O mês gravado da escala imediatamente anterior a `mes`: é dele que vêm as marcas de um mês novo e a marca "novo". */
async function mesAnterior(c: Consulta, escalaId: string, mes: string): Promise<{ id: string; mes: string } | null> {
  const { rows } = await c.query<{ id: string; mes: string }>(
    "select id, to_char(mes, 'YYYY-MM') as mes from oficiais_mes where escala_id = $1 and mes < $2::date order by mes desc limit 1", [escalaId, `${mes}-01`]);
  return rows[0] ?? null;
}

async function marcasDe(c: Consulta, mesId: string): Promise<Set<string>> {
  const { rows } = await c.query<{ militar_id: string }>('select militar_id from oficiais_participante where mes_id = $1', [mesId]);
  return new Set(rows.map((r) => r.militar_id));
}

export interface Marcas {
  /** Quem o gestor marcou: as marcas do mês gravado ou, sem ele, a cópia das do mês anterior da unidade. Pode trazer quem já não é elegível. */
  marcados: Set<string>;
  /** Quem participou da rodada no mês anterior da escala (as marcas dele); null no primeiro mês dela (aí ninguém é "novo"). */
  participantesAntes: Set<string> | null;
}

/** As marcas do mês. `mesId` é o do mês gravado (null se ainda não foi); sem escala (a unidade ainda não tem uma), ninguém está marcado. */
export async function marcasDoMes(c: Consulta, escalaId: string | null, mes: string, mesId: string | null): Promise<Marcas> {
  if (!escalaId) return { marcados: new Set(), participantesAntes: null };
  const anterior = await mesAnterior(c, escalaId, mes);
  const marcados = mesId ? await marcasDe(c, mesId) : anterior ? await marcasDe(c, anterior.id) : new Set<string>();
  const participantesAntes = anterior ? await marcasDe(c, anterior.id) : null;
  return { marcados, participantesAntes };
}

/** Ao criar o mês, as marcas vêm copiadas do mês anterior da escala (no primeiro mês, ninguém vem marcado). */
export async function copiarMarcasDoMesAnterior(c: Consulta, escalaId: string, mes: string, mesId: string): Promise<void> {
  const anterior = await mesAnterior(c, escalaId, mes);
  if (!anterior) return;
  await c.query(
    'insert into oficiais_participante (mes_id, militar_id) select $1, militar_id from oficiais_participante where mes_id = $2 on conflict do nothing', [mesId, anterior.id]);
}
