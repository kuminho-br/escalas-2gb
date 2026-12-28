// As funções padrão do Pronto (6.182): a guarnição e a função em que a pré-escala põe cada militar do Pronto nos turnos A e B, por escala, unidade e mês. "Sem padrão" é a ausência de linha. A janela
// "Funções padrão" lê (`padroesDoMes`) e grava (`gravarPadroes`) o mês inteiro. Mês nunca salvo copia o último mês salvo (a marca de `funcao_padrao_mes`, mesmo vazio); sem ele, só a sugestão do adjunto de dia (RN-144).
import { mesParaData, somarMeses, type NovosPadroes, type PadraoDoMilitar, type PadroesDoMes, type VagaDoPadrao } from 'contratos';
import { rodizioQueSeLanca } from '../cadastros/servico-do-papel.ts';
import { cnhParaEscala, compararAntiguidade, diasDoMes, motivoDaCnh, PRE_ESCALA, type Militar } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { funcaoDoAdjunto } from './funcao-do-adjunto.ts';
import { chaveDaFaixa, guarnicoesPorFaixa } from './leitura.ts';
import { equipesDoCiclo } from './pre-escala.ts';
import { PODE_SER_ESCALADO, SO_QBMG_OU_SEM_QUADRO } from './quadros-da-escala.ts';

/** O padrão não cabe na escala do mês (a janela não deixa escolher): a rota responde 400, com o motivo de cada militar. */
export class PadraoInvalido extends Error {
  constructor(readonly campos: Record<string, string>) {
    super('Há padrões que não cabem nesta escala.');
  }
}
export const MSG_MILITAR_FORA = 'Este militar não é do Pronto desta escala neste mês.';
export const MSG_GUARNICAO_FORA = 'Esta guarnição não é do Pronto desta escala neste mês.';
export const MSG_FUNCAO_FORA = 'Esta função não é da guarnição.';
export const MSG_ACUMULO_REPETIDO = 'O acúmulo repete uma função que ele já tem.';
export const MSG_ACUMULO_DO_ADJUNTO = 'A função do adjunto de dia não se acumula.';
export const MSG_RESERVA_DE_OUTRA_EQUIPE = 'A reserva precisa ser da mesma equipe.';
export const MSG_RESERVA_DE_SI = 'A reserva precisa ser outro militar.';
export const MSG_RESERVA_DO_ADJUNTO = 'A vaga do adjunto de dia não tem reserva.';

type Guarnicao = PadroesDoMes['guarnicoes'][number];
type MilitarDoPronto = { militarId: string; equipeId: string; posto: string; postoOrdem: number; nomeGuerra: string; matricula: string; antiguidade: number | null; motorista: boolean; cnh: string[] };

/** O Pronto da escala no mês: os turnos A e B do serviço Pronto, e as guarnições de cada faixa com os turnos em que existem (na ordem da Escala do mês: a faixa A e depois a B). */
export async function guarnicoesDoPronto(c: Consulta, escalaId: string, unidadeId: string, mes: string): Promise<Guarnicao[]> {
  const turnos = (
    await c.query<{ nome: string; letra: 'A' | 'B'; inicio: string; fim: string; rodizio: boolean }>(
      // 6.307.1: o Pronto é o serviço do papel do rodízio na unidade, e não o de nome "Pronto" (6.310: o que se lança, e não também o de cima que a unidade deixou de usar)
      `select s.nome, t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, ${rodizioQueSeLanca('s.id', '$3', '$4')} as rodizio
         from servicos_da_escala($1, $3, $4::date) es join servico s on s.id = es.servico_id join turno t on t.servico_id = s.id
        where s.tipo = 'ordinario' and t.letra = any($2) order by t.letra`,
      [escalaId, PRE_ESCALA.TURNOS, unidadeId, mesParaData(mes)],
    )
  ).rows.filter((t) => t.rodizio);
  const porFaixa = await guarnicoesPorFaixa(c, escalaId, mes, unidadeId);
  const lista = new Map<string, Guarnicao>();
  for (const t of turnos) {
    for (const g of porFaixa.get(chaveDaFaixa(t.inicio, t.fim)) ?? []) {
      const ja = lista.get(g.guarnicaoId);
      if (ja) ja.turnos.push(t.letra);
      else lista.set(g.guarnicaoId, { guarnicaoId: g.guarnicaoId, nome: g.nome, sigla: g.viatura, turnos: [t.letra], funcoes: g.composicao.map((f) => ({ funcaoId: f.funcaoId, funcao: f.funcao, minimo: f.minimo, maximo: f.maximo, cnhExigida: f.cnhExigida })) });
    }
  }
  return [...lista.values()];
}

/** A ordem da pré-escala: o posto mais antigo e, nele, a antiguidade (`compararAntiguidade`). */
const comoMilitar = (x: MilitarDoPronto) => ({ mat: x.militarId, m: { mat: x.militarId, posto: x.posto, postoOrdem: x.postoOrdem, antig: x.antiguidade } as Militar });
export const porAntiguidadeDoPronto = (x: MilitarDoPronto, y: MilitarDoPronto) => compararAntiguidade(comoMilitar(x), comoMilitar(y));

/** Os militares do Pronto do mês, por equipe do ciclo: a equipe do dia 1, ou, se ele só entra no Pronto depois, a do primeiro dia em que entra (decisão B). */
async function militaresDoPronto(c: Consulta, unidadeId: string, mes: string, equipeIds: string[]): Promise<MilitarDoPronto[]> {
  const { rows } = await c.query<{ id: string; equipe_id: string; posto: string; posto_ordem: number; nome_guerra: string; matricula: string; antiguidade: number | null; motorista: boolean; cnh: string[] }>(
    `select distinct on (m.id) m.id, l.equipe_id, p.sigla as posto, p.ordem as posto_ordem, m.nome_guerra, m.matricula, m.antiguidade, m.motorista, m.cnh
       from rastreio l join militar m on m.id = l.militar_id join posto_grad p on p.id = m.posto_grad_id
      where l.unidade_id = $1 and l.jornada = 'pronto' and ${PODE_SER_ESCALADO} and ${SO_QBMG_OU_SEM_QUADRO} and l.equipe_id = any($4::uuid[])
        and l.desde < $3::date and (l.ate is null or l.ate >= $2::date)
      order by m.id, greatest(l.desde, $2::date), l.desde`,
    [unidadeId, mesParaData(mes), mesParaData(somarMeses(mes, 1)), equipeIds],
  );
  return rows.map((r) => ({ militarId: r.id, equipeId: r.equipe_id, posto: r.posto, postoOrdem: r.posto_ordem, nomeGuerra: r.nome_guerra, matricula: r.matricula, antiguidade: r.antiguidade, motorista: r.motorista, cnh: r.cnh ?? [] }));
}

/** "férias de 1 a 15/1": o tipo em minúsculas e o período que toca o mês; com mais de um afastamento, separados por "; ". */
function textoDoAfastamento(tipo: string, inicio: string, fim: string, mes: string): string {
  const d = (data: string) => Number(data.slice(8, 10));
  const m = (data: string) => Number(data.slice(5, 7));
  const dentro = (data: string) => data.slice(0, 7) === mes;
  const periodo = dentro(inicio) && dentro(fim) ? `${d(inicio)} a ${d(fim)}/${m(fim)}` : `${d(inicio)}/${m(inicio)} a ${d(fim)}/${m(fim)}`;
  return `${tipo.toLowerCase()} de ${periodo}`;
}

/** O que está gravado para o mês: as linhas da escala e da unidade, com os acúmulos de cada militar na ordem gravada. */
async function linhasDoMes(c: Consulta, escalaId: string, unidadeId: string, mes: string): Promise<Map<string, PadraoDoMilitar>> {
  const chave = [escalaId, unidadeId, mesParaData(mes)];
  const { rows } = await c.query<{ militar_id: string; guarnicao_id: string; funcao_id: string; reserva_militar_id: string | null }>(
    'select militar_id, guarnicao_id, funcao_id, reserva_militar_id from funcao_padrao where escala_id = $1 and unidade_id = $2 and mes = $3::date',
    chave,
  );
  const linhas = new Map<string, PadraoDoMilitar>(rows.map((r) => [r.militar_id, { guarnicaoId: r.guarnicao_id, funcaoId: r.funcao_id, acumulos: [], reservaId: r.reserva_militar_id }]));
  const acumulos = (
    await c.query<{ militar_id: string; guarnicao_id: string; funcao_id: string }>(
      'select militar_id, guarnicao_id, funcao_id from funcao_padrao_acumulo where escala_id = $1 and unidade_id = $2 and mes = $3::date order by ordem',
      chave,
    )
  ).rows;
  for (const r of acumulos) linhas.get(r.militar_id)?.acumulos.push({ guarnicaoId: r.guarnicao_id, funcaoId: r.funcao_id });
  return linhas;
}

/** O mês foi salvo alguma vez (6.182.1: a marca, que existe mesmo quando o mês foi salvo sem nenhum padrão)? */
async function mesSalvo(c: Consulta, escalaId: string, unidadeId: string, mes: string): Promise<boolean> {
  const { rows } = await c.query('select 1 from funcao_padrao_mes where escala_id = $1 and unidade_id = $2 and mes = $3::date', [escalaId, unidadeId, mesParaData(mes)]);
  return rows.length > 0;
}

/** O que a pré-escala e a janela leem do mês: os padrões (gravados, copiados do mês anterior ou só a sugestão) e o contexto do Pronto. */
export type ContextoDosPadroes = PadroesDoMes & {
  /** o padrão do adjunto de dia: a primeira guarnição do Pronto que tem a função do adjunto cadastrada nas Configurações da escala (nulo sem a função ou sem guarnição com ela) */
  adjunto: PadraoDoMilitar | null;
  /** o padrão guardado de quem não cabe mais na escala (a guarnição ou a função saiu): a janela o mostra "sem padrão", e a pré-escala o põe sem função, com o aviso */
  invalidos: Map<string, PadraoDoMilitar>;
  /** os acúmulos guardados que não cabem mais (a guarnição ou a função saiu), de quem tem a principal válida: a pré-escala avisa (6.192) */
  acumulosDeFora: Map<string, VagaDoPadrao[]>;
};

/**
 * Os padrões do mês: os gravados; sem eles, os do mês anterior (a cópia, com a sugestão do adjunto refeita); sem eles, só a sugestão. A sugestão é do mais antigo de cada equipe que não está afastado
 * no dia 1, com o padrão do adjunto de dia (a função do adjunto cadastrada nas Configurações da escala e a primeira guarnição do Pronto que a tem). Nunca grava: ler não muda o mês.
 */
export async function padroesDoMesComContexto(c: Consulta, escalaId: string, unidadeId: string, mes: string): Promise<ContextoDosPadroes> {
  const guarnicoes = await guarnicoesDoPronto(c, escalaId, unidadeId, mes);
  const equipes = (await equipesDoCiclo(c, unidadeId, mes)).equipes;
  const militares = (await militaresDoPronto(c, unidadeId, mes, equipes.map((e) => e.id))).sort(porAntiguidadeDoPronto);
  const funcaoAdjuntoId = (await funcaoDoAdjunto(c, unidadeId)).funcaoAdjuntoId;
  const guarnicaoDoAdjunto = funcaoAdjuntoId ? guarnicoes.find((g) => g.funcoes.some((f) => f.funcaoId === funcaoAdjuntoId)) : undefined;
  const adjunto: PadraoDoMilitar | null = funcaoAdjuntoId && guarnicaoDoAdjunto ? { guarnicaoId: guarnicaoDoAdjunto.guarnicaoId, funcaoId: funcaoAdjuntoId, acumulos: [], reservaId: null } : null;

  const ids = militares.map((m) => m.militarId);
  const afastamentos = ids.length
    ? (
        await c.query<{ militar_id: string; tipo: string; inicio: string; fim: string }>(
          `select f.militar_id, t.nome as tipo, to_char(f.inicio, 'YYYY-MM-DD') as inicio, to_char(f.fim, 'YYYY-MM-DD') as fim
             from afastamento f join tipo_afastamento t on t.id = f.tipo_afastamento_id
            where f.militar_id = any($1::uuid[]) and f.inicio < $3::date and f.fim >= $2::date order by f.inicio, f.id`,
          [ids, mesParaData(mes), mesParaData(somarMeses(mes, 1))],
        )
      ).rows
    : [];
  const dia1 = `${mes}-01`;
  const dias = diasDoMes(mes);
  const afastadoOMesInteiro = (id: string) => dias.every((d) => afastamentos.some((a) => a.militar_id === id && a.inicio <= d && a.fim >= d));
  const afastadoNoDia1 = (id: string) => afastamentos.some((a) => a.militar_id === id && a.inicio <= dia1 && a.fim >= dia1);

  let origem: PadroesDoMes['origem'] = 'gravado';
  let copiadoDe: string | null = null;
  let brutos = new Map<string, PadraoDoMilitar>();
  // os acúmulos de quem era o adjunto no mês copiado: voltam se ele for o sugerido de novo
  const doAdjuntoCopiado = new Map<string, VagaDoPadrao[]>();
  if (await mesSalvo(c, escalaId, unidadeId, mes)) brutos = await linhasDoMes(c, escalaId, unidadeId, mes);
  else {
    // o último mês anterior salvo (com a marca, mesmo que vazio) e não só o imediatamente anterior: o mês copiado que ninguém salvou não quebra a cadeia, e o mês salvo vazio copia o vazio
    const anterior = (
      await c.query<{ mes: string }>(
        `select to_char(max(mes), 'YYYY-MM') as mes from funcao_padrao_mes where escala_id = $1 and unidade_id = $2 and mes < $3::date`,
        [escalaId, unidadeId, mesParaData(mes)],
      )
    ).rows[0]?.mes;
    if (anterior) {
      origem = 'copiado';
      copiadoDe = anterior;
      // a cópia leva tudo, menos o padrão de adjunto: a sugestão do mês novo o refaz
      const doAnterior = [...(await linhasDoMes(c, escalaId, unidadeId, anterior))];
      for (const [id, p] of doAnterior) if (p.funcaoId === funcaoAdjuntoId) doAdjuntoCopiado.set(id, p.acumulos);
      brutos = new Map(doAnterior.filter(([, p]) => p.funcaoId !== funcaoAdjuntoId));
    } else origem = 'primeiro';
  }
  const valido = (p: VagaDoPadrao) => guarnicoes.find((g) => g.guarnicaoId === p.guarnicaoId)?.funcoes.some((f) => f.funcaoId === p.funcaoId) ?? false;
  const invalidos = new Map([...brutos].filter(([id, p]) => ids.includes(id) && !valido(p)));
  const padrao = new Map([...brutos].filter(([id, p]) => ids.includes(id) && valido(p)));
  const sugeridos = new Set<string>();
  if (origem !== 'gravado' && adjunto) {
    for (const e of equipes) {
      const primeiro = militares.find((m) => m.equipeId === e.id && !afastadoNoDia1(m.militarId));
      if (primeiro) {
        padrao.set(primeiro.militarId, { ...adjunto, acumulos: doAdjuntoCopiado.get(primeiro.militarId) ?? [] });
        sugeridos.add(primeiro.militarId);
      }
    }
  }

  // 6.193: a reserva só vale na mesma equipe do titular neste mês (a copiada de quem mudou de equipe não vem), e a vaga do adjunto não tem reserva
  const equipeDe = new Map(militares.map((m) => [m.militarId, m.equipeId]));
  for (const [id, p] of padrao) {
    if (p.reservaId && (p.funcaoId === funcaoAdjuntoId || equipeDe.get(p.reservaId) !== equipeDe.get(id))) padrao.set(id, { ...p, reservaId: null });
  }

  // o acúmulo que não cabe mais na escala sai da lista (a janela não teria como mostrar), e vai à parte para os avisos
  const acumulosDeFora = new Map<string, VagaDoPadrao[]>();
  // o da função que passou a ser a do adjunto de dia também não se aplica
  const aplica = (a: VagaDoPadrao) => valido(a) && a.funcaoId !== funcaoAdjuntoId;
  for (const [id, p] of padrao) {
    const deFora = p.acumulos.filter((a) => !aplica(a));
    if (!deFora.length) continue;
    acumulosDeFora.set(id, deFora);
    padrao.set(id, { ...p, acumulos: p.acumulos.filter(aplica) });
  }

  // a guarnição do padrão guardado que saiu do Pronto da escala: o militar volta sem padrão, e a linha dele diz qual era (só quando não ficou com outro padrão, como a sugestão do adjunto)
  const fora = (g: string) => !guarnicoes.some((x) => x.guarnicaoId === g);
  // 6.197: os acúmulos que saíram da lista e que a linha precisa dizer: os da principal que deixou de valer e os que não se aplicam mais (os de guarnição que saiu, com a principal válida, já têm o aviso dela)
  const saidas = new Map<string, VagaDoPadrao[]>();
  for (const [id, p] of invalidos) {
    const ficam = padrao.get(id)?.acumulos ?? [];
    saidas.set(id, p.acumulos.filter((a) => !ficam.some((b) => b.guarnicaoId === a.guarnicaoId && b.funcaoId === a.funcaoId)));
  }
  for (const [id, lista] of acumulosDeFora) saidas.set(id, [...(saidas.get(id) ?? []), ...lista.filter((a) => !fora(a.guarnicaoId))]);
  const todas = [...saidas.values()].flat();
  const nomesDe = async (tabela: 'guarnicao' | 'funcao', ids: string[]) =>
    new Map(ids.length ? (await c.query<{ id: string; nome: string }>(`select id, nome from ${tabela} where id = any($1::uuid[])`, [[...new Set(ids)]])).rows.map((r) => [r.id, r.nome]) : []);
  const guarnicaoDasSaidas = await nomesDe('guarnicao', todas.map((a) => a.guarnicaoId));
  const funcaoDasSaidas = await nomesDe('funcao', todas.map((a) => a.funcaoId));
  const idsDeFora = [...new Set([...invalidos.values(), ...[...acumulosDeFora.values()].flat()].map((p) => p.guarnicaoId).filter(fora))];
  const nomesDeFora = new Map(idsDeFora.length ? (await c.query<{ id: string; nome: string }>('select id, nome from guarnicao where id = any($1::uuid[])', [idsDeFora])).rows.map((g) => [g.id, g.nome]) : []);
  const avisoGuarnicao = (m: MilitarDoPronto): string | null => {
    const guardado = invalidos.get(m.militarId);
    if (guardado && !padrao.has(m.militarId) && fora(guardado.guarnicaoId)) return `A guarnição do padrão (${nomesDeFora.get(guardado.guarnicaoId) ?? 'sem nome'}) não está mais nesta escala. Ele fica sem padrão até você trocar.`;
    const acumulo = acumulosDeFora.get(m.militarId)?.find((a) => fora(a.guarnicaoId));
    return acumulo ? `A guarnição de um acúmulo (${nomesDeFora.get(acumulo.guarnicaoId) ?? 'sem nome'}) não está mais nesta escala. Ele sai no próximo salvamento.` : null;
  };
  const avisoCnh = (m: MilitarDoPronto, p: PadraoDoMilitar | undefined): string | null => {
    const exigida = p ? guarnicoes.find((g) => g.guarnicaoId === p.guarnicaoId)?.funcoes.find((f) => f.funcaoId === p.funcaoId)?.cnhExigida : null;
    if (!exigida) return null;
    const motivo = motivoDaCnh({ motorista: m.motorista, cnh: m.cnh }, exigida);
    if (!motivo) return null;
    if (motivo === 'Fora do quadro de motoristas') return `Pede CNH ${exigida}; ele tem a CNH, mas não está no quadro de motoristas. Entra sem função até você trocar.`;
    return `Pede CNH ${exigida}; no cadastro ${m.cnh.length ? `ele tem ${m.cnh.join(', ')}` : 'ele não tem CNH'}. Entra sem função até você trocar.`;
  };
  return {
    mes, origem, copiadoDe, guarnicoes, adjunto, invalidos, acumulosDeFora, funcaoDoAdjuntoId: funcaoAdjuntoId ?? null,
    // a equipe sem militar do Pronto no mês não tem o que mostrar na janela
    equipes: equipes.filter((e) => militares.some((m) => m.equipeId === e.id)).map((e) => ({
      equipeId: e.id,
      nome: e.nome,
      militares: militares
        .filter((m) => m.equipeId === e.id)
        .map((m) => ({
          militarId: m.militarId, posto: m.posto, nomeGuerra: m.nomeGuerra, matricula: m.matricula, cnh: m.cnh, motorista: m.motorista,
          afastamento: afastamentos.filter((a) => a.militar_id === m.militarId).map((a) => textoDoAfastamento(a.tipo, a.inicio, a.fim, mes)).join('; ') || null,
          afastadoOMesInteiro: afastadoOMesInteiro(m.militarId),
          padrao: padrao.get(m.militarId) ?? null, sugestao: sugeridos.has(m.militarId), avisoCnh: avisoCnh(m, padrao.get(m.militarId)), avisoGuarnicao: avisoGuarnicao(m),
          acumulosQueSairam: (saidas.get(m.militarId) ?? []).map((a) => `${funcaoDasSaidas.get(a.funcaoId) ?? 'sem nome'}, ${guarnicaoDasSaidas.get(a.guarnicaoId) ?? 'sem nome'}`),
        })),
    })),
  };
}

/** Os padrões do mês, como a janela os lê (sem o contexto interno da pré-escala). */
export async function padroesDoMes(c: Consulta, escalaId: string, unidadeId: string, mes: string): Promise<PadroesDoMes> {
  const { adjunto: _a, invalidos: _i, acumulosDeFora: _f, ...padroes } = await padroesDoMesComContexto(c, escalaId, unidadeId, mes);
  return padroes;
}

/**
 * Grava o mês inteiro: a lista substitui as linhas do mês (quem não está nela fica sem padrão), numa transação só, e marca o mês como salvo, mesmo com a lista vazia (6.182.1). Pega a trava de escala,
 * unidade e mês: dois salvamentos ao mesmo tempo esperam um ao outro, e o último grava por cima, sem erro de chave. Recusa, por militar, o padrão que não cabe (a janela não o deixa escolher): militar que
 * não é do Pronto da escala, guarnição que não é do Pronto dela, função que não é da guarnição, militar repetido; e, no acúmulo (6.192), o que repete uma função dele e o da função do adjunto de dia.
 */
export async function gravarPadroes(c: Consulta, usuarioId: string, escalaId: string, unidadeId: string, mes: string, corpo: NovosPadroes): Promise<void> {
  await c.query('select pg_advisory_xact_lock(hashtext($1))', [`funcao-padrao|${escalaId}|${unidadeId}|${mes}`]);
  const guarnicoes = await guarnicoesDoPronto(c, escalaId, unidadeId, mes);
  const equipes = (await equipesDoCiclo(c, unidadeId, mes)).equipes;
  const equipeDe = new Map((await militaresDoPronto(c, unidadeId, mes, equipes.map((e) => e.id))).map((m) => [m.militarId, m.equipeId]));
  const funcaoAdjuntoId = (await funcaoDoAdjunto(c, unidadeId)).funcaoAdjuntoId;
  const recusaDaVaga = (v: VagaDoPadrao) => {
    const g = guarnicoes.find((x) => x.guarnicaoId === v.guarnicaoId);
    if (!g) return MSG_GUARNICAO_FORA;
    return g.funcoes.some((f) => f.funcaoId === v.funcaoId) ? null : MSG_FUNCAO_FORA;
  };
  const recusaDoAcumulo = (p: NovosPadroes['padroes'][number]) => {
    const dele = new Set([`${p.guarnicaoId}|${p.funcaoId}`]);
    for (const a of p.acumulos) {
      const chave = `${a.guarnicaoId}|${a.funcaoId}`;
      if (dele.has(chave)) return MSG_ACUMULO_REPETIDO;
      dele.add(chave);
      const recusa = recusaDaVaga(a) ?? (a.funcaoId === funcaoAdjuntoId ? MSG_ACUMULO_DO_ADJUNTO : null);
      if (recusa) return recusa;
    }
    return null;
  };
  const recusaDaReserva = (p: NovosPadroes['padroes'][number]) => {
    if (!p.reservaId) return null;
    if (p.funcaoId === funcaoAdjuntoId) return MSG_RESERVA_DO_ADJUNTO;
    if (p.reservaId === p.militarId) return MSG_RESERVA_DE_SI;
    return equipeDe.get(p.reservaId) === equipeDe.get(p.militarId) ? null : MSG_RESERVA_DE_OUTRA_EQUIPE;
  };
  const campos: Record<string, string> = {};
  const vistos = new Set<string>();
  for (const p of corpo.padroes) {
    let recusa: string | null = null;
    if (!equipeDe.has(p.militarId)) recusa = MSG_MILITAR_FORA;
    else if (vistos.has(p.militarId)) recusa = 'Este militar aparece mais de uma vez.';
    else recusa = recusaDaVaga(p) ?? recusaDoAcumulo(p) ?? recusaDaReserva(p);
    if (recusa) campos[p.militarId] = recusa;
    vistos.add(p.militarId);
  }
  if (Object.keys(campos).length) throw new PadraoInvalido(campos);
  await c.query('delete from funcao_padrao where escala_id = $1 and unidade_id = $2 and mes = $3::date', [escalaId, unidadeId, mesParaData(mes)]);
  if (corpo.padroes.length) {
    await c.query(
      `insert into funcao_padrao (escala_id, unidade_id, mes, militar_id, guarnicao_id, funcao_id, reserva_militar_id)
       select $1, $2, $3::date, x.m, x.g, x.f, x.r from unnest($4::uuid[], $5::uuid[], $6::uuid[], $7::uuid[]) as x(m, g, f, r)`,
      [escalaId, unidadeId, mesParaData(mes), corpo.padroes.map((p) => p.militarId), corpo.padroes.map((p) => p.guarnicaoId), corpo.padroes.map((p) => p.funcaoId), corpo.padroes.map((p) => p.reservaId)],
    );
  }
  // os acúmulos das linhas apagadas saíram na cascata
  const acumulos = corpo.padroes.flatMap((p) => p.acumulos.map((a, i) => ({ ...a, militarId: p.militarId, ordem: i + 1 })));
  if (acumulos.length) {
    await c.query(
      `insert into funcao_padrao_acumulo (escala_id, unidade_id, mes, militar_id, guarnicao_id, funcao_id, ordem)
       select $1, $2, $3::date, x.m, x.g, x.f, x.o from unnest($4::uuid[], $5::uuid[], $6::uuid[], $7::int[]) as x(m, g, f, o)`,
      [escalaId, unidadeId, mesParaData(mes), acumulos.map((a) => a.militarId), acumulos.map((a) => a.guarnicaoId), acumulos.map((a) => a.funcaoId), acumulos.map((a) => a.ordem)],
    );
  }
  await c.query(
    `insert into funcao_padrao_mes (escala_id, unidade_id, mes, salvo_por) values ($1, $2, $3::date, $4)
     on conflict (escala_id, unidade_id, mes) do update set salvo_por = excluded.salvo_por, salvo_em = now()`,
    [escalaId, unidadeId, mesParaData(mes), usuarioId],
  );
}
