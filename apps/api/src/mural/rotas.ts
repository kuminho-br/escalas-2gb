// O mural da tela inicial (6.228): quantos militares uma publicação ou um aviso numa unidade alcança ("Chega a N militares…" na janela de publicar).
import { Hono } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import type { Banco } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';

/** `agora`: o relógio (os testes o trocam). */
export function rotasDoMural(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/unidades/:u/alcance-do-mural', exigirSessao(dep.banco, dep.auth));

  /** Os militares lotados hoje na unidade ou abaixo dela: quem só tem nível de acesso, sem lotação, não entra na conta. Pergunta quem pode publicar nela (nível de cadastro na unidade ou em cima). */
  r.get('/unidades/:u/alcance-do-mural', async (c) => {
    const unidadeId = c.req.param('u');
    const recusa = await exigirPapel(c, unidadeId, CADASTRO);
    if (recusa) return recusa;
    const hoje = hojeRecife(dep.agora?.());
    const { rows } = await dep.banco.query<{ n: number }>(
      `select count(distinct r.militar_id)::int as n
         from unidade alvo join unidade lu on alvo.caminho @> lu.caminho join rastreio r on r.unidade_id = lu.id
        where alvo.id = $1 and r.desde <= $2::date and (r.ate is null or r.ate >= $2::date) and (lu.ate is null or lu.ate >= $2::date)`,
      [unidadeId, hoje],
    );
    return c.json({ militares: rows[0]?.n ?? 0 });
  });
  return r;
}
