// 6.307.3: o que protege o serviço no lugar do nome (o "serviço fixo" saiu): o papel que ele cumpre e, enquanto durar a trava provisória, a escala dos oficiais. As frases são as da tela e da importação.
import { NOME_DO_PAPEL, type PapelDoServico } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

/** O serviço é o do papel: não se desativa ("desativar") e precisa ser do tipo Ordinário ("tipo"). */
export function fraseDoPapel(nome: string, papel: PapelDoServico, quando: 'desativar' | 'tipo'): string {
  const quem = `O serviço "${nome}" é o ${NOME_DO_PAPEL[papel]} desta unidade`;
  return quando === 'desativar' ? `${quem}. Escolha outro serviço para esse papel antes de desativá-lo.` : `${quem} e precisa ser do tipo Ordinário.`;
}

export const fraseDaEscalaDosOficiais = (nome: string, escala: string): string =>
  `O serviço "${nome}" está na escala dos oficiais "${escala}". Tire-o dessa escala antes de desativá-lo ou de mudar o tipo.`;

/**
 * Trava provisória (decisão do usuário de 27/12/2026): o nome da primeira escala dos oficiais (`rodada_de_cotas`) em que o serviço está, ou nulo. Desde a 6.313.1 a escala acha o serviço do saldo e os lançados antes pelo
 * papel gravado no cadastro dela (`escala_servico.papel`), e não pelo nome nem pela ordem; a trava segue valendo, para o papel não ficar sem serviço, até uma entrega que a troque.
 */
export async function escalaDosOficiaisDoServico(c: Consulta, servicoId: string): Promise<string | null> {
  const linha = (
    await c.query<{ nome: string }>(
      "select e.nome from escala_servico es join escala e on e.id = es.escala_id where es.servico_id = $1 and e.distribuicao = 'rodada_de_cotas' order by e.nome limit 1",
      [servicoId],
    )
  ).rows[0];
  return linha?.nome ?? null;
}
