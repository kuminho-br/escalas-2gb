// As missões que o sistema junta sozinho (6.102.4): não têm tabela, são consultas. Somem quando resolvidas. A tela as pede à parte das cadastradas.
import type { MissaoAutomatica } from 'contratos';
import { GESTAO, temPapel } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { minhasInstrucoes } from '../instrucoes/cronograma.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** As permutas que aguardam aprovação na unidade, as dos meses mais antigos primeiro. */
export async function permutasAguardando(c: Consulta, unidadeId: string): Promise<MissaoAutomatica[]> {
  const { rows } = await c.query<{ id: string; numero: number; mes: string }>(
    "select id, numero, to_char(mes, 'YYYY-MM') as mes from permuta where unidade_id = $1 and situacao = 'aguardando_aprovacao' order by mes, numero",
    [unidadeId],
  );
  return rows.map((p) => ({ tipo: 'permuta', permutaId: p.id, numero: p.numero, mes: p.mes }));
}

/**
 * As automáticas da conta, na ordem: permutas (a gestão da unidade de trabalho) e instruções vigentes não lidas. Sem o nível, as da unidade não vêm (nunca é recusa). Já foram dela as vagas vazias do mês
 * e o telefone que falta na ficha (6.222: saíram da tela inicial a pedido do usuário).
 * `comInstrucoes` (6.244.2): com as Instruções em desenvolvimento no real, a Missão de ler a instrução não existe para ninguém e a consulta das instruções nem é feita.
 */
export async function missoesAutomaticas(c: Consulta, usuarioId: string, unidadeId: string | undefined, hoje: string, comInstrucoes = true): Promise<MissaoAutomatica[]> {
  const unidade = unidadeId && UUID.test(unidadeId) ? unidadeId : null;
  const gestao = unidade ? await temPapel(c, usuarioId, unidade, GESTAO, hoje) : false;
  const eu = (await c.query<{ militar_id: string }>('select m.id as militar_id from usuario u join militar m on m.id = u.militar_id where u.id = $1', [usuarioId])).rows[0];
  const [permutas, instrucoes] = await Promise.all([gestao ? permutasAguardando(c, unidade!) : [], eu && comInstrucoes ? minhasInstrucoes(c, eu.militar_id, hoje) : null]);
  return [
    ...permutas,
    ...(instrucoes?.vigentes.filter((i) => !i.lidaPorMim).map((i): MissaoAutomatica => ({ tipo: 'instrucao', instrucaoId: i.id, titulo: i.titulo })) ?? []),
  ];
}
