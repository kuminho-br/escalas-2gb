// 6.321: a alocação como estava antes da permuta autorizada. O PDF da escala do mês e a exportação para o ESE mostram o serviço com quem estava nele antes das permutas, na vaga original;
// a permuta continua no Efetivo do dia, na Grade e na escala executada (decisão do usuário, 29/12/2026).
import type { OcupanteDaVaga } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

/** Como a alocação estava antes da permuta autorizada: o militar e a vaga originais. */
export type AntesDaPermuta = {
  militarId: string; posto: string; nomeGuerra: string; matricula: string; motorista: boolean; cnh: OcupanteDaVaga['cnh'];
  guarnicaoId: string | null; guarnicao: string | null; funcaoId: string | null; funcao: string | null;
};

/**
 * Por alocação, o militar, a guarnição e a função de antes da permuta autorizada, numa consulta só (qualquer que seja o número de alocações).
 * Só voltam atrás as permutas autorizadas e vigentes (C2: a pendente, a recusada, a cancelada e a desfeita não mudam nada), e só enquanto a alocação está como a permuta a deixou (C3): é a mesma
 * conferência do Desfazer (`voltar`, em permutas.ts). Se o gestor mexeu no serviço depois (trocou o militar, mudou a vaga, pôs um acúmulo depois da autorização), a mudança dele vale como está; cada alocação é conferida sozinha.
 */
export async function antesDasPermutas(c: Consulta, alocacaoIds: string[]): Promise<Map<string, AntesDaPermuta>> {
  if (!alocacaoIds.length) return new Map();
  const { rows } = await c.query<AntesDaPermuta & { alocacao_id: string }>(
    `select i.alocacao_id, mo.id as "militarId", po.sigla as posto, mo.nome_guerra as "nomeGuerra", mo.matricula, mo.motorista, mo.cnh,
            i.guarnicao_original_id as "guarnicaoId", g.nome as guarnicao, i.funcao_original_id as "funcaoId", f.nome as funcao
       from permuta_item i join permuta p on p.id = i.permuta_id join alocacao a on a.id = i.alocacao_id
       join militar mo on mo.id = i.militar_original_id join posto_grad po on po.id = mo.posto_grad_id
       left join guarnicao g on g.id = i.guarnicao_original_id left join funcao f on f.id = i.funcao_original_id
      where i.alocacao_id = any($1::uuid[]) and i.vigente and p.situacao = 'autorizada'
        -- C3: só enquanto a alocação está como a permuta a deixou (a conferência do Desfazer); depois de outra mudança, vale como está
        and a.militar_id = i.militar_novo_id and a.guarnicao_id is not distinct from i.guarnicao_depois_id and a.funcao_id is not distinct from i.funcao_depois_id
        and a.data = i.data and a.turno_id = i.turno_id
        -- o acúmulo que o gestor pôs DEPOIS da autorização é mudança dele (vale como está); o que já existia nela foi junto com a alocação (permuta com acúmulo, 6.324). Sem data de autorização, vale a regra de antes
        and not exists (
          select 1 from alocacao_acumulo x join auditoria au on au.tabela = 'alocacao_acumulo' and au.registro_id = x.id::text and au.acao = 'insert'
           where x.alocacao_id = a.id and au.em > coalesce(p.decidida_em, '-infinity'::timestamptz))`,
    [alocacaoIds],
  );
  return new Map(rows.map(({ alocacao_id, ...antes }) => [alocacao_id, antes]));
}
