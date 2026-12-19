// As rotas da remessa da escala (6.273): o resumo da confirmação, remessar (com o PDF da escala executada, na mesma transação), corrigir o número do SEI e desfazer. A regra está em `remessa.ts`.
import { Mes, PedidoDeDesfazerRemessa, PedidoDeRemessa, PedidoDoSeiDaRemessa } from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, ehAdministrador, exigirPapel, exigirSessao, GESTAO, temPapel, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { documentoDaEscala } from '../documentos/escala-do-mes.ts';
import { guardarDocumento } from '../documentos/historico.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { exigirLeituraDaEscala } from '../visao/leitura.ts';
import { Recusa } from './alocacoes.ts';
import { MSG_SO_GESTOR_PUBLICA, estadoDoMes } from './estado.ts';
import { montarEscalaDoMes } from './leitura.ts';
import { respostaDoPassado } from './passado.ts';
import { desfazerRemessa, MSG_SO_ADMINISTRADOR_DESFAZ, mudarSeiDaRemessa, remessar, remessaViva, resumoDaRemessa } from './remessa.ts';
import { unidadeDoMes } from './unidade-do-mes.ts';

export function rotasDaRemessa(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  r.use('/escalas/:id/mes/*', sessao);

  /** A escala, a unidade do mês e o mês de uma rota da remessa, ou a resposta de erro. As de escrita pedem o nível de gestão (a frase é a de quem publica); a leitura, quem lê a escala. */
  const doMes = async (c: Context<AmbienteApi>, acao: 'ler' | 'gestor') => {
    const id = c.req.param('id')!;
    const unidade = await unidadeDoMes(c, dep.banco, id);
    if (unidade instanceof Response) return unidade;
    const negado = acao === 'ler' ? await exigirLeituraDaEscala(c, unidade.unidadeId) : await exigirPapel(c, unidade.unidadeId, CADASTRO);
    if (negado) return negado;
    if (acao === 'gestor' && !(await temPapel(dep.banco, c.get('usuarioId'), unidade.unidadeId, GESTAO, hojeRecife()))) return c.json({ erro: MSG_SO_GESTOR_PUBLICA }, 403);
    const mes = c.req.param('mes')!;
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    return { id, unidadeId: unidade.unidadeId, mes };
  };
  const escalaDoMes = (d: { id: string; unidadeId: string; mes: string }, usuarioId: string) => montarEscalaDoMes(dep.banco, d.id, d.mes, usuarioId, d.unidadeId);

  r.get('/escalas/:id/mes/:mes/remessa', async (c) => {
    const d = await doMes(c, 'ler');
    if (d instanceof Response) return d;
    const resumo = await resumoDaRemessa(dep.banco, d.id, d.unidadeId, d.mes);
    return c.json({ ...resumo, emRetificacao: (await estadoDoMes(dep.banco, d.id, d.mes, d.unidadeId)).emRetificacao });
  });

  /** Remessa o mês: 201 com a escala e o id do PDF da escala executada (gerado na mesma transação: se ele falhar, a remessa volta); 200 sem PDF novo se já estava remessada; 409 com a frase da recusa. */
  r.post('/escalas/:id/mes/:mes/remessar', async (c) => {
    const d = await doMes(c, 'gestor');
    if (d instanceof Response) return d;
    const corpo = await lerCorpo(c, PedidoDeRemessa);
    if (!corpo.ok) return corpo.resposta;
    const usuarioId = c.get('usuarioId');
    const agora = dep.agora?.() ?? new Date();
    try {
      const feito = await comUsuario(dep.banco, usuarioId, async (tx) => {
        if ((await remessar(tx, { escalaId: d.id, unidadeId: d.unidadeId, mes: d.mes, usuarioId, sei: corpo.dados.sei ?? null, agora })) === 'ja-estava') return null;
        const viva = (await remessaViva(tx, d.id, d.unidadeId, d.mes))!;
        // a hora do documento vem depois da passagem (6.161.4): a auditoria da remessa (e da republicação que ela faz antes) usa a hora do início da transação, e o PDF não pode nascer "desatualizado"
        const geradoEm = dep.agora?.() ?? new Date();
        const pdf = await documentoDaEscala(tx, usuarioId, d.id, d.mes, d.unidadeId, geradoEm, { remessadaEm: viva.em, por: viva.por });
        if (!pdf) throw new Error('Não foi possível gerar a escala executada.');
        return (await guardarDocumento(tx, { documento: 'escala_executada', unidadeId: d.unidadeId, escalaId: d.id, referencia: `${d.mes}-01`, previa: false, titulo: pdf.titulo, pdf: pdf.pdf, geradoPor: usuarioId, geradoEm, previas: [] })).id;
      });
      return c.json({ escala: await escalaDoMes(d, usuarioId), documentoId: feito }, feito ? 201 : 200);
    } catch (e) {
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      return respostaDoErroDoBanco(c, e);
    }
  });

  /** Põe ou corrige o número do SEI da remessa: só o gestor; não destrava a escala nem gera PDF. */
  r.put('/escalas/:id/mes/:mes/remessa/sei', async (c) => {
    const d = await doMes(c, 'gestor');
    if (d instanceof Response) return d;
    const corpo = await lerCorpo(c, PedidoDoSeiDaRemessa);
    if (!corpo.ok) return corpo.resposta;
    try {
      await comUsuario(dep.banco, c.get('usuarioId'), (tx) => mudarSeiDaRemessa(tx, { escalaId: d.id, unidadeId: d.unidadeId, mes: d.mes, sei: corpo.dados.sei }));
    } catch (e) {
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      return respostaDoErroDoBanco(c, e);
    }
    return c.json(await escalaDoMes(d, c.get('usuarioId')));
  });

  /** Desfaz a remessa: só o administrador, com a justificativa (pelo menos 10 letras). O estado volta ao de antes; o PDF da executada continua no histórico. */
  r.post('/escalas/:id/mes/:mes/remessa/desfazer', async (c) => {
    const unidade = await unidadeDoMes(c, dep.banco, c.req.param('id')!);
    if (unidade instanceof Response) return unidade;
    const negado = await exigirPapel(c, unidade.unidadeId, CADASTRO);
    if (negado) return negado;
    if (!(await ehAdministrador(dep.banco, c.get('usuarioId'), hojeRecife()))) return c.json({ erro: MSG_SO_ADMINISTRADOR_DESFAZ }, 403);
    const mes = c.req.param('mes')!;
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const corpo = await lerCorpo(c, PedidoDeDesfazerRemessa);
    if (!corpo.ok) return corpo.resposta;
    const d = { id: c.req.param('id')!, unidadeId: unidade.unidadeId, mes };
    try {
      await comUsuario(dep.banco, c.get('usuarioId'), (tx) => desfazerRemessa(tx, { escalaId: d.id, unidadeId: d.unidadeId, mes, usuarioId: c.get('usuarioId'), justificativa: corpo.dados.justificativa }));
    } catch (e) {
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      const doPassado = respostaDoPassado(c, e);
      return doPassado ?? respostaDoErroDoBanco(c, e);
    }
    return c.json(await escalaDoMes(d, c.get('usuarioId')));
  });

  return r;
}
