// As missões que o sistema junta sozinho (6.102.4): não têm tabela, são consultas. Somem quando resolvidas. A tela as pede à parte, para não esperar por elas.
import { somarMeses, type MissaoAutomatica } from 'contratos';
import { CADASTRO, GESTAO, temPapel } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { listaDeEscalas } from '../cadastros/escalas.ts';
import { montarEscalaDoMes } from '../escala/leitura.ts';
import { minhasInstrucoes } from '../instrucoes/cronograma.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * As escalas ativas da unidade que valem no mês (as da pré-escala, como na Escala do mês; a rodada de cotas é montada na dos oficiais), já montadas, e quantas vagas obrigatórias vazias cada uma tem
 * de hoje em diante (no mês corrente, só os dias de hoje em diante contam; num mês que ainda vem, todos). É a conta das vagas, num lugar só: a missão `vagas` e a "Gestão à vista" (6.102.6) a usam.
 */
export async function vagasDaUnidadeNoMes(c: Consulta, usuarioId: string, unidadeId: string, mes: string, hoje: string) {
  const escalas = (await listaDeEscalas(c, unidadeId, mes)).filter((e) => e.ativa && e.distribuicao === 'pre_escala' && (!e.adaptacao || (e.adaptacao.desde <= mes && (!e.adaptacao.ate || mes <= e.adaptacao.ate))));
  const montadas = await Promise.all(escalas.map((e) => montarEscalaDoMes(c, e.id, mes, usuarioId, unidadeId)));
  const porVir = montadas.map((m) => ({ escalaId: m.escalaId, vazias: m.dias.filter((d) => mes > hoje.slice(0, 7) || d.data >= hoje).reduce((s, d) => s + d.obrigatoriasVazias, 0) }));
  return { montadas, porVir };
}

/**
 * As vagas obrigatórias do mês, somando as escalas ativas da unidade. No mês corrente, só há missão se algum dia de hoje em diante tem vaga vazia; o link vai à escala com mais vagas vazias (no
 * corrente, de hoje em diante).
 */
async function vagasDoMes(c: Consulta, usuarioId: string, unidadeId: string, mes: string, hoje: string): Promise<MissaoAutomatica | null> {
  const { montadas, porVir } = await vagasDaUnidadeNoMes(c, usuarioId, unidadeId, mes, hoje);
  const alvo = porVir.reduce<(typeof porVir)[number] | null>((a, b) => (b.vazias > (a?.vazias ?? 0) ? b : a), null);
  if (!alvo) return null;
  const obrigatorias = montadas.reduce((s, m) => s + m.resumo.obrigatorias, 0);
  const vazias = montadas.reduce((s, m) => s + m.resumo.obrigatoriasVazias, 0);
  return { tipo: 'vagas', mes, escalaId: alvo.escalaId, preenchidas: obrigatorias - vazias, obrigatorias };
}

/** As permutas que aguardam aprovação na unidade, as dos meses mais antigos primeiro. */
export async function permutasAguardando(c: Consulta, unidadeId: string): Promise<MissaoAutomatica[]> {
  const { rows } = await c.query<{ id: string; numero: number; mes: string }>(
    "select id, numero, to_char(mes, 'YYYY-MM') as mes from permuta where unidade_id = $1 and situacao = 'aguardando_aprovacao' order by mes, numero",
    [unidadeId],
  );
  return rows.map((p) => ({ tipo: 'permuta', permutaId: p.id, numero: p.numero, mes: p.mes }));
}

/**
 * As automáticas da conta, na ordem: permutas (a gestão da unidade de trabalho), vagas do mês corrente e do seguinte (quem tem nível de acesso nela), instruções vigentes não lidas e o telefone que falta
 * na ficha. Sem o nível, as da unidade não vêm (nunca é recusa).
 */
export async function missoesAutomaticas(c: Consulta, usuarioId: string, unidadeId: string | undefined, hoje: string): Promise<MissaoAutomatica[]> {
  const unidade = unidadeId && UUID.test(unidadeId) ? unidadeId : null;
  const [gestao, cadastro] = unidade ? await Promise.all([temPapel(c, usuarioId, unidade, GESTAO, hoje), temPapel(c, usuarioId, unidade, CADASTRO, hoje)]) : [false, false];
  const meses = [hoje.slice(0, 7), somarMeses(hoje.slice(0, 7), 1)];
  const eu = (await c.query<{ militar_id: string; telefone: string | null }>('select m.id as militar_id, m.telefone from usuario u join militar m on m.id = u.militar_id where u.id = $1', [usuarioId])).rows[0];
  const [permutas, vagas, instrucoes] = await Promise.all([
    gestao ? permutasAguardando(c, unidade!) : [],
    Promise.all(cadastro ? meses.map((mes) => vagasDoMes(c, usuarioId, unidade!, mes, hoje)) : []),
    eu ? minhasInstrucoes(c, eu.militar_id, hoje) : null,
  ]);
  return [
    ...permutas,
    ...vagas.filter((v): v is MissaoAutomatica => v !== null),
    ...(instrucoes?.vigentes.filter((i) => !i.lidaPorMim).map((i): MissaoAutomatica => ({ tipo: 'instrucao', instrucaoId: i.id, titulo: i.titulo })) ?? []),
    ...(eu && !eu.telefone?.trim() ? [{ tipo: 'telefone' } as const] : []),
  ];
}
