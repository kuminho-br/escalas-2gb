// O quiz da instrução (6.118). Montado SÓ no Laboratório (`rotas-lab.ts`), sobre o banco do espelho: no real, `/api/quiz/*` não existe.
import { NovoTema, type TemaDoQuiz } from 'contratos';
import { Hono } from 'hono';
import { exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';
import { cuidaDaInstrucao, MSG_SEM_INSTRUCAO, MSG_SEM_UNIDADE, podeConduzir, unidadeDaPessoa } from './acesso.ts';
import { criarTema, temasDaUnidade } from './acervo.ts';

export function rotasQuiz(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/quiz/*', exigirSessao(dep.banco, dep.auth));
  const hoje = () => hojeRecife(dep.agora?.() ?? new Date());

  r.get('/quiz/temas', async (c) => {
    const unidadeId = await unidadeDaPessoa(dep.banco, c.get('usuarioId'), c.req.query('unidade'), hoje());
    if (!unidadeId) return c.json({ erro: MSG_SEM_UNIDADE }, 400);
    if (!(await podeConduzir(dep.banco, c.get('usuarioId'), unidadeId, hoje()))) return c.json({ erro: MSG_SEM_INSTRUCAO }, 403);
    return c.json<TemaDoQuiz[]>(await temasDaUnidade(dep.banco, unidadeId));
  });

  r.post('/quiz/temas', async (c) => {
    const corpo = await lerCorpo(c, NovoTema);
    if (!corpo.ok) return corpo.resposta;
    const unidadeId = await unidadeDaPessoa(dep.banco, c.get('usuarioId'), corpo.dados.unidadeId, hoje());
    if (!unidadeId) return c.json({ erro: MSG_SEM_UNIDADE }, 400);
    if (!(await cuidaDaInstrucao(dep.banco, c.get('usuarioId'), unidadeId, hoje()))) return c.json({ erro: MSG_SEM_INSTRUCAO }, 403);
    const id = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => criarTema(tx, unidadeId, c.get('usuarioId'), corpo.dados.nome, corpo.dados.temaPaiId ?? null));
    return c.json({ id }, 201);
  });

  return r;
}
