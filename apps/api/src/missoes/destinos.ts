// Para quem vai a missão (6.102.4): os destinos se resolvem no dia do cadastro, e a lista fica fixa. Aqui também o "para quem" que o autor lê.
import type { Destino } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

const NOME_DO_NIVEL: Record<'gestor' | 'escalante', string> = { gestor: 'Gestor', escalante: 'Auxiliar administrativo' };

/** A unidade `t` é a escolhida ($2) ou, sem "só esta unidade" ($3), uma de baixo dela. */
const NA_UNIDADE = 'case when $3::boolean then t.id = $2::uuid else t.caminho <@ (select caminho from unidade where id = $2::uuid) end';

/**
 * Os militares do destino hoje: a pessoa ou a lista (só os que existem); os lotados na unidade (e nas de baixo, salvo "só esta unidade"), com ou sem a equipe do Pronto; ou os das contas ativas com o nível
 * de acesso vigente nela (e nas de baixo).
 */
export async function militaresDoDestino(c: Consulta, destino: Destino, hoje: string): Promise<string[]> {
  if (destino.tipo === 'pessoa' || destino.tipo === 'lista') {
    const pedidos = destino.tipo === 'pessoa' ? [destino.militarId] : destino.militarIds;
    return (await c.query<{ id: string }>('select id from militar where id = any($1::uuid[])', [pedidos])).rows.map((r) => r.id);
  }
  if (destino.tipo === 'nivel') {
    const { rows } = await c.query<{ id: string }>(
      `select distinct x.militar_id as id from papel_usuario pu join usuario x on x.id = pu.usuario_id join unidade t on t.id = pu.unidade_id
        where pu.papel = $4 and pu.desde <= $1::date and (pu.ate is null or pu.ate >= $1::date) and x.ativo and ${NA_UNIDADE}`,
      [hoje, destino.unidadeId, destino.soAUnidade, destino.papel],
    );
    return rows.map((r) => r.id);
  }
  const { rows } = await c.query<{ id: string }>(
    `select distinct r.militar_id as id from rastreio r join unidade t on t.id = r.unidade_id
      where r.desde <= $1::date and (r.ate is null or r.ate >= $1::date) and ${NA_UNIDADE} and ($4::uuid is null or r.equipe_id = $4::uuid)`,
    [hoje, destino.unidadeId, destino.soAUnidade, destino.tipo === 'equipe' ? destino.equipeId : null],
  );
  return rows.map((r) => r.id);
}

/** Quantos nomes a recusa diz antes do "e mais N". */
const NOMES_NA_RECUSA = 5;

/**
 * Quem está fora do alcance, por nome ("SD FULANO, CB BELTRANO e mais 2"): no destino por nível de acesso, quem recebe é quem tem o nível, esteja onde estiver lotado, e sem o nome quem cadastra não teria
 * como resolver a recusa.
 */
export async function nomesFora(c: Consulta, militarIds: string[]): Promise<string> {
  const nomes = (await c.query<{ nome: string }>(
    "select p.sigla || ' ' || m.nome_guerra as nome from militar m join posto_grad p on p.id = m.posto_grad_id where m.id = any($1::uuid[]) order by p.ordem desc, m.nome_guerra",
    [militarIds],
  )).rows.map((r) => r.nome);
  if (nomes.length > NOMES_NA_RECUSA) return `${nomes.slice(0, NOMES_NA_RECUSA).join(', ')} e mais ${nomes.length - NOMES_NA_RECUSA}`;
  return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : (nomes[0] ?? '');
}

/** O "para quem" da missão, como o autor lê: a pessoa, a unidade ("e abaixo"), a equipe, o nível de acesso ou quantas pessoas. */
export async function paraQuemEm(c: Consulta, missaoId: string): Promise<string> {
  const x = (await c.query<{ destino: Destino['tipo']; so: boolean; sigla: string | null; equipe: string | null; papel: 'gestor' | 'escalante' | null; n: number; pessoa: string | null }>(
    `select m.destino, m.destino_so_a_unidade as so, u.sigla, e.nome as equipe, m.destino_papel as papel,
            (select count(*)::int from missao_destinatario d where d.missao_id = m.id and d.tirado_em is null) as n,
            (select p.sigla || ' ' || mi.nome_guerra from missao_destinatario d join militar mi on mi.id = d.militar_id join posto_grad p on p.id = mi.posto_grad_id where d.missao_id = m.id limit 1) as pessoa
       from missao m left join unidade u on u.id = m.destino_unidade_id left join equipe e on e.id = m.destino_equipe_id where m.id = $1`,
    [missaoId],
  )).rows[0]!;
  const abaixo = x.so ? '' : ' e abaixo';
  if (x.destino === 'unidade') return `${x.sigla}${abaixo}`;
  if (x.destino === 'equipe') return `Equipe ${x.equipe}, ${x.sigla}`;
  if (x.destino === 'nivel') return `${NOME_DO_NIVEL[x.papel!]}, ${x.sigla}`;
  if (x.destino === 'pessoa') return x.pessoa ?? 'Pessoa apagada';
  return x.n === 1 ? '1 pessoa' : `${x.n} pessoas`;
}
