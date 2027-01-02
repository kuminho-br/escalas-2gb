// Escalar, remover e desfazer a remoção (telas: "Escolher militar", "Remover", "Desfazer").
// A conferência e a gravação acontecem na mesma transação; a recusa sai como Recusa (409) com a frase que a tela mostra.
import type { AlocacaoResolvida, DesfazerResolucao, Movimento, NovaAlocacao, NovaAlocacaoSemEscala, NovoAcumulo, ResolverChoque } from 'contratos';
import { MSG_BLOCO_DIFERENTE } from 'contratos';
import { motivoDaCnh } from 'dominio';
import { CADASTRO, temPapel } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { fraseDoDesfazer, type MotivoDaCota, recusaDaCotaComMotivo } from '../cadastros/cota-do-servico.ts';
import { ehDoPapelSql } from '../cadastros/servico-do-papel.ts';
import { vinculosDaEscala } from '../cadastros/escalas.ts';
import { guarnicaoDaVaga } from '../cadastros/guarnicoes-da-unidade.ts';
import { versaoNoMes } from '../cadastros/guarnicoes-regras.ts';
import { novoMemoDoPedido, versoesDasGuarnicoes, type MemoDoPedido } from '../cadastros/guarnicoes.ts';
import { avaliarFaixa, motivoDeFora, podeTirarDe, podeTirarDoExpediente, SEM_VOLUNTARIADO } from './elegibilidade.ts';
import { Recusa } from './recusa.ts';
import { turnosSemEscala } from './sem-escala.ts';

export { Recusa };

/** A frase de quando o militar já está escalado naquele serviço e turno (o "Desfazer" da desativação a reconhece). */
export const JA_ESCALADO_NO_TURNO = 'Este militar já está escalado neste turno.';

/** A recusa de pôr mais um militar por causa da cota (6.72). O "Desfazer" (6.81) a troca pela frase própria dele, que depende do motivo (6.147): leva o serviço, o mês, o motivo e o dia. */
export class RecusaDaCota extends Recusa {
  constructor(mensagem: string, readonly servico: string, readonly mes: string, readonly motivo: MotivoDaCota, readonly data: string) {
    super(mensagem);
  }
}

/** A recusa por falta de nível de acesso (403), como a de `exigirPapel`, mas dentro da transação. */
export class Proibida extends Error {}

/** Lançar sem escala um serviço que não tem a marca (6.106), ou que a unidade não enxerga no mês: 400. */
export class UsaEscala extends Error {
  constructor() {
    super('Este serviço usa escala: escolha a escala.');
  }
}

type VagaConferida = { funcao: string; maximo: number | null; cnhExigida: string | null };

/** Cabe mais um militar na função: a função sem limite (`maximo` nulo, 6.134) sempre cabe; com número, só enquanto há lugar. */
export const cabeMaisUm = (ocupantes: number, maximo: number | null): boolean => maximo === null || ocupantes < maximo;

/** A vaga existe nesta faixa neste mês: guarnição vinculada à faixa (vínculo vigente), ativa, e função da composição dela. */
async function conferirVaga(tx: Consulta, escalaId: string, mes: string, faixa: { inicio: string; fim: string }, modeloId: string, funcaoId: string, unidadeId: string, memo: MemoDoPedido = novoMemoDoPedido()): Promise<VagaConferida> {
  // 6.213: o vínculo já leu a versão desta guarnição; quem confere várias vagas no mesmo pedido passa o `memo` e lê cada vínculo e cada versão uma vez só
  const vinculo = (await vinculosDaEscala(tx, escalaId, { unidadeId, mes }, memo)).find((v) => v.vigencia <= mes);
  const naFaixa = vinculo?.itens.some((i) => i.modeloId === modeloId && i.inicio === faixa.inicio && i.fim === faixa.fim);
  const versao = versaoNoMes((await versoesDasGuarnicoes(tx, [modeloId], memo)).get(modeloId) ?? [], mes);
  if (!naFaixa || !versao?.ativa) throw new Recusa('Esta guarnição não está nesta faixa neste mês.');
  const f = versao.composicao.find((x) => x.funcaoId === funcaoId);
  if (!f) throw new Recusa('Esta função não está na composição da guarnição.');
  return { funcao: f.funcao, maximo: f.maximo, cnhExigida: f.cnhExigida };
}

/**
 * Quantos ocupam cada vaga das guarnições na faixa do dia, numa consulta só (6.219; chave `modeloId|funcaoId`, em minúsculas; a vaga sem ninguém não entra no mapa): as alocações com a vaga como posto
 * e os acúmulos dela (um acúmulo ocupa a função como qualquer outro). Sem guarnição, não consulta.
 */
export async function ocupantesDasFuncoes(tx: Consulta, escalaId: string, data: string, faixa: { inicio: string; fim: string }, modeloIds: string[], unidadeId: string): Promise<Map<string, number>> {
  if (!modeloIds.length) return new Map();
  const { rows } = await tx.query<{ modelo_id: string; funcao_id: string; n: number }>(
    `select o.modelo_id, o.funcao_id, count(*)::int as n from (
       select a.modelo_id, a.funcao_id from alocacao a join turno t on t.id = a.turno_id
        where a.escala_id = $1 and a.unidade_id = $6 and a.data = $2::date and a.modelo_id = any($3::uuid[]) and a.funcao_id is not null and t.inicio = $4::time and t.fim = $5::time
       union all
       select x.modelo_id, x.funcao_id from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id join turno t on t.id = a.turno_id
        where a.escala_id = $1 and a.unidade_id = $6 and a.data = $2::date and x.modelo_id = any($3::uuid[]) and x.funcao_id is not null and t.inicio = $4::time and t.fim = $5::time
     ) o group by o.modelo_id, o.funcao_id`,
    [escalaId, data, modeloIds, faixa.inicio, faixa.fim, unidadeId],
  );
  return new Map(rows.map((r) => [`${r.modelo_id.toLowerCase()}|${r.funcao_id.toLowerCase()}`, r.n]));
}

/**
 * Quantos ocupam a vaga de uma GUARNIÇÃO na faixa do dia, numa consulta só (chave `guarnicaoId|funcaoId`, em minúsculas): duas guarnições do mesmo modelo na mesma faixa têm vagas separadas (9.1.2).
 * Conta as alocações com a vaga como posto e os acúmulos dela.
 */
export async function ocupantesDasGuarnicoes(tx: Consulta, escalaId: string, data: string, faixa: { inicio: string; fim: string }, guarnicaoIds: string[], unidadeId: string): Promise<Map<string, number>> {
  if (!guarnicaoIds.length) return new Map();
  const { rows } = await tx.query<{ guarnicao_id: string; funcao_id: string; n: number }>(
    `select o.guarnicao_id, o.funcao_id, count(*)::int as n from (
       select a.guarnicao_id, a.funcao_id from alocacao a join turno t on t.id = a.turno_id
        where a.escala_id = $1 and a.unidade_id = $6 and a.data = $2::date and a.guarnicao_id = any($3::uuid[]) and a.funcao_id is not null and t.inicio = $4::time and t.fim = $5::time
       union all
       select x.guarnicao_id, x.funcao_id from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id join turno t on t.id = a.turno_id
        where a.escala_id = $1 and a.unidade_id = $6 and a.data = $2::date and x.guarnicao_id = any($3::uuid[]) and x.funcao_id is not null and t.inicio = $4::time and t.fim = $5::time
     ) o group by o.guarnicao_id, o.funcao_id`,
    [escalaId, data, guarnicaoIds, faixa.inicio, faixa.fim, unidadeId],
  );
  return new Map(rows.map((r) => [`${r.guarnicao_id.toLowerCase()}|${r.funcao_id.toLowerCase()}`, r.n]));
}

/** Quantos ocupam a vaga na faixa do dia, somando as guarnições do modelo: as alocações com ela como posto e os acúmulos dela (um acúmulo ocupa a função como qualquer outro). */
export async function ocupantesDaFuncao(tx: Consulta, escalaId: string, data: string, faixa: { inicio: string; fim: string }, modeloId: string, funcaoId: string, unidadeId: string): Promise<number> {
  return (await ocupantesDasFuncoes(tx, escalaId, data, faixa, [modeloId], unidadeId)).get(`${modeloId.toLowerCase()}|${funcaoId.toLowerCase()}`) ?? 0;
}

/** Quantos ocupam a vaga da GUARNIÇÃO na faixa do dia (9.1.2): quem grava confere o lugar pela guarnição, e não pelo modelo. */
export async function ocupantesDaGuarnicao(tx: Consulta, escalaId: string, data: string, faixa: { inicio: string; fim: string }, guarnicaoId: string, funcaoId: string, unidadeId: string): Promise<number> {
  return (await ocupantesDasGuarnicoes(tx, escalaId, data, faixa, [guarnicaoId], unidadeId)).get(`${guarnicaoId.toLowerCase()}|${funcaoId.toLowerCase()}`) ?? 0;
}

/**
 * Devolver um militar a uma vaga: a vaga ainda existe na faixa do dia, ele tem (no quadro de motoristas) a CNH que a função exige e a função tem lugar para mais um.
 * `Recusa` se a vaga já não existe ou se falta a CNH; false se a função está completa.
 */
export async function vagaTemLugar(tx: Consulta, escalaId: string, data: string, faixa: { inicio: string; fim: string }, modeloId: string, funcaoId: string, militar: { motorista: boolean; cnh: string[] }, unidadeId: string, guarnicaoId?: string | null): Promise<boolean> {
  const vaga = await conferirVaga(tx, escalaId, data.slice(0, 7), faixa, modeloId, funcaoId, unidadeId);
  const daGuarnicao = await guarnicaoDaVaga(tx, modeloId, unidadeId, guarnicaoId);
  if (vaga.cnhExigida) {
    const motivo = motivoDaCnh(militar, vaga.cnhExigida);
    if (motivo) throw new Recusa(motivo);
  }
  await travaDaFaixa(tx, escalaId, data, faixa);
  return cabeMaisUm(await ocupantesDaGuarnicao(tx, escalaId, data, faixa, daGuarnicao!, funcaoId, unidadeId), vaga.maximo);
}

const travaDaFaixa = (tx: Consulta, escalaId: string, data: string, faixa: { inicio: string; fim: string }) =>
  // dois escalantes na mesma vaga ao mesmo tempo: o segundo espera o primeiro e confere de novo
  tx.query('select pg_advisory_xact_lock(hashtext($1))', [`${escalaId}|${data}|${faixa.inicio}|${faixa.fim}`]);

/**
 * Escala o militar na vaga e devolve o mês da alocação e `movida`: se, em vez de criar, ela moveu para a vaga quem já estava no turno sem guarnição (6.40). Quem chama não adivinha pela tela nem
 * relendo depois: o "Desfazer" do movido devolve ao turno, e o do criado apaga (6.198).
 */
export async function escalar(tx: Consulta, escalaId: string, d: Omit<NovaAlocacao, 'resolverChoque'>, unidadeId: string, opcoes: { tirarDoExpediente?: boolean; /** a troca tira e põe de volta: o total do serviço não muda, então a cota não é conferida (6.72); o "Desfazer" confere (6.81) */ cotaJaContada?: boolean; /** as alocações que a busca de choques deixa de fora (6.199) */ ignorarAlocacoes?: string[] } = {}): Promise<{ mes: string; movida: boolean }> {
  const turno = (
    await tx.query<{ servico_id: string; inicio: string; fim: string; servico: string; tipo: string }>(
      `select t.servico_id, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, s.nome as servico, s.tipo
         from turno t join servicos_da_escala($1, $3, $4::date) es on es.servico_id = t.servico_id
         join servico s on s.id = t.servico_id where t.id = $2`,
      [escalaId, d.turnoId, unidadeId, d.data],
    )
  ).rows[0];
  if (!turno) throw new Recusa('Este turno não faz parte desta escala.');
  const mes = d.data.slice(0, 7);

  // a vaga: guarnição vinculada a esta faixa no mês (vínculo vigente), ativa, e função da composição dela
  const funcaoDaVaga = d.modeloId && d.funcaoId ? await conferirVaga(tx, escalaId, mes, turno, d.modeloId, d.funcaoId, unidadeId) : null;
  // 9.1.2: a guarnição da vaga (a dada, ou a única do modelo na unidade): o lugar na função é conferido nela
  const guarnicaoId = await guarnicaoDaVaga(tx, d.modeloId, unidadeId, d.guarnicaoId);

  await travaDaFaixa(tx, escalaId, d.data, turno);
  if (funcaoDaVaga && guarnicaoId && d.funcaoId) {
    const n = await ocupantesDaGuarnicao(tx, escalaId, d.data, turno, guarnicaoId, d.funcaoId, unidadeId);
    if (!cabeMaisUm(n, funcaoDaVaga.maximo)) throw new Recusa(`A função ${funcaoDaVaga.funcao} já está completa nesta guarnição.`);
  }
  const igual = (
    await tx.query<{ id: string; escala_id: string | null; unidade_id: string; modelo_id: string | null }>('select id, escala_id, unidade_id, modelo_id from alocacao where militar_id = $1 and data = $2::date and servico_id = $3 and turno_id = $4', [d.militarId, d.data, turno.servico_id, d.turnoId])
  ).rows[0];
  // quem a pré-escala pôs neste turno desta escala sem guarnição (6.40) é movido para a vaga; qualquer outro caso é "já escalado"
  // 6.98.4: só se move a linha desta unidade: a que a dona (ou outra unidade) pôs no turno não é desta, e escolhê-lo aqui é "já escalado"
  const mover = igual && igual.escala_id === escalaId && igual.unidade_id === unidadeId && igual.modelo_id === null && d.modeloId !== null ? igual : null;
  if (igual && !mover) throw new Recusa(JA_ESCALADO_NO_TURNO);
  const motivo = await motivoDeFora(tx, { escalaId, unidadeId, data: d.data, inicio: turno.inicio, fim: turno.fim, modeloId: d.modeloId, funcaoId: d.funcaoId, militarId: d.militarId, turnoId: d.turnoId, tirarDoExpediente: opcoes.tirarDoExpediente, ignorarAfastamento: d.mesmoAfastado, ignorarAlocacoes: opcoes.ignorarAlocacoes });
  // só o voluntariado pode ser contornado: o escalante combina direto com o militar; as demais regras continuam recusando
  if (motivo && motivo !== SEM_VOLUNTARIADO) throw new Recusa(motivo);

  if (mover) {
    await tx.query('update alocacao set modelo_id = $2, guarnicao_id = $4, funcao_id = $3 where id = $1', [mover.id, d.modeloId, d.funcaoId, guarnicaoId]);
    return { mes, movida: true };
  }
  // 6.72: a cota esgotada bloqueia escalar mais um militar em PJES ou diária (a alocação movida acima já está contada); remover nunca é bloqueado
  if (turno.tipo !== 'ordinario' && !opcoes.cotaJaContada) {
    // trava o serviço no mês: dois escalantes ao mesmo tempo (dias ou faixas diferentes) não leem a mesma contagem e passam da cota
    await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`cota|${unidadeId}|${turno.servico_id}|${mes}`]);
    const recusa = await recusaDaCotaComMotivo(tx, { unidadeId, servicoId: turno.servico_id, nomeDoServico: turno.servico, data: d.data });
    if (recusa) throw new RecusaDaCota(recusa.frase, turno.servico, mes, recusa.motivo, d.data);
  }
  try {
    await tx.query(
      `insert into alocacao (militar_id, escala_id, unidade_id, servico_id, turno_id, data, modelo_id, guarnicao_id, funcao_id, origem) values ($1, $2, $8, $3, $4, $5::date, $6, $9, $7, 'manual')`,
      // 6.98.4: a unidade da alocação é a unidade do mês
      [d.militarId, escalaId, turno.servico_id, d.turnoId, d.data, d.modeloId, d.funcaoId, unidadeId, guarnicaoId],
    );
  } catch (e) {
    if ((e as { code?: string } | null)?.code === '23505') throw new Recusa(JA_ESCALADO_NO_TURNO);
    throw e;
  }
  return { mes, movida: false };
}

/**
 * Lança um serviço marcado "Não usa escala nem guarnição" (6.106), sem escala nem vaga, com as conferências de sempre: o turno é de um serviço marcado que a unidade enxerga no mês, o militar pode
 * (só o voluntariado se contorna) e o serviço do tipo PJES ou diária tem cota que aceita o dia. Devolve o id da alocação.
 */
export async function escalarSemEscala(tx: Consulta, d: NovaAlocacaoSemEscala, unidadeId: string): Promise<string> {
  const mes = d.data.slice(0, 7);
  const turno = (await turnosSemEscala(tx, unidadeId, mes)).find((t) => t.turnoId === d.turnoId);
  if (!turno) throw new UsaEscala();
  // dois escalantes no mesmo serviço do mês: o segundo espera o primeiro e confere de novo (a vaga não existe; a trava é a da cota)
  await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`cota|${unidadeId}|${turno.servicoId}|${mes}`]);
  const igual = (await tx.query('select 1 from alocacao where militar_id = $1 and data = $2::date and servico_id = $3 and turno_id = $4', [d.militarId, d.data, turno.servicoId, d.turnoId])).rows.length;
  if (igual) throw new Recusa(JA_ESCALADO_NO_TURNO);
  const motivo = await motivoDeFora(tx, { escalaId: null, turnos: [turno], unidadeId, data: d.data, inicio: turno.inicio, fim: turno.fim, modeloId: null, funcaoId: null, militarId: d.militarId, turnoId: d.turnoId, ignorarAfastamento: d.mesmoAfastado });
  if (motivo && motivo !== SEM_VOLUNTARIADO) throw new Recusa(motivo);
  if (turno.tipo !== 'ordinario') {
    const recusa = await recusaDaCotaComMotivo(tx, { unidadeId, servicoId: turno.servicoId, nomeDoServico: turno.nome, data: d.data });
    if (recusa) throw new RecusaDaCota(recusa.frase, turno.nome, mes, recusa.motivo, d.data);
  }
  try {
    return (
      await tx.query<{ id: string }>(
        "insert into alocacao (militar_id, escala_id, unidade_id, servico_id, turno_id, data, origem) values ($1, null, $2, $3, $4, $5::date, 'manual') returning id",
        [d.militarId, unidadeId, turno.servicoId, d.turnoId, d.data],
      )
    ).rows[0]!.id;
  } catch (e) {
    if ((e as { code?: string } | null)?.code === '23505') throw new Recusa(JA_ESCALADO_NO_TURNO);
    throw e;
  }
}

/**
 * Tira o militar da vaga e guarda a remoção (a pré-escala não o põe de volta nessa combinação), com a vaga de onde ele saiu: guarnição, função e as vagas acumuladas,
 * para o "Desfazer" devolvê-lo ao mesmo lugar. Devolve a escala, o mês e o id da remoção.
 */
export async function remover(tx: Consulta, alocacaoId: string, usuarioId: string): Promise<{ escalaId: string | null; mes: string; remocaoId: string }> {
  const acumulos = (await tx.query<{ modeloId: string; guarnicaoId: string; funcaoId: string }>('select modelo_id as "modeloId", guarnicao_id as "guarnicaoId", funcao_id as "funcaoId" from alocacao_acumulo where alocacao_id = $1', [alocacaoId])).rows;
  const a = (
    await tx.query<{ escala_id: string; unidade_id: string; militar_id: string; servico_id: string; turno_id: string; data: string; modelo_id: string | null; guarnicao_id: string | null; funcao_id: string | null }>(
      `delete from alocacao where id = $1 returning escala_id, unidade_id, militar_id, servico_id, turno_id, to_char(data, 'YYYY-MM-DD') as data, modelo_id, guarnicao_id, funcao_id`,
      [alocacaoId],
    )
  ).rows[0]!;
  const remocaoId = (
    await tx.query<{ id: string }>(
      `insert into remocao (militar_id, escala_id, unidade_id, servico_id, turno_id, data, removida_por, modelo_id, guarnicao_id, funcao_id, acumulos, devolvivel) values ($1, $2, $10, $3, $4, $5::date, $6, $7, $11, $8, $9::jsonb, true)
         on conflict (militar_id, data, servico_id, turno_id) do update set unidade_id = excluded.unidade_id, removida_por = excluded.removida_por, modelo_id = excluded.modelo_id, guarnicao_id = excluded.guarnicao_id, funcao_id = excluded.funcao_id, acumulos = excluded.acumulos, devolvivel = true
         returning id`,
      [a.militar_id, a.escala_id, a.servico_id, a.turno_id, a.data, usuarioId, a.modelo_id, a.funcao_id, JSON.stringify(acumulos), a.unidade_id, a.guarnicao_id],
    )
  ).rows[0]!.id;
  return { escalaId: a.escala_id, mes: a.data.slice(0, 7), remocaoId };
}

/**
 * "Desfazer" uma escalada do lote (6.84): apaga a alocação, sem deixar a marca de remoção (a pré-escala pode escalar de novo). Só vale se ela continua como o lote a deixou: de origem
 * manual, na vaga que a tela diz (guarnição e função, ou as duas nulas) e sem acúmulo; senão a escala mudou desde então e nada muda. Devolve a escala e o mês.
 */
export async function desfazerEscalada(tx: Consulta, alocacaoId: string, vaga: { modeloId: string | null; guarnicaoId?: string | null; funcaoId: string | null }): Promise<{ escalaId: string | null; mes: string }> {
  const a = (
    await tx.query<{ escala_id: string | null; data: string }>(
      // 9.1.2: se a tela diz a guarnição, a alocação continua na vaga dela; sem ela, vale só o modelo (o código de antes)
      `select a.escala_id, to_char(a.data, 'YYYY-MM-DD') as data from alocacao a
        where a.id = $1 and a.origem = 'manual' and a.modelo_id is not distinct from $2::uuid and a.funcao_id is not distinct from $3::uuid and ($4::uuid is null or a.guarnicao_id = $4::uuid)
          and not exists (select 1 from alocacao_acumulo x where x.alocacao_id = a.id) for update`,
      [alocacaoId, vaga.modeloId, vaga.funcaoId, vaga.guarnicaoId ?? null],
    )
  ).rows[0];
  if (!a) throw new Recusa(NAO_DA_PARA_DESFAZER);
  await tx.query('delete from alocacao where id = $1', [alocacaoId]);
  return { escalaId: a.escala_id, mes: a.data.slice(0, 7) };
}

/** Desfaz a remoção. Devolve a escala e o mês. */
export async function desfazerRemocao(tx: Consulta, remocaoId: string): Promise<{ escalaId: string | null; mes: string }> {
  const r = (await tx.query<{ escala_id: string | null; data: string }>(`delete from remocao where id = $1 returning escala_id, to_char(data, 'YYYY-MM-DD') as data`, [remocaoId])).rows[0]!;
  return { escalaId: r.escala_id, mes: r.data.slice(0, 7) };
}

export const NAO_DA_PARA_DESFAZER = 'A escala mudou desde então. Não dá mais para desfazer.';

/**
 * "Desfazer" a remoção: devolve o militar à vaga de onde saiu (mesmo dia, turno, guarnição e função) e às vagas que acumulava, tirando a marca de removido, numa transação.
 * A alocação volta com outro id: `alocacaoId` é o dela (o histórico do lote da Grade, 6.146, troca o id antigo por este).
 * As mesmas regras de escalar valem de novo: se a vaga já foi ocupada, a guarnição saiu da faixa ou o militar já não pode ocupá-la, recusa com NAO_DA_PARA_DESFAZER e nada muda.
 * A remoção antiga, que não guardou a vaga, também recusa: nela só vale "Permitir de novo".
 */
export async function devolverRemocao(tx: Consulta, remocaoId: string, opcoes: { /** o "Desfazer" da resolução do movido (6.199): o choque com essa alocação já existia antes */ ignorarAlocacoes?: string[] } = {}): Promise<{ escalaId: string | null; mes: string; alocacaoId: string }> {
  const r = (
    await tx.query<{ escala_id: string | null; unidade_id: string; militar_id: string; servico_id: string; turno_id: string; data: string; modelo_id: string | null; guarnicao_id: string | null; funcao_id: string | null; acumulos: { modeloId: string; guarnicaoId?: string; funcaoId: string }[]; devolvivel: boolean }>(
      `select escala_id, unidade_id, militar_id, servico_id, turno_id, to_char(data, 'YYYY-MM-DD') as data, modelo_id, guarnicao_id, funcao_id, acumulos, devolvivel from remocao where id = $1 for update`,
      [remocaoId],
    )
  ).rows[0];
  if (!r || !r.devolvivel) throw new Recusa(NAO_DA_PARA_DESFAZER);
  if (r.escala_id === null) {
    // outro serviço sem escala (6.106) foi lançado à mão: volta pelas mesmas conferências do lançar (choque, afastamento, voluntariado e cota)
    // 6.300: o expediente é o Serviço Administrativo da unidade da remoção (ou adaptação dele), e não o nome
    const expediente = (await tx.query<{ e: boolean }>(`select ${ehDoPapelSql('administrativo', '$1::uuid', '$2::uuid')} as e`, [r.servico_id, r.unidade_id])).rows[0]!.e;
    if (!expediente) {
      let alocacaoId: string;
      try {
        alocacaoId = await escalarSemEscala(tx, { militarId: r.militar_id, data: r.data, turnoId: r.turno_id }, r.unidade_id);
      } catch (e) {
        if (e instanceof RecusaDaCota) throw new Recusa(fraseDoDesfazer(e));
        throw e instanceof Recusa || e instanceof UsaEscala ? new Recusa(NAO_DA_PARA_DESFAZER) : e;
      }
      return { escalaId: null, mes: r.data.slice(0, 7), alocacaoId };
    }
    // o expediente do Adm (6.40) volta como estava, sem vaga nem acúmulo
    const ocupado = (await tx.query('select 1 from alocacao where militar_id = $1 and data = $2::date and servico_id = $3 and turno_id = $4', [r.militar_id, r.data, r.servico_id, r.turno_id])).rows.length;
    if (ocupado) throw new Recusa(NAO_DA_PARA_DESFAZER);
    const volta = (await tx.query<{ id: string }>("insert into alocacao (militar_id, escala_id, unidade_id, servico_id, turno_id, data, origem) values ($1, null, $5, $2, $3, $4::date, 'pre_escala') returning id", [r.militar_id, r.servico_id, r.turno_id, r.data, r.unidade_id])).rows[0]!.id;
    return { escalaId: null, mes: r.data.slice(0, 7), alocacaoId: volta };
  }
  try {
    // a remoção devolve à MESMA guarnição (9.1.2); a de antes da 0138 não tinha a coluna, e o banco a preencheu pela unidade
    await escalar(tx, r.escala_id, { militarId: r.militar_id, data: r.data, turnoId: r.turno_id, modeloId: r.modelo_id, ...(r.guarnicao_id ? { guarnicaoId: r.guarnicao_id } : {}), funcaoId: r.funcao_id }, r.unidade_id, opcoes);
  } catch (e) {
    // o serviço tinha saído da conta da cota: voltar passa pela mesma conferência do escalar (6.81)
    if (e instanceof RecusaDaCota) throw new Recusa(fraseDoDesfazer(e));
    throw e instanceof Recusa ? new Recusa(NAO_DA_PARA_DESFAZER) : e;
  }
  // as vagas acumuladas voltam se ainda couberem: o que não cabe mais fica de fora, sem desfazer o resto
  const nova = (await tx.query<{ id: string }>('select id from alocacao where militar_id = $1 and data = $2::date and servico_id = $3 and turno_id = $4', [r.militar_id, r.data, r.servico_id, r.turno_id])).rows[0]!.id;
  for (const x of r.acumulos) {
    await tx.query('savepoint acumulo_devolvido');
    try {
      await acumular(tx, nova, x);
      await tx.query('release savepoint acumulo_devolvido');
    } catch {
      await tx.query('rollback to savepoint acumulo_devolvido');
    }
  }
  return { escalaId: r.escala_id, mes: r.data.slice(0, 7), alocacaoId: nova };
}

/** O militar de uma alocação ocupa também esta vaga (acúmulo de funções). Devolve a escala e o mês. */
export async function acumular(tx: Consulta, alocacaoId: string, d: NovoAcumulo): Promise<{ escalaId: string; mes: string }> {
  const a = (
    await tx.query<{ escala_id: string; unidade_id: string; data: string; modelo_id: string | null; guarnicao_id: string | null; funcao_id: string | null; motorista: boolean; cnh: string[]; inicio: string; fim: string }>(
      `select a.escala_id, a.unidade_id, to_char(a.data, 'YYYY-MM-DD') as data, a.modelo_id, a.guarnicao_id, a.funcao_id, m.motorista, m.cnh, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim
         from alocacao a join turno t on t.id = a.turno_id join militar m on m.id = a.militar_id where a.id = $1`,
      [alocacaoId],
    )
  ).rows[0]!;
  const mes = a.data.slice(0, 7);
  if (!a.modelo_id || !a.funcao_id) throw new Recusa('Escolha uma vaga de guarnição para este militar antes de acumular.');
  // a vaga que ele já ocupa precisa ser de um card (vinculada à faixa neste mês, guarnição ativa, função na composição); senão ele está em "Sem guarnição"
  const memo = novoMemoDoPedido();
  await conferirVaga(tx, a.escala_id, mes, a, a.modelo_id, a.funcao_id, a.unidade_id, memo).catch((e) => {
    throw e instanceof Recusa ? new Recusa('Escolha uma vaga de guarnição para este militar antes de acumular.') : e;
  });
  const vaga = await conferirVaga(tx, a.escala_id, mes, a, d.modeloId, d.funcaoId, a.unidade_id, memo);
  // 9.1.2: o acúmulo é numa guarnição certa: a dada, ou a única do modelo na unidade
  const guarnicaoId = (await guarnicaoDaVaga(tx, d.modeloId, a.unidade_id, d.guarnicaoId))!;

  await travaDaFaixa(tx, a.escala_id, a.data, a);
  const jaOcupaMsg = `Este militar já ocupa uma vaga de ${vaga.funcao} nesta guarnição.`;
  const naOriginal = a.guarnicao_id === guarnicaoId && a.funcao_id === d.funcaoId;
  const emAcumulo = (await tx.query('select 1 from alocacao_acumulo where alocacao_id = $1 and guarnicao_id = $2 and funcao_id = $3', [alocacaoId, guarnicaoId, d.funcaoId])).rows.length > 0;
  if (naOriginal || emAcumulo) throw new Recusa(jaOcupaMsg);
  if (vaga.cnhExigida) {
    const motivo = motivoDaCnh(a, vaga.cnhExigida);
    if (motivo) throw new Recusa(motivo);
  }
  if (!cabeMaisUm(await ocupantesDaGuarnicao(tx, a.escala_id, a.data, a, guarnicaoId, d.funcaoId, a.unidade_id), vaga.maximo)) {
    throw new Recusa(`A função ${vaga.funcao} já está completa nesta guarnição.`);
  }
  try {
    await tx.query('insert into alocacao_acumulo (alocacao_id, modelo_id, guarnicao_id, funcao_id) values ($1, $2, $4, $3)', [alocacaoId, d.modeloId, d.funcaoId, guarnicaoId]);
  } catch (e) {
    if ((e as { code?: string } | null)?.code === '23505') throw new Recusa(jaOcupaMsg);
    throw e;
  }
  return { escalaId: a.escala_id, mes };
}

export const MSG_TIRE_O_ACUMULO = 'Tire o acúmulo antes de mudar de função.';

/**
 * Muda o militar de uma alocação para outra vaga (guarnição e função) do MESMO turno e da mesma escala (6.74): a mesma alocação, só com a vaga nova. Não passa por `escalar`:
 * o total do serviço não muda, então não confere cota nem choque. Recusa (409) o expediente lançado (sem escala), quem tem acúmulo, a vaga que não existe nesta faixa,
 * a que exige CNH que ele não tem e a função completa.
 */
export async function mudarDeVaga(tx: Consulta, alocacaoId: string, vaga: { modeloId: string; guarnicaoId?: string | null; funcaoId: string }): Promise<{ escalaId: string; mes: string }> {
  const a = (
    await tx.query<{ escala_id: string | null; unidade_id: string; data: string; modelo_id: string | null; guarnicao_id: string | null; funcao_id: string | null; motorista: boolean; cnh: string[]; inicio: string; fim: string }>(
      `select a.escala_id, a.unidade_id, to_char(a.data, 'YYYY-MM-DD') as data, a.modelo_id, a.guarnicao_id, a.funcao_id, m.motorista, m.cnh, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim
         from alocacao a join turno t on t.id = a.turno_id join militar m on m.id = a.militar_id where a.id = $1 for update of a`,
      [alocacaoId],
    )
  ).rows[0];
  if (!a || !a.escala_id) throw new Recusa(NAO_DA_PARA_DESFAZER);
  if ((await tx.query('select 1 from alocacao_acumulo where alocacao_id = $1 limit 1', [alocacaoId])).rows.length > 0) throw new Recusa(MSG_TIRE_O_ACUMULO);
  const mes = a.data.slice(0, 7);
  const alvo = await conferirVaga(tx, a.escala_id, mes, a, vaga.modeloId, vaga.funcaoId, a.unidade_id);
  const guarnicaoId = (await guarnicaoDaVaga(tx, vaga.modeloId, a.unidade_id, vaga.guarnicaoId))!;
  if (a.guarnicao_id === guarnicaoId && a.funcao_id === vaga.funcaoId) throw new Recusa(`Este militar já ocupa uma vaga de ${alvo.funcao} nesta guarnição.`);
  if (alvo.cnhExigida) {
    const motivo = motivoDaCnh(a, alvo.cnhExigida);
    if (motivo) throw new Recusa(motivo);
  }
  await travaDaFaixa(tx, a.escala_id, a.data, a);
  if (!cabeMaisUm(await ocupantesDaGuarnicao(tx, a.escala_id, a.data, a, guarnicaoId, vaga.funcaoId, a.unidade_id), alvo.maximo)) throw new Recusa(`A função ${alvo.funcao} já está completa nesta guarnição.`);
  await tx.query('update alocacao set modelo_id = $2, guarnicao_id = $4, funcao_id = $3 where id = $1', [alocacaoId, vaga.modeloId, vaga.funcaoId, guarnicaoId]);
  return { escalaId: a.escala_id, mes };
}

export const MSG_ESCALA_MUDOU = 'A escala mudou enquanto você mexia. A tela foi atualizada.';

/**
 * Dar função arrastando (6.76): de um a oito movimentos de alocações do MESMO turno (mesma escala, dia e faixa), numa operação só. A exceção (6.97) é o trecho de quem emenda turnos: os
 * movimentos de um militar só podem ser de turnos, faixas e dias diferentes (cada um é conferido no seu turno). A troca de blocos (6.267, decidida em 18/12) é a outra: militares diferentes
 * em turnos diferentes só passam se todos ocupam o mesmo conjunto de turnos, na mesma escala e dia (senão, `MSG_BLOCO_DIFERENTE`). Cada um vai de `de` (a posição que a tela viu) para
 * `para` (uma vaga, ou nulo: sem função, no mesmo turno). Não passa por `escalar`: o total do serviço não muda, então não confere cota nem choque.
 * A ordem importa: as conferências do lugar na vaga vêm depois de gravar, porque numa troca a vaga passa um instante com dois. Qualquer recusa desfaz tudo (é uma transação).
 * O Desfazer é a mesma operação com `de` e `para` trocados. Devolve a escala e o mês.
 */
export async function moverNoTurno(tx: Consulta, movimentos: Movimento[]): Promise<{ escalaId: string; mes: string }> {
  const ids = [...new Set(movimentos.map((m) => m.alocacaoId))].sort();
  const lidas = (
    await tx.query<{ id: string; militar_id: string; escala_id: string | null; unidade_id: string; data: string; modelo_id: string | null; guarnicao_id: string | null; funcao_id: string | null; motorista: boolean; cnh: string[]; inicio: string; fim: string }>(
      `select a.id, a.militar_id, a.escala_id, a.unidade_id, to_char(a.data, 'YYYY-MM-DD') as data, a.modelo_id, a.guarnicao_id, a.funcao_id, m.motorista, m.cnh, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim
         from alocacao a join turno t on t.id = a.turno_id join militar m on m.id = a.militar_id where a.id = any($1::uuid[]) order by a.id for update of a`,
      [ids],
    )
  ).rows;
  // alguma sumiu ou é expediente lançado (sem escala): a escala mudou desde que a tela leu
  if (lidas.length !== ids.length || lidas.some((a) => !a.escala_id)) throw new Recusa(MSG_ESCALA_MUDOU);
  const primeira = lidas[0]!;
  const escalaId = primeira.escala_id!;
  // turnos diferentes só no trecho de quem emenda (6.97): todos os movimentos são do mesmo militar
  const doMesmoTurno = lidas.every((a) => a.escala_id === escalaId && a.data === primeira.data && a.inicio === primeira.inicio && a.fim === primeira.fim);
  if (!doMesmoTurno && lidas.some((a) => a.militar_id !== primeira.militar_id)) {
    // troca de blocos (6.267): mesma escala e dia, e todos os militares com o mesmo conjunto de turnos
    if (!lidas.every((a) => a.escala_id === escalaId && a.data === primeira.data)) throw new Recusa('Só dá para mover dentro do mesmo turno.');
    const turnosDe = new Map<string, Set<string>>();
    for (const a of lidas) turnosDe.set(a.militar_id, (turnosDe.get(a.militar_id) ?? new Set()).add(`${a.inicio}|${a.fim}`));
    const [primeiro, ...demais] = [...turnosDe.values()];
    if (demais.some((t) => t.size !== primeiro!.size || [...t].some((k) => !primeiro!.has(k)))) throw new Recusa(MSG_BLOCO_DIFERENTE);
  }
  // cada turno tocado é travado, sempre na mesma ordem (dois escalantes mexendo em turnos parecidos não se prendem um ao outro)
  const turnos = new Map(lidas.map((a) => [`${a.escala_id}|${a.data}|${a.inicio}|${a.fim}`, a] as const));
  for (const [, a] of [...turnos].sort(([x], [y]) => x.localeCompare(y))) await travaDaFaixa(tx, a.escala_id!, a.data, a);
  const alocacao = new Map(lidas.map((a) => [a.id, a]));
  const igual = (a: string | null, b: string | undefined) => (a ?? null) === (b ?? null);
  for (const m of movimentos) {
    const a = alocacao.get(m.alocacaoId)!;
    // 9.1.2: a tela que diz a guarnição de onde a alocação saiu também é conferida por ela
    if (!igual(a.modelo_id, m.de?.modeloId) || !igual(a.funcao_id, m.de?.funcaoId) || (m.de?.guarnicaoId && a.guarnicao_id !== m.de.guarnicaoId)) throw new Recusa(MSG_ESCALA_MUDOU);
  }
  if ((await tx.query('select 1 from alocacao_acumulo where alocacao_id = any($1::uuid[]) limit 1', [ids])).rows.length > 0) throw new Recusa(MSG_TIRE_O_ACUMULO);
  // as vagas de destino, por turno: a conferência e a contagem de depois de gravar valem no turno da alocação que se move
  const vagas = new Map<string, { vaga: VagaConferida; turno: (typeof lidas)[number]; guarnicaoId: string; funcaoId: string }>();
  const guarnicaoDoMovimento = new Map<Movimento, string>();
  const memo = novoMemoDoPedido();
  for (const m of movimentos) {
    if (!m.para) continue;
    const a = alocacao.get(m.alocacaoId)!;
    const vaga = await conferirVaga(tx, a.escala_id!, a.data.slice(0, 7), a, m.para.modeloId, m.para.funcaoId, a.unidade_id, memo);
    if (vaga.cnhExigida) {
      const motivo = motivoDaCnh(a, vaga.cnhExigida);
      if (motivo) throw new Recusa(motivo);
    }
    // 9.1.2: a vaga de destino é da guarnição dada, ou da única do modelo na unidade
    const guarnicaoId = (await guarnicaoDaVaga(tx, m.para.modeloId, a.unidade_id, m.para.guarnicaoId))!;
    guarnicaoDoMovimento.set(m, guarnicaoId);
    vagas.set(`${a.escala_id}|${a.data}|${a.inicio}|${a.fim}|${guarnicaoId}|${m.para.funcaoId}`, { vaga, turno: a, guarnicaoId, funcaoId: m.para.funcaoId });
  }
  for (const m of movimentos) {
    await tx.query('update alocacao set modelo_id = $2, guarnicao_id = $4, funcao_id = $3 where id = $1', [m.alocacaoId, m.para?.modeloId ?? null, m.para?.funcaoId ?? null, guarnicaoDoMovimento.get(m) ?? null]);
  }
  for (const { vaga, turno, guarnicaoId, funcaoId } of vagas.values()) {
    // depois de gravar, quem passa do máximo não cabia (a função sem limite não passa nunca)
    if (!cabeMaisUm((await ocupantesDaGuarnicao(tx, turno.escala_id!, turno.data, turno, guarnicaoId, funcaoId, turno.unidade_id)) - 1, vaga.maximo)) throw new Recusa(`A função ${vaga.funcao} já está completa nesta guarnição.`);
  }
  // 6.99: o que volta é a escala e o mês da alocação de data mais cedo (e não da de menor id)
  const maisCedo = [...lidas].sort((x, y) => x.data.localeCompare(y.data) || x.inicio.localeCompare(y.inicio))[0]!;
  return { escalaId: maisCedo.escala_id!, mes: maisCedo.data.slice(0, 7) };
}

/** Tira só a vaga acumulada: o militar continua na vaga original e não há remoção. Devolve a escala e o mês. */
export async function tirarAcumulo(tx: Consulta, acumuloId: string): Promise<{ escalaId: string; mes: string }> {
  const a = (
    await tx.query<{ escala_id: string; data: string }>(
      `select a.escala_id, to_char(a.data, 'YYYY-MM-DD') as data from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id where x.id = $1`,
      [acumuloId],
    )
  ).rows[0]!;
  // o que foi tirado à mão fica guardado: gerar a pré-escala de novo não o devolve (6.192)
  await tx.query('insert into alocacao_acumulo_retirado (alocacao_id, modelo_id, guarnicao_id, funcao_id) select alocacao_id, modelo_id, guarnicao_id, funcao_id from alocacao_acumulo where id = $1 on conflict do nothing', [acumuloId]);
  await tx.query('delete from alocacao_acumulo where id = $1', [acumuloId]);
  return { escalaId: a.escala_id, mes: a.data.slice(0, 7) };
}

export const MSG_NAO_CHOCA = 'Este serviço não choca com esta vaga. Atualize a lista e tente de novo.';
export const MSG_SEM_PODER_LA = 'Você não pode tirar o militar deste serviço: ele é de uma escala de fora da sua unidade ou de uma unidade acima da sua.';
export const MSG_SEM_PODER_NA_LOTACAO = 'Você não pode tirar o militar do expediente: ele é de uma unidade em que você não tem nível de acesso.';

/**
 * Escala o militar na vaga resolvendo o choque (6.38), numa transação só (a do chamador): ou as duas coisas, ou nenhuma.
 * `alocacaoId`: tira o militar do serviço que choca (pela remoção devolvível) e o escala aqui; `expediente`: escala por cima do expediente do dia.
 * Devolve o mês e o que o "Desfazer" precisa. Recusa (409) quando o serviço de lá não choca de verdade ou quando a vaga já não aceita o militar; Proibida (403) quando
 * quem pede não pode mexer lá.
 */
export async function escalarResolvendo(
  tx: Consulta, escalaId: string, d: Omit<NovaAlocacao, 'resolverChoque'>, resolver: ResolverChoque, usuarioId: string, hoje: string, unidadeId: string,
): Promise<{ mes: string; desfazer: AlocacaoResolvida['desfazer'] }> {
  // o que o "Desfazer" precisa da alocação daqui: o id e, se ela foi movida do turno sem função (6.199), a vaga para onde foi
  const daqui = async (movida: boolean) => {
    const a = (await tx.query<{ id: string; guarnicao_id: string | null }>('select id, guarnicao_id from alocacao where militar_id = $1 and data = $2::date and turno_id = $3', [d.militarId, d.data, d.turnoId])).rows[0]!;
    return { alocacaoId: a.id, movida: movida ? { modeloId: d.modeloId!, ...(a.guarnicao_id ? { guarnicaoId: a.guarnicao_id } : {}), funcaoId: d.funcaoId! } : null };
  };
  const turnoDaVaga = (await tx.query<{ inicio: string; fim: string; tira: boolean }>(
    "select to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, s.tira_do_expediente as tira from turno t join servico s on s.id = t.servico_id where t.id = $1", [d.turnoId],
  )).rows[0];
  if (!turnoDaVaga) throw new Recusa('Este turno não faz parte desta escala.');
  const doTurno = async () => (await avaliarFaixa(tx, { escalaId, unidadeId, data: d.data, inicio: turnoDaVaga.inicio, fim: turnoDaVaga.fim, modeloId: d.modeloId, funcaoId: d.funcaoId }, d.militarId)).avaliados[0]?.porTurno.find((t) => t.turno.turnoId === d.turnoId);

  if ('expediente' in resolver) {
    const lotacao = (await tx.query<{ unidade_id: string }>('select unidade_id from rastreio where militar_id = $1 and desde <= $2::date and (ate is null or ate >= $2::date) limit 1', [d.militarId, d.data])).rows[0];
    // o expediente que a pré-escala lançou (6.40) sai antes, pela remoção devolvível (6.71: ele é o único expediente que existe)
    const lancado = turnoDaVaga.tira ? (await doTurno())?.conflito?.expedienteLancado : undefined;
    // o pedido só muda o que acontece quando o serviço pode tirar do expediente; o motivo "De expediente" de quem não pode continua valendo
    if (turnoDaVaga.tira && lotacao && !(await podeTirarDoExpediente(tx, { usuarioId, hoje }, lotacao.unidade_id, lancado?.unidadeId))) throw new Proibida(MSG_SEM_PODER_NA_LOTACAO);
    let remocaoId: string | null = null;
    if (lancado) remocaoId = (await remover(tx, lancado.id, usuarioId)).remocaoId;
    const { mes, movida } = await escalar(tx, escalaId, d, unidadeId, { tirarDoExpediente: true });
    return { mes, desfazer: { ...(await daqui(movida)), remocaoId } };
  }

  // o serviço de lá precisa chocar de verdade com esta vaga, e ser do mesmo militar (senão o pedido removeria um serviço qualquer)
  const noTurno = await doTurno();
  const ali = noTurno?.conflito?.alocacoes.find((a) => a.id === resolver.alocacaoId);
  if (!ali) throw new Recusa(noTurno?.motivo && !noTurno.conflito ? noTurno.motivo : MSG_NAO_CHOCA);
  if (!(await podeTirarDe(tx, { usuarioId, hoje }, ali, unidadeId))) throw new Proibida(MSG_SEM_PODER_LA);
  const { remocaoId } = await remover(tx, ali.id, usuarioId);
  const { movida } = await escalar(tx, escalaId, d, unidadeId);
  return { mes: d.data.slice(0, 7), desfazer: { ...(await daqui(movida)), remocaoId } };
}

/**
 * "Desfazer" a resolução (6.38): tira a alocação nova (sem deixar marca de remoção) e devolve a de lá; nada muda se a escala mudou desde então.
 * A que foi movida do turno para a vaga (6.199) nunca é apagada: volta ao turno sem função, com a mesma origem.
 */
export async function desfazerResolucao(tx: Consulta, d: DesfazerResolucao): Promise<{ escalaId: string; mes: string }> {
  let daqui: { escalaId: string; mes: string };
  if (d.movida) daqui = await voltarAoTurno(tx, d.alocacaoId, d.movida);
  else {
    const nova = (await tx.query<{ escala_id: string; data: string }>("delete from alocacao where id = $1 returning escala_id, to_char(data, 'YYYY-MM-DD') as data", [d.alocacaoId])).rows[0];
    if (!nova) throw new Recusa(NAO_DA_PARA_DESFAZER);
    daqui = { escalaId: nova.escala_id, mes: nova.data.slice(0, 7) };
  }
  if (d.remocaoId) await devolverRemocao(tx, d.remocaoId, d.movida ? { ignorarAlocacoes: [d.alocacaoId] } : {});
  return daqui;
}

/**
 * "Desfazer" o movimento do turno para a vaga (6.40): devolve a alocação ao turno sem guarnição, se ela continua na vaga para onde foi movida e sem acúmulos;
 * senão a escala mudou desde então e nada muda. Devolve a escala e o mês.
 */
export async function voltarAoTurno(tx: Consulta, alocacaoId: string, vaga: { modeloId: string; guarnicaoId?: string | null; funcaoId: string }): Promise<{ escalaId: string; mes: string }> {
  const a = (
    await tx.query<{ escala_id: string | null; data: string }>(
      `select escala_id, to_char(data, 'YYYY-MM-DD') as data from alocacao a where id = $1 and modelo_id = $2 and funcao_id = $3 and ($4::uuid is null or guarnicao_id = $4::uuid)
          and not exists (select 1 from alocacao_acumulo x where x.alocacao_id = a.id) for update`,
      [alocacaoId, vaga.modeloId, vaga.funcaoId, vaga.guarnicaoId ?? null],
    )
  ).rows[0];
  if (!a || !a.escala_id) throw new Recusa(NAO_DA_PARA_DESFAZER);
  await tx.query('update alocacao set modelo_id = null, guarnicao_id = null, funcao_id = null where id = $1', [alocacaoId]);
  return { escalaId: a.escala_id, mes: a.data.slice(0, 7) };
}
