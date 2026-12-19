// Os estados da escala num mês (fase 7.3.1): rascunho (sem linha), prévia, publicada, retificada e remessada. A prévia só é vista pela unidade da escala e pelas de baixo, a publicada por toda a
// corporação; mexer numa escala publicada acende sozinho "Escala em retificação" até o gestor republicar; a remessada só o administrador altera (a remessa em si é da fase 9).
import { mesParaData, type EstadoDoMes } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { aoMudarEstadoDosOficiais } from '../oficiais/publicacao.ts';
import { Recusa } from './alocacoes.ts';

export const MSG_JA_PUBLICADA = 'Esta escala já foi publicada.';
export const MSG_AINDA_NAO_PUBLICADA = 'Esta escala ainda não foi publicada.';
export const MSG_NAO_ESTA_EM_RETIFICACAO = 'Esta escala não está em retificação.';
export const MSG_JA_REMESSADA = 'Esta escala já foi remessada.';
export const MSG_SO_GESTOR_PUBLICA = 'Só o gestor publica a escala.';
/** A escala dos oficiais (rodada de cotas) é montada só pelo gestor (6.141): nela, até a prévia é dele. */
export const MSG_SO_GESTOR_MONTA_OFICIAIS = 'Só o gestor monta a escala dos oficiais.';

/**
 * O estado da escala no mês, com quando e por quem passou para ele (`por`: "SD FULANO", ISO em UTC); sem linha é rascunho. 6.98.4: o estado é da escala, da unidade e do mês.
 */
export async function estadoDoMes(c: Consulta, escalaId: string, mes: string, unidadeId: string): Promise<EstadoDoMes> {
  const { rows } = await c.query<{ estado: EstadoDoMes['estado']; em_retificacao: boolean; em: string; patente: string | null; nome_guerra: string | null }>(
    `select k.estado, k.em_retificacao, to_char(k.mudou_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as em, p.sigla as patente, m.nome_guerra
       from escala_estado k
       left join usuario u on u.id = k.mudou_por left join militar m on m.id = u.militar_id left join posto_grad p on p.id = m.posto_grad_id
      where k.escala_id = $1 and k.mes = $2::date and k.unidade_id = $3`,
    [escalaId, mesParaData(mes), unidadeId],
  );
  const r = rows[0];
  if (!r) return { estado: 'rascunho', emRetificacao: false, em: null, por: null };
  return { estado: r.estado, emRetificacao: r.em_retificacao, em: r.em, por: r.patente && r.nome_guerra ? `${r.patente} ${r.nome_guerra}` : null };
}

/**
 * A passagem de estado: lançar a prévia (do rascunho), publicar (do rascunho ou da prévia) e republicar (de uma escala em retificação). Repetir a mesma passagem não é erro
 * (lançar a prévia de uma prévia, publicar uma publicada); a que volta ou pula a regra lança `Recusa` (409) com a frase fixa. Duas passagens ao mesmo tempo na mesma escala e mês esperam uma pela outra.
 */
/** A chave da trava do estado de uma escala num mês: a passagem a toma exclusiva; quem altera a escala, compartilhada. */
export const chaveDoEstado = (escalaId: string, mes: string) => `estado|${escalaId}|${mesParaData(mes)}`;

/**
 * Lê o estado para decidir uma alteração (a trava do passado, a retificação): antes, toma a trava COMPARTILHADA da chave da passagem de estado, que dura até o fim da transação. Assim uma passagem
 * (publicar, republicar) em curso espera as alterações que já leram o estado, e uma alteração espera a passagem: ninguém grava contra um estado que já mudou.
 */
export async function estadoParaAlterar(tx: Consulta, escalaId: string, mes: string, unidadeId: string): Promise<EstadoDoMes> {
  await tx.query('select pg_advisory_xact_lock_shared(hashtext($1))', [chaveDoEstado(escalaId, mes)]);
  return estadoDoMes(tx, escalaId, mes, unidadeId);
}

/** Grava a passagem de estado (a linha da escala, da unidade e do mês): `em_retificacao` volta a falso. É o que `mudarEstado` e a remessa (6.273) usam. */
export function gravarEstado(tx: Consulta, escalaId: string, mes: string, unidadeId: string, estado: 'previa' | 'publicada' | 'retificada' | 'remessada', usuarioId: string) {
  return tx.query(
    `insert into escala_estado (escala_id, unidade_id, mes, estado, em_retificacao, mudou_por) values ($1, $5, $2::date, $3, false, $4)
     on conflict (escala_id, unidade_id, mes) do update set estado = excluded.estado, em_retificacao = false, mudou_por = excluded.mudou_por, mudou_em = now()`,
    [escalaId, mesParaData(mes), estado, usuarioId, unidadeId],
  );
}

export async function mudarEstado(tx: Consulta, escalaId: string, mes: string, para: 'previa' | 'publicada' | 'republicar', usuarioId: string, unidadeId: string): Promise<void> {
  const data = mesParaData(mes);
  // a escala dos oficiais (6.142): o mês dela é travado antes do estado, na mesma ordem das rotas dos oficiais, para as duas não se travarem uma à outra
  const dosOficiais = (await tx.query("select 1 from escala where id = $1 and distribuicao = 'rodada_de_cotas'", [escalaId])).rows.length > 0;
  if (dosOficiais) await tx.query('select 1 from oficiais_mes where escala_id = $1 and mes = $2::date for update', [escalaId, data]);
  await tx.query('select pg_advisory_xact_lock(hashtext($1))', [chaveDoEstado(escalaId, mes)]);
  // o que a passagem faz no mês dos oficiais, na mesma transação
  const nosOficiais = async () => {
    if (dosOficiais) await aoMudarEstadoDosOficiais(tx, escalaId, mes, para, usuarioId);
  };
  const atual = (await tx.query<{ estado: EstadoDoMes['estado']; em_retificacao: boolean }>('select estado, em_retificacao from escala_estado where escala_id = $1 and mes = $2::date and unidade_id = $3', [escalaId, data, unidadeId])).rows[0];
  const grava = (estado: 'previa' | 'publicada' | 'retificada') => gravarEstado(tx, escalaId, mes, unidadeId, estado, usuarioId);
  if (para === 'previa') {
    if (!atual) return void (await grava('previa'));
    if (atual.estado === 'previa') return;
    throw new Recusa(MSG_JA_PUBLICADA);
  }
  if (para === 'publicada') {
    if (atual?.estado === 'remessada') throw new Recusa(MSG_JA_REMESSADA);
    if (atual?.estado === 'publicada' || atual?.estado === 'retificada') return;
    await grava('publicada');
    return nosOficiais();
  }
  if (!atual || atual.estado === 'previa') throw new Recusa(MSG_AINDA_NAO_PUBLICADA);
  if (atual.estado === 'remessada') throw new Recusa(MSG_JA_REMESSADA);
  if (!atual.em_retificacao) throw new Recusa(MSG_NAO_ESTA_EM_RETIFICACAO);
  await grava('retificada');
  await nosOficiais();
}

/** A primeira mudança numa escala publicada ou retificada acende "Escala em retificação" (na mesma transação da mudança). Em rascunho, prévia e remessada, não faz nada. */
export async function marcarRetificacao(tx: Consulta, escalas: { escalaId: string; mes: string; unidadeId: string }[]): Promise<void> {
  for (const e of escalas) {
    await tx.query("update escala_estado set em_retificacao = true where escala_id = $1 and mes = $2::date and unidade_id = $3 and estado in ('publicada', 'retificada') and not em_retificacao", [e.escalaId, mesParaData(e.mes), e.unidadeId]);
  }
}
