// As deficiências do quiz (6.118, decisões 5 e 10): o acerto de cada militar por tema e as perguntas que mais erra, das respostas dos últimos meses. Quem deixou o tempo acabar conta como erro;
// a pergunta que está no ar ainda não conta.
import type { DeficienciasDoQuiz, MilitarDoQuiz } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { cuidaDaInstrucao } from './acesso.ts';

export const MSG_SO_AS_SUAS = 'Você só vê as suas deficiências.';
const QUANTAS = 5;

/** As respostas já fechadas do militar `$1` desde há `$2` meses antes de `$3`, com a pergunta e o tema. */
const RESPOSTAS = `from quiz_resposta r join quiz_sessao s on s.id = r.sessao_id join quiz_cartao k on k.id = r.cartao_id
  join quiz_baralho b on b.id = k.baralho_id join acervo_pasta t on t.id = b.pasta_id
  where r.militar_id = $1 and r.em >= $3::timestamptz - make_interval(months => $2) and not (s.estado = 'pergunta_no_ar' and s.cartao_atual_id = r.cartao_id)`;

export async function lerDeficiencias(c: Consulta, militarId: string, meses: number, agora: Date): Promise<DeficienciasDoQuiz | null> {
  const militar = (await c.query<{ nome: string }>('select p.sigla || \' \' || m.nome_guerra as nome from militar m join posto_grad p on p.id = m.posto_grad_id where m.id = $1', [militarId])).rows[0];
  if (!militar) return null;
  const p = [militarId, meses, agora];
  // o mesmo tema (e a mesma pergunta) em unidades ou cópias diferentes junta pelo nome
  const porTema = (
    await c.query<{ tema: string; acertos: number; respostas: number }>(
      `select min(t.nome) as tema, count(*) filter (where r.acertou)::int as acertos, count(*)::int as respostas ${RESPOSTAS} group by lower(t.nome)`,
      p,
    )
  ).rows
    .map((x) => ({ tema: x.tema, acerto: Math.round((100 * x.acertos) / x.respostas), respostas: x.respostas }))
    .sort((x, y) => x.acerto - y.acerto || x.tema.localeCompare(y.tema, 'pt-BR'));
  const maisErra = (
    await c.query<{ pergunta: string; tema: string; errou: number; de: number }>(
      `select k.pergunta, min(t.nome) as tema, count(*) filter (where not r.acertou)::int as errou, count(*)::int as de ${RESPOSTAS}
        group by k.pergunta, lower(t.nome) having count(*) filter (where not r.acertou) > 0
        order by errou desc, count(*) filter (where not r.acertou)::numeric / count(*) desc, k.pergunta limit ${QUANTAS}`,
      p,
    )
  ).rows;
  return { militar: { id: militarId, nome: militar.nome }, meses, porTema, maisErra };
}

/** Quem já respondeu o quiz e está lotado na unidade (ou abaixo), entre aqueles de cuja Instrução quem pede cuida; do mais antigo ao mais moderno. */
export async function militaresComRespostas(c: Consulta, usuarioId: string, unidadeId: string, hoje: string): Promise<MilitarDoQuiz[]> {
  const { rows } = await c.query<{ id: string; nome: string; lotado_em: string }>(
    `select m.id, p.sigla || ' ' || m.nome_guerra as nome, l.unidade_id as lotado_em
       from militar m join posto_grad p on p.id = m.posto_grad_id
       join lateral (select unidade_id from rastreio r where r.militar_id = m.id order by (r.desde <= $2::date and (r.ate is null or r.ate >= $2::date)) desc, r.desde desc limit 1) l on true
       join unidade u on u.id = l.unidade_id join unidade alvo on alvo.id = $1 and u.caminho <@ alvo.caminho
      where exists (select 1 from quiz_resposta q where q.militar_id = m.id)
      order by p.ordem desc, m.nome_guerra`,
    [unidadeId, hoje],
  );
  const cuida = new Map<string, boolean>();
  for (const x of rows) if (!cuida.has(x.lotado_em)) cuida.set(x.lotado_em, await cuidaDaInstrucao(c, usuarioId, x.lotado_em, hoje));
  return rows.filter((x) => cuida.get(x.lotado_em)).map(({ id, nome }) => ({ id, nome }));
}
