// O painel do dia da Grade geral: como o militar está num dia (afastamento, horários marcados, serviços, choques) e onde ele pode
// entrar ("Adicionar serviço neste dia"), em todas as escalas ativas da seção.
import { MSG_BLOCO_DE_PJES, MSG_DESCANSO_DO_PJES, MSG_FORA_DO_VINCULO, type OpcaoDeServico, type PainelDoDia, type ServicoNoDia } from 'contratos';
import { escalasParaLeitura } from '../cadastros/heranca.ts';
import { textoFaixa } from 'contratos';
import { cnhParaEscala, detectarChoques, diasDoMes, unirFaixas, violacoesDaJornada, type AlocChoque, type Choque } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { vinculosDaEscala } from '../cadastros/escalas.ts';
import { ehDeAlgumPapelSql } from '../cadastros/servico-do-papel.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { recusaDaCota } from '../cadastros/cota-do-servico.ts';
import { versaoNoMes } from '../cadastros/guarnicoes-regras.ts';
import { novoMemoDoPedido, versoesDasGuarnicoes, type MemoDoPedido } from '../cadastros/guarnicoes.ts';
import { hojeRecife, somarDias } from '../datas.ts';
import { noAlcanceNoDia, noAlcanceNoPeriodo } from '../escala/alcance-de-escalas.ts';
import { cabeMaisUm, ocupantesDasFuncoes } from '../escala/alocacoes.ts';
import { novosCiclosLidos, type CiclosLidos } from '../escala/ciclo-do-mes.ts';
import { avaliarFaixa, comMemoria, SEM_VOLUNTARIADO } from '../escala/elegibilidade.ts';
import { turnosSemEscala } from '../escala/sem-escala.ts';
import { permutasAutorizadas } from '../permutas/permutas.ts';
import { SO_QBMG_OU_SEM_QUADRO } from '../escala/quadros-da-escala.ts';
import { alocacoesDaJanela, horariosDaUnidade, lerJanela, somarOutrasUnidades, type HorariosDeChoque, type JanelaLida } from '../escala/horarios.ts';

/** O que o pedido do painel lê uma vez e todas as suas partes usam (6.215): as guarnições (versões e vínculos) e as alocações do militar do dia anterior ao seguinte. */
type LidoNoPedido = { memo: MemoDoPedido; janela: JanelaLida; /** 6.234: o ciclo de cada lotação do Pronto, lido uma vez no pedido (a linha e a Grade de cima dividem) */ equipeDoDia: CiclosLidos };

const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const diaMes = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

/** `jornada`, `equipe`, `desde` e `ate`: a lotação nesta unidade no mês, se há; `jornada_real` e `equipe_real`: a lotação do dia (ou a mais recente), onde for. */
type Dados = {
  id: string; matricula: string; nome_guerra: string; posto: string; motorista: boolean; cnh: string[]; voluntario_pjes: boolean;
  jornada: 'pronto' | 'adm' | null; equipe: string | null; desde: string | null; ate: string | null;
  jornada_real: 'pronto' | 'adm' | null; equipe_real: string | null;
  /** no dia, está lotado nesta unidade, no alcance dela ou trazido para ela (6.95) */
  pode_lancar: boolean;
};

/**
 * O militar que a Grade desta unidade mostra: lotado nela no mês da data, escalado nela no mês, no alcance da competência Escalas dela (6.95) ou que a busca da Grade acharia (lotação aqui ou vínculo em
 * qualquer data, ou lotação no alcance de hoje; como a busca, só o QBMG e quem está sem quadro, 6.103). Null se não é daqui.
 */
async function dadosDoMilitar(c: Consulta, unidadeId: string, militarId: string, data: string, comEscalas = true): Promise<Dados | null> {
  const mes = data.slice(0, 7);
  const cobre = (t: string) => `${t}.desde <= $3::date and (${t}.ate is null or ${t}.ate >= $3::date)`;
  const { rows } = await c.query<Dados>(
    // uma consulta só (o painel do dia tem teto de consultas)
    `select m.id, m.matricula, m.nome_guerra, p.sigla as posto, m.motorista, m.cnh, m.voluntario_pjes, l.jornada, e.nome as equipe,
            to_char(l.desde, 'YYYY-MM-DD') as desde, to_char(l.ate, 'YYYY-MM-DD') as ate, o.jornada as jornada_real, o.equipe as equipe_real,
            (exists (select 1 from rastreio r where r.militar_id = m.id and ${cobre('r')} and (r.unidade_id = $2::uuid or ${noAlcanceNoDia('r.unidade_id', 2, 3)}))
             or exists (select 1 from vinculo_externo ve where ve.militar_id = m.id and ve.unidade_id = $2::uuid and ${cobre('ve')})) as pode_lancar
       from militar m join posto_grad p on p.id = m.posto_grad_id
       left join rastreio l on l.militar_id = m.id and l.unidade_id = $2::uuid
            and l.desde <= (date_trunc('month', $3::date) + interval '1 month' - interval '1 day')::date and (l.ate is null or l.ate >= date_trunc('month', $3::date)::date)
       left join equipe e on e.id = l.equipe_id
       left join lateral (select r.jornada, eq.nome as equipe from rastreio r left join equipe eq on eq.id = r.equipe_id where r.militar_id = m.id
                           order by (${cobre('r')}) desc, r.desde desc limit 1) o on true
      where m.id = $1
      order by (${cobre('l')}) desc nulls last
      limit 1`,
    [militarId, unidadeId, data],
  );
  const d = rows[0];
  if (!d) return null;
  if (d.jornada) return d;
  const dias = diasDoMes(mes);
  const ligacao = (
    await c.query<{ no_mes: boolean; achavel: boolean }>(
      `select (${comEscalas ? "exists (select 1 from alocacao a where a.militar_id = $1 and a.unidade_id = $2::uuid and to_char(a.data, 'YYYY-MM') = $3)" : 'false and $3::text is not null'}
               or exists (select 1 from vinculo_externo ve where ve.militar_id = $1 and ve.unidade_id = $2::uuid and ve.desde <= $6::date and (ve.ate is null or ve.ate >= $5::date))
               or exists (select 1 from rastreio r where r.militar_id = $1 and r.desde <= $6::date and (r.ate is null or r.ate >= $5::date) and ${noAlcanceNoPeriodo('r.unidade_id', 2, 5, 6)})) as no_mes,
              ((exists (select 1 from vinculo_externo ve where ve.militar_id = $1 and ve.unidade_id = $2::uuid)
                or exists (select 1 from rastreio r where r.militar_id = $1 and (r.unidade_id = $2::uuid or ${noAlcanceNoDia('r.unidade_id', 2, 4)})))
               and exists (select 1 from militar m left join lateral (select r.quadro_id from rastreio r where r.militar_id = m.id
                                                   order by (r.desde <= $4::date and (r.ate is null or r.ate >= $4::date)) desc, r.desde desc limit 1) l on true
                            where m.id = $1 and ${SO_QBMG_OU_SEM_QUADRO})) as achavel`,
      [militarId, unidadeId, mes, hojeRecife(), dias[0]!, dias.at(-1)!],
    )
  ).rows[0]!;
  return ligacao.no_mes || ligacao.achavel ? d : null;
}

/** O militar está na Grade desta unidade no mês da data por outro motivo que não ter sido escalado aqui (6.159: lotação, vínculo, alcance ou a busca)? */
export async function temLugarSemEscala(c: Consulta, unidadeId: string, militarId: string, data: string): Promise<boolean> {
  return (await dadosDoMilitar(c, unidadeId, militarId, data, false)) !== null;
}

/** `daGrade` (6.111): a unidade de cima de cuja Grade o painel foi aberto, para quem tem nível nela (a rota confere); o serviço lançado por ela também é daqui. */
export async function montarPainelDoDia(c: Consulta, unidadeId: string, militarId: string, data: string, daGrade: string = unidadeId): Promise<PainelDoDia | null> {
  const mes = data.slice(0, 7);
  const m = await dadosDoMilitar(c, unidadeId, militarId, data);
  if (!m) return null;
  // 6.215: o painel só lê, nada o muda no meio: o que ele lê das guarnições e das alocações do militar vale para todas as escalas e faixas dele e para a Grade de cima
  const lido: LidoNoPedido = { memo: novoMemoDoPedido(), janela: await lerJanela(c, [militarId], somarDias(data, -1), somarDias(data, 1)), equipeDoDia: novosCiclosLidos() };
  const jornada = m.jornada ?? m.jornada_real ?? 'pronto';

  // o afastamento que cobre o dia, com o período inteiro (o painel escreve "Afastado: Férias, de 10 a 19/12/2026"). Também para quem só a busca acha (decisão de 3/12, 6.103)
  const afastamento =
    (
      await c.query<{ tipo: string; inicio: string; fim: string }>(
        "select ta.nome as tipo, to_char(a.inicio, 'YYYY-MM-DD') as inicio, to_char(a.fim, 'YYYY-MM-DD') as fim from afastamento a join tipo_afastamento ta on ta.id = a.tipo_afastamento_id where a.militar_id = $1 and a.inicio <= $2::date and a.fim >= $2::date limit 1",
        [militarId, data],
      )
    ).rows[0] ?? null;

  const marcadas = (await c.query<{ inicio_min: number; fim_min: number }>('select inicio_min, fim_min from disponibilidade where militar_id = $1 and data = $2::date', [militarId, data])).rows;
  const disponibilidade = unirFaixas(marcadas.map((r) => ({ inicio: r.inicio_min, fim: r.fim_min }))).map((f) => ({ inicio: hhmm(f.inicio), fim: hhmm(f.fim) }));

  // os serviços do dia
  const doDia = (
    await c.query<{
      id: string; escala_id: string | null; escala: string; servico_id: string; servico: string; cor: string; tipo: string; letra: string; inicio: string; fim: string;
      guarnicao: string | null; funcao: string | null; outra: boolean; sigla: string; em_rascunho: boolean; quem_tira: 'pronto' | 'adm' | 'ambas';
    }>(
      // 6.96: os serviços do dia em qualquer unidade; os de outra unidade vêm com a marca (só para ler)
      `select a.id, a.escala_id, coalesce(e.nome, '') as escala, s.id as servico_id, s.nome as servico, s.cor, s.tipo, s.quem_tira, t.letra,
              to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, g.nome as guarnicao, f.nome as funcao, (a.unidade_id <> $3 and a.unidade_id <> $4) as outra, un.sigla,
              (a.escala_id is not null and coalesce(k.estado, 'rascunho') in ('rascunho', 'previa')) as em_rascunho
         from alocacao a left join escala e on e.id = a.escala_id join servico s on s.id = a.servico_id join unidade un on un.id = a.unidade_id join turno t on t.id = a.turno_id
         left join escala_estado k on k.escala_id = a.escala_id and k.unidade_id = a.unidade_id and k.mes = date_trunc('month', a.data)::date
         left join guarnicao g on g.id = a.guarnicao_id left join funcao f on f.id = a.funcao_id
        where a.militar_id = $1 and a.data = $2::date
        order by t.inicio, s.nome`,
      [militarId, data, unidadeId, daGrade],
    )
  ).rows;
  const acumulos = doDia.length
    ? (
        await c.query<{ alocacao_id: string; guarnicao: string; funcao: string }>(
          `select x.alocacao_id, g.nome as guarnicao, f.nome as funcao from alocacao_acumulo x join guarnicao g on g.id = x.guarnicao_id join funcao f on f.id = x.funcao_id
            where x.alocacao_id = any($1::uuid[]) order by f.nome, g.nome`,
          [doDia.map((a) => a.id)],
        )
      ).rows
    : [];
  const permutas = await permutasAutorizadas(c, doDia.map((a) => a.id));
  // o serviço de outra unidade (6.96) vem só com o que a Grade mostra (qual, horário e onde): a escala, a guarnição e a função são de lá, e a escala dela pode ainda ser rascunho
  const servicos: ServicoNoDia[] = doDia.map((a) => ({
    alocacaoId: a.id, escalaId: a.outra ? null : a.escala_id, escala: a.outra ? '' : a.escala,
    servico: { id: a.servico_id, nome: a.servico, cor: a.cor, tipo: a.tipo },
    letra: a.letra, inicio: a.inicio, fim: a.fim, guarnicao: a.outra ? null : a.guarnicao, funcao: a.outra ? null : a.funcao,
    acumulaCom: a.outra ? [] : acumulos.filter((x) => x.alocacao_id === a.id).map((x) => `${x.funcao} ${x.guarnicao}`),
    ...(a.outra ? { deOutraUnidade: { unidadeSigla: a.sigla, emRascunho: a.em_rascunho } } : {}),
    ...(permutas.has(a.id) ? { permuta: { id: permutas.get(a.id)!.id, numero: permutas.get(a.id)!.numero, deixou: { posto: permutas.get(a.id)!.original.posto, nomeGuerra: permutas.get(a.id)!.original.nomeGuerra } } } : {}),
  }));

  // 6.129 (RN-03; 6.265, RN-174: pela marca "Quem tira" do serviço): o serviço que a jornada dele não aceita (o Adm já lançado no Pronto, ou o do Pronto no Saldo; o dado antigo não é apagado) aparece com a frase da regra, junto dos choques. Só vale com ele lotado aqui no dia: a jornada de um período que já acabou
  // (quem saiu daqui e tira o Pronto de outra unidade) não conta
  const lotadoNoDia = !!m.jornada && !!m.desde && m.desde <= data && (m.ate === null || m.ate >= data);
  const quemTiraDe = new Map(doDia.map((a) => [a.id, a.quem_tira]));
  const daJornada = violacoesDaJornada(servicos.map((s) => ({ mat: militarId, dia: data, servico: s.servico.nome, turno: s.letra, quemTira: quemTiraDe.get(s.alocacaoId) ?? 'ambas', jornada: lotadoNoDia ? jornada : null })));
  const choques = [...(await frasesDeChoque(c, unidadeId, militarId, data, await horariosDaUnidade(c, unidadeId, data.slice(0, 7)), lido.janela)), ...new Set(daJornada.map((v) => v.texto))];

  // o afastado também tem opções: dá para escalar mesmo assim (o painel mostra o aviso e manda `mesmoAfastado`); nada é bloqueado
  // fora do vínculo no dia (6.95): o painel mostra os serviços e o motivo, sem opções
  const daLinha = m.pode_lancar ? await opcoesDoDia(c, unidadeId, militarId, data, mes, cnhParaEscala(m), lido, !!afastamento) : [];
  // 6.121: na linha de uma unidade de baixo, aberta da Grade de cima, também as escalas da unidade da Grade em que ele pode entrar
  const opcoes = daGrade === unidadeId ? daLinha : await comAsDaGrade(c, daLinha, daGrade, militarId, data, mes, lido, !!afastamento);

  // 6.96: quem não é lotado aqui (um trazido de outra unidade) leva o rótulo da lotação dele. 6.99: também quem saiu da unidade no meio do mês, nos dias depois da saída (e antes da chegada).
  // 6.121: é a lotação que cobre o dia, fora da unidade do painel e da árvore dela; se nenhuma de fora cobre o dia, não aparece
  let unidadeDeOrigem: string | null = null;
  if (!lotadoNoDia) {
    const origem = (
      await c.query<{ unidade_id: string }>(
        `select r.unidade_id from rastreio r join unidade un on un.id = r.unidade_id join unidade alvo on alvo.id = $3
          where r.militar_id = $1 and r.desde <= $2::date and (r.ate is null or r.ate >= $2::date) and not un.caminho <@ alvo.caminho
          order by r.desde desc limit 1`,
        [militarId, data, unidadeId],
      )
    ).rows[0];
    if (origem) unidadeDeOrigem = (await rotuloDaLotacao(c, [origem.unidade_id], data)).get(origem.unidade_id) ?? null;
  }

  return {
    militar: { militarId: m.id, posto: m.posto, nomeGuerra: m.nome_guerra, matricula: m.matricula, equipe: m.jornada ? m.equipe : m.equipe_real, jornada, cnh: m.motorista ? m.cnh : [], voluntarioPjes: m.voluntario_pjes },
    // com opção da Grade de cima, há onde lançar mesmo fora do vínculo da linha (6.121)
    data, unidadeDeOrigem, afastamento, disponibilidade, servicos, choques, opcoes, semLancar: m.pode_lancar || opcoes.length ? null : MSG_FORA_DO_VINCULO,
  };
}

type Servico = OpcaoDeServico['servicos'][number];

/** As opções sem os serviços em que `fora` vale; a opção que fica sem serviço sai. */
const semOsTurnos = (opcoes: OpcaoDeServico[], fora: (o: OpcaoDeServico, s: Servico) => boolean): OpcaoDeServico[] =>
  opcoes.flatMap((o) => {
    const servicos = o.servicos.filter((s) => !fora(o, s));
    return servicos.length ? [{ ...o, servicos, semVoluntariado: servicos[0]!.semVoluntariado }] : [];
  });

/**
 * As opções da linha de baixo com as da unidade da Grade (6.121), na elegibilidade de quando ela escala o militar sem o botão. As da unidade da Grade levam a sigla e lançam nela (`unidadeId`). Sem
 * repetir o mesmo serviço e turno: a escala (ou o serviço sem escala) que é da própria unidade da Grade, lida também pela linha, fica a da Grade; nos outros casos, fica a da linha.
 */
async function comAsDaGrade(c: Consulta, daLinha: OpcaoDeServico[], daGrade: string, militarId: string, data: string, mes: string, lido: LidoNoPedido, afastado: boolean): Promise<OpcaoDeServico[]> {
  const m = await dadosDoMilitar(c, daGrade, militarId, data);
  if (!m?.pode_lancar) return daLinha;
  const deCima = await opcoesDoDia(c, daGrade, militarId, data, mes, cnhParaEscala(m), lido, afastado);
  if (!deCima.length) return daLinha;
  const donaDe = (o: OpcaoDeServico) => o.escalaId ?? o.servicos[0]!.servicoId;
  const { rows } = await c.query<{ sigla: string; proprias: string[] }>(
    `select sigla, array(select id from escala where unidade_id = $1 and id = any($2::uuid[]) union all select id from servico where unidade_id = $1 and id = any($2::uuid[])) as proprias
       from unidade where id = $1`,
    [daGrade, deCima.map(donaDe)],
  );
  const { sigla, proprias } = rows[0]!;
  const chave = (o: OpcaoDeServico, s: Servico) => `${o.escalaId}|${s.turnoId}`;
  const daPropria = new Set(deCima.filter((o) => proprias.includes(donaDe(o))).flatMap((o) => o.servicos.map((s) => chave(o, s))));
  const linha = semOsTurnos(daLinha, (o, s) => daPropria.has(chave(o, s)));
  const oferecidos = new Set(linha.flatMap((o) => o.servicos.map((s) => s.turnoId)));
  return [...linha, ...semOsTurnos(deCima, (_, s) => oferecidos.has(s.turnoId)).map((o) => ({ ...o, unidadeId: daGrade, escala: `${o.escala} (${sigla})` }))];
}

/** Os choques que tocam o dia, como frases. Usa as alocações do dia anterior ao seguinte, em todas as unidades; o expediente é só o lançado pela pré-escala (6.71). */
async function frasesDeChoque(
  c: Consulta, unidadeId: string, militarId: string, data: string, regras: HorariosDeChoque, lida: JanelaLida,
): Promise<string[]> {
  const { horarios } = regras;
  // 6.37: o choque olha todas as unidades (o serviço de outra seção leva a sigla: "Pronto (2ª SB)")
  const janela = await alocacoesDaJanela(c, [militarId], somarDias(data, -1), somarDias(data, 1), unidadeId, lida);
  somarOutrasUnidades(regras, janela);
  const existentes: AlocChoque[] = janela.map((a) => ({ mat: militarId, dia: a.data, turno: a.letra, servico: a.servico }));
  const faixa = (servico: string, turno: string) => {
    const h = horarios[`${servico}|${turno}`];
    return h ? textoFaixa(hhmm(h.ini % 1440), hhmm((h.ini + h.dur) % 1440)) : '';
  };
  const lado = (l: Choque['a']) => `${l.servico} ${l.turno} (${faixa(l.servico, l.turno)})${l.dia === data ? '' : ` do dia ${diaMes(l.dia)}`}`;
  const doDia = detectarChoques(existentes, horarios, { tiramDoExpediente: regras.tiramDoExpediente, descansoDoPjes: regras.descansoDoPjes }).choques.filter((x) => x.a.dia === data || x.b.dia === data);
  // 6.108: o descanso depois do PJES e o bloco de PJES têm as frases próprias (as da recusa, decisão D)
  return doDia.map((x) => {
    if (x.tipo === 'descanso') return `${MSG_DESCANSO_DO_PJES}: ${lado(x.a)} e ${lado(x.b)}`;
    if (x.tipo === 'bloco') return `${MSG_BLOCO_DE_PJES}: ${lado(x.a)} e ${lado(x.b)}`;
    return `Choque de horário: ${lado(x.a)} com ${lado(x.b)}`;
  });
}

/** O serviço PJES ou diária tem cota neste mês e ela aceita mais um neste dia (o total não acabou, o máximo do dia não bateu e o resto não está reservado)? Sem cota, não. */
async function cotaAceitaNoDia(c: Consulta, unidadeId: string, servicoId: string, nome: string, data: string): Promise<boolean> {
  return (await recusaDaCota(c, { unidadeId, servicoId, nomeDoServico: nome, data })) === null;
}

/**
 * "Adicionar serviço neste dia": para cada escala ativa e cada faixa dos turnos dela, onde ele entra (vagas com função livre e CNH que vale para a escala, e "Sem guarnição"); depois, os serviços
 * sem escala (6.106), um turno por opção. As leituras que se repetem entre as faixas (os candidatos, os horários, o que o militar tem) vão ao banco uma vez só.
 */
async function opcoesDoDia(consulta: Consulta, unidadeId: string, militarId: string, data: string, mes: string, habilitadas: string[], lido: LidoNoPedido, ignorarAfastamento = false): Promise<OpcaoDeServico[]> {
  const c = comMemoria(consulta);
  // 6.234 (RN-167): o militar do Pronto só tem o Pronto como opção no dia da equipe dele; o ciclo da lotação é lido uma vez no pedido
  const { equipeDoDia } = lido;
  const escalas = await escalasParaLeitura(c, unidadeId, mes);
  const resultado: OpcaoDeServico[] = [];
  const cotaAceita = new Map<string, boolean>();
  for (const e of escalas) {
    const faixas = (
      await c.query<{ inicio: string; fim: string }>(
        `select distinct to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim
           from servicos_da_escala($1, $2, $3::date) es join turno t on t.servico_id = es.servico_id order by 1, 2`,
        [e.id, unidadeId, data],
      )
    ).rows;
    const vinculo = (await vinculosDaEscala(c, e.id, { unidadeId, mes }, lido.memo)).find((v) => v.vigencia <= mes);
    // 6.307.2: a escala que reúne um serviço de papel (rodízio, administrativo ou operacional) é a escala ordinária: nela o que não é diária vai para a aba Ordinário; nas outras, tudo vai para Operações
    const ordinaria = (await c.query<{ ordinaria: boolean }>(`select exists (select 1 from servicos_da_escala($1, $2, $3::date) es where ${ehDeAlgumPapelSql('es.servico_id', '$2')}) as ordinaria`, [e.id, unidadeId, data])).rows[0]!.ordinaria;
    for (const f of faixas) {
      const { avaliados } = await avaliarFaixa(c, { escalaId: e.id, unidadeId, data, inicio: f.inicio, fim: f.fim, guarnicaoId: null, funcaoId: null, ignorarAfastamento }, militarId, { janela: lido.janela, equipeDoDia });
      const a = avaliados[0];
      if (!a || a.militarMotivo) continue;
      // 6.72: serviço PJES ou diária só aparece se o mês tem cota dele que aceita este dia; Pronto, Saldo e Expediente (ordinários) não dependem da cota
      const livres = a.porTurno.filter((t) => t.motivo === null || t.motivo === SEM_VOLUNTARIADO);
      const comCota = [];
      for (const t of livres) {
        if (t.turno.tipo === 'ordinario') {
          comCota.push(t);
          continue;
        }
        if (!cotaAceita.has(t.turno.servicoId)) cotaAceita.set(t.turno.servicoId, await cotaAceitaNoDia(c, unidadeId, t.turno.servicoId, t.turno.nome, data));
        if (cotaAceita.get(t.turno.servicoId)) comCota.push(t);
      }
      const possiveis = comCota.map((t) => ({ servicoId: t.turno.servicoId, turnoId: t.turno.turnoId, nome: t.turno.nome, semVoluntariado: t.motivo === SEM_VOLUNTARIADO, tipo: t.turno.tipo }));
      if (!possiveis.length) continue;
      // as vagas da faixa em que ele entra: guarnição e função com lugar e com a CNH que ele tem
      const guarnicaoIds = (vinculo?.itens ?? []).filter((i) => i.inicio.slice(0, 5) === f.inicio && i.fim.slice(0, 5) === f.fim).map((i) => i.guarnicaoId);
      const vagas: { guarnicaoId: string; guarnicao: string; funcaoId: string; funcao: string }[] = [];
      if (guarnicaoIds.length) {
        const versoes = await versoesDasGuarnicoes(c, guarnicaoIds, lido.memo);
        const nomes = new Map((await c.query<{ id: string; nome: string }>('select id, nome from guarnicao where id = any($1::uuid[])', [guarnicaoIds])).rows.map((g) => [g.id, g.nome]));
        // as vagas da faixa com a CNH que ele tem; quantos ocupam cada uma vem de uma consulta só para a faixa (6.219), e só se há vaga para conferir
        const candidatas = guarnicaoIds.flatMap((gid) => {
          const versao = versaoNoMes(versoes.get(gid) ?? [], mes);
          return versao?.ativa ? versao.composicao.filter((fn) => !fn.cnhExigida || habilitadas.includes(fn.cnhExigida as never)).map((fn) => ({ gid, fn })) : [];
        });
        const ocupantes = await ocupantesDasFuncoes(c, e.id, data, f, candidatas.length ? guarnicaoIds : [], unidadeId);
        for (const { gid, fn } of candidatas) {
          if (!cabeMaisUm(ocupantes.get(`${gid.toLowerCase()}|${fn.funcaoId.toLowerCase()}`) ?? 0, fn.maximo)) continue;
          vagas.push({ guarnicaoId: gid, guarnicao: nomes.get(gid) ?? '', funcaoId: fn.funcaoId, funcao: fn.funcao });
        }
      }
      // da aba Ordinário só o que não é diária, na escala ordinária; uma diária reunida na mesma escala, mesmo na mesma faixa, é opção
      // própria das Operações: separar os dois grupos evita que a diária leve o Pronto junto para a outra aba
      const fixos = ordinaria ? possiveis.filter((x) => x.tipo !== 'diaria') : [];
      const outros = ordinaria ? possiveis.filter((x) => x.tipo === 'diaria') : possiveis;
      for (const [servicos, ordinario] of [[fixos, true], [outros, false]] as const) {
        if (!servicos.length) continue;
        const base = { escalaId: e.id, escala: e.nome, inicio: f.inicio, fim: f.fim, servicos, semVoluntariado: servicos[0]!.semVoluntariado, ordinario };
        for (const v of vagas) resultado.push({ ...base, ...v });
        resultado.push({ ...base, guarnicaoId: null, guarnicao: null, funcaoId: null, funcao: null });
      }
    }
  }
  const semEscala = await turnosSemEscala(c, unidadeId, mes);
  // 6.307.2: o serviço sem escala é da aba Ordinário quando cumpre um papel (o Expediente), e não pelo nome
  const deAlgumPapel = new Set(
    semEscala.length
      ? (await c.query<{ id: string }>(`select x.id from unnest($1::uuid[]) as x(id) where ${ehDeAlgumPapelSql('x.id', '$2::uuid')}`, [[...new Set(semEscala.map((t) => t.servicoId))], unidadeId])).rows.map((r) => r.id)
      : [],
  );
  for (const t of semEscala) {
    const { avaliados } = await avaliarFaixa(c, { escalaId: null, turnos: [t], unidadeId, data, inicio: t.inicio, fim: t.fim, guarnicaoId: null, funcaoId: null, ignorarAfastamento }, militarId, { janela: lido.janela, equipeDoDia });
    const a = avaliados[0];
    const motivo = a?.porTurno[0]?.motivo;
    if (!a || a.militarMotivo || (motivo !== null && motivo !== SEM_VOLUNTARIADO)) continue;
    if (t.tipo !== 'ordinario' && !(await cotaAceitaNoDia(c, unidadeId, t.servicoId, t.nome, data))) continue;
    const semVoluntariado = motivo === SEM_VOLUNTARIADO;
    resultado.push({
      escalaId: null, escala: 'Sem escala', semEscala: true, inicio: t.inicio, fim: t.fim, guarnicaoId: null, guarnicao: null, funcaoId: null, funcao: null,
      servicos: [{ servicoId: t.servicoId, turnoId: t.turnoId, nome: t.nome, letra: t.letra, semVoluntariado, tipo: t.tipo }], semVoluntariado, ordinario: deAlgumPapel.has(t.servicoId),
    });
  }
  return resultado;
}
