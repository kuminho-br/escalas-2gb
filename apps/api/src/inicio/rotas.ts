// As rotas da tela inicial que não são de outro assunto (6.102.6): a "Gestão à vista", GET /api/inicio/gestao-a-vista?unidade=<unidade de trabalho>.
import { Hono } from 'hono';
import { exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import type { Banco } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { gestaoAVista } from './gestao-a-vista.ts';

/** `agora`: o relógio (os testes o trocam). */
export function rotasInicio(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/inicio/*', exigirSessao(dep.banco, dep.auth));
  // `null` para a conta sem nível de acesso e sem militar: a tela não mostra a seção. Separada das outras: as vagas montam a escala inteira, e a tela não espera por isso
  r.get('/inicio/gestao-a-vista', async (c) => c.json(await gestaoAVista(dep.banco, c.get('usuarioId'), c.req.query('unidade'), hojeRecife(dep.agora?.() ?? new Date()))));
  return r;
}
