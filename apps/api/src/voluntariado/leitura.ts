// Voluntariado lançado à mão: a lista do mês (quem já foi lançado e quem falta) e as marcações de um militar.
import { hojeRecife } from '../datas.ts';
import { idsParaLeitura } from '../cadastros/heranca.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { mesParaData, type FaixaDeDisponibilidade, type MeuVoluntariado, type MilitarDoVoluntariado, type VoluntariadoDoMes, type VoluntariadoDoMilitar } from 'contratos';
import { blocosDoDia, cicloDe, cortesDoDia, detectarEquipeInicial, diasDoMes, equipeDoDia, equipeNoDia, mesAnterior, rotuloDoCiclo, PRE_ESCALA, unirFaixas, type Faixa, type Militar } from 'dominio';
import { unidadeDoRegistro } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { coletaAberta, mensagemColetaFechada, mensagemSoAPartirDe } from './coleta.ts';
import { ancoraQueVale } from '../escala/ancora-do-ciclo.ts';
import { tamanhoDoCiclo } from '../escala/ciclo-do-pronto.ts';
import { PODE_SER_ESCALADO, SO_QBMG_OU_SEM_QUADRO } from '../escala/quadros-da-escala.ts';

type Lotado = Omit<MilitarDoVoluntariado, 'lancado' | 'horas' | 'dias' | 'peloMilitar' | 'correcoes'>;
/** O militar lotado com o rótulo do ciclo da equipe dele (pela posição, 6.64): é o que o motor usa, nunca o nome cadastrado. */
type LotadoNoCiclo = Lotado & { rotuloDoCiclo: string | null };

/** 480 -> "08:00"; 1440 -> "24:00". */
export const horaDe = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/**
 * Os blocos do dia da seção: cortados nos horários dos turnos dos serviços ativos que consideram o voluntariado (a opção do cadastro do serviço, RN-141, e não o tipo) e estão em
 * alguma escala ativa que o gestor marcou para montar os blocos; sem nenhum, o dia é um bloco só.
 */
export async function blocosDaSecao(c: Consulta, unidadeId: string, mes: string = hojeRecife().slice(0, 7)): Promise<Faixa[]> {
  const { rows } = await c.query<{ inicio: string; fim: string }>(
    `select to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim
       from turno t join servico s on s.id = t.servico_id
      where s.id = any($1::uuid[]) and s.ativo and s.considera_voluntariado
        and exists (
          select 1 from escala e cross join lateral servicos_da_escala(e.id, $3, $4::date) es
           where es.servico_id = s.id and e.id = any($2::uuid[]) and e.ativa and e.monta_blocos_voluntariado
        )`,
    // 6.98.5: os serviços e as escalas que a unidade enxerga (os dela e os que descem)
    [await idsParaLeitura(c, 'servico', unidadeId, mes), await idsParaLeitura(c, 'escala', unidadeId, mes), unidadeId, mesParaData(mes)],
  );
  return blocosDoDia(cortesDoDia(rows));
}

/** Militares ativos com lotação na seção em algum dia do mês; com duas lotações no mês vale a que cobre o maior trecho (empate: a mais recente). */
export async function lotadosNoMes(c: Consulta, unidadeId: string, mes: string, somente?: string): Promise<LotadoNoCiclo[]> {
  const inicio = mesParaData(mes);
  const { rows } = await c.query<{
    id: string; matricula: string; nome_guerra: string; voluntario_pjes: boolean; posto: string; jornada: 'pronto' | 'adm'; equipe: string | null; tipo: string | null; posicao_ciclo: number | null; trecho: number; desde: string;
  }>(
    `select m.id, m.matricula, m.nome_guerra, m.voluntario_pjes, p.sigla as posto, l.jornada, e.nome as equipe, e.tipo, e.posicao_ciclo, to_char(l.desde, 'YYYY-MM-DD') as desde,
            (least(coalesce(l.ate, date '9999-12-31'), ($1::date + interval '1 month' - interval '1 day')::date) - greatest(l.desde, $1::date) + 1)::int as trecho
       from militar m join posto_grad p on p.id = m.posto_grad_id
       join rastreio l on l.militar_id = m.id and l.unidade_id = $2
       left join equipe e on e.id = l.equipe_id
      where ${PODE_SER_ESCALADO} and ($3::uuid is null or m.id = $3) and ($3::uuid is not null or ${SO_QBMG_OU_SEM_QUADRO})
        and l.desde <= ($1::date + interval '1 month' - interval '1 day')::date and (l.ate is null or l.ate >= $1::date)`,
    [inicio, unidadeId, somente ?? null],
  );
  const melhor = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    const atual = melhor.get(r.id);
    if (!atual || r.trecho > atual.trecho || (r.trecho === atual.trecho && r.desde > atual.desde)) melhor.set(r.id, r);
  }
  return [...melhor.values()]
    .map((r): LotadoNoCiclo => ({ militarId: r.id, posto: r.posto, nomeGuerra: r.nome_guerra, matricula: r.matricula, equipe: r.equipe, jornada: r.jornada, voluntarioPjes: r.voluntario_pjes, rotuloDoCiclo: r.tipo === 'pronto' && r.posicao_ciclo !== null ? rotuloDoCiclo(r.posicao_ciclo) : null }))
    .sort((a, b) => a.nomeGuerra.localeCompare(b.nomeGuerra, 'pt-BR') || a.matricula.localeCompare(b.matricula));
}

export async function voluntariadoDoMes(c: Consulta, unidadeId: string, mes: string): Promise<VoluntariadoDoMes> {
  const aberta = await coletaAberta(c, unidadeId, mes);
  const lotados = await lotadosNoMes(c, unidadeId, mes);
  if (!lotados.length) return { mes, militares: [], coletaAberta: aberta };
  const ids = lotados.map((m) => m.militarId);
  const inicio = mesParaData(mes);
  const { rows: faixas } = await c.query<{ militar_id: string; data: string; inicio_min: number; fim_min: number }>(
    `select militar_id, to_char(data, 'YYYY-MM-DD') as data, inicio_min, fim_min from disponibilidade
      where militar_id = any($1) and data >= $2::date and data < ($2::date + interval '1 month')`,
    [ids, inicio],
  );
  // por militar e dia, as faixas unidas: as horas contam uma vez só
  const porDia = new Map<string, Faixa[]>();
  for (const r of faixas) porDia.set(`${r.militar_id}|${r.data}`, [...(porDia.get(`${r.militar_id}|${r.data}`) ?? []), { inicio: r.inicio_min, fim: r.fim_min }]);
  const contagem = new Map<string, { minutos: number; dias: number }>();
  for (const [k, lista] of porDia) {
    const id = k.split('|')[0]!;
    const atual = contagem.get(id) ?? { minutos: 0, dias: 0 };
    contagem.set(id, { minutos: atual.minutos + unirFaixas(lista).reduce((t, f) => t + (f.fim - f.inicio), 0), dias: atual.dias + 1 });
  }
  const lancamentos = (await c.query<{ militar_id: string; pelo_militar: boolean }>('select militar_id, pelo_militar from voluntariado_lancamento where militar_id = any($1) and mes = $2::date', [ids, inicio])).rows;
  const lancados = new Map(lancamentos.map((r) => [r.militar_id, r.pelo_militar]));
  const correcoes = new Map(
    (await c.query<{ militar_id: string; n: number }>(
      "select militar_id, count(*)::int as n from registro_de_alteracao where tipo = 'voluntariado_corrigido' and militar_id = any($1) and mes = $2::date group by militar_id",
      [ids, inicio],
    )).rows.map((r) => [r.militar_id, r.n]),
  );
  return {
    mes,
    coletaAberta: aberta,
    militares: lotados.map(
      (m): MilitarDoVoluntariado => ({
        ...m,
        lancado: lancados.has(m.militarId),
        horas: (contagem.get(m.militarId)?.minutos ?? 0) / 60,
        dias: contagem.get(m.militarId)?.dias ?? 0,
        peloMilitar: lancados.get(m.militarId) ?? false,
        correcoes: correcoes.get(m.militarId) ?? 0,
      }),
    ),
  };
}

/** O militar tem lotação nesta seção em algum dia do mês, qualquer que seja a situação dele (quem não pode ser escalado também está lotado). */
export async function temLotacaoNoMes(c: Consulta, unidadeId: string, mes: string, militarId: string): Promise<boolean> {
  const inicio = mesParaData(mes);
  const { rows } = await c.query(
    `select 1 from rastreio where militar_id = $1 and unidade_id = $2 and desde <= ($3::date + interval '1 month' - interval '1 day')::date and (ate is null or ate >= $3::date) limit 1`,
    [militarId, unidadeId, inicio],
  );
  return rows.length > 0;
}

/** A disponibilidade do militar no mês, as faixas de cada dia unidas, em ordem de data. */
export async function faixasDoMes(c: Consulta, militarId: string, mes: string): Promise<FaixaDeDisponibilidade[]> {
  const { rows } = await c.query<{ data: string; inicio_min: number; fim_min: number }>(
    `select to_char(data, 'YYYY-MM-DD') as data, inicio_min, fim_min from disponibilidade
      where militar_id = $1 and data >= $2::date and data < ($2::date + interval '1 month') order by data, inicio_min`,
    [militarId, mesParaData(mes)],
  );
  const dias = new Map<string, Faixa[]>();
  for (const r of rows) dias.set(r.data, [...(dias.get(r.data) ?? []), { inicio: r.inicio_min, fim: r.fim_min }]);
  return [...dias.entries()].flatMap(([data, lista]) => unirFaixas(lista).map((f) => ({ data, inicio: horaDe(f.inicio), fim: horaDe(f.fim) })));
}

/** Os dias do mês em que a equipe do militar não está de serviço, pelo ciclo do motor; null quando não dá para saber. */
async function folgasDoMilitar(c: Consulta, unidadeId: string, mes: string, doMilitar: LotadoNoCiclo): Promise<string[] | null> {
  // o grupo vem do rótulo da posição no ciclo (renomear a equipe não muda); ADM, sem equipe e equipe fora do ciclo seguem sem ciclo
  const grupo = doMilitar.jornada === 'pronto' ? doMilitar.rotuloDoCiclo : null;
  if (!grupo) return null;
  const anterior = mesAnterior(mes);
  // o ciclo de outro tamanho que o do mês anterior não se descobre pela votação (6.98.1); a equipe fora do ciclo do mês também não tem folga conhecida
  const tamanho = await tamanhoDoCiclo(c, unidadeId, mes);
  if (!cicloDe(tamanho).includes(grupo)) return null;
  const folgas = (dia1: string) => diasDoMes(mes).filter((_, i) => equipeDoDia(dia1, i, tamanho) !== grupo);
  // 6.111: com a âncora do ciclo, a equipe do dia 1 vem dela, como na pré-escala
  const ancora = await ancoraQueVale(c, unidadeId, mes);
  if (ancora && 'posicao' in ancora) return folgas(rotuloDoCiclo(equipeNoDia(ancora, mesParaData(mes), tamanho)));
  if (tamanho !== (await tamanhoDoCiclo(c, unidadeId, anterior))) return null;
  // a equipe de cada militar no mês anterior e o Pronto turno A que ele cumpriu (o motor vota pelos últimos dias)
  const militares = (await lotadosNoMes(c, unidadeId, anterior)).map((m): Militar => ({ mat: m.militarId, jornada: m.jornada, equipe: m.rotuloDoCiclo ?? '' }));
  const { rows } = await c.query<{ mat: string; dia: string; servico: string; turno: string }>(
    `select a.militar_id as mat, to_char(a.data, 'YYYY-MM-DD') as dia, s.nome as servico, t.letra as turno
       from alocacao a join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id
      where a.unidade_id = $1 and s.nome = $2 and t.letra = 'A' and a.data >= $3::date and a.data < ($3::date + interval '1 month')`,
    [unidadeId, PRE_ESCALA.SERVICO, mesParaData(anterior)],
  );
  const { equipe } = detectarEquipeInicial(rows, militares, { mes, tamanho });
  return equipe ? folgas(equipe) : null;
}

/** O que a leitura já devolve: os campos da 6.186 (serviços, janela, quem edita, o militar) entram na Task 3 do plano, que tira este tipo. */
export type LeituraSemEdicao<T extends VoluntariadoDoMilitar> = Omit<T, 'servicos' | 'editavel' | 'podeEditar' | 'motivoDaEdicao' | 'militar'>;

export async function voluntariadoDoMilitar(c: Consulta, unidadeId: string, militarId: string, mes: string): Promise<LeituraSemEdicao<VoluntariadoDoMilitar>> {
  const doMilitar = (await lotadosNoMes(c, unidadeId, mes, militarId))[0];
  return {
    militarId,
    mes,
    faixas: await faixasDoMes(c, militarId, mes),
    doMesAnterior: await faixasDoMes(c, militarId, mesAnterior(mes)),
    blocos: (await blocosDaSecao(c, unidadeId, mes)).map((b) => ({ inicio: horaDe(b.inicio), fim: horaDe(b.fim) })),
    folgas: doMilitar ? await folgasDoMilitar(c, unidadeId, mes, doMilitar) : null,
  };
}

/**
 * A seção em que o militar está no mês: a lotação que cobre o maior trecho dele (empate: a mais recente). Quem tem transferência
 * cadastrada para o mês seguinte continua sendo da seção atual neste mês; sem lotação no mês, vale a última cadastrada.
 */
export async function unidadeDoMilitarNoMes(c: Consulta, militarId: string, mes: string): Promise<string | null> {
  const ultima = await unidadeDoRegistro(c, 'militar', militarId);
  if (!ultima) return null;
  const inicio = mesParaData(mes);
  const { rows } = await c.query<{ unidade_id: string }>(
    `select l.unidade_id from rastreio l
      where l.militar_id = $1 and l.desde <= ($2::date + interval '1 month' - interval '1 day')::date and (l.ate is null or l.ate >= $2::date)
      order by (least(coalesce(l.ate, date '9999-12-31'), ($2::date + interval '1 month' - interval '1 day')::date) - greatest(l.desde, $2::date)) desc, l.desde desc
      limit 1`,
    [militarId, inicio],
  );
  return rows[0]?.unidade_id ?? ultima;
}

/**
 * Os meses (aaaa-mm), do `aPartirDe` em diante, em que o militar pode marcar o próprio voluntariado: a coleta está aberta na seção em que ele fica no mês
 * (a mesma conta de `unidadeDoMilitarNoMes` e `lotadosNoMes`, a da tela do escalante) e ele está lotado nela. Em ordem.
 */
export async function coletasAbertasDoMilitar(c: Consulta, militarId: string, aPartirDe: string): Promise<string[]> {
  const { rows } = await c.query<{ mes: string; unidade_id: string }>(
    `select distinct to_char(k.mes, 'YYYY-MM') as mes, k.unidade_id
       from voluntariado_coleta k join rastreio l on l.unidade_id = k.unidade_id and l.militar_id = $1
      where k.mes >= $2::date order by 1`,
    [militarId, mesParaData(aPartirDe)],
  );
  const abertos = new Set<string>();
  for (const r of rows) {
    if ((await unidadeDoMilitarNoMes(c, militarId, r.mes)) === r.unidade_id && (await lotadosNoMes(c, r.unidade_id, r.mes, militarId)).length) abertos.add(r.mes);
  }
  return [...abertos].sort();
}

/**
 * O que o militar vê do próprio voluntariado no mês, na seção em que ele fica nele. `podeMarcar` é a coleta aberta (nunca em mês passado);
 * sem poder marcar, `motivo` é o texto pronto para a tela.
 */
export async function meuVoluntariado(c: Consulta, militarId: string, unidadeId: string, mes: string, mesAtual: string): Promise<LeituraSemEdicao<MeuVoluntariado>> {
  const passado = mes < mesAtual;
  const aberta = !passado && (await coletaAberta(c, unidadeId, mes));
  const { rows } = await c.query<{ sigla: string; voluntario_pjes: boolean }>(
    'select u.sigla, m.voluntario_pjes from unidade u, militar m where u.id = $1 and m.id = $2',
    [unidadeId, militarId],
  );
  return {
    ...(await voluntariadoDoMilitar(c, unidadeId, militarId, mes)),
    coletaAberta: aberta,
    podeMarcar: aberta,
    motivo: aberta ? null : passado ? mensagemSoAPartirDe(mesAtual) : mensagemColetaFechada(mes),
    voluntarioPjes: rows[0]?.voluntario_pjes ?? false,
    // a seção do militar no mês pelo rótulo da 6.92 (a sigla só, se a unidade não vier do cadastro)
    lotacao: (await rotuloDaLotacao(c, [unidadeId], hojeRecife())).get(unidadeId) ?? rows[0]?.sigla ?? '',
  };
}
