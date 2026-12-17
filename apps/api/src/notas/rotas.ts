// As rotas das notas do militar (6.130): ler e escrever em /militares/:id/notas, as sugestões do "Lembrar" e encerrar em /notas/:id/encerrar. A porta é a da ficha (o nível na lotação ou o Pecúlio ou as
// Escalas do militar); escrever e encerrar pedem também o poder sobre o módulo em que a nota é escrita. A conta do próprio militar é recusada em todas: ele não vê as notas sobre ele. As gravações
// levam a conta à auditoria (`comUsuario`). Escrever grava a nota e os lembretes (cada um uma Missão) na mesma transação.
import {
  EncerramentoDaNota, Id, MSG_DATA_PASSADA, MSG_NAO_LEMBRAR_O_PROPRIO, MSG_NOTA_JA_ENCERRADA, MSG_NOTA_NAO_ENCONTRADA, MSG_PESSOA_LEMBRADA_SUMIU, MSG_SEM_NOTAS_DO_PROPRIO, MSG_SEM_PODER_NAS_ESCALAS,
  MSG_SEM_PODER_NO_PECULIO, MSG_SEM_PODER_PARA_ESCREVER, MSG_UNIDADE_LEMBRADA_SUMIU, NovaNota, PedidoDeMarcasDeNota, type ModuloDaNota, type NotaGravada,
} from 'contratos';
import { Hono, type Context } from 'hono';
import { exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { exigirPapelNoRegistro } from '../cadastros/militares.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';
import { cancelarMissoesDaNota, criarLembretes, RecusaDoLembrete, sugestoesDeLembrete } from './lembretes.ts';
import { poderNoModulo } from '../cadastros/poder-no-militar.ts';
import { eAContaDoMilitar, gravarNota, marcasDeNota, notasDoMilitar } from './notas.ts';

type Ctx = Context<AmbienteApi>;
const NAS_DUAS_FICHAS = ['peculio', 'escalas'] as const;
const MSG_SEM_PODER_PARA_ENCERRAR: Record<ModuloDaNota, string> = { peculio: MSG_SEM_PODER_NO_PECULIO, escalas: MSG_SEM_PODER_NAS_ESCALAS };

/** `agora`: o relógio (os testes o trocam). */
export function rotasNotas(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/militares/:id/notas', '/militares/:id/notas/*', '/notas/*']) r.use(caminho, sessao);
  const agora = () => dep.agora?.() ?? new Date();

  /** A porta das notas de um militar: a conta dele é recusada (403) e os outros passam pela porta da ficha (404 se o militar não existe). */
  async function portaDoMilitar(c: Ctx, militarId: string): Promise<Response | null> {
    if (await eAContaDoMilitar(dep.banco, c.get('usuarioId'), militarId)) return c.json({ erro: MSG_SEM_NOTAS_DO_PROPRIO }, 403);
    return exigirPapelNoRegistro(c, 'militar', militarId, [...NAS_DUAS_FICHAS]);
  }

  r.get('/militares/:id/notas', async (c) => {
    const id = c.req.param('id');
    const negado = await portaDoMilitar(c, id);
    if (negado) return negado;
    return c.json(await notasDoMilitar(dep.banco, id, c.get('usuarioId'), hojeRecife(agora())));
  });

  // as marcas (6.237): a bolinha da Grade e das listas. Só os que quem pergunta vê pelas Escalas; o corpo é a lista de militares que a tela mostra
  r.post('/notas/marcas', async (c) => {
    const corpo = await lerCorpo(c, PedidoDeMarcasDeNota);
    if (!corpo.ok) return corpo.resposta;
    return c.json(await marcasDeNota(dep.banco, c.get('usuarioId'), corpo.dados.militarIds, hojeRecife(agora())));
  });

  r.get('/militares/:id/notas/sugestoes', async (c) => {
    const id = c.req.param('id');
    const negado = await portaDoMilitar(c, id);
    if (negado) return negado;
    return c.json(await sugestoesDeLembrete(dep.banco, id, c.req.query('q') ?? '', hojeRecife(agora())));
  });

  r.post('/militares/:id/notas', async (c) => {
    const id = c.req.param('id');
    const negado = await portaDoMilitar(c, id);
    if (negado) return negado;
    const corpo = await lerCorpo(c, NovaNota);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const usuarioId = c.get('usuarioId');
    const hoje = hojeRecife(agora());
    if (!(await poderNoModulo(dep.banco, usuarioId, id, d.modulo, hoje))) return c.json({ erro: MSG_SEM_PODER_PARA_ESCREVER[d.modulo] }, 403);
    if (d.prazo && d.prazo < hoje) return c.json({ erro: 'Confira os campos destacados.', campos: { prazo: MSG_DATA_PASSADA } }, 400);
    try {
      const gravada = await comUsuario(dep.banco, usuarioId, async (tx): Promise<NotaGravada> => {
        const criadaEm = agora();
        const notaId = await gravarNota(tx, { militarId: id, autorId: usuarioId, texto: d.texto, prazo: d.prazo, modulo: d.modulo, criadaEm });
        const semDestinatarios = await criarLembretes(tx, { id: notaId, militarId: id, autorId: usuarioId, texto: d.texto, prazo: d.prazo, criadaEm }, d.lembrar, hoje, {
          pessoa: MSG_PESSOA_LEMBRADA_SUMIU, unidade: MSG_UNIDADE_LEMBRADA_SUMIU, proprio: MSG_NAO_LEMBRAR_O_PROPRIO,
        });
        return { id: notaId, semDestinatarios };
      });
      return c.json(gravada, 201);
    } catch (e) {
      // a recusa de um lembrete desfaz a nota inteira (a transação) e aponta o campo "lembrar"
      if (e instanceof RecusaDoLembrete) return c.json({ erro: e.message, campos: { lembrar: e.message } }, 400);
      throw e;
    }
  });

  // encerrar: quem tem poder sobre o módulo em que a nota foi escrita. Cancela as missões dela, na mesma transação; quem já cumpriu fica registrado
  r.post('/notas/:id/encerrar', async (c) => {
    const id = c.req.param('id') ?? '';
    const nota = Id.safeParse(id).success
      ? (await dep.banco.query<{ militar_id: string; modulo: ModuloDaNota }>('select militar_id, modulo from nota_do_militar where id = $1', [id])).rows[0]
      : undefined;
    if (!nota) return c.json({ erro: MSG_NOTA_NAO_ENCONTRADA }, 404);
    const negado = await portaDoMilitar(c, nota.militar_id);
    if (negado) return negado;
    const corpo = await lerCorpo(c, EncerramentoDaNota);
    if (!corpo.ok) return corpo.resposta;
    const usuarioId = c.get('usuarioId');
    if (!(await poderNoModulo(dep.banco, usuarioId, nota.militar_id, nota.modulo, hojeRecife(agora())))) return c.json({ erro: MSG_SEM_PODER_PARA_ENCERRAR[nota.modulo] }, 403);
    const quando = agora();
    const encerrou = await comUsuario(dep.banco, usuarioId, async (tx) => {
      // a linha travada: dois encerramentos ao mesmo tempo, só o primeiro grava
      const atual = (await tx.query<{ encerrada_em: string | null }>('select encerrada_em from nota_do_militar where id = $1 for update', [id])).rows[0];
      if (!atual || atual.encerrada_em !== null) return false;
      await tx.query('update nota_do_militar set encerrada_em = $2, encerrada_por = $3, encerrada_como = $4 where id = $1', [id, quando, usuarioId, corpo.dados.como?.trim() || null]);
      await cancelarMissoesDaNota(tx, id, usuarioId, quando);
      return true;
    });
    return encerrou ? c.body(null, 204) : c.json({ erro: MSG_NOTA_JA_ENCERRADA }, 409);
  });

  return r;
}
