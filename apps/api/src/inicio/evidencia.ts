// Os módulos em evidência da tela inicial (6.183, RN-145): o gestor (ou o administrador) põe um módulo em evidência até uma data, inclusive, pelo dia de Recife. Vale para a unidade e as de baixo; o que veio de cima
// só se tira lá. A leitura é a soma das linhas da unidade e das de cima, e o mesmo módulo em duas unidades vale o da mais de cima, por ser o que não se pode tirar. Nada é apagado quando vence: a leitura filtra (a vencida só sai junto com a unidade excluída, 6.195).
import { MODULOS_DA_INICIAL, NovaEvidencia, type ModuloEmEvidencia } from 'contratos';
import { Hono } from 'hono';
import { GESTAO, exigirPapel, exigirSessao, temPapel, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MSG_UNIDADE = 'Unidade não encontrada.';

/** O id da unidade, se ela existe; senão, nulo. Id que não é UUID nem chega ao banco. */
export async function unidadeValida(c: Consulta, id: string | undefined): Promise<string | null> {
  return id && UUID.test(id) && (await c.query('select 1 from unidade where id = $1', [id])).rows.length ? id : null;
}

/**
 * Os módulos em evidência de `unidadeId` em `hoje`: os da unidade e os das de cima ainda não vencidos (o "até" vale o dia inteiro), com o mesmo módulo só uma vez (o da unidade mais de cima), na ordem da lista dos módulos.
 * `podeTirar` só no que é da própria unidade e para quem é gestor ou administrador dela.
 */
export async function evidenciasVigentes(c: Consulta, usuarioId: string, unidadeId: string, hoje: string): Promise<ModuloEmEvidencia[]> {
  const { rows } = await c.query<{ id: string; modulo: ModuloEmEvidencia['modulo']; ate: string; quem: string | null; unidade_id: string; sigla: string }>(
    `select e.id, e.modulo, to_char(e.ate, 'YYYY-MM-DD') as ate, po.sigla || ' ' || m.nome_guerra as quem, a.id as unidade_id, a.sigla
       from modulo_em_evidencia e
       join unidade a on a.id = e.unidade_id
       join unidade u on u.id = $1 and a.caminho @> u.caminho
       left join usuario us on us.id = e.posto_por left join militar m on m.id = us.militar_id left join posto_grad po on po.id = m.posto_grad_id
      where e.ate >= $2::date
      order by nlevel(a.caminho), e.modulo`,
    [unidadeId, hoje],
  );
  const vistos = new Set<string>();
  const vigentes = rows.filter((r) => !vistos.has(r.modulo) && vistos.add(r.modulo));
  const podeGestao = vigentes.some((r) => r.unidade_id === unidadeId) && (await temPapel(c, usuarioId, unidadeId, GESTAO, hoje));
  return vigentes
    .map((r) => ({ id: r.id, modulo: r.modulo, ate: r.ate, postoPor: r.quem ?? '', daUnidade: { id: r.unidade_id, sigla: r.sigla }, podeTirar: podeGestao && r.unidade_id === unidadeId }))
    .sort((a, b) => MODULOS_DA_INICIAL.indexOf(a.modulo) - MODULOS_DA_INICIAL.indexOf(b.modulo));
}

/** `agora`: o relógio (os testes o trocam). */
export function rotasEvidencia(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/unidades/:u/evidencias', exigirSessao(dep.banco, dep.auth));
  r.use('/unidades/:u/evidencias/*', exigirSessao(dep.banco, dep.auth));
  const hoje = () => hojeRecife(dep.agora?.() ?? new Date());

  // quem lê é qualquer conta: o que está em evidência é o que a tela inicial mostra a todos da unidade
  r.get('/unidades/:u/evidencias', async (c) => {
    const u = await unidadeValida(dep.banco, c.req.param('u'));
    if (!u) return c.json({ erro: MSG_UNIDADE }, 404);
    return c.json(await evidenciasVigentes(dep.banco, c.get('usuarioId'), u, hoje()));
  });

  r.post('/unidades/:u/evidencias', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, GESTAO);
    if (negado) return negado;
    const corpo = await lerCorpo(c, NovaEvidencia);
    if (!corpo.ok) return corpo.resposta;
    const { modulo, ate } = corpo.dados;
    if (ate < hoje()) return c.json({ erro: 'O "até" não pode ser antes de hoje.', campos: { ate: 'O "até" não pode ser antes de hoje.' } }, 400);
    const usuarioId = c.get('usuarioId');
    await comUsuario(dep.banco, usuarioId, (tx) =>
      tx.query(
        `insert into modulo_em_evidencia (unidade_id, modulo, ate, posto_por) values ($1, $2, $3::date, $4)
         on conflict (unidade_id, modulo) do update set ate = excluded.ate, posto_por = excluded.posto_por, posto_em = now()`,
        [u, modulo, ate, usuarioId],
      ),
    );
    return c.json(await evidenciasVigentes(dep.banco, usuarioId, u, hoje()), 201);
  });

  r.delete('/unidades/:u/evidencias/:id', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, GESTAO);
    if (negado) return negado;
    const id = c.req.param('id');
    const linha = UUID.test(id)
      ? (await dep.banco.query<{ unidade_id: string; sigla: string; de_cima: boolean }>(
          `select e.unidade_id, a.sigla, (e.unidade_id <> $2 and a.caminho @> u.caminho) as de_cima
             from modulo_em_evidencia e join unidade a on a.id = e.unidade_id join unidade u on u.id = $2 where e.id = $1`,
          [id, u],
        )).rows[0]
      : undefined;
    // o que é de uma unidade que não é a da rota nem uma de cima dela não existe para ela
    if (!linha || (linha.unidade_id !== u && !linha.de_cima)) return c.json({ erro: 'Este módulo não está em evidência.' }, 404);
    if (linha.de_cima) return c.json({ erro: `Do ${linha.sigla}: só lá dá para tirar.` }, 403);
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) => tx.query('delete from modulo_em_evidencia where id = $1', [id]));
    return c.body(null, 204);
  });

  return r;
}
