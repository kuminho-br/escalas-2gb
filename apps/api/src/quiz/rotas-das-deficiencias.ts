// As rotas das deficiências (6.118): o próprio militar vê as dele; quem cuida da Instrução da lotação dele (a SICT) e o gestor veem as de qualquer um dali.
import { Id, MESES_DAS_DEFICIENCIAS, type DeficienciasDoQuiz, type MilitarDoQuiz } from 'contratos';
import type { Hono } from 'hono';
import { podeNoAssunto, type AmbienteApi } from '../acesso.ts';
import type { Banco } from '../banco/banco.ts';
import { cuidaDaInstrucao, militarDaConta, MSG_SEM_INSTRUCAO, MSG_SEM_UNIDADE } from './acesso.ts';
import { lerDeficiencias, militaresComRespostas, MSG_SO_AS_SUAS } from './deficiencias.ts';

export function rotasDasDeficiencias(r: Hono<AmbienteApi>, dep: { banco: Banco }, agora: () => Date, hoje: () => string): void {
  const { banco } = dep;

  r.get('/quiz/deficiencias', async (c) => {
    const meu = await militarDaConta(banco, c.get('usuarioId'));
    const militarId = c.req.query('militarId') ?? meu;
    if (!militarId || !Id.safeParse(militarId).success) return c.json({ erro: 'Militar não encontrado.' }, 404);
    if (militarId !== meu && !(await podeNoAssunto(banco, c.get('usuarioId'), 'instrucao', { militarId }, hoje()))) return c.json({ erro: MSG_SO_AS_SUAS }, 403);
    const pedidos = Number(c.req.query('meses') ?? MESES_DAS_DEFICIENCIAS);
    const meses = Number.isInteger(pedidos) && pedidos >= 1 && pedidos <= 24 ? pedidos : MESES_DAS_DEFICIENCIAS;
    const lidas = await lerDeficiencias(banco, militarId, meses, agora());
    return lidas ? c.json<DeficienciasDoQuiz>(lidas) : c.json({ erro: 'Militar não encontrado.' }, 404);
  });

  r.get('/quiz/deficiencias/militares', async (c) => {
    const unidadeId = c.req.query('unidade');
    if (!unidadeId || !Id.safeParse(unidadeId).success) return c.json({ erro: MSG_SEM_UNIDADE }, 400);
    if (!(await cuidaDaInstrucao(banco, c.get('usuarioId'), unidadeId, hoje()))) return c.json({ erro: MSG_SEM_INSTRUCAO }, 403);
    return c.json<MilitarDoQuiz[]>(await militaresComRespostas(banco, c.get('usuarioId'), unidadeId, hoje()));
  });
}
