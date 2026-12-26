// O cenário do vídeo "Histórico funcional do militar": a 1ª SB da carga de exemplo, vista por um gestor do 2º GB (cuida do Pecúlio das seções do grupamento). Tudo inventado.
// O 3º SGT AMARAL tem três períodos no histórico; o vídeo grava o quarto, a transferência para a 2ª SB.
import type { Banco } from '../src/banco/banco.ts';

export async function semear({ banco, usuarioId }: { banco: Banco; usuarioId: string }) {
  const um = async <T = { id: string }>(sql: string, p: unknown[] = []) => (await banco.query<T>(sql, p)).rows[0]!;
  const unidade = async (sigla: string) => (await um("select u.id from unidade u left join unidade m on m.id = u.mae_id where u.sigla = $1 and (u.tipo <> 'divisao' or m.sigla = '2º GB')", [sigla])).id;
  const gb = await unidade('2º GB'), sb = await unidade('1ª SB'), da = await unidade('DA');
  // o cadastro completo (nome completo e antiguidade sem repetir), para a ficha abrir sem o aviso de pendência
  await banco.query(`update militar m set nome_completo = (array['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio'])[1 + o.n % 6] || ' ' || initcap(m.nome_guerra) || ' da Silva', antiguidade = o.n
    from (select id, row_number() over (order by matricula)::int as n from militar) o where o.id = m.id`);

  // o militar do vídeo: um 3º SGT da Equipe Alfa, que passa a se chamar AMARAL
  if ((await banco.query("select 1 from militar where nome_guerra = 'AMARAL'")).rows.length) throw new Error('A carga já tem um AMARAL: escolha outro nome para o militar do vídeo.');
  const base = await um<{ id: string; quadro_id: string | null; situacao_id: string }>(
    `select m.id, r.quadro_id, r.situacao_id from militar m join posto_grad p on p.id = m.posto_grad_id join rastreio r on r.militar_id = m.id and r.unidade_id = $1 join equipe e on e.id = r.equipe_id
      where p.sigla like '3º SGT%' and e.nome = 'Alfa' and m.matricula like '1000%' order by m.matricula limit 1`, [sb]);
  await banco.query("update militar set nome_guerra = 'AMARAL', nome_completo = 'Diego Amaral da Silva', telefone = '(87) 90000-0142' where id = $1", [base.id]);
  const equipe = async (nome: string) => (await um('select e.id from equipe e join unidade u on u.id = e.unidade_id where u.mae_id is null and e.nome = $1 and e.ativa', [nome])).id;
  const alfa = await equipe('Alfa'), delta = await equipe('Delta');

  // quem registrou as mudanças antigas: dois militares do Adm da 1ª SB, com conta no sistema
  const autor = async (posto: string, n: number) => {
    const m = await um<{ id: string; nome: string; sigla: string }>(
      `select m.id, m.nome_guerra as nome, p.sigla from militar m join posto_grad p on p.id = m.posto_grad_id join rastreio r on r.militar_id = m.id and r.unidade_id = $1
        where p.sigla like $2 and r.jornada = 'adm' and m.matricula like '1000%' order by m.matricula offset $3 limit 1`, [sb, `${posto}%`, n]);
    return (await um('insert into usuario (nome, email, militar_id) values ($1, $2, $3) returning id', [`${m.sigla} ${m.nome}`, `${m.nome.toLowerCase().replace(/[^a-z]/g, '')}@exemplo.test`, m.id])).id;
  };
  const st = await autor('ST', 0), sgt = await autor('2º SGT', 0);

  // os três períodos: o primeiro registro (DA, ADM), a chegada à 1ª SB (Pronto, Delta) e a troca de equipe (Alfa)
  await banco.query('delete from rastreio where militar_id = $1', [base.id]);
  const periodo = async (unidadeId: string, equipeId: string | null, jornada: 'adm' | 'pronto', desde: string, ate: string | null, quem: string, quando: string) => {
    const id = (await um('insert into rastreio (militar_id, unidade_id, equipe_id, jornada, desde, ate, quadro_id, situacao_id) values ($1, $2, $3, $4, $5, $6, $7, $8) returning id',
      [base.id, unidadeId, equipeId, jornada, desde, ate, base.quadro_id, base.situacao_id])).id;
    // quem mexeu e quando: a ficha lê da auditoria (a linha mais nova do período)
    await banco.query("insert into auditoria (em, usuario_id, unidade_id, tabela, registro_id, acao, depois) values ($1, $2, $3, 'rastreio', $4, 'insert', '{}'::jsonb)", [quando, quem, unidadeId, id]);
  };
  await periodo(da, null, 'adm', '2023-03-02', '2025-02-28', sgt, '2023-03-02T10:20:00-03:00');
  await periodo(sb, delta, 'pronto', '2025-03-01', '2026-08-09', st, '2025-02-26T14:05:00-03:00');
  await periodo(sb, alfa, 'pronto', '2026-08-10', null, st, '2026-08-07T09:40:00-03:00');

  // quem grava é gestor do 2º GB: cuida do Pecúlio da 1ª SB e da 2ª SB, e por isso a árvore da lotação mostra as duas
  await banco.query("update papel_usuario set papel = 'gestor', unidade_id = $2 where usuario_id = $1", [usuarioId, gb]);
  console.log('AMARAL:', base.id);
}
