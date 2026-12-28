// 6.142: o que a passagem de estado da escala faz no mês dos oficiais. A primeira publicação faz o que "Fechar" e "Encerrar" faziam juntos (as cotas param de mudar e o saldo do mês é gravado); cada
// republicação recalcula o saldo; a remessa o fecha. Chamado por `mudarEstado`, na mesma transação da passagem.
import { rotuloDoTurno, saldoDeEntrada, saldoDoMes, type TurnoDoMes } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { Recusa, refazerDosMembros, registrarMemorial, type Rodada } from './cotas.ts';
import { lancamentosDoMes, linhaDoMes, servicosDaRodada } from './leitura.ts';

/** Os lançamentos do mês como `TurnoDoMes` do motor: só os de Saldo contam para o saldo do oficial (o serviço lançado antes é voluntário e fica fora). */
async function turnosDeSaldoDoMes(c: Consulta, r: Rodada): Promise<TurnoDoMes[]> {
  const antes = new Set((await servicosDaRodada(c, r.escalaId)).lancadosAntes.map((s) => s.id));
  return (await lancamentosDoMes(c, r.escalaId, r.mes))
    .filter((l) => !antes.has(l.servicoId))
    .map((l) => ({ dia: l.dia, turnoId: l.turnoId, militarId: l.militarId, saiuMilitarId: l.saiuMilitarId }));
}

/**
 * Grava o saldo do mês com a escala como está: apaga o de tipo "mês" (a republicação recalcula) e grava de novo. Com `entrada` (a primeira vez), quem chega entra com a média dos acumulados de quem já tem
 * saldo na unidade; a retificação não recalcula a entrada.
 */
export async function gravarSaldoDoMes(tx: Consulta, rodada: Rodada, opcoes: { entrada: boolean }): Promise<void> {
  const linha = (await linhaDoMes(tx, rodada.escalaId, rodada.mes, true))!;
  const cotas = (await tx.query<{ militar_id: string; dias: number }>('select militar_id, dias from oficiais_cota where mes_id = $1 order by ordem', [linha.id])).rows
    .map((x) => ({ militarId: x.militar_id, dias: x.dias }));
  const turnos = await turnosDeSaldoDoMes(tx, rodada);
  const saldos = saldoDoMes(turnos, cotas);
  await tx.query("delete from oficiais_saldo where mes_id = $1 and tipo = 'mes'", [linha.id]);

  if (opcoes.entrada) {
    // quem chega entra com a média dos acumulados de quem já tem saldo na unidade (só se alguém já tem)
    const acumulados = new Map(
      (await tx.query<{ militar_id: string; total: string }>('select militar_id, sum(valor)::text as total from oficiais_saldo where unidade_id = $1 group by militar_id', [rodada.unidadeId])).rows
        .map((x) => [x.militar_id, Number(x.total)] as const),
    );
    const veteranos = cotas.filter((x) => acumulados.has(x.militarId)).map((x) => acumulados.get(x.militarId)!);
    if (veteranos.length > 0) {
      const media = saldoDeEntrada(veteranos);
      for (const x of cotas.filter((y) => !acumulados.has(y.militarId))) {
        await tx.query("insert into oficiais_saldo (unidade_id, militar_id, mes_id, tipo, valor) values ($1, $2, $3, 'entrada', $4)", [rodada.unidadeId, x.militarId, linha.id, media]);
      }
    }
  }
  const inicios = new Map((await tx.query<{ id: string; inicio: string }>("select id, to_char(inicio, 'HH24:MI') as inicio from turno where id = any($1::uuid[])", [[...new Set(turnos.map((t) => t.turnoId))]])).rows.map((t) => [t.id, t.inicio] as const));
  for (const s of saldos) {
    let dia = 0;
    let noite = 0;
    for (const [turnoId, n] of Object.entries(s.porTurno)) {
      if (rotuloDoTurno(inicios.get(turnoId) ?? '07:00') === 'Noite') noite += n;
      else dia += n;
    }
    await tx.query(
      "insert into oficiais_saldo (unidade_id, militar_id, mes_id, tipo, valor, tirado, devido, turnos_dia, turnos_noite) values ($1, $2, $3, 'mes', $4, $5, $6, $7, $8)",
      [rodada.unidadeId, s.militarId, linha.id, s.valor, s.tirado, s.devido, dia, noite],
    );
  }
}

// o mês aberto antes de uma publicação e ainda sem as cotas congeladas: só a 6.141, que publicava sem tocar no mês, deixa assim
const PUBLICADA_SEM_CONGELAR = `select e.mudou_por, m.id from oficiais_mes m join escala_estado e on e.escala_id = m.escala_id and e.unidade_id = m.unidade_id and e.mes = m.mes
  where m.escala_id = $1 and m.mes = ($2 || '-01')::date and m.aberto_em < e.mudou_em and m.fechada_em is null and m.encerrada_em is null and e.estado in ('publicada', 'retificada')`;

export const faltaCongelar = async (c: Consulta, rodada: Rodada): Promise<boolean> => (await c.query(PUBLICADA_SEM_CONGELAR, [rodada.escalaId, rodada.mes])).rows.length > 0;

/**
 * A escala publicada pela 6.141: as cotas param na data da publicação e o saldo é gravado, como publicar faz agora. Sem isto, as cotas continuariam mudando numa escala publicada e a troca de nome não
 * viraria cobertura. O mês aberto depois da publicação segue aberto até a republicação.
 */
export async function congelarPublicadaAntes(tx: Consulta, rodada: Rodada, usuarioId: string): Promise<void> {
  await linhaDoMes(tx, rodada.escalaId, rodada.mes, true);
  const falta = (await tx.query<{ mudou_por: string | null; id: string }>(PUBLICADA_SEM_CONGELAR, [rodada.escalaId, rodada.mes])).rows[0];
  if (!falta) return;
  await tx.query('update oficiais_mes m set fechada_em = e.mudou_em from escala_estado e where m.id = $1 and e.escala_id = m.escala_id and e.unidade_id = m.unidade_id and e.mes = m.mes', [falta.id]);
  await gravarSaldoDoMes(tx, rodada, { entrada: true });
  await registrarMemorial(tx, rodada, 'Publicou a escala', falta.mudou_por ?? usuarioId);
}

/**
 * O mês dos oficiais acompanha o estado da escala. A prévia não muda nada. O mês que nunca foi aberto não tem o que calcular; o fechado ou encerrado pelo caminho antigo, e o já remessado, ficam como estão.
 * A publicação nunca é impedida: se as cotas não puderem ser refeitas (a escala perdeu o serviço de Saldo), valem as gravadas.
 */
export async function aoMudarEstadoDosOficiais(tx: Consulta, escalaId: string, mes: string, para: 'previa' | 'publicada' | 'republicar' | 'remessada', usuarioId: string): Promise<void> {
  if (para === 'previa') return;
  const linha = await linhaDoMes(tx, escalaId, mes, true);
  if (!linha?.aberto_em || linha.encerrada_em) return;
  if (para === 'remessada') {
    await tx.query('update oficiais_mes set encerrada_em = now() where id = $1', [linha.id]);
    return;
  }
  const { unidade_id: unidadeId } = (await tx.query<{ unidade_id: string }>('select unidade_id from oficiais_mes where id = $1', [linha.id])).rows[0]!;
  const rodada: Rodada = { unidadeId, escalaId, mes };
  const primeira = (await tx.query("select 1 from oficiais_saldo where mes_id = $1 and tipo = 'mes' limit 1", [linha.id])).rows.length === 0;
  // fechado pelo botão antigo e não encerrado (cotas congeladas, nenhum saldo): continua como está (decisão de 8/12)
  if (linha.fechada_em && primeira) return;
  if (!linha.fechada_em) {
    // a última refeita das cotas antes de congelar: a presença pode ter mudado desde a última leitura (sem mexer em nenhum lançamento)
    try {
      await refazerDosMembros(tx, rodada);
    } catch (e) {
      if (!(e instanceof Recusa)) throw e;
    }
    await tx.query('update oficiais_mes set fechada_em = now() where id = $1', [linha.id]);
  }
  await gravarSaldoDoMes(tx, rodada, { entrada: primeira });
  await registrarMemorial(tx, rodada, para === 'publicada' ? 'Publicou a escala' : 'Republicou a escala', usuarioId);
}
