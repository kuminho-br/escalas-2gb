// As rotas das notas do militar (6.130): ler e escrever em /militares/:id/notas. A porta é a da ficha (o nível na lotação ou o Pecúlio ou as Escalas do militar); escrever pede também o poder
// sobre o módulo em que a nota é escrita. A conta do próprio militar é recusada em todas: ele não vê as notas sobre ele. As gravações levam a conta à auditoria (`comUsuario`).
import { MSG_DATA_PASSADA, MSG_SEM_NOTAS_DO_PROPRIO, MSG_SEM_PODER_PARA_ESCREVER, NovaNota } from 'contratos';
import { Hono, type Context } from 'hono';
import { exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { exigirPapelNoRegistro } from '../cadastros/militares.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';
import { eAContaDoMilitar, gravarNota, notasDoMilitar, poderNoModulo } from './notas.ts';

type Ctx = Context<AmbienteApi>;

/** `agora`: o relógio (os testes o trocam). */
export function rotasNotas(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/militares/:id/notas', '/militares/:id/notas/*', '/notas/*']) r.use(caminho, sessao);
  const agora = () => dep.agora?.() ?? new Date();

  /** A porta das rotas do militar: a conta dele é recusada (403) e os outros passam pela porta da ficha (404 se o militar não existe). */
  async function portaDoMilitar(c: Ctx): Promise<Response | null> {
    const id = c.req.param('id') ?? '';
    if (await eAContaDoMilitar(dep.banco, c.get('usuarioId'), id)) return c.json({ erro: MSG_SEM_NOTAS_DO_PROPRIO }, 403);
    return exigirPapelNoRegistro(c, 'militar', id, ['peculio', 'escalas']);
  }

  r.get('/militares/:id/notas', async (c) => {
    const negado = await portaDoMilitar(c);
    if (negado) return negado;
    return c.json(await notasDoMilitar(dep.banco, c.req.param('id'), c.get('usuarioId'), hojeRecife(agora())));
  });

  r.post('/militares/:id/notas', async (c) => {
    const negado = await portaDoMilitar(c);
    if (negado) return negado;
    const corpo = await lerCorpo(c, NovaNota);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const id = c.req.param('id');
    const usuarioId = c.get('usuarioId');
    const hoje = hojeRecife(agora());
    if (!(await poderNoModulo(dep.banco, usuarioId, id, d.modulo, hoje))) return c.json({ erro: MSG_SEM_PODER_PARA_ESCREVER[d.modulo] }, 403);
    if (d.prazo && d.prazo < hoje) return c.json({ erro: 'Confira os campos destacados.', campos: { prazo: MSG_DATA_PASSADA } }, 400);
    const notaId = await comUsuario(dep.banco, usuarioId, (tx) => gravarNota(tx, { militarId: id, autorId: usuarioId, texto: d.texto, prazo: d.prazo, modulo: d.modulo, criadaEm: agora() }));
    return c.json({ id: notaId }, 201);
  });

  return r;
}
