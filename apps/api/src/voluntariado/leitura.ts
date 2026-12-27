// Voluntariado lançado à mão: a lista do mês (quem já foi lançado e quem falta) e as marcações de um militar.
import { hojeRecife, somarDias } from '../datas.ts';
import { fixoDaCadeiaSql } from '../cadastros/chave-da-cota.ts';
import { porSigla } from '../arvore.ts';
import { idsParaLeitura } from '../cadastros/heranca.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { ehDoPapelSql } from '../cadastros/servico-do-papel.ts';
import { mesParaData, somarMeses, type FaixaDeDisponibilidade, type MarcacaoDoVoluntariado, type MeuVoluntariado, type MilitarDoVoluntariado, type MilitarParaVerVoluntariado, type SecaoDoVoluntariado, type ServicoNoVoluntariado, type VoluntariadoDoMes, type VoluntariadoDoMilitar } from 'contratos';
import { blocosDoDia, cicloDe, cortesDoDia, detectarEquipeInicial, diasDoMes, equipeDoDia, equipeNoDia, mesAnterior, rotuloDoCiclo, PRE_ESCALA, unirFaixas, type Faixa, type Militar } from 'dominio';
import { unidadeDoRegistro } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { janelaDeEdicao, mensagemSemJanela, quemEdita } from './edicao.ts';
import { alcancesDeEscalas, noAlcance } from '../escala/alcance-de-escalas.ts';
import { ancoraQueVale } from '../escala/ancora-do-ciclo.ts';
import { marcaDosBlocosSql } from './marca-dos-blocos.ts';
import { tamanhoDoCiclo } from '../escala/ciclo-do-pronto.ts';
import { buscarMilitares } from '../visao/consulta.ts';
import { PODE_SER_ESCALADO, SO_QBMG_OU_SEM_QUADRO } from '../escala/quadros-da-escala.ts';

type Lotado = Omit<MilitarDoVoluntariado, 'lancado' | 'dias' | 'peloMilitar' | 'correcoes' | 'secao' | 'externo'>;
/** O militar lotado com o rótulo do ciclo da equipe dele (pela posição, 6.64): é o que o motor usa, nunca o nome cadastrado. */
type LotadoNoCiclo = Lotado & { rotuloDoCiclo: string | null };

/** 480 -> "08:00"; 1440 -> "24:00". */
export const horaDe = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/**
 * Os blocos do dia da seção: cortados nos horários dos turnos dos serviços ativos que consideram o voluntariado (a opção do cadastro do serviço, RN-141, e não o tipo) e estão em
 * alguma escala ativa marcada para montar os blocos, com a marca que vale para a unidade (a dela, a da unidade acima mais próxima que marcou ou a da dona, 6.236); sem nenhum, o dia é um bloco só.
 * O serviço fixo da composição da escala (Pronto, Saldo, JES, Expediente) vale pelo de mesmo nome que a unidade enxerga na própria cadeia, o mais próximo (6.242, como as cotas, RN-111): os horários e
 * a opção "Considera o voluntariado" vêm desse (o JES do Ordinário, que é do CBMPE, corta os blocos de quem está no 2º GB pelo JES da DInter/1). O serviço gravado na composição continua valendo quando a unidade o enxerga (a trava de cima o mantém à vista e guarda o próprio de mesmo nome): nenhum corte que já existia some.
 */
export async function blocosDaSecao(c: Consulta, unidadeId: string, mes: string = hojeRecife().slice(0, 7)): Promise<Faixa[]> {
  const { rows } = await c.query<{ inicio: string; fim: string }>(
    `select to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim
       from turno t join servico s on s.id = t.servico_id
      where s.id = any($1::uuid[]) and s.ativo and s.considera_voluntariado
        and exists (
          select 1 from escala e cross join lateral servicos_da_escala(e.id, $3, $4::date) es
           where (es.servico_id = s.id or ${fixoDaCadeiaSql('es.servico_id', '$3')} = s.id) and e.id = any($2::uuid[]) and e.ativa and ${marcaDosBlocosSql('e.id', '$3')}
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

type LotacaoLida = {
  id: string; matricula: string; nome_guerra: string; voluntario_pjes: boolean; posto: string; jornada: 'pronto' | 'adm'; equipe: string | null; tipo: string | null; posicao_ciclo: number | null;
  trecho: number; desde: string; unidade_id: string; sigla: string;
};

/** Das lotações lidas, uma por militar: a que cobre o maior trecho do mês (empate: a mais recente). */
function melhorLotacaoPorMilitar(rows: LotacaoLida[]): Map<string, LotacaoLida> {
  const melhor = new Map<string, LotacaoLida>();
  for (const r of rows) {
    const atual = melhor.get(r.id);
    if (!atual || r.trecho > atual.trecho || (r.trecho === atual.trecho && r.desde > atual.desde)) melhor.set(r.id, r);
  }
  return melhor;
}

/**
 * Os militares da lista do Voluntariado (6.247): os lotados no mês na unidade e nas de baixo, os lotados no alcance da competência Escalas e, só para ver, os externos puxados (vínculo externo) para as
 * unidades da árvore. Cada um leva a seção, a lotação que cobre o maior trecho do mês (a mesma regra de `lotadosNoMes`); o externo leva também a sigla da lotação dele no mês, a origem. Quem vem por duas origens
 * aparece uma vez, como lotado. São três leituras, qualquer que seja o tamanho da árvore. Os filtros de quem pode ser escalado valem nas três origens.
 */
export async function militaresDaArvoreNoMes(c: Consulta, unidadeId: string, mes: string): Promise<(LotadoNoCiclo & { secao: SecaoDoVoluntariado; externo?: { origem: string } })[]> {
  const inicio = mesParaData(mes);
  const fimDoMes = somarDias(mesParaData(somarMeses(mes, 1)), -1);
  const alcances = await alcancesDeEscalas(c, unidadeId, inicio, fimDoMes);
  const colunas = `select m.id, m.matricula, m.nome_guerra, m.voluntario_pjes, p.sigla as posto, l.jornada, e.nome as equipe, e.tipo, e.posicao_ciclo, to_char(l.desde, 'YYYY-MM-DD') as desde,
            (least(coalesce(l.ate, date '9999-12-31'), $2::date) - greatest(l.desde, $1::date) + 1)::int as trecho, l.unidade_id, lu.sigla
       from militar m join posto_grad p on p.id = m.posto_grad_id
       join rastreio l on l.militar_id = m.id
       join unidade lu on lu.id = l.unidade_id
       left join equipe e on e.id = l.equipe_id
      where ${PODE_SER_ESCALADO} and ${SO_QBMG_OU_SEM_QUADRO} and l.desde <= $2::date and (l.ate is null or l.ate >= $1::date)`;
  const daArvore = (
    await c.query<LotacaoLida>(
      `${colunas} and (lu.caminho <@ (select caminho from unidade where id = $3) or ${noAlcance('l.unidade_id', 4, 5)})`,
      [inicio, fimDoMes, unidadeId, alcances.map((a) => a.unidadeId), alcances.map((a) => a.incluiAbaixo)],
    )
  ).rows;
  const lotados = melhorLotacaoPorMilitar(daArvore);
  // os externos: com vínculo numa unidade da árvore no mês, e que não estão lotados na árvore nem no alcance; a origem é a lotação deles no mês, onde estiver
  const deFora = (
    await c.query<LotacaoLida>(
      `${colunas} and m.id in (select ve.militar_id from vinculo_externo ve join unidade vu on vu.id = ve.unidade_id
                              where vu.caminho <@ (select caminho from unidade where id = $3) and ve.desde <= $2::date and (ve.ate is null or ve.ate >= $1::date))`,
      [inicio, fimDoMes, unidadeId],
    )
  ).rows.filter((r) => !lotados.has(r.id));
  const externos = melhorLotacaoPorMilitar(deFora);
  const montar = (r: LotacaoLida, externo: boolean): LotadoNoCiclo & { secao: SecaoDoVoluntariado; externo?: { origem: string } } => ({
    militarId: r.id, posto: r.posto, nomeGuerra: r.nome_guerra, matricula: r.matricula, equipe: r.equipe, jornada: r.jornada, voluntarioPjes: r.voluntario_pjes,
    rotuloDoCiclo: r.tipo === 'pronto' && r.posicao_ciclo !== null ? rotuloDoCiclo(r.posicao_ciclo) : null,
    secao: { unidadeId: r.unidade_id, sigla: r.sigla },
    ...(externo ? { externo: { origem: r.sigla } } : {}),
  });
  return [...[...lotados.values()].map((r) => montar(r, false)), ...[...externos.values()].map((r) => montar(r, true))]
    .sort((a, b) => a.nomeGuerra.localeCompare(b.nomeGuerra, 'pt-BR') || a.matricula.localeCompare(b.matricula));
}

/** Os grupos da lista, sem o bloco dos externos: a unidade do seletor primeiro, depois as outras por sigla; só as que têm alguém. */
function secoesDaLista(unidadeId: string, militares: { secao: SecaoDoVoluntariado; externo?: unknown }[]): SecaoDoVoluntariado[] {
  const secoes = new Map<string, SecaoDoVoluntariado>();
  for (const m of militares) if (!m.externo) secoes.set(m.secao.unidadeId, m.secao);
  return [...secoes.values()].sort((a, b) => Number(b.unidadeId === unidadeId) - Number(a.unidadeId === unidadeId) || porSigla(a.sigla, b.sigla));
}

export async function voluntariadoDoMes(c: Consulta, unidadeId: string, mes: string): Promise<VoluntariadoDoMes> {
  const lotados = await militaresDaArvoreNoMes(c, unidadeId, mes);
  if (!lotados.length) return { mes, militares: [], secoes: [] };
  const ids = lotados.map((m) => m.militarId);
  const inicio = mesParaData(mes);
  // os dias com alguma faixa, contados no banco (sem trazer as faixas: a lista do CBMPE tem milhares de militares)
  const dias = new Map(
    (await c.query<{ militar_id: string; dias: number }>(
      `select militar_id, count(distinct data)::int as dias from disponibilidade
        where militar_id = any($1) and data >= $2::date and data < ($2::date + interval '1 month') group by militar_id`,
      [ids, inicio],
    )).rows.map((r) => [r.militar_id, r.dias]),
  );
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
    secoes: secoesDaLista(unidadeId, lotados),
    militares: lotados.map(
      ({ rotuloDoCiclo: _rotulo, ...m }): MilitarDoVoluntariado => ({
        ...m,
        lancado: lancados.has(m.militarId),
        dias: dias.get(m.militarId) ?? 0,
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

/**
 * As marcações do militar no mês, separadas por quem as fez (6.262): `militar` (a origem dele) ou `escalante` (o que o escalante pôs, o importado e o de autor desconhecido). Só se unem os pedaços vizinhos da mesma
 * origem vista, do mesmo autor e do mesmo dia de marcação. O do escalante leva o posto e o nome de quem marcou ("Cb FONSECA") e o dia (aaaa-mm-dd), quando se sabem; o do militar não leva nenhum dos dois.
 */
export async function marcacoesDoMes(c: Consulta, militarId: string, mes: string): Promise<MarcacaoDoVoluntariado[]> {
  const { rows } = await c.query<{ data: string; inicio_min: number; fim_min: number; origem: string; marcado_por: string | null; quem: string | null; em: string | null }>(
    `select to_char(d.data, 'YYYY-MM-DD') as data, d.inicio_min, d.fim_min, d.origem, d.marcado_por, p.sigla || ' ' || m.nome_guerra as quem,
            to_char(d.marcado_em at time zone 'America/Recife', 'YYYY-MM-DD') as em
       from disponibilidade d left join usuario u on u.id = d.marcado_por left join militar m on m.id = u.militar_id left join posto_grad p on p.id = m.posto_grad_id
      where d.militar_id = $1 and d.data >= $2::date and d.data < ($2::date + interval '1 month') order by d.data, d.inicio_min`,
    [militarId, mesParaData(mes)],
  );
  const lista: (MarcacaoDoVoluntariado & { chave: string })[] = [];
  for (const r of rows) {
    const doMilitar = r.origem === 'militar';
    const chave = doMilitar ? 'militar' : `${r.marcado_por ?? ''}|${r.em ?? ''}`;
    const [inicio, fim] = [horaDe(r.inicio_min), horaDe(r.fim_min)];
    const ultima = lista[lista.length - 1];
    if (ultima && ultima.data === r.data && ultima.fim === inicio && ultima.chave === chave) ultima.fim = fim;
    else lista.push({ data: r.data, inicio, fim, por: doMilitar ? 'militar' : 'escalante', quem: doMilitar ? null : r.quem, em: doMilitar ? null : r.em, chave });
  }
  return lista.map(({ chave: _chave, ...m }) => m);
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
    // 6.307.1: o Pronto é o serviço do papel do rodízio na unidade da alocação, e não o de nome "Pronto"; o motor o conhece pelo nome padrão
    `select a.militar_id as mat, to_char(a.data, 'YYYY-MM-DD') as dia, $3::text as servico, t.letra as turno
       from alocacao a join turno t on t.id = a.turno_id
      where a.unidade_id = $1 and ${ehDoPapelSql('rodizio', 'a.servico_id', 'a.unidade_id')} and t.letra = 'A' and a.data >= $2::date and a.data < ($2::date + interval '1 month')`,
    [unidadeId, mesParaData(anterior), PRE_ESCALA.SERVICO],
  );
  const { equipe } = detectarEquipeInicial(rows, militares, { mes, tamanho });
  return equipe ? folgas(equipe) : null;
}

/** "08:00" -> "08h"; "08:30" -> "08h30". */
export const horaCurta = (h: string) => `${h.slice(0, 2)}h${h.slice(3) === '00' ? '' : h.slice(3)}`;

/**
 * Os serviços em que o militar está escalado no mês, recortados por dia (o que passa da meia-noite dá uma parte em cada dia, e o do último dia do mês anterior entra no dia 1). Em qualquer unidade
 * e só o que conta: a escala já saiu do rascunho no mês (tem linha em `escala_estado`, da unidade e do mês da alocação; a mesma regra do gatilho da 0102) ou a alocação não tem escala (expediente, 6.106).
 * Vale para todos, o escalante inclusive: no voluntariado o serviço só existe a partir da prévia. É o que ocupa e trava; o rascunho vem à parte, só para ver, em `servicosEmRascunhoNoMes`.
 */
export const servicosDoMilitarNoMes = (c: Consulta, militarId: string, mes: string): Promise<ServicoNoVoluntariado[]> => servicosNoMes(c, militarId, mes, false);

/**
 * Os serviços do militar no mês em escalas ainda em rascunho (6.276): o mesmo recorte, a mesma ordem e o mesmo rótulo de `servicosDoMilitarNoMes`, com a cláusula oposta. Só a leitura da tela os usa, para
 * desenhá-los marcados "em rascunho": não ocupam, não travam e não apagam marca (RN-146 vale da prévia em diante), e nenhuma conta de gravação os lê. Ao lançar a prévia, o serviço sai desta lista e entra na outra.
 */
export const servicosEmRascunhoNoMes = (c: Consulta, militarId: string, mes: string): Promise<ServicoNoVoluntariado[]> => servicosNoMes(c, militarId, mes, true);

async function servicosNoMes(c: Consulta, militarId: string, mes: string, rascunho: boolean): Promise<ServicoNoVoluntariado[]> {
  const { rows } = await c.query<{ data: string; inicio: string; fim: string; servico: string; cor: string; considera: boolean }>(
    `select to_char(a.data, 'YYYY-MM-DD') as data, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, s.nome as servico, s.cor, s.considera_voluntariado as considera
       from alocacao a join turno t on t.id = a.turno_id join servico s on s.id = a.servico_id
      where a.militar_id = $1 and a.data >= $2::date - 1 and a.data < ($2::date + interval '1 month')
        and (${rascunho ? 'a.escala_id is not null and not exists' : 'a.escala_id is null or exists'} (select 1 from escala_estado k where k.escala_id = a.escala_id and k.unidade_id = a.unidade_id and k.mes = date_trunc('month', a.data)::date))`,
    [militarId, mesParaData(mes)],
  );
  const partes = rows.flatMap((r): ServicoNoVoluntariado[] => {
    const parte = (data: string, inicio: string, fim: string, rotulo: string) => ({ data, inicio, fim, servico: r.servico, cor: r.cor, rotulo, consideraVoluntariado: r.considera });
    // o turno que não termina depois do início passa da meia-noite
    const vira = r.fim <= r.inicio;
    return [
      parte(r.data, r.inicio, vira ? '24:00' : r.fim, `${r.servico} ${horaCurta(r.inicio)}–${horaCurta(r.fim)}`),
      ...(vira && r.fim !== '00:00' ? [parte(somarDias(r.data, 1), '00:00', r.fim, `${r.servico} até ${horaCurta(r.fim)}`)] : []),
    ];
  });
  return partes.filter((p) => p.data.slice(0, 7) === mes).sort((a, b) => a.data.localeCompare(b.data) || a.inicio.localeCompare(b.inicio) || a.servico.localeCompare(b.servico, 'pt-BR'));
}

/** O voluntariado de um militar num mês, como a conta `usuarioId` o lê. Sem seção no mês (`unidadeId` null), sem blocos nem folgas. */
export async function voluntariadoDoMilitar(c: Consulta, unidadeId: string | null, militarId: string, mes: string, usuarioId: string): Promise<VoluntariadoDoMilitar> {
  const hoje = hojeRecife();
  const doMilitar = unidadeId ? (await lotadosNoMes(c, unidadeId, mes, militarId))[0] : undefined;
  const ele = (await c.query<{ posto: string; nome_guerra: string; matricula: string }>(
    'select p.sigla as posto, m.nome_guerra, m.matricula from militar m join posto_grad p on p.id = m.posto_grad_id where m.id = $1',
    [militarId],
  )).rows[0]!;
  const quem = await quemEdita(c, usuarioId, militarId, hoje);
  return {
    militarId,
    mes,
    faixas: await faixasDoMes(c, militarId, mes),
    marcacoes: await marcacoesDoMes(c, militarId, mes),
    doMesAnterior: unidadeId ? await faixasDoMes(c, militarId, mesAnterior(mes)) : [],
    blocos: unidadeId ? (await blocosDaSecao(c, unidadeId, mes)).map((b) => ({ inicio: horaDe(b.inicio), fim: horaDe(b.fim) })) : [],
    folgas: unidadeId && doMilitar ? await folgasDoMilitar(c, unidadeId, mes, doMilitar) : null,
    servicos: await servicosDoMilitarNoMes(c, militarId, mes),
    servicosEmRascunho: await servicosEmRascunhoNoMes(c, militarId, mes),
    editavel: janelaDeEdicao(mes, hoje),
    podeEditar: quem.podeEditar,
    motivoDaEdicao: quem.motivo,
    // a seção do militar no mês pelo rótulo da 6.92
    militar: { posto: ele.posto, nomeGuerra: ele.nome_guerra, matricula: ele.matricula, lotacao: unidadeId ? ((await rotuloDaLotacao(c, [unidadeId], hoje)).get(unidadeId) ?? '') : '' },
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
 * O que o militar vê do próprio voluntariado no mês, na seção em que ele fica nele. `podeMarcar` é o mês ter janela de edição; sem ela, `motivo` é o texto pronto para a tela.
 */
export async function meuVoluntariado(c: Consulta, militarId: string, unidadeId: string, mes: string, usuarioId: string): Promise<MeuVoluntariado> {
  const base = await voluntariadoDoMilitar(c, unidadeId, militarId, mes, usuarioId);
  const { rows } = await c.query<{ voluntario_pjes: boolean }>('select voluntario_pjes from militar where id = $1', [militarId]);
  return {
    ...base,
    podeMarcar: base.editavel !== null,
    motivo: base.editavel ? null : mensagemSemJanela(mes, hojeRecife()),
    voluntarioPjes: rows[0]?.voluntario_pjes ?? false,
    lotacao: base.militar.lotacao,
  };
}

/** "Ver o voluntariado de": até 20 da busca da consulta, só de quem já teve alguma lotação (dos outros não há o que abrir), cada um com o que a conta pode. */
export async function militaresParaVer(c: Consulta, usuarioId: string, texto: string, hoje: string): Promise<MilitarParaVerVoluntariado[]> {
  const lista: MilitarParaVerVoluntariado[] = [];
  for (const m of (await buscarMilitares(c, { texto, unidadeId: null, hoje })).militares) {
    if (lista.length === 20) break;
    if (!(await unidadeDoRegistro(c, 'militar', m.id))) continue;
    const { podeEditar } = await quemEdita(c, usuarioId, m.id, hoje);
    lista.push({ militarId: m.id, posto: m.postoGrad, nomeGuerra: m.nomeGuerra, matricula: m.matricula, lotacao: m.lotacao ?? '', podeEditar });
  }
  return lista;
}

/** O mês (aaaa-mm) do lembrete: do dia 1º ao 10, o mês seguinte, se o militar não marcou nada nele; senão, null. */
export async function lembreteDoVoluntariado(c: Consulta, militarId: string, hoje: string): Promise<string | null> {
  if (Number(hoje.slice(8, 10)) > 10) return null;
  const seguinte = somarMeses(hoje.slice(0, 7), 1);
  return (await faixasDoMes(c, militarId, seguinte)).length ? null : seguinte;
}
