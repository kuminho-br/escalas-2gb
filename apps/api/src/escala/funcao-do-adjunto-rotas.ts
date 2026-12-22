// As rotas da função do adjunto de dia (6.284): ler e escolher, por unidade (herdada da de cima). Nas Configurações da escala, sob a trava de "regras".
import { ConfigDoAdjuntoNova } from 'contratos';
import { Hono } from 'hono';
import { exigirPapel, exigirSessao, GESTAO, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { lerCorpo } from '../erros.ts';
import { exigirSemTrava } from '../travas/travas.ts';
import { funcaoDoAdjunto } from './funcao-do-adjunto.ts';

const MSG_FUNCAO_FORA_DA_ARVORE = 'Escolha uma função desta unidade ou de uma unidade de cima.';

export function rotasDaFuncaoDoAdjunto(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/unidades/:u/funcao-do-adjunto', exigirSessao(dep.banco, dep.auth));

  r.get('/unidades/:u/funcao-do-adjunto', async (c) => {
    const unidadeId = c.req.param('u');
    const negado = await exigirPapel(c, unidadeId, GESTAO);
    if (negado) return negado;
    return c.json(await funcaoDoAdjunto(dep.banco, unidadeId));
  });

  r.put('/unidades/:u/funcao-do-adjunto', async (c) => {
    const unidadeId = c.req.param('u');
    const negado = await exigirPapel(c, unidadeId, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, unidadeId, 'regras');
    if (travado) return travado;
    const corpo = await lerCorpo(c, ConfigDoAdjuntoNova);
    if (!corpo.ok) return corpo.resposta;
    const funcaoId = corpo.dados.funcaoAdjuntoId;
    if (funcaoId) {
      // a função é da unidade ou de uma de cima (as funções são herdadas): a dona está entre as unidades de `caminho @> unidade`
      const { rows } = await dep.banco.query<{ ok: boolean }>(
        'select exists (select 1 from funcao f join unidade a on a.id = f.unidade_id join unidade u on u.id = $2 where f.id = $1 and a.caminho @> u.caminho) as ok',
        [funcaoId, unidadeId],
      );
      if (!rows[0]?.ok) return c.json({ erro: MSG_FUNCAO_FORA_DA_ARVORE, campos: { funcaoAdjuntoId: MSG_FUNCAO_FORA_DA_ARVORE } }, 400);
    }
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
      funcaoId
        ? tx.query('insert into funcao_do_adjunto (unidade_id, funcao_id) values ($1, $2) on conflict (unidade_id) do update set funcao_id = excluded.funcao_id', [unidadeId, funcaoId])
        : tx.query('delete from funcao_do_adjunto where unidade_id = $1', [unidadeId]),
    );
    return c.json(await funcaoDoAdjunto(dep.banco, unidadeId));
  });

  return r;
}
