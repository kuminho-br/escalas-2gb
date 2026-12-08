// A rota do Painel do mês (6.139): o mês de uma unidade agregado por dia de serviço. Só lê; quem vê é quem vê a Grade.
import { ESTADOS_DO_PAINEL, Mes, type EstadoDoPainel } from 'contratos';
import { Hono } from 'hono';
import { exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import type { Banco } from '../banco/banco.ts';
import { exigirLeituraDaEscala } from '../visao/leitura.ts';
import { montarPainelDoMes } from './painel.ts';

export function rotasPainelDoMes(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/unidades/:u/painel-do-mes/*', exigirSessao(dep.banco, dep.auth));

  r.get('/unidades/:u/painel-do-mes/:mes', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirLeituraDaEscala(c, u);
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    // sem `estados`, todos; `estados=` vazio é nenhum
    const pedido = c.req.query('estados');
    const estados = pedido === undefined ? [...ESTADOS_DO_PAINEL] : ESTADOS_DO_PAINEL.filter((e): e is EstadoDoPainel => pedido.split(',').includes(e));
    return c.json(await montarPainelDoMes(dep.banco, u, mes, { abaixo: c.req.query('abaixo') === '1', estados }, c.get('usuarioId')));
  });

  return r;
}
