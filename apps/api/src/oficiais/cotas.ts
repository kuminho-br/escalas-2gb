// As cotas de saldo da rodada dos oficiais e o memorial de cálculo: o que as rotas dos oficiais e a publicação da escala (6.142) usam.
import { type ContaDasCotas, type EscalaDosOficiais } from 'contratos';
import { calcularCotas, diasDoMes, ordemDeEscolha } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { lancamentosDoMes, lerEscala, linhaDoMes, servicosDaRodada, turnosDoServico, type LinhaDoMes } from './leitura.ts';
import { afastamentosDoMes, elegiveisDoMes, postoCurto } from './participantes.ts';

export const MSG_SEM_SALDO = 'A escala precisa de um serviço de Saldo, com turnos, para abrir o mês.';

export class Recusa extends Error {
  /** `extra`: o que a tela precisa além da frase (a decisão de pôr o serviço por cima do expediente, 6.39) */
  constructor(readonly status: 400 | 409, mensagem: string, readonly extra?: Record<string, unknown>) {
    super(mensagem);
  }
}

export interface Rodada {
  unidadeId: string;
  escalaId: string;
  mes: string;
}

/** Os lugares do mês para a rodada: um por dia e por letra do serviço de Saldo (sempre 1 oficial por turno), menos os que os serviços lançados antes já tomaram (RN-127). */
export async function lugaresDeSaldo(tx: Consulta, r: Rodada): Promise<number> {
  const servicos = await servicosDaRodada(tx, r.escalaId);
  if (!servicos.saldo) throw new Recusa(409, MSG_SEM_SALDO);
  const letras = await turnosDoServico(tx, servicos.saldo.id);
  if (letras.length === 0) throw new Recusa(409, MSG_SEM_SALDO);
  const antes = new Set(servicos.lancadosAntes.map((s) => s.id));
  const lancadosAntes = (await lancamentosDoMes(tx, r.escalaId, r.mes)).filter((l) => antes.has(l.servicoId)).length;
  return Math.max(0, letras.length * diasDoMes(r.mes).length - lancadosAntes);
}

export async function gravarCotas(tx: Consulta, mesId: string, cotas: ReturnType<typeof calcularCotas>): Promise<void> {
  await tx.query('delete from oficiais_cota where mes_id = $1', [mesId]);
  for (const [i, x] of cotas.entries()) {
    await tx.query(
      'insert into oficiais_cota (mes_id, militar_id, ordem, dias, devido, cota, sobra) values ($1, $2, $3, $4, $5, $6, $7)',
      [mesId, x.militarId, i + 1, x.dias, x.devido, x.cota, x.sobra],
    );
  }
}

type CotaGravada = { militar_id: string; dias: number; devido: string; cota: number; sobra: boolean };

/**
 * As cotas de quem já está na rodada, como sairiam agora (a presença, a antiguidade e o posto podem ter mudado): ninguém entra nem sai por aqui, e quem
 * deixou de ser elegível segue com os dias gravados, no fim, na ordem de antes. null se o mês não está aberto ou já foi fechado.
 */
export async function cotasDosMembros(c: Consulta, r: Rodada, linha: LinhaDoMes): Promise<{ gravadas: CotaGravada[]; novas: ReturnType<typeof calcularCotas> } | null> {
  if (!linha.aberto_em || linha.fechada_em || linha.encerrada_em) return null;
  const gravadas = (await c.query<CotaGravada>(
    'select militar_id, dias, devido::text as devido, cota, sobra from oficiais_cota where mes_id = $1 order by ordem', [linha.id])).rows;
  if (gravadas.length === 0) return null;
  const membros = new Set(gravadas.map((g) => g.militar_id));
  const elegiveis = (await elegiveisDoMes(c, r.unidadeId, r.mes)).filter((p) => membros.has(p.militarId));
  const porId = new Map(elegiveis.map((p) => [p.militarId, p]));
  const restantes = gravadas.filter((g) => !porId.has(g.militar_id)).map((g) => ({ militarId: g.militar_id, dias: g.dias }));
  const lista = [...ordemDeEscolha(elegiveis, linha.ordem_manual).map((id) => ({ militarId: id, dias: porId.get(id)!.dias })), ...restantes];
  return { gravadas, novas: calcularCotas(await lugaresDeSaldo(c, r), lista) };
}
export const cotasIguais = (gravadas: CotaGravada[], novas: ReturnType<typeof calcularCotas>) =>
  novas.length === gravadas.length && novas.every((n, i) => {
    const g = gravadas[i]!;
    return n.militarId === g.militar_id && n.dias === g.dias && n.cota === g.cota && n.sobra === g.sobra && Math.abs(n.devido - Number(g.devido)) < 1e-6;
  });

/**
 * Refaz as cotas de quem já está na rodada, sem mexer em nenhum lançamento (o que um JES lançado ou tirado, o fechamento e a leitura pedem): só grava se
 * mudou. Dentro da transação e com o mês travado, então não pega cota velha de uma leitura que ficou para trás.
 */
export async function refazerDosMembros(tx: Consulta, r: Rodada): Promise<string | null> {
  const linha = await linhaDoMes(tx, r.escalaId, r.mes, true);
  if (!linha) return null;
  const c = await cotasDosMembros(tx, r, linha);
  if (!c || cotasIguais(c.gravadas, c.novas)) return null;
  const motivo = await motivoDaMudanca(tx, r, c.gravadas, c.novas);
  await gravarCotas(tx, linha.id, c.novas);
  return motivo;
}

/**
 * O motivo de uma mudança que o sistema fez sozinho: o afastamento de quem teve os dias ou a cota mudados (se ele tem afastamento no mês), e, do contrário,
 * a presença ou a antiguidade.
 */
async function motivoDaMudanca(c: Consulta, r: Rodada, gravadas: CotaGravada[], novas: ReturnType<typeof calcularCotas>): Promise<string> {
  const antes = new Map(gravadas.map((g) => [g.militar_id, g]));
  const mudou = novas.find((n) => {
    const g = antes.get(n.militarId);
    return !g || g.dias !== n.dias || g.cota !== n.cota;
  });
  if (mudou) {
    const afast = (await afastamentosDoMes(c, [mudou.militarId], r.mes)).get(mudou.militarId) ?? [];
    if (afast.length > 0) {
      return `Afastamento de ${await rotuloDoMilitar(c, mudou.militarId)}`;
    }
  }
  return 'Mudou a presença ou a antiguidade';
}

/** A conta das cotas como a lista do mês a mostra agora: o que entrou na divisão, o devido e a cota de cada um, e as sobras. */
export function contaDoMes(e: EscalaDosOficiais): ContaDasCotas {
  const comCota = e.oficiais.filter((o) => o.cota !== null && o.devido !== null);
  return {
    turnos: e.turnos.length,
    jes: e.oficiais.reduce((n, o) => n + o.jes, 0),
    rodada: e.lugaresDeSaldo,
    participantes: comCota.map((o) => ({
      militarId: o.militarId,
      patente: o.posto,
      nomeGuerra: o.nomeGuerra,
      diasNoMes: o.dias,
      afastamentos: o.afastamentos,
      devido: o.devido!,
      cota: o.cota!,
      sobra: o.sobra,
    })),
    sobraram: comCota.filter((o) => o.sobra).length,
  };
}

/** Acrescenta um registro do memorial: o motivo, quem fez e a conta do momento. Nunca apaga nem edita um registro anterior. */
export async function registrarMemorial(tx: Consulta, r: Rodada, motivo: string, usuarioId: string | null): Promise<void> {
  const linha = await linhaDoMes(tx, r.escalaId, r.mes, true);
  if (!linha) return;
  const e = await lerEscala(tx, r.unidadeId, r.mes, r.escalaId);
  await tx.query('insert into oficiais_memorial (mes_id, usuario_id, motivo, conta) values ($1, $2, $3, $4::jsonb)', [linha.id, usuarioId, motivo, JSON.stringify(contaDoMes(e))]);
}

/** O nome do oficial como as telas dizem: "CAP FULANO" (sem o "BM" do posto). */
export async function rotuloDoMilitar(c: Consulta, militarId: string): Promise<string> {
  const { rows } = await c.query<{ sigla: string; nome_guerra: string }>('select p.sigla, m.nome_guerra from militar m join posto_grad p on p.id = m.posto_grad_id where m.id = $1', [militarId]);
  return `${postoCurto(rows[0]!.sigla)} ${rows[0]!.nome_guerra}`;
}
