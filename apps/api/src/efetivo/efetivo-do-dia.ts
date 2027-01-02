// Efetivo do dia: as guarnições da meta do dia (na ordem de ativação) e as que têm gente alocada fora da meta, com as linhas do tempo
// de cada função (quem ocupa e as vagas, com as escalas por onde escalar), se ela fechou em todo o horário em que está vinculada e o
// que falta. Mais as cotas restantes do mês.
import type { AlocacaoNoTrecho, Cota, CotaRestante, EfetivoDoDia, FaltaNoEfetivo, FuncaoNoEfetivo, GuarnicaoNoEfetivo, OpcaoDaVaga, SemEscalaNoEfetivo, SemFuncaoNoEfetivo } from 'contratos';
import { escalasParaLeitura } from '../cadastros/heranca.ts';
import { avaliarAtivacao, avaliarOpcionais, intervaloDoTurno, linhasDaGuarnicao, unirIntervalos, type Intervalo, type Ocupacao, type OcupacaoNaLinha } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { vinculosDasEscalas } from '../cadastros/escalas.ts';
import { versaoNoMes } from '../cadastros/guarnicoes-regras.ts';
import { novoMemoDoPedido, versoesDasGuarnicoes, type MemoDoPedido } from '../cadastros/guarnicoes.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { cotasDoMes } from '../cadastros/cotas.ts';
import { chaveDaCotaSql } from '../cadastros/chave-da-cota.ts';
import { datasForaDaCota, metasDaCota, type CotaParaEsconder } from '../cadastros/dias-fora-da-cota.ts';
import { permutasAutorizadas } from '../permutas/permutas.ts';
import { metaDoDia, metaPadraoDoDia } from './meta.ts';

type Entrada = {
  modeloId: string; funcaoId: string; acumulo: boolean; alocacaoId: string; acumuloId: string | null;
  militarId: string; posto: string; nomeGuerra: string; matricula: string; inicio: string; fim: string; escalaId: string; motorista: boolean; cnh: SemFuncaoNoEfetivo['militares'][number]['cnh']; permutaDe?: { posto: string; nomeGuerra: string };
  servico: { id: string; nome: string; cor: string }; intervalo: Intervalo;
  /** o turno que começou no dia anterior: só o trecho que continua (6.106) */
  vemDoDia?: string;
  /** 6.280: o turno do dia seguinte que começa antes das 08h: só o trecho até as 08h, em minutos de 1440 a 1920; só se desenha */
  vaiParaODia?: string;
};
type VinculoNoDia = { escalaId: string; escala: string; inicio: string; fim: string; intervalo: Intervalo };

const ALFABETICA = (a: string, b: string) => a.localeCompare(b, 'pt-BR');

/** Minutos desde as 00h do dia de início de volta ao relógio ("HH:MM"): 1920 (08h do dia seguinte) vira 08:00 e 1440 vira 00:00. */
function horaDoRelogio(minutos: number): string {
  const m = minutos % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/**
 * Os vínculos de cada guarnição no dia: nas escalas ativas da seção, pela versão de vínculos vigente no mês, com as escalas por nome.
 * O vínculo cuja faixa não é mais a de nenhum turno dos serviços da escala (turno editado depois) não conta: a lista "Escolher
 * militar" recusaria essa faixa.
 */
async function vinculosDoDia(c: Consulta, unidadeId: string, mes: string, memo: MemoDoPedido): Promise<Map<string, VinculoNoDia[]>> {
  const escalas = (await escalasParaLeitura(c, unidadeId, mes)).sort((a, b) => ALFABETICA(a.nome, b.nome));
  const porGuarnicao = new Map<string, VinculoNoDia[]>();
  // 6.215: as faixas de todas as escalas numa consulta só (antes, uma por escala); sem escala, nenhuma consulta
  const faixasDe = new Map<string, Set<string>>();
  if (escalas.length) {
    const { rows } = await c.query<{ escala_id: string; faixa: string }>(
      `select distinct x.id as escala_id, to_char(t.inicio, 'HH24:MI') || '|' || to_char(t.fim, 'HH24:MI') as faixa
         from unnest($1::uuid[]) as x(id) cross join lateral servicos_da_escala(x.id, $2, $3::date) es join turno t on t.servico_id = es.servico_id`,
      [escalas.map((e) => e.id), unidadeId, `${mes}-01`],
    );
    for (const r of rows) faixasDe.set(r.escala_id, (faixasDe.get(r.escala_id) ?? new Set<string>()).add(r.faixa));
  }
  // 6.219: os vínculos de todas as escalas de uma vez (antes, três consultas por escala)
  const vinculosDeCada = await vinculosDasEscalas(c, escalas.map((e) => e.id), { unidadeId, mes }, memo);
  for (const e of escalas) {
    const faixas = faixasDe.get(e.id) ?? new Set<string>();
    const vigente = (vinculosDeCada.get(e.id.toLowerCase()) ?? []).find((v) => v.vigencia <= mes);
    for (const it of vigente?.itens ?? []) {
      const inicio = it.inicio.slice(0, 5);
      const fim = it.fim.slice(0, 5);
      if (!faixas.has(`${inicio}|${fim}`)) continue;
      const v: VinculoNoDia = { escalaId: e.id, escala: e.nome, inicio, fim, intervalo: intervaloDoTurno(inicio, fim) };
      porGuarnicao.set(it.modeloId, [...(porGuarnicao.get(it.modeloId) ?? []), v]);
    }
  }
  return porGuarnicao;
}

/**
 * O trecho `where` do dia (`$2`): as alocações com data nele e as do dia anterior cujo turno passa da meia-noite (6.106; o que termina à meia-noite não continua). Estas entram como o trecho das
 * 00h ao fim.
 */
const DO_DIA_OU_VEM_DE_ONTEM = "(a.data = $2::date or (a.data = $2::date - 1 and t.fim <= t.inicio and t.fim > time '00:00'))";
/**
 * 6.280: o dia e o que vem de ontem, mais o dia seguinte antes das 08h (o turno que começa depois da meia-noite e antes das 08h), na mesma consulta: entra só como o trecho que se desenha na ponta das 24h às 08h
 * (o fim é cortado às 08h). Só `entradasDoDia` usa; a lista "Sem escala" fica com a de antes.
 */
const DO_DIA_ONTEM_OU_AMANHA = `(${DO_DIA_OU_VEM_DE_ONTEM} or (a.data = $2::date + 1 and t.inicio < time '08:00'))`;
const INICIO_NO_DIA = "case when a.data < $2::date then '00:00' else to_char(t.inicio, 'HH24:MI') end";
const VEM_DO_DIA = "case when a.data < $2::date then to_char(a.data, 'YYYY-MM-DD') end";
const VAI_PARA_O_DIA = "case when a.data > $2::date then to_char(a.data, 'YYYY-MM-DD') end";
const FIM_NO_DIA = "case when a.data > $2::date and (t.fim <= t.inicio or t.fim > time '08:00') then '08:00' else to_char(t.fim, 'HH24:MI') end";

/** 6.280: o trecho do dia seguinte em minutos desde as 00h do dia da tela: de 1440 (a meia-noite) até o fim, cortado às 08h (1920) pela consulta. */
function doDiaSeguinte(inicio: string, fim: string): Intervalo {
  const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  return { inicio: 1440 + minutos(inicio), fim: 1440 + minutos(fim) };
}

/** Quem está nas guarnições no dia: as alocações com data no dia (em qualquer escala da seção) e os acúmulos delas, no horário do turno; e o que continua do dia anterior (6.106). */
async function entradasDoDia(c: Consulta, unidadeId: string, data: string): Promise<Entrada[]> {
  const alocacoes = (
    await c.query<{
      id: string; militar_id: string; modelo_id: string; funcao_id: string; inicio: string; fim: string; escala_id: string; motorista: boolean; cnh: Entrada['cnh'];
      servico_id: string; servico: string; cor: string; nome_guerra: string; matricula: string; posto: string; vem: string | null; vai: string | null; posto_ordem: number; antiguidade: number | null;
    }>(
      `select a.id, a.militar_id, a.modelo_id, a.funcao_id, a.escala_id, ${INICIO_NO_DIA} as inicio, ${FIM_NO_DIA} as fim, ${VEM_DO_DIA} as vem, ${VAI_PARA_O_DIA} as vai,
              s.id as servico_id, s.nome as servico, s.cor, m.nome_guerra, m.matricula, m.motorista, m.cnh, p.sigla as posto, p.ordem as posto_ordem, m.antiguidade
         from alocacao a
         join escala e on e.id = a.escala_id
         join turno t on t.id = a.turno_id
         join servico s on s.id = a.servico_id
         join militar m on m.id = a.militar_id
         join posto_grad p on p.id = m.posto_grad_id
        where a.unidade_id = $1 and ${DO_DIA_ONTEM_OU_AMANHA} and a.modelo_id is not null and a.funcao_id is not null`,
      [unidadeId, data],
    )
  ).rows;
  if (!alocacoes.length) return [];
  const acumulos = (
    await c.query<{ id: string; alocacao_id: string; modelo_id: string; funcao_id: string }>(
      'select id, alocacao_id, modelo_id, funcao_id from alocacao_acumulo where alocacao_id = any($1::uuid[])',
      [alocacoes.map((a) => a.id)],
    )
  ).rows;
  const permutas = await permutasAutorizadas(c, alocacoes.map((a) => a.id));
  const entrada = (a: (typeof alocacoes)[number], modeloId: string, funcaoId: string, acumuloId: string | null): Entrada => ({
    modeloId, funcaoId, acumulo: acumuloId !== null, alocacaoId: a.id, acumuloId, militarId: a.militar_id, posto: a.posto, nomeGuerra: a.nome_guerra, matricula: a.matricula,
    inicio: a.inicio, fim: a.fim, escalaId: a.escala_id, motorista: a.motorista, cnh: a.cnh, ...(permutas.get(a.id) ? { permutaDe: { posto: permutas.get(a.id)!.original.posto, nomeGuerra: permutas.get(a.id)!.original.nomeGuerra } } : {}), servico: { id: a.servico_id, nome: a.servico, cor: a.cor }, intervalo: a.vai ? doDiaSeguinte(a.inicio, a.fim) : intervaloDoTurno(a.inicio, a.fim),
    ...(a.vem ? { vemDoDia: a.vem } : {}),
    ...(a.vai ? { vaiParaODia: a.vai } : {}),
  });
  // 6.180 (RN-101): a ordem das entradas é a do mais antigo ao mais moderno (o posto mais antigo, a antiguidade menor, com quem não tem número por último, e a matrícula), e o acúmulo entra na posição do
  // militar. A linha do tempo manda pela hora de início; o empate segue a ordem daqui (o `sort` de `distribuir` é estável), então no mesmo horário o mais antigo fica na linha de cima.
  const chaves = new Map(alocacoes.map((a) => [a.militar_id, { posto: a.posto_ordem, antiguidade: a.antiguidade ?? Number.MAX_SAFE_INTEGER }]));
  const doMaisAntigo = (a: Entrada, b: Entrada) => {
    const x = chaves.get(a.militarId)!;
    const y = chaves.get(b.militarId)!;
    return y.posto - x.posto || (x.antiguidade < y.antiguidade ? -1 : x.antiguidade > y.antiguidade ? 1 : 0) || (a.matricula < b.matricula ? -1 : a.matricula > b.matricula ? 1 : 0);
  };
  return [
    ...alocacoes.map((a) => entrada(a, a.modelo_id, a.funcao_id, null)),
    ...acumulos.map((x) => entrada(alocacoes.find((a) => a.id === x.alocacao_id)!, x.modelo_id, x.funcao_id, x.id)),
  ].sort(doMaisAntigo);
}

/**
 * Quem está alocado no turno sem função no dia (6.76): as alocações com data no dia, das escalas ativas da seção que se montam pela pré-escala (a rodada dos oficiais fica de fora),
 * sem guarnição, agrupadas por escala e faixa, em ordem de início. Grupo sem militar não existe. Só o que começa no dia (6.133, item 153): quem ficou sem função no turno de ontem que passa da
 * meia-noite é de ontem, e o dia seguinte não o traz (a função se dá no dia em que o turno começa).
 */
async function semFuncaoDoDia(c: Consulta, unidadeId: string, data: string): Promise<SemFuncaoNoEfetivo[]> {
  const { rows } = await c.query<{
    id: string; militar_id: string; escala_id: string; escala: string; inicio: string; fim: string; servico_id: string; servico: string; cor: string;
    nome_guerra: string; posto: string; motorista: boolean; cnh: Entrada['cnh'];
  }>(
    `select a.id, a.militar_id, a.escala_id, e.nome as escala, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim,
            s.id as servico_id, s.nome as servico, s.cor, m.nome_guerra, m.motorista, m.cnh, p.sigla as posto
       from alocacao a
       join escala e on e.id = a.escala_id
       join turno t on t.id = a.turno_id
       join servico s on s.id = a.servico_id
       join militar m on m.id = a.militar_id
       join posto_grad p on p.id = m.posto_grad_id
      where a.unidade_id = $1 and e.ativa and e.distribuicao = 'pre_escala' and a.data = $2::date and a.modelo_id is null
      order by inicio, e.nome, m.nome_guerra`,
    [unidadeId, data],
  );
  // a permuta autorizada de quem está sem função (6.138): a placa mostra quem saiu, como a da guarnição
  const permutas = await permutasAutorizadas(c, rows.map((r) => r.id));
  const grupos = new Map<string, SemFuncaoNoEfetivo>();
  for (const r of rows) {
    const chave = `${r.escala_id}|${r.inicio}|${r.fim}`;
    const g = grupos.get(chave) ?? { escalaId: r.escala_id, escala: r.escala, inicio: r.inicio, fim: r.fim, militares: [] };
    const original = permutas.get(r.id)?.original;
    g.militares.push({
      alocacaoId: r.id, militarId: r.militar_id, posto: r.posto, nomeGuerra: r.nome_guerra, servico: { id: r.servico_id, nome: r.servico, cor: r.cor }, motorista: r.motorista, cnh: r.cnh,
      ...(original ? { permutaDe: { posto: original.posto, nomeGuerra: original.nomeGuerra } } : {}),
    });
    grupos.set(chave, g);
  }
  return [...grupos.values()];
}

/**
 * Os serviços sem escala do dia (6.106): quem a unidade lançou sem escala, um grupo por serviço e turno, em ordem de início, com a seção de cada um. Vale a alocação sem escala, mesmo que o
 * cadastro deixe de ter a marca depois. O turno de ontem que passa da meia-noite tem o grupo dele, das 00h ao fim.
 */
async function semEscalaDoDia(c: Consulta, unidadeId: string, data: string): Promise<SemEscalaNoEfetivo[]> {
  const { rows } = await c.query<{
    id: string; militar_id: string; inicio: string; fim: string; letra: string; servico_id: string; servico: string; cor: string; nome_guerra: string; posto: string; motorista: boolean; cnh: Entrada['cnh'];
    lotacao: string | null; vem: string | null;
  }>(
    `select a.id, a.militar_id, ${INICIO_NO_DIA} as inicio, to_char(t.fim, 'HH24:MI') as fim, ${VEM_DO_DIA} as vem, t.letra, s.id as servico_id, s.nome as servico, s.cor, m.nome_guerra, m.motorista, m.cnh, p.sigla as posto,
            (select r.unidade_id from rastreio r where r.militar_id = a.militar_id order by (r.desde <= a.data and (r.ate is null or r.ate >= a.data)) desc, r.desde desc limit 1) as lotacao
       from alocacao a join turno t on t.id = a.turno_id join servico s on s.id = a.servico_id join militar m on m.id = a.militar_id join posto_grad p on p.id = m.posto_grad_id
      where a.unidade_id = $1 and ${DO_DIA_OU_VEM_DE_ONTEM} and a.escala_id is null
      order by inicio, s.nome, t.letra, m.nome_guerra`,
    [unidadeId, data],
  );
  const rotulos = await rotuloDaLotacao(c, rows.map((r) => r.lotacao), data);
  const grupos = new Map<string, SemEscalaNoEfetivo>();
  for (const r of rows) {
    const chave = `${r.vem ?? ''}|${r.servico_id}|${r.letra}`;
    const g = grupos.get(chave) ?? { servico: { id: r.servico_id, nome: r.servico, cor: r.cor }, inicio: r.inicio, fim: r.fim, ...(r.vem ? { vemDoDia: r.vem } : {}), militares: [] };
    g.militares.push({ alocacaoId: r.id, militarId: r.militar_id, posto: r.posto, nomeGuerra: r.nome_guerra, lotacao: (r.lotacao ? rotulos.get(r.lotacao) : null) ?? '', motorista: r.motorista, cnh: r.cnh });
    grupos.set(chave, g);
  }
  return [...grupos.values()];
}

/** Soma, por serviço, as cotas disponíveis do mês (a recebida mais a sobra do mês anterior, 6.178; interna e externa) e as alocações já distribuídas nelas, mais a sobra que o mês seguinte já usou (6.200), na ordem de prioridade. */
function cotasRestantes(cotas: Cota[]): CotaRestante[] {
  const porServico = new Map<string, CotaRestante>();
  for (const cota of cotas) {
    const atual = porServico.get(cota.servicoId) ?? { servicoId: cota.servicoId, servico: cota.servico, cor: cota.cor, quantidade: 0, usadas: 0 };
    atual.quantidade += cota.disponivel;
    atual.usadas += cota.distribuidas + cota.usadaPeloSeguinte;
    porServico.set(cota.servicoId, atual);
  }
  return [...porServico.values()];
}

/**
 * 6.258 (item 204): as escalas que, neste dia, estão fora da cota (as metas fecham a cota toda do mês e o dia não tem meta nem ninguém escalado na escala). Uma consulta a mais: os serviços de cada escala com a
 * cota que casa com eles; o resto (disponível, metas) vem das cotas do mês que a tela já lê. A regra é a de `datasForaDaCota`.
 */
async function escalasForaDaCota(c: Consulta, unidadeId: string, mes: string, data: string, escalaIds: string[], cotas: Cota[], entradas: Entrada[], semFuncao: SemFuncaoNoEfetivo[]): Promise<Set<string>> {
  const fora = new Set<string>();
  if (!escalaIds.length || !cotas.length) return fora;
  const { rows } = await c.query<{ escala_id: string; servico_id: string; tipo: string; vale: string; cota_id: string | null }>(
    `select x.id as escala_id, s.id as servico_id, s.tipo, v.vale, k.id as cota_id
       from unnest($1::uuid[]) as x(id)
       cross join lateral servicos_da_escala(x.id, $2::uuid, $3::date) es
       join servico s on s.id = es.servico_id
       cross join lateral (select ${chaveDaCotaSql('s.id', '$2::uuid', '$3::date')} as vale) v
       left join cota k on k.unidade_id = $2::uuid and k.mes = $3::date and ${chaveDaCotaSql('k.servico_id', 'k.unidade_id', 'k.mes')} = v.vale`,
    [escalaIds, unidadeId, `${mes}-01`],
  );
  const porId = new Map(cotas.filter((k) => k.id).map((k) => [k.id!, k]));
  const soDaSobra = new Map(cotas.filter((k) => !k.id).map((k) => [k.servicoId, k]));
  for (const escalaId of escalaIds) {
    const doEscala = rows.filter((r) => r.escala_id === escalaId);
    const daEscala = new Map<string, CotaParaEsconder>();
    for (const r of doEscala) {
      const k = r.cota_id ? porId.get(r.cota_id) : soDaSobra.get(r.vale);
      if (!k) continue;
      const chave = r.cota_id ?? `sobra|${r.vale}`;
      const atual = daEscala.get(chave) ?? { servicoIds: [], disponivel: k.disponivel, ...metasDaCota(k.dias) };
      atual.servicoIds.push(r.servico_id);
      daEscala.set(chave, atual);
    }
    // quem está na escala no dia, com guarnição ou sem função (o sem função precisa das guarnições para ser arrastado)
    const comAlguem = new Set(entradas.some((e) => e.escalaId === escalaId) || semFuncao.some((g) => g.escalaId === escalaId) ? [data] : []);
    if (datasForaDaCota(doEscala.map((r) => ({ id: r.servico_id, tipo: r.tipo })), [...daEscala.values()], [data], comAlguem).has(data)) fora.add(escalaId);
  }
  return fora;
}

export async function montarEfetivoDoDia(c: Consulta, unidadeId: string, data: string): Promise<EfetivoDoDia> {
  const mes = data.slice(0, 7);
  const meta = await metaDoDia(c, unidadeId, data);
  const entradas = await entradasDoDia(c, unidadeId, data);
  // 6.213: as versões das guarnições (as mesmas servem a várias escalas) são lidas uma vez só no pedido
  const memo = novoMemoDoPedido();
  const vinculos = await vinculosDoDia(c, unidadeId, mes, memo);
  const semFuncao = await semFuncaoDoDia(c, unidadeId, data);
  const semEscala = await semEscalaDoDia(c, unidadeId, data);
  const cotasDoMesLidas = await cotasDoMes(c, unidadeId, mes);

  // as guarnições do painel: as da meta, na ordem de ativação, e depois as de fora da meta que têm gente no dia, pelo nome
  const naMeta = meta.guarnicoes.map((g) => g.modeloId);
  // 6.280: a guarnição aparece pelo que é de hoje ou de ontem: quem é só do dia seguinte não a traz para o painel
  const foraDaMeta = [...new Set(entradas.filter((e) => !e.vaiParaODia).map((e) => e.modeloId))].filter((id) => !naMeta.includes(id));
  const todas = [...naMeta, ...foraDaMeta];
  // "Desativadas hoje": as da meta padrão do dia que não estão na meta do dia (só quando o dia tem meta própria)
  const doPadrao = meta.origem === 'dia' ? (await metaPadraoDoDia(c, unidadeId, data)).guarnicoes.filter((g) => !naMeta.includes(g.modeloId)) : [];
  const versoesDasDesativadas = await versoesDasGuarnicoes(c, doPadrao.map((g) => g.modeloId), memo);
  const desativadas = doPadrao.map((g) => ({ modeloId: g.modeloId, nome: g.nome, viatura: versaoNoMes(versoesDasDesativadas.get(g.modeloId) ?? [], mes)?.viatura ?? null }));
  if (!todas.length) return { data, meta: { origem: meta.origem, total: 0, ativadas: 0 }, guarnicoes: [], desativadas, cotas: cotasRestantes(cotasDoMesLidas), semEscala, semFuncao };

  const nomes = new Map((await c.query<{ id: string; nome: string }>('select id, nome from modelo_guarnicao where id = any($1::uuid[])', [todas])).rows.map((g) => [g.id, g.nome]));
  const funcoes = new Map(
    (await c.query<{ id: string; nome: string }>('select id, nome from funcao where id = any($1::uuid[])', [[...new Set(entradas.map((e) => e.funcaoId))]])).rows.map((f) => [f.id, f.nome]),
  );
  const versoes = await versoesDasGuarnicoes(c, todas, memo);

  // "Função Guarnição" de cada entrada; no acúmulo, a vaga original da alocação; na vaga original, os acúmulos dela
  const vagaDe = (e: Entrada) => `${funcoes.get(e.funcaoId) ?? ''} ${nomes.get(e.modeloId) ?? ''}`.trim();
  const acumulaCom = (e: Entrada): string[] =>
    entradas.filter((x) => x.alocacaoId === e.alocacaoId && x.acumulo !== e.acumulo).map(vagaDe);

  // 6.258: a guarnição some do dia quando todas as escalas a que ela se vincula estão fora da cota nele e ninguém está alocado nela
  const escalasDosVinculos = [...new Set([...vinculos.values()].flatMap((vs) => vs.map((v) => v.escalaId)))];
  const escalasFora = await escalasForaDaCota(c, unidadeId, mes, data, escalasDosVinculos, cotasDoMesLidas, entradas.filter((e) => !e.vaiParaODia), semFuncao);

  const montar = (modeloId: string, ordem: number | null): GuarnicaoNoEfetivo => {
    const versao = versaoNoMes(versoes.get(modeloId) ?? [], mes);
    // modelo desativado (ou ainda sem versão no mês) não tem horário no dia: aparece como "não ativada", sem faltas
    const composicao = versao?.composicao ?? [];
    const horarios = versao?.ativa ? (vinculos.get(modeloId) ?? []) : [];
    // 6.280: só o serviço que termina à meia-noite (o de 00h às 24h) tem a ponta das 24h às 08h; o dia seguinte não entra no cartão que vai até as 08h ou que acaba antes das 24h
    const terminaNaMeiaNoite = horarios.length > 0 && Math.max(...horarios.map((h) => h.intervalo.fim)) === 1440;
    const dela = entradas.filter((e) => e.modeloId === modeloId && (!e.vaiParaODia || terminaNaMeiaNoite));
    // o que continua de ontem (6.106) só se desenha: não ativa, não fecha vaga nem conta como alocado do dia
    const doDia = dela.filter((e) => !e.vemDoDia && !e.vaiParaODia);
    const ocupacoes: Ocupacao[] = doDia.map((e) => ({ ...e.intervalo, funcaoId: e.funcaoId }));
    const { ativada, faltas } = avaliarAtivacao(horarios.map((h) => h.intervalo), composicao.map((f) => ({ funcaoId: f.funcaoId, funcao: f.funcao, minimo: f.minimo })), ocupacoes);
    // as vagas opcionais (6.134, item 154): do mínimo ao máximo da função, só desenho e alvo de soltar; a ativação e as faltas não mudam
    const opcionais = avaliarOpcionais(horarios.map((h) => h.intervalo), composicao.map((f) => ({ funcaoId: f.funcaoId, funcao: f.funcao, minimo: f.minimo, maximo: f.maximo })), ocupacoes);
    const faltasNoPainel: FaltaNoEfetivo[] = faltas.map((f) => ({ funcao: f.funcao, faltam: f.faltam, inicio: horaDoRelogio(f.inicio), fim: horaDoRelogio(f.fim) }));
    // as linhas do tempo: quem emenda turnos na mesma função e no mesmo serviço vira um trecho só; o acúmulo não se junta com a vaga original
    const naLinha: OcupacaoNaLinha[] = dela.map((e, indice) => ({
      ...e.intervalo, funcaoId: e.funcaoId, funcao: composicao.find((f) => f.funcaoId === e.funcaoId)?.funcao ?? funcoes.get(e.funcaoId) ?? '',
      chave: `${e.vemDoDia ?? ''}|${e.vaiParaODia ?? ''}|${e.militarId}|${e.servico.id}|${e.acumulo}`, indice,
    }));
    const opcoesDa = (x: Intervalo): OpcaoDaVaga[] =>
      horarios.filter((h) => h.intervalo.inicio < x.fim && x.inicio < h.intervalo.fim).map((h) => ({ escalaId: h.escalaId, escala: h.escala, inicio: h.inicio, fim: h.fim }));
    const funcoesNoPainel: FuncaoNoEfetivo[] = linhasDaGuarnicao(composicao, naLinha, faltas, opcionais).map((f) => ({
      funcaoId: f.funcaoId,
      funcao: f.funcao,
      minimo: f.minimo,
      cnhExigida: composicao.find((x) => x.funcaoId === f.funcaoId)?.cnhExigida ?? null,
      ...(composicao.find((x) => x.funcaoId === f.funcaoId)?.maximo === null ? { semLimite: true as const } : {}),
      linhas: f.linhas.map((linha) =>
        linha.map((t) => {
          if (t.tipo === 'vaga') return { inicio: t.inicio, fim: t.fim, ocupante: null, opcoes: opcoesDa(t) };
          if (t.tipo === 'opcional') return { inicio: t.inicio, fim: t.fim, ocupante: null, opcoes: opcoesDa(t), opcional: t.aberta ? ('linha' as const) : ('vaga' as const) };
          const primeira = dela[t.indices[0]!]!;
          const alocacoes: AlocacaoNoTrecho[] = t.indices
            .map((i) => dela[i]!)
            .sort((a, b) => a.intervalo.inicio - b.intervalo.inicio)
            .map((e) => ({ alocacaoId: e.alocacaoId, escalaId: e.escalaId, acumuloId: e.acumuloId, inicio: e.inicio, fim: e.fim, acumulaCom: acumulaCom(e), ...(e.vemDoDia ? { vemDoDia: e.vemDoDia } : {}), ...(e.vaiParaODia ? { vaiParaODia: e.vaiParaODia } : {}) }));
          return {
            inicio: t.inicio, fim: t.fim, opcoes: [],
            ocupante: { militarId: primeira.militarId, posto: primeira.posto, nomeGuerra: primeira.nomeGuerra, matricula: primeira.matricula, servico: primeira.servico, motorista: primeira.motorista, cnh: primeira.cnh, ...(primeira.permutaDe ? { permutaDe: primeira.permutaDe } : {}), acumulo: primeira.acumulo, alocacoes },
          };
        }),
      ),
    }));
    const daMeta = meta.guarnicoes.find((g) => g.modeloId === modeloId);
    return {
      modeloId,
      ...(daMeta?.guarnicaoId ? { guarnicaoId: daMeta.guarnicaoId, guarnicaoNome: daMeta.guarnicaoNome } : {}),
      nome: nomes.get(modeloId) ?? '',
      viatura: versao?.viatura ?? null,
      ordem,
      ativada,
      horarios: unirIntervalos(horarios.map((h) => h.intervalo)).map((i) => ({ inicio: horaDoRelogio(i.inicio), fim: horaDoRelogio(i.fim) })),
      faltas: faltasNoPainel,
      funcoes: funcoesNoPainel,
      alocados: doDia.length,
      ...(horarios.length && !dela.some((e) => !e.vaiParaODia) && horarios.every((h) => escalasFora.has(h.escalaId)) ? { foraDaCota: true as const } : {}),
    };
  };

  const guarnicoes = [
    ...naMeta.map((id, i) => montar(id, i + 1)),
    ...foraDaMeta.sort((a, b) => ALFABETICA(nomes.get(a) ?? '', nomes.get(b) ?? '')).map((id) => montar(id, null)),
  ];
  return {
    data,
    meta: { origem: meta.origem, total: naMeta.length, ativadas: guarnicoes.filter((g) => g.ordem !== null && g.ativada).length },
    guarnicoes,
    desativadas,
    cotas: cotasRestantes(cotasDoMesLidas),
    semEscala,
    semFuncao,
  };
}
