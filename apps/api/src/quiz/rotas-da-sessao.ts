// As rotas da sessão ao vivo (6.118). Quem abre conduz; o estado é lido a cada segundo pelas três telas.
import { AvancoDaSessao, Id, MSG_SALA_ABERTA, NovaSessaoDoQuiz, RespostaDoQuiz, type EstadoDoQuiz, type SalaAberta, type TelaDoQuiz } from 'contratos';
import type { Context, Hono } from 'hono';
import type { AmbienteApi } from '../acesso.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { cuidaDaInstrucao, podeConduzir } from './acesso.ts';
import { lerBaralho } from './acervo.ts';
import { abrirSessao, avancar, DaSala, entrar, lerEstado, responder, salasAbertas } from './sessao.ts';

type Ctx = Context<AmbienteApi>;
const TELAS: TelaDoQuiz[] = ['conduzir', 'militar', 'projetar'];

export function rotasDaSessao(r: Hono<AmbienteApi>, dep: { banco: Banco }, agora: () => Date, hoje: () => string): void {
  const { banco } = dep;
  const daSala = async (c: Ctx, fn: () => Promise<Response>) => {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof DaSala) return c.json({ erro: e.message }, e.status);
      return respostaDoErroDoBanco(c, e, { '23505': MSG_SALA_ABERTA });
    }
  };
  const idDaSala = (c: Ctx) => {
    const id = c.req.param('id') ?? '';
    if (!Id.safeParse(id).success) throw new DaSala('Sala não encontrada.', 404);
    return id;
  };
  const gravar = (c: Ctx, fn: (tx: Consulta, id: string) => Promise<void>) =>
    daSala(c, async () => {
      const id = idDaSala(c);
      await comUsuario(banco, c.get('usuarioId'), (tx) => fn(tx, id));
      return c.body(null, 204);
    });

  r.post('/quiz/sessoes', async (c) => {
    const corpo = await lerCorpo(c, NovaSessaoDoQuiz);
    if (!corpo.ok) return corpo.resposta;
    const baralho = await lerBaralho(banco, corpo.dados.baralhoId);
    if (!baralho) return c.json({ erro: 'Baralho não encontrado.' }, 404);
    if (!(await podeConduzir(banco, c.get('usuarioId'), baralho.unidadeId, hoje()))) return c.json({ erro: 'Só conduz quem cuida da Instrução ou está de serviço hoje.' }, 403);
    const troca = { substituir: corpo.dados.substituir ?? false, cuida: await cuidaDaInstrucao(banco, c.get('usuarioId'), baralho.unidadeId, hoje()) };
    return daSala(c, async () => {
      const id = await comUsuario(banco, c.get('usuarioId'), (tx) => abrirSessao(tx, baralho, c.get('usuarioId'), corpo.dados.instrucaoId ?? null, agora(), troca));
      return c.json({ id }, 201);
    });
  });

  r.get('/quiz/salas-abertas', async (c) => c.json<SalaAberta[]>(await salasAbertas(banco, c.get('usuarioId'), agora())));

  r.post('/quiz/sessoes/:id/entrar', (c) => gravar(c, (tx, id) => entrar(tx, id, c.get('usuarioId'))));

  r.post('/quiz/sessoes/:id/responder', async (c) => {
    const corpo = await lerCorpo(c, RespostaDoQuiz);
    if (!corpo.ok) return corpo.resposta;
    return gravar(c, (tx, id) => responder(tx, id, c.get('usuarioId'), corpo.dados, agora()));
  });

  r.post('/quiz/sessoes/:id/avancar', async (c) => {
    const corpo = await lerCorpo(c, AvancoDaSessao);
    if (!corpo.ok) return corpo.resposta;
    return gravar(c, (tx, id) => avancar(tx, id, c.get('usuarioId'), corpo.dados, agora()));
  });

  r.get('/quiz/sessoes/:id/estado', (c) =>
    daSala(c, async () => {
      const pedida = c.req.query('para') as TelaDoQuiz;
      return c.json<EstadoDoQuiz>(await lerEstado(banco, idDaSala(c), c.get('usuarioId'), TELAS.includes(pedida) ? pedida : 'militar', agora(), hoje()));
    }),
  );
}
