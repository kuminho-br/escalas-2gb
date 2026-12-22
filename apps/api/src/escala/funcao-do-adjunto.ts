// A função do adjunto de dia, por unidade (6.284, acoplamento A01): mora nas Configurações da escala (`funcao_do_adjunto`), e a escala a lê sem passar pelas Instruções.
import type { ConfigDoAdjunto, PessoaDeServico } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

/**
 * A função do adjunto de dia da unidade: a própria, ou a da unidade de cima mais próxima que tenha escolhido (uma consulta só, pela cadeia da unidade). `propria` é nula quando ela usa a de cima;
 * `daUnidade` diz de onde vem a que vale.
 */
export async function funcaoDoAdjunto(c: Consulta, unidadeId: string): Promise<ConfigDoAdjunto> {
  const { rows } = await c.query<{ id: string; sigla: string; funcao_id: string | null }>(
    `select a.id, a.sigla, f.funcao_id
       from unidade u join unidade a on a.caminho @> u.caminho left join funcao_do_adjunto f on f.unidade_id = a.id
      where u.id = $1
      order by nlevel(a.caminho) desc`,
    [unidadeId],
  );
  const dona = rows.find((r) => r.funcao_id);
  const propria = rows.find((r) => r.id === unidadeId)?.funcao_id ?? null;
  return { funcaoAdjuntoId: dona?.funcao_id ?? null, propria, daUnidade: dona ? { id: dona.id, sigla: dona.sigla } : null };
}

/** Quem está afastado no dia (`$2`) não está de serviço (6.181): sai da função, como numa permuta. */
const SEM_AFASTADO = 'not exists (select 1 from afastamento f where f.militar_id = a.militar_id and f.inicio <= $2::date and f.fim >= $2::date)';
type ComOrdem = { ordem: { ordem: number; antiguidade: number | null; nome_guerra: string } };
const porAntiguidade = (x: ComOrdem, y: ComOrdem) => y.ordem.ordem - x.ordem.ordem || (x.ordem.antiguidade ?? 1e9) - (y.ordem.antiguidade ?? 1e9) || x.ordem.nome_guerra.localeCompare(y.ordem.nome_guerra, 'pt-BR');

/**
 * O escalado na função do adjunto de dia naquele dia, com o nome cadastrado da função na mesma consulta (o aviso da 6.163 o usa): o titular da vaga ou, sem ele, quem cobre a função por acúmulo; em cada grupo,
 * o primeiro por antiguidade. `funcaoJaLida`: a função do adjunto já lida (6.163.1); sem ela, lê a da unidade.
 */
export async function adjuntoNoDia(c: Consulta, unidadeId: string, data: string, funcaoJaLida?: string | null): Promise<(PessoaDeServico & { funcao: string }) | null> {
  const funcaoId = funcaoJaLida === undefined ? (await funcaoDoAdjunto(c, unidadeId)).funcaoAdjuntoId : funcaoJaLida;
  if (!funcaoId) return null;
  const { rows } = await c.query<{ militar_id: string; nome: string; ordem: number; antiguidade: number | null; nome_guerra: string; por_acumulo: number; funcao: string }>(
    `select m.id as militar_id, po.sigla || ' ' || m.nome_guerra as nome, po.ordem, m.antiguidade, m.nome_guerra, q.por_acumulo, (select f.nome from funcao f where f.id = $3) as funcao
       from (select a.militar_id, 0 as por_acumulo from alocacao a where a.unidade_id = $1 and a.data = $2::date and a.funcao_id = $3 and ${SEM_AFASTADO}
             union all
             select a.militar_id, 1 from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id where a.unidade_id = $1 and a.data = $2::date and x.funcao_id = $3 and ${SEM_AFASTADO}) q
       join militar m on m.id = q.militar_id join posto_grad po on po.id = m.posto_grad_id`,
    [unidadeId, data, funcaoId],
  );
  const primeiro = rows
    .map((r) => ({ militarId: r.militar_id, nome: r.nome, ordem: r }))
    .sort((x, y) => x.ordem.por_acumulo - y.ordem.por_acumulo || porAntiguidade(x, y))[0];
  return primeiro ? { militarId: primeiro.militarId, nome: primeiro.nome, funcao: rows[0]!.funcao ?? '' } : null;
}
