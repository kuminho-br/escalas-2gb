// A mudança de cima (6.98.7): quando a dona muda um serviço, uma guarnição ou uma escala que uma unidade de baixo adaptou, a mudança fica registrada e cada adaptação direta recebe um aviso. O
// padrão é só avisar; forçar é um passo a mais, sobre a última mudança do item.
import { mesParaData } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { ASSUNTO_DO_HERDAVEL, type Herdavel } from './heranca.ts';

/**
 * Registra o que a gravação mudou no item (`oQue`, como a tela diz) e avisa as adaptações diretas dele que ainda valem ou vão valer. Sem nenhuma, não grava nada. As gravações da mesma pessoa, no mesmo
 * item e no mesmo dia (hora de Recife) somam numa mudança só, enquanto ela não for forçada, e o aviso volta a não lido. Chame dentro da transação da gravação, depois de ela dar certo.
 */
export async function registrarMudanca(tx: Consulta, tipo: Herdavel, itemId: string, oQue: string, usuarioId: string): Promise<void> {
  const agora = new Date();
  const hoje = hojeRecife(agora);
  const copias = (
    await tx.query<{ id: string; unidade_id: string }>(`select id, unidade_id from ${tipo} where adapta_id = $1 and (adaptacao_ate is null or adaptacao_ate >= $2::date)`, [itemId, mesParaData(hoje.slice(0, 7))])
  ).rows;
  if (!copias.length) return;
  const doDia = (
    await tx.query<{ id: string }>(
      `select id from mudanca_de_cima where item_id = $1 and feita_por = $2 and modo = 'avisar' and (feita_em at time zone 'America/Recife')::date = $3::date order by feita_em desc limit 1`,
      [itemId, usuarioId, hoje],
    )
  ).rows[0];
  let mudancaId = doDia?.id;
  if (mudancaId) {
    await tx.query('update mudanca_de_cima set o_que = case when $2 = any(o_que) then o_que else array_append(o_que, $2) end, feita_em = $3 where id = $1', [mudancaId, oQue, agora.toISOString()]);
  } else {
    mudancaId = (
      await tx.query<{ id: string }>(
        `insert into mudanca_de_cima (assunto, item_id, unidade_id, o_que, feita_por, feita_em) select $1, x.id, x.unidade_id, array[$3::text], $4, $5 from ${tipo} x where x.id = $2 returning id`,
        [ASSUNTO_DO_HERDAVEL[tipo], itemId, oQue, usuarioId, agora.toISOString()],
      )
    ).rows[0]!.id;
  }
  for (const copia of copias) {
    await tx.query(
      'insert into aviso_de_mudanca (mudanca_id, adaptacao_id, unidade_id) values ($1, $2, $3) on conflict (mudanca_id, adaptacao_id) do update set lido_em = null, lido_por = null',
      [mudancaId, copia.id, copia.unidade_id],
    );
  }
}
