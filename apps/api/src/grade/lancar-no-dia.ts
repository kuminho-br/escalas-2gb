// 6.261: lançar várias alocações do mesmo militar no mesmo dia, tudo ou nada ("Adicionar serviço neste dia", o Escalar de uma aba). Cada item roda pelo caminho de hoje (`escalar`, ou `escalarSemEscala` no serviço
// sem escala) num savepoint: a recusa de um item volta o savepoint e vai para a lista de falhas, e os outros continuam sendo conferidos, cada um já com os anteriores gravados na transação (o choque entre dois
// itens do pedido sai da mesma conferência). Com alguma falha a rota desfaz a transação inteira, e nada fica gravado. É o "confere tudo antes de gravar" do lote.
import { FRASE_NADA_LANCADO, textoFaixa, type FalhaDoDia, type NovasAlocacoesDoDia } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { escalar, escalarSemEscala, Recusa, UsaEscala } from '../escala/alocacoes.ts';
import { BLOCO_DE_PJES, DESCANSO_DO_PJES, JA_ESCALADO } from '../escala/elegibilidade.ts';

/** Lançada para desfazer a transação: carrega as falhas para a rota responder 409. */
export class NadaLancado extends Error {
  constructor(readonly falhas: FalhaDoDia[]) {
    super(FRASE_NADA_LANCADO);
  }
}

type Turno = { servico: string; faixa: string; inicio: number; fim: number };
const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

/** O serviço e o horário do turno, para dizer qual item falhou ("JES", "20h às 8h"). */
async function qualTurno(tx: Consulta, turnoId: string): Promise<Turno> {
  const t = (await tx.query<{ servico: string; inicio: string; fim: string }>("select s.nome as servico, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim from turno t join servico s on s.id = t.servico_id where t.id = $1", [turnoId])).rows[0];
  if (!t) return { servico: 'Serviço', faixa: '', inicio: 0, fim: 0 };
  const inicio = minutos(t.inicio);
  const fim = minutos(t.fim);
  return { servico: t.servico, faixa: textoFaixa(t.inicio, t.fim), inicio, fim: fim <= inicio ? fim + 1440 : fim };
}

/** Os dois turnos se tocam no mesmo dia (o que passa da meia-noite vai até o dia seguinte)? */
const sobrepoe = (a: Turno, b: Turno) => a.inicio < b.fim && b.inicio < a.fim;

/** A distância entre dois turnos (0 quando se tocam): para achar, entre os itens do pedido, o que está mais perto do que falhou. */
const distancia = (a: Turno, b: Turno) => (sobrepoe(a, b) ? 0 : Math.min(Math.abs(b.inicio - a.fim), Math.abs(a.inicio - b.fim)));

/** Os choques que a conferência dá sem dizer com quem: no pedido, o "com quem" é um dos itens anteriores. */
const CHOQUE_DE_HORARIO = new Set([JA_ESCALADO, 'Choque de horário']);
const DESCANSO_OU_BLOCO = new Set([DESCANSO_DO_PJES, BLOCO_DE_PJES]);

/**
 * Aplica os itens na ordem. Devolve os ids das alocações criadas ou movidas (na ordem do pedido) ou, se algum item foi recusado, as falhas (e o que gravou fica na transação: quem chama a desfaz).
 * `unidadeDaGrade`: a unidade da linha; o item da Grade de cima (6.121) traz a dele em `unidadeId`.
 */
export async function lancarNoDia(
  tx: Consulta, unidadeDaGrade: string, militarId: string, data: string, itens: NovasAlocacoesDoDia['itens'], opcoes: { mesmoAfastado?: boolean },
): Promise<{ alocacoes: string[] } | { falhas: FalhaDoDia[] }> {
  const alocacoes: string[] = [];
  const falhas: FalhaDoDia[] = [];
  // os itens que passaram (o índice no pedido), para dizer com quem um choque aconteceu
  const passaram: number[] = [];
  for (const [indice, it] of itens.entries()) {
    const unidade = it.unidadeId ?? unidadeDaGrade;
    await tx.query('savepoint item_do_dia');
    try {
      let id: string;
      if (it.escalaId === null) {
        id = await escalarSemEscala(tx, { militarId, data, turnoId: it.turnoId, ...opcoes }, unidade);
      } else {
        await escalar(tx, it.escalaId, { militarId, data, turnoId: it.turnoId, guarnicaoId: it.guarnicaoId, funcaoId: it.funcaoId, ...opcoes }, unidade);
        // o id da alocação criada ou movida: o histórico do lote desfaz por ele
        id = (await tx.query<{ id: string }>('select id from alocacao where militar_id = $1 and data = $2::date and turno_id = $3', [militarId, data, it.turnoId])).rows[0]!.id;
      }
      await tx.query('release savepoint item_do_dia');
      alocacoes.push(id);
      passaram.push(indice);
    } catch (e) {
      if (!(e instanceof Recusa) && !(e instanceof UsaEscala)) throw e;
      await tx.query('rollback to savepoint item_do_dia');
      await tx.query('release savepoint item_do_dia');
      const este = await qualTurno(tx, it.turnoId);
      let motivo = e.message;
      // o choque não diz com quem: quando o outro é um item anterior do mesmo pedido, a frase diz os dois (o choque de horário), ou os dois e a regra (o descanso e o bloco do PJES, que não se tocam)
      if ((CHOQUE_DE_HORARIO.has(motivo) || DESCANSO_OU_BLOCO.has(motivo)) && passaram.length) {
        const anteriores = await Promise.all(passaram.map((i) => qualTurno(tx, itens[i]!.turnoId)));
        const perto = anteriores.map((t) => ({ t, d: distancia(t, este) })).sort((x, y) => x.d - y.d)[0]!;
        if (CHOQUE_DE_HORARIO.has(motivo) && perto.d === 0) motivo = `${perto.t.servico} ${perto.t.faixa} com ${este.servico} ${este.faixa} no mesmo dia`;
        else if (DESCANSO_OU_BLOCO.has(motivo)) motivo = `${perto.t.servico} ${perto.t.faixa} com ${este.servico} ${este.faixa}: ${motivo}`;
      }
      falhas.push({ indice, servico: este.servico, faixa: este.faixa, motivo });
    }
  }
  return falhas.length ? { falhas } : { alocacoes };
}
