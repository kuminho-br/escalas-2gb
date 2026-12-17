// O quiz da instrução (6.118). Montado no real e no espelho (6.244.2, `rotas-do-sistema.ts`): no real, com a situação das Instruções (em desenvolvimento, 404); no espelho (`/api/lab/quiz/*`), sobre os dados de teste.
import { Hono } from 'hono';
import { exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import type { Banco } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { rotasDaSessao } from './rotas-da-sessao.ts';
import { rotasDasDeficiencias } from './rotas-das-deficiencias.ts';
import { rotasDoAcervo } from './rotas-do-acervo.ts';

export function rotasQuiz(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/quiz/*', exigirSessao(dep.banco, dep.auth));
  const agora = () => dep.agora?.() ?? new Date();
  const hoje = () => hojeRecife(agora());
  rotasDoAcervo(r, dep, hoje, agora);
  rotasDaSessao(r, dep, agora, hoje);
  rotasDasDeficiencias(r, dep, agora, hoje);
  return r;
}
