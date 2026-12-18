// As equivalências do ESE nos cadastros (6.264.1): cada cadastro marca a opção do catálogo que corresponde a ele. Rotas próprias (PUT `.../ese`), separadas do PATCH de cada cadastro: marcar a equivalência não
// passa pela adaptação nem pela checagem de nome e tipo do cadastro. Cada uma pede a MESMA permissão e respeita a MESMA trava do PATCH do cadastro. Vazio quer dizer "não vai ao ESE", e isso não é erro.
import {
  EquivalenciaDaUnidade,
  EquivalenciaDoEse,
  FuncoesDoEseDaGuarnicao,
  MSG_FUNCAO_DE_OUTRO_LANCAMENTO,
  MSG_FUNCAO_FORA_DA_GUARNICAO,
  MSG_GUARNICAO_SEM_LANCAMENTO,
  MSG_ITEM_DE_OUTRO_TIPO,
  MSG_ITEM_DESATIVADO,
  type EquivalenciaDaUnidadeNaTela,
  type TipoDeItemDoEse,
} from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, GESTAO, unidadeDoRegistro, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { exigirSemTrava } from '../travas/travas.ts';
import { carregarServico } from '../cadastros/servicos.ts';
import { carregarFicha } from '../cadastros/guarnicoes.ts';
import { MSG_NAO_ENCONTRADA, unidadePorId } from '../cadastros/estrutura-nucleo.ts';

type Ctx = Context<AmbienteApi>;
const MSG_OME_FORA_DO_GRUPAMENTO = 'A OME do ESE só vale numa unidade do tipo Grupamento.';
const MSG_PONTO_BASE_FORA_DA_SECAO = 'O Ponto-base do ESE só vale numa unidade do tipo Seção.';
const MSG_ITEM_NAO_EXISTE = 'Este item do ESE não existe mais. Recarregue a tela e escolha de novo.';

/**
 * 400 se o item escolhido não serve ao campo: não existe, é de outro tipo ou está desativado. Manter o que já estava marcado (`atualId`) não é recusa: o item desativado continua valendo onde já está.
 * `itemId` nulo (tirar a marca) passa sempre.
 */
async function recusaDaEscolha(c: Ctx, banco: Consulta, itemId: string | null, tipo: TipoDeItemDoEse, atualId: string | null, campo = 'itemId'): Promise<Response | null> {
  if (itemId === null) return null;
  const item = (await banco.query<{ tipo: string; ativo: boolean }>('select tipo, ativo from ese_item where id = $1', [itemId])).rows[0];
  const motivo = !item ? MSG_ITEM_NAO_EXISTE : item.tipo !== tipo ? MSG_ITEM_DE_OUTRO_TIPO : !item.ativo && itemId !== atualId ? MSG_ITEM_DESATIVADO : null;
  return motivo ? c.json({ erro: motivo, campos: { [campo]: motivo } }, 400) : null;
}

export function rotasDasEquivalenciasDoEse(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/unidades/:id/ese', '/servicos/:id/ese', '/turnos/:id/ese', '/guarnicoes/:id/ese', '/guarnicoes/:id/funcoes-ese']) r.use(caminho, sessao);

  /** Papel de cadastro na unidade dona do registro; 404 se ele não existe (as mesmas respostas do PATCH do cadastro). */
  async function doRegistro(c: Ctx, tabela: 'servico' | 'turno' | 'guarnicao', id: string): Promise<{ resposta: Response } | { unidadeId: string }> {
    const unidadeId = await unidadeDoRegistro(dep.banco, tabela, id);
    if (!unidadeId) return { resposta: c.json({ erro: tabela === 'servico' ? 'Serviço não encontrado.' : tabela === 'turno' ? 'Turno não encontrado.' : 'Guarnição não encontrada.' }, 404) };
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    return negado ? { resposta: negado } : { unidadeId };
  }

  // a unidade: a OME (só no Grupamento) e o Ponto-base (só na Seção). O PATCH da unidade pede nível de gestão nela; esta rota pede o mesmo
  r.put('/unidades/:id/ese', async (c) => {
    const banco = c.get('banco');
    const un = await unidadePorId(banco, c.req.param('id'), hojeRecife());
    if (!un) return c.json({ erro: MSG_NAO_ENCONTRADA }, 404);
    const negado = await exigirPapel(c, un.id, GESTAO);
    if (negado) return negado;
    if (un.extinta) return c.json({ erro: 'Esta unidade foi extinta.' }, 409);
    const corpo = await lerCorpo(c, EquivalenciaDaUnidade);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const atual = (await banco.query<{ tipo: string; ome: string | null; ponto: string | null }>('select tipo, ese_ome_id as ome, ese_ponto_base_id as ponto from unidade where id = $1', [un.id])).rows[0]!;
    if (d.omeId && atual.tipo !== 'grupamento') return c.json({ erro: MSG_OME_FORA_DO_GRUPAMENTO, campos: { omeId: MSG_OME_FORA_DO_GRUPAMENTO } }, 400);
    if (d.pontoBaseId && atual.tipo !== 'secao') return c.json({ erro: MSG_PONTO_BASE_FORA_DA_SECAO, campos: { pontoBaseId: MSG_PONTO_BASE_FORA_DA_SECAO } }, 400);
    const recusa = (d.omeId !== undefined && (await recusaDaEscolha(c, banco, d.omeId, 'ome', atual.ome, 'omeId'))) || (d.pontoBaseId !== undefined && (await recusaDaEscolha(c, banco, d.pontoBaseId, 'ponto_base', atual.ponto, 'pontoBaseId')));
    if (recusa) return recusa;
    try {
      const nova = await comUsuario(banco, c.get('usuarioId'), async (tx) =>
        (
          await tx.query<EquivalenciaDaUnidadeNaTela>(
            `update unidade set ese_ome_id = case when $2::boolean then $3::uuid else ese_ome_id end, ese_ponto_base_id = case when $4::boolean then $5::uuid else ese_ponto_base_id end
              where id = $1 returning ese_ome_id as "omeId", ese_ponto_base_id as "pontoBaseId"`,
            [un.id, d.omeId !== undefined, d.omeId ?? null, d.pontoBaseId !== undefined, d.pontoBaseId ?? null],
          )
        ).rows[0]!,
      );
      return c.json(nova);
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  // o serviço: a categoria. Devolve o serviço atualizado
  r.put('/servicos/:id/ese', async (c) => {
    const id = c.req.param('id');
    const acesso = await doRegistro(c, 'servico', id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'servicos');
    if (travado) return travado;
    const corpo = await lerCorpo(c, EquivalenciaDoEse);
    if (!corpo.ok) return corpo.resposta;
    const atual = (await dep.banco.query<{ marca: string | null }>('select ese_categoria_id as marca from servico where id = $1', [id])).rows[0]!.marca;
    const recusa = await recusaDaEscolha(c, dep.banco, corpo.dados.itemId, 'categoria', atual);
    if (recusa) return recusa;
    try {
      return c.json(
        await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
          await tx.query('update servico set ese_categoria_id = $2 where id = $1', [id, corpo.dados.itemId]);
          return carregarServico(tx, id);
        }),
      );
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  // o turno: o turno do ESE. Devolve o serviço do turno, atualizado, como as outras rotas de turno
  r.put('/turnos/:id/ese', async (c) => {
    const id = c.req.param('id');
    const acesso = await doRegistro(c, 'turno', id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'servicos');
    if (travado) return travado;
    const corpo = await lerCorpo(c, EquivalenciaDoEse);
    if (!corpo.ok) return corpo.resposta;
    const atual = (await dep.banco.query<{ marca: string | null }>('select ese_turno_id as marca from turno where id = $1', [id])).rows[0]!.marca;
    const recusa = await recusaDaEscolha(c, dep.banco, corpo.dados.itemId, 'turno', atual);
    if (recusa) return recusa;
    try {
      return c.json(
        await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
          const servicoId = (await tx.query<{ servico_id: string }>('update turno set ese_turno_id = $2 where id = $1 returning servico_id', [id, corpo.dados.itemId])).rows[0]!.servico_id;
          return carregarServico(tx, servicoId);
        }),
      );
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  // a guarnição: o grupo e o lançamento (o lançamento; o grupo vem pelo item de cima). Trocar o lançamento NÃO apaga as funções do ESE marcadas: elas ficam guardadas e deixam de valer
  r.put('/guarnicoes/:id/ese', async (c) => {
    const id = c.req.param('id');
    const acesso = await doRegistro(c, 'guarnicao', id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'guarnicoes');
    if (travado) return travado;
    const corpo = await lerCorpo(c, EquivalenciaDoEse);
    if (!corpo.ok) return corpo.resposta;
    const atual = (await dep.banco.query<{ marca: string | null }>('select ese_lancamento_id as marca from guarnicao where id = $1', [id])).rows[0]!.marca;
    const recusa = await recusaDaEscolha(c, dep.banco, corpo.dados.itemId, 'lancamento', atual);
    if (recusa) return recusa;
    try {
      return c.json(
        await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
          await tx.query('update guarnicao set ese_lancamento_id = $2 where id = $1', [id, corpo.dados.itemId]);
          return carregarFicha(tx, id);
        }),
      );
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  // a função do ESE de cada função da guarnição: a lista inteira substitui a da guarnição, e `null` apaga a marca da função. Devolve a guarnição atualizada
  r.put('/guarnicoes/:id/funcoes-ese', async (c) => {
    const id = c.req.param('id');
    const acesso = await doRegistro(c, 'guarnicao', id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'guarnicoes');
    if (travado) return travado;
    const corpo = await lerCorpo(c, FuncoesDoEseDaGuarnicao);
    if (!corpo.ok) return corpo.resposta;
    const banco = dep.banco;
    const lancamento = (await banco.query<{ marca: string | null }>('select ese_lancamento_id as marca from guarnicao where id = $1', [id])).rows[0]!.marca;
    if (!lancamento) return c.json({ erro: MSG_GUARNICAO_SEM_LANCAMENTO }, 409);
    // só entram funções que estão na composição de alguma versão da guarnição
    const nasVersoes = new Set((await banco.query<{ funcao_id: string }>('select distinct co.funcao_id from composicao co join guarnicao_versao v on v.id = co.guarnicao_versao_id where v.guarnicao_id = $1', [id])).rows.map((x) => x.funcao_id));
    const repetida = corpo.dados.funcoes.find((f, i) => corpo.dados.funcoes.findIndex((g) => g.funcaoId === f.funcaoId) !== i);
    if (repetida) return c.json({ erro: 'Confira os campos destacados.', campos: { funcoes: 'A mesma função veio duas vezes.' } }, 400);
    const guardadas = new Map((await banco.query<{ funcao_id: string; ese_funcao_id: string }>('select funcao_id, ese_funcao_id from guarnicao_funcao_ese where guarnicao_id = $1', [id])).rows.map((x) => [x.funcao_id, x.ese_funcao_id]));
    for (const f of corpo.dados.funcoes) {
      // só a marca que se grava agora precisa de uma função da composição: a que já estava guardada e não muda (inclusive a de uma função que saiu da composição depois) segue, para não travar as outras
      if (f.eseFuncaoId && f.eseFuncaoId !== guardadas.get(f.funcaoId) && !nasVersoes.has(f.funcaoId)) return c.json({ erro: MSG_FUNCAO_FORA_DA_GUARNICAO }, 400);
      const recusa = await recusaDaEscolha(c, banco, f.eseFuncaoId, 'funcao', guardadas.get(f.funcaoId) ?? null, 'eseFuncaoId');
      if (recusa) return recusa;
      // a função do ESE tem de ser do lançamento da guarnição (a que já estava guardada de antes e não muda não é conferida de novo)
      if (f.eseFuncaoId && f.eseFuncaoId !== guardadas.get(f.funcaoId)) {
        const pai = (await banco.query<{ pai_id: string | null }>('select pai_id from ese_item where id = $1', [f.eseFuncaoId])).rows[0]!.pai_id;
        if (pai !== lancamento) return c.json({ erro: MSG_FUNCAO_DE_OUTRO_LANCAMENTO, campos: { eseFuncaoId: MSG_FUNCAO_DE_OUTRO_LANCAMENTO } }, 400);
      }
    }
    try {
      return c.json(
        await comUsuario(banco, c.get('usuarioId'), async (tx) => {
          // a lista recebida substitui a da guarnição: o que não vem (ou vem com `null`) sai. Não se regrava a linha que não mudou
          const ficam = new Map(corpo.dados.funcoes.filter((f) => f.eseFuncaoId).map((f) => [f.funcaoId, f.eseFuncaoId!]));
          for (const funcaoId of guardadas.keys()) if (!ficam.has(funcaoId)) await tx.query('delete from guarnicao_funcao_ese where guarnicao_id = $1 and funcao_id = $2', [id, funcaoId]);
          for (const [funcaoId, eseFuncaoId] of ficam) {
            if (guardadas.get(funcaoId) === eseFuncaoId) continue;
            await tx.query(
              'insert into guarnicao_funcao_ese (guarnicao_id, funcao_id, ese_funcao_id) values ($1, $2, $3) on conflict (guarnicao_id, funcao_id) do update set ese_funcao_id = excluded.ese_funcao_id',
              [id, funcaoId, eseFuncaoId],
            );
          }
          return carregarFicha(tx, id);
        }),
      );
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  return r;
}
